import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { coins, Gift, GIFTS, TABS } from './gifts';

const W = Dimensions.get('window').width;
const DRIVE = '🚗🚙🏎️🏍️🛵🚤🛥️🚢🐎🫏';
const FLY = '🚀🛸✈️🚁🦅🕊️🎈🦋🐉☄️';
const BLOOM = '🌹🌷🌻🌸💐';
const SHAKE = '🩴🦁🐯🐘🌋';

// Plays one gift over the whole room. The dearer the gift, the bigger it is.
export function GiftFx({ gift, done }: { gift: Gift; done: () => void }) {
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
      <Animated.View style={{ transform: move, opacity: path([0, 1, 1, 1, 1, 1, 0]) }}>
        {gift.image ? <Image source={gift.image} style={{ width: W, height: W }} /> : <Text style={{ fontSize: size }}>{gift.icon}</Text>}
      </Animated.View>
      {[...Array(8)].map((_, i) => (
        <Animated.Text key={i} style={{ position: 'absolute', fontSize: 24, opacity: path([0, 1, 0]), transform: [{ translateX: path([0, Math.cos(i * 0.785) * W * 0.45]) }, { translateY: path([0, Math.sin(i * 0.785) * W * 0.6]) }] }}>✨</Animated.Text>
      ))}
    </View>
  );
}

export function GiftPanel({ people, send }: { people: { uid: string | null; name: string }[]; send: (gift: number, to: string, n: number) => void }) {
  const [tab, setTab] = useState(0);
  const [to, setTo] = useState('');
  const [n, setN] = useState(1);
  const list = people.filter((p, i) => p.uid && people.findIndex((x) => x.uid === p.uid) === i);
  const target = list.some((p) => p.uid === to) ? to : list[0]?.uid || '';
  const chip = (key: string, label: string, on: boolean, press: () => void) => <Pressable key={key} onPress={press} style={[s.chip, on && s.on]}><Text style={s.text}>{label}</Text></Pressable>;
  return (
    <View style={s.panel}>
      <ScrollView horizontal>{list.map((p) => chip(p.uid!, p.name, p.uid === target, () => setTo(p.uid!)))}</ScrollView>
      <ScrollView horizontal>{TABS.map((n, i) => chip(n, n, i === tab, () => setTab(i)))}</ScrollView>
      <View style={{ flexDirection: 'row' }}>{[1, 10, 99, 999].map((x) => chip(`${x}`, `x${x}`, x === n, () => setN(x)))}</View>
      <FlatList key={tab} data={GIFTS.filter((g) => g.tab === tab)} numColumns={4} keyExtractor={(g) => `${g.id}`} renderItem={({ item }) => (
        <Pressable style={({ pressed }) => [s.cell, pressed && s.on]} onPress={() => target && send(item.id, target, n)}>
          {item.image ? <Image source={item.image} style={s.thumb} /> : <Text style={{ fontSize: 34 }}>{item.icon}</Text>}
          <Text style={s.text} numberOfLines={1}>{item.name}</Text>
          <Text style={s.price}>🪙 {coins(item.price)}</Text>
        </Pressable>
      )} />
    </View>
  );
}

const s = StyleSheet.create({
  middle: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  panel: { height: 320, backgroundColor: '#1d1033', borderRadius: 20, padding: 8, gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#32204f', marginRight: 6 },
  on: { backgroundColor: '#8e44ad' },
  cell: { width: '25%', alignItems: 'center', padding: 6, borderRadius: 12 },
  thumb: { width: 44, height: 44, borderRadius: 10 },
  text: { color: '#fff', fontSize: 12 }, price: { color: '#ffd23f', fontSize: 11 },
});
