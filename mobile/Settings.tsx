import { useEffect, useState } from 'react';
import { Alert, Linking, Text, ToastAndroid, View } from 'react-native';
import { Pressable } from './Motion';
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

function Row({ icon, title, color, onPress }: { icon: string; title: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: color, borderRadius: 20, padding: 16, elevation: 8, borderBottomWidth: 4, borderColor: 'rgba(0,0,0,0.3)' }}>
      <Text style={{ fontSize: 24 }}>{icon}</Text><Text style={{ flex: 1, color: '#fff', fontWeight: '800', fontSize: 16 }}>{title}</Text><Text style={{ color: '#fff', fontSize: 22 }}>›</Text>
    </Pressable>
  );
}

export default function Settings({ edit, logout }: { edit: () => void; logout: () => Promise<void> }) {
  const [update, setUpdate] = useState<Awaited<ReturnType<typeof latest>>>(null);
  useEffect(() => { latest().then(setUpdate).catch(() => {}); }, []);
  const check = async () => {
    const u = await latest();
    setUpdate(u);
    if (!u) Alert.alert('Zeb Voice', 'This is the latest version ✅');
  };
  return (
    <View style={{ flex: 1, padding: 12, gap: 12 }}>
      <Row icon="👤" title="Edit profile" color="#7e57c2" onPress={edit} />
      {update
        ? <Row icon="🚀" title={`Update now (Version ${update.n})`} color="#2e9e5b" onPress={() => Linking.openURL(update.url).catch(fail)} />
        : <Row icon="🔄" title="Check for update" color="#1e88e5" onPress={() => check().catch(fail)} />}
      <Row icon="🚪" title="Log out" color="#d0435b" onPress={() => { GoogleSignin.signOut().catch(() => {}).then(logout).catch(fail); }} />
      <Text style={{ color: '#c3b3dc', textAlign: 'center' }}>Build {BUILD}</Text>
    </View>
  );
}
