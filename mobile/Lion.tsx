import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, ImageSourcePropType, View } from 'react-native';

export const isLion = (rank?: string) => !!rank?.startsWith('lion');

// A second copy breathes over the first, so the fire seems to rise and fall.
function Fire({ art, w, h }: { art: ImageSourcePropType; w: number; h: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const to = (toValue: number, duration: number) => Animated.timing(v, { toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const a = Animated.loop(Animated.sequence([to(1, 420), to(0.3, 250), to(0.8, 300), to(0, 450)]));
    a.start();
    return () => a.stop();
  }, []);
  return (
    <View pointerEvents="none" style={{ width: w, height: h }}>
      <Image source={art} style={{ position: 'absolute', width: w, height: h }} />
      <Animated.Image source={art} style={{ position: 'absolute', width: w, height: h, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }),
        transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }} />
    </View>
  );
}

/** The picture with the lion frame; the face stays fully clear inside the ring. */
export function LionDp({ source, size }: { source: ImageSourcePropType; size: number }) {
  const all = size / 0.48;
  return (
    <View style={{ width: size, height: size }}>
      <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: (size - all) / 2, top: size / 2 - all * 0.556 }}>
        <Fire art={require('./assets/lion/frame.webp')} w={all} h={all} />
      </View>
    </View>
  );
}

/** Profile card background: still cheetah with the two burning lions on top. */
export function LionCover() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden', borderRadius: 18 }}>
      <Image source={require('./assets/lion/cheetah.jpg')} style={{ width: '100%', height: '100%', opacity: 0.55 }} resizeMode="cover" />
      <View style={{ position: 'absolute', top: 0, alignSelf: 'center' }}><Fire art={require('./assets/lion/twins.webp')} w={320} h={160} /></View>
    </View>
  );
}
