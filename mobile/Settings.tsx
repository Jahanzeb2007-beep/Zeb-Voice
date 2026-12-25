import { useEffect, useState } from 'react';
import { Alert, Button, Linking, Text, TextInput, View } from 'react-native';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { BUILD } from './build';

GoogleSignin.configure({ webClientId: '773316307877-2qmbb8q2f6mctg7g5snb0hsvu415d3p7.apps.googleusercontent.com' });
const LATEST = 'https://api.github.com/repos/Jahanzeb2007-beep/Zeb-Voice/releases/latest';
const fail = (e: any) => Alert.alert('Problem', e.message);

let asked = 0; // ask once per new version while the app stays open

export async function checkUpdate(manual = false) {
  const r = await (await fetch(LATEST)).json();
  const n = Number(String(r.tag_name || '').slice(1));
  if (n > BUILD && r.assets?.[0]) {
    if (!manual && n === asked) return;
    asked = n;
    Alert.alert('Update available', `Version ${n} is ready.`, [{ text: 'Later' }, { text: 'Update now', onPress: () => Linking.openURL(r.assets[0].browser_download_url) }]);
  } else if (manual) Alert.alert('Zeb Voice', 'No update found.');
}

export default function Settings({ login, logout }: { login: (body: object) => Promise<void>; logout: () => Promise<void> }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { checkUpdate().catch(() => {}); }, []);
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
      <Button title="Check for update" onPress={() => checkUpdate(true).catch(fail)} />
    </View>
  );
}
