import { Ruby } from './Ruby';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, Text, View } from 'react-native';

type Call = (path: string, method?: string, body?: object) => Promise<any>;
const GAMES = [['spin', '🎡', 'Lucky Spin'], ['slots', '🎰', 'Royal 777'], ['candy', '🍬', 'Candy Blast']];
const SWEETS = ['🍓', '🍇', '🍋', '🍏', '🍬'];
const FRUIT = ['🍒', '🔔', '7️⃣', '💎'];
const gold = '#ffd36b';
const t = (size = 14, color = '#fff') => ({ color, fontSize: size, fontWeight: '900' as const, textAlign: 'center' as const });
const card = { borderRadius: 26, padding: 14, borderWidth: 2, borderColor: gold, borderBottomWidth: 8, backgroundColor: '#2a1150', experimental_backgroundImage: 'linear-gradient(160deg,#6d2bb5,#2a1150 55%,#12062a)', elevation: 14 };
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

// The picture for a result the server already decided.
function picture(game: string, m: number) {
  if (game === 'slots') {
    const same: Record<number, string> = { 2: '🍒', 5: '🔔', 10: '💎', 50: '7️⃣' };
    if (same[m]) return [same[m], same[m], same[m]];
    const [a, b, c] = [...FRUIT].sort(() => Math.random() - 0.5);
    return m === 1 ? [a, a, b] : [a, b, c];
  }
  const grid = Array.from({ length: 16 }, (_, i) => SWEETS[(Math.floor(i / 4) * 2 + (i % 4)) % 5]);
  if (m) { const s = pick(SWEETS); const n = m >= 10 ? 12 : m >= 5 ? 8 : m >= 2 ? 4 : 3; for (let i = 0; i < n; i++) grid[i] = s; }
  return grid;
}

export function GameHub({ request }: { request: Call }) {
  const [info, setInfo] = useState<any>(null);
  const [game, setGame] = useState('');
  const [bet, setBet] = useState(100);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [rules, setRules] = useState(false);
  const [cells, setCells] = useState<string[]>([]);
  const turn = useRef(new Animated.Value(0)).current;
  const angle = useRef(0);
  const load = () => request('/api/games').then(setInfo).catch((e) => setNote(e.message));
  useEffect(() => { load(); }, []);

  const open = (id: string) => {
    if (!info) return load();
    if (!info.eligible) return setNote(info.need);
    turn.setValue(0); angle.current = 0; setNote(''); setCells(id === 'spin' ? [] : picture(id, 0)); setGame(id);
  };
  const wheel: number[] = (info?.odds?.spin || []).map((x: number[]) => x[0]);
  const play = async () => {
    setBusy(true); setNote('');
    try {
      const r = await request('/api/games/play', 'POST', { game, bet });
      if (game === 'spin') {
        const stop = 360 - wheel.indexOf(r.multiplier) * (360 / wheel.length);
        angle.current += 1800 + ((stop - (angle.current % 360) + 360) % 360);
      } else angle.current += 720;
      Animated.timing(turn, { toValue: angle.current, duration: game === 'spin' ? 3600 : 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
        if (game !== 'spin') setCells(picture(game, r.multiplier));
        setNote(r.win ? `×${r.multiplier}  You got ${r.win.toLocaleString()} Ruby` : 'No win this time');
        setInfo((i: any) => ({ ...i, coins: r.coins })); setBusy(false);
      });
    } catch (e: any) { setNote(e.message); setBusy(false); }
  };
  const spin = turn.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });

  return (
    <View style={{ gap: 14, padding: 12 }}>
      {GAMES.map(([id, icon, name]) => (
        <Pressable key={id} onPress={() => open(id)} style={({ pressed }) => [card, { transform: [{ perspective: 700 }, { rotateX: pressed ? '14deg' : '6deg' }] }]}>
          <Text style={t(54)}>{icon}</Text><Text style={t(22, gold)}>{name}</Text>
        </Pressable>
      ))}
      {!game && !!note && <Text style={[card, t(16, gold)]}>🔒 {note}</Text>}
      <Modal visible={!!game} transparent animationType="slide" onRequestClose={() => { if (!busy) setGame(''); }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(8,2,20,0.94)' }}>
          <View style={[card, { gap: 14 }]}>
            <Text style={t(24, gold)}>{GAMES.find((g) => g[0] === game)?.[2]}</Text>
            <Text style={t()}><Ruby /> {info?.coins?.toLocaleString()}</Text>
            {game === 'spin' ? (
              <View style={{ alignItems: 'center', transform: [{ perspective: 800 }, { rotateX: '18deg' }] }}>
                <Text style={t(22, gold)}>▼</Text>
                <Animated.View style={{ width: 240, height: 240, borderRadius: 120, borderWidth: 10, borderColor: gold, experimental_backgroundImage: 'linear-gradient(45deg,#e0367a,#6d2bb5,#1fb6c9)', backgroundColor: '#6d2bb5', transform: [{ rotate: spin }] }}>
                  {wheel.map((m, i) => { const a = (i * 2 * Math.PI) / wheel.length; return <Text key={m} style={[t(22), { position: 'absolute', width: 50, left: 85 + 80 * Math.sin(a), top: 96 - 80 * Math.cos(a) }]}>×{m}</Text>; })}
                </Animated.View>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
                {cells.map((c, i) => (
                  <Animated.View key={i} style={{ width: game === 'slots' ? '30%' : '22%', paddingVertical: game === 'slots' ? 28 : 8, borderRadius: 16, backgroundColor: '#fff3', borderBottomWidth: 5, borderColor: '#0006', transform: [{ perspective: 600 }, { rotateX: spin }] }}>
                    <Text style={t(game === 'slots' ? 40 : 28)}>{c}</Text>
                  </Animated.View>
                ))}
              </View>
            )}
            <Text style={t(17, gold)}>{note}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
              {[100, 1000, 10000, 100000].map((n) => <Pressable key={n} disabled={busy} onPress={() => setBet(n)} style={{ padding: 10, borderRadius: 14, backgroundColor: bet === n ? '#e08a00' : '#fff2' }}><Text style={t(13)}>{n >= 1000 ? `${n / 1000}K` : n}</Text></Pressable>)}
            </View>
            <Pressable disabled={busy} onPress={play} style={[card, { backgroundColor: '#1f9d6b', experimental_backgroundImage: 'linear-gradient(180deg,#3ddc97,#117a4f)', opacity: busy ? 0.5 : 1 }]}><Text style={t(20)}>PLAY</Text></Pressable>
            <Pressable onPress={() => setRules(!rules)}><Text style={t(14, gold)}>📜 Rules and odds</Text></Pressable>
            {rules && <Text style={t(13)}>{`Week ${info.week} of 15. Long-run return: 95% of Ruby played.\n×1 returns your bet only.\n` + info.odds[game].map(([m, p]: number[]) => `×${m}: ${(p / 100).toFixed(2)}%`).join('\n')}</Text>}
            <Pressable disabled={busy} onPress={() => setGame('')}><Text style={t()}>Close</Text></Pressable>
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}
