import { Image, Text, View } from 'react-native';
import { Pressable } from './Motion';

type Spot = [string, [number, number, number, number]]; // name, [left, top, width, height] in %

const CENTER: Spot[] = [
  ['Family', [7.0, 31.6, 19.5, 27.7]],
  ['Rank', [29.2, 31.6, 19.5, 27.7]],
  ['Store', [52.2, 31.6, 19.5, 27.7]],
  ['Backpack', [74.3, 31.6, 19.5, 27.7]],
  ['Level', [7.0, 62.8, 19.5, 30.8]],
  ['Medal Wall', [29.2, 62.8, 19.5, 30.8]],
  ['Reward', [52.2, 62.8, 19.5, 30.8]],
  ['Couple', [74.3, 62.8, 19.5, 30.8]],
];
const MORE: Spot[] = [
  ['Settings', [6.2, 41.8, 20.3, 50.1]],
  ['Invite', [29.4, 41.8, 19.7, 50.1]],
  ['Live data', [51.6, 41.8, 20.3, 50.1]],
  ['Data Center', [74.4, 41.8, 19.8, 50.1]],
];

function Art({ source, ratio, spots, open }: { source: number; ratio: number; spots: Spot[]; open: (name: string) => void }) {
  return (
    <View style={{ width: '100%', aspectRatio: ratio, marginVertical: 4 }}>
      <Image source={source} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
      {spots.map(([name, [left, top, width, height]]) => (
        <Pressable key={name} accessibilityLabel={name} onPress={() => open(name)} style={{ position: 'absolute', left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />
      ))}
    </View>
  );
}

export function ProfilePanels({ open, coins }: { open: (name: string) => void; coins?: number }) {
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {([['Coins', require('./assets/profile/coins.png'), 3.752], ['VIP/SVIP', require('./assets/profile/vip.png'), 3.851]] as const).map(([name, source, ratio]) => (
          <Pressable key={name} accessibilityLabel={name} onPress={() => open(name)} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ width: '100%', aspectRatio: ratio }}><Image source={source} style={{ width: '100%', height: '100%' }} resizeMode="contain" /></View>
            {name === 'Coins' && coins !== undefined && <Text style={{ color: '#ffd36b', fontWeight: '800' }}>{coins.toLocaleString()}</Text>}
          </Pressable>
        ))}
      </View>
      <Art source={require('./assets/profile/center.png')} ratio={1.575} spots={CENTER} open={open} />
      <Art source={require('./assets/profile/more.png')} ratio={2.974} spots={MORE} open={open} />
    </View>
  );
}
