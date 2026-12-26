import { Ruby } from './Ruby';
import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, FlatList, Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { coins, Gift, GIFTS, TABS } from './gifts';

const { width: W, height: H } = Dimensions.get('window');
export type Spot = { x: number; y: number };

// Plays one gift, then lands it on the picture of the person who got it.
export function GiftFx({ gift, to, quiet, done }: { gift: Gift; to: Spot | null; quiet: boolean; done: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sound = quiet ? null : createAudioPlayer(require('./assets/sounds/success.wav'));
    sound?.play();
    Animated.timing(t, { toValue: 1, duration: gift.fx ? 4200 : 2600, easing: Easing.linear, useNativeDriver: true }).start(done);
    return () => { t.stopAnimation(); sound?.remove(); };
  }, []);
  const end = to || { x: W / 2, y: H * 0.2 };
  const size = gift.fx ? W * 0.7 : 130;
  const mid = { x: W / 2, y: H * 0.45 };
  const [a, b]: Spot[] = gift.fx === 'drive' ? [{ x: W + size / 2, y: mid.y }, { x: size * 0.4, y: mid.y }]
    : gift.fx === 'fly' ? [{ x: W * 0.2, y: H + size / 2 }, { x: W * 0.7, y: H * 0.25 }]
    : gift.fx ? [mid, mid] : [{ x: W / 2, y: H * 0.9 }, mid];
  const small = 62 / size;
  const big = gift.fx === 'burst' ? 1.4 : 1;
  const at = (out: number[]) => t.interpolate({ inputRange: [0, 0.3, 0.6, 0.78, 0.92, 1], outputRange: out });
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 30, elevation: 30 }]}>
      <Animated.Image source={gift.image} style={{ position: 'absolute', left: -size / 2, top: -size / 2, width: size, height: size, opacity: at([0, 1, 1, 1, 1, 0]), transform: [
        { translateX: at([a.x, mid.x, b.x, end.x, end.x, end.x]) },
        { translateY: at([a.y, mid.y, b.y, end.y, end.y, end.y]) },
        { scale: at([gift.fx === 'drive' || gift.fx === 'fly' ? 0.8 : 0.1, big, 1, small, small * 1.25, small]) },
      ] }} />
    </View>
  );
}

type Person = { uid: string | null; name: string };
const PAGE = 8;

export function GiftPanel({ first, people, photo, send, close, balance }: { first?: string; people: Person[]; photo: (uid: string) => ImageSourcePropType; send: (gift: number, to: string[]) => void; close: () => void; balance: number | null }) {
  const list = people.filter((p, i) => p.uid && people.findIndex((x) => x.uid === p.uid) === i).map((p) => p.uid!);
  const [tab, setTab] = useState(0);
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(W - 16);
  const [gift, setGift] = useState<number | null>(null);
  const [picked, setPicked] = useState<string[]>(first ? [first] : []);
  const to = picked.filter((u) => list.includes(u));
  const toggle = (u: string) => setPicked(to.includes(u) ? to.filter((x) => x !== u) : to.length < 10 ? [...to, u] : to);
  const mine = GIFTS.filter((g) => g.tab === tab);
  const pages = Array.from({ length: Math.ceil(mine.length / PAGE) }, (_, i) => mine.slice(i * PAGE, i * PAGE + PAGE));
  const ready = gift !== null && to.length > 0;
  return (
    <Pressable style={s.panel}>
      <View style={s.row}>
        <FlatList horizontal data={list} keyExtractor={(u) => u} extraData={picked} ListEmptyComponent={<Text style={s.dim}>No one else is in the room yet</Text>} renderItem={({ item }) => (
          <Pressable onPress={() => toggle(item)} style={[s.ring, to.includes(item) && { borderColor: '#2ee66b' }]}><Image source={photo(item)} style={s.dp} /></Pressable>
        )} />
        <Pressable style={s.pill} onPress={() => setPicked(to.length === Math.min(10, list.length) ? [] : list.slice(0, 10))}><Text style={s.text}>All</Text></Pressable>
        <Pressable style={s.pill} onPress={close}><Text style={s.text}>✕</Text></Pressable>
      </View>
      <View style={s.row}>{TABS.map((n, i) => <Pressable key={n} style={[s.tab, i === tab && s.tabOn]} onPress={() => { setTab(i); setPage(0); }}><Text style={i === tab ? s.text : s.dim}>{n}</Text></Pressable>)}</View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <FlatList key={tab} horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={pages} extraData={[gift, width]} keyExtractor={(_, i) => `${i}`}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <View style={{ width, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' }}>
              {item.map((g) => (
                <Pressable key={g.id} style={[s.cell, gift === g.id && s.cellOn]} onPress={() => setGift(g.id)}>
                  <Image source={g.image} style={s.thumb} />
                  <Text style={s.name} numberOfLines={1}>{g.name}</Text>
                </Pressable>
              ))}
            </View>
          )} />
      </View>
      <View style={[s.row, { justifyContent: 'center' }]}>{pages.map((_, i) => <View key={i} style={[s.dot, i === page && { backgroundColor: '#2ee66b', width: 16 }]} />)}</View>
      <View style={[s.row, { justifyContent: 'space-between' }]}>
        <View style={s.pill}><Text style={s.coin}><Ruby /> {balance === null ? '…' : coins(balance)}</Text></View>
        <Pressable style={[s.top, !ready && { opacity: 0.4 }]} onPress={() => ready && send(gift!, to)}><Text style={s.text}>Top Up</Text></Pressable>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  panel: { backgroundColor: '#1a1030', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 8, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ring: { borderWidth: 2, borderColor: 'transparent', borderRadius: 20, padding: 1, marginRight: 4 },
  dp: { width: 32, height: 32, borderRadius: 16 },
  pill: { backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 6, borderBottomWidth: 2, borderColor: 'transparent' },
  tabOn: { borderColor: '#2ee66b' },
  cell: { width: '25%', alignItems: 'center', paddingVertical: 6, borderRadius: 14, borderWidth: 2, borderColor: 'transparent' },
  cellOn: { borderColor: '#2ee66b', backgroundColor: 'rgba(46,230,107,0.15)' },
  thumb: { width: 58, height: 58 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.3)' },
  top: { backgroundColor: '#c0246b', borderRadius: 22, paddingHorizontal: 40, paddingVertical: 10 },
  text: { color: '#fff', fontWeight: '800' }, dim: { color: '#a99cc0' }, name: { color: '#fff', fontSize: 11 }, coin: { color: '#ffd23f', fontWeight: '800' },
});
