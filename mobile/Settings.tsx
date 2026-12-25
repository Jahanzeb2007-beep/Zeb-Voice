import { useEffect, useState } from 'react';
import { Alert, Button, Linking, Text, TextInput, ToastAndroid, View } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { BUILD } from './build';

GoogleSignin.configure({ webClientId: '773316307877-2qmbb8q2f6mctg7g5snb0hsvu415d3p7.apps.googleusercontent.com' });
const LATEST = 'https://api.github.com/repos/Jahanzeb2007-beep/Zeb-Voice/releases/latest';
const fail = (e: any) => Alert.alert('Problem', e.message);

// Returns the newer release, or null when this app is already the latest.
async function latest() {
  const res = await fetch(LATEST);
  if (!res.ok) throw new Error('Update check nahi ho saka. Thodi der baad try karein.');
  const r = await res.json();
  const n = Number(String(r.tag_name || '').slice(1));
  return n > BUILD && r.assets?.[0] ? { n, url: r.assets[0].browser_download_url as string } : null;
}

let told = 0; // show the popup once per new version while the app stays open

// A short popup only; the app keeps working if the user does not update.
export async function notifyUpdate() {
  const u = await latest();
  if (!u || u.n === told) return;
  told = u.n;
  ToastAndroid.show('Naya update aa gaya hai. Settings mein "Update now" dabayein.', ToastAndroid.SHORT);
}

export default function Settings({ login, logout }: { login: (body: object) => Promise<void>; logout: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [update, setUpdate] = useState<Awaited<ReturnType<typeof latest>>>(null);
  useEffect(() => { latest().then(setUpdate).catch(() => {}); }, []);
  const check = async () => {
    const u = await latest();
    setUpdate(u);
    if (!u) Alert.alert('Zeb Voice', 'This is the latest version ✅');
  };
  const run = (f: () => Promise<unknown>) => { setBusy(true); f().catch(fail).finally(() => setBusy(false)); };
  const google = async () => {
    await GoogleSignin.hasPlayServices();
    const r = await GoogleSignin.signIn();
    if (r.data?.idToken) await login({ google: r.data.idToken });
  };
  const input = { color: '#fff', borderBottomWidth: 1, borderColor: '#888', padding: 10 };
  return (
    <View style={{ flex: 1, padding: 16, gap: 12 }}>
      <Button disabled={busy} title="Sign in with Google" onPress={() => run(google)} />
      <TextInput style={input} placeholder="Email" placeholderTextColor="#888" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={input} placeholder="Password (8+)" placeholderTextColor="#888" secureTextEntry value={password} onChangeText={setPassword} />
      <Button disabled={busy} title="Sign in with email" onPress={() => run(() => login({ email, password }))} />
      <Button disabled={busy} title="Create email account" onPress={() => run(() => login({ email, password, create: true }))} />
      <Button disabled={busy} title="Log out" onPress={() => run(async () => { await GoogleSignin.signOut(); await logout(); })} />
      <Text style={{ color: '#888' }}>Build {BUILD}</Text>
      {update
        ? <Button title={`Update now (Version ${update.n})`} onPress={() => Linking.openURL(update.url).catch(fail)} />
        : <Button title="Check for update" onPress={() => check().catch(fail)} />}
    </View>
  );
}
