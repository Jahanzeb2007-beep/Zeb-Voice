import { StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';

// Default room background, drawn fully in code: gradient, card suits and a checker floor.
const SUITS = [[6, 4, '♡'], [27, 7, '♧'], [55, 3, '♧'], [86, 6, '♢'], [13, 15, '♢'], [72, 17, '♧'], [42, 21, '♢'], [8, 30, '♧'], [63, 28, '♡'], [30, 36, '♡'], [88, 40, '♢'], [17, 50, '♧'], [48, 46, '♢'], [76, 56, '♧'], [5, 66, '♢'], [38, 62, '♧'], [85, 70, '♡'], [22, 80, '♡'], [60, 76, '♢'], [45, 90, '♧'], [80, 92, '♢']] as const;

export function RoomBackground({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[b.base, style]}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: 'radial-gradient(ellipse at 50% 58%, #6f7df0 0%, #6258e0 35%, #4f1fc2 100%)' }]} />
        <View style={b.floor}>
          {Array.from({ length: 144 }, (_, i) => <View key={i} style={[b.tile, (Math.floor(i / 12) + i) % 2 === 0 && b.light]} />)}
        </View>
        {SUITS.map(([x, y, s]) => <Text key={`${x}-${y}`} style={[b.suit, { left: `${x}%`, top: `${y}%` }]}>{s}</Text>)}
      </View>
      {children}
    </View>
  );
}

const b = StyleSheet.create({
  base: { backgroundColor: '#5a3fd0', overflow: 'hidden' },
  floor: { position: 'absolute', width: '240%', aspectRatio: 1, left: '-70%', bottom: '-22%', flexDirection: 'row', flexWrap: 'wrap', transform: [{ perspective: 700 }, { rotateX: '68deg' }, { rotateZ: '45deg' }] },
  tile: { width: `${100 / 12}%`, aspectRatio: 1 },
  light: { backgroundColor: 'rgba(255,255,255,0.07)' },
  suit: { position: 'absolute', fontSize: 26, color: 'rgba(255,255,255,0.14)' },
});
