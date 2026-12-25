import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Name } from './Name';
import { read } from './cache';

const MEDALS: Record<string, number> = { official: require('./assets/medals/official.png'), coinseller: require('./assets/medals/coinseller.png'), cs: require('./assets/medals/cs.png'), manager: require('./assets/medals/manager.png'), bdadmin: require('./assets/medals/bdadmin.png'), agency: require('./assets/medals/agency.png') };

export function Medals({ list }: { list: string[] }) {
  const t = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([1.12, 1].map((toValue) => Animated.timing(t, { toValue, duration: 700, useNativeDriver: true }))));
    a.start();
    return () => a.stop();
  }, []);
  return <View style={s.row}>{list.filter((m) => MEDALS[m]).map((m) => <Animated.Image key={m} source={MEDALS[m]} resizeMode="contain" style={{ width: 62, height: 46, transform: [{ scale: t }] }} />)}</View>;
}

const seen: Record<string, { at: number; data: any }> = {};

export function ProfileCard({ uid, photo, load, close, makeOfficial }: { uid: string; photo: { uri: string }; load: () => Promise<any>; close: () => void; makeOfficial: (remove: boolean) => Promise<unknown> }) {
  const [p, setP] = useState<any>(seen[uid]?.data);
  useEffect(() => {
    if (seen[uid] && Date.now() - seen[uid].at < 10 * 60000) return;
    load().then((data) => { seen[uid] = { at: Date.now(), data }; setP(data); }).catch(close);
  }, []);
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <Pressable style={s.back} onPress={close}>
        <View style={s.card}>
          <Image source={photo} style={s.photo} />
          {!p ? <Text style={s.dim}>Loading…</Text> : <>
            <Name rank={p.rank} style={s.name}>{p.username || 'Guest'}</Name>
            <Text style={s.text}>ID: {p.code || uid}</Text>
            <Text style={s.dim}>{p.country} {p.gender} · Level: coming soon</Text>
            <Text style={s.dim}>Family: {p.family || 'None'} · Agency: {p.medals.includes('agency') ? 'Yes' : 'No'}</Text>
            {!!p.bio && <Text style={s.text}>{p.bio}</Text>}
            <Medals list={p.medals} />
            {/* The server allows these only for the owner. */}
            {read<{ rank?: string }>('me', {}).rank === 'owner' && p.rank !== 'owner' && (
              <Pressable style={s.banner} onPress={() => makeOfficial(p.rank === 'official').then(() => { delete seen[uid]; close(); }).catch((e) => Alert.alert('Problem', e.message))}>
                <Text style={s.name}>{p.rank === 'official' ? 'Remove Official' : 'Make Official'}</Text>
              </Pressable>
            )}
          </>}
        </View>
      </Pressable>
    </Modal>
  );
}

// The lucky bag button, the countdown and the bar for bags in other rooms.
export function LuckyBag({ bag, banner, send, grab, go }: { bag: { name: string; amount: number; until: number } | null; banner: { room: string; amount: string } | null; send: (amount: number) => void; grab: () => void; go: (room: string) => void }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [taken, setTaken] = useState(0);
  useEffect(() => {
    if (!bag) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [bag]);
  const left = bag ? Math.max(0, Math.ceil((bag.until - now) / 1000)) : 0;
  return (
    <View style={{ gap: 4 }}>
      {banner && <Pressable style={s.banner} onPress={() => go(banner.room)}><Text style={s.name}>🎒 {Number(banner.amount) / 1e6}M bag in room {banner.room.slice(0, 6)}. Tap to join</Text></Pressable>}
      <View style={s.row}>
        {bag && left > 0
          ? <Pressable style={s.banner} onPress={() => { grab(); setTaken(bag.until); }}><Text style={s.name}>🎒 {bag.name}: {bag.amount / 1e6}M · {left}s · {taken === bag.until ? 'Joined ✓' : 'Grab'}</Text></Pressable>
          : <Pressable style={s.chip} onPress={() => setOpen(!open)}><Text style={s.text}>🎒 Lucky bag</Text></Pressable>}
        {open && [1, 2, 3].map((m) => <Pressable key={m} style={s.chip} onPress={() => { setOpen(false); send(m * 1000000); }}><Text style={s.text}>Send {m}M</Text></Pressable>)}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' },
  back: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  card: { backgroundColor: '#1d1033', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, gap: 8, alignItems: 'center' },
  photo: { width: 90, height: 90, borderRadius: 45 },
  banner: { backgroundColor: '#c0392b', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  chip: { backgroundColor: '#32204f', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  name: { fontSize: 15, color: '#fff', fontWeight: '800' }, text: { color: '#fff' }, dim: { color: '#c3b3dc' },
});
