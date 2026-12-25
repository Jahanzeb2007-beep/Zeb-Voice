import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, FlatList, Image, ImageBackground, Modal, PermissionsAndroid, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { Nav, Pressable, Reveal, Sparkles } from './Motion';
import * as SecureStore from 'expo-secure-store';
import { framesFor, imageChanged, imageNo, keepFrames, read, setImages, refreshImages, save as keep } from './cache';
import Settings, { notifyUpdate } from './Settings';
import { CountryPicker, Gender, ProfileSetup, Splash, Welcome } from './Auth';
import { Name } from './Name';
import { GiftFx, GiftPanel } from './GiftFx';
import { Gift, GIFTS } from './gifts';
import { LuckyBag, ProfileCard } from './Social';
import { Arena, Pk } from './Arena';
import * as Application from 'expo-application';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { mediaDevices, MediaStream, RTCPeerConnection } from 'react-native-webrtc';
import { Page, soon } from './screens';
import { C } from './theme';
import { ThemeBg, ThemeStore } from './Themes';
import { Club, Clubs, RoomNumber, RoomSearch, RANK } from './Clubs';
import { FireSeat } from './LuxeFx';
import { Luxe, TopCards } from './LuxeCards';
import { BOOST, levels, lowData, MIC } from './voice';
import { FamilyScreen } from './family';
import { Tasks } from './familyhome';
import { RoomBackground } from './RoomBackground';
import { Recharge } from './Recharge';
import { DataCenter } from './DataCenter';
import { Avatar, FrameStore, Worn } from './FrameStore';

const URL_ = 'https://zeb-voice.03440512068j.workers.dev';
const BACKGROUNDS = [null, require('./assets/bg1.jpg'), require('./assets/bg2.jpg'), require('./assets/bg3.jpg')];
const FLAGS: Record<string, string> = { Pakistan: '🇵🇰', India: '🇮🇳', Bangladesh: '🇧🇩', 'Saudi Arabia': '🇸🇦', UAE: '🇦🇪', UK: '🇬🇧', USA: '🇺🇸', Nepal: '🇳🇵', China: '🇨🇳', Turkey: '🇹🇷', Malaysia: '🇲🇾', Indonesia: '🇮🇩', Bhutan: '🇧🇹' };
type Room = { id: string; name: string; owner: string; count: number; no?: string; country?: string; background?: number; bg_until?: number;  seats?: number };
type Seat = { rank?: string; name: string; uid: string | null; sid: string | null } | null;
type Member = { rank?: string; id: string; name: string; uid: string | null };
type Profile = { rank?: string; uid?: string; username?: string; dob?: string; country?: string; bio?: string; family?: string; gender?: string; account?: boolean; code?: string; ip?: string; email?: string };
type Line = { rank?: string; key: number; name: string; uid: string | null; text: string };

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
const picture = (kind: 'avatar' | 'cover', id: string) => ({ uri: `${URL_}/api/${kind}/${id}?v=${imageNo(id)}` });

function Button({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable style={s.button} onPress={onPress}><Text style={s.bold}>{title}</Text></Pressable>;
}
function Field(p: React.ComponentProps<typeof TextInput>) {
  return <TextInput style={s.input} placeholderTextColor="#c3b3dc" {...p} />;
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
  const [tab, setTab] = useState('Home');
  const [shop, setShop] = useState('Frames');
  const [sub, setSub] = useState('Popular');
  const [rooms, setRooms] = useState<Room[]>(() => read<Room[]>('rooms', []));
  const [room, setRoom] = useState<Room | null>(null);
  const [photo, setPhoto] = useState<string>();
  const [splash, setSplash] = useState(true);
  useEffect(() => { const t = setTimeout(() => setSplash(false), 1500); return () => clearTimeout(t); }, []);
  const [, setRedraw] = useState(0); // redraws the screen when new image numbers arrive
  const newImages = (force = false) => { refreshImages(URL_, force).then((yes) => { if (yes) setRedraw((n) => n + 1); }).catch(() => {}); };
  useEffect(() => { if (tab === 'Home' && !room) newImages(); }, [tab, room]);

  const [worn, setWorn] = useState('');
  useEffect(() => { if (token && me.uid && tab === 'Profile') api(`/api/worn?u=${me.uid}`, token).then((w: Worn) => { keepFrames([me.uid!], w); setWorn(w[me.uid!] || ''); }).catch(() => {}); }, [token, me.uid, tab === 'Profile']);

  const loaded = useRef(Date.now());
  const meAt = useRef(Date.now());
  const load = (force = false) => {
    if (!force && Date.now() - loaded.current < 30 * 60000) return; // the saved list shows at once; a new one at most every 30 minutes
    loaded.current = Date.now();
    api('/api/rooms', token).then((list: Room[]) => { setRooms(list); keep('rooms', list); }).catch((e) => { loaded.current = 0; fail(e); });
  };
  useEffect(() => {
    (async () => {
      let t = await SecureStore.getItemAsync('token');
      if (!t) {
        t = (await api('/api/register', '', 'POST')).token as string;
        await SecureStore.setItemAsync('token', t);
      }
      // Saved data shows at once; one request then refreshes everything.
      const saved = read<Profile>('me', {});
      if (saved.username) { setMe(saved); setToken(t); }
      const boot = await api('/api/boot', t);
      const profile = boot.me as Profile;
      loaded.current = Date.now(); meAt.current = Date.now();
      setRooms(boot.rooms); keep('rooms', boot.rooms); keep('me', profile); setImages(boot.images);
      if (profile.uid) { keepFrames([profile.uid], { [profile.uid]: boot.worn }); setWorn(boot.worn); }
      setMe(profile); setToken(t);
      if (!profile.username) setTab('Edit');
    })().catch(fail);
  }, []);
  useEffect(() => {
    const check = () => { notifyUpdate().catch(() => {}); };
    check();
    const h = AppState.addEventListener('change', (state) => { if (state === 'active') check(); });
    return () => h.remove();
  }, []);
  const session = async (t: string) => {
    keep('me', {});
    await SecureStore.setItemAsync('token', t);
    const profile = await api('/api/me', t);
    setMe(profile); setToken(t); setTab(profile.username ? 'Profile' : 'Edit');
    return profile as Profile;
  };
  const login = async (body: object) => {
    const profile = await session((await api('/api/login', '', 'POST', { ...body, guest: token })).token);
    if (!profile.account) throw new Error('Server ne login save nahi kiya. Deploy check karein.');
  };
  const logout = async () => { await session((await api('/api/register', '', 'POST')).token); };
  useEffect(() => { if (token && !room && tab === 'Home') load(); }, [token, room, tab]);
  useEffect(() => { if (token && tab === 'Profile' && Date.now() - meAt.current > 30 * 60000) { meAt.current = Date.now(); api('/api/me', token).then((p: Profile) => { setMe(p); keep('me', p); }).catch(fail); } }, [tab]);

  const main = ['Home', 'Games', 'Explore', 'Message', 'Profile'];
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (room || tab === 'Home') return false;
      setTab(main.includes(tab) ? 'Home' : 'Profile'); return true;
    });
    return () => h.remove();
  }, [tab, room]);

  const save = async () => {
    try { await api('/api/me', token, 'PUT', { ...me, photo }); } catch (e) { setPhoto(undefined); throw e; }
    if (photo) imageChanged(me.uid!);
    setMe(await api('/api/me', token)); setPhoto(undefined); setTab('Profile');
  };
  const openClub = (c: Club) => (me.username ? setRoom({ id: c.id, name: c.id === '786' ? 'Zeb Voice Official' : `${c.country} Customer Support`, owner: '', count: c.count, country: c.id === '786' ? 'Pakistan' : c.country, background: c.id === '786' ? 11 : 14 }) : setTab('Edit'));
  const myRoom = async () => {
    if (!me.username) return setTab('Edit');
    const profile = await api('/api/me', token);
    if (profile.rank === 'cs') {
      const mine = (await api('/api/clubs', token) as Club[]).find((c) => c.country === profile.country);
      if (mine) return openClub(mine);
    }
    setRoom(await api('/api/rooms', token, 'POST', {}));
  };

  if (splash || !token) return <Splash />;
  if (!me.account) return <Welcome login={login} />;
  if (!me.username || !me.gender) return <ProfileSetup key={me.uid} me={me} photo={picture('avatar', me.uid || '')} upload={pickImage}
    save={async (body) => { await api('/api/me', token, 'PUT', body); const code = (body as { invite?: string }).invite?.trim(); if (code) await api('/api/invite', token, 'POST', { code, device: Application.getAndroidId() }).catch(fail); if ((body as { photo?: string }).photo) imageChanged(me.uid!); setMe(await api('/api/me', token)); setTab('Home'); }} />;
  if (room) return <RoomScreen key={room.id} onGo={(id) => setRoom({ id, name: 'Room', owner: '', count: 0 })} room={room} token={token} owner={room.id === me.uid} onExit={() => setRoom(null)} />;
  return (
    <View style={s.screen}>
      <StatusBar barStyle="light-content" />
      <Sparkles />
      <Reveal key={tab} fill>
      {tab === 'Home' ? (
        <View style={{ flex: 1 }}>
          <View style={s.header}>
            <Text style={[s.heading, { flex: 1 }]}>Zeb Voice 🇵🇰</Text>
            <Pressable onPress={() => setTab('Search')}><Text style={s.icon}>🔍</Text></Pressable>
          </View>
          <TopCards open={setTab} />
          {sub === 'Popular' && <Clubs request={(path) => api(path, token)} open={openClub} />}
          <View style={s.bar}>
            {['Recent', 'Following', 'Popular', 'Events'].map((n) => (
              <Pressable key={n} style={s.sub} onPress={() => setSub(n)}><Text style={sub === n ? s.active : s.dim}>{n}</Text></Pressable>
            ))}
          </View>
          {sub === 'Following' || sub === 'Events' ? <Page name={sub} /> : (
          <FlatList
            data={(sub === 'Popular' ? [...rooms].sort((x, y) => y.count - x.count) : rooms).filter((r) => r.id.length > 3)} numColumns={3} keyExtractor={(r) => r.id} refreshing={false} onRefresh={() => { newImages(true); load(true); }}
            ListEmptyComponent={<Text style={s.dim}>No rooms yet. Pull down to refresh.</Text>}
            renderItem={({ item }) => (
              <Luxe colors={['#4a1d63', '#2a1745', '#140b26']} style={s.tile} onPress={() => (me.username ? setRoom(item) : setTab('Edit'))}>
                <ImageBackground style={[s.fill, { alignSelf: 'stretch' }]} source={picture('cover', item.id)}>
                  <Text style={s.tag}>🎙 {item.count}</Text>
                  <Text style={s.tag} numberOfLines={1}>{FLAGS[item.country || ''] || '🌍'} {item.name}</Text>
                  {!!item.no && <Text style={s.tag}>ID {item.no}</Text>}
                </ImageBackground>
              </Luxe>
            )}
          />)}
          <Pressable style={s.floating} onPress={() => myRoom().catch(fail)}><Text style={s.bold}>🎙 Your room</Text></Pressable>
        </View>
      ) : tab === 'Profile' ? (
        <ScrollView>
          <View style={s.header}>
            <Avatar source={picture('avatar', me.uid || '')} size={58} frame={worn} />
            <View style={{ flex: 1 }}><Name rank={me.rank} style={s.heading}>{`${RANK[me.rank || '']?.icon || ''}${me.username || 'Guest'}${me.family ? `  【${me.family}】` : ''}`}</Name></View>
            <Button title="Edit" onPress={() => setTab('Edit')} />
          </View>
          <Text selectable style={s.dim}>ID: {me.code || me.uid}</Text>
          <View style={s.bar}>
            {['Contributed', 'Following', 'Followers', 'Visitors'].map((n) => (
              <Pressable key={n} style={s.center} onPress={soon}><Text style={s.bold}>0</Text><Text style={s.dim}>{n}</Text></Pressable>
            ))}
          </View>
          <View style={s.header}>
            {['Coins', 'VIP/SVIP'].map((n) => <Pressable key={n} style={s.top} onPress={() => setTab(n)}><Text style={s.active}>{n === 'Coins' ? '🪙 ' : '👑 '}{n}</Text></Pressable>)}
          </View>
          {[['My Center', '👨‍👩‍👧 Family,🏆 Rank,🏪 Store,🎒 Backpack,🚀 Level,🎖️ Medal Wall,🎁 Reward,❤️ Couple'], ['More', '⚙️ Settings,💌 Invite,📈 Live data,📊 Data Center']].map(([title, items]) => (
            <View key={title} style={s.panel}>
              <Text style={s.active}>{title}</Text>
              <View style={s.grid}>
                {items.split(',').map((item) => {
                  const cut = item.indexOf(' '), name = item.slice(cut + 1);
                  return <Pressable key={name} style={s.cell} onPress={() => setTab(name)}><Text style={s.icon}>{item.slice(0, cut)}</Text><Text style={s.text}>{name}</Text></Pressable>;
                })}
              </View>
            </View>
          ))}
        </ScrollView>
      ) : tab === 'Edit' ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Pressable style={s.center} onPress={() => pickImage().then((p) => p && setPhoto(p)).catch(fail)}>
            <Image style={s.avatar} source={photo ? { uri: `data:image/jpeg;base64,${photo}` } : picture('avatar', me.uid || '')} />
            <Text style={s.dim}>Change photo</Text>
          </Pressable>
          <Field placeholder="Username" value={me.username} onChangeText={(username) => setMe({ ...me, username })} />
          <Field placeholder="Date of birth (YYYY-MM-DD)" value={me.dob} onChangeText={(dob) => setMe({ ...me, dob })} />
          <Field placeholder="About you" value={me.bio} onChangeText={(bio) => setMe({ ...me, bio })} />
          <Gender value={me.gender} onPick={(gender) => setMe({ ...me, gender })} />
          <CountryPicker value={me.country} onPick={(country) => setMe({ ...me, country })} />
          <Button title="Save profile" onPress={() => save().catch(fail)} />
        </ScrollView>
      ) : tab === 'Store' || tab === 'Backpack' ? (
        <View style={{ flex: 1 }}>
          {tab === 'Store' && <Choices items={['Frames', 'Themes']} value={shop} onPick={setShop} />}
          {tab === 'Store' && shop === 'Themes' ? <ThemeStore request={(path, method, body) => api(path, token, method, body)} /> : <FrameStore key={tab} mine={tab === 'Backpack'} photo={picture('avatar', me.uid || '')} request={(path, method, body) => api(path, token, method, body)} />}
        </View>
      ) : tab === 'Coins' ? (
        <Recharge request={(path, method, body) => api(path, token, method, body)} onBack={() => setTab('Profile')} />
      ) : tab === 'Settings' ? (
        <Settings edit={() => setTab('Edit')} logout={logout} request={(path, method, body) => api(path, token, method, body)} invite={(code, device) => api('/api/invite', token, 'POST', { code, device })} setPassword={(password) => api('/api/password', token, 'POST', { password })} />
      ) : tab === 'Data Center' ? (
        <DataCenter request={(path, method, body) => api(path, token, method, body)} />
      ) : tab === 'Reward' ? (
        <Tasks request={(path, method, body) => api(path, token, method, body)} />
      ) : tab === 'Family' ? (
        <FamilyScreen
          uid={me.username ? me.uid || '' : ''}
          request={(path, method, body) => api(path, token, method, body)}
          cover={(id) => ({ uri: `${URL_}/api/family-cover/${id}?v=1` })}
          pick={pickImage}
          onOpen={setTab}
          onBack={() => setTab('Profile')}
          needProfile={() => setTab('Edit')}
        />
      ) : tab === 'Search' ? (
        <RoomSearch request={(path) => api(path, token)} open={openClub} rooms={rooms} openRoom={(id) => { const r = rooms.find((x) => x.id === id); if (r) me.username ? setRoom(r) : setTab('Edit'); }} />
      ) : (
        <View style={{ flex: 1 }}>
          <Text style={s.heading}>{tab}</Text>
          <Page name={tab} />
        </View>
      )}
      </Reveal>
      <Nav items={main} value={tab} onPick={setTab} />
    </View>
  );
}

function RoomFrame({ image, theme, children }: { image: number | null; theme: number; children: React.ReactNode }) {
  if (theme) return <ThemeBg bg={theme}>{children}</ThemeBg>;
  return image ? <ImageBackground style={s.fill} source={image}>{children}</ImageBackground> : <RoomBackground style={s.fill}>{children}</RoomBackground>;
}

function RoomScreen({ room, token, owner, onExit, onGo }: { onGo: (id: string) => void; room: Room; token: string; owner: boolean; onExit: () => void }) {
  const [info, setInfo] = useState<Room>(room);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [people, setPeople] = useState<Member[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [muted, setMuted] = useState(false);
  const [talking, setTalking] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [gifts, setGifts] = useState(false);
  const [who, setWho] = useState('');
  const [pk, setPk] = useState<Pk | null>(null);
  const [ask, setAsk] = useState('');
  const [note, setNote] = useState('');
  const [bag, setBag] = useState<{ name: string; amount: number; until: number } | null>(null);
  const [banner, setBanner] = useState<{ room: string; amount: string } | null>(null);
  const [queue, setQueue] = useState<{ key: number; gift: Gift }[]>([]);
  const [edit, setEdit] = useState<(Room & { image?: string }) | null>(null);
    const [worn, setWorn] = useState<Worn>({});
  const seated = seats.map((x) => x?.uid).filter(Boolean).join(',');
  useEffect(() => { if (seated) framesFor(seated.split(','), (list) => api(`/api/worn?u=${list}`, token)).then(setWorn).catch(() => {}); }, [seated]);
  const live = useRef<any>({ n: 0, key: 0, waiting: {}, heard: new Set(), known: new Set(), queue: Promise.resolve() });

  const call = (t: string, data: object = {}) => new Promise<any>((ok, no) => {
    const l = live.current;
    const id = ++l.n; l.waiting[id] = [ok, no]; l.ws.send(JSON.stringify({ id, t, ...data }));
  });
  const newPc = () => new RTCPeerConnection({ iceServers: live.current.ice, bundlePolicy: 'max-bundle' }) as any;
  const add = (name: string, uid: string | null, line: string, rank?: string) => {
    const key = ++live.current.key;
    setLines((old) => [...old.slice(-49), { key, name, uid, text: line, rank }]);
  };
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  useEffect(() => {
    const t = setInterval(() => { const l = live.current; levels(l.out, l.inp, l.sid, mutedRef.current, l.tracks || {}).then(setTalking).catch(() => {}); }, 350);
    return () => clearInterval(t);
  }, []);
  const stop = () => {
    const l = live.current;
    l.mic?.getTracks().forEach((t: any) => t.stop()); l.out?.close(); l.mic = l.out = null; l.sid = l.seat = undefined; setMuted(false);
  };
  const listen = async (sid: string) => {
    const pc = live.current.inp;
    live.current.pulling = sid;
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
      try { l.ice = [(await call('ice')).iceServers].flat(); l.inp = newPc(); l.tracks = {};
        l.inp.addEventListener('track', (ev: any) => { l.tracks[ev.track.id] = l.pulling; ev.track._setVolume?.(BOOST); });
        await call('state'); } catch (e) { fail(e); }
    };
    ws.onclose = () => add('System', null, 'Disconnected. Leave and join again.');
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data as string);
      if (m.id) {
        const [ok, no] = l.waiting[m.id] || []; delete l.waiting[m.id];
        return m.error ? no?.(new Error(m.error)) : ok?.(m);
      }
      if (m.t === 'chat') return add(m.name, null, m.text, m.rank);
      if (m.t === 'pk') { setAsk(''); setNote(''); return setPk({ mine: m.mine, theirs: m.theirs, until: Date.now() + m.left }); }
      if (m.t === 'pkask') return setAsk(m.from);
      if (m.t === 'bag') return setBag({ name: m.name, amount: m.amount, until: Date.now() + 44000 });
      if (m.t === 'banner') { setBanner(m); return void setTimeout(() => setBanner(null), 40000); }
      if (m.t === 'burst') { setBag(null); return add('Lucky bag', null, `burst! ${m.got.length} people joined`); }
      if (m.t === 'gift') {
        const gift = GIFTS[m.gift];
        if (!gift) return;
        add(m.name, null, `sent ${gift.name} x${m.n} to ${m.to}`, m.rank);
        const key = live.current.key;
        return setQueue((q) => [...q.slice(-4), { key, gift }]);
      }
      if (m.t !== 'state') return;
      setSeats(m.seats); setPeople(m.people);
      if (m.room) setInfo(m.room);
      if (l.seat >= m.seats.length) stop();
      for (const p of m.people as Member[]) if (!l.known.has(p.id)) { l.known.add(p.id); add(p.name, p.uid, 'entered the room', p.rank); }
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
      l.mic = (await mediaDevices.getUserMedia(MIC)) as MediaStream;
      const tx = pc.addTransceiver(l.mic.getAudioTracks()[0], { direction: 'sendonly' });
      await pc.setLocalDescription(await pc.createOffer({}));
      const { answer, sid } = await call('push', { seat, mid: tx.mid, sdp: pc.localDescription.sdp });
      l.sid = sid; l.seat = seat;
      answer.sdp = lowData(answer.sdp);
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
    if (edit!.image) imageChanged(room.id);
    setEdit(null); await call('state');
  };

  return (
    <RoomFrame image={BACKGROUNDS[info.background || 0] ?? null} theme={(info.background || 0) > 3 && (!info.bg_until || info.bg_until > Date.now()) ? info.background! : 0}>
      <View style={s.shade}>
        <Sparkles />
        <View style={s.header}>
          <Image style={s.cover} source={picture('cover', info.id)} />
          <View style={{ flex: 1 }}>
            <Text style={s.bold} numberOfLines={1}>{FLAGS[info.country || ''] || '🌍'} {info.name}</Text>
            {info.id.length === 3 ? <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}><RoomNumber id={info.id} size={18} /><Text style={s.dim}>👥 {people.length}</Text></View> : <Text style={s.dim}>ID {info.no || '…'}  👥 {people.length}</Text>}
          </View>
          {owner && <Button title="⚙️" onPress={() => setEdit({ ...info })} />}
          <Button title="⏻" onPress={onExit} />
        </View>
        <View style={s.wrap}>
          {seats.map((seat, i) => (
            <Pressable key={i} style={s.seat} onPress={() => take(i).catch(fail)} onLongPress={() => seat?.uid && setWho(seat.uid)}>
              <FireSeat talking={!!seat?.sid && talking.split(',').includes(seat.sid)}>
              {seat?.uid && worn[seat.uid] ? <Avatar source={picture('avatar', seat.uid)} size={42} frame={worn[seat.uid]} /> : (
              <View style={s.circle}>{seat?.uid ? <Image style={s.avatar} source={picture('avatar', seat.uid)} /> : <Text style={s.heart}>{seat ? '🎙' : '♡'}</Text>}</View>)}
              </FireSeat>
              <Name rank={seat?.rank} style={s.text} lines={1}>{seat?.name || `No. ${i + 1}`}</Name>
            </Pressable>
          ))}
        </View>
        <ScrollView style={{ flex: 1 }}>
          {lines.map((line) => (
            <Reveal key={line.key}>
            <View style={s.line}>
              {line.uid && <Pressable onPress={() => setWho(line.uid!)}><Image style={s.small} source={picture('avatar', line.uid)} /></Pressable>}
              <Text style={[s.text, { flexShrink: 1 }]}><Name rank={line.rank} style={s.name}>{`${RANK[line.rank || '']?.icon || ''}${line.name}  `}</Name>{line.text}</Text>
            </View>
            </Reveal>
          ))}
        </ScrollView>
        {emoji && <View style={s.panel}><Text style={s.active}>Emojis</Text><Text style={s.dim}>Coming soon</Text></View>}
        {who !== '' && <ProfileCard key={who} uid={who} photo={picture('avatar', who)} load={() => api(`/api/profile/${who}`, token)} close={() => setWho('')} makeOfficial={(remove) => api('/api/official', token, 'POST', { uid: who, remove })} />}
        <Arena pk={pk} ask={ask} note={note} start={(no) => call('pk', { no }).then((r) => setNote(r.wait || '')).catch(fail)} accept={() => call('pkaccept').then(() => setAsk('')).catch(fail)} end={() => call('pkend').catch(() => {})} />
        <LuckyBag bag={bag} banner={banner} go={onGo} grab={() => call('grab').catch(fail)} send={(amount) => call('bag', { amount }).catch(fail)} />
        {gifts && <GiftPanel people={people} send={(gift, to, n) => call('gift', { gift, to, n }).catch(fail)} />}
        <View style={s.bar}>
          <View style={{ flex: 1 }}><Field placeholder="Say something" value={text} onChangeText={setText} onSubmitEditing={say} /></View>
          {['😊', muted ? '🔇' : '🎙', '🎮', '🎁'].map((icon, i) => (
            <Pressable key={i} style={({ pressed }) => [s.orb, pressed && { transform: [{ scale: 0.88 }] }]} onPress={[() => setEmoji(!emoji), mute, soon, () => setGifts(!gifts)][i]}><Text style={s.icon}>{icon}</Text></Pressable>
          ))}
        </View>
        {queue[0] && <GiftFx key={queue[0].key} gift={queue[0].gift} done={() => setQueue((q) => q.slice(1))} />}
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
                <Pressable key={i} onPress={() => setEdit({ ...edit, background: i })}>{b ? <Image source={b} style={[s.thumb, (edit.background || 0) === i && s.chosen]} /> : <RoomBackground style={[s.thumb, (edit.background || 0) === i ? s.chosen : {}]} />}</Pressable>
              ))}
            </View>
            <Text style={s.text}>Mic seats</Text>
            <Choices items={[3, 5, 8]} value={edit.seats} onPick={(n) => setEdit({ ...edit, seats: n })} />
            <Button title="Save" onPress={() => saveRoom().catch(fail)} />
            <Button title="Cancel" onPress={() => setEdit(null)} />
          </View>
        )}
      </Modal>
    </RoomFrame>
  );
}

const s = StyleSheet.create({
  orb: { width: 46, height: 46, borderRadius: 23, marginLeft: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(80,28,92,0.85)', borderWidth: 1, borderColor: '#ffd36b', elevation: 8 },
  screen: { flex: 1, experimental_backgroundImage: 'linear-gradient(180deg, #3a1248 0%, #17102f 45%, #0b0a1e 100%)', backgroundColor: '#140b26', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  shade: { flex: 1, backgroundColor: 'rgba(18,6,34,0.3)', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  fill: { flex: 1, justifyContent: 'space-between' },
  heading: { color: '#ffd36b', fontSize: 22, fontWeight: '700', marginBottom: 8 },
  text: { color: '#fff' }, bold: { color: '#fff', fontWeight: '700' }, dim: { color: '#c3b3dc' }, name: { color: '#ffd36b', fontWeight: '700' },
  input: { borderWidth: 1, borderColor: 'rgba(255,211,107,0.5)', backgroundColor: 'rgba(48,26,78,0.88)', color: '#fff', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, marginVertical: 4 },
  button: { borderWidth: 1, borderColor: '#ffd36b', elevation: 8, backgroundColor: '#b3246b', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, margin: 3, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginVertical: 8 },
  chip: { borderWidth: 1, borderColor: '#6d4a93', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, margin: 4 },
  selected: { backgroundColor: '#b3246b' },
  tile: { width: '31.8%', aspectRatio: 0.85, margin: '0.75%' },
  tag: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.5)', alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 6, margin: 4 },
  floating: { position: 'absolute', right: 8, bottom: 12, backgroundColor: '#b3246b', borderRadius: 28, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cover: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#2a1745' },
  seat: { width: '25%', alignItems: 'center', marginBottom: 10 },
  circle: { width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#ffd36b', backgroundColor: 'rgba(52,22,70,0.8)', alignItems: 'center', justifyContent: 'center' },
  heart: { color: '#ffd36b', fontSize: 28 },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#2a1745' },
  small: { width: 30, height: 30, borderRadius: 15 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 12, padding: 8, marginTop: 6 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  center: { alignItems: 'center', margin: 8 },
  sheet: { marginTop: 'auto', backgroundColor: '#1d1036', padding: 18, paddingBottom: 36, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  thumb: { width: 70, height: 124, borderRadius: 12, margin: 4 },
  icon: { fontSize: 24, textAlign: 'center' },
  top: { flex: 1, alignItems: 'center', backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 6 },
  sub: { paddingVertical: 10, paddingHorizontal: 8 },
  active: { color: C.gold, fontWeight: '700' },
  panel: { borderWidth: 1, borderColor: 'rgba(255,211,107,0.45)', elevation: 8, backgroundColor: C.card, borderRadius: 20, padding: 14, marginTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '25%', alignItems: 'center', marginTop: 14 },
  nav: { flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderColor: C.gold },
  chosen: { borderWidth: 3, borderColor: '#ffd36b' },
});
