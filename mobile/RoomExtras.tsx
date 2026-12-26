import { useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Image, Modal, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Motion';
import { Name } from './Name';

export type Join = { id: string; name: string; uid: string | null; rank?: string };
export type Score = { until: number; live: boolean; points: Record<string, number>; names: Record<string, string> };
export type Winner = { uid: string; name: string; rank?: string; points: number };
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
    const t = setTimeout(done, who.rank?.startsWith('owner') || who.rank === 'official' ? 2500 : 3500);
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
                <Text style={{ ...white, fontSize: 13, color: '#5fe0ff' }}>⭐ {short(g.points)}</Text>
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
      <Text style={{ color: '#c3b3dc', fontSize: 12, textAlign: 'center', marginBottom: 10 }}>Every user on a mic gets a small box that counts the gift points they receive (1000 Ruby = 40 points. Free gifts: Basic 10, Classic 100, Premium 1000). Counting stops when the timer ends.</Text>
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

// Shown when the gift timer ends: a 3D crest for No.1 and everybody else under it.
export function Winners({ list, photo, close }: { list: Winner[]; photo: (uid: string) => { uri: string }; close: () => void }) {
  const pop = useRef(new Animated.Value(0)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    const loops = [
      Animated.loop(Animated.sequence([1, 0].map((toValue) => Animated.timing(sway, { toValue, duration: 1600, useNativeDriver: true })))),
      Animated.loop(Animated.timing(spin, { toValue: 1, duration: 14000, easing: Easing.linear, useNativeDriver: true })),
    ];
    loops.forEach((a) => a.start());
    return () => loops.forEach((a) => a.stop());
  }, []);
  const [first, ...rest] = list;
  const W = Math.min(320, Dimensions.get('window').width - 24);
  const k = W / 720;
  const shadow = { textShadowColor: '#00301b', textShadowRadius: 6 };
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,8,10,0.8)' }}>
        <View style={{ width: W, height: 500 * k }}>
          <Animated.View style={{ position: 'absolute', left: W / 2 - 150, top: 258 * k - 150, width: 300, height: 300, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
            {Array.from({ length: 8 }, (_, i) => <View key={i} style={{ position: 'absolute', left: 143, top: 0, width: 14, height: 300, borderRadius: 7, backgroundColor: 'rgba(93,255,170,0.09)', transform: [{ rotate: `${i * 22.5}deg` }] }} />)}
          </Animated.View>
          <Animated.View style={{ width: W, height: 500 * k, transform: [{ perspective: 700 }, { scale: pop }, { rotateY: sway.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '14deg'] }) }] }}>
            <Image source={require('./assets/ui/winner.png')} style={{ position: 'absolute', width: W, height: 500 * k }} />
            <Image source={photo(first.uid)} style={{ position: 'absolute', left: 256 * k, top: 154 * k, width: 208 * k, height: 208 * k, borderRadius: 104 * k, backgroundColor: '#0b2a1c' }} />
            {/* The name plate stays above the photo */}
            <View style={{ position: 'absolute', left: 0, top: 0, width: W, height: 500 * k, overflow: 'hidden' }} pointerEvents="none">
              <View style={{ position: 'absolute', left: 242 * k, top: 362 * k, width: 236 * k, height: 78 * k, overflow: 'hidden' }}>
                <Image source={require('./assets/ui/winner.png')} style={{ position: 'absolute', left: -242 * k, top: -362 * k, width: W, height: 500 * k }} />
              </View>
            </View>
          </Animated.View>
        </View>
        <View style={{ width: W, alignItems: 'center', paddingVertical: 10, gap: 4, borderRadius: 20, borderWidth: 1, borderColor: '#5dffaa', borderBottomWidth: 6, backgroundColor: '#07382a', experimental_backgroundImage: 'linear-gradient(180deg, #0f7a50 0%, #07382a 55%, #041c18 100%)' }}>
          <Name rank={first.rank} style={{ ...white, ...shadow, fontSize: 16 }} lines={1}>{first.name}</Name>
          <Text style={{ ...white, ...shadow, fontSize: 18, color: '#ffe259' }}>🎁 {short(first.points)}</Text>
          <ScrollView style={{ alignSelf: 'stretch', maxHeight: 190, paddingHorizontal: 10 }}>
            {rest.map((g, i) => (
              <View key={g.uid} style={{ flexDirection: 'row', alignItems: 'center', gap: 9, padding: 6, marginTop: 5, borderRadius: 14, backgroundColor: 'rgba(93,255,170,0.13)', borderWidth: 1, borderColor: i < 2 ? '#5dffaa' : 'transparent', borderBottomWidth: 3 }}>
                <Text style={{ ...white, width: 34, fontSize: 12, textAlign: 'center', color: '#8dffc4' }}>NO.{i + 2}</Text>
                <Image source={photo(g.uid)} style={{ width: 30, height: 30, borderRadius: 15 }} />
                <Text numberOfLines={1} style={{ ...white, flex: 1, fontSize: 13 }}>{g.name}</Text>
                <Text style={{ ...white, fontSize: 13, color: '#ffe259' }}>🎁 {short(g.points)}</Text>
              </View>
            ))}
          </ScrollView>
          <Text style={{ color: '#a9e8cf', fontSize: 11, textAlign: 'center', paddingHorizontal: 10, marginTop: 4 }}>The results of this round are shown above.</Text>
        </View>
        <Pressable accessibilityLabel="Close" onPress={close} style={{ position: 'absolute', top: 52, right: 16, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#12a862', borderWidth: 2, borderColor: '#d9ffe8', borderBottomWidth: 5 }}>
          <Text style={{ ...white, fontSize: 18 }}>✕</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
