import { useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, TextInput, View, Image } from 'react-native';
import { Pressable } from './Motion';
import { soon } from './screens';
import { C } from './theme';

type Request = (path: string, method?: string, body?: object) => Promise<any>;
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));
const ROLE: Record<string, string> = { leader: '👑 Leader', co: '💠 Co-Leader', admin: '🛡️ Admin', member: 'Member' };
const Btn = ({ t, on }: { t: string; on: () => void }) => <Pressable style={s.btn} onPress={on}><Text style={s.btnText}>{t}</Text></Pressable>;
const sure = (t: string, on: () => void) => Alert.alert(t, 'Are you sure?', [{ text: 'No' }, { text: 'Yes', onPress: on }]);

export function Tasks({ request }: { request: Request }) {
  const claim = (action: string) => request('/api/family/act', 'POST', { action }).then(() => Alert.alert('Mubarak', '+700 Family EXP')).catch(fail);
  return (
    <ScrollView>
      {[['📅 Daily check-in', 'checkin'], ['🎙 30 minutes on mic', 'task30'], ['🎙 60 minutes on mic', 'task60'], ['⚔️ Room PK (audio)', ''], ['💌 Invite friends', '']].map(([t, action]) => (
        <View key={t} style={s.card}><View style={s.grow}><Text style={s.bold}>{t}</Text><Text style={s.dim}>{action ? '+700 Family EXP' : 'Coming soon'}</Text></View><Btn t={action ? 'Claim' : 'Soon'} on={action ? () => claim(action) : soon} /></View>
      ))}
    </ScrollView>
  );
}

export function FamilyHome({ uid, request, onOpen, onBack, onRanking, reload, home: f }: { uid: string; request: Request; onOpen: (tab: string) => void; onBack: () => void; onRanking: () => void; reload: () => void; home: any }) {
  const [view, setView] = useState('home');
  const [open, setOpen] = useState('');
  const [text, setText] = useState('');
  const [form, setForm] = useState({ name: f.name, notice: f.notice, tag: f.tag });
  const [rooms, setRooms] = useState<any[]>([]);
  useEffect(() => {
    request('/api/rooms').then(setRooms).catch(fail);
  }, []);
  useEffect(() => {
    const timer = setInterval(reload, view === 'chat' ? 60000 : 600000);
    return () => clearInterval(timer);
  }, [view]);
  const act = (action: string, extra: object = {}) => request('/api/family/act', 'POST', { action, ...extra }).then(reload).catch(fail);
  const role = f.people.find((p: any) => p.uid === uid)?.role || 'member';
  const boss = role === 'leader' || role === 'co';
  const level = Math.floor(f.exp / 350000) + 1;
  const head = (t: string) => <View style={s.row}><Pressable onPress={view === 'home' ? onBack : () => { setView('home'); reload(); }}><Text style={s.back}>‹</Text></Pressable><Text style={s.title}>{t}</Text></View>;

  if (view === 'task') return <View style={s.full}>{head('Tasks & Rewards')}<Tasks request={request} /></View>;
  if (view === 'chat') return (
    <View style={s.full}>
      {head('Family Chat')}
      <ScrollView>{f.chat.map((m: any, i: number) => <View key={i} style={s.card}><Text style={s.gold}>{m.name}: <Text style={s.white}>{m.text}</Text></Text></View>)}</ScrollView>
      <View style={s.row}><TextInput style={[s.input, s.grow]} value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={C.dim} /><Pressable onPress={() => { act('chat', { text }); setText(''); }}><Image style={{ width: 128, height: 32 }} source={require('./assets/ui/send.png')} /></Pressable></View>
    </View>
  );
  return (
    <ScrollView style={s.full} keyboardShouldPersistTaps="handled">
      {head(f.name)}
      <View style={s.hero}>
        <Text style={s.shield}>🛡️</Text>
        <Text style={s.title}>{f.tag ? `【${f.tag}】` : f.name}</Text>
        <Text style={s.white}>Lv.{level} · {f.people.length}/100</Text>
        <View style={s.track}><View style={[s.fill, { width: `${(f.exp % 350000) / 3500}%` }]} /></View>
        <Text style={s.dim}>{f.exp % 350000}/350000 EXP</Text>
        <Text style={s.white}>📢 {f.notice || 'No announcements'}</Text>
      </View>
      <View style={s.grid}>
        {[['📋', 'Task', () => setView('task')], ['💬', 'Chat', () => setView('chat')], ['💌', 'Invite', () => Share.share({ message: `Join my family "${f.name}" on Zeb Voice!` })], ['🏪', 'Store', () => onOpen('Store')], ['⚔️', 'PK soon', soon], ['🏆', 'Ranking', onRanking]].map(([i, t, on]: any) => (
          <Pressable key={t} style={s.tile} onPress={on}><Text style={s.icon}>{i}</Text><Text style={s.bold}>{t}</Text></Pressable>
        ))}
      </View>
      {f.requests.length > 0 && <Text style={s.label}>Join requests</Text>}
      {f.requests.map((r: any) => <View key={r.uid} style={s.card}><Text style={[s.bold, s.grow]}>{r.name}</Text><Btn t="Approve" on={() => act('approve', { target: r.uid })} /><Btn t="Reject" on={() => act('reject', { target: r.uid })} /></View>)}
      <Text style={s.label}>Members</Text>
      {boss && <Text style={s.dim}>Role dene ke liye member ko der tak dabayein. Co-Leader {f.people.filter((p: any) => p.role === 'co').length}/2 · Admin {f.people.filter((p: any) => p.role === 'admin').length}/5</Text>}
      {f.people.map((p: any) => (
        <Pressable key={p.uid} style={[s.card, s.wrap]} onPress={() => setOpen('')} onLongPress={() => setOpen(p.uid)}>
          <Text style={[s.bold, s.grow]}>{p.name}</Text><Text style={s.gold}>{ROLE[p.role] || 'Member'}</Text>
          {open === p.uid && boss && p.uid !== uid && p.role !== 'leader' && (role === 'leader' || p.role !== 'co') && (
            <View style={s.actions}>
              {role === 'leader' && <Btn t="Make Co-Leader" on={() => act('role', { target: p.uid, role: 'co' })} />}
              <Btn t="Make Admin" on={() => act('role', { target: p.uid, role: 'admin' })} />
              <Btn t="Member" on={() => act('role', { target: p.uid, role: 'member' })} />
              <Btn t="Remove" on={() => sure('Remove member', () => act('kick', { target: p.uid }))} />
              {role === 'leader' && <Btn t="Make Leader" on={() => sure('Transfer leadership', () => act('transfer', { target: p.uid }))} />}
            </View>
          )}
        </Pressable>
      ))}
      <Text style={s.label}>Family clubs</Text>
      {rooms.filter((r) => f.people.some((p: any) => p.uid === r.id)).map((r) => <View key={r.id} style={s.card}><Text style={s.bold}>🎙 {r.name} · {r.count}</Text></View>)}
      {boss && <>
        <Text style={s.label}>Edit family</Text>
        {(['name', 'tag', 'notice'] as const).map((k) => <TextInput key={k} style={s.input} value={form[k]} maxLength={k === 'notice' ? 100 : k === 'tag' ? 10 : 20} placeholder={k} placeholderTextColor={C.dim} onChangeText={(v) => setForm({ ...form, [k]: v })} />)}
        <Btn t="Save" on={() => act('edit', form)} />
      </>}
      <Btn t={role === 'leader' ? 'Disband family' : 'Leave family'} on={() => sure(f.name, () => act(role === 'leader' ? 'disband' : 'leave'))} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  full: { flex: 1 },
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 },
  wrap: { flexWrap: 'wrap' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', width: '100%', gap: 6 },
  back: { color: C.white, fontSize: 34, paddingHorizontal: 8 },
  title: { color: C.gold, fontSize: 22, fontWeight: '800' },
  hero: { alignItems: 'center', gap: 6, padding: 18, borderRadius: 24, backgroundColor: C.green, borderWidth: 2, borderBottomWidth: 7, borderColor: C.gold, elevation: 12 },
  shield: { fontSize: 64 },
  icon: { fontSize: 32 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 12 },
  tile: { width: '31%', alignItems: 'center', paddingVertical: 12, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderBottomWidth: 5, borderColor: C.gold, elevation: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, marginTop: 8, borderRadius: 16, backgroundColor: C.card, borderBottomWidth: 3, borderColor: C.green, elevation: 4 },
  btn: { backgroundColor: C.gold, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, marginTop: 4, alignItems: 'center', borderBottomWidth: 3, borderColor: '#8a6420' },
  btnText: { color: C.bg, fontWeight: '800' },
  label: { color: C.gold, fontSize: 18, fontWeight: '700', marginTop: 16 },
  input: { color: C.white, backgroundColor: C.card, borderRadius: 14, padding: 12, marginTop: 6 },
  track: { width: '100%', height: 10, borderRadius: 5, backgroundColor: C.bg, overflow: 'hidden' },
  fill: { height: 10, backgroundColor: C.gold },
  white: { color: C.white },
  bold: { color: C.white, fontWeight: '700' },
  gold: { color: C.gold, fontWeight: '700' },
  dim: { color: C.dim },
});
