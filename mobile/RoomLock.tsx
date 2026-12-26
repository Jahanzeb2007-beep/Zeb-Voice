import { ReactNode, useEffect, useState } from 'react';
import { Image, ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

const Btn = ({ title, press }: { title: string; press: () => void }) => <Pressable style={s.button} onPress={press}><Text style={s.bold}>{title}</Text></Pressable>;
const Code = ({ value, set }: { value: string; set: (v: string) => void }) => <TextInput style={s.input} value={value} onChangeText={(t) => set(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} secureTextEntry placeholder="••••" placeholderTextColor="#887" />;

// Asks for the password before a locked room opens. The server checks it again.
export function RoomGate({ id, check, onBack, children }: { id: string; check: (code: string) => Promise<{ ok: boolean; blocked?: boolean }>; onBack: () => void; children: (code: string) => ReactNode }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState<'wait' | 'ask' | 'in'>(id.length === 24 ? 'wait' : 'in') // only users' rooms can be locked;
  const [note, setNote] = useState('');
  const go = (c: string) => check(c).then((r) => { setState(r.ok ? 'in' : 'ask'); setNote(r.blocked ? 'Too many tries. Wait 10 minutes.' : !r.ok && c ? 'Wrong password' : ''); }).catch((e) => { setState('ask'); setNote(e.message); });
  useEffect(() => { if (id.length === 24) go(''); }, []);
  if (state === 'in') return <>{children(code)}</>;
  return (
    <View style={s.cover}>
      {state === 'ask' && <><Text style={s.title}>🔒 This room is locked</Text><Code value={code} set={setCode} /><Text style={s.note}>{note}</Text><Btn title="Enter" press={() => go(code)} /></>}
      <Btn title="Back" press={onBack} />
    </View>
  );
}

export function LockSheet({ save, close }: { save: (code: string) => void; close: () => void }) {
  const [code, setCode] = useState('');
  return (
    <View style={s.cover}>
      <Text style={s.title}>Room lock</Text>
      <Code value={code} set={setCode} />
      <Btn title="🔒 Lock with this password" press={() => code.length === 4 && save(code)} />
      <Btn title="🔓 Unlock room" press={() => save('')} />
      <Btn title="Cancel" press={close} />
    </View>
  );
}

type Item = { id: string; name: string; count: number; locked?: boolean };
export function Followed({ load, cover, open }: { load: () => Promise<Item[]>; cover: (id: string) => ImageSourcePropType; open: (room: Item) => void }) {
  const [rooms, setRooms] = useState<Item[] | null>(null);
  useEffect(() => { load().then(setRooms).catch(() => setRooms([])); }, []);
  return (
    <ScrollView style={{ flex: 1 }}>
      {rooms?.length === 0 && <Text style={s.note}>Tap the heart inside a room to follow it.</Text>}
      {rooms?.map((r) => (
        <Pressable key={r.id} style={s.row} onPress={() => open(r)}>
          <Image source={cover(r.id)} style={s.pic} />
          <Text style={[s.bold, { flex: 1 }]} numberOfLines={1}>{r.name}</Text>
          <Text style={s.bold}>{r.locked ? '🔒' : `👥 ${r.count}`}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(13,6,32,0.96)', alignItems: 'center', justifyContent: 'center', zIndex: 40, elevation: 40, gap: 12 },
  title: { color: '#ffd36b', fontSize: 20, fontWeight: '700' },
  input: { color: '#fff', fontSize: 28, letterSpacing: 12, textAlign: 'center', width: 180, borderBottomWidth: 2, borderColor: '#ffd36b' },
  button: { backgroundColor: '#b3246b', borderRadius: 22, paddingHorizontal: 24, paddingVertical: 12 },
  bold: { color: '#fff', fontWeight: '700' },
  note: { color: '#c3b3dc', textAlign: 'center', marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  pic: { width: 52, height: 52, borderRadius: 14 },
});
