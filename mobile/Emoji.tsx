import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, FlatList, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { EMOJIS } from './emojiList';

const CATS = [...new Set(EMOJIS.map((e) => e[0]))];
// One loop of each mood: [x, y, degrees, width, height] at five moments. x and y are parts of the size.
const MOVES: Record<string, { ms: number; k: number[][] }> = {
  s: { ms: 420, k: [[0, 0, 0, 1, 1], [-0.07, 0, -9, 1.04, 0.97], [0.07, -0.03, 9, 0.98, 1.05], [-0.05, 0, -6, 1.05, 0.96], [0, 0, 0, 1, 1]] },
  p: { ms: 800, k: [[0, 0, 0, 1, 1], [0, -0.02, -3, 1.18, 1.18], [0, 0, 0, 0.92, 0.92], [0, -0.01, 3, 1.12, 1.12], [0, 0, 0, 1, 1]] },
  b: { ms: 720, k: [[0, 0.04, 0, 1.12, 0.86], [0, -0.14, -6, 0.92, 1.12], [0, -0.2, 0, 1, 1], [0, -0.08, 6, 0.96, 1.06], [0, 0.04, 0, 1.12, 0.86]] },
  t: { ms: 900, k: [[0, 0, 0, 1, 1], [0.04, 0, 18, 1.04, 1.04], [0, -0.05, 0, 1, 1.05], [-0.04, 0, -18, 1.04, 1.04], [0, 0, 0, 1, 1]] },
  z: { ms: 1500, k: [[0, 0, 0, 1, 1], [0, 0.02, -6, 1.07, 0.94], [0, 0.04, -8, 1.1, 0.9], [0, 0.01, -3, 0.97, 1.04], [0, 0, 0, 1, 1]] },
  w: { ms: 700, k: [[0, 0, 0, 1, 1], [-0.12, -0.05, -12, 1.02, 0.98], [0, 0.02, 0, 0.96, 1.06], [0.12, -0.05, 12, 1.02, 0.98], [0, 0, 0, 1, 1]] },
};
const BITS: Record<string, string> = { s: '💢', p: '💖', b: '✨', t: '🎵', z: '💤', w: '💫' };

function useLoop(ms: number, key: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [key]);
  return v;
}

/** Covers the whole mic (face and frame) while it plays. */
export function MicEmoji({ id, size }: { id: number; size: number }) {
  const [group, kind, art] = EMOJIS[id];
  const { ms, k } = MOVES[kind];
  const v = useLoop(ms, id);
  const fly = useLoop(1100, id);
  const at = (i: number, times = 1) => v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: k.map((f) => f[i] * times) });
  const turn = v.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: k.map((f) => `${f[2]}deg`) });
  const bit = group === 'Love' ? '❤️' : BITS[kind];
  return (
    <View style={{ width: size, height: size }}>
      <Animated.Image source={art} style={{ width: size, height: size, transform: [{ translateX: at(0, size) }, { translateY: at(1, size) }, { rotate: turn }, { scaleX: at(3) }, { scaleY: at(4) }] }} />
      {[-1, 0, 1].map((side) => (
        <Animated.Text key={side} style={{ position: 'absolute', left: size * (0.4 + side * 0.34), top: size * (side ? 0.45 : 0.15), fontSize: size * 0.17, opacity: fly.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: fly.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.45] }) }, { translateX: fly.interpolate({ inputRange: [0, 1], outputRange: [0, side * size * 0.14] }) }] }}>{bit}</Animated.Text>
      ))}
    </View>
  );
}

const PAGE = 8;
// Each category has its own pages, and they all sit side by side: swipe to move on.
const PAGES = CATS.flatMap((cat) => {
  const ids = EMOJIS.map((_, i) => i).filter((i) => EMOJIS[i][0] === cat);
  return Array.from({ length: Math.ceil(ids.length / PAGE) }, (_, p) => ({ cat, ids: ids.slice(p * PAGE, p * PAGE + PAGE) }));
});

export function EmojiPanel({ pick }: { pick: (id: number) => void }) {
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(Dimensions.get('window').width - 36);
  const list = useRef<FlatList>(null);
  const bob = useLoop(1200, 0);
  const cat = PAGES[page]?.cat;
  const open = (c: string) => { const i = PAGES.findIndex((p) => p.cat === c); setPage(i); list.current?.scrollToOffset({ offset: i * width, animated: false }); };
  const move = bob.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -4, 0, 2, 0] });
  const lean = bob.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: ['0deg', '-5deg', '0deg', '5deg', '0deg'] });
  return (
    <View style={{ backgroundColor: '#1c1c24', borderRadius: 18, padding: 8, marginTop: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {CATS.map((c) => <Pressable key={c} onPress={() => open(c)}><Text style={{ color: c === cat ? '#ffd36b' : '#aaa', fontWeight: '700', paddingHorizontal: 12, paddingVertical: 6 }}>{c}</Text></Pressable>)}
      </ScrollView>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <FlatList ref={list} horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={PAGES} extraData={width} keyExtractor={(_, i) => String(i)}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <View style={{ width, height: 144, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start' }}>
              {item.ids.map((i: number) => (
                <Pressable key={i} style={{ width: '25%', alignItems: 'center', padding: 8 }} onPress={() => pick(i)}>
                  <Animated.Image source={EMOJIS[i][2]} style={{ width: 56, height: 56, transform: [{ translateY: move }, { rotate: lean }] }} />
                </Pressable>
              ))}
            </View>
          )} />
      </View>
    </View>
  );
}
