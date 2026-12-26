import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Dimensions, FlatList, Image, ImageBackground, Modal, PermissionsAndroid, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { Nav, Pressable, Reveal, Sparkles } from './Motion';
import * as SecureStore from 'expo-secure-store';
import { framesFor, imageChanged, imageNo, keepFrames, frameBus, read, setImages, refreshImages, save as keep } from './cache';
import Settings from './Settings';
import { UpdatePill, useAutoUpdate } from './Update';
import { Club as Level, ClubTrophy, Gifter } from './ClubLevel';
import { DateField } from './DateField';
import { GameHub } from './Games';
import { InviteCard } from './Invite';
import { CountryPicker, Gender, ProfileSetup, Splash, Welcome } from './Auth';
import { Name } from './Name';
import { EmojiPanel, MicEmoji } from './Emoji';
import { isLion, LionDp } from './Lion';
import { GiftFx, GiftPanel, GiftShow, RoyalGift, Spot } from './GiftFx';
import { PeopleStrip, RunningName, shareRoom } from './RoomTop';
import { MsgBox } from './MsgBox';
import { Gift, GIFTS, SHOW_TAB, coins } from './gifts';
import { Marquee, BagButton, BagTop, ProfileCard } from './Social';
import { Arena, Pk, PkBoard } from './Arena';
import { Explore, roomOrder } from './Explore';
import * as Application from 'expo-application';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { mediaDevices, MediaStream, RTCPeerConnection } from 'react-native-webrtc';
import { LAYOUTS, LAYOUT_BASE } from './layouts';
import { P2P_MAX, p2pHub } from './p2p';
import { dataMesh } from './mesh';
import { Combo, PulseBar, PulseEvent } from './pulse';
import { usePkVoice } from './pkvoice';
import { LiveButtons, useLive } from './live';
import { Entry, entryFor, EntryVideo } from './EntryVideo';
import { Followed, LockSheet, RoomGate } from './RoomLock';
const HOST_SEAT = 2; // same as src/lib.rs
import InCallManager from 'react-native-incall-manager';
import { Page, soon } from './screens';
import { C } from './theme';
import { Club, Clubs, CLUB_PIC, clubName, enter, RoomNumber, RoomSearch, RANK } from './Clubs';
import { FireSeat } from './LuxeFx';
import { Luxe, TopCards } from './LuxeCards';
import { ProfilePanels } from './ProfilePanels';
import { BOOST, levels, lowData, MIC } from './voice';
import { FamilyScreen } from './family';
import { Tasks } from './familyhome';
import { RoomBackground } from './RoomBackground';
import { Entrance, Join, MicMenu, Score, ScoreBox, TimerChip, TimerPicker, Trophy, Winner, Winners } from './RoomExtras';
import { Recharge } from './Recharge';
import { DataCenter } from './DataCenter';
import { Avatar, FrameStore, Worn } from './FrameStore';

const URL_ = 'https://zeb-voice.03440512068j.workers.dev';
const BACKGROUNDS = [null, require('./assets/bg1.jpg'), require('./assets/bg2.jpg'), require('./assets/bg3.jpg')];
const FLAGS: Record<string, string> = { Pakistan: '🇵🇰', India: '🇮🇳', Bangladesh: '🇧🇩', 'Saudi Arabia': '🇸🇦', UAE: '🇦🇪', UK: '🇬🇧', USA: '🇺🇸', Nepal: '🇳🇵', China: '🇨🇳', Turkey: '🇹🇷', Malaysia: '🇲🇾', Indonesia: '🇮🇩', Bhutan: '🇧🇹' };
type Room = { id: string; name: string; owner: string; count: number; no?: string; country?: string; background?: number; bg_until?: number;  seats?: number; locked?: boolean; gifts?: number };
type Seat = { id?: string; muted?: boolean; crole?: string; rank?: string; name: string; uid: string | null; sid: string | null } | null;
type Follows = Record<string, { on: boolean; owner?: boolean; role?: string; at: number }>;
type Member = { host?: boolean; crole?: string; rank?: string; id: string; name: string; uid: string | null };
type Profile = { rank?: string; uid?: string; username?: string; dob?: string; country?: string; bio?: string; family?: string; gender?: string; account?: boolean; code?: string; ip?: string; email?: string };
type Line = { mine?: boolean; rank?: string; key: number; name: string; uid: string | null; text: string; gift?: number };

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
async function pickBack() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [2, 1] });
  if (r.canceled) return;
  const image = await ImageManipulator.manipulate(r.assets[0].uri).resize({ width: 600 }).renderAsync();
  return (await image.saveAsync({ base64: true, compress: 0.55, format: SaveFormat.JPEG })).base64;
}
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));
const picture = (kind: 'avatar' | 'cover' | 'back', id: string) => ({ uri: `${URL_}/api/${kind}/${id}?v=${imageNo(id)}` });
// Official and CS rooms have their own fixed picture; other rooms use the uploaded cover.
const roomPic = (id: string) => CLUB_PIC[id] ?? picture('cover', id);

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
  const [sub, setSub] = useState('Popular');
  const [rooms, setRooms] = useState<Room[]>(() => read<Room[]>('rooms', []));
  const [room, setRoom] = useState<Room | null>(null);
  const [photo, setPhoto] = useState<string>();
  const [splash, setSplash] = useState(true);
  const [min, setMin] = useState(false);
  useEffect(() => setMin(false), [room?.id]);
  const update = useAutoUpdate(!!room);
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
  const session = async (t: string) => {
    keep('me', {});
    await SecureStore.setItemAsync('token', t);
    const profile = await api('/api/me', t);
    setMe(profile); setToken(t); setTab(profile.username ? 'Profile' : 'Edit');
    return profile as Profile;
  };
  const login = async (body: object) => {
    const profile = await session((await api('/api/login', '', 'POST', { ...body, guest: token })).token);
    if (!profile.account) throw new Error('The server did not save the login. Check the deployment.');
  };
  const logout = async () => { await session((await api('/api/register', '', 'POST')).token); };
  useEffect(() => { if (token && !room && tab === 'Home') load(); }, [token, room, tab]);
  useEffect(() => { if (token && tab === 'Profile' && Date.now() - meAt.current > 30 * 60000) { meAt.current = Date.now(); api('/api/me', token).then((p: Profile) => { setMe(p); keep('me', p); }).catch(fail); } }, [tab]);

  const main = ['Home', 'Games', 'Explore', 'Message', 'Profile'];
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (room && !min) { setMin(true); return true; }
      if (tab === 'Home') return false;
      setTab(main.includes(tab) ? 'Home' : 'Profile'); return true;
    });
    return () => h.remove();
  }, [tab, room]);

  const save = async () => {
    try { await api('/api/me', token, 'PUT', { ...me, photo }); } catch (e) { setPhoto(undefined); throw e; }
    if (photo) { imageChanged(me.uid!); frameBus.changed?.(true); }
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
    save={async (body) => { await api('/api/me', token, 'PUT', body); const code = (body as { invite?: string }).invite?.trim(); if (code) await api('/api/invite', token, 'POST', { code, device: Application.getAndroidId() }).catch(fail); if ((body as { photo?: string }).photo) { imageChanged(me.uid!); frameBus.changed?.(true); } setMe(await api('/api/me', token)); setTab('Home'); }} />;
  const page = (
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
          <View style={s.bar}>
            {['Recent', 'Following', 'Popular', 'Events'].map((n) => (
              <Pressable key={n} style={s.sub} onPress={() => setSub(n)}><Text style={sub === n ? s.active : s.dim}>{n}</Text></Pressable>
            ))}
          </View>
          {sub === 'Following' ? <Followed load={() => api('/api/room/followed', token, 'POST', {})} cover={roomPic} open={(r) => setRoom(r as Room)} /> : sub === 'Events' ? <Page name={sub} /> : (
          <Clubs request={(path) => api(path, token)}>{(clubs) => {
            // Popular: Official first, then CS rooms and user rooms together, busiest first.
            const mine = rooms.filter((r) => r.id.length > 3);
            const cards = [...(sub === 'Popular' ? clubs : []).map((c) => ({ id: c.id, name: clubName(c), count: c.count, country: c.id === '786' ? 'Pakistan' : c.country, club: c })), ...mine.map((r) => ({ ...r, club: undefined }))];
            if (sub === 'Popular') cards.sort(roomOrder(rooms));
            return (
              <FlatList
                data={cards} numColumns={3} keyExtractor={(r) => r.id} refreshing={false} onRefresh={() => { newImages(true); load(true); }}
                ListEmptyComponent={<Text style={s.dim}>No rooms yet. Pull down to refresh.</Text>}
                renderItem={({ item }) => (
                  <Luxe colors={['#4a1d63', '#2a1745', '#140b26']} style={s.roomTile} onPress={() => (item.club ? enter(item.club, clubs, openClub) : me.username ? setRoom(item as Room) : setTab('Edit'))}>
                    <ImageBackground style={[s.fill, { alignSelf: 'stretch' }]} resizeMode={item.club && item.id !== '786' && item.id !== '100' ? 'stretch' : 'cover'} source={roomPic(item.id)}>
                      <Text style={s.tag}>{(item as Room).locked ? '🔒' : item.club && !item.club.active ? '🔒 Jald' : `🎙 ${item.count}`}</Text>
                      <Text style={s.tag} numberOfLines={1}>{FLAGS[item.country || ''] || '🌍'} {item.name}</Text>
                    </ImageBackground>
                  </Luxe>
                )}
              />
            );
          }}</Clubs>)}
          <Pressable style={s.floating} onPress={() => myRoom().catch(fail)}><Text style={s.bold}>🎙 Your room</Text></Pressable>
        </View>
      ) : tab === 'Profile' ? (
        <ScrollView>
          <View style={s.header}>
            {isLion(me.rank) ? <LionDp source={picture('avatar', me.uid || '')} size={58} /> : <Avatar source={picture('avatar', me.uid || '')} size={58} frame={worn} />}
            <View style={{ flex: 1 }}><Name rank={me.rank} style={s.heading}>{`${RANK[me.rank || '']?.icon || ''}${me.username || 'Guest'}${me.family ? `  【${me.family}】` : ''}`}</Name></View>
            <Button title="Edit" onPress={() => setTab('Edit')} />
          </View>
          <Text selectable style={s.dim}>ID: {me.code || me.uid}</Text>
          <View style={s.bar}>
            {['Contributed', 'Following', 'Followers', 'Visitors'].map((n) => (
              <Pressable key={n} style={s.center} onPress={soon}><Text style={s.bold}>0</Text><Text style={s.dim}>{n}</Text></Pressable>
            ))}
          </View>
          <ProfilePanels open={setTab} />
        </ScrollView>
      ) : tab === 'Edit' ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <Pressable style={s.center} onPress={() => pickImage().then((p) => p && setPhoto(p)).catch(fail)}>
            <Image style={s.avatar} source={photo ? { uri: `data:image/jpeg;base64,${photo}` } : picture('avatar', me.uid || '')} />
            <Text style={s.dim}>Change photo</Text>
          </Pressable>
          <Field placeholder="Username" value={me.username} onChangeText={(username) => setMe({ ...me, username })} />
          <DateField value={me.dob} onPick={(dob) => setMe({ ...me, dob })} />
          <Field placeholder="About you" value={me.bio} onChangeText={(bio) => setMe({ ...me, bio })} />
          <Gender value={me.gender} onPick={(gender) => setMe({ ...me, gender })} />
          <CountryPicker value={me.country} onPick={(country) => setMe({ ...me, country })} />
          <Button title="Save profile" onPress={() => save().catch(fail)} />
        </ScrollView>
      ) : tab === 'Store' || tab === 'Backpack' ? (
        <View style={{ flex: 1 }}>
                    {<FrameStore key={tab} mine={tab === 'Backpack'} photo={picture('avatar', me.uid || '')} request={(path, method, body) => api(path, token, method, body).then((r: any) => { if (path === '/api/store/use') { keepFrames([me.uid!], { [me.uid!]: r.worn }); setWorn(r.worn); frameBus.changed?.(); } return r; })} />}
        </View>
      ) : tab === 'Ruby' ? (
        <Recharge request={(path, method, body) => api(path, token, method, body)} onBack={() => setTab('Profile')} />
      ) : tab === 'Settings' ? (
        <Settings logout={logout} request={(path, method, body) => api(path, token, method, body)} setPassword={(password) => api('/api/password', token, 'POST', { password })} />
      ) : tab === 'Data Center' ? (
        read<Profile>('me', {}).rank?.startsWith('lion') ? <Text style={{ color: '#fff', textAlign: 'center', padding: 40 }}>Not working</Text> : <DataCenter request={(path, method, body) => api(path, token, method, body)} />
      ) : tab === 'Reward' ? (
        <Tasks request={(path, method, body) => api(path, token, method, body)} />
      ) : tab === 'Explore' ? (
        <Explore load={() => api('/api/rooms', token)} cover={roomPic} open={(r) => (me.username ? setRoom(r as Room) : setTab('Edit'))} />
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
          {tab === 'Invite' ? <ScrollView><InviteCard code={me.code} status={() => api('/api/invite', token)} redeem={(code, device) => api('/api/invite', token, 'POST', { code, device })} /></ScrollView> : tab === 'Games' ? <ScrollView><GameHub request={(path, method, body) => api(path, token, method, body)} /></ScrollView> : <Page name={tab} />}
        </View>
      )}
      </Reveal>
      {tab === 'Profile' && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 6 }}>
          <Button title="✏️ Edit profile" onPress={() => setTab('Edit')} />
          <Button title="🖼 Back cover" onPress={() => pickBack().then(async (image) => { if (!image) return; await api('/api/back', token, 'POST', { image }); Alert.alert('Back cover', 'Lag gaya'); }).catch(fail)} />
          <UpdatePill update={update} />
        </View>
      )}
      <Nav items={main} value={tab} onPick={setTab} />
    </View>
  );
  return (
    <View style={{ flex: 1 }}>
      {(!room || min) && page}
      {room && (
        <View style={min ? { width: 0, height: 0, overflow: 'hidden' } : StyleSheet.absoluteFill}>
          <RoomGate key={room.id} id={room.id} onBack={() => setRoom(null)} check={(code) => api('/api/room/access', token, 'POST', { id: room.id, code })}>{(code) => <RoomScreen code={code} update={update} onMin={() => setMin(true)} onGo={(id) => setRoom({ id, name: 'Room', owner: '', count: 0 })} room={room} token={token} owner={room.id === me.uid || !!me.rank?.startsWith('owner')} onExit={() => setRoom(null)} />}</RoomGate>
        </View>
      )}
      {room && min && <Pressable style={s.bubble} onPress={() => setMin(false)}><Image style={s.avatar} source={roomPic(room.id)} /></Pressable>}
    </View>
  );
}

function RoomScreen({ code, room, token, owner, onExit, onGo, onMin, update }: { code: string; onMin: () => void; update: ReturnType<typeof useAutoUpdate>; onGo: (id: string) => void; room: Room; token: string; owner: boolean; onExit: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [menu, setMenu] = useState<'' | 'main' | 'members' | 'pk' | 'bag' | 'timer'>('');
  const [size, setSize] = useState<{ width: number; height: number }>(Dimensions.get('window'));
  const [info, setInfo] = useState<Room>(room);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [people, setPeople] = useState<Member[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState('');
  const [muted, setMuted] = useState(false);
  const [roomMuted, setRoomMuted] = useState(false);
  const roomMutedRef = useRef(false);
  roomMutedRef.current = roomMuted;
  const [followed, setFollowed] = useState(false);
  const [myRoom, setMyRoom] = useState<{ owner?: boolean; role?: string }>({});
  const [video, setVideo] = useState<Entry | null>(null);
  const [, setFresh] = useState(0);
  const [locking, setLocking] = useState(false);
  const follow = (toggle: boolean) => api('/api/room/follow', token, 'POST', { id: room.id, toggle }).then((r: { on: boolean; owner?: boolean; role?: string }) => { setFollowed(r.on); setMyRoom(r); keep('follows', { ...read<Follows>('follows', {}), [room.id]: { ...r, at: Date.now() } }); if (toggle) call('roles').catch(() => {}); });
  const tapHeart = () => (followed && myRoom.role
    ? Alert.alert('Unfollow room', `You will also stop being ${myRoom.role === 'deputy' ? 'Deputy Owner' : 'Admin'} here.`, [{ text: 'Cancel' }, { text: 'Unfollow', onPress: () => follow(true).catch(fail) }])
    : follow(true).catch(fail));
  // DP changes and ended frames: load again.
  const reload = () => {
    newImagesNow();
    const ids = seatsNow.current.map((x) => x?.uid).filter(Boolean) as string[];
    if (ids.length) api(`/api/worn?u=${ids.join(',')}`, token).then((w: Worn) => { keepFrames(ids, w); setWorn(Object.fromEntries(ids.map((i) => [i, w[i] || '']))); }).catch(() => {});
  };
  const imagesAsked = useRef(0);
  const newImagesNow = (wait = 0) => {
    if (Date.now() - imagesAsked.current < wait) return;
    imagesAsked.current = Date.now(); refreshImages(URL_, true).then(() => setFresh((n) => n + 1)).catch(() => {}); };
  useEffect(() => { const t = setInterval(reload, 600000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const old = read<Follows>('follows', {})[room.id];
    if (old && Date.now() - old.at < 86400000) { setFollowed(old.on); setMyRoom(old); } else follow(false).catch(() => {});
  }, []);
  const [talking, setTalking] = useState('');
  const [emoji, setEmoji] = useState(false);
  const [micFx, setMicFx] = useState<Record<string, { id: number; n: number }>>({});
  const [gifts, setGifts] = useState(false);
  const [who, setWho] = useState('');
  const [pick, setPick] = useState<number | null>(null);
  const [power, setPower] = useState(false);
  const [club, setClub] = useState<Level | null>(null);
  const [locks, setLocks] = useState<number[]>([]);
  const [inviting, setInviting] = useState(false);
  const [called, setCalled] = useState<{ seat: number; from: string } | null>(null);
  const [giftTo, setGiftTo] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const [big, setBig] = useState<{ key: number; text: string } | null>(null);
  const [about, setAbout] = useState(false);
  const POWER: Record<string, number> = { owner: 3, deputy: 2, admin: 1 };
  const myRole = people.find((p) => p.uid === read<Profile>('me', {}).uid)?.crole || '';
  const mod = !!POWER[myRole];
  const myUid = read<Profile>('me', {}).uid;
  const [pk, setPk] = useState<Pk | null>(null);
  const [joins, setJoins] = useState<Join[]>([]);
  const [score, setScore] = useState<Score | null>(null);
  const [trophy, setTrophy] = useState(0);
  const [winners, setWinners] = useState<Winner[] | null>(null);
  const scoreNow = useRef<Score | null>(null);
  scoreNow.current = score;
  const [ask, setAsk] = useState('');
  const [note, setNote] = useState('');
  const [bag, setBag] = useState<{ name: string; amount: number; until: number } | null>(null);
  const [banner, setBanner] = useState<{ room: string; amount: string; kind?: string } | null>(null);
  const [queue, setQueue] = useState<{ key: number; gift: Gift; to: Spot | null; n: number; from: { uid?: string; name: string }; got: { uid?: string; name: string } }[]>([]);
  const [typing, setTyping] = useState(false);
  const [atUser, setAtUser] = useState<{ uid: string; name: string } | null>(null);
  const [giftOnly, setGiftOnly] = useState(false);
  const [pop, setPop] = useState<{ uid: string; x: number; y: number; following?: boolean } | null>(null);
  const openPop = (uid: string) => {
    spotOf(uid, (to) => setPop({ uid, x: to?.x || 100, y: to?.y || 200 }));
    api(`/api/profile/${uid}?room=${room.id}`, token).then((p: { following: boolean }) => setPop((old) => (old?.uid === uid ? { ...old, following: p.following } : old))).catch(() => {});
  };
  const rootRef = useRef<React.ComponentRef<typeof View>>(null);
  const seatRefs = useRef<(React.ComponentRef<typeof View> | null)[]>([]);
  const seatsNow = useRef<Seat[]>([]);
  seatsNow.current = seats;
  // Where on the screen the receiver's mic is.
  const spotOf = (uid: string, ready: (to: Spot | null) => void) => {
    const seat = seatRefs.current[seatsNow.current.findIndex((x) => x?.uid === uid)];
    if (!seat || !rootRef.current) return ready(null);
    rootRef.current.measureInWindow((rx, ry) => seat.measureInWindow((x, y, w) => ready({ x: x - rx + w / 2, y: y - ry + 30 })));
  };
  const [edit, setEdit] = useState<(Room & { image?: string }) | null>(null);
    const [worn, setWorn] = useState<Worn>({});
  const seated = seats.map((x) => x?.uid).filter(Boolean).join(',');
  useEffect(() => { if (seated) framesFor(seated.split(','), (list) => api(`/api/worn?u=${list}`, token)).then(setWorn).catch(() => {}); }, [seated]);
  // When a running gift timer ends, show who received the most.
  useEffect(() => {
    if (!score?.live) return;
    if (score.until - Date.now() > 1000) setWinners(null);
    const t = setTimeout(() => {
      const end = scoreNow.current;
      if (!end) return;
      const ids = new Set([...seatsNow.current.map((x) => x?.uid).filter(Boolean) as string[], ...Object.keys(end.points)]);
      const list = [...ids].map((uid) => {
        const seat = seatsNow.current.find((x) => x?.uid === uid);
        return { uid, name: seat?.name || end.names[uid] || 'Guest', rank: seat?.rank, points: end.points[uid] || 0 };
      }).sort((a, b) => b.points - a.points);
      if (list.length) setWinners(list);
    }, Math.max(0, score.until - Date.now()) + 800);
    return () => clearTimeout(t);
  }, [score?.until]);
  const live = useRef<any>({ n: 0, key: 0, waiting: {}, heard: new Set(), known: new Set(), queue: Promise.resolve() });

  const call = (t: string, data: object = {}) => new Promise<any>((ok, no) => {
    const l = live.current;
    if (l.ws?.readyState !== 1) return no(new Error('Room se connection toot gaya hai, dobara jur raha hai. Thori der mein try karein.'));
    const id = ++l.n; l.waiting[id] = [ok, no]; l.ws.send(JSON.stringify({ id, t, ...data }));
  });
  const av = useLive({ net: live, call, people, myUid, quiet: roomMuted });
  const avNow = useRef(av);
  avNow.current = av;
  const [pulse, setPulse] = useState<PulseEvent>({});
  const [combo, setCombo] = useState<{ key: number; gift: number; to: string[] } | null>(null);
  const peopleNow = useRef<Member[]>([]);
  peopleNow.current = people;
  const others = () => peopleNow.current.filter((p) => p.uid !== myUid).map((p) => p.id);
  const gotFrame = (uid: string, photo: boolean) => { if (photo) imageChanged(uid); api(`/api/worn?u=${uid}`, token).then((w: Worn) => { keepFrames([uid], w); setWorn((old) => ({ ...old, [uid]: w[uid] || '' })); setFresh((n) => n + 1); }).catch(() => {}); };
  const gotPeer = (from: string, m: any) => {
    const p = peopleNow.current.find((x) => x.id === from); // name and rank come from the server's list, not the message
    if (!p) return;
    if (m.k === 'frame' && p.uid) return gotFrame(p.uid, !!m.photo);
    if (m.k !== 'chat' || (room.id.length === 24 && !peopleNow.current.some((x) => x.crole))) return;
    const mine = !!m.at && m.at === myUid;
    const body = String(m.text).slice(0, 200);
    add(mine ? `📣 ${p.name} ne aap ko message kiya` : p.name, p.uid, mine ? `\n${body}` : body, p.rank);
    if (mine) setLines((old) => old.map((x, i) => (i === old.length - 1 ? { ...x, mine: true } : x)));
  };
  const newPc = () => new RTCPeerConnection({ iceServers: live.current.ice, bundlePolicy: 'max-bundle' }) as any;
  const pkv = usePkVoice({ net: live, call, newPc, pkUntil: pk && !pk.team ? pk.until : 0, small: people.length <= P2P_MAX, quiet: roomMuted });
  const pkvNow = useRef(pkv);
  pkvNow.current = pkv;
  const add = (name: string, uid: string | null, line: string, rank?: string, gift?: number) => {
    const key = ++live.current.key;
    setLines((old) => [...old.slice(-49), { key, name, uid, text: line, rank, gift }]);
  };
  // Loudspeaker instead of the quiet earpiece; a headset is still used when plugged in.
  useEffect(() => { InCallManager.start({ media: 'video' }); return () => { InCallManager.stop(); }; }, []);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  useEffect(() => {
    const t = setInterval(() => {
      const l = live.current, direct: any[] = l.p2p?.pcs() || [];
      [l.inp, ...direct].forEach((pc) => pc?.getReceivers().forEach((r: any) => { if (r.track) r.track.enabled = !roomMutedRef.current; }));
      Promise.all([levels(l.out, l.inp, l.sid, mutedRef.current, l.tracks || {}), ...direct.map((pc) => levels(null, pc, undefined, true, l.p2p.tracks))])
        .then((all) => setTalking(all.filter(Boolean).join(','))).catch(() => {});
    }, 350);
    return () => clearInterval(t);
  }, []);
  const stop = () => {
    const l = live.current;
    l.mic?.getTracks().forEach((t: any) => t.stop()); l.out?.close(); l.mic = l.out = null; l.sid = l.seat = undefined; l.p2p?.stopSending(); avNow.current.stop(); setMuted(false);
  };
  const listen = async (sid: string) => {
    const pc = live.current.inp;
    live.current.pulling = sid;
    const { offer } = await call('pull', { sid });
    await pc.setRemoteDescription(offer);
    await pc.setLocalDescription(await pc.createAnswer());
    await call('answer', { sdp: pc.localDescription.sdp });
  };

  const [session, setSession] = useState(0);
  useEffect(() => {
    const l = live.current;
    let again: ReturnType<typeof setTimeout> | undefined;
    l.known = new Set(); l.heard = new Set(); l.waiting = {}; l.queue = Promise.resolve();
    const ws = new WebSocket(`${URL_.replace('https', 'wss')}/ws?room=${room.id}&token=${token}&code=${code}`);
    l.ws = ws;
    const viaSfu = (sid: string) => { l.sfu.add(sid); l.queue = l.queue.then(() => listen(sid)).catch(() => { l.heard.delete(sid); setTimeout(() => ws.readyState === 1 && call('state'), 2000); }); };
    l.p2p = p2pHub((to, data) => { call('p2p', { to, data }).catch(() => {}); }, () => l.ice || [], () => l.mic, () => l.sid, viaSfu);
    l.mesh = dataMesh((to, data) => { call('p2p', { to, data }).catch(() => {}); }, () => l.ice || [], (from, msg) => gotPeer(from, msg));
    l.sfu = new Set(); l.direct = true; l.ok = true; l.back = undefined;
    // Back to phone to phone: connect silently first, then swap, so there is no gap.
    const goBack = () => {
      const talk = (l.seats as Seat[]).filter((x) => x?.sid && x.sid !== l.sid && x.id) as NonNullable<Seat>[];
      talk.forEach((x) => l.p2p.listen(x.sid!, x.id!, true));
      l.back = setTimeout(() => {
        l.back = undefined;
        l.queue = l.queue.then(async () => {
          // Stay on the SFU if anything changed: a new speaker, too many mics, or a link that did not open.
          const known = (l.seats as Seat[]).every((x) => !x?.sid || x.sid === l.sid || talk.some((t) => t.sid === x.sid));
          if (!l.ok || !known || !talk.every((x) => l.p2p.connected(x.sid!))) return talk.forEach((x) => l.p2p.drop(x.sid!));
          talk.forEach((x) => l.p2p.unhold(x.sid!));
          l.inp?.close(); newInp(); l.sfu.clear(); l.direct = true;
          await call('unpull');
        }).catch(() => {});
      }, 4500);
    };
    const newInp = () => {
      l.inp = newPc(); l.tracks = {};
      l.inp.addEventListener('track', (ev: any) => { l.tracks[ev.track.id] = l.pulling; ev.track._setVolume?.(BOOST); });
    };
    const ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 30000);
    ws.onopen = async () => {
      l.down = false;
      l.tries = 0;
      try { l.ice = [(await call('ice')).iceServers].flat(); newInp(); l.ice.push({ urls: ['stun:stun.l.google.com:19302'] });
        await call('state'); } catch (e) { fail(e); }
    };
    ws.onclose = () => {
      Object.values(l.waiting as Record<string, [unknown, (e: Error) => void]>).forEach(([, no]) => no(new Error('Connection toot gaya, dobara try karein')));
      l.waiting = {}; stop();
      if (!l.down) { l.down = true; add('System', null, 'Connection toot gaya. Dobara jur raha hai…'); }
      l.tries = (l.tries || 0) + 1;
      again = setTimeout(() => setSession((n) => n + 1), Math.min(60000, 1500 * 2 ** l.tries));
    };
    ws.onmessage = (e) => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data as string);
      if (m.id) {
        const [ok, no] = l.waiting[m.id] || []; delete l.waiting[m.id];
        return m.error ? no?.(new Error(m.error)) : ok?.(m);
      }
      if (m.t === 'club') return setClub(m);
      if (m.t === 'dropped') { stop(); return add('System', null, 'You were removed from the mic.'); }
      if (m.t === 'micinvite') { setCalled(m); return void setTimeout(() => setCalled(null), 5000); }
      if (m.t === 'chat') {
        const mine = !!m.at && m.at === read<Profile>('me', {}).uid;
        add(mine ? `📣 ${m.name} ne aap ko message kiya` : m.name, m.uid || null, mine ? `\n${m.text}` : m.text, m.rank);
        if (mine) setLines((old) => old.map((x, i) => (i === old.length - 1 ? { ...x, mine: true } : x)));
        return;
      }
      if (m.t === 'pk') { setAsk(''); setNote(''); return setPk({ team: m.team, red: m.red, blue: m.blue, mine: m.mine, theirs: m.theirs, until: Date.now() + m.left }); }
      if (m.t === 'pkask') return setAsk(m.from);
      if (m.t === 'score') return setScore(m.off ? null : { until: Date.now() + m.left, live: m.left > 0, points: m.points, names: m.names || {} });
      if (m.t === 'trophy') return setTrophy(m.total);
      if (m.t === 'stage') return setPulse({ stage: Date.now() + m.left });
      if (m.t === 'pulse') return setPulse((old) => ({ ...old, total: m.total, top: m.top }));
      if (m.t === 'stagewin') return setPulse((old) => ({ ...old, win: m.name }));
      if (m.t === 'p2p' && m.data?.ch === 'live') return void avNow.current.signal(m.from, m.data).catch(() => {});
      if (m.t === 'p2p' && m.data?.ch === 'mesh') return void l.mesh?.signal(m.from, m.data).catch(() => {});
      // An offer from the other room (PK) belongs to the PK listener.
      if (m.t === 'p2p' && m.data?.kind === 'offer' && String(m.from).includes('|')) return void pkvNow.current.offer(m.from, m.data)?.catch(() => {});
      if (m.t === 'p2p') return void l.p2p?.signal(m.from, m.data).catch(() => {});
      // The new picture number arrives on the socket, so nobody has to ask for the list.
      if (m.t === 'frame') return gotFrame(m.uid, !!m.photo);
      if (m.t === 'bag') return setBag({ name: m.name, amount: m.amount, until: Date.now() + (m.left ?? 44000) });
      if (m.t === 'banner') { setBanner(m); return void setTimeout(() => setBanner(null), 40000); }
      if (m.t === 'burst') { setBag(null); setBanner({ room: '', amount: '0', kind: 'burst' }); setTimeout(() => setBanner(null), 10000); return add('Lucky bag', null, `burst! ${m.got.length} people joined`); }
      if (m.t === 'emoji') {
        const n = Date.now() + Math.random();
        setMicFx((all) => ({ ...all, [m.uid]: { id: m.emoji, n } }));
        return void setTimeout(() => setMicFx((all) => { if (all[m.uid]?.n !== n) return all; const { [m.uid]: _, ...rest } = all; return rest; }), 3200);
      }
      if (m.t === 'gift') {
        const gift = GIFTS[m.gift];
        if (!gift) return;
        add(m.name, m.from || null, `ne ${m.to} ko ${gift.name} x${m.n} gift kiya`, m.rank, gift.id);
        const key = live.current.key;
        const value = gift.price * m.n;
        if (value >= 100000) {
          setBig({ key, text: `🎁 ${m.name} sent ${gift.name} x${m.n} to ${m.to} · ${coins(value)} Ruby` });
          setTimeout(() => setBig((old) => (old?.key === key ? null : old)), 10000);
        }
        return spotOf(m.uid, (to) => setQueue((q) => [...q.slice(-11), { key, gift, to, n: m.n, from: { uid: m.from, name: m.name }, got: { uid: m.uid, name: m.to } }]));
      }
      if (m.t === 'clear') return setLines([]);
      if (m.t !== 'state') return;
      setSeats(m.seats); setPeople(m.people); setLocks(m.locks || []);
      if (m.room) setInfo(m.room);
      if (l.seat >= m.seats.length) stop();
      // A short banner instead of a chat line. On the first list only my own arrival is shown.
      const first = !l.known.size;
      const fresh = (m.people as Member[]).filter((p) => !l.known.has(p.id));
      fresh.forEach((p) => l.known.add(p.id));
      const show = first ? fresh.filter((p) => p.uid === read<Profile>('me', {}).uid) : fresh;
      if (!first && fresh.length) newImagesNow(300000); // at most once in 5 minutes, however many people join
      if (show.length) setJoins((old) => [...old, ...show].slice(-6));
      if (!l.inp) return;
      l.p2p.keep((m.seats as Seat[]).map((x) => x?.sid).filter(Boolean) as string[]);
      // Phone to phone for up to 3 open mics in a small room; otherwise the SFU.
      l.seats = m.seats;
      const myId = (m.people as Member[]).find((p) => p.uid === read<Profile>('me', {}).uid)?.id;
      if (myId) { if (m.people.length <= P2P_MAX) l.mesh.sync(myId, (m.people as Member[]).map((p) => p.id).filter((i) => i !== myId)); else l.mesh.close(); }
      l.ok = m.people.length <= P2P_MAX && (m.seats as Seat[]).filter((x) => x?.sid && !x.muted).length <= 3;
      if (!l.ok) {
        clearTimeout(l.back); l.back = undefined; l.direct = false;
        (l.sfu as Set<string>).forEach((sid) => { if (!l.p2p.sids().includes(sid)) l.p2p.drop(sid); }); // silent trial links
        for (const sid of l.p2p.sids() as string[]) {
          if (l.sfu.has(sid)) continue;
          l.sfu.add(sid);
          l.queue = l.queue.then(() => listen(sid)).then(() => { setTimeout(() => l.p2p.drop(sid), 400); }).catch(() => { l.sfu.delete(sid); });
        }
      } else if (!l.direct && !l.back) {
        if (!l.sfu.size) l.direct = true;
        else l.back = setTimeout(goBack, 4000);
      }
      for (const seat of m.seats as Seat[]) {
        const sid = seat?.sid;
        if (!sid || sid === l.sid || l.heard.has(sid)) continue;
        l.heard.add(sid);
        if (l.ok && l.direct && seat!.id) l.p2p.listen(sid, seat!.id);
        else viaSfu(sid);
      }
    };
    return () => { clearInterval(ping); clearTimeout(again); ws.onclose = null; ws.close(); stop(); clearTimeout(l.back); l.back = undefined; l.mesh?.close(); l.p2p?.close(); l.inp?.close(); l.inp = undefined; };
  }, [session]);

  const take = async (seat: number) => {
    const l = live.current;
    if (l.seat === seat) { stop(); await call('leave'); return; }
    if (l.out && l.seat !== undefined) { await call('move', { seat }); l.seat = seat; return; }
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
    if (track) { track.enabled = !track.enabled; setMuted(!track.enabled); call('muted', { on: !track.enabled }).catch(() => {}); }
  };
  const say = () => {
    const at = atUser && text.startsWith(`@${atUser.name}`) ? atUser.uid : '';
    const me = people.find((p) => p.uid === myUid);
    const allowed = room.id.length !== 24 || people.some((p) => p.crole);
    if (text.trim()) {
      if (allowed && me && people.length <= P2P_MAX && live.current.mesh?.ready(others())) { live.current.mesh.send({ k: 'chat', text, at }); add(me.name, me.uid, text.slice(0, 200), me.rank); }
      else call('chat', { text, at }).catch(fail);
    }
    setText(''); setAtUser(null);
  };
  const saveRoom = async () => {
    await api('/api/rooms', token, 'POST', edit!);
    if (edit!.image) { imageChanged(room.id); frameBus.changed?.(); }
    setEdit(null); await call('state');
  };

  useEffect(() => { frameBus.changed = (photo?: boolean) => {
    const mesh = live.current.mesh;
    if (peopleNow.current.length <= P2P_MAX && mesh?.ready(others())) { mesh.send({ k: 'frame', photo }); if (myUid) gotFrame(myUid, !!photo); }
    else call('frame', { photo }).catch(() => {});
  }; return () => { frameBus.changed = undefined; }; }, []);
  const loadBalance = () => call('balance').then((r) => setBalance(r.coins)).catch(() => {});
  useEffect(() => { if (gifts) loadBalance(); }, [gifts]);
  const teams = !!pk?.team && pk.until > Date.now();
  const chosen = info.background || 0;
  // Every room uses one of the designs; the picture keeps its own shape, so nothing is stretched or cut.
  const layout = LAYOUTS[chosen - LAYOUT_BASE] ?? LAYOUTS[0];
  const trophySize = 40;
  const onMic = seats.map((x) => x?.uid).filter(Boolean) as string[];
  const show = queue.find((q) => q.gift.tab >= SHOW_TAB);
  const gone = (key: number) => setQueue((all) => all.filter((x) => x.key !== key));
  const face = (who: { uid?: string; name: string }) => ({ name: who.name, photo: who.uid ? picture('avatar', who.uid) : null });
  const clearChat = () => Alert.alert('Messages saaf karein?', 'Room ke sab logon ke liye neeche ke messages hat jayenge.', [{ text: 'Nahi' }, { text: 'Saaf karein', onPress: () => { call('clear').catch(fail); } }]);
  const chairW = Math.min(76, (size.width || 360) / 5 - 2);
  const host = !!people.find((p) => p.uid === read<Profile>('me', {}).uid)?.host;
  const seatView = (i: number) => {
    const seat = seats[i];
    const isHost = i === HOST_SEAT;
    const round = chairW * 0.82;
    const dp = seat?.uid && worn[seat.uid] ? Math.round(round * 0.74) : Math.round(round * 0.9);
    const speaking = !!seat?.sid && !seat.muted && talking.split(',').includes(seat.sid);
    const photo = seat?.uid ? (isLion(seat.rank) ? <LionDp source={picture('avatar', seat.uid)} size={dp - 4} /> : worn[seat.uid] ? <Avatar source={picture('avatar', seat.uid)} size={dp - 4} frame={worn[seat.uid]} />
      : <Image style={{ width: dp, height: dp, borderRadius: dp / 2 }} source={picture('avatar', seat.uid)} />) : null;
    const fx = seat?.uid ? micFx[seat.uid] : undefined;
    const locked = !seat && locks.includes(i);
    return (
      <Pressable key={i} style={[{ width: '20%', alignItems: 'center' }, teams && { borderRadius: 14, backgroundColor: i < 5 ? 'rgba(229,57,80,0.45)' : 'rgba(30,136,229,0.45)' }]} onPress={() => live.current.seat === i && myUid ? openPop(myUid) : seat?.uid ? openPop(seat.uid) : setPick(i)}>
        <View ref={(v) => { seatRefs.current[i] = v; }} collapsable={false} style={{ width: chairW, height: round + 4, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: round, height: round, borderRadius: round / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(40,30,60,0.45)', borderWidth: speaking ? 2.5 : 1, borderColor: speaking ? '#2dff88' : isHost ? '#ffd36b' : 'rgba(255,255,255,0.35)' }}>
            {seat ? photo || <Text style={s.heart}>🎙</Text> : <Text style={{ fontSize: round * 0.38, opacity: 0.75 }}>{locked ? '🔒' : '🎙'}</Text>}
          </View>
          {seat && (speaking || seat.muted) && <View style={{ position: 'absolute', right: 2, bottom: 0, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: seat.muted ? '#d92d4b' : '#12b866' }}><Text style={{ fontSize: 11 }}>{seat.muted ? '🔇' : '🎙'}</Text></View>}
          {fx && <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}><MicEmoji key={fx.n} id={fx.id} size={chairW * 1.08} /></View>}
        </View>
        <Name rank={seat?.rank} style={s.seatName} lines={1}>{seat?.name || (locked ? 'Locked' : isHost ? 'Host' : String(i + 1))}</Name>
        {score && seat?.uid && <ScoreBox points={score.points[seat.uid] || 0} />}
      </Pressable>
    );
  };
  const boss = !!read<Profile>('me', {}).rank?.startsWith('owner');
  const openEdit = () => { setMenu(''); if (info.id.length === 3) return Alert.alert('Room settings', 'Ready-made room ka naam, picture aur background fixed hain.'); setEdit({ ...info }); };
  const later = () => { setMenu(''); Alert.alert('Coming soon', 'This feature is coming in the next update.'); };
  const own = (fn: () => void) => () => (owner ? fn() : Alert.alert('Room settings', 'Only the room owner can change this.'));
  const [BLUE, PINK, ORANGE, GREEN] = ['#4a62ea', '#b354b8', '#e2700f', '#139457'];
  const tiles: [string, string, string, () => void][] = [
    ['👥', 'Members', BLUE, () => setMenu('members')], ['🚫', 'Kick', BLUE, later], ['⭐', 'Admins', BLUE, later], ['🛋️', 'Seat settings', BLUE, own(openEdit)],
    [roomMuted ? '🔇' : '🔊', roomMuted ? 'Unmute room' : 'Mute room', PINK, () => { setRoomMuted(!roomMuted); setMenu(''); }], ['🪄', 'Voice FX', PINK, later], ['🆚', 'Room PK', PINK, () => setMenu('pk')], ['✏️', 'Edit room', ORANGE, own(openEdit)],
    ['🔓', 'Room lock', ORANGE, () => { setMenu(''); if (info.id.length === 3) Alert.alert('Room lock', 'Official and CS rooms can never be locked.'); else setLocking(true); }], ['⏱️', 'Timer', ORANGE, () => (mod ? setMenu('timer') : Alert.alert('Timer', 'Only the room Owner, Deputy Owner or an admin can use the timer.'))], ['🎨', 'Background', ORANGE, own(openEdit)], ['🧮', 'Calculator', ORANGE, later],
    ['⚡', 'Pulse round', GREEN, () => { setMenu(''); call('stage').catch(fail); }], ['🎁', 'Lucky packet', GREEN, () => setMenu('bag')], ['📣', 'Gather members', GREEN, later], ['🪑', 'Free seat', GREEN, later],
  ];
  return (
    <View style={s.fill}>
      <View ref={rootRef} collapsable={false} style={[s.shade, { backgroundColor: '#0d0620' }]} onLayout={(e) => setSize(e.nativeEvent.layout)}>
        <Image source={layout.image} style={StyleSheet.absoluteFill as object} resizeMode="cover" />
        <View style={s.header}>
          <Pressable onPress={() => setAbout(true)} style={s.plate}>
            <Image style={s.cover} source={roomPic(info.id)} />
            <View style={{ flex: 1 }}>
              <RunningName text={`${FLAGS[info.country || ''] || '🌍'} ${info.name}`} />
              {info.id.length === 3 ? <RoomNumber id={info.id} size={15} /> : <Text style={[s.dim, { fontSize: 11 }]}>ID:{info.no || '…'}</Text>}
            </View>
          </Pressable>
          <View style={{ flex: 1 }} />
          {!myRoom.owner && <Pressable hitSlop={8} onPress={tapHeart}><Text style={{ fontSize: 22 }}>{followed ? '❤️' : '🖤'}</Text></Pressable>}
          <Pressable hitSlop={8} onPress={() => shareRoom(info.name, info.no || info.id.slice(0, 6))}><Text style={s.icon}>↗</Text></Pressable>
          <Pressable onPress={() => setMenu('main')}><Image style={s.tool} source={require('./assets/ui/gear.png')} /></Pressable>
          <Pressable onPress={() => setPower(true)}><Image style={s.tool} source={require('./assets/ui/leave.png')} /></Pressable>
        </View>
        <View style={{ height: 52, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' }}>
          <Trophy total={trophy} top={12} size={trophySize} load={() => call('board')} photo={(uid) => picture('avatar', uid)} />
          <PeopleStrip onMic={onMic} people={people} photo={(uid) => picture('avatar', uid)} open={setWho} code={(uid) => api(`/api/profile/${uid}?room=${room.id}`, token).then((x: { code?: string }) => x.code || uid)} />
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, marginHorizontal: -6 }}>{seats.map((_, i) => seatView(i))}</View>
        {called && <Pressable style={s.button} onPress={() => { const c = called; setCalled(null); take(c.seat).catch(fail); }}><Text style={s.bold}>🎙 {called.from} invited you to mic {called.seat + 1}. Accept</Text></Pressable>}
        {pk && <PkBoard pk={pk} mod={mod} end={() => call('pkend').catch(() => {})} stop={() => call('pkstop').catch(fail)} />}
        <PulseBar call={call} ev={pulse} pkUntil={pk?.until} />
        {combo && <Combo key={combo.key} last={combo} call={call} done={() => { setCombo(null); setTimeout(loadBalance, 1500); }} />}
        {big && <Marquee key={big.key} text={big.text} />}
        {ask !== '' && !playing && <Pressable style={s.button} onPress={() => call('pkaccept').then(() => setAsk('')).catch(fail)}><Text style={s.bold}>⚔️ PK invite. Tap to accept</Text></Pressable>}
        <BagTop bag={bag} banner={banner} go={onGo} grab={() => call('grab').catch(fail)} />
        {update.ready && <Pressable style={s.button} onPress={update.apply}><Text style={s.bold}>🚀 Update now</Text></Pressable>}
        {(mod || boss) && <Pressable hitSlop={8} onPress={clearChat} style={s.basket}><Text style={{ fontSize: 17 }}>🗑️</Text></Pressable>}
        <ScrollView style={{ flex: 1 }}>
          {lines.map((line) => (
            <Reveal key={line.key}>
            <View style={[s.line, line.mine && { borderWidth: 2, borderColor: '#ffd36b', backgroundColor: 'rgba(179,36,107,0.6)' }]}>
              {line.uid && <Pressable onPress={() => setWho(line.uid!)}><Image style={s.small} source={picture('avatar', line.uid)} /></Pressable>}
              <Text style={[s.chatText, { flexShrink: 1 }]}><Name rank={line.rank} style={s.name}>{`${line.name} `}</Name>{line.text}</Text>
              {line.gift !== undefined && GIFTS[line.gift] && <Image source={GIFTS[line.gift].image} style={{ width: 40, height: 40 }} resizeMode="contain" />}
            </View>
            </Reveal>
          ))}
        </ScrollView>
        {score && <TimerChip until={score.until} stop={mod ? () => call('score', { mins: 0 }).catch(fail) : undefined} />}
        {joins[0] && !video && <Entrance key={joins[0].id} who={joins[0]} photo={joins[0].uid ? picture('avatar', joins[0].uid) : undefined} done={() => { setVideo(entryFor(joins[0].rank)); setJoins((old) => old.slice(1)); }} />}
        {video && <EntryVideo key={video} kind={video} done={() => setVideo(null)} />}
        {winners && <Winners list={winners} photo={(uid) => picture('avatar', uid)} close={() => setWinners(null)} />}
        {emoji && <EmojiPanel pick={(id) => { setEmoji(false); call('emoji', { emoji: id }).catch(fail); }} />}
        {pop && (
          <Pressable style={[StyleSheet.absoluteFill, { zIndex: 25, elevation: 25 }]} onPress={() => setPop(null)}>
            <View style={{ position: 'absolute', top: pop.y + 45, left: Math.max(8, Math.min(size.width - 188, pop.x - 90)), width: 180, backgroundColor: '#0d0a26', borderRadius: 16, padding: 6 }}>
              <Pressable style={{ padding: 12 }} onPress={() => { setWho(pop.uid); setPop(null); }}><Text style={s.bold}>👤 View profile</Text></Pressable>
              {pop.uid === myUid
                ? <>
                    {seats.some((x) => x?.uid === myUid) && <Pressable style={{ padding: 12 }} onPress={() => { setPop(null); mute(); }}><Text style={s.bold}>{muted ? '🎙 Unmute my mic' : '🔇 Mute my mic'}</Text></Pressable>}
                    <Pressable style={{ padding: 12 }} onPress={() => { setPop(null); setRoomMuted(!roomMuted); }}><Text style={s.bold}>{roomMuted ? '🔊 Unmute room' : '🔈 Mute room'}</Text></Pressable>
                    {seats.some((x) => x?.uid === myUid) && <Pressable style={{ padding: 12 }} onPress={() => { setPop(null); stop(); call('leave').catch(fail); }}><Text style={s.bold}>⬇️ Leave the mic</Text></Pressable>}
                    <Pressable style={{ padding: 12 }} onPress={onExit}><Text style={[s.bold, { color: '#ff6b81' }]}>🚪 Leave room</Text></Pressable>
                  </>
                : <Pressable style={{ padding: 12 }} onPress={() => { const uid = pop.uid; setPop(null); api('/api/follow', token, 'POST', { uid }).then((r: { following: boolean }) => Alert.alert('Zeb Voice', r.following ? 'Follow ho gaya ✅' : 'Unfollow ho gaya')).catch(fail); }}><Text style={s.bold}>{pop.following ? '✓ Unfollow' : '➕ Follow'}</Text></Pressable>}
            </View>
          </Pressable>
        )}
        {who !== '' && <ProfileCard key={who} uid={who} back={picture('back', who)} photo={picture('avatar', who)} frame={worn[who]} self={who === myUid} leave={onExit} report={(reason) => api('/api/report', token, 'POST', { uid: who, reason })} mention={(name) => { setAtUser({ uid: who, name }); setText(`@${name} `); setWho(''); setTyping(true); }} load={() => api(`/api/profile/${who}?room=${room.id}`, token)} close={() => setWho('')} follow={() => api('/api/follow', token, 'POST', { uid: who })}
          gift={who !== myUid && people.some((p) => p.uid === who) ? () => { setGiftTo(who); setGiftOnly(true); setGifts(true); setWho(''); } : undefined}
          drop={seats.some((x) => x?.uid === who) && (boss || ((POWER[myRole] || 0) > (POWER[people.find((p) => p.uid === who)?.crole || ''] || 0) && !people.find((p) => p.uid === who)?.rank?.startsWith('owner'))) ? () => { call('drop', { uid: who }).catch(fail); setWho(''); } : undefined}
          deputy={!owner} setRole={(owner || myRole === 'deputy') && who !== room.id && who !== myUid ? (role) => api('/api/club/role', token, 'POST', { uid: who, role, room: room.id }).then(() => call('roles')) : undefined} makeOfficial={(remove) => api('/api/official', token, 'POST', { uid: who, remove })} />}
        {locking && <LockSheet close={() => setLocking(false)} save={(c) => api('/api/room/lock', token, 'POST', { id: room.id, code: c }).then((r: { locked: boolean }) => { setLocking(false); Alert.alert('Room lock', r.locked ? 'Room locked 🔒' : 'Room unlocked 🔓'); }).catch(fail)} />}
        <LiveButtons live={av} seated={seats.some((x) => x?.uid === myUid)} />
        {gifts && <Pressable style={[StyleSheet.absoluteFill, { zIndex: 20, elevation: 20 }]} onPress={() => { setGifts(false); setGiftOnly(false); setGiftTo(''); }} />}
        {gifts && <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 21, elevation: 21 }}><GiftPanel balance={balance} key={giftTo} first={giftTo} people={people.filter((p) => p.uid !== myUid && (!giftOnly || p.uid === giftTo))} photo={(uid) => picture('avatar', uid)} close={() => { setGifts(false); setGiftOnly(false); setGiftTo(''); }} send={(gift, to) => { setGifts(false); setGiftOnly(false); setGiftTo(''); (async () => { for (const uid of to) await call('gift', { gift, to: uid, n: 1 }); })().then(() => { setCombo({ key: Date.now(), gift, to }); loadBalance(); }).catch(fail); }} /></View>}
        {typing && <MsgBox text={text} setText={setText} send={() => { say(); setTyping(false); }} close={() => setTyping(false)} />}
        <View style={s.bar}>
          <Pressable style={{ flex: 1, height: 42 }} onPress={() => setTyping(true)}><Image source={require('./assets/ui/send_msg.png')} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></Pressable>
          {([['emoji', () => (live.current.seat == null ? Alert.alert('Emoji', 'Emoji ke liye pehle mic par aayein') : setEmoji(!emoji))], ['mic', mute], ['game', () => setPlaying(true)], ['gift', () => { setGiftOnly(false); setGiftTo(''); setGifts(!gifts); }]] as const).map(([name, press]) => (
            <Pressable key={name} style={({ pressed }) => [s.pic, pressed && { transform: [{ scale: 0.88 }] }]} onPress={press}>
              <Image style={s.pic} source={ICONS[name]} />
              {name === 'mic' && muted && <Text style={s.off}>🚫</Text>}
            </Pressable>
          ))}
        </View>
        <Modal visible={playing} animationType="slide" onRequestClose={() => setPlaying(false)}>
          <ScrollView style={{ backgroundColor: '#12062a' }}><Button title="✕ Back to room" onPress={() => setPlaying(false)} /><GameHub request={(path, method, body) => api(path, token, method, body)} /></ScrollView>
        </Modal>
        {menu !== '' && (
          <Modal transparent animationType="slide" onRequestClose={() => setMenu('')}>
            <Pressable style={{ flex: 1 }} onPress={() => setMenu('')} />
            <View style={[s.sheet, { backgroundColor: '#161b40' }]}>
              <Text style={[s.heading, { marginBottom: 14 }]}>{menu === 'main' ? 'Room settings' : menu === 'members' ? 'Members' : menu === 'pk' ? 'Room PK' : menu === 'timer' ? 'Gift timer' : 'Lucky packet'}</Text>
              {menu === 'main' && <View style={s.grid}>{tiles.map(([icon, label, color, press]) => (
                <Pressable key={label} style={{ width: '25%', alignItems: 'center', marginBottom: 14 }} onPress={press}>
                  <View style={[s.tile, { backgroundColor: color }]}><Text style={{ fontSize: 26 }}>{icon}</Text></View>
                  <Text style={[s.text, { textAlign: 'center' }]}>{label}</Text>
                </Pressable>
              ))}</View>}
              {menu === 'members' && <ScrollView style={{ maxHeight: 320 }}>{people.filter((p) => p.uid).map((p) => <Button key={p.id} title={p.name} onPress={() => { setMenu(''); setWho(p.uid!); }} />)}</ScrollView>}
              {menu === 'pk' && <Arena pk={pk} ask={ask} note={note} team={() => call('pk', { team: true }).then(() => setMenu('')).catch(fail)} start={(no) => call('pk', { no }).then((r) => setNote(r.wait || '')).catch(fail)} accept={() => call('pkaccept').then(() => { setAsk(''); setMenu(''); }).catch(fail)} />}
              {menu === 'timer' && <TimerPicker start={(mins) => call('score', { mins }).then(() => setMenu('')).catch(fail)} />}
              {menu === 'bag' && <BagButton send={(amount) => call('bag', { amount }).then(() => setMenu('')).catch(fail)} />}
            </View>
          </Modal>
        )}
        {power && (
          <Modal transparent animationType="fade" onRequestClose={() => setPower(false)}>
            <Pressable style={s.veil} onPress={() => setPower(false)}>
              <View style={s.card}>
                <Image style={{ width: 56, height: 56 }} source={require('./assets/ui/leave.png')} />
                <Text style={s.heading}>Leave this room?</Text>
                <Text style={s.dim}>The room stays live for everyone else.</Text>
                <Pressable style={s.green} onPress={() => { setPower(false); onMin(); }}><Text style={s.bold}>⤡  Minimize</Text></Pressable>
                <Pressable style={s.green} onPress={onExit}><Text style={s.bold}>⎋  Leave Room</Text></Pressable>
              </View>
            </Pressable>
          </Modal>
        )}
        {pick !== null && (
          <MicMenu close={() => { setPick(null); setInviting(false); }} items={inviting
            ? [...people.filter((p) => p.uid && !seats.some((x) => x?.uid === p.uid)).map((p) => ({ icon: '👤', label: p.name, press: () => { call('invite', { uid: p.uid, seat: pick }).catch(fail); setPick(null); setInviting(false); } })),
              { icon: '↩', label: 'Back', press: () => setInviting(false) }]
            : [
              ...((pick !== HOST_SEAT || host) && (mod || !locks.includes(pick)) ? [{ icon: '🎙', label: 'Take the mic', press: () => { const i = pick; setPick(null); take(i).catch(fail); } }] : []),
              ...(mod ? [
                { icon: locks.includes(pick) ? '🔓' : '🔒', label: locks.includes(pick) ? 'Unlock the mic' : 'Lock the mic', press: () => { call('lock', { seat: pick, on: !locks.includes(pick) }).catch(fail); setPick(null); } },
                { icon: '📨', label: 'Invite to the mic', press: () => setInviting(true) },
              ] : [{ icon: '✕', label: locks.includes(pick) ? 'This mic is locked' : 'Cancel', press: () => setPick(null) }]),
            ]} />
        )}
        {about && (
          <Modal transparent animationType="slide" onRequestClose={() => setAbout(false)}>
            <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' }} onPress={() => setAbout(false)} />
            <View style={[s.sheet, { alignItems: 'center', gap: 6 }]}>
              <Image style={{ width: 96, height: 96, borderRadius: 24, borderWidth: 3, borderColor: '#ffd36b' }} source={roomPic(info.id)} />
              <Text style={s.heading}>{info.name}</Text>
              <Text style={s.text}>Room ID {info.no || info.id.slice(0, 6)} · {info.country || '🌍'} · Level {club?.level || 1}</Text>
              <Button title="👑 Owner profile" onPress={() => { setAbout(false); setWho(info.id); }} />
              {owner && <Button title="✏️ Edit room" onPress={() => { setAbout(false); openEdit(); }} />}
            </View>
          </Modal>
        )}
        {queue.filter((q) => q.gift.tab < SHOW_TAB).map((q, i) => <GiftFx key={q.key} gift={q.gift} to={q.to} quiet={roomMuted || i > 0} done={() => gone(q.key)} />)}
        {show && (show.gift.video
          ? <RoyalGift key={show.key} video={show.gift.video} quiet={roomMuted} done={() => gone(show.key)} />
          : <GiftShow key={show.key} gift={show.gift} count={show.n} from={face(show.from)} to={face(show.got)} quiet={roomMuted} done={() => gone(show.key)} />)}
      </View>
      <Modal visible={!!edit} transparent animationType="slide" onRequestClose={() => setEdit(null)}>
        {edit && (
          <ScrollView style={{ marginTop: 80 }} contentContainerStyle={s.sheet}>
            <Text style={s.heading}>Edit room</Text>
            <Field placeholder="Room name (max 24)" value={edit.name} onChangeText={(name) => setEdit({ ...edit, name: Array.from(name).slice(0, 24).join('') })} />
            <Button title={edit.image ? 'Room image selected ✓' : 'Upload room image'} onPress={() => pickImage().then((image) => image && setEdit({ ...edit, image })).catch(fail)} />
            <Text style={s.text}>Room background</Text>
            <View style={s.wrap}>
              {LAYOUTS.map((l, i) => <Pressable key={i} onPress={() => setEdit({ ...edit, background: LAYOUT_BASE + i, seats: 8 })}><Image source={l.image} style={[{ width: 72, height: 128, margin: 4, borderRadius: 8 }, edit.background === LAYOUT_BASE + i && s.chosen]} /></Pressable>)}
            </View>
            <Button title="Save" onPress={() => saveRoom().catch(fail)} />
            <Button title="Cancel" onPress={() => setEdit(null)} />
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

const ICONS = { emoji: require('./assets/ui/emoji.png'), mic: require('./assets/ui/mic.png'), game: require('./assets/ui/game.png'), gift: require('./assets/ui/gift.png') };

const s = StyleSheet.create({
  tool: { width: 38, height: 38 },
  pic: { width: 44, height: 44, marginLeft: 4 },
  off: { position: 'absolute', right: -2, bottom: -2, fontSize: 18 },
  tile: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#4a5ae8', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  veil: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 18 },
  card: { backgroundColor: '#0f1030', borderRadius: 26, borderWidth: 1, borderColor: '#2fbf82', padding: 22, alignItems: 'center', gap: 10 },
  green: { alignSelf: 'stretch', alignItems: 'center', padding: 15, borderRadius: 30, backgroundColor: '#1f9d68' },
  role: { color: '#fff', fontSize: 9, fontWeight: '900', backgroundColor: '#6a1b9a', borderRadius: 8, paddingHorizontal: 5, overflow: 'hidden' },
  dock: { flexDirection: 'row', gap: 8, marginTop: 8, padding: 8, borderRadius: 22, backgroundColor: 'rgba(30,14,54,0.95)', borderWidth: 1, borderColor: '#ffd36b', borderBottomWidth: 6, elevation: 16 },
  dockBox: { flex: 1, justifyContent: 'center', padding: 6, borderRadius: 16, backgroundColor: '#3b1d63', borderBottomWidth: 4, borderColor: '#1b0b33', elevation: 8 },
  bubble: { position: 'absolute', right: 12, bottom: 100, padding: 4, borderRadius: 30, backgroundColor: '#b3246b', borderWidth: 2, borderColor: '#ffd36b', elevation: 20 },
  orb: { width: 46, height: 46, borderRadius: 23, marginLeft: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(80,28,92,0.85)', borderWidth: 1, borderColor: '#ffd36b', elevation: 8 },
  screen: { flex: 1, experimental_backgroundImage: 'linear-gradient(180deg, #3a1248 0%, #17102f 45%, #0b0a1e 100%)', backgroundColor: '#140b26', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  shade: { flex: 1, backgroundColor: 'rgba(18,6,34,0.3)', paddingTop: 44, paddingHorizontal: 10, paddingBottom: 28 },
  fill: { flex: 1, justifyContent: 'space-between' },
  heading: { color: '#ffd36b', fontSize: 22, fontWeight: '700', marginBottom: 8 },
  seatName: { color: '#fff', fontSize: 11 },
  chatText: { color: '#fff', fontSize: 12 },
  text: { color: '#fff' }, bold: { color: '#fff', fontWeight: '700' }, dim: { color: '#c3b3dc' }, name: { color: '#ffd36b', fontWeight: '700' },
  input: { borderWidth: 1, borderColor: 'rgba(255,211,107,0.5)', backgroundColor: 'rgba(48,26,78,0.88)', color: '#fff', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, marginVertical: 4 },
  button: { borderWidth: 1, borderColor: '#ffd36b', elevation: 8, backgroundColor: '#b3246b', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, margin: 3, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginVertical: 8 },
  chip: { borderWidth: 1, borderColor: '#6d4a93', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8, margin: 4 },
  selected: { backgroundColor: '#b3246b' },
  roomTile: { width: '31.8%', aspectRatio: 0.85, margin: '0.75%' },
  tag: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.5)', alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 6, margin: 4 },
  floating: { position: 'absolute', right: 8, bottom: 12, backgroundColor: '#b3246b', borderRadius: 28, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  plate: { width: '56%', flexDirection: 'row', alignItems: 'center', gap: 7, padding: 3, paddingRight: 10, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.45)' },
  basket: { alignSelf: 'flex-start', marginTop: 6, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  cover: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2a1745' },
  seat: { width: '25%', alignItems: 'center', marginBottom: 10 },
  circle: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: '#ffd36b', backgroundColor: 'rgba(52,22,70,0.8)', alignItems: 'center', justifyContent: 'center' },
  heart: { color: '#ffd36b', fontSize: 22 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#2a1745' },
  small: { width: 24, height: 24, borderRadius: 12 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'center', alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.4)', borderRadius: 10, padding: 5, marginTop: 4 },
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
