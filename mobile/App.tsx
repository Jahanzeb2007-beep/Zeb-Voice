import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, ImageBackground, Modal, PermissionsAndroid, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { mediaDevices, MediaStream, RTCPeerConnection } from 'react-native-webrtc';

const URL_ = 'https://zeb-voice.03440512068j.workers.dev';
const BACKGROUNDS = [require('./assets/bg1.jpg'), require('./assets/bg2.jpg'), require('./assets/bg3.jpg')];
const FLAGS: Record<string, string> = { Pakistan: '🇵🇰', India: '🇮🇳', Bangladesh: '🇧🇩', 'Saudi Arabia': '🇸🇦', UAE: '🇦🇪', UK: '🇬🇧', USA: '🇺🇸' };
type Room = { id: string; name: string; owner: string; count: number; country?: string; background?: number; seats?: number };
type Seat = { name: string; uid: string | null; sid: string | null } | null;
type Member = { id: string; name: string; uid: string | null };
type Profile = { uid?: string; username?: string; dob?: string; country?: string; bio?: string };
type Line = { key: number; name: string; uid: string | null; text: string };

async function api(path: string, token: string, method = 'GET', body?: object) {
  const res = await fetch(URL_ + path, { method, headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
async function pickImage() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
  if (r.canceled) return;
  const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 240 }).renderAsync();
  return (await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG })).base64;
}
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));
const picture = (kind: 'avatar' | 'cover', id: string, v = 0) => ({ uri: `${URL_}/api/${kind}/${id}?v=${v}` });

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable style={s.button} onPress={onPress}><Text style={s.bold}>{title}</Text></Pressable>;
}
function Field(p: React.ComponentProps<typeof TextInput>) {
  return <TextInput style={s.input} placeholderTextColor="#b9a9c9" {...p} />;
}
function Choices<T extends string | number>({ items, value, onPick }: { items: T[]; value?: T; onPick: (v: T) => void }) {
  return (
    <View style={s.wrap}>
      {items.map((c) => <Pressable key={c} style={[s.chip, value === c && s.selected]} onPress={() => onPick(c)}><Text style={s.text}>{c}</Text></Pressable>)}
    </View>
  );
}

export default function App() {
  const [token, setToken] = useState('');
  const [me, setMe] = useState<Profile>({});
  const [tab, setTab] = useState<'home' | 'profile'>('home');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [room, setRoom] = useState<Room | null>(null);
  const [photo, setPhoto] = useState<string>();
  const [version, setVersion] = useState(Date.now());

  const load = () => api('/api/rooms', token).then((r) => { setRooms(r); setVersion(Date.now()); }).catch(fail);
  useEffect(() => {
    (async () => {
      let t = await SecureStore.getItemAsync('token');
      if (!t) {
        t = (await api('/api/register', '', 'POST')).token as string;
        await SecureStore.setItemAsync('token', t);
      }
      const profile = await api('/api/me', t);
      setMe(profile); setToken(t);
      if (!profile.username) setTab('profile');
    })().catch(fail);
  }, []);
  useEffect(() => { if (token && !room) load(); }, [token, room, tab]);

  const save = async () => {
    await api('/api/me', token, 'PUT', { ...me, photo });
    setMe(await api('/api/me', token)); setPhoto(undefined); setVersion(Date.now()); setTab('home');
  };
  const myRoom = async () => {
    if (!me.username) return setTab('profile');
    setRoom(await api('/api/rooms', token, 'POST', {}));
  };

  if (room) return <RoomScreen room={room} token={token} owner={room.id === me.uid} onExit={() => setRoom(null)} />;
  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" />
      <Text style={s.heading}>{tab === 'home' ? 'Popular' : 'Profile'}</Text>
      {tab === 'home' ? (
        <View style={{ flex: 1 }}>
          <FlatList
            data={rooms} numColumns={3} keyExtractor={(r) => r.id} refreshing={false} onRefresh={load}
            ListEmptyComponent={<Text style={s.dim}>No rooms yet. Pull down to refresh.</Text>}
            renderItem={({ item }) => (
              <Pressable style={s.tile} onPress={() => (me.username ? setRoom(item) : setTab('profile'))}>
                <ImageBackground style={s.fill} source={picture('cover', item.id, version)}>
                  <Text style={s.tag}>🎙 {item.count}</Text>
                  <Text style={s.tag} numberOfLines={1}>{FLAGS[item.country || ''] || '🌍'} {item.name}</Text>
                </ImageBackground>
              </Pressable>
            )}
          />
          <Pressable style={s.floating} onPress={() => myRoom().catch(fail)}><Text style={s.bold}>🎙 Your room</Text></Pressable>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Pressable style={s.center} onPress={() => pickImage().then((p) => p && setPhoto(p)).catch(fail)}>
            <Image style={s.avatar} source={photo ? { uri: `data:image/jpeg;base64,${photo}` } : picture('avatar', me.uid || '', version)} />
            <Text style={s.dim}>Change photo</Text>
          </Pressable>
          <Field placeholder="Username" value={me.username} onChangeText={(username) => setMe({ ...me, username })} />
          <Field placeholder="Date of birth (YYYY-MM-DD)" value={me.dob} onChangeText={(dob) => setMe({ ...me, dob })} />
          <Field placeholder="About you" value={me.bio} onChangeText={(bio) => setMe({ ...me, bio })} />
          <Choices items={[...Object.keys(FLAGS), 'Other']} value={me.country} onPick={(country) => setMe({ ...me, country })} />
          <Button title="Save profile" onPress={() => save().catch(fail)} />
        </ScrollView>
      )}
      <View style={s.bar}>
        <Button title="🏠 Home" onPress={() => setTab('home')} />
        <Button title="👤 Profile" onPress={() => setTab('profile')} />
      </View>
    </View>
  );
}

function RoomScreen({ room, token, owner, onExit }: { room: Room; token: string; owner: boolean; onExit: () => void }) {
  const [info, setInfo] = useState<Room>(room);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [people, setPeople] = useState<Member[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [muted, setMuted] = useState(false);
  const [edit, setEdit] = useState<(Room & { image?: string }) | null>(null);
  const [version, setVersion] = useState(Date.now());
  const live = useRef<any>({ n: 0, key: 0, waiting: {}, heard: new Set(), known: new Set(), queue: Promise.resolve() });

  const call = (t: string, data: object = {}) => new Promise<any>((ok, no) => {
    const l = live.current;
    const id = ++l.n; l.waiting[id] = [ok, no]; l.ws.send(JSON.stringify({ id, t, ...data }));
  });
  const newPc = () => new RTCPeerConnection({ iceServers: live.current.ice, bundlePolicy: 'max-bundle' }) as any;
  const add = (name: string, uid: string | null, line: string) => {
    const key = ++live.current.key;
    setLines((old) => [...old.slice(-49), { key, name, uid, text: line }]);
  };
  const stop = () => {
    const l = live.current;
    l.mic?.getTracks().forEach((t: any) => t.stop()); l.out?.close(); l.mic = l.out = null; l.sid = l.seat = undefined; setMuted(false);
  };
  const listen = async (sid: string) => {
    const pc = live.current.inp;
    const { offer } = await call('pull', { sid });
    await pc.setRemoteDescription(offer);
    await pc.setLocalDescription(await pc.createAnswer());
    await call('answer', { sdp: pc.localDescription.sdp });
  };

  useEffect(() => {
    const l = live.current;
    const ws = new WebSocket(`${URL_.replace('https', 'wss')}/ws?room=${room.id}&token=${token}`);
    l.ws = ws;
    const ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 30000);
    ws.onopen = async () => {
      try { l.ice = [(await call('ice')).iceServers].flat(); l.inp = newPc(); await call('state'); } catch (e) { fail(e); }
    };
    ws.onclose = () => add('System', null, 'Disconnected. Leave and join again.');
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data as string);
      if (m.id) {
        const [ok, no] = l.waiting[m.id] || []; delete l.waiting[m.id];
        return m.error ? no?.(new Error(m.error)) : ok?.(m);
      }
      if (m.t === 'chat') return add(m.name, null, m.text);
      if (m.t !== 'state') return;
      setSeats(m.seats); setPeople(m.people);
      if (m.room) setInfo(m.room);
      if (l.seat >= m.seats.length) stop();
      for (const p of m.people as Member[]) if (!l.known.has(p.id)) { l.known.add(p.id); add(p.name, p.uid, 'entered the room'); }
      if (!l.inp) return;
      for (const seat of m.seats as Seat[]) {
        const sid = seat?.sid;
        if (!sid || sid === l.sid || l.heard.has(sid)) continue;
        l.heard.add(sid);
        l.queue = l.queue.then(() => listen(sid)).catch(() => { l.heard.delete(sid); setTimeout(() => ws.readyState === 1 && call('state'), 2000); });
      }
    };
    return () => { clearInterval(ping); ws.onclose = null; ws.close(); stop(); l.inp?.close(); };
  }, []);

  const take = async (seat: number) => {
    const l = live.current;
    if (l.seat === seat) { stop(); await call('leave'); return; }
    if (l.out || !l.inp) return;
    const allowed = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (allowed !== 'granted') throw new Error('Microphone permission is needed');
    const pc = (l.out = newPc());
    try {
      l.mic = (await mediaDevices.getUserMedia({ audio: true })) as MediaStream;
      const tx = pc.addTransceiver(l.mic.getAudioTracks()[0], { direction: 'sendonly' });
      await pc.setLocalDescription(await pc.createOffer({}));
      const { answer, sid } = await call('push', { seat, mid: tx.mid, sdp: pc.localDescription.sdp });
      l.sid = sid; l.seat = seat;
      answer.sdp = answer.sdp.replace('useinbandfec=1', 'useinbandfec=1;usedtx=1');
      pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'connected') call('live'); });
      await pc.setRemoteDescription(answer);
    } catch (e) { stop(); call('leave'); throw e; }
  };
  const mute = () => {
    const track = live.current.mic?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); }
  };
  const say = () => { if (text.trim()) call('chat', { text }).catch(fail); setText(''); };
  const saveRoom = async () => {
    await api('/api/rooms', token, 'POST', edit!);
    setEdit(null); setVersion(Date.now()); await call('state');
  };

  return (
    <ImageBackground style={s.fill} source={BACKGROUNDS[info.background || 0]}>
      <View style={s.shade}>
        <View style={s.header}>
          <Image style={s.cover} source={picture('cover', info.id, version)} />
          <View style={{ flex: 1 }}>
            <Text style={s.bold} numberOfLines={1}>{FLAGS[info.country || ''] || '🌍'} {info.name}</Text>
            <Text style={s.dim}>ID {info.id.slice(0, 6)}  👥 {people.length}</Text>
          </View>
          {owner && <Button title="⚙️" onPress={() => setEdit({ ...info })} />}
          <Button title="⏻" onPress={onExit} />
        </View>
        <View style={s.wrap}>
          {seats.map((seat, i) => (
            <Pressable key={i} style={s.seat} onPress={() => take(i).catch(fail)}>
              <View style={s.circle}>{seat?.uid ? <Image style={s.avatar} source={picture('avatar', seat.uid)} /> : <Text style={s.heart}>{seat ? '🎙' : '♡'}</Text>}</View>
              <Text style={s.text} numberOfLines={1}>{seat?.name || `No. ${i + 1}`}</Text>
            </Pressable>
          ))}
        </View>
        <ScrollView style={{ flex: 1 }}>
          {lines.map((line) => (
            <View key={line.key} style={s.line}>
              {line.uid && <Image style={s.small} source={picture('avatar', line.uid)} />}
              <Text style={[s.text, { flexShrink: 1 }]}><Text style={s.name}>{line.name}  </Text>{line.text}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={s.bar}>
          <View style={{ flex: 1 }}><Field placeholder="Say something" value={text} onChangeText={setText} onSubmitEditing={say} /></View>
          <Button title={muted ? '🔇' : '🎙'} onPress={mute} />
        </View>
      </View>
      <Modal visible={!!edit} transparent animationType="slide" onRequestClose={() => setEdit(null)}>
        {edit && (
          <View style={s.sheet}>
            <Text style={s.heading}>Edit room</Text>
            <Field placeholder="Room name" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
            <Button title={edit.image ? 'Room image selected ✓' : 'Upload room image'} onPress={() => pickImage().then((image) => image && setEdit({ ...edit, image })).catch(fail)} />
            <Text style={s.text}>Background</Text>
            <View style={s.wrap}>
              {BACKGROUNDS.map((b, i) => (
                <Pressable key={i} onPress={() => setEdit({ ...edit, background: i })}><Image source={b} style={[s.thumb, (edit.background || 0) === i && s.chosen]} /></Pressable>
              ))}
            </View>
            <Text style={s.text}>Mic seats</Text>
            <Choices items={[3, 5, 8]} value={edit.seats} onPick={(n) => setEdit({ ...edit, seats: n })} />
            <Button title="Save" onPress={() => saveRoom().catch(fail)} />
            <Button title="Cancel" onPress={() => setEdit(null)} />
          </View>
        )}
      </Modal>
    </ImageBackground>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#171a3a', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  shade: { flex: 1, backgroundColor: 'rgba(20,8,30,0.45)', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  fill: { flex: 1, justifyContent: 'space-between' },
  heading: { color: '#ffb6d5', fontSize: 22, fontWeight: '700', marginBottom: 8 },
  text: { color: '#fff' }, bold: { color: '#fff', fontWeight: '700' }, dim: { color: '#d6c6e4' }, name: { color: '#ff9ac1', fontWeight: '700' },
  input: { backgroundColor: 'rgba(90,50,90,0.75)', color: '#fff', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, marginVertical: 4 },
  button: { backgroundColor: '#a5286a', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, margin: 3, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginVertical: 8 },
  chip: { borderWidth: 1, borderColor: '#7a4a8a', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, margin: 4 },
  selected: { backgroundColor: '#a5286a' },
  tile: { width: '31.8%', aspectRatio: 1, margin: '0.75%', borderRadius: 14, borderWidth: 2, borderColor: '#b45cff', overflow: 'hidden', backgroundColor: '#3a2860' },
  tag: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.5)', alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 6, margin: 4 },
  floating: { position: 'absolute', right: 8, bottom: 12, backgroundColor: '#c02a6e', borderRadius: 28, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cover: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#3a2860' },
  seat: { width: '25%', alignItems: 'center', marginBottom: 10 },
  circle: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#d98ab0', backgroundColor: 'rgba(70,35,70,0.8)', alignItems: 'center', justifyContent: 'center' },
  heart: { color: '#ffb6d5', fontSize: 28 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#3a2860' },
  small: { width: 30, height: 30, borderRadius: 15 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 12, padding: 8, marginTop: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  center: { alignItems: 'center', margin: 8 },
  sheet: { marginTop: 'auto', backgroundColor: '#24163c', padding: 18, paddingBottom: 36, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  thumb: { width: 92, height: 92, borderRadius: 12, margin: 4 },
  chosen: { borderWidth: 3, borderColor: '#ffb6d5' },
});
