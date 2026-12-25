import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, ImageBackground, ScrollView, Text, TextInput, View } from 'react-native';
import { Pressable, Sparkles } from './Motion';
import { THEMES } from './themeList';

export const RANK: Record<string, { color: string; icon: string }> = { official: { color: '#ffd23f', icon: '👑 ' }, cs: { color: '#35e0ff', icon: '🎧 ' }, manager: { color: '#59ff9c', icon: '💼 ' } };
export const rankStyle = (rank?: string) => (rank && RANK[rank] ? { color: RANK[rank].color, fontWeight: '900' as const, textShadowColor: RANK[rank].color, textShadowRadius: 8 } : undefined);
const FLAG: Record<string, string> = { Official: '👑', 'Pakistan': '🇵🇰', 'India': '🇮🇳', 'Nepal': '🇳🇵', 'Bangladesh': '🇧🇩', 'Saudi Arabia': '🇸🇦', 'UAE': '🇦🇪', 'UK': '🇬🇧', 'USA': '🇺🇸', 'China': '🇨🇳', 'Turkey': '🇹🇷', 'Malaysia': '🇲🇾', 'Indonesia': '🇮🇩', 'Bhutan': '🇧🇹' };
export type Club = { id: string; country: string; active: boolean; count: number };

function Digit({ d, i, size }: { d: string; i: number; size: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.delay(i * 160), Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.back(2)), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 420, useNativeDriver: true }), Animated.delay(900 - i * 160)]));
    a.start(); return () => a.stop();
  }, []);
  return <Animated.Text style={{ fontSize: size, fontWeight: '900', color: '#ffe9ad', textShadowColor: '#ff9d00', textShadowRadius: 12, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size / 3] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }] }}>{d}</Animated.Text>;
}
export const RoomNumber = ({ id, size = 22 }: { id: string; size?: number }) => <View style={{ flexDirection: 'row', paddingTop: size / 3, gap: 2 }}>{id.split('').map((d, i) => <Digit key={i} d={d} i={i} size={size} />)}</View>;

type Props = { request: (path: string) => Promise<any>; open: (club: Club) => void };

function useClubs(request: Props['request']) {
  const [clubs, setClubs] = useState<Club[]>([]);
  useEffect(() => { request('/api/clubs').then(setClubs).catch(() => {}); }, []);
  return clubs;
}
// A closed country room sends the visitor to one that is open.
function enter(club: Club, clubs: Club[], open: Props['open']) {
  if (club.active) return open(club);
  const other = clubs.find((c) => c.active && c.id !== '786') || clubs.find((c) => c.active);
  Alert.alert(`${club.country} CS`, 'Is country ka CS abhi nahi bana. Active room mein jayein?', [{ text: 'Nahi' }, { text: 'Haan', onPress: () => other && open(other) }]);
}

function Card({ club, big, onPress }: { club: Club; big?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ width: big ? '100%' : 112, height: big ? 140 : 130, borderRadius: 22, borderWidth: big ? 3 : 2, borderColor: big ? '#ffd23f' : '#35e0ff', overflow: 'hidden', elevation: 14, opacity: club.active ? 1 : 0.55 }}>
      <ImageBackground source={THEMES[big ? 7 : 10].image} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#140b26' }}>
        {big && <Sparkles />}
        <Text style={{ fontSize: big ? 30 : 26 }}>{FLAG[club.country]}</Text>
        <RoomNumber id={club.id} size={big ? 34 : 22} />
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '900', textShadowColor: '#000', textShadowRadius: 6, fontSize: big ? 17 : 12 }}>{big ? 'Zeb Voice Official' : `${club.country} CS`}</Text>
        <Text style={{ color: '#fff', fontSize: 11 }}>{club.active ? `🎙 ${club.count}` : '🔒 Jald'}</Text>
      </ImageBackground>
    </Pressable>
  );
}

export function Clubs({ request, open }: Props) {
  const clubs = useClubs(request);
  const official = clubs.find((c) => c.id === '786');
  const rest = clubs.filter((c) => c.id !== '786').sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <View style={{ gap: 8, marginVertical: 4 }}>
      {official && <Card big club={official} onPress={() => open(official)} />}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{rest.map((c) => <Card key={c.id} club={c} onPress={() => enter(c, clubs, open)} />)}</ScrollView>
    </View>
  );
}

export function RoomSearch({ request, open, rooms, openRoom }: Props & { rooms: { id: string; name: string }[]; openRoom: (id: string) => void }) {
  const clubs = useClubs(request);
  const [q, setQ] = useState('');
  const find = () => {
    const text = q.trim().toLowerCase();
    const club = clubs.find((c) => c.id === text);
    if (club) return enter(club, clubs, open);
    const room = text.length > 2 && rooms.find((r) => r.id.startsWith(text) || r.name.toLowerCase().includes(text));
    if (room) return openRoom(room.id);
    Alert.alert('Nahi mila', 'Is number ya naam ka room nahi hai.');
  };
  return (
    <View style={{ flex: 1, gap: 10 }}>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={find} placeholder="Room number ya naam (786, 333...)" placeholderTextColor="#c3b3dc" style={{ color: '#fff', borderWidth: 1, borderColor: '#ffd36b', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 }} />
      <Pressable onPress={find} style={{ backgroundColor: '#b3246b', borderRadius: 22, padding: 12, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>Search</Text></Pressable>
    </View>
  );
}
