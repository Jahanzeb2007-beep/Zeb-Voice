import { useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Pressable } from './Motion';
import { read } from './cache';

import * as Application from 'expo-application';

export type Request = (path: string, method?: string, body?: object) => Promise<any>;
const fail = (e: any) => Alert.alert('Problem', e.message);

export function Verify({ request }: { request: Request }) {
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<any>(null);
  const staff = ['owner', 'official'].includes(read<{ rank?: string }>('me', {}).rank || '');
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
    Alert.alert('Zeb Voice', r?.verified ? 'Verified! Tick lag gaya.' : 'Selfie sent. The blue tick shows after an Official approves it.');
  };
  const load = async () => {
    const r = await request('/api/selfies');
    setNext(r.next);
    if (!r.next) Alert.alert('Zeb Voice', 'No selfie requests.');
  };
  const decide = async (ok: boolean) => setNext((await request('/api/selfies', 'POST', { uid: next.uid, ok })).next);
  return (
    <View style={{ gap: 8 }}>
      {button('🤳 Verify with a selfie', '#1d9bf0', selfie)}
      {staff && button('✅ Check selfie requests', '#455a64', load)}
      {next && (
        <View style={{ gap: 8 }}>
          <Text style={{ color: '#fff', textAlign: 'center' }}>{next.name}: profile photo and selfie</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            {[next.photo, next.image].map((x, i) => x && <Image key={i} source={{ uri: `data:image/jpeg;base64,${x}` }} style={{ width: 130, height: 170, borderRadius: 14 }} />)}
          </View>
          {next.similar && <View style={{ alignItems: 'center' }}><Text style={{ color: '#ffb300', textAlign: 'center' }}>Warning: milti julti tasveer pehle se verified hai (ID {next.similarId})</Text><Image source={{ uri: `data:image/jpeg;base64,${next.similar}` }} style={{ width: 130, height: 170, borderRadius: 14 }} /></View>}
          {button('Approve', '#2e9e5b', () => decide(true))}
          {button('Reject', '#d0435b', () => decide(false))}
        </View>
      )}
    </View>
  );
}
