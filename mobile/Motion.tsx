import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable as Base, PressableProps, StyleSheet, Text, View } from 'react-native';

const Anim: any = Animated.createAnimatedComponent(Base);
// Every touchable in the app springs when pressed.
export function Pressable({ style, onPressIn, onPressOut, ...p }: PressableProps & { children?: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  const [pressed, setPressed] = useState(false);
  const flat: any = StyleSheet.flatten(typeof style === 'function' ? style({ pressed }) : style) || {};
  const to = (n: number) => Animated.spring(v, { toValue: n, friction: 4, tension: 160, useNativeDriver: true }).start();
  return <Anim {...p} style={[flat, { transform: [...(flat.transform || []), { scale: v }] }]}
    onPressIn={(e: any) => { setPressed(true); to(0.9); onPressIn?.(e); }}
    onPressOut={(e: any) => { setPressed(false); to(1); onPressOut?.(e); }} />;
}

export function Reveal({ children, delay = 0, fill }: { children: React.ReactNode; delay?: number; fill?: boolean }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(v, { toValue: 1, delay, friction: 8, useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[fill && { flex: 1 }, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] }]}>{children}</Animated.View>;
}

function Float({ i }: { i: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: 4000 + (i % 5) * 900, delay: i * 250, easing: Easing.linear, useNativeDriver: true })); a.start(); return () => a.stop(); }, []);
  return <Animated.Text style={{ position: 'absolute', left: `${(i * 37) % 96}%`, top: `${(i * 53) % 92}%`, color: i % 3 ? '#ffd36b' : '#ff8fd0', fontSize: 8 + (i % 4) * 4,
    opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.8, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [30, -60] }) }] }}>✦</Animated.Text>;
}
export const Sparkles = () => <View pointerEvents="none" style={StyleSheet.absoluteFill}>{Array.from({ length: 16 }, (_, i) => <Float key={i} i={i} />)}</View>;

export function Nav({ items, value, onPick }: { items: string[]; value: string; onPick: (v: string) => void }) {
  const icons = ['🏠', '🎮', '🧭', '💬', '👤'];
  return (
    <View style={{ flexDirection: 'row', padding: 6, borderRadius: 30, borderWidth: 1, borderColor: '#ffd36b', backgroundColor: 'rgba(30,14,54,0.95)', elevation: 16 }}>
      {items.map((n, i) => (
        <Pressable key={n} onPress={() => onPick(n)} style={{ flex: 1, alignItems: 'center', paddingVertical: 4, borderRadius: 24, backgroundColor: value === n ? '#b3246b' : 'transparent' }}>
          <Text style={{ fontSize: value === n ? 26 : 20 }}>{icons[i]}</Text>
          <Text style={{ fontSize: 11, fontWeight: '700', color: value === n ? '#ffe9ad' : '#c3b3dc' }}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}
