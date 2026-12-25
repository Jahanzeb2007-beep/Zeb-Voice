import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { coins } from './gifts';

export type Pk = { mine: number; theirs: number; until: number };
const chip = { backgroundColor: '#32204f', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 };
const white = { color: '#fff', fontWeight: '800' as const };

export function Arena({ pk, ask, note, start, accept, end }: { pk: Pk | null; ask: string; note: string; start: (no: string) => void; accept: () => void; end: () => void }) {
  const [open, setOpen] = useState(false);
  const [no, setNo] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!pk) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [pk?.until]);
  const left = pk ? Math.max(0, Math.ceil((pk.until - now) / 1000)) : 0;
  useEffect(() => { if (pk && left === 0) end(); }, [left === 0]);
  return (
    <View style={{ gap: 4 }}>
      {pk && (
        <View>
          <Text style={[white, { textAlign: 'center' }]}>{left > 300 ? `PK starts in ${left - 300}` : left ? `PK ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : pk.mine === pk.theirs ? 'Draw' : pk.mine > pk.theirs ? 'You won 🏆' : 'Other room won'}</Text>
          <View style={{ flexDirection: 'row', borderRadius: 10, overflow: 'hidden' }}>
            <Text style={[white, { flex: (pk.mine + 1) / (pk.mine + pk.theirs + 2) + 0.3, backgroundColor: '#e53950', padding: 6 }]}>{coins(pk.mine)}</Text>
            <Text style={[white, { flex: (pk.theirs + 1) / (pk.mine + pk.theirs + 2) + 0.3, backgroundColor: '#1e88e5', padding: 6, textAlign: 'right' }]}>{coins(pk.theirs)}</Text>
          </View>
        </View>
      )}
      {ask !== '' && <Pressable style={[chip, { backgroundColor: '#c0392b' }]} onPress={accept}><Text style={white}>⚔️ You are invited to PK. Tap to accept</Text></Pressable>}
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
        <Pressable style={chip} onPress={() => setOpen(!open)}><Text style={white}>⚔️ PK</Text></Pressable>
        {open && <>
          <Pressable style={chip} onPress={() => start('')}><Text style={white}>🌍 Random</Text></Pressable>
          <TextInput style={[chip, { color: '#fff', minWidth: 100 }]} placeholder="Room number" placeholderTextColor="#c3b3dc" keyboardType="number-pad" value={no} onChangeText={setNo} />
          <Pressable style={chip} onPress={() => no && start(no)}><Text style={white}>Invite</Text></Pressable>
        </>}
      </View>
      {!!note && <Text style={{ color: '#c3b3dc', textAlign: 'center' }}>{note}</Text>}
    </View>
  );
}
