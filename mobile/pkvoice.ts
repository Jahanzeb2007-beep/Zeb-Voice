// Room-to-room audio PK: hear the other room's speakers. Phone to phone first, SFU (with TURN) if that fails.
import { useEffect, useRef, useState } from 'react';
import { p2pHub, P2P_MAX } from './p2p';
import { BOOST } from './voice';

type Args = { net: { current: any }; call: (t: string, d?: object) => Promise<any>; newPc: () => any; pkUntil: number; small: boolean; quiet: boolean };

export function usePkVoice({ net, call, newPc, pkUntil, small, quiet }: Args) {
  const [tick, setTick] = useState(0);
  const r = useRef<any>({ hub: null, pc: null, have: new Set(), queue: Promise.resolve(), quiet: false }).current;
  r.quiet = quiet;
  const on = pkUntil > Date.now();
  const sound = (pc: any) => pc?.getReceivers().forEach((x: any) => { if (x.track) x.track.enabled = !r.quiet; });
  const close = () => { r.hub?.close(); r.pc?.close(); r.hub = r.pc = null; r.have = new Set(); };
  const sfu = (sid: string) => {
    r.queue = r.queue.then(async () => {
      const fresh = !r.pc;
      if (fresh) { r.pc = newPc(); r.pc.addEventListener('track', (ev: any) => ev.track._setVolume?.(BOOST)); }
      const pc = r.pc;
      const { offer } = await call('pull', { sid, peer: true, fresh });
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer());
      await call('answer', { sdp: pc.localDescription.sdp, peer: true });
    }).catch(() => { r.have.delete(sid); });
  };

  useEffect(() => {
    if (!on) return close();
    let live = true;
    const ask = () => call('peers').then(({ list }: { list: { id: string; sid: string }[] }) => {
      if (!live) return;
      r.hub ||= p2pHub((to, data) => { call('p2p', { to, data }).catch(() => {}); }, () => net.current.ice || [], () => null, () => undefined, sfu);
      for (const x of list) {
        if (r.have.has(x.sid)) continue;
        r.have.add(x.sid);
        if (small && P2P_MAX) r.hub.listen(x.sid, x.id); else sfu(x.sid);
      }
    }).catch(() => {});
    ask();
    const again = setInterval(ask, 60000);
    return () => { live = false; clearInterval(again); };
  }, [on, pkUntil, tick]);
  // One more look after the countdown, and stop when the PK ends.
  useEffect(() => {
    if (!on) return;
    const look = setTimeout(() => setTick((n) => n + 1), 8000);
    const end = setTimeout(close, pkUntil - Date.now());
    const mute = setInterval(() => { [r.pc, ...(r.hub?.pcs() || [])].forEach(sound); }, 500);
    return () => { clearTimeout(look); clearTimeout(end); clearInterval(mute); };
  }, [pkUntil]);
  useEffect(() => close, []);

  return { offer: (from: string, data: any) => r.hub?.signal(from, data), close };
}
