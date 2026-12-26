import { useEffect, useState } from 'react';
import { StyleProp, Text, TextStyle, View } from 'react-native';
import { rankStyle } from './Clubs';

const SVIP = ['#ff5fd2', '#b388ff', '#40e0ff', '#7dffb2', '#ffe259', '#ff8a65'];

// A 12 point seal made of three turned squares, with a white check.
function Tick({ color }: { color: string }) {
  return (
    <View style={{ width: 17, height: 17, alignItems: 'center', justifyContent: 'center' }}>
      {['0deg', '30deg', '60deg'].map((rotate) => <View key={rotate} style={{ position: 'absolute', width: 12.5, height: 12.5, borderRadius: 2, backgroundColor: color, transform: [{ rotate }] }} />)}
      <Text style={{ color: '#fff', fontSize: 10, lineHeight: 12, fontWeight: '900' }}>✓</Text>
    </View>
  );
}

// Normal users are white, roles have their own colour, VIP is gold with a running shine, SVIP is a moving rainbow.
export function Name({ rank, style, children, lines }: { rank?: string; style?: StyleProp<TextStyle>; children: string; lines?: number }) {
  const verified = rank?.endsWith(':v');
  const base = rank?.replace(':v', '');
  const vip = base === 'vip';
  const svip = base === 'svip';
  // Blue: verified user. Red: has a role. Gold: official. Purple: owner.
  const tick = base === 'owner' ? '#a020f0' : base === 'official' ? '#e69500' : base === 'cs' ? '#00b8a9' : base === 'verified' || (verified && (vip || svip)) ? '#1d9bf0' : base && !vip && !svip ? '#e0243a' : '';
  const badge = tick ? <Text> <Tick color={tick} /></Text> : null;
  const letters = Array.from(children);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!vip && !svip) return;
    const id = setInterval(() => setT((x) => x + 1), 140);
    return () => clearInterval(id);
  }, [vip, svip]);
  if (base === 'lion') return <Text numberOfLines={lines} style={[style, { color: '#ff7a00', fontWeight: '900' }]}>{children.trim()}{verified ? <Text> <Tick color="#ff2d55" /></Text> : null}{'  '}</Text>;
  if (!vip && !svip) return <Text numberOfLines={lines} style={[style, { color: '#fff' }, rankStyle(rank), !!tick && { color: tick }]}>{children.trim()}{badge}{'  '}</Text>;
  const shine = t % (letters.length + 4);
  return (
    <Text numberOfLines={lines} style={[style, { fontWeight: '900', textShadowRadius: svip ? 12 : 6, textShadowColor: svip ? SVIP[t % 6] : '#ffb300' }]}>
      {svip ? '💎' : ''}
      {letters.map((c, i) => <Text key={i} style={{ color: svip ? SVIP[(i + t) % 6] : Math.abs(i - shine) < 2 ? '#fffbe0' : '#ffc107' }}>{c}</Text>)}
      {svip ? '✨' : ''}
      {badge}
    </Text>
  );
}
