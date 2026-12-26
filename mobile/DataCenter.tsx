import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from './Motion';
import { C } from './theme';

type Seller = { uid: string; name: string; whatsapp: string; cnic: string; role: string };
type Data = { owner?: boolean; wallet: number; role: string; coins: number; sellers: Seller[]; staff?: { uid: string; name: string; whatsapp: string; cnic: string; role: string }[]; log: { at: number; coins: number; name: string; sent: boolean }[] };

const TITLES: Record<string, string> = { official: 'Official', official_seller: 'Official Ruby Seller', seller: 'Ruby Seller', agency: 'Agency', manager: 'Manager', bdadmin: 'BD Admin', host: 'Host', cs: 'CS' };
const JOBS = ['agency', 'manager', 'bdadmin', 'host', 'cs'];
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const digits = (v: string) => v.replace(/\D/g, '');
// Any number can be typed; the account holds at most this much.
const cap = (v: string) => Math.min(Number(v), 999_999_999_999_999);

function Field(p: React.ComponentProps<typeof TextInput>) {
  return <TextInput style={s.input} placeholderTextColor={C.dim} autoCapitalize="none" {...p} />;
}

function Reports({ request }: { request: (path: string, method?: string, body?: object) => Promise<any> }) {
  const [list, setList] = useState<{ at: number; uid: string; name: string; from: string; by: string; reason: string }[]>([]);
  const fail = (e: any) => Alert.alert('Problem', e.message);
  useEffect(() => { request('/api/reports').then(setList).catch(fail); }, []);
  return (
    <View style={s.card}>
      <Text style={s.gold}>Reports ({list.length})</Text>
      {list.map((r) => (
        <View key={`${r.uid}${r.from}`} style={{ paddingVertical: 8 }}>
          <Text selectable style={s.big}>{r.name} · {r.reason}</Text>
          <Text selectable style={s.dim}>ID: {r.uid} · by {r.by} · {new Date(r.at).toLocaleDateString()}</Text>
          <Pressable style={s.button} onPress={() => request('/api/reports', 'POST', { uid: r.uid, from: r.from }).then(setList).catch(fail)}><Text style={s.big}>Done</Text></Pressable>
        </View>
      ))}
    </View>
  );
}

import { Reviews } from './Verify';

export function DataCenter({ request }: { request: (path: string, method?: string, body?: object) => Promise<any> }) {
  const [who, setWho] = useState('');
  const [badge, setBadge] = useState('vip1');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ uid: '', name: '', whatsapp: '', cnic: '', role: 'seller', coins: '' });
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  useEffect(() => { request('/api/data', 'POST', {}).then(setData).catch((e) => setError(e.message)); }, []);

  const post = (path: string, body: object, done: () => void) => {
    setBusy(true);
    request(path, 'POST', body).then((d) => { if (d.role !== undefined) setData(d); done(); Alert.alert('Done', 'Completed ✅'); }).catch((e) => Alert.alert('Problem', e.message)).finally(() => setBusy(false));
  };
  const confirm = (message: string, yes: () => void) => Alert.alert('Confirm', message, [{ text: 'No' }, { text: 'Yes', onPress: yes }]);

  if (!data) return <Text style={s.dim}>{error || 'Loading…'}</Text>;
  const official = data.role === 'official';
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      {(data.owner || data.role === 'official') && <Reviews request={request} />}
      <View style={s.card}>
        <Text style={[s.gold, { fontSize: 20 }]}>{data.owner ? '🦅 Owner' : TITLES[data.role]}</Text>
        <Text style={s.big}>💼 Sale stock: {data.role === 'seller' ? num(data.coins) : 'Unlimited'}</Text>
        <Text style={s.big}>🎁 Gift wallet: {num(data.wallet)}</Text>
      </View>

      {(data.owner || official) && <Reports request={request} />}

      {data.owner && (
        <View style={s.card}>
          <Text style={s.gold}>Owner controls</Text>
          <Field placeholder="User ID" value={who} onChangeText={setWho} />
          {([['Make Official', '/api/official', false], ['Remove Official', '/api/official', true], ['Make App CS (1 month)', '/api/data/appcs', false], ['Make Global CS', '/api/data/globalcs', false], ['Remove Global CS', '/api/data/globalcs', true], ['Remove App CS', '/api/data/appcs', true]] as const).map(([title, path, remove]) => (
            <Pressable key={title} disabled={busy} style={s.button} onPress={() => confirm(`${title}?\nID: ${who.trim()}`, () => post(path, { uid: who.trim(), remove }, () => { setWho(''); request('/api/data', 'POST', {}).then(setData).catch(() => {}); }))}><Text style={s.text}>{title}</Text></Pressable>
          ))}
        </View>
      )}

      <View style={s.card}>
        <Text style={s.gold}>Send Ruby</Text>
        <Field placeholder="User ID (UID)" value={to} onChangeText={setTo} />
        <Field placeholder="Kitne Ruby" keyboardType="number-pad" value={amount} onChangeText={(v) => setAmount(digits(v))} />
        {!!amount && <Text style={s.dim}>{num(cap(amount))} Ruby</Text>}
        <Pressable disabled={busy} style={s.button} onPress={() => confirm(`${num(cap(amount))} Ruby\nID: ${to.trim()}\nSend?`, () => post('/api/data/send', { uid: to.trim(), coins: cap(amount) }, () => setAmount('')))}>
          <Text style={s.text}>Send</Text>
        </Pressable>
      </View>

      {official && (
        <View style={s.card}>
          <Text style={s.gold}>Add a seller or role</Text>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {['official_seller', 'seller', ...JOBS].map((r) => (
              <Pressable key={r} style={[s.chip, { flex: 0 }, form.role === r && s.on]} onPress={() => setForm({ ...form, role: r })}><Text style={s.text}>{TITLES[r]}</Text></Pressable>
            ))}
          </View>
          <Field placeholder="User ID (UID)" value={form.uid} onChangeText={(uid) => setForm({ ...form, uid: uid.trim() })} />
          <Field placeholder="Naam" autoCapitalize="words" value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
          <Field placeholder="WhatsApp (92300...)" keyboardType="phone-pad" value={form.whatsapp} onChangeText={(whatsapp) => setForm({ ...form, whatsapp })} />
          {['cs', 'seller', 'official_seller'].includes(form.role) && <Field placeholder="CNIC (13 digits)" keyboardType="number-pad" value={form.cnic} onChangeText={(cnic) => setForm({ ...form, cnic })} />}
          {form.role === 'seller' && <Field placeholder="Ruby to give" keyboardType="number-pad" value={form.coins} onChangeText={(v) => setForm({ ...form, coins: digits(v) })} />}
          {form.role === 'seller' && !!form.coins && <Text style={s.dim}>{num(Number(form.coins))} Ruby</Text>}
          <Pressable disabled={busy} style={s.button} onPress={() => confirm(`Make ${form.name} ${TITLES[form.role]}?`, () => post(JOBS.includes(form.role) ? '/api/data/staff' : '/api/data/seller', { ...form, coins: form.role === 'seller' ? Number(form.coins) : 0 }, () => setForm({ ...form, uid: '', name: '', whatsapp: '', cnic: '', coins: '' })))}>
            <Text style={s.text}>Save</Text>
          </Pressable>
        </View>
      )}

      {data.role === 'official' && (
        <View style={s.card}>
          <Text style={s.gold}>Give or remove a VIP frame</Text>
          <TextInput style={s.input} placeholder="User ID" placeholderTextColor={C.dim} value={who} onChangeText={setWho} autoCapitalize="none" />
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            {['vip1', 'vip2', 'vip3', 'vip4', 'vip5', 'vip6', 'vip7'].map((b) => (
              <Pressable key={b} style={[s.chip, { flex: 0 }, badge === b && s.on]} onPress={() => setBadge(b)}><Text style={s.text}>{b}</Text></Pressable>
            ))}
          </View>
          {[false, true].map((remove) => (
            <Pressable key={String(remove)} disabled={busy} style={s.button} onPress={() => confirm(`${remove ? 'Remove' : 'Give'} the ${badge} frame?`, () => post('/api/data/badge', { uid: who.trim(), badge, remove }, () => setWho('')))}><Text style={s.text}>{remove ? 'Remove frame' : 'Give frame'}</Text></Pressable>
          ))}
        </View>
      )}
      {data.staff?.map((x) => (
        <View key={x.role + x.uid} style={s.card}>
          <Text style={s.text}>{x.name} • {TITLES[x.role]}</Text>
          <Text style={s.dim}>{x.whatsapp}  |  CNIC {x.cnic}{'\n'}{x.uid}</Text>
          <Pressable onPress={() => confirm(`Remove the ${TITLES[x.role]} role from ${x.name}?`, () => post('/api/data/staff', { uid: x.uid, role: x.role, remove: true }, () => {}))}><Text style={s.gold}>Remove</Text></Pressable>
        </View>
      ))}
      {data.sellers.map((x) => (
        <Pressable key={x.uid} style={s.card} onPress={() => { setForm({ ...x, coins: '' }); setTo(x.uid); }}>
          <Text style={s.text}>{x.name} • {TITLES[x.role]}</Text>
          <Text style={s.dim}>{x.whatsapp}  |  CNIC {x.cnic}{'\n'}{x.uid}</Text>
          <Pressable onPress={() => confirm(`Remove ${x.name} from the seller list?`, () => post('/api/data/remove', { uid: x.uid }, () => {}))}><Text style={s.gold}>Remove</Text></Pressable>
        </Pressable>
      ))}

      {data.log.map((l) => (
        <Text key={`${l.at}${l.sent}`} style={s.dim}>{new Date(l.at).toLocaleString()} — {l.sent ? 'Bheje' : 'Mile'} {num(l.coins)} ({l.name})</Text>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  text: { color: '#fff', fontWeight: '700', textAlign: 'center' }, dim: { color: C.dim, marginTop: 4 }, gold: { color: C.gold, fontWeight: '800', marginTop: 4 },
  big: { color: '#fff', fontSize: 24, fontWeight: '800' },
  card: { borderWidth: 1, borderColor: C.gold, borderBottomWidth: 6, elevation: 10, backgroundColor: C.card, borderRadius: 22, padding: 14, marginBottom: 10 },
  input: { backgroundColor: '#140b26', color: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, marginTop: 8 },
  button: { borderBottomWidth: 4, borderColor: 'rgba(0,0,0,0.35)', elevation: 6, backgroundColor: C.green, borderRadius: 20, padding: 12, marginTop: 10 },
  row: { flexDirection: 'row', gap: 8, marginTop: 8 },
  chip: { flex: 1, borderWidth: 1, borderColor: C.gold, borderRadius: 16, padding: 10 }, on: { backgroundColor: C.green },
});
