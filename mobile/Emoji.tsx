import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Image, Pressable, Text, View } from 'react-native';
import { EMOJIS } from './emojiList';

const CATS = [...new Set(EMOJIS.map((e) => e[0]))];
// [x, y, degrees, scale] at each step of one loop
const MOVES: Record<string, number[][]> = {
  s: [[-4, 0, -8, 1], [4, -3, 8, 1.06]], p: [[0, 0, 0, 0.9], [0, 0, 0, 1.15]],
  b: [[0, 4, 0, 1], [0, -9, 0, 1.05]], t: [[0, 0, -14, 1], [0, 0, 14, 1]],
  z: [[0, 0, -4, 0.96], [0, 3, 4, 1.02]], w: [[-7, 0, -6, 1], [7, 0, 6, 1]],
};

/** Covers the whole mic (face and frame) while it plays. */
export function MicEmoji({ id, size }: { id: number; size: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const [, kind, art] = EMOJIS[id];
  useEffect(() => {
    const ms = kind === 'z' ? 600 : kind === 's' ? 110 : 260;
    const step = (toValue: number) => Animated.timing(v, { toValue, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    const a = Animated.loop(Animated.sequence([step(1), step(0)]));
    a.start();
    return () => a.stop();
  }, [id]);
  const [from, to] = MOVES[kind];
  const at = (i: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from[i], to[i]] });
  const turn = v.interpolate({ inputRange: [0, 1], outputRange: [`${from[2]}deg`, `${to[2]}deg`] });
  return <Animated.Image source={art} style={{ width: size, height: size, transform: [{ translateX: at(0) }, { translateY: at(1) }, { rotate: turn }, { scale: at(3) }] }} />;
}

export function EmojiPanel({ pick }: { pick: (id: number) => void }) {
  const [cat, setCat] = useState(CATS[0]);
  return (
    <View style={{ backgroundColor: '#1c1c24', borderRadius: 18, padding: 8, marginTop: 8 }}>
      <FlatList key={cat} style={{ height: 210 }} numColumns={4} keyExtractor={(i) => String(i)}
        data={EMOJIS.map((_, i) => i).filter((i) => EMOJIS[i][0] === cat)}
        renderItem={({ item }) => <Pressable style={{ width: '25%', alignItems: 'center', padding: 6 }} onPress={() => pick(item)}><Image source={EMOJIS[item][2]} style={{ width: 56, height: 56 }} /></Pressable>} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {CATS.map((c) => <Pressable key={c} onPress={() => setCat(c)}><Text style={{ color: c === cat ? '#ffd36b' : '#aaa', fontWeight: '700', padding: 6 }}>{c}</Text></Pressable>)}
      </View>
    </View>
  );
}
