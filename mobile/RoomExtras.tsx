import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Modal, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Motion';
import { Name } from './Name';

export type Join = { id: string; name: string; uid: string | null; rank?: string };
export type Score = { until: number; points: Record<string, number> };
type Row = { uid: string; name: string; points: number };
type Board = { day: Row[]; week: Row[]; dayTotal: number; weekTotal: number };
type Item = { icon: string; label: string; press: () => void };

const short = (n: number) => (n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.floor(n / 100) / 10}K` : `${n}`);
const white = { color: '#fff', fontWeight: '800' as const };

// Slides in for 3.5 seconds when somebody comes in.
export function Entrance({ who, photo, done }: { who: Join; photo?: { uri: string }; done: () => void }) {
  const x = useRef(new Animated.Value(-320)).current;
  useEffect(() => {
    Animated.spring(x, { toValue: 0, friction: 8, useNativeDriver: true }).start();
    const t = setTimeout(done, 3500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 8, top: '47%', zIndex: 15, elevation: 15, flexDirection: 'row', alignItems: 'center', gap: 6, padding: 4, paddingRight: 14, borderRadius: 20, backgroundColor: 'rgba(91,60,190,0.95)', borderWidth: 1, borderColor: '#ffd36b', transform: [{ translateX: x }] }}>
      {photo ? <Image source={photo} style={{ width: 28, height: 28, borderRadius: 14 }} /> : <Text style={{ fontSize: 20 }}>👤</Text>}
      <Name rank={who.rank} style={{ ...white, fontSize: 12 }} lines={1}>{who.name}</Name>
      <Text style={{ color: '#fff', fontSize: 12 }}>entered the room</Text>
    </Animated.View>
  );
}

// Small trophy with the last 24 hours under it; a tap opens the list of top gifters.
export function Trophy({ total, top, size, load, photo }: { total: number; top: number; size: number; load: () => Promise<Board>; photo: (uid: string) => { uri: string } }) {
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState(false);
  const [data, setData] = useState<Board>();
  const show = () => { setOpen(true); setData(undefined); load().then(setData).catch(() => setOpen(false)); };
  const list = data ? (week ? data.week : data.day) : [];
  return (
    <>
      <Pressable hitSlop={10} onPress={show} style={{ position: 'absolute', left: -4, top, zIndex: 2, elevation: 12, alignItems: 'center' }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#1565e0', borderWidth: 2, borderColor: '#ffe27a', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: size * 0.5 }}>🏆</Text>
        </View>
        {total > 0 && <Text style={{ ...white, fontSize: 9, marginTop: 1, paddingHorizontal: 5, borderRadius: 7, overflow: 'hidden', backgroundColor: '#1565e0' }}>{short(total)}</Text>}
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' }} onPress={() => setOpen(false)} />
        <View style={{ height: '62%', padding: 14, gap: 10, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: '#241650', experimental_backgroundImage: 'linear-gradient(180deg, #4a2a86 0%, #1a1145 55%)', borderTopWidth: 2, borderColor: '#ffd36b' }}>
          <Text style={{ ...white, fontSize: 17, textAlign: 'center', color: '#ffe27a' }}>🏆 Trophy</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {['24 Hours', '7 Days'].map((label, i) => (
              <Pressable key={label} onPress={() => setWeek(i === 1)} style={{ flex: 1, alignItems: 'center', padding: 7, borderRadius: 18, backgroundColor: week === (i === 1) ? '#ffb300' : 'rgba(255,255,255,0.15)' }}>
                <Text style={{ ...white, fontSize: 12, color: week === (i === 1) ? '#2a1600' : '#fff' }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: '#9fdcff', fontSize: 12 }}>Gift points in this room: {data ? short(week ? data.weekTotal : data.dayTotal) : '…'}</Text>
          <ScrollView>
            {data && !list.length && <Text style={{ color: '#c3b3dc', textAlign: 'center' }}>No gifts yet</Text>}
            {list.map((g, i) => (
              <View key={g.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 7, marginBottom: 5, borderRadius: 14, backgroundColor: i < 3 ? 'rgba(255,211,107,0.14)' : 'transparent' }}>
                <Text style={{ ...white, width: 22, fontSize: 14, textAlign: 'center' }}>{['🥇', '🥈', '🥉'][i] || i + 1}</Text>
                <Image source={photo(g.uid)} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: ['#ffc93c', '#c9d1e0', '#d98a4e'][i] || 'transparent' }} />
                <Text numberOfLines={1} style={{ ...white, flex: 1, fontSize: 13 }}>{g.name}</Text>
                <Text style={{ ...white, fontSize: 13, color: '#5fe0ff' }}>💎 {short(g.points)}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

export function TimerPicker({ start }: { start: (mins: number) => void }) {
  const [mins, setMins] = useState(10);
  return (
    <View>
      <Text style={{ color: '#c3b3dc', fontSize: 12, textAlign: 'center', marginBottom: 10 }}>Every user on a mic gets a small box that counts the gift points they receive. Counting stops when the timer ends.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: 12 }, (_, i) => (i + 1) * 5).map((m) => (
          <View key={m} style={{ width: '25%', padding: 3 }}>
            <Pressable onPress={() => setMins(m)} style={{ alignItems: 'center', paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#4d86b8', backgroundColor: mins === m ? '#2f7bff' : 'transparent' }}>
              <Text style={{ ...white, fontSize: 12 }}>{m === 60 ? '1 hour' : `${m} min`}</Text>
            </Pressable>
          </View>
        ))}
      </View>
      <Pressable onPress={() => start(mins)} style={{ alignSelf: 'center', marginTop: 12, paddingHorizontal: 52, paddingVertical: 10, borderRadius: 20, backgroundColor: '#ffc21a' }}>
        <Text style={{ ...white, color: '#6b3d00', fontSize: 16 }}>Start</Text>
      </Pressable>
    </View>
  );
}

// Countdown in the corner. Owner, Deputy and admins can close it with ✕.
export function TimerChip({ until, stop }: { until: number; stop?: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [until]);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <Pressable disabled={!stop} onPress={stop} style={{ position: 'absolute', right: 6, top: 94, zIndex: 14, elevation: 14, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12, backgroundColor: 'rgba(20,10,35,0.85)', borderWidth: 1, borderColor: '#ffd36b' }}>
      <Text style={{ ...white, fontSize: 11, color: '#ffe27a' }}>⏱ {left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'End'}{stop ? '  ✕' : ''}</Text>
    </Pressable>
  );
}

export const ScoreBox = ({ points }: { points: number }) => (
  <Text style={{ ...white, fontSize: 9, minWidth: 40, textAlign: 'center', paddingHorizontal: 5, borderRadius: 7, overflow: 'hidden', backgroundColor: '#b83280' }}>🎁 {short(points)}</Text>
);

export function MicMenu({ items, close }: { items: Item[]; close: () => void }) {
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <Pressable style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.55)' }} onPress={close}>
        <ScrollView style={{ flexGrow: 0, maxHeight: 320, width: 230, borderRadius: 18, borderWidth: 3, borderColor: '#3fc9a0', backgroundColor: '#e4fbf4' }}>
          {items.map((it, i) => (
            <Pressable key={`${it.label}${i}`} onPress={it.press} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 20, borderTopWidth: i ? 1 : 0, borderColor: '#bfe3d8' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: '#3fbf94', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 14, color: '#fff' }}>{it.icon}</Text></View>
              <Text numberOfLines={1} style={{ flexShrink: 1, color: '#2f7f68', fontWeight: '800', fontSize: 14 }}>{it.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Pressable>
    </Modal>
  );
}
