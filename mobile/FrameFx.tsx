import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';

const SOUNDS = { select: require('./assets/sounds/select.wav'), success: require('./assets/sounds/success.wav'), locked: require('./assets/sounds/locked.wav') };
const players: Partial<Record<keyof typeof SOUNDS, ReturnType<typeof createAudioPlayer>>> = {};
export function play(name: keyof typeof SOUNDS) {
  const p = (players[name] ??= createAudioPlayer(SOUNDS[name]));
  p.seekTo(0);
  p.play();
}

function useLoop(ms: number) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [ms]);
  return v;
}

/** Breathing light behind the frame. */
export function Glow({ box, color }: { box: number; color: string }) {
  const v = useLoop(2200);
  const scale = v.interpolate({ inputRange: [0, .5, 1], outputRange: [.92, 1.08, .92] });
  const opacity = v.interpolate({ inputRange: [0, .5, 1], outputRange: [.12, .34, .12] });
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, transform: [{ scale }] }]}>
      {[.94, .8, .66].map((k) => <View key={k} style={{ position: 'absolute', left: box * (1 - k) / 2, top: box * (1 - k) / 2, width: box * k, height: box * k, borderRadius: box, backgroundColor: color, opacity: .45 }} />)}
    </Animated.View>
  );
}

/** Two comets circling the ring and sparks rising at the sides. Nothing crosses the photo. */
export function Sparks({ box, cx, cy, radius, color }: { box: number; cx: number; cy: number; radius: number; color: string }) {
  const spin = useLoop(3200);
  const rise = useLoop(2600);
  const size = Math.max(3, box * .032);
  const orbit = radius + size * .7;
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={{ position: 'absolute', left: cx - orbit, top: cy - orbit, width: orbit * 2, height: orbit * 2, transform: [{ rotate }] }}>
        {[0, 180].flatMap((start) => [0, 1, 2, 3, 4, 5].map((i) => {
          const a = ((start - i * 7) * Math.PI) / 180, d = size * (1 - i * .13);
          return <View key={`${start}-${i}`} style={{ position: 'absolute', left: orbit + orbit * Math.cos(a) - d / 2, top: orbit + orbit * Math.sin(a) - d / 2, width: d, height: d, borderRadius: d, opacity: 1 - i * .16, backgroundColor: i ? color : '#fff' }} />;
        }))}
      </Animated.View>
      {[.04, .1, .16, .84, .9, .96].map((x, i) => {
        const t = Animated.modulo(Animated.add(rise, (i * .37) % 1), 1);
        return <Animated.View key={x} style={{ position: 'absolute', left: box * x, top: box * .82, width: size * .7, height: size * .7, borderRadius: size, backgroundColor: color,
          opacity: t.interpolate({ inputRange: [0, .2, .8, 1], outputRange: [0, 1, .6, 0] }), transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -box * .6] }) }] }} />;
      })}
    </View>
  );
}
