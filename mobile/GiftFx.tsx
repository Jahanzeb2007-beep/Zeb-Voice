import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { coins, Gift, GIFTS, TABS } from './gifts';

const W = Dimensions.get('window').width;
const DRIVE = '🚗🚙🏎️🏍️🛵🚤🛥️🚢🐎🫏';
const FLY = '🚀🛸✈️🚁🦅🕊️🎈🦋🐉☄️';
const BLOOM = '🌹🌷🌻🌸💐';
const SHAKE = '🩴🦁🐯🐘🌋';

// The Royal Car: the road covers the room while the car drives through for 5 seconds.
function CarShow({ done }: { done: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sound = createAudioPlayer(require('./assets/sounds/car.wav'));
    sound.play();
    Animated.timing(t, { toValue: 1, duration: 5000, easing: Easing.linear, useNativeDriver: true }).start(done);
    return () => { t.stopAnimation(); sound.remove(); };
  }, []);
  const at = (i: number[], o: number[]) => t.interpolate({ inputRange: i, outputRange: o });
  const beat = Array.from({ length: 51 }, (_, i) => i / 50);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.middle, { backgroundColor: '#05030f', elevation: 30, zIndex: 30 }]}>
      <Animated.Image source={require('./assets/gifts/road.jpg')} resizeMode="cover" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', transform: [{ scale: at([0, 1], [1.05, 1.3]) }] }]} />
      {Array.from({ length: 12 }, (_, i) => (
        <Animated.View key={i} style={{ position: 'absolute', left: 0, top: `${48 + i * 4}%`, width: 60 + (i % 4) * 40, height: 3, borderRadius: 2, backgroundColor: i % 2 ? '#7fd4ff' : '#ffd36b',
          transform: [{ translateX: at(beat, beat.map((_, k) => W - ((k * (W / 5) + i * 97) % (W * 1.6)))) }] }} />
      ))}
      <Animated.Image source={require('./assets/gifts/car_cut.png')} resizeMode="contain" style={{ width: W, height: W * 0.46, marginTop: W * 0.3, transform: [
        { translateX: at([0, 0.25, 0.75, 1], [W * 1.2, 0, -20, -W * 1.5]) },
        { translateY: at(beat, beat.map((_, k) => (k % 2 ? 3 : -2))) },
        { scale: at([0, 0.25, 0.75, 1], [0.5, 1, 1.15, 1.4]) },
      ] }} />
    </View>
  );
}

export function GiftFx(p: { gift: Gift; done: () => void }) {
  return p.gift.id === 501 ? <CarShow done={p.done} /> : <Burst {...p} />;
}

// Plays one gift over the whole room. The dearer the gift, the bigger it is.
function Burst({ gift, done }: { gift: Gift; done: () => void }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const sound = createAudioPlayer(require('./assets/sounds/success.wav'));
    sound.play();
    Animated.timing(t, { toValue: 1, duration: gift.price >= 100000 ? 4500 : 2500, easing: Easing.linear, useNativeDriver: true }).start(done);
    return () => { t.stopAnimation(); sound.remove(); };
  }, []);
  const path = (out: number[]) => t.interpolate({ inputRange: out.map((_, i) => i / (out.length - 1)), outputRange: out });
  const turn = (out: string[]) => t.interpolate({ inputRange: out.map((_, i) => i / (out.length - 1)), outputRange: out });
  const move = gift.image ? [{ scale: path([0.2, 1.05, 1, 1.08, 1]) }]
    : DRIVE.includes(gift.icon) ? [{ translateX: path([W, 0, 0, -W]) }]
    : FLY.includes(gift.icon) ? [{ translateY: path([500, 0, -40, -600]) }, { scale: path([0.6, 1.2, 1.3, 1]) }]
    : BLOOM.includes(gift.icon) ? [{ scale: path([0, 0.5, 1.1, 1.5, 1.4]) }, { rotate: turn(['-90deg', '0deg', '10deg', '0deg']) }]
    : SHAKE.includes(gift.icon) ? [{ translateX: path([0, -40, 40, -40, 40, -20, 0]) }, { scale: path([0.3, 1.3, 1.3]) }]
    : [{ scale: path([0, 1.3, 1, 1.3, 1, 1.3, 0.8]) }];
  const size = Math.min(W * 0.75, 90 + Math.log10(gift.price) * 28);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.middle, gift.price >= 100000 && { backgroundColor: 'rgba(0,0,0,0.75)' }]}>
      <Animated.View style={{ transform: [{ perspective: 800 }, ...move, { rotateY: turn(['-180deg', '0deg', '25deg', '-25deg', '0deg']) }], opacity: path([0, 1, 1, 1, 1, 1, 0]) }}>
        {gift.image ? <Image source={gift.image} style={{ width: W, height: W }} /> : <Text style={{ fontSize: size }}>{gift.icon}</Text>}
      </Animated.View>
      {[...Array(8)].map((_, i) => (
        <Animated.Text key={i} style={{ position: 'absolute', fontSize: 24, opacity: path([0, 1, 0]), transform: [{ translateX: path([0, Math.cos(i * 0.785) * W * 0.45]) }, { translateY: path([0, Math.sin(i * 0.785) * W * 0.6]) }] }}>✨</Animated.Text>
      ))}
    </View>
  );
}

export function GiftPanel({ first, people, send, balance }: { balance: number | null; first?: string; people: { uid: string | null; name: string }[]; send: (gift: number, to: string, n: number) => void }) {
  const [tab, setTab] = useState(0);
  const [to, setTo] = useState(first || '');
  const [n, setN] = useState(1);
  const [own, setOwn] = useState('');
  const [gift, setGift] = useState<number | null>(null);
  const count = own ? Math.min(9999, Math.max(1, Number(own) || 1)) : n;
  const list = people.filter((p, i) => p.uid && people.findIndex((x) => x.uid === p.uid) === i);
  const target = list.some((p) => p.uid === to) ? to : list[0]?.uid || '';
  const chip = (key: string, label: string, on: boolean, press: () => void) => <Pressable key={key} onPress={press} style={[s.chip, on && s.on]}><Text style={s.text}>{label}</Text></Pressable>;
  return (
    <View style={s.panel}>
      <ScrollView horizontal style={s.strip}>{!list.length && <Text style={[s.text, { padding: 8 }]}>No one else is in the room yet</Text>}{list.map((p) => chip(p.uid!, p.name, p.uid === target, () => setTo(p.uid!)))}</ScrollView>
      <ScrollView horizontal style={s.strip}>{TABS.map((n, i) => chip(n, n, i === tab, () => setTab(i)))}</ScrollView>
      <View style={{ flexDirection: 'row' }}>{[1, 5, 7, 99, 999].map((x) => chip(`${x}`, `${x}x`, !own && x === n, () => { setN(x); setOwn(''); }))}
        <TextInput style={s.own} placeholder="Qty" placeholderTextColor="#c3b3dc" keyboardType="number-pad" maxLength={4} value={own} onChangeText={(v) => setOwn(v.replace(/\D/g, ''))} /></View>
      <FlatList key={tab} data={GIFTS.filter((g) => g.tab === tab)} numColumns={4} keyExtractor={(g) => `${g.id}`} renderItem={({ item }) => (
        <Pressable style={[s.cell, gift === item.id && s.on]} onPress={() => setGift(item.id)}>
          {item.image ? <Image source={item.image} style={s.thumb} /> : <Text style={{ fontSize: 34 }}>{item.icon}</Text>}
          <Text style={s.text} numberOfLines={1}>{item.name}</Text>
          <Text style={s.price}>🪙 {coins(item.price)}</Text>
        </Pressable>
      )} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Text style={[s.price, { fontSize: 14, fontWeight: '900' }]}>🪙 {balance === null ? '…' : coins(balance)}</Text>
      <Pressable style={[s.send, { flex: 1 }, gift === null && { opacity: 0.4 }]} onPress={() => gift !== null && target && send(gift, target, count)}><Text style={[s.text, { fontSize: 16, fontWeight: '900' }]}>Send {count}x 🎁</Text></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  own: { flex: 1, color: '#fff', borderWidth: 1, borderColor: '#7e57c2', borderRadius: 12, paddingVertical: 2, paddingHorizontal: 8 },
  send: { alignItems: 'center', backgroundColor: '#b3246b', borderRadius: 18, padding: 10, borderBottomWidth: 4, borderColor: '#5c0f36', elevation: 8 },
  strip: { flexGrow: 0, flexShrink: 0, minHeight: 34 },
  panel: { height: 420, backgroundColor: '#1d1033', borderRadius: 20, padding: 8, gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#32204f', marginRight: 6 },
  on: { backgroundColor: '#8e44ad' },
  cell: { width: '25%', alignItems: 'center', padding: 6, borderRadius: 12 },
  thumb: { width: 44, height: 44, borderRadius: 10 },
  text: { color: '#fff', fontSize: 12 }, price: { color: '#ffd23f', fontSize: 11 },
});
