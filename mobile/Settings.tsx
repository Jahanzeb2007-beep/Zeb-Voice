import { useState } from 'react';
import { Alert, Text, TextInput, View, ScrollView } from 'react-native';
import { Pressable } from './Motion';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { Request, Verify } from './Verify';

GoogleSignin.configure({ webClientId: '773316307877-2qmbb8q2f6mctg7g5snb0hsvu415d3p7.apps.googleusercontent.com' });
const fail = (e: any) => Alert.alert('Problem', e.message);

function Row({ icon, title, color, onPress }: { icon: string; title: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: color, borderRadius: 20, padding: 16, elevation: 8, borderBottomWidth: 4, borderColor: 'rgba(0,0,0,0.3)' }}>
      <Text style={{ fontSize: 24 }}>{icon}</Text><Text style={{ flex: 1, color: '#fff', fontWeight: '800', fontSize: 16 }}>{title}</Text><Text style={{ color: '#fff', fontSize: 22 }}>›</Text>
    </Pressable>
  );
}

export default function Settings({ logout, setPassword, request }: { request: Request; logout: () => Promise<void>; setPassword: (p: string) => Promise<unknown> }) {
  const [auth, setAuth] = useState(false);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const savePass = async () => {
    if (a.length < 8 || a !== b) throw new Error('The password needs 8+ characters and both entries must match.');
    await setPassword(a);
    setAuth(false); setA(''); setB('');
    Alert.alert('Zeb Voice', 'Password saved ✅');
  };
  const box = { color: '#fff', borderWidth: 1, borderColor: '#7e57c2', borderRadius: 14, padding: 12 };
  return (
    <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
      <Row icon="🔐" title="Auth: set password" color="#00897b" onPress={() => setAuth(!auth)} />
      {auth && <>
        <TextInput style={box} placeholder="New password" placeholderTextColor="#c3b3dc" secureTextEntry value={a} onChangeText={setA} />
        <TextInput style={box} placeholder="Confirm password" placeholderTextColor="#c3b3dc" secureTextEntry value={b} onChangeText={setB} />
        <Row icon="💾" title="Save password" color="#2e9e5b" onPress={() => savePass().catch(fail)} />
      </>}
      <Verify request={request} />
      <Row icon="🚪" title="Log out" color="#d0435b" onPress={() => { GoogleSignin.signOut().catch(() => {}).then(logout).catch(fail); }} />
    </ScrollView>
  );
}
