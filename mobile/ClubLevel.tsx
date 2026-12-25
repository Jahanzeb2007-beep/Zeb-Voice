import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { coins } from './gifts';

export type Club = { total: number; level: number; base: number; next: number };
// One colour for every 10 levels.
const TIERS = ['#a97142', '#8e9aaf', '#e0a100', '#1fa67a', '#1e88e5', '#7b4bd6', '#d63384', '#e53935', '#00acc1', '#ff8f00'];

export function LevelBadge({ level, size = 46 }: { level: number; size?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(t, { toValue, duration: 1400, useNativeDriver: true }))));
    a.start();
    return () => a.stop();
  }, []);
  const color = TIERS[Math.min(9, Math.floor((level - 1) / 10))];
  const face = { position: 'absolute' as const, width: size * 0.72, height: size * 0.72, borderRadius: size * 0.16, transform: [{ rotate: '45deg' }] };
  return (
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ perspective: 500 }, { rotateY: t.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '30deg'] }) }] }}>
      <View style={[face, { backgroundColor: '#1b0b33', marginTop: 8 }]} />
      <View style={[face, { backgroundColor: color, borderWidth: 3, borderColor: '#ffe9ad', elevation: 8 }]} />
      <Text style={{ color: '#fff', fontWeight: '900', fontSize: size * 0.32, elevation: 9, textShadowColor: '#000', textShadowRadius: 4 }}>{level}</Text>
    </Animated.View>
  );
}

export type Gifter = { uid: string; name: string; rank: string; total: number };
const MEDAL = ['#ffc93c', '#c9d1e0', '#d98a4e'];

// The trophy, and behind it the top gifters: a podium for 1-3 and a list for the rest.
export function ClubTrophy({ club, load, face }: { club: Club; load: () => Promise<Gifter[]>; face: (g: Gifter, size: number) => React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Gifter[]>();
  const part = club.next > club.base ? Math.min(1, (club.total - club.base) / (club.next - club.base)) : 1;
  const show = () => { setOpen(true); load().then(setList).catch(() => setList([])); };
  const white = { color: '#fff', fontWeight: '900' as const, textAlign: 'center' as const };
  const bar = <View style={{ height: 6, borderRadius: 3, backgroundColor: '#3b1d63', overflow: 'hidden' }}><View style={{ width: `${part * 100}%`, height: 6, backgroundColor: '#ffd36b' }} /></View>;
  const chip = { borderRadius: 18, backgroundColor: 'rgba(30,14,54,0.95)', borderWidth: 1, borderColor: '#ffd36b', borderBottomWidth: 4, elevation: 8 };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 }}>
      <Pressable onPress={show} style={[chip, { padding: 6, paddingHorizontal: 12 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 28 }}>🏆</Text><Text style={{ color: '#ffd36b', fontWeight: '900', fontSize: 17 }}>{coins(club.total)}</Text>
        </View>
        {bar}
      </Pressable>
      <LevelBadge level={club.level} size={44} />
      </View>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(5,0,15,0.7)' }}>
          <View style={{ maxHeight: '85%', padding: 14, gap: 10, borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: '#1d1033', experimental_backgroundImage: 'linear-gradient(180deg, #4a1d7a 0%, #1d1033 60%)', borderTopWidth: 3, borderColor: '#ffd36b' }}>
            <View style={{ alignItems: 'center' }}><LevelBadge level={club.level} size={64} /></View>
            <Text style={white}>{club.level < 100 ? `${coins(club.total)} / ${coins(club.next)} to level ${club.level + 1}` : 'Top level reached'}</Text>
            {bar}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
              {[1, 0, 2].map((i) => {
                const g = list?.[i];
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                    {g ? face(g, i ? 44 : 58) : <Text style={{ fontSize: 30 }}>👤</Text>}
                    <Text numberOfLines={1} style={white}>{g?.name || '—'}</Text>
                    <View style={{ alignSelf: 'stretch', height: [110, 84, 66][i], borderRadius: 14, backgroundColor: MEDAL[i], borderBottomWidth: 8, borderColor: 'rgba(0,0,0,0.35)', elevation: 12, justifyContent: 'center' }}>
                      <Text style={[white, { fontSize: 24, textShadowColor: '#000', textShadowRadius: 6 }]}>TOP {i + 1}</Text>
                      <Text style={[white, { textShadowColor: '#000', textShadowRadius: 6 }]}>{g ? coins(g.total) : ''}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <ScrollView style={{ flexGrow: 0 }}>
              {!list && <Text style={white}>Loading…</Text>}
              {list?.slice(3).map((g, i) => (
                <View key={g.uid} style={[chip, { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, marginBottom: 6 }]}>
                  <Text style={[white, { width: 26 }]}>{i + 4}</Text>{face(g, 32)}
                  <Text numberOfLines={1} style={[white, { flex: 1, textAlign: 'left' }]}>{g.name}</Text>
                  <Text style={{ color: '#ffd36b', fontWeight: '900' }}>{coins(g.total)}</Text>
                </View>
              ))}
            </ScrollView>
            <Pressable onPress={() => setOpen(false)}><Text style={[white, { padding: 8 }]}>Close</Text></Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
