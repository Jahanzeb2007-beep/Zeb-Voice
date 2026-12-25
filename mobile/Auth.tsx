import { useState } from 'react';
import { Alert, FlatList, Image, Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Pressable } from './Motion';
import * as Application from 'expo-application';

const CODES = 'PK:Pakistan,IN:India,BD:Bangladesh,NP:Nepal,SA:Saudi Arabia,AE:UAE,GB:UK,US:USA,CN:China,TR:Turkey,MY:Malaysia,ID:Indonesia,BT:Bhutan,AF:Afghanistan,AL:Albania,DZ:Algeria,AD:Andorra,AO:Angola,AR:Argentina,AM:Armenia,AU:Australia,AT:Austria,AZ:Azerbaijan,BS:Bahamas,BH:Bahrain,BB:Barbados,BY:Belarus,BE:Belgium,BZ:Belize,BJ:Benin,BO:Bolivia,BA:Bosnia,BW:Botswana,BR:Brazil,BN:Brunei,BG:Bulgaria,BF:Burkina Faso,BI:Burundi,KH:Cambodia,CM:Cameroon,CA:Canada,CV:Cape Verde,CF:Central African Republic,TD:Chad,CL:Chile,CO:Colombia,KM:Comoros,CG:Congo,CD:DR Congo,CR:Costa Rica,CI:Ivory Coast,HR:Croatia,CU:Cuba,CY:Cyprus,CZ:Czechia,DK:Denmark,DJ:Djibouti,DM:Dominica,DO:Dominican Republic,EC:Ecuador,EG:Egypt,SV:El Salvador,GQ:Equatorial Guinea,ER:Eritrea,EE:Estonia,SZ:Eswatini,ET:Ethiopia,FJ:Fiji,FI:Finland,FR:France,GA:Gabon,GM:Gambia,GE:Georgia,DE:Germany,GH:Ghana,GR:Greece,GD:Grenada,GT:Guatemala,GN:Guinea,GW:Guinea-Bissau,GY:Guyana,HT:Haiti,HN:Honduras,HU:Hungary,IS:Iceland,IR:Iran,IQ:Iraq,IE:Ireland,IL:Israel,IT:Italy,JM:Jamaica,JP:Japan,JO:Jordan,KZ:Kazakhstan,KE:Kenya,KI:Kiribati,KW:Kuwait,KG:Kyrgyzstan,LA:Laos,LV:Latvia,LB:Lebanon,LS:Lesotho,LR:Liberia,LY:Libya,LI:Liechtenstein,LT:Lithuania,LU:Luxembourg,MG:Madagascar,MW:Malawi,MV:Maldives,ML:Mali,MT:Malta,MH:Marshall Islands,MR:Mauritania,MU:Mauritius,MX:Mexico,FM:Micronesia,MD:Moldova,MC:Monaco,MN:Mongolia,ME:Montenegro,MA:Morocco,MZ:Mozambique,MM:Myanmar,NA:Namibia,NR:Nauru,NL:Netherlands,NZ:New Zealand,NI:Nicaragua,NE:Niger,NG:Nigeria,KP:North Korea,MK:North Macedonia,NO:Norway,OM:Oman,PW:Palau,PS:Palestine,PA:Panama,PG:Papua New Guinea,PY:Paraguay,PE:Peru,PH:Philippines,PL:Poland,PT:Portugal,QA:Qatar,RO:Romania,RU:Russia,RW:Rwanda,KN:Saint Kitts and Nevis,LC:Saint Lucia,VC:Saint Vincent,WS:Samoa,SM:San Marino,ST:Sao Tome,SN:Senegal,RS:Serbia,SC:Seychelles,SL:Sierra Leone,SG:Singapore,SK:Slovakia,SI:Slovenia,SB:Solomon Islands,SO:Somalia,ZA:South Africa,KR:South Korea,SS:South Sudan,ES:Spain,LK:Sri Lanka,SD:Sudan,SR:Suriname,SE:Sweden,CH:Switzerland,SY:Syria,TW:Taiwan,TJ:Tajikistan,TZ:Tanzania,TH:Thailand,TL:Timor-Leste,TG:Togo,TO:Tonga,TT:Trinidad and Tobago,TN:Tunisia,TM:Turkmenistan,TV:Tuvalu,UG:Uganda,UA:Ukraine,UY:Uruguay,UZ:Uzbekistan,VU:Vanuatu,VA:Vatican City,VE:Venezuela,VN:Vietnam,YE:Yemen,ZM:Zambia,ZW:Zimbabwe';
const COUNTRIES = CODES.split(',').map((x) => { const [c, name] = x.split(':'); return { code: c, name, flag: String.fromCodePoint(...[...c].map((l) => 127397 + l.charCodeAt(0))) }; });
const LOGO = require('./assets/logo.png');
const fail = (e: any) => Alert.alert('Problem', `${e.message || e}${e.code ? ` (code ${e.code})` : ''}`);
export type Me = { uid?: string; username?: string; gender?: string; dob?: string; country?: string; bio?: string; account?: boolean; code?: string; ip?: string; email?: string };

export const Splash = () => <View style={[s.screen, s.middle]}><Image source={LOGO} style={s.logo} /><Text style={s.title}>Zeb Voice</Text></View>;

export function CountryPicker({ value, onPick }: { value?: string; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  return (
    <>
      <Pressable style={s.input} onPress={() => setOpen(true)}><Text style={s.text}>{COUNTRIES.find((c) => c.name === value)?.flag || '🌍'}  {value || 'Select your country'}  ▾</Text></Pressable>
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={s.screen}>
          <TextInput style={s.input} placeholder="Search country" placeholderTextColor="#9fbfb5" value={q} onChangeText={setQ} />
          <FlatList data={COUNTRIES.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))} keyExtractor={(c) => c.name} keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => <Pressable style={s.row} onPress={() => { onPick(item.name); setOpen(false); setQ(''); }}><Text style={s.text}>{item.flag}  {item.name}</Text></Pressable>} />
        </View>
      </Modal>
    </>
  );
}

export function Gender({ value, onPick }: { value?: string; onPick: (v: string) => void }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{[['Male', '👨', '#1e88e5'], ['Female', '👩', '#d81b60']].map(([g, icon, color]) => (
    <Pressable key={g} style={[s.button, { flex: 1, backgroundColor: color, opacity: value === g ? 1 : 0.45 }]} onPress={() => onPick(g)}><Text style={s.bold}>{icon} {g}{value === g ? ' ✓' : ''}</Text></Pressable>
  ))}</View>;
}

export function Welcome({ login }: { login: (body: object) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const google = async () => {
    await GoogleSignin.hasPlayServices();
    await GoogleSignin.signOut().catch(() => {}); // always start with a fresh account list
    const r = await GoogleSignin.signIn();
    // Never go back to this screen without saying why.
    if (r.type !== 'success') throw new Error('Google ne sign-in cancel kar diya. Google Cloud mein Android client (package com.zeb.voice + SHA-1) aur Publish app check karein.');
    if (!r.data.idToken) throw new Error('Google ne ID token nahi diya. Web client ID check karein.');
    await login({ google: r.data.idToken, device: Application.getAndroidId() });
  };
  const [mail, setMail] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const run = (f: () => Promise<void>) => { setBusy(true); f().catch(fail).finally(() => setBusy(false)); };
  return (
    <View style={[s.screen, s.body]}>
      <Image source={LOGO} style={s.logo} />
      <Text style={s.title}>Zeb Voice</Text>
      <Pressable disabled={busy} style={[s.white, busy && { opacity: 0.6 }]} onPress={() => run(google)}>
        <Text style={s.g}>G</Text><Text style={s.dark}>{busy ? 'Signing in…' : 'Continue with Google'}</Text>
      </Pressable>
      {mail ? (
        <>
          <TextInput style={s.input} placeholder="Email" placeholderTextColor="#9fbfb5" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
          <TextInput style={s.input} placeholder="Password" placeholderTextColor="#9fbfb5" secureTextEntry value={password} onChangeText={setPassword} />
          <Pressable disabled={busy} style={[s.button, { backgroundColor: '#f2b33d' }]} onPress={() => run(() => login({ email, password }))}><Text style={s.dark}>Sign in</Text></Pressable>
          <Pressable disabled={busy} onPress={() => run(google)}><Text style={s.link}>Forgot password? Continue with Google</Text></Pressable>
        </>
      ) : <Pressable style={[s.button, { backgroundColor: '#1e88e5' }]} onPress={() => setMail(true)}><Text style={s.bold}>Continue with Email</Text></Pressable>}
    </View>
  );
}

export function ProfileSetup({ me, photo, upload, save }: { me: Me; photo: { uri: string }; upload: () => Promise<string | undefined>; save: (body: object) => Promise<void> }) {
  const [form, setForm] = useState<Me & { photo?: string; invite?: string }>({ ...me, country: me.country || COUNTRIES.find((c) => c.code === me.ip)?.name });
  const [busy, setBusy] = useState(false);
  const set = (x: object) => setForm((f) => ({ ...f, ...x }));
  const done = () => {
    if (!form.username?.trim() || !form.gender || !/^\d{4}-\d{2}-\d{2}$/.test(form.dob || '') || !form.country) return Alert.alert('Almost there', 'Fill in your name, gender, date of birth (YYYY-MM-DD) and country.');
    setBusy(true);
    save(form).catch(fail).finally(() => setBusy(false));
  };
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
      <Text style={s.title}>Your profile</Text>
      <Pressable style={{ alignSelf: 'center' }} onPress={() => upload().then((p) => p && set({ photo: p })).catch(fail)}>
        <Image source={form.photo ? { uri: `data:image/jpeg;base64,${form.photo}` } : photo} style={s.avatar} />
        <Text style={s.link}>📷 Upload photo</Text>
      </Pressable>
      <Text style={s.hint}>You can also upload it later from your profile.</Text>
      <TextInput style={s.input} placeholder="Username" placeholderTextColor="#9fbfb5" maxLength={20} value={form.username} onChangeText={(username) => set({ username })} />
      <Gender value={form.gender} onPick={(gender) => set({ gender })} />
      <TextInput style={s.input} placeholder="Date of birth (YYYY-MM-DD)" placeholderTextColor="#9fbfb5" keyboardType="number-pad" maxLength={10} value={form.dob}
        onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 8); set({ dob: [d.slice(0, 4), d.slice(4, 6), d.slice(6)].filter(Boolean).join('-') }); }} />
      <CountryPicker value={form.country} onPick={(country) => set({ country })} />
      <View style={{ backgroundColor: '#6a1b9a', borderRadius: 20, padding: 14, gap: 8, borderWidth: 2, borderColor: '#ffd23f' }}>
        <Text style={[s.bold, { textAlign: 'center', color: '#ffd23f' }]}>🎁 VIP1 free for 1 week + 30,000 coins</Text>
        <TextInput style={s.input} placeholder="Invitation code (optional)" placeholderTextColor="#e1c8f0" autoCapitalize="characters" value={form.invite} onChangeText={(invite) => set({ invite })} />
      </View>
      <Pressable disabled={busy} style={[s.button, { backgroundColor: '#f2b33d' }]} onPress={done}><Text style={s.dark}>Continue</Text></Pressable>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0f2e2b', paddingTop: 30 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: 22, gap: 14, flexGrow: 1, justifyContent: 'center' },
  logo: { width: 140, height: 140, alignSelf: 'center', borderRadius: 30 },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 3, borderColor: '#f2b33d', alignSelf: 'center', backgroundColor: '#1c4a44' },
  title: { color: '#f7efdc', fontSize: 28, fontWeight: '900', textAlign: 'center' },
  text: { color: '#fff', fontSize: 16 }, bold: { color: '#fff', fontWeight: '800', fontSize: 16 }, dark: { color: '#14231f', fontWeight: '800', fontSize: 16 },
  g: { color: '#4285f4', fontSize: 22, fontWeight: '900' },
  white: { flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff', borderRadius: 28, padding: 14, elevation: 6 },
  button: { borderRadius: 28, padding: 14, alignItems: 'center', elevation: 6 },
  input: { color: '#fff', backgroundColor: '#17403b', borderWidth: 1, borderColor: '#3d7a70', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16 },
  row: { padding: 16, borderBottomWidth: 1, borderColor: '#1c4a44' },
  link: { color: '#f2b33d', textAlign: 'center', fontWeight: '700', padding: 6 },
  hint: { color: '#9fbfb5', textAlign: 'center' },
});
