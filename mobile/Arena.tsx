import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, TextInput, View } from 'react-native';
import { coins } from './gifts';

type Fan = { name: string; points: number };
export type Pk = { mine: number; theirs: number; until: number; team?: boolean; red?: Fan[]; blue?: Fan[] };
const RED = '#e53950';
const BLUE = '#1e88e5';
const chip = { backgroundColor: '#32204f', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 3, borderColor: '#160a2a', elevation: 6 };
const white = { color: '#fff', fontWeight: '900' as const, textAlign: 'center' as const };

// The score board at the top: red against blue, the clock, and the best supporters.
export function PkBoard({ pk, mod, end, stop }: { pk: Pk; mod: boolean; end: () => void; stop: () => void }) {
  const [now, setNow] = useState(Date.now());
  const share = useRef(new Animated.Value(0.5)).current;
  const total = pk.mine + pk.theirs;
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    Animated.spring(share, { toValue: total ? Math.min(0.85, Math.max(0.15, pk.mine / total)) : 0.5, useNativeDriver: false }).start();
  }, [pk.mine, pk.theirs]);
  const left = Math.max(0, Math.ceil((pk.until - now) / 1000));
  useEffect(() => { if (left === 0) end(); }, [left === 0]);
  if (now > pk.until + 15000) return null; // the result stays for 15 seconds
  const us = pk.team ? 'Red team' : 'Our room';
  const them = pk.team ? 'Blue team' : 'Other room';
  const clock = left > 300 ? `Starts in ${left - 300}` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  const best = pk.mine >= pk.theirs ? pk.red?.[0] : pk.blue?.[0];
  return (
    <View style={{ marginTop: 6, padding: 8, gap: 4, borderRadius: 18, backgroundColor: 'rgba(20,8,40,0.95)', borderWidth: 1, borderColor: '#ffd36b', borderBottomWidth: 5, elevation: 12 }}>
      <Text style={[white, { fontSize: 18, color: left && left <= 30 ? '#ffd23f' : '#fff' }]}>⚔️ {left ? clock : pk.mine === pk.theirs ? 'Draw 🤝' : `${pk.mine > pk.theirs ? us : them} wins 🏆`}</Text>
      {!left && <Result us={us} them={them} mine={pk.mine} theirs={pk.theirs} />}
      {left > 0 && left <= 30 && <Text style={[white, { color: '#ffd23f' }]}>🔥 Double points!</Text>}
      {!left && !!best && total > 0 && <Text style={white}>🏅 MVP: {best.name} ({coins(best.points)})</Text>}
      <View style={{ flexDirection: 'row', height: 26, borderRadius: 13, overflow: 'hidden', backgroundColor: BLUE }}>
        <Animated.View style={{ backgroundColor: RED, borderRightWidth: 3, borderColor: '#fff', width: share.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        <Text style={[white, { position: 'absolute', left: 10, top: 3 }]}>{coins(pk.mine)}</Text>
        <Text style={[white, { position: 'absolute', right: 10, top: 3 }]}>{coins(pk.theirs)}</Text>
      </View>
      <View style={{ flexDirection: 'row' }}>
        {[[pk.red, RED], [pk.blue, BLUE]].map(([list, color], side) => (
          <Text key={side} numberOfLines={3} style={{ flex: 1, fontSize: 11, color: '#fff', textAlign: side ? 'right' : 'left', textShadowColor: color as string, textShadowRadius: 8 }}>
            {(list as Fan[] | undefined)?.map((f, i) => `${'🥇🥈🥉'.match(/./gu)![i]} ${f.name} ${coins(f.points)}`).join('\n')}
          </Text>
        ))}
      </View>
      {mod && left > 0 && <Pressable onPress={stop}><Text style={[white, { fontSize: 12, color: '#ff8a8a' }]}>End PK</Text></Pressable>}
    </View>
  );
}

function Result({ us, them, mine, theirs }: { us: string; them: string; mine: number; theirs: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(t, { toValue: 1, friction: 3, useNativeDriver: true }).start(); }, []);
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {[[us, mine - theirs, RED], [them, theirs - mine, BLUE]].map(([name, diff, color]) => (
        <Animated.View key={name as string} style={{ flex: 1, padding: 10, borderRadius: 14, backgroundColor: color as string, opacity: (diff as number) < 0 ? 0.65 : 1,
          transform: [{ scale: t }, { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [(diff as number) < 0 ? -40 : 40, 0] }) }] }}>
          <Text style={[white, { fontSize: 24 }]}>{diff === 0 ? '🤝 DRAW' : (diff as number) > 0 ? '🏆 WIN' : '💔 LOSS'}</Text>
          <Text style={white}>{name}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

export function Arena({ pk, ask, note, start, accept, team }: { pk: Pk | null; ask: string; note: string; start: (no: string) => void; accept: () => void; team: () => void }) {
  const [open, setOpen] = useState(false);
  const [no, setNo] = useState('');
  const [out, setOut] = useState(false);
  const [tries, setTries] = useState(0);
  const [none, setNone] = useState(false);
  useEffect(() => {
    setNone(false);
    if (!tries || pk) return;
    const id = setTimeout(() => setNone(true), 10000);
    return () => clearTimeout(id);
  }, [tries, pk?.until]);
  return (
    <View style={{ gap: 4 }}>
      {ask !== '' && <Pressable style={[chip, { backgroundColor: '#c0392b' }]} onPress={accept}><Text style={white}>⚔️ You are invited to PK. Tap to accept</Text></Pressable>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center' }}>
        <Pressable style={chip} onPress={() => { setOpen(!open); setOut(false); }}><Text style={white}>⚔️ PK</Text></Pressable>
        {open && <>
          <Pressable style={[chip, { backgroundColor: RED }]} onPress={team}><Text style={white}>🏠 In room</Text></Pressable>
          <Pressable style={[chip, { backgroundColor: BLUE }]} onPress={() => setOut(!out)}><Text style={white}>🌍 Out of room</Text></Pressable>
        </>}
        {open && out && <>
          <Pressable style={chip} onPress={() => { setTries(tries + 1); start(''); }}><Text style={white}>🎲 Random</Text></Pressable>
          <TextInput style={[chip, { color: '#fff', minWidth: 100 }]} placeholder="Room number" placeholderTextColor="#c3b3dc" keyboardType="number-pad" value={no} onChangeText={setNo} />
          <Pressable style={chip} onPress={() => no && start(no)}><Text style={white}>Invite</Text></Pressable>
        </>}
      </View>
      {!!note && !(pk && pk.until > Date.now()) && <Text style={{ color: '#c3b3dc', textAlign: 'center' }}>{none ? 'No room is available for PK right now' : note}</Text>}
    </View>
  );
}
