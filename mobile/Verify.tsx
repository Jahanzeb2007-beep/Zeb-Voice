import { useEffect, useState } from 'react';
import { Alert, Image, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Pressable } from './Motion';

import * as Application from 'expo-application';

export type Request = (path: string, method?: string, body?: object) => Promise<any>;
const fail = (e: any) => Alert.alert('Problem', e.message);

export function Verify({ request }: { request: Request }) {
  const [busy, setBusy] = useState(false);
  const button = (title: string, color: string, press: () => Promise<unknown>) => (
    <Pressable disabled={busy} onPress={() => { setBusy(true); press().catch(fail).finally(() => setBusy(false)); }} style={{ backgroundColor: color, borderRadius: 20, padding: 14, alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '800' }}>{busy ? 'Please wait…' : title}</Text>
    </Pressable>
  );
  const selfie = async () => {
    if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) throw new Error('Camera permission is needed.');
    const shot = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.8 });
    if (shot.canceled) return;
    const small = await (await ImageManipulator.manipulate(shot.assets[0].uri).resize({ width: 480 }).renderAsync()).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
    const r = await request('/api/selfie', 'POST', { image: small.base64, device: Application.getAndroidId() });
    Alert.alert('Zeb Voice', r?.verified ? 'Aap pehle se verified hain.' : 'Selfie bhej di. Owner ya Official approve karega to tick lagega.');
  };
  return (
    <View style={{ gap: 8 }}>
      {button('🤳 Verify with a selfie', '#1d9bf0', selfie)}
    </View>
  );
}

/** Data Center of the Owner and Officials: waiting selfies and verified IDs. */
export function Reviews({ request }: { request: Request }) {
  const [data, setData] = useState<{ next: any; approved: { uid: string; name: string }[] }>({ next: null, approved: [] });
  const [id, setId] = useState('');
  const run = (method = 'GET', body?: object) => request('/api/selfies', method, body).then(setData).catch(fail);
  useEffect(() => { run(); }, []);
  const tap = (title: string, color: string, press: () => void) => <Pressable onPress={press} style={{ backgroundColor: color, borderRadius: 16, padding: 10, alignItems: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>{title}</Text></Pressable>;
  const { next, approved } = data;
  return (
    <View style={{ gap: 8, padding: 12, margin: 8, borderRadius: 18, backgroundColor: '#1c1638' }}>
      <Text style={{ color: '#ffd36b', fontWeight: '800', fontSize: 16 }}>Face verification</Text>
      {tap('🔄 Refresh', '#455a64', () => run())}
      {next ? <>
        <Text selectable style={{ color: '#fff' }}>{next.name} · ID {next.uid}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          {[next.photo, next.image].map((x, i) => x && <Image key={i} source={{ uri: `data:image/jpeg;base64,${x}` }} style={{ width: 130, height: 170, borderRadius: 14 }} />)}
        </View>
        {tap('Approve', '#2e9e5b', () => run('POST', { uid: next.uid, ok: true }))}
        {tap('De-approve', '#d0435b', () => run('POST', { uid: next.uid, ok: false }))}
      </> : <Text style={{ color: '#aaa' }}>Koi selfie baqi nahi</Text>}
      {approved.map((a) => <View key={a.uid} style={{ gap: 4 }}><Text selectable style={{ color: '#fff' }}>✓ {a.name} · {a.uid}</Text>{tap('De-approve', '#d0435b', () => run('POST', { uid: a.uid, ok: false }))}</View>)}
      <TextInput value={id} onChangeText={setId} placeholder="User ID" placeholderTextColor="#888" autoCapitalize="none" style={{ color: '#fff', borderWidth: 1, borderColor: '#555', borderRadius: 12, padding: 8 }} />
      {tap('Is ID ka tick hatayein', '#d0435b', () => run('POST', { uid: id, ok: false }))}
    </View>
  );
}
