import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';

function useLoop(on: boolean, ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [on]);
  return v;
}

// A gold shimmer ring turns slowly around a seat. No flames while speaking.
export function FireSeat({ children }: { talking: boolean; children: React.ReactNode }) {
  const spin = useLoop(true, 6000);
  return (
    <View style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: 'transparent', borderTopColor: '#ffe29a', borderBottomColor: '#ff4fa3', transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} />
      {children}
    </View>
  );
}
