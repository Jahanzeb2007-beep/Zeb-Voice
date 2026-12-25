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

// Flames lick out around a seat while its owner speaks; a gold shimmer ring turns slowly otherwise.
export function FireSeat({ talking, children }: { talking: boolean; children: React.ReactNode }) {
  const fire = useLoop(talking, 520);
  const spin = useLoop(true, 6000);
  return (
    <View style={{ width: 76, height: 76, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: 'transparent', borderTopColor: '#ffe29a', borderBottomColor: '#ff4fa3', transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }} />
      {talking && Array.from({ length: 12 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', height: 92, width: 14, transform: [{ rotate: `${i * 30}deg` }] }}>
          <Animated.View style={{ width: 14, height: 24, borderTopLeftRadius: 14, borderTopRightRadius: 2, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, backgroundColor: i % 2 ? '#ff5a1f' : '#ffc233',
            opacity: fire.interpolate({ inputRange: [0, 0.5, 1], outputRange: i % 2 ? [1, 0.35, 1] : [0.4, 1, 0.4] }),
            transform: [{ scaleY: fire.interpolate({ inputRange: [0, 0.5, 1], outputRange: i % 2 ? [1.25, 0.6, 1.25] : [0.6, 1.3, 0.6] }) }] }} />
        </View>
      ))}
      {children}
    </View>
  );
}
