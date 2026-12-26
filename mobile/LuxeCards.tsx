import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Text, View, ViewStyle, StyleProp, Image } from 'react-native';
import { Pressable } from './Motion';

function useLoop(ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.ease), useNativeDriver: true })); a.start(); return () => a.stop(); }, []);
  return v;
}
const grad = (a: string, b: string, c: string): any => ({ experimental_backgroundImage: `linear-gradient(160deg, ${a} 0%, ${b} 55%, ${c} 100%)`, backgroundColor: b });
const GOLD = grad('#fff3c4', '#e9b64a', '#8a5a12');

// Gold-rimmed card with a light sweep; presses in when touched.
export function Luxe({ colors, style, onPress, children }: { colors: [string, string, string]; style?: StyleProp<ViewStyle>; onPress?: () => void; children: React.ReactNode }) {
  const sweep = useLoop(2800);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ padding: 2, borderRadius: 18, elevation: 12, shadowColor: '#ffb84d', transform: [{ scale: pressed ? 0.95 : 1 }] }, GOLD, style]}>
      <View style={[{ flex: 1, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', padding: 2 }, grad(...colors)]}>
        {children}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -40, bottom: -40, width: 24, backgroundColor: 'rgba(255,255,255,0.18)', transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-260, 260] }) }, { rotate: '20deg' }] }} />
      </View>
    </Pressable>
  );
}

export function Crown({ size = 30 }: { size?: number }) {
  const f = useLoop(1800);
  return <Animated.Text style={{ fontSize: size, transform: [{ translateY: f.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -5, 0] }) }] }}>👑</Animated.Text>;
}

const CARDS: [string, string, [string, string, string]][] = [['Rank', '🏆', ['#8a4b0f', '#4a2408', '#1f0f04']], ['CP', '💞', ['#c2185b', '#6d0f3a', '#2a0618']], ['Family', '🛡️', ['#6a35c9', '#331470', '#150833']]];
// Ranking buttons: just the whole trophy, no card or box around it.
const later = () => Alert.alert('Coming soon', 'Update coming in the near future.');
const PICTURES: [string, number][] = [['Rank', require('./assets/ui/trophy_rank.png')], ['CP', require('./assets/ui/rank_cp.png')], ['Family', require('./assets/ui/rank_family.png')]];

export function TopCards({ open }: { open: (name: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginVertical: 6 }}>
      {PICTURES.map(([name, picture]) => (
        <Pressable key={name} onPress={() => (name === 'Rank' ? open(name) : later())} style={{ flex: 1, height: 112, alignItems: 'center' }}>
          <Image source={picture} resizeMode="contain" style={{ width: '100%', height: name === 'Rank' ? 94 : 112 }} />
          {name === 'Rank' && <Text style={{ color: '#ffe9ad', fontWeight: '800', fontSize: 14 }}>Rank</Text>}
        </Pressable>
      ))}
    </View>
  );
}

export function RankBoard() {
  const [period, setPeriod] = useState('Daily');
  const places: [number, number, [string, string, string]][] = [[2, 140, ['#8e9bb8', '#3d4766', '#171c30']], [1, 180, ['#c9861a', '#6b3d08', '#261302']], [3, 120, ['#b0643a', '#5c2c16', '#220d06']]];
  return (
    <View>
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.08)' }}>
        {['Daily', 'Weekly', 'Monthly'].map((p) => (
          <Pressable key={p} onPress={() => setPeriod(p)} style={[{ flex: 1, paddingVertical: 9, borderRadius: 20, alignItems: 'center' }, p === period && GOLD]}><Text style={{ fontWeight: '800', color: p === period ? '#2a1600' : '#fff' }}>{p}</Text></Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginVertical: 18 }}>
        {places.map(([n, height, colors]) => (
          <View key={n} style={{ flex: 1, alignItems: 'center' }}>
            {n === 1 && <Crown size={40} />}
            <Luxe colors={colors} style={{ alignSelf: 'stretch', height }}><Text style={{ color: '#ffe9ad', fontSize: 40, fontWeight: '900' }}>{n}</Text><Text style={{ color: '#fff' }}>Empty</Text></Luxe>
          </View>
        ))}
      </View>
      {[4, 5, 6, 7, 8, 9, 10].map((n) => (
        <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, marginBottom: 8, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(255,211,107,0.35)', backgroundColor: 'rgba(255,255,255,0.06)' }}>
          <Text style={{ color: '#ffd36b', fontWeight: '900', width: 24 }}>{n}</Text><Text style={{ color: '#fff', flex: 1 }}>Empty</Text><Text style={{ color: '#c3b3dc' }}>{period}</Text>
        </View>
      ))}
    </View>
  );
}
