// Gift combo, Pulse round (90 s) and Echo-Duel (last 45 s of a PK). All over the room socket.
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

export type PulseEvent = { stage?: number; total?: number; top?: string; win?: string };
type Call = (t: string, d?: object) => Promise<any>;
const fail = (e: any) => Alert.alert('Problem', String(e.message || e));
const pill = { alignSelf: 'center' as const, marginTop: 6, paddingHorizontal: 18, paddingVertical: 9, borderRadius: 22, backgroundColor: '#b3246b', borderWidth: 1, borderColor: '#ffd36b' };
const white = { color: '#fff', fontWeight: '800' as const, textAlign: 'center' as const };

export function PulseBar({ call, ev, pkUntil }: { call: Call; ev: PulseEvent; pkUntil?: number }) {
  const [now, setNow] = useState(Date.now());
  const taps = useRef(0);
  const send = useRef(call);
  send.current = call;
  const asked = useRef(0);
  useEffect(() => {
    const t = setInterval(() => {
      setNow(Date.now());
      const n = taps.current;
      if (n) { taps.current = 0; send.current('pulse', { n }).catch(() => {}); } // one message a second
    }, 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.ceil(((ev.stage || 0) - now) / 1000);
  const pkLeft = Math.ceil(((pkUntil || 0) - now) / 1000);
  const echo = pkLeft > 0 && pkLeft <= 45;
  useEffect(() => {
    if (ev.stage && left <= 15 && left > 0 && asked.current !== ev.stage) { asked.current = ev.stage; send.current('stageend').catch(() => {}); }
  }, [left]);
  if (left <= 0 && !echo) return null;
  const lock = left > 15 && left <= 30;
  const title = echo ? `🔊 Echo-Duel ${pkLeft}s` : lock ? `🔒 Lock ${left - 15}s: tez tap karein` : left > 30 ? `Pulse round: lock in ${left - 30}s` : ev.win ? `🏆 ${ev.win}` : 'Result…';
  return (
    <View style={{ marginTop: 6, gap: 4 }}>
      <Text style={white}>{title}</Text>
      <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.2)' }}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: '#2dff88', width: `${Math.min(100, (ev.total || 0) / 3)}%` }} />
      </View>
      {!!ev.top && <Text style={white}>Aagay: {ev.top}</Text>}
      {(echo || lock) && <Pressable style={pill} onPress={() => { taps.current = Math.min(15, taps.current + 1); }}><Text style={white}>⚡ Pulse</Text></Pressable>}
    </View>
  );
}

// Taps are collected and sent as one gift message after a short pause.
export function Combo({ last, call, done }: { last: { gift: number; to: string[] }; call: Call; done: () => void }) {
  const [n, setN] = useState(0);
  const count = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wait = (ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const total = count.current;
      count.current = 0;
      done();
      try { if (total) for (const to of last.to) await call('gift', { gift: last.gift, to, n: total }); } catch (e) { fail(e); }
    }, ms);
  };
  useEffect(() => { wait(4000); return () => clearTimeout(timer.current); }, []);
  return (
    <Pressable style={pill} onPress={() => { count.current++; setN(count.current); wait(1000); }}>
      <Text style={white}>🎁 Combo {n ? `x${n}` : ''}</Text>
    </Pressable>
  );
}
