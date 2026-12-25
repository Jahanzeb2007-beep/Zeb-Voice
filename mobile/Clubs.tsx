import { useEffect, useState } from 'react';
import { Alert, Image, ImageBackground, ScrollView, Text, TextInput, View } from 'react-native';
import { Pressable } from './Motion';
import { THEMES } from './themeList';
import { read, save } from './cache';

export const RANK: Record<string, { color: string; icon: string }> = { owner: { color: '#e879ff', icon: '🦅 ' }, official: { color: '#ffb300', icon: '👑 ' }, cs: { color: '#35e0ff', icon: '🎧 ' }, manager: { color: '#59ff9c', icon: '💼 ' }, bdadmin: { color: '#c79bff', icon: '🛡️ ' }, agency: { color: '#ff9f43', icon: '🏢 ' }, host: { color: '#ff7eb6', icon: '🎤 ' } };
export const rankStyle = (rank?: string) => (rank && RANK[rank] ? { color: RANK[rank].color, fontWeight: '900' as const, textShadowColor: RANK[rank].color, textShadowRadius: 8 } : undefined);
const DP: Record<string, number> = { '786': require('./assets/rooms/official.webp'), '100': require('./assets/rooms/globalcs.webp') };
const FLAG: Record<string, string> = { Official: '👑', 'Pakistan': '🇵🇰', 'India': '🇮🇳', 'Nepal': '🇳🇵', 'Bangladesh': '🇧🇩', 'Saudi Arabia': '🇸🇦', 'UAE': '🇦🇪', 'UK': '🇬🇧', 'USA': '🇺🇸', 'China': '🇨🇳', 'Turkey': '🇹🇷', 'Malaysia': '🇲🇾', 'Indonesia': '🇮🇩', 'Bhutan': '🇧🇹' };
export type Club = { id: string; country: string; active: boolean; count: number };

// Official and CS numbers: gold and still.
export const RoomNumber = ({ id, size = 22 }: { id: string; size?: number }) => <Text style={{ fontSize: size, fontWeight: '900', letterSpacing: 2, color: '#ffd700', textShadowColor: '#a86b00', textShadowRadius: 8 }}>{id}</Text>;

type Props = { request: (path: string) => Promise<any>; open: (club: Club) => void };

let saved: { at: number; clubs: Club[] } = { at: 0, clubs: read<Club[]>('clubs', []) }; // shown at once; asked at most every 5 minutes

function useClubs(request: Props['request']) {
  const [clubs, setClubs] = useState<Club[]>(saved.clubs);
  useEffect(() => {
    if (Date.now() - saved.at < 5 * 60000) return;
    request('/api/clubs').then((list: Club[]) => { saved = { at: Date.now(), clubs: list }; save('clubs', list); setClubs(list); }).catch(() => {});
  }, []);
  return clubs;
}
// A closed country room sends the visitor to one that is open.
function enter(club: Club, clubs: Club[], open: Props['open']) {
  if (club.active) return open(club);
  const other = clubs.find((c) => c.active && c.id !== '786') || clubs.find((c) => c.active);
  Alert.alert(`${club.country} CS`, 'Is country ka CS abhi nahi bana. Active room mein jayein?', [{ text: 'Nahi' }, { text: 'Haan', onPress: () => other && open(other) }]);
}

// The Official and every CS club look the same; only user rooms differ.
function Card({ club, onPress }: { club: Club; onPress: () => void }) {
  const official = club.id === '786';
  return (
    <Pressable onPress={onPress} style={{ width: 116, height: 136, borderRadius: 22, borderWidth: 2, borderColor: '#ffd23f', overflow: 'hidden', elevation: 14 }}>
      <ImageBackground source={THEMES[official ? 7 : 10].image} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#140b26' }}>
        {DP[club.id] ? <Image source={DP[club.id]} style={{ width: 62, height: 62, borderRadius: 31, borderWidth: 2, borderColor: '#ffd23f' }} /> : <Text style={{ fontSize: 34 }}>{FLAG[club.country]}</Text>}
        <RoomNumber id={club.id} />
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '900', textShadowColor: '#000', textShadowRadius: 6, fontSize: 12 }}>{official ? 'Official' : `${club.country} CS`}</Text>
        <Text style={{ color: '#fff', fontSize: 11 }}>{club.active ? `🎙 ${club.count}` : '🔒 Jald'}</Text>
      </ImageBackground>
    </Pressable>
  );
}

export function Clubs({ request, open }: Props) {
  const clubs = useClubs(request); // the server sends them in a fixed order, 786 first
  return (
    <View style={{ marginVertical: 4 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{clubs.map((c) => <Card key={c.id} club={c} onPress={() => enter(c, clubs, open)} />)}</ScrollView>
    </View>
  );
}

export function RoomSearch({ request, open, rooms, openRoom }: Props & { rooms: { id: string; name: string; no?: string }[]; openRoom: (id: string) => void }) {
  const clubs = useClubs(request);
  const [q, setQ] = useState('');
  const find = () => {
    const text = q.trim().toLowerCase();
    const club = clubs.find((c) => c.id === text);
    if (club) return enter(club, clubs, open);
    const room = text.length > 2 && rooms.find((r) => r.no === text || r.name.toLowerCase().includes(text));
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
