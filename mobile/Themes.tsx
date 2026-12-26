import { Ruby } from './Ruby';
import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, FlatList, Image, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from './Motion';
import { THEMES } from './themeList';

function P({ kind, x, y, i }: { kind: string; x: number; y: number; i: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const flick = kind === 'candle' || kind === 'fire' || kind === 'shimmer';
  const ms = kind === 'rain' ? 700 : kind === 'glow' ? 3200 : flick ? 380 + (i % 5) * 90 : 4200 + (i % 6) * 700;
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, delay: (i % 7) * 180, easing: Easing.linear, useNativeDriver: true })); a.start(); return () => a.stop(); }, []);
  const { height } = useWindowDimensions();
  const wave = (a: number, b: number) => v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [a, b, a] });
  const move = (a: number, b: number) => v.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const box: any = { position: 'absolute', left: `${x}%`, top: `${y}%` };
  const dot = (w: number, h: number, color: string): any => ({ width: w, height: h, marginLeft: -w / 2, marginTop: -h / 2, borderRadius: w, backgroundColor: color });
  if (kind === 'glow') return <Animated.View style={[box, dot(110, 110, 'rgba(255,200,110,0.22)'), { opacity: wave(0.3, 1), transform: [{ scale: wave(0.8, 1.25) }] }]} />;
  if (flick) {
    const [w, h, c] = kind === 'fire' ? [26, 60, i % 2 ? '#ff6a1f' : '#ffc233'] : kind === 'shimmer' ? [34, 3, '#ffe9ad'] : [10, 20, '#ffd27a'];
    return <Animated.View style={[box, dot(w, h, c), { opacity: wave(0.2, 0.85), elevation: 6, shadowColor: c, transform: [{ scaleY: wave(0.7, 1.35) }, { translateX: wave(-3, 3) }] }]} />;
  }
  const look: Record<string, any> = { petals: dot(10, 7, '#d3122f'), rain: dot(1.5, 24, 'rgba(210,225,255,0.55)'), embers: dot(4, 4, '#ffab3d') };
  const fall = kind === 'petals' || kind === 'rain';
  const transform = [{ translateY: fall ? move(-60, height) : move(20, -180) }, { translateX: wave(0, kind === 'rain' ? 0 : 26) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', kind === 'petals' ? '360deg' : '0deg'] }) }];
  if (kind === 'notes' || kind === 'twinkle') return <Animated.Text style={[box, { color: '#ffe9ad', fontSize: kind === 'notes' ? 24 : 12, opacity: wave(0, 1), transform: kind === 'notes' ? transform : [{ scale: wave(0.4, 1.4) }] }]}>{kind === 'notes' ? '♪' : '✦'}</Animated.Text>;
  return <Animated.View style={[box, look[kind], { opacity: wave(0.2, 1), transform }]} />;
}

export function ThemeBg({ bg, children }: { bg: number; children?: React.ReactNode }) {
  const t = THEMES.find((x) => x.bg === bg)!;
  const { width, height } = useWindowDimensions();
  const w = Math.max(width, height * t.ar), h = w / t.ar;
  const parts = t.fx.split(';').flatMap((f) => {
    const [kind, at] = f.split(':');
    const [x, y] = at ? at.split(',').map(Number) : [0, 0];
    const n = { glow: 1, candle: 3, fire: 7, shimmer: 12, notes: 5 }[kind] || (kind === 'rain' ? 40 : 14);
    return Array.from({ length: n }, (_, i) => ({ kind, i,
      x: !at ? (i * 37 + 5) % 100 : x + (kind === 'glow' || kind === 'notes' ? 0 : kind === 'shimmer' ? ((i * 17) % 40) - 20 : ((i % 3) - 1) * 2),
      y: !at ? (kind === 'petals' || kind === 'rain' ? (i * 7) % 30 : (i * 53 + 20) % 95) : y + (kind === 'shimmer' ? (i % 6) * 2 : 0) }));
  });
  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#000' }}>
      <View pointerEvents="none" style={{ position: 'absolute', width: w, height: h, left: (width - w) / 2, top: (height - h) / 2 }}>
        <Image source={t.image} style={{ width: w, height: h }} />
        {parts.map((p, k) => <P key={k} {...p} />)}
      </View>
      {children}
    </View>
  );
}

export function ThemeStore({ request }: { request: (path: string, method?: string, body?: object) => Promise<any> }) {
  const [store, setStore] = useState<{ coins: number; owned: Record<string, number> }>({ coins: 0, owned: {} });
  const [pick, setPick] = useState<(typeof THEMES)[number]>();
  const [busy, setBusy] = useState(false);
  const run = (job: Promise<any>, done: (r: any) => void) => { setBusy(true); job.then(done).catch((e) => Alert.alert('Problem', e.message)).finally(() => setBusy(false)); };
  useEffect(() => { run(request('/api/store'), setStore); }, []);
  const buy = (plan: string, price: number) => Alert.alert(pick!.name, `${price.toLocaleString()} Ruby. Buy it?`, [{ text: 'No' }, { text: 'Yes', onPress: () => run(request('/api/store/buy', 'POST', { id: pick!.id, plan }), setStore) }]);
  const until = pick ? store.owned[pick.id] : undefined;
  const Btn = ({ label, onPress }: { label: string; onPress: () => void }) => <Pressable disabled={busy} style={s.button} onPress={onPress}><Text style={s.text}>{label}</Text></Pressable>;
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.gold}><Ruby /> {store.coins.toLocaleString()} Ruby</Text>
      <FlatList data={THEMES} numColumns={2} keyExtractor={(t) => t.id} extraData={store} renderItem={({ item }) => (
        <Pressable style={s.tile} onPress={() => setPick(item)}>
          <Image source={item.image} style={s.art} />
          <Text style={s.text}>{item.name}</Text>
          <Text style={s.gold}>{item.id in store.owned ? '✓ Owned' : <><Ruby /> {item.week.toLocaleString()} / 7 days</>}</Text>
        </Pressable>
      )} />
      <Modal visible={!!pick} animationType="fade" onRequestClose={() => setPick(undefined)}>
        {pick && (
          <ThemeBg bg={pick.bg}>
            <View style={s.sheet}>
              <Text style={s.gold}>{pick.name}  •  <Ruby /> {store.coins.toLocaleString()}</Text>
              {until !== undefined && <Btn label="Use in my room" onPress={() => run(request('/api/rooms', 'POST', { background: pick.bg }), () => Alert.alert('Applied', 'Open your room to see it.'))} />}
              {until !== 0 && <Btn label={`7 days: ${pick.week.toLocaleString()}`} onPress={() => buy('7', pick.week)} />}
              {until !== 0 && <Btn label={`Lifetime: ${pick.life.toLocaleString()}`} onPress={() => buy('life', pick.life)} />}
              <Btn label="Wapas" onPress={() => setPick(undefined)} />
            </View>
          </ThemeBg>
        )}
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  text: { color: '#fff', textAlign: 'center', fontWeight: '700' }, gold: { color: '#ffd36b', textAlign: 'center', fontWeight: '800', padding: 4 },
  tile: { width: '48%', margin: '1%', padding: 3, borderRadius: 18, borderWidth: 2, borderColor: '#ffd36b', backgroundColor: '#2a1745' },
  art: { width: '100%', aspectRatio: 0.68, borderRadius: 14 },
  sheet: { marginTop: 'auto', padding: 14, paddingBottom: 34, gap: 8, backgroundColor: 'rgba(15,6,28,0.78)', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  button: { backgroundColor: '#b3246b', borderWidth: 1, borderColor: '#ffd36b', borderRadius: 22, padding: 11 },
});
