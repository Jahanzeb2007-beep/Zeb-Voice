import { useEffect, useState } from 'react';
import { Image, ImageSourcePropType, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

type Live = { id: string; name: string; owner: string; count: number; pk_until?: number; locked?: boolean; gifts?: number };

// Official first, then the room with the most gifting today, then the busiest rooms.
export function roomOrder(all: { id: string; gifts?: number }[]) {
  const gifts = (id: string) => all.find((r) => r.id === id)?.gifts || 0;
  const top = all.filter((r) => r.id !== '786' && gifts(r.id) > 0).sort((a, b) => gifts(b.id) - gifts(a.id))[0]?.id;
  return (x: { id: string; count: number }, y: { id: string; count: number }) =>
    Number(y.id === '786') - Number(x.id === '786') || Number(y.id === top) - Number(x.id === top) || y.count - x.count;
}

// Live rooms: a PK medal when a PK is on, otherwise Audio.
export function Explore({ load, cover, open }: { load: () => Promise<Live[]>; cover: (id: string) => ImageSourcePropType; open: (room: Live) => void }) {
  const [rooms, setRooms] = useState<Live[]>();
  useEffect(() => {
    const run = () => { load().then(setRooms).catch(() => setRooms((old) => old || [])); };
    run();
    const id = setInterval(run, 300000);
    return () => clearInterval(id);
  }, []);
  const pk = (r: Live) => (r.pk_until || 0) > Date.now();
  const live = (rooms || []).filter((r) => r.count > 0 || r.locked).sort(roomOrder(rooms || []));
  const white = { color: '#fff', fontWeight: '900' as const };
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={() => { load().then(setRooms).catch(() => {}); }} />} contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 8 }}>
      {!rooms && <Text style={white}>Loading…</Text>}
      {rooms && !live.length && <Text style={white}>No live rooms right now</Text>}
      {live.map((r) => (
        <Pressable key={r.id} onPress={() => open(r)} style={{ width: '48%', margin: '1%', borderRadius: 20, overflow: 'hidden', backgroundColor: '#2a1745', borderWidth: 2, borderColor: pk(r) ? '#ffd36b' : '#6d4a93', borderBottomWidth: 7, elevation: 10 }}>
          <Image source={cover(r.id)} style={{ width: '100%', aspectRatio: 1 }} />
          <View style={{ position: 'absolute', top: 6, left: 6, flexDirection: 'row', borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#fff', elevation: 8 }}>
            {pk(r)
              ? <><Text style={[white, { backgroundColor: '#e53950', paddingHorizontal: 8, paddingVertical: 3 }]}>⚔️ P</Text><Text style={[white, { backgroundColor: '#1e88e5', paddingHorizontal: 8, paddingVertical: 3 }]}>K 🏅</Text></>
              : <Text style={[white, { backgroundColor: '#1f9d6b', paddingHorizontal: 8, paddingVertical: 3 }]}>🎙 Audio</Text>}
          </View>
          <Text style={[white, { position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, paddingHorizontal: 6 }]}>{r.locked ? '🔒' : `👥 ${r.count}`}</Text>
          <View style={{ padding: 8 }}>
            <Text numberOfLines={1} style={white}>{r.name}</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}
