// Live video seats, video PK and room music. Everything goes phone to phone (STUN only, no SFU/TURN).
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, PermissionsAndroid, Pressable, Text, View } from 'react-native';
import { mediaDevices, RTCPeerConnection, RTCView } from 'react-native-webrtc';
import { createAudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

const MAX_VIEW = 8; // video viewers one phone can upload to
const MAX_SONG = 8 * 1024 * 1024;
const PART = 16000;
type Kind = 'video' | 'music';
type Who = { id: string; uid: string | null; name: string; cam?: boolean; music?: boolean };
type Args = { net: { current: any }; call: (t: string, d?: object) => Promise<any>; people: Who[]; myUid?: string; pk: { team?: boolean; until: number } | null; quiet: boolean };
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));

export function useLive({ net, call, people, myUid, pk, quiet }: Args) {
  const [cam, setCam] = useState<any>(null);
  const [remote, setRemote] = useState<Record<string, { url: string; name: string }>>({});
  const [song, setSong] = useState('');
  const [tick, setTick] = useState(0);
  const r = useRef<any>({ out: {}, inn: {}, wanted: new Set(), cam: null, song: null, player: null, heard: '' }).current;
  const now = useRef({ people, myUid, pk, quiet });
  now.current = { people, myUid, pk, quiet };
  const me = people.find((p) => p.uid === myUid);
  const cross = () => { const k = now.current.pk; return !!k && !k.team && k.until > Date.now(); };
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
    if (map === r.inn) { r.wanted.delete(key); setRemote((old) => { const n = { ...old }; delete n[key]; return n; }); }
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

  const stopCam = () => {
    if (!r.cam) return;
    r.cam.getTracks().forEach((t: any) => t.stop()); r.cam = null; setCam(null);
    Object.keys(r.out).filter((k) => k.endsWith(':video')).forEach((k) => drop(r.out, k));
    call('cam', { on: false }).catch(() => {});
  };
  const stopMusic = () => {
    if (!r.song) return;
    r.song = null; silence(); setSong('');
    Object.keys(r.out).filter((k) => k.endsWith(':music')).forEach((k) => drop(r.out, k));
    call('music', { on: false }).catch(() => {});
  };
  const startCam = async () => {
    if (r.cam) return stopCam();
    if ((await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) !== 'granted') throw new Error('Camera permission is needed');
    await call('cam', { on: true });
    try {
      r.cam = await mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: 640, height: 360, frameRate: 24 } } as any);
      setCam(r.cam);
    } catch (e) { call('cam', { on: false }).catch(() => {}); throw e; }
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
    const kind: Kind = d.kind, key = `${from}:${kind}`, far = from.includes('|');
    if (far && !cross()) return;
    if (d.k === 'want') {
      const stream = kind === 'video' ? r.cam : r.song;
      if (!stream || (kind === 'video' && !r.out[key] && Object.keys(r.out).filter((k) => k.endsWith(':video')).length >= MAX_VIEW)) return;
      drop(r.out, key);
      const pc = (r.out[key] = make());
      watch(r.out, key, pc);
      if (kind === 'video') {
        pc.addTrack(r.cam.getVideoTracks()[0], r.cam);
        // The other room cannot hear our voice seats, so the host's mic goes with the video.
        const mic = net.current.mic?.getAudioTracks()[0];
        if (far && mic) pc.addTrack(mic, r.cam);
      } else {
        const dc = pc.createDataChannel('song');
        dc.addEventListener('open', () => { sendSong(dc).catch(() => {}); });
      }
      await pc.setLocalDescription(await pc.createOffer({}));
      await gathered(pc);
      send(from, { k: 'offer', kind, sdp: pc.localDescription.sdp, name: now.current.people.find((p) => p.uid === now.current.myUid)?.name });
    } else if (d.k === 'offer') {
      if (!far && !r.wanted.has(key)) return;
      r.inn[key]?.close();
      const pc = (r.inn[key] = make());
      watch(r.inn, key, pc);
      pc.addEventListener('track', (ev: any) => { if (ev.track.kind === 'video') setRemote((old) => ({ ...old, [key]: { url: ev.streams[0].toURL(), name: d.name || 'Guest' } })); });
      pc.addEventListener('datachannel', (ev: any) => receiveSong(ev.channel, key));
      await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      send(from, { k: 'answer', kind, sdp: pc.localDescription.sdp });
    } else await r.out[key]?.setRemoteDescription({ type: 'answer', sdp: d.sdp });
  };

  // Ask for what is playing, and forget what has stopped.
  useEffect(() => {
    const on = new Set<string>();
    for (const p of people) {
      if (p.uid === myUid) continue;
      for (const [kind, yes] of [['video', p.cam], ['music', p.music]] as const) {
        const key = `${p.id}:${kind}`;
        if (!yes) continue;
        on.add(key);
        if (!r.inn[key]) { r.wanted.add(key); send(p.id, { k: 'want', kind }); }
      }
    }
    Object.keys(r.inn).forEach((k) => { if (k.includes('|') ? !cross() : !on.has(k)) drop(r.inn, k); });
    Object.keys(r.out).forEach((k) => { const id = k.split(':')[0]; if (id.includes('|') ? !cross() : !people.some((p) => p.id === id)) drop(r.out, k); });
    if (r.heard && !r.inn[r.heard]) silence();
    if (!r.song && !people.some((p) => p.music)) setSong('');
    if (cross() && !Object.keys(r.inn).some((k) => k.includes('|'))) send('*peer', { k: 'want', kind: 'video' });
  }, [people, pk?.until, tick]);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 8000); return () => clearInterval(t); }, []);
  useEffect(() => { if (r.player) r.player.volume = quiet ? 0 : 0.6; }, [quiet]);
  useEffect(() => () => {
    r.cam?.getTracks().forEach((t: any) => t.stop()); silence(); r.cam = r.song = null;
    [...Object.values<any>(r.out), ...Object.values<any>(r.inn)].forEach((pc) => pc.close());
  }, []);

  return { cam, remote, song, signal, stop: () => { stopCam(); stopMusic(); },
    toggleCam: () => startCam().catch(fail), toggleMusic: () => startMusic().catch(fail),
    flip: () => r.cam?.getVideoTracks()[0]?._switchCamera(), musicTaken: !!people.find((p) => p.music && p !== me) };
}

type Live = ReturnType<typeof useLive>;
const label = { color: '#fff', fontSize: 11, fontWeight: '700' as const, position: 'absolute' as const, left: 6, bottom: 4 };

// Video tiles: two or more share the row, like a TikTok Live guest screen.
export function VideoStage({ live }: { live: Live }) {
  const tiles = [...(live.cam ? [{ key: 'me', url: live.cam.toURL(), name: 'You (tap: flip)' }] : []), ...Object.entries(live.remote).map(([key, v]) => ({ key, ...v }))];
  if (!tiles.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 6 }}>
      {tiles.map((t) => (
        <Pressable key={t.key} onPress={t.key === 'me' ? live.flip : undefined} style={{ width: tiles.length === 1 ? '100%' : '50%', height: tiles.length > 2 ? 140 : 220, padding: 1 }}>
          <RTCView streamURL={t.url} objectFit="cover" mirror={t.key === 'me'} style={{ flex: 1 }} />
          <Text style={label}>{t.key.includes('|') ? '⚔️ ' : ''}{t.name}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Right side, just above the gift button.
export function LiveButtons({ live, seated }: { live: Live; seated: boolean }) {
  const need = () => Alert.alert('Zeb Voice', 'Pehle mic seat par baithein');
  return (
    <View style={{ position: 'absolute', right: 10, bottom: 80, alignItems: 'flex-end', gap: 8, zIndex: 15, elevation: 15 }}>
      {!!live.song && <Text numberOfLines={1} style={{ color: '#fff', fontSize: 11, maxWidth: 160, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 8, padding: 4 }}>🎵 {live.song}</Text>}
      <Pressable onPress={seated ? live.toggleCam : need} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: live.cam ? '#d92d4b' : '#4a62ea' }}><Text style={{ fontSize: 22 }}>🎥</Text></Pressable>
      <Pressable onPress={live.musicTaken ? () => Alert.alert('Music', 'Is room mein pehle se gaana chal raha hai') : seated ? live.toggleMusic : need}>
        <Image source={require('./assets/ui/music.png')} style={{ width: 46, height: 46, opacity: live.musicTaken ? 0.45 : 1 }} />
      </Pressable>
    </View>
  );
}
