import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, Share, Text, TextInput, View } from 'react-native';
import * as Application from 'expo-application';

const btn = { borderRadius: 20, padding: 12, borderBottomWidth: 4, borderColor: 'rgba(0,0,0,0.35)', elevation: 8 };
const white = { color: '#fff', fontWeight: '900' as const, textAlign: 'center' as const };

export function InviteCard({ code, redeem, status }: { code?: string; status: () => Promise<{ used: boolean; invited: number; earned: number }>; redeem: (code: string, device: string) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState('');
  const [info, setInfo] = useState({ used: true, invited: 0, earned: 0 });
  const load = () => { status().then(setInfo).catch(() => {}); };
  useEffect(load, [open]);
  const get = () => redeem(other, Application.getAndroidId())
    .then(() => { setOther(''); load(); Alert.alert('Zeb Voice', 'VIP1 for 7 days and 30,000 coins added 🎉'); })
    .catch((e) => Alert.alert('Problem', e.message));
  return (
    <>
      <Pressable style={[btn, { backgroundColor: '#b3246b', alignSelf: 'center', marginBottom: 6 }]} onPress={() => setOpen(true)}><Text style={white}>💌 Invite friends</Text></Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(8,2,18,0.92)' }}>
          <View style={{ padding: 18, gap: 12, borderRadius: 30, experimental_backgroundImage: 'linear-gradient(160deg, #0e7c86 0%, #3a1d6e 55%, #150a2c 100%)', backgroundColor: '#3a1d6e', borderWidth: 2, borderColor: '#ffd36b', borderBottomWidth: 9, elevation: 20 }}>
            <Text style={{ fontSize: 56, textAlign: 'center' }}>🎁</Text>
            <Text style={[white, { fontSize: 20 }]}>Your invitation code</Text>
            <Text selectable style={[white, { fontSize: 34, letterSpacing: 4, color: '#ffd36b' }]}>{code || '…'}</Text>
            <Pressable style={[btn, { backgroundColor: '#1f9d6b' }]} onPress={() => code && Share.share({ message: `Join me on Zeb Voice. My invitation code: ${code}` })}><Text style={white}>Share code</Text></Pressable>
            <Text style={white}>👥 {info.invited} invited   🪙 {info.earned.toLocaleString()} earned</Text>
            {!info.used && (
              <>
              <TextInput style={{ color: '#fff', borderWidth: 1, borderColor: '#ffd36b', borderRadius: 16, padding: 12, textAlign: 'center' }} placeholder="Friend's code" placeholderTextColor="#c3b3dc" autoCapitalize="characters" value={other} onChangeText={setOther} />
              {!!other && <Pressable style={[btn, { backgroundColor: '#e08a00' }]} onPress={get}><Text style={white}>Get VIP1 + 30,000 coins</Text></Pressable>}
              </>
            )}
            <Pressable onPress={() => setOpen(false)}><Text style={white}>Close</Text></Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
