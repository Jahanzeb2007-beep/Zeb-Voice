// Room music. It goes phone to phone (STUN only, no SFU/TURN).
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import { RTCPeerConnection } from 'react-native-webrtc';
import { createAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

const MAX_SONG = 8 * 1024 * 1024;
const PART = 16000;
type Who = { id: string; uid: string | null; name: string; music?: boolean };
type Args = { net: { current: any }; call: (t: string, d?: object) => Promise<any>; people: Who[]; myUid?: string; quiet: boolean };
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));

export function useLive({ net, call, people, myUid, quiet }: Args) {
  const [song, setSong] = useState('');
  const [tick, setTick] = useState(0);
  const r = useRef<any>({ out: {}, inn: {}, wanted: new Set(), song: null, player: null, heard: '' }).current;
  const now = useRef({ quiet });
  now.current = { quiet };
  const me = people.find((p) => p.uid === myUid);
  const send = (to: string, data: object) => { call('p2p', { to, data: { ch: 'live', ...data } }).catch(() => {}); };

  const make = () => new RTCPeerConnection({ iceServers: (net.current.ice || []).flatMap((s: any) => {
    const urls = [s.urls].flat().filter((u: string) => u.startsWith('stun:'));
    return urls.length ? [{ urls }] : [];
  }) }) as any;
  const gathered = (pc: any) => new Promise<void>((ok) => {
    if (pc.iceGatheringState === 'complete') return ok();
    const t = setTimeout(ok, 1500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  const drop = (map: any, key: string) => {
    map[key]?.close(); delete map[key];
    if (map === r.inn) r.wanted.delete(key);
  };
  const watch = (map: any, key: string, pc: any) => pc.addEventListener('connectionstatechange', () => {
    if (map[key] === pc && (pc.connectionState === 'failed' || pc.connectionState === 'closed')) drop(map, key);
  });
  const silence = () => { r.player?.remove(); r.player = null; r.heard = ''; };
  const play = (uri: string, from: number) => {
    silence();
    const p = (r.player = createAudioPlayer({ uri }));
    p.volume = now.current.quiet ? 0 : 0.6;
    p.play();
    if (from > 1000) setTimeout(() => r.player === p && p.seekTo(from / 1000), 500);
    return p;
  };

  const stopMusic = () => {
    if (!r.song) return;
    r.song = null; silence(); setSong('');
    Object.keys(r.out).filter((k) => k.endsWith(':music')).forEach((k) => drop(r.out, k));
    call('music', { on: false }).catch(() => {});
  };
  const startMusic = async () => {
    if (r.song) return stopMusic();
    const picked = await File.pickFileAsync({ mimeTypes: 'audio/*' });
    if (picked.canceled) return;
    const file = picked.result;
    if ((file.size || 0) > MAX_SONG) throw new Error('Gaana 8 MB se chhota chunein');
    const data = await file.base64();
    await call('music', { on: true });
    r.song = { name: file.name, data, at: Date.now() };
    setSong(file.name);
    const p = play(file.uri, 0);
    p.addListener('playbackStatusUpdate', (s) => { if (s.didJustFinish) stopMusic(); });
  };

  // Publisher side: sends the song file in small parts, waiting when the line is full.
  const sendSong = async (dc: any) => {
    const s = r.song;
    if (!s) return;
    const ext = s.name.split('.').pop();
    dc.send(JSON.stringify({ name: s.name, ext }));
    for (let i = 0; i < s.data.length; i += PART) {
      while (dc.bufferedAmount > 512000 && dc.readyState === 'open') await new Promise((ok) => setTimeout(ok, 100));
      if (dc.readyState !== 'open' || r.song !== s) return;
      dc.send(s.data.slice(i, i + PART));
    }
    dc.send(JSON.stringify({ end: true, at: Date.now() - s.at }));
  };
  const receiveSong = (dc: any, key: string) => {
    let parts: string[] = [], head: any, size = 0;
    dc.addEventListener('message', async (ev: any) => {
      const text = ev.data as string;
      if (text[0] !== '{') { size += text.length; if (size < MAX_SONG * 1.4) parts.push(text); return; }
      const m = JSON.parse(text);
      if (!m.end) { head = m; return setSong(`⏳ ${m.name}`); }
      const file = new File(Paths.cache, `room-song.${String(head.ext).replace(/\W/g, '')}`);
      file.create({ overwrite: true });
      await file.write(parts.join(''), { encoding: 'base64' });
      parts = [];
      if (!r.inn[key]) return;
      play(file.uri, m.at); r.heard = key; setSong(head.name);
    });
  };

  const signal = async (from: string, d: any) => {
    const key = `${from}:music`;
    if (d.k === 'want') {
      if (!r.song) return;
      drop(r.out, key);
      const pc = (r.out[key] = make());
      watch(r.out, key, pc);
      const dc = pc.createDataChannel('song');
      dc.addEventListener('open', () => { sendSong(dc).catch(() => {}); });
      await pc.setLocalDescription(await pc.createOffer({}));
      await gathered(pc);
      send(from, { k: 'offer', sdp: pc.localDescription.sdp });
    } else if (d.k === 'offer') {
      if (!r.wanted.has(key)) return;
      r.inn[key]?.close();
      const pc = (r.inn[key] = make());
      watch(r.inn, key, pc);
      pc.addEventListener('datachannel', (ev: any) => receiveSong(ev.channel, key));
      await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      send(from, { k: 'answer', sdp: pc.localDescription.sdp });
    } else await r.out[key]?.setRemoteDescription({ type: 'answer', sdp: d.sdp });
  };

  // Ask for the song that is playing, and forget what has stopped.
  useEffect(() => {
    const on = new Set(people.filter((p) => p.music && p.uid !== myUid).map((p) => `${p.id}:music`));
    on.forEach((key) => { if (!r.inn[key]) { r.wanted.add(key); send(key.split(':')[0], { k: 'want' }); } });
    Object.keys(r.inn).forEach((k) => { if (!on.has(k)) drop(r.inn, k); });
    Object.keys(r.out).forEach((k) => { if (!people.some((p) => p.id === k.split(':')[0])) drop(r.out, k); });
    if (r.heard && !r.inn[r.heard]) silence();
    if (!r.song && !people.some((p) => p.music)) setSong('');
  }, [people, tick]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 8000); return () => clearInterval(t); }, []);
  useEffect(() => { if (r.player) r.player.volume = quiet ? 0 : 0.6; }, [quiet]);
  useEffect(() => () => {
    silence(); r.song = null;
    [...Object.values<any>(r.out), ...Object.values<any>(r.inn)].forEach((pc) => pc.close());
  }, []);

  return { song, signal, stop: stopMusic, toggleMusic: () => startMusic().catch(fail), musicTaken: !!people.find((p) => p.music && p !== me) };
}

type Live = ReturnType<typeof useLive>;
const label = { color: '#fff', fontSize: 11, fontWeight: '700' as const, position: 'absolute' as const, left: 6, bottom: 4 };

// Right side, just above the gift button.
export function LiveButtons({ live, seated }: { live: Live; seated: boolean }) {
  const need = () => Alert.alert('Zeb Voice', 'Pehle mic seat par baithein');
  return (
    <View style={{ position: 'absolute', right: 10, bottom: 80, alignItems: 'flex-end', gap: 8, zIndex: 15, elevation: 15 }}>
      {!!live.song && <Text numberOfLines={1} style={{ color: '#fff', fontSize: 11, maxWidth: 160, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, padding: 4 }}>🎵 {live.song}</Text>}
      <Pressable onPress={live.musicTaken ? () => Alert.alert('Music', 'Is room mein pehle se gaana chal raha hai') : seated ? live.toggleMusic : need}>
        <Image source={require('./assets/ui/music.png')} style={{ width: 46, height: 46, opacity: live.musicTaken ? 0.45 : 1 }} />
      </Pressable>
    </View>
  );
}
