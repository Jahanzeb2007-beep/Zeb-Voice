import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Image, PermissionsAndroid, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { mediaDevices, MediaStream, RTCPeerConnection } from 'react-native-webrtc';

const URL_ = 'https://zeb-voice.03440512068j.workers.dev';
type Room = { id: string; name: string; owner: string; count: number };
type Seat = { name: string; uid: string | null; sid: string | null } | null;
type Member = { id: string; name: string; uid: string | null; seat: number | null };
type Profile = { uid?: string; username?: string; dob?: string; country?: string; bio?: string };
const COUNTRIES = ['Pakistan', 'India', 'Bangladesh', 'Saudi Arabia', 'UAE', 'UK', 'USA', 'Other'];

async function api(path: string, token: string, method = 'GET', body?: object) {
  const res = await fetch(URL_ + path, { method, headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable style={s.button} onPress={onPress}><Text style={s.buttonText}>{title}</Text></Pressable>;
}
function Field(p: React.ComponentProps<typeof TextInput>) {
  return <TextInput style={s.input} placeholderTextColor="#8fb0aa" {...p} />;
}
const Avatar = ({ uid, v }: { uid: string; v?: number }) => <Image style={s.avatar} source={{ uri: `${URL_}/api/avatar/${uid}?v=${v || 0}` }} />;

export default function App() {
  const [token, setToken] = useState('');
  const [me, setMe] = useState<Profile>({});
  const [tab, setTab] = useState<'explore' | 'profile'>('explore');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [room, setRoom] = useState<Room | null>(null);
  const [title, setTitle] = useState('');
  const [photo, setPhoto] = useState<string>();
  const [version, setVersion] = useState(Date.now());

  const load = () => api('/api/rooms', token).then(setRooms).catch(fail);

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

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1] });
    if (r.canceled) return;
    const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 200 }).renderAsync();
    const out = await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
    setPhoto(out.base64);
  };
  const save = async () => {
    await api('/api/me', token, 'PUT', { ...me, photo });
    setMe(await api('/api/me', token)); setPhoto(undefined); setVersion(Date.now()); setTab('explore');
  };
  const create = async () => {
    if (!me.username) return setTab('profile');
    setRoom(await api('/api/rooms', token, 'POST', { name: title }));
  };

  if (room) return <RoomScreen room={room} token={token} onExit={() => setRoom(null)} />;
  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" />
      {tab === 'explore' ? (
        <FlatList
          data={rooms}
          keyExtractor={(r) => r.id}
          refreshing={false}
          onRefresh={load}
          ListHeaderComponent={<View><Field placeholder="Your room name" value={title} onChangeText={setTitle} /><Button title="🎙 Create my room" onPress={() => create().catch(fail)} /></View>}
          ListEmptyComponent={<Text style={s.text}>No rooms yet. Pull down to refresh.</Text>}
          renderItem={({ item }) => (
            <Pressable style={s.card} onPress={() => (me.username ? setRoom(item) : setTab('profile'))}>
              <Avatar uid={item.id} />
              <View><Text style={s.text}>{item.name}</Text><Text style={s.dim}>{item.owner} · {item.count} online</Text></View>
            </Pressable>
          )}
        />
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Pressable onPress={() => pick().catch(fail)} style={s.center}>
            {photo ? <Image style={s.avatar} source={{ uri: `data:image/jpeg;base64,${photo}` }} /> : me.uid && <Avatar uid={me.uid} v={version} />}
            <Text style={s.dim}>Change photo</Text>
          </Pressable>
          <Field placeholder="Username" value={me.username} onChangeText={(username) => setMe({ ...me, username })} />
          <Field placeholder="Date of birth (YYYY-MM-DD)" value={me.dob} onChangeText={(dob) => setMe({ ...me, dob })} />
          <Field placeholder="About you" value={me.bio} onChangeText={(bio) => setMe({ ...me, bio })} />
          <View style={s.row}>
            {COUNTRIES.map((c) => (
              <Pressable key={c} style={[s.chip, me.country === c && s.selected]} onPress={() => setMe({ ...me, country: c })}><Text style={s.text}>{c}</Text></Pressable>
            ))}
          </View>
          <Button title="Save profile" onPress={() => save().catch(fail)} />
        </ScrollView>
      )}
      <View style={s.tabs}>
        <Button title="Explore" onPress={() => setTab('explore')} />
        <Button title="Profile" onPress={() => setTab('profile')} />
      </View>
    </View>
  );
}

function RoomScreen({ room, token, onExit }: { room: Room; token: string; onExit: () => void }) {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [status, setStatus] = useState('Connecting…');
  const [muted, setMuted] = useState(false);
  const [people, setPeople] = useState<Member[]>([]);
  const live = useRef<any>({ n: 0, waiting: {}, heard: new Set(), queue: Promise.resolve() });

  const call = (t: string, data: object = {}) => new Promise<any>((ok, no) => {
    const l = live.current;
    const id = ++l.n; l.waiting[id] = [ok, no]; l.ws.send(JSON.stringify({ id, t, ...data }));
  });
  const newPc = () => new RTCPeerConnection({ iceServers: live.current.ice, bundlePolicy: 'max-bundle' }) as any;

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
      try {
        l.ice = [(await call('ice')).iceServers].flat();
        l.inp = newPc(); setStatus('Connected'); await call('state');
      } catch (e) { fail(e); }
    };
    ws.onclose = () => setStatus('Disconnected. Leave and join again.');
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data as string);
      if (m.id) {
        const [ok, no] = l.waiting[m.id] || []; delete l.waiting[m.id];
        return m.error ? no?.(new Error(m.error)) : ok?.(m);
      }
      if (m.t !== 'state') return;
      setSeats(m.seats); setPeople(m.people || []);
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

  const stop = () => {
    const l = live.current;
    l.mic?.getTracks().forEach((t: any) => t.stop()); l.out?.close(); l.mic = l.out = null; setMuted(false);
  };
  const take = async (seat: number) => {
    const l = live.current;
    if (l.out || !l.inp) return;
    const allowed = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    if (allowed !== 'granted') throw new Error('Microphone permission is needed');
    const pc = (l.out = newPc());
    try {
      l.mic = (await mediaDevices.getUserMedia({ audio: true })) as MediaStream;
      const tx = pc.addTransceiver(l.mic.getAudioTracks()[0], { direction: 'sendonly' });
      await pc.setLocalDescription(await pc.createOffer({}));
      const { answer, sid } = await call('push', { seat, mid: tx.mid, sdp: pc.localDescription.sdp });
      l.sid = sid;
      answer.sdp = answer.sdp.replace('useinbandfec=1', 'useinbandfec=1;usedtx=1');
      pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'connected') call('live'); });
      await pc.setRemoteDescription(answer);
    } catch (e) { stop(); call('leave'); throw e; }
  };
  const mute = () => {
    const track = live.current.mic?.getAudioTracks()[0];
    if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); }
  };

  return (
    <View style={s.screen}>
      <View style={s.badge}><Text style={s.buttonText}>👥 {people.length}</Text></View>
      <Text style={s.title}>{room.name}</Text>
      <Text style={s.dim}>{status}</Text>
      <View style={s.row}>
        {seats.map((seat, i) => (
          <Pressable key={i} style={s.seat} onPress={() => !seat && take(i).catch(fail)}>
            <View style={[s.circle, seat && s.selected]}>{seat?.uid ? <Avatar uid={seat.uid} /> : <Text style={s.text}>{seat ? '🎙' : '+'}</Text>}</View>
            <Text style={s.dim} numberOfLines={1}>{seat?.name || i + 1}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView style={{ flex: 1 }}>
        <Text style={s.text}>In this room</Text>
        {people.map((p) => (
          <View key={p.id} style={s.card}>
            {p.uid ? <Avatar uid={p.uid} /> : <View style={s.avatar} />}
            <View><Text style={s.text}>{p.name}</Text><Text style={s.dim}>{p.seat === null ? 'Listening' : `On mic ${p.seat + 1}`}</Text></View>
          </View>
        ))}
      </ScrollView>
      <Button title={muted ? 'Unmute mic' : 'Mute mic'} onPress={mute} />
      <Button title="Leave seat" onPress={() => { stop(); call('leave').catch(fail); }} />
      <Button title="Exit room" onPress={onExit} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0f2e2b', padding: 16, paddingTop: 48, paddingBottom: 32 },
  text: { color: '#f3efe4', fontSize: 16 }, dim: { color: '#8fb0aa', textAlign: 'center' },
  title: { color: '#f3efe4', fontSize: 22, textAlign: 'center' },
  input: { backgroundColor: '#1d4a45', color: '#f3efe4', borderRadius: 8, padding: 12, marginVertical: 4 },
  button: { backgroundColor: '#f2b33d', borderRadius: 8, padding: 12, margin: 4, alignItems: 'center' },
  buttonText: { color: '#1b1b1b', fontWeight: '600' },
  card: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#1d4a45', borderRadius: 12, padding: 12, marginTop: 8 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#2d5f59' },
  center: { alignItems: 'center', margin: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 12 },
  chip: { borderWidth: 1, borderColor: '#2d5f59', borderRadius: 16, padding: 8, margin: 4 },
  selected: { backgroundColor: '#c4573a' },
  seat: { width: '25%', alignItems: 'center', marginBottom: 12 },
  circle: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#1d4a45', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 44, right: 12, backgroundColor: '#f2b33d', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4 },
  tabs: { flexDirection: 'row', justifyContent: 'space-around' },
});
