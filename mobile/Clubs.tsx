import { useEffect, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { Pressable } from './Motion';
import { read, save } from './cache';

export const RANK: Record<string, { color: string; icon: string }> = { owner: { color: '#e879ff', icon: '🦅 ' }, official: { color: '#ffb300', icon: '👑 ' }, cs: { color: '#35e0ff', icon: '🎧 ' }, manager: { color: '#59ff9c', icon: '💼 ' }, bdadmin: { color: '#c79bff', icon: '🛡️ ' }, agency: { color: '#ff9f43', icon: '🏢 ' }, host: { color: '#ff7eb6', icon: '🎤 ' } };
export const rankStyle = (rank?: string) => (rank && RANK[rank] ? { color: RANK[rank].color, fontWeight: '900' as const, textShadowColor: RANK[rank].color, textShadowRadius: 8 } : undefined);
// Fixed picture of the Official, Global CS and country CS rooms, used outside and inside the room.
export const CLUB_PIC: Record<string, number> = {
  '786': require('./assets/rooms/official.webp'), '100': require('./assets/rooms/globalcs.webp'),
  '333': require('./assets/rooms/flag_pk.png'),
  '111': require('./assets/rooms/flag_in.png'),
  '222': require('./assets/rooms/flag_np.png'),
  '444': require('./assets/rooms/flag_bd.png'),
  '555': require('./assets/rooms/flag_sa.png'),
  '666': require('./assets/rooms/flag_ae.png'),
  '777': require('./assets/rooms/flag_gb.png'),
  '888': require('./assets/rooms/flag_us.png'),
  '999': require('./assets/rooms/flag_cn.png'),
  '121': require('./assets/rooms/flag_tr.png'),
  '131': require('./assets/rooms/flag_my.png'),
  '141': require('./assets/rooms/flag_id.png'),
  '151': require('./assets/rooms/flag_bt.png'),
};
export const clubName = (c: Club) => (c.id === '786' ? 'Official' : `${c.country} CS`);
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
export function enter(club: Club, clubs: Club[], open: Props['open']) {
  if (club.active || read<{ rank?: string }>('me', {}).rank?.startsWith('owner')) return open(club); // the app Owner enters locked rooms too
  const other = clubs.find((c) => c.active && c.id !== '786') || clubs.find((c) => c.active);
  Alert.alert(`${club.country} CS`, 'This country has no CS yet. Go to an active room?', [{ text: 'No' }, { text: 'Yes', onPress: () => other && open(other) }]);
}

// Hands the club list to the home grid. The server sends it in a fixed order, 786 first.
export function Clubs({ request, children }: { request: Props['request']; children: (clubs: Club[]) => React.ReactElement }) {
  return children(useClubs(request));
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
    Alert.alert('Not found', 'No room has this number or name.');
  };
  return (
    <View style={{ flex: 1, gap: 10 }}>
      <TextInput value={q} onChangeText={setQ} onSubmitEditing={find} placeholder="Room name ya number" placeholderTextColor="#c3b3dc" style={{ color: '#fff', borderWidth: 1, borderColor: '#ffd36b', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10 }} />
      <Pressable onPress={find} style={{ backgroundColor: '#b3246b', borderRadius: 22, padding: 12, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>Search</Text></Pressable>
    </View>
  );
}
