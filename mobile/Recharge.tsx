import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './Motion';
import { play } from './FrameFx';
import { C } from './theme';

type Pack = { usd: number; coins: number; bonus: number };
type Seller = { name: string; whatsapp: string; official: boolean };
type Data = { uid: string; country: string; currency: string; rate: number; updated: number; packs: Pack[]; sellers: Seller[]; coins: number; received: { at: number; coins: number; name: string; sent: boolean }[]; history: { at: number; usd: number; coins: number; seller: string }[] };

const SYMBOLS: Record<string, string> = { PKR: 'Rs', INR: '₹', USD: '$', GBP: '£', EUR: '€', BDT: '৳' };
const num = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function useLoop(ms: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: ms, easing: Easing.inOut(Easing.sin), useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, []);
  return v;
}

/** A floating, turning stack of gold coins. */
function Coins({ delay = 0, count = 4 }) {
  const v = useLoop(1100, delay);
  const flip = useLoop(1700, delay);
  return (
    <Animated.View style={{ width: 62, height: 58, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [3, -5] }) }] }}>
      {Array.from({ length: count }, (_, i) => <View key={i} style={[s.disc, { bottom: i * 8, left: 18 + (i % 2) * 3 }]} />)}
      <Animated.View style={[s.coin, { transform: [{ scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }) }] }]}><Text style={s.coinText}>Z</Text></Animated.View>
    </Animated.View>
  );
}

/** A band of light that sweeps across a card. */
function Shine({ delay = 0 }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.delay(1400 + delay), Animated.timing(v, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, []);
  return <Animated.View pointerEvents="none" style={[s.shine, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-80, 420] }) }, { rotate: '18deg' }] }]} />;
}

export function Recharge({ request, onBack }: { request: (path: string, method?: string, body?: object) => Promise<any>; onBack: () => void }) {
  const [data, setData] = useState<Data>();
  const [view, setView] = useState<'Recharge' | 'History' | 'Sellers'>('Recharge');
  const [usd, setUsd] = useState(1);
  const pulse = useLoop(800);
  const load = () => request('/api/recharge').then(setData).catch((e) => Alert.alert('Problem', e.message));
  useEffect(() => {
    load();
    const timer = setInterval(load, 600000); // picks up new exchange rates while the screen is open
    return () => clearInterval(timer);
  }, []);
  if (!data) return <View style={s.fill}><Coins /><Text style={s.dim}>Loading prices…</Text><Pressable onPress={onBack}><Text style={s.dim}>Back</Text></Pressable></View>;

  const price = (value: number) => {
    const local = value * data.rate;
    const [whole, part] = (local >= 1000 ? String(Math.round(local)) : local.toFixed(2)).split('.');
    return `${SYMBOLS[data.currency] || data.currency} ${num(Number(whole))}${part ? '.' + part : ''}`;
  };
  const pack = data.packs.find((p) => p.usd === usd) || data.packs[0];
  const sellers = data.sellers;

  const contact = async (seller: Seller) => {
    const text = `Salam, mujhe coins chahiye.\nMeri ID: ${data.uid}\nCoins: ${num(pack.coins + pack.bonus)}\nQeemat: ${price(pack.usd)} ($${pack.usd})`;
    await Linking.openURL(`https://wa.me/${seller.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`);
    const history = await request('/api/recharge/request', 'POST', { usd: pack.usd, seller: seller.name });
    setData({ ...data, history });
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={s.tabs}>
        <Pressable style={s.back} onPress={() => (view === 'Sellers' ? setView('Recharge') : onBack())}><Text style={s.bold}>‹</Text></Pressable>
        {(['Recharge', 'History'] as const).map((n) => (
          <Pressable key={n} style={[s.tab, view === n && s.tabOn]} onPress={() => setView(n)}><Text style={view === n ? s.dark : s.bold}>{n}</Text></Pressable>
        ))}
      </View>
      <Text style={s.dim}>Balance: {num(data.coins)} coins</Text>
      <ScrollView>
        {view === 'Recharge' ? (
          <View style={s.grid}>
            {data.packs.map((p, i) => {
              const best = i === data.packs.length - 1, on = p.usd === usd;
              return (
                <Pressable key={p.usd} style={[s.card, best && s.best, on && s.on]} onPress={() => { setUsd(p.usd); play('select'); }}>
                  <Shine delay={i * 250} />
                  {best && <Text style={s.ribbon}>★ BEST VALUE</Text>}
                  {on && <Text style={s.tick}>✓</Text>}
                  <Coins delay={i * 120} count={Math.min(6, 2 + i)} />
                  <Text style={s.amount}>{num(p.coins)}</Text>
                  <Text style={[s.bonus, !p.bonus && { opacity: 0 }]}>+{num(p.bonus)} bonus</Text>
                  <View style={[s.price, best && { backgroundColor: C.gold }]}><Text style={best ? s.dark : s.bold}>{price(p.usd)}</Text></View>
                </Pressable>
              );
            })}
          </View>
        ) : view === 'Sellers' ? (
          <View>
            <Text style={s.amount}>Coin Sellers</Text>
            {sellers.length === 0 && <Text style={s.dim}>Abhi koi coin seller nahi hai.</Text>}
            {sellers.map((x) => (
              <Pressable key={x.whatsapp} style={s.row} onPress={() => contact(x).catch((e) => Alert.alert('Problem', e.message))}>
                <Text style={[s.bold, { flex: 1 }]}>👤 {x.name} {x.official ? '✅ Official' : ''}</Text>
                <Text style={s.bonus}>WhatsApp</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View>
            {data.received.map((r) => (
              <View key={`r${r.at}`} style={s.row}><Text style={[s.bold, { flex: 1 }]}>{r.name}</Text><Text style={s.bonus}>{r.sent ? '-' : '+'}{num(r.coins)}</Text></View>
            ))}
            {data.history.length === 0 && <Text style={s.dim}>Abhi koi request nahi.</Text>}
            {data.history.map((h) => (
              <View key={h.at} style={s.row}>
                <Text style={[s.bold, { flex: 1 }]}>{num(h.coins)} coins{'\n'}<Text style={s.dim}>{h.seller} • {new Date(h.at).toLocaleDateString()}</Text></Text>
                <Text style={s.bonus}>${h.usd}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      {view === 'Recharge' && (
        <View style={s.footer}>
          <View style={{ flex: 1 }}>
            <Text style={s.bold}><Text style={{ color: C.gold }}>{num(pack.coins + pack.bonus)}</Text> coins</Text>
            <Text style={s.dim}>{price(pack.usd)}</Text>
          </View>
          <Animated.View style={{ transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }}>
            <Pressable style={s.buy} onPress={() => setView('Sellers')}><Text style={s.bold}>Buy Now</Text></Pressable>
          </Animated.View>
        </View>
      )}
      <Text style={s.dim}>🛡️ Secured by WebWise</Text>
      <Pressable onPress={() => Linking.openURL('https://www.exchangerate-api.com')}><Text style={s.credit}>Rates By Exchange Rate API</Text></Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  bold: { color: '#fff', fontWeight: '700', fontSize: 16 }, dark: { color: '#140b26', fontWeight: '800', fontSize: 16 },
  dim: { color: C.dim, textAlign: 'center' }, credit: { color: C.dim, textAlign: 'center', fontSize: 10, textDecorationLine: 'underline' },
  tabs: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  tab: { borderWidth: 1, borderColor: C.gold, borderRadius: 22, paddingHorizontal: 22, paddingVertical: 8 }, tabOn: { backgroundColor: C.gold },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  card: { width: '48.5%', alignItems: 'center', backgroundColor: C.card, borderRadius: 20, borderWidth: 2, borderColor: '#1f5c43', padding: 10, marginBottom: 10, overflow: 'hidden' },
  best: { backgroundColor: '#3d3408', borderColor: C.gold },
  on: { borderColor: C.gold, backgroundColor: C.green },
  ribbon: { position: 'absolute', left: 0, top: 0, backgroundColor: C.gold, color: '#140b26', fontSize: 10, fontWeight: '800', padding: 4, borderBottomRightRadius: 10 },
  tick: { position: 'absolute', right: 8, top: 6, color: C.gold, fontSize: 20, fontWeight: '800' },
  shine: { position: 'absolute', top: -40, bottom: -40, left: 0, width: 36, backgroundColor: 'rgba(255,255,255,0.12)' },
  disc: { position: 'absolute', width: 40, height: 13, borderRadius: 20, backgroundColor: '#f3bd3b', borderWidth: 2, borderColor: '#a86f0c' },
  coin: { position: 'absolute', left: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: '#ffd45c', borderWidth: 3, borderColor: '#b97b10', alignItems: 'center', justifyContent: 'center' },
  coinText: { color: '#8a5a06', fontWeight: '900' },
  amount: { color: '#fff', fontSize: 21, fontWeight: '800', textAlign: 'center', marginVertical: 4 },
  bonus: { color: '#7dffb0', fontSize: 12, fontWeight: '700', borderWidth: 1, borderColor: '#2f9c68', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  price: { alignSelf: 'stretch', alignItems: 'center', backgroundColor: '#139a58', borderRadius: 14, paddingVertical: 10, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, borderRadius: 16, padding: 14, marginTop: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: C.gold, borderRadius: 20, padding: 12, marginVertical: 6 },
  buy: { backgroundColor: C.green, borderRadius: 16, paddingHorizontal: 28, paddingVertical: 14, borderWidth: 1, borderColor: C.gold },
});
