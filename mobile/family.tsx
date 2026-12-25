import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from './Motion';
import { C } from './theme';
import { FamilyHome } from './familyhome';

type Family = { id: string; name: string; notice: string; members: number; weekly: number; monthly: number };
type Data = { list: Family[]; mine: string | null; home: any; applied: string[]; coins: number; cost: number };
type Props = {
  uid: string;
  request: (path: string, method?: string, body?: object) => Promise<any>;
  cover: (id: string) => { uri: string };
  pick: () => Promise<string | undefined>;
  onBack: () => void;
  needProfile: () => void;
  onOpen: (tab: string) => void;
};

const FRAMES = [require('./assets/frame1.png'), require('./assets/frame2.png'), require('./assets/frame3.png')];
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));
const score = (n: number) => `${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M`;

function useLoop(duration: number) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, []);
  return value;
}

function Cover({ uri, style }: { uri: { uri: string }; style: any }) {
  return <View style={[s.cover, style]}><Text style={s.coverIcon}>🛡️</Text><Image style={StyleSheet.absoluteFill} source={uri} /></View>;
}

function Top({ rank, family, points, cover, info }: { info: (f: Family) => void; rank: 1 | 2 | 3; family?: Family; points: number; cover: Props['cover'] }) {
  const spin = useLoop(9000);
  const wave = useLoop(2600 + rank * 300);
  const width = rank === 1 ? 128 : 108;
  const k = width / 360;
  const lift = wave.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -6, 0] });
  const glow = wave.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.25, 1, 0.25] });
  const turn = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const sweep = wave.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-width, width, width] });
  return (
    <Animated.View style={{ width, height: 500 * k, marginTop: rank === 1 ? 0 : 36, transform: [{ translateY: lift }] }}>
      <Pressable style={s.full} onPress={() => family && info(family)}>
        <Image style={s.full} source={FRAMES[rank - 1]} />
        {family ? (
          <Cover uri={cover(family.id)} style={{ position: 'absolute', left: 100 * k, top: 135 * k, width: 160 * k, height: 160 * k, borderRadius: 80 * k }} />
        ) : (
          <Text style={[s.empty, { top: 188 * k }]}>?</Text>
        )}
        <Animated.View style={{ position: 'absolute', left: 82 * k, top: 117 * k, width: 196 * k, height: 196 * k, transform: [{ rotate: turn }] }}>
          {[{ top: -5, left: 98 * k - 5 }, { bottom: -5, left: 98 * k - 5 }, { left: -5, top: 98 * k - 5 }, { right: -5, top: 98 * k - 5 }].map((p, i) => <Text key={i} style={[s.spark, p]}>✦</Text>)}
        </Animated.View>
        <View style={{ position: 'absolute', left: 88 * k, right: 88 * k, top: 322 * k }}>
          <Text style={s.topName} numberOfLines={1}>{family?.name || 'Empty'}</Text>
          <Text style={s.topPoints}>{score(points)}</Text>
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 82 * k, right: 82 * k, top: 140 * k, bottom: 120 * k, overflow: 'hidden' }}>
          <Animated.View style={[s.shine, { transform: [{ translateX: sweep }, { rotate: '20deg' }] }]} />
        </View>
        <Animated.Text style={[s.gem, { top: 446 * k, opacity: glow }]}>✦</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

export function FamilyScreen({ uid, request, cover, pick, onBack, needProfile, onOpen }: Props) {
  const [data, setData] = useState<Data>();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const [image, setImage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [tag, setTag] = useState('');
  const [ranking, setRanking] = useState(false);

  const load = () => request('/api/families').then(setData).catch(fail);
  useEffect(() => { load(); }, []);

  const ranked = [...(data?.list || [])].sort((a, b) => b[period] - a[period]);
  const mine = ranked.find((f) => f.id === data?.mine);
  const cost = data?.cost ?? 100000;

  const apply = (f: Family) => request('/api/family/act', 'POST', { action: 'apply', family: f.id }).then(load).catch(fail);
  const info = (f: Family) => Alert.alert(f.name, `${f.notice || 'No announcement'}\n\nMembers: ${f.members}`,
    mine || data?.applied.includes(f.id) ? [{ text: 'OK' }] : [{ text: 'Cancel' }, { text: 'Apply', onPress: () => (uid ? apply(f) : needProfile()) }]);

  const open = () => {
    if (!uid) return needProfile();
    if (mine) return setRanking(false);
    setCreating(true);
  };
  const create = async () => {
    if (!name.trim()) return Alert.alert('Family name', 'Family ka naam likhein.');
    if ((data?.coins ?? 0) < cost) return Alert.alert('Coins kam hain', `${cost} coins chahiye. Aap ke paas ${data?.coins ?? 0} hain.`);
    setBusy(true);
    try {
      await request('/api/families', 'POST', { name, notice, image, tag });
      setCreating(false); setName(''); setNotice(''); setImage(undefined);
      await load();
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const header = (title: string, back: () => void) => (
    <View style={s.header}>
      <Pressable onPress={back} style={s.back}><Text style={s.backText}>‹</Text></Pressable>
      <Text style={s.title}>{title}</Text>
      <View style={s.back} />
    </View>
  );

  if (data?.home && !ranking) return <FamilyHome key={data.home.id} uid={uid} request={request} onOpen={onOpen} onBack={onBack} onRanking={() => setRanking(true)} reload={load} home={data.home} />;

  if (creating) return (
    <View style={s.full}>
      {header('Create Family', () => setCreating(false))}
      <ScrollView keyboardShouldPersistTaps="handled">
        <Pressable style={s.center} onPress={() => pick().then((p) => p && setImage(p)).catch(fail)}>
          <View style={s.plus}>{image ? <Image style={s.full} source={{ uri: `data:image/jpeg;base64,${image}` }} /> : <Text style={s.plusText}>+</Text>}</View>
          <Text style={s.white}>Edit Cover</Text>
        </Pressable>
        <Text style={s.label}>Family Name</Text>
        <View style={s.box}>
          <TextInput style={s.input} value={name} onChangeText={setName} maxLength={20} placeholder="Create a name for your family" placeholderTextColor={C.dim} />
          <Text style={s.count}>{name.length}/20</Text>
        </View>
        <Text style={s.label}>Family Tag</Text>
        <View style={s.box}><TextInput style={s.input} value={tag} onChangeText={setTag} maxLength={10} placeholder="e.g. PAKISTAN" placeholderTextColor={C.dim} /></View>
        <Text style={s.label}>Family Announcement</Text>
        <View style={s.box}>
          <TextInput style={[s.input, s.tall]} value={notice} onChangeText={setNotice} maxLength={100} multiline placeholder="Input an announcement for your family" placeholderTextColor={C.dim} />
          <Text style={s.count}>{notice.length}/100</Text>
        </View>
        <Text style={s.balance}>Your coins: {data?.coins ?? 0}</Text>
      </ScrollView>
      <Pressable style={[s.action, busy && { opacity: 0.5 }]} disabled={busy} onPress={create}><Text style={s.actionText}>Create With {cost} Coins</Text></Pressable>
    </View>
  );

  return (
    <View style={s.full}>
      {header('Family', onBack)}
      <View style={s.tabs}>
        {(['weekly', 'monthly'] as const).map((p) => (
          <Pressable key={p} style={[s.tab, period === p && s.tabOn]} onPress={() => setPeriod(p)}>
            <Text style={[s.tabText, period === p && s.tabTextOn]}>{p === 'weekly' ? 'Weekly List' : 'Monthly List'}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
        <View style={s.podium}>
          {([2, 1, 3] as const).map((rank) => <Top key={rank} rank={rank} family={ranked[rank - 1]} points={ranked[rank - 1]?.[period] || 0} cover={cover} info={info} />)}
        </View>
        {ranked.map((f, i) => (
          <Pressable key={f.id} style={s.row} onPress={() => info(f)}>
            <View style={s.number}><Text style={s.white}>{i + 1}</Text></View>
            <Cover uri={cover(f.id)} style={s.avatar} />
            <Text style={[s.white, { flex: 1, fontSize: 16 }]} numberOfLines={1}>{f.name}</Text>
            {!mine && <Pressable style={s.points} onPress={() => (uid ? apply(f) : needProfile())}><Text style={s.pointsText}>{data?.applied.includes(f.id) ? 'Applied' : 'Apply'}</Text></Pressable>}
            <View style={s.points}><Text style={s.pointsText}>{score(f[period])}</Text></View>
          </Pressable>
        ))}
        {data && !data.list.length && <Text style={s.hint}>Abhi koi family nahi bani. Pehli family aap banayein.</Text>}
      </ScrollView>
      <Pressable style={s.action} onPress={open}><Text style={s.actionText}>{mine ? `My family: ${mine.name}` : 'Create family'}</Text></Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, width: '100%', height: '100%' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 40, alignItems: 'center' },
  backText: { color: C.white, fontSize: 34 },
  title: { color: C.gold, fontSize: 24, fontWeight: '700' },
  tabs: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 26, borderWidth: 1, borderColor: C.gold, marginVertical: 8 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 26 },
  tabOn: { backgroundColor: C.gold },
  tabText: { color: C.dim, fontSize: 16, fontWeight: '700' },
  tabTextOn: { color: C.bg },
  podium: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', paddingTop: 10, marginBottom: 8 },
  cover: { overflow: 'hidden', backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  coverIcon: { fontSize: 22 },
  empty: { position: 'absolute', alignSelf: 'center', color: C.gold, fontSize: 26, fontWeight: '700' },
  spark: { position: 'absolute', color: '#fff', fontSize: 10, lineHeight: 12 },
  topName: { color: C.white, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  topPoints: { color: C.gold, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  shine: { position: 'absolute', top: -30, bottom: -30, width: 16, backgroundColor: 'rgba(255,255,255,0.18)' },
  gem: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: '#6d4a93', padding: 12, marginTop: 8 },
  number: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  points: { borderWidth: 1, borderColor: C.gold, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6 },
  pointsText: { color: C.gold, fontSize: 16, fontWeight: '700' },
  hint: { color: C.dim, textAlign: 'center', marginTop: 20 },
  action: { backgroundColor: C.gold, borderRadius: 30, paddingVertical: 14, alignItems: 'center', marginVertical: 8, marginHorizontal: 6 },
  actionText: { color: C.bg, fontSize: 17, fontWeight: '700' },
  center: { alignItems: 'center', gap: 10, marginVertical: 20 },
  plus: { width: 96, height: 96, borderRadius: 22, backgroundColor: C.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  plusText: { color: C.gold, fontSize: 52 },
  white: { color: C.white },
  label: { color: C.white, fontSize: 17, fontWeight: '700', marginVertical: 8 },
  box: { backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: '#6d4a93', padding: 8 },
  input: { color: C.white, fontSize: 15 },
  tall: { minHeight: 110, textAlignVertical: 'top' },
  count: { color: C.dim, textAlign: 'right' },
  balance: { color: C.gold, textAlign: 'center', marginTop: 14 },
});
