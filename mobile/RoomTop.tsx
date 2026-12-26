import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, ImageSourcePropType, Modal, ScrollView, Share, Text, View } from 'react-native';
import { Pressable } from './Motion';
import { Name } from './Name';

// The room name keeps moving: it leaves on the left and comes back from the right.
export function RunningName({ text }: { text: string }) {
  const [box, setBox] = useState(0);
  const [length, setLength] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!box || !length) return;
    x.setValue(box);
    const a = Animated.loop(Animated.timing(x, { toValue: -length, duration: (box + length) * 22, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [box, length, text]);
  return (
    <View style={{ height: 19, overflow: 'hidden' }} onLayout={(e) => setBox(e.nativeEvent.layout.width)}>
      <Animated.View style={{ position: 'absolute', flexDirection: 'row', width: 600, transform: [{ translateX: x }] }}>
        <Text numberOfLines={1} onLayout={(e) => setLength(e.nativeEvent.layout.width)} style={{ color: '#fff', fontWeight: '900', fontSize: 14 }}>{text}</Text>
      </Animated.View>
    </View>
  );
}

export const shareRoom = (name: string, id: string) => Share.share({ message: `Zeb Voice par mera room "${name}" join karein. Room ID: ${id}` }).catch(() => {});

type Member = { id: string; uid: string | null; name: string; rank?: string; crole?: string };
const ROLE: Record<string, string> = { owner: 'Owner', deputy: 'Deputy Owner', admin: 'Admin' };
const ORDER = ['owner', 'deputy', 'admin'];
const place = (m: Member) => (m.crole && ORDER.includes(m.crole) ? ORDER.indexOf(m.crole) : 3);

// Top right: the pictures of the people on the mics, and how many are inside. Tap the number for everyone.
export function PeopleStrip({ onMic, people, photo, code, open }: { onMic: string[]; people: Member[]; photo: (uid: string) => ImageSourcePropType; code: (uid: string) => Promise<string>; open: (uid: string) => void }) {
  const [show, setShow] = useState(false);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const list = people.filter((p, i) => !p.uid || people.findIndex((x) => x.uid === p.uid) === i).sort((a, b) => place(a) - place(b));
  useEffect(() => {
    if (!show) return;
    list.slice(0, 40).forEach((p) => { const uid = p.uid; if (uid && !codes[uid]) code(uid).then((c) => setCodes((old) => ({ ...old, [uid]: c }))).catch(() => {}); });
  }, [show, people.length]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      {onMic.slice(0, 4).map((uid) => <Pressable key={uid} onPress={() => open(uid)}><Image source={photo(uid)} style={{ width: 30, height: 30, borderRadius: 15 }} /></Pressable>)}
      <Pressable hitSlop={8} onPress={() => setShow(true)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 10, lineHeight: 13 }}>👤</Text>
        <Text style={{ color: '#fff', fontSize: 11, lineHeight: 13, fontWeight: '900' }}>{people.length}</Text>
      </Pressable>
      {show && (
        <Modal transparent animationType="slide" onRequestClose={() => setShow(false)}>
          <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={() => setShow(false)} />
          <View style={{ maxHeight: '65%', backgroundColor: '#161b40', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 14, paddingBottom: 34 }}>
            <Text style={{ color: '#ffd36b', fontSize: 18, fontWeight: '800', marginBottom: 8 }}>Room mein {people.length}</Text>
            <ScrollView>
              {list.map((p) => (
                <Pressable key={p.id} onPress={() => { if (p.uid) { setShow(false); open(p.uid); } }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 }}>
                  {p.uid ? <Image source={photo(p.uid)} style={{ width: 38, height: 38, borderRadius: 19 }} /> : <Text style={{ width: 38, textAlign: 'center', fontSize: 22 }}>👤</Text>}
                  <View style={{ flex: 1 }}>
                    <Name rank={p.rank} lines={1}>{p.name}</Name>
                    <Text style={{ color: '#aab', fontSize: 11 }}>ID: {p.uid ? codes[p.uid] || '…' : 'Guest'}</Text>
                  </View>
                  {!!p.crole && !!ROLE[p.crole] && <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800', backgroundColor: '#12945a', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, overflow: 'hidden' }}>{ROLE[p.crole]}</Text>}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}
