import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Dimensions, Easing, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Name } from './Name';
import { read } from './cache';
import { Avatar } from './FrameStore';
import { coins } from './gifts';

const MEDALS: Record<string, number> = { deputy: require('./assets/medals/deputy.png'), owner: require('./assets/medals/owner.png'), official: require('./assets/medals/official.png'), coinseller: require('./assets/medals/coinseller.png'), cs: require('./assets/medals/cs.png'), manager: require('./assets/medals/manager.png'), bdadmin: require('./assets/medals/bdadmin.png'), agency: require('./assets/medals/agency.png') };

export function Medals({ list }: { list: string[] }) {
  const t = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([1.12, 1].map((toValue) => Animated.timing(t, { toValue, duration: 700, useNativeDriver: true }))));
    a.start();
    return () => a.stop();
  }, []);
  return <View style={s.row}>{list.filter((m) => MEDALS[m] && !(m === 'official' && list.includes('owner'))).map((m) => <Animated.Image key={m} source={MEDALS[m]} resizeMode="contain" style={{ width: 62, height: 46, transform: [{ scale: t }] }} />)}</View>;
}


export const ROOM_ROLES: Record<string, string> = { owner: '👑 Room Owner', deputy: '⭐ Deputy Owner', admin: '🛡 Admin' };

type CardProps = { uid: string; photo: { uri: string }; frame?: string; self: boolean; load: () => Promise<any>; close: () => void; follow: () => Promise<{ following: boolean; followers: number }>;
  gift?: () => void; mention: (name: string) => void; leave: () => void; report: (reason: string) => Promise<unknown>; drop?: () => void; setRole?: (role: string) => Promise<unknown>; deputy?: boolean; makeOfficial: (remove: boolean) => Promise<unknown> };

const REASONS = ['Gaali / abuse', 'Harassment', 'Spam', 'Fraud / scam', 'Ganda content', 'Fake profile'];
export const nextUpdate = () => Alert.alert('Messages', 'Next update mein aayega.');

export function ProfileCard({ uid, photo, frame, self, load, close, follow, gift, mention, leave, report, drop, setRole, deputy, makeOfficial }: CardProps) {
  const [p, setP] = useState<any>();
  const [menu, setMenu] = useState<'' | 'dots' | 'report' | 'manage'>('');
  const fail = (e: any) => Alert.alert('Problem', e.message);
  useEffect(() => { load().then(setP).catch(close); }, []);
  const item = (title: string, press: () => void, red = false) => <Pressable key={title} style={s.item} onPress={press}><Text style={[s.name, red && { color: '#ff6b81' }]}>{title}</Text></Pressable>;
  const icon = (label: string, press: () => void) => <Pressable accessibilityLabel={label} style={s.icon} onPress={press}><Text style={s.big}>{label}</Text></Pressable>;
  const boss = read<{ rank?: string }>('me', {}).rank === 'owner' && p?.rank !== 'owner';
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <Pressable style={s.back} onPress={close}>
        <View onStartShouldSetResponder={() => true} style={s.card}>
          <Pressable style={s.dots} onPress={() => setMenu(menu ? '' : 'dots')}><Text style={s.big}>•••</Text></Pressable>
          {frame ? <Avatar source={photo} size={80} frame={frame} /> : <View style={s.ring}><Image source={photo} style={s.photo} /></View>}
          {!p ? <Text style={s.dim}>Loading…</Text> : <>
            <Name rank={p.rank} style={s.name}>{p.username || 'Guest'}</Name>
            {!!ROOM_ROLES[p.crole] && <Text style={s.pill}>{ROOM_ROLES[p.crole]}</Text>}
            <Text style={s.text}>ID: {p.code || uid}</Text>
            <Text style={s.dim}>{p.country} {p.gender} · Family: {p.family || 'None'}</Text>
            {!!p.bio && <Text style={s.text}>{p.bio}</Text>}
            <Medals list={p.crole === 'deputy' ? ['deputy', ...p.medals] : p.medals} />
            <View style={s.stats}>
              {([['Followers', p.followers], ['Following', p.follows], ['Received', p.received], ['Contributed', p.contributed]] as const).map(([label, n]) => (
                <View key={label} style={{ flex: 1, alignItems: 'center' }}><Text style={s.big}>{coins(n || 0)}</Text><Text style={s.dim}>{label}</Text></View>
              ))}
            </View>
            <View style={s.row}>
              {!self && icon('@', () => mention(p.username || 'Guest'))}
              {icon('💬', nextUpdate)}
              {!self && gift && icon('🎁', gift)}
              {!self && <Pressable style={s.act} onPress={() => follow().then((f) => setP({ ...p, ...f })).catch(fail)}><Text style={s.name}>{p.following ? '✓ Following' : 'Follow'}</Text></Pressable>}
            </View>
          </>}
          {!!menu && <View style={s.menu}>
            {menu === 'dots' && (self ? item('Leave room', leave, true) : <>
              {item('Report', () => setMenu('report'), true)}
              {(drop || setRole || boss) && item('Manage', () => setMenu('manage'))}
            </>)}
            {menu === 'report' && <>
              <Text style={s.dim}>Report ki wajah chunein</Text>
              {REASONS.map((r) => item(r, () => report(r).then(() => { setMenu(''); Alert.alert('Report', 'Report Officials ko bhej di gayi.'); }).catch(fail)))}
            </>}
            {menu === 'manage' && <>
              {drop && item('Remove from mic', drop)}
              {setRole && [['admin', 'Make admin'], ['deputy', 'Make Deputy Owner'], ['none', 'Remove role']].filter(([role]) => !deputy || role !== 'deputy').map(([role, title]) =>
                item(title, () => setRole(role).then(() => { close(); Alert.alert('Zeb Voice', 'Done ✅'); }).catch(fail)))}
              {boss && item(p.rank === 'official' ? 'Remove Official' : 'Make Official', () => makeOfficial(p.rank === 'official').then(close).catch(fail))}
            </>}
          </View>}
        </View>
      </Pressable>
    </Modal>
  );
}

type BagInfo = { name: string; amount: number; until: number } | null;
type Banner = { room: string; amount: string; kind?: string } | null;

// A banner that keeps sliding across the screen.
export function Marquee({ text, onPress }: { text: string; onPress?: () => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const w = Dimensions.get('window').width;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(x, { toValue: 1, duration: 7000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, []);
  return (
    <Pressable onPress={onPress} style={[s.banner, { overflow: 'hidden', borderWidth: 1, borderColor: '#ffd36b', borderBottomWidth: 4 }]}>
      <Animated.Text numberOfLines={1} style={[s.name, { width: w, transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [w, -w] }) }] }]}>{text}</Animated.Text>
    </Pressable>
  );
}

// Sliding news and the bag countdown, shown at the top of the room.
export function BagTop({ bag, banner, grab, go }: { bag: BagInfo; banner: Banner; grab: () => void; go: (room: string) => void }) {
  const [now, setNow] = useState(Date.now());
  const [taken, setTaken] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    if (!bag) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [bag]);
  const left = bag ? Math.max(0, Math.ceil((bag.until - now) / 1000)) : 0;
  const m = Number(banner?.amount || 0) / 1e6;
  return (
    <View style={{ gap: 4, marginTop: 6 }}>
      {banner && <Marquee key={`${banner.kind}${banner.room}`} onPress={banner.room ? () => go(banner.room) : undefined}
        text={banner.kind === 'burst' ? '💥 A lucky bag just burst!' : `🎒 ${m}M lucky bag dropped in a room. Tap to join`} />}
      {bag && left > 0 && <>
        <Marquee key={bag.until} text={`🎒 ${bag.name} dropped a ${bag.amount / 1e6}M lucky bag!`} />
        <Pressable style={[s.banner, { alignSelf: 'center' }]} onPress={() => { grab(); setTaken(bag.until); }}>
          <Text style={[s.name, { fontSize: 20 }]}>⏱ {left}s · {taken === bag.until ? 'Joined ✓' : 'GRAB 🎒'}</Text>
        </Pressable>
      </>}
    </View>
  );
}

export function BagButton({ send }: { send: (amount: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.row}>
      <Pressable style={s.chip} onPress={() => setOpen(!open)}><Text style={s.name}>🎒 Lucky bag</Text></Pressable>
      {open && [1, 2, 3].map((m) => <Pressable key={m} style={s.chip} onPress={() => { setOpen(false); send(m * 1000000); }}><Text style={s.text}>{m}M</Text></Pressable>)}
    </View>
  );
}

const s = StyleSheet.create({
  dots: { position: 'absolute', right: 14, top: 8, padding: 8, zIndex: 3 },
  menu: { position: 'absolute', right: 10, top: 48, minWidth: 190, backgroundColor: '#0d0a26', borderRadius: 16, padding: 6, zIndex: 4, elevation: 30 },
  item: { paddingVertical: 10, paddingHorizontal: 12 },
  stats: { flexDirection: 'row', alignSelf: 'stretch', marginVertical: 8 },
  big: { color: '#fff', fontSize: 20, fontWeight: '900' },
  icon: { paddingHorizontal: 14, paddingVertical: 6 },
  gear: { position: 'absolute', right: 16, top: 12, zIndex: 2 },
  ring: { padding: 4, borderRadius: 52, borderWidth: 3, borderColor: '#ffd36b', borderBottomWidth: 7, backgroundColor: '#3b1d63', elevation: 12 },
  pill: { color: '#fff', fontWeight: '900', backgroundColor: '#6a1b9a', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3 },
  act: { backgroundColor: '#b3246b', borderRadius: 20, paddingHorizontal: 22, paddingVertical: 9 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  back: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  card: { backgroundColor: '#1d1033', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 8, alignItems: 'center' },
  photo: { width: 90, height: 90, borderRadius: 45 },
  banner: { backgroundColor: '#c0392b', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  chip: { backgroundColor: '#32204f', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  name: { fontSize: 15, color: '#fff', fontWeight: '800' }, text: { color: '#fff' }, dim: { color: '#c3b3dc' },
});
