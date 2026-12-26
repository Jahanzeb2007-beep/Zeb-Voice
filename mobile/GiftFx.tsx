import { Ruby } from './Ruby';
import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, FlatList, Image, ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { coins, Gift, GIFTS, SOUNDS, TABS } from './gifts';

const { width: W, height: H } = Dimensions.get('window');
export type Spot = { x: number; y: number };

// Plays one gift, then lands it on the picture of the person who got it.
export function GiftFx({ gift, to, quiet, done }: { gift: Gift; to: Spot | null; quiet: boolean; done: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sound = quiet ? null : createAudioPlayer(SOUNDS[gift.sound]);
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

type Face = { name: string; photo: ImageSourcePropType | null };
const SHOW_MS = 7500;
const BITS: Record<string, string> = { love: '❤️', kiss: '💋', flower: '🌹', chime: '🌸', music: '🎵', coins: '🪙', royal: '✨', magic: '✨', car: '✨', bike: '✨', water: '💧', boat: '💧', space: '⭐', dragon: '🔥', bird: '🔥', balloon: '🎈', camel: '✨', elephant: '✨', glass: '💎', clock: '✨', heli: '✨' };

function GiftFrame({ frame, face, width }: { frame: number; face: Face; width: number }) {
  const k = width / 360;
  return (
    <View style={{ width, height: 420 * k }}>
      {face.photo && <Image source={face.photo} style={{ position: 'absolute', left: 78 * k, top: 80 * k, width: 204 * k, height: 204 * k, borderRadius: 102 * k }} />}
      <Image source={frame} style={{ width, height: 420 * k }} />
      <Text numberOfLines={1} style={{ position: 'absolute', left: 62 * k, width: 236 * k, top: 372 * k - 9, textAlign: 'center', color: '#fff', fontSize: 12, lineHeight: 18, fontWeight: '900' }}>{face.name}</Text>
    </View>
  );
}

// The 7.5 second show of a Premium or Luxury gift: the room stays faintly visible behind it.
export function GiftShow({ gift, from, to, count, quiet, done }: { gift: Gift; from: Face; to: Face; count: number; quiet: boolean; done: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  const loop = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sound = quiet ? null : createAudioPlayer(SOUNDS[gift.sound]);
    sound?.play();
    const again = setTimeout(() => { sound?.seekTo(0); sound?.play(); }, 4200);
    const step = (v: number) => Animated.timing(loop, { toValue: v, duration: 650, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const a = Animated.loop(Animated.sequence([step(1), step(0)]));
    const b = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    a.start(); b.start();
    Animated.timing(t, { toValue: 1, duration: SHOW_MS, easing: Easing.linear, useNativeDriver: true }).start();
    const end = setTimeout(done, SHOW_MS);
    return () => { a.stop(); b.stop(); t.stopAnimation(); clearTimeout(again); clearTimeout(end); sound?.remove(); };
  }, []);
  const at = (i: number[], o: number[]) => t.interpolate({ inputRange: i, outputRange: o, extrapolate: 'clamp' });
  const size = W * 0.88;
  const drive = ['car', 'bike', 'boat', 'horse', 'camel', 'elephant'].includes(gift.sound);
  const fly = ['heli', 'bird', 'balloon', 'space', 'dragon'].includes(gift.sound);
  const hit = ['slipper', 'shoe'].includes(gift.sound);
  const enter = [0, 0.07, 0.11, 0.14, 1];
  const sway = (a: number, b: number) => loop.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const tilt = loop.interpolate({ inputRange: [0, 1], outputRange: hit ? ['-12deg', '12deg'] : ['-3deg', '3deg'] });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 40, elevation: 40, opacity: at([0, 0.04, 0.95, 1], [0, 1, 1, 0]) }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(8,2,24,0.62)' }]} />
      <Animated.View style={{ position: 'absolute', left: 0, top: H * 0.56 - W / 2, width: W, height: W, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        {Array.from({ length: 8 }, (_, i) => <View key={i} style={{ position: 'absolute', left: W / 2 - 7, top: -W * 0.1, width: 14, height: W * 1.2, borderRadius: 7, backgroundColor: 'rgba(255,214,120,0.10)', transform: [{ rotate: `${i * 22.5}deg` }] }} />)}
      </Animated.View>
      {Array.from({ length: 22 }, (_, i) => {
        const start = (i % 11) / 14, x = ((i * 137) % 100) / 100 * (W - 24);
        return <Animated.Text key={i} style={{ position: 'absolute', left: x, top: 0, fontSize: 12 + (i % 4) * 5, opacity: at([start, start + 0.04, start + 0.3, start + 0.36], [0, 1, 1, 0]), transform: [{ translateY: at([start, start + 0.36], [H * 0.9, H * 0.15]) }, { translateX: sway(-10, 10) }] }}>{BITS[gift.sound] || '✨'}</Animated.Text>;
      })}
      <Animated.View style={{ position: 'absolute', left: W * 0.02, top: H * 0.14, transform: [{ translateX: at([0, 0.1], [-W * 0.6, 0]) }, { scale: sway(1, 1.03) }] }}>
        <GiftFrame frame={gift.frame!} face={from} width={W * 0.46} />
      </Animated.View>
      <Animated.View style={{ position: 'absolute', right: W * 0.02, top: H * 0.14, transform: [{ translateX: at([0, 0.1], [W * 0.6, 0]) }, { scale: sway(1.03, 1) }] }}>
        <GiftFrame frame={gift.frame!} face={to} width={W * 0.46} />
      </Animated.View>
      <Animated.Text style={{ position: 'absolute', alignSelf: 'center', top: H * 0.14 + W * 0.2, fontSize: 30, transform: [{ scale: sway(0.8, 1.3) }] }}>💞</Animated.Text>
      <Animated.View style={{ position: 'absolute', left: (W - size) / 2, top: H * 0.62 - size / 2, width: size, height: size, transform: [
        { translateX: at(enter, drive ? [W * 1.3, W * 0.08, -W * 0.04, 0, 0] : [0, 0, 0, 0, 0]) },
        { translateY: at(enter, fly ? [H * 0.7, H * 0.03, -H * 0.02, 0, 0] : [0, 0, 0, 0, 0]) },
        { translateY: sway(fly ? -16 : -6, fly ? 16 : 6) },
        { scale: at(enter, drive || fly ? [0.7, 1.05, 1, 1, 1] : [0.05, 1.18, 0.94, 1, 1.08]) },
        { rotate: tilt },
      ] }}>
        <Animated.Image source={gift.image} resizeMode="contain" style={{ width: size, height: size, transform: [{ scaleX: sway(1, drive ? 1.02 : 1.05) }, { scaleY: sway(1.04, 0.98) }] }} />
      </Animated.View>
      <Animated.Text style={{ position: 'absolute', alignSelf: 'center', top: H * 0.62 + size * 0.46, color: '#ffe27a', fontSize: 19, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 8, transform: [{ scale: sway(1, 1.07) }] }}>{gift.name} x{count}</Animated.Text>
    </Animated.View>
  );
}

// The most expensive gifts: an 8 second full screen video that covers the whole room.
export function RoyalGift({ video, quiet, done }: { video: number; quiet: boolean; done: () => void }) {
  const player = useVideoPlayer(video, (p) => { p.volume = quiet ? 0 : 1; p.audioMixingMode = 'mixWithOthers'; p.play(); });
  useEffect(() => {
    const end = player.addListener('playToEnd', done);
    const safety = setTimeout(done, 10000);
    return () => { end.remove(); clearTimeout(safety); };
  }, []);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 55, elevation: 55, backgroundColor: '#000' }]}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />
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
      <View style={s.row}>{TABS.map((n, i) => <Pressable key={n} style={[s.tab, i === tab && s.tabOn]} onPress={() => { setTab(i); setPage(0); }}><Text style={[i === tab ? s.text : s.dim, { fontSize: 12 }]}>{n}</Text></Pressable>)}</View>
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
