import { RTCPeerConnection } from 'react-native-webrtc';
import { BOOST, lowData } from './voice';

// Small rooms send voice phone to phone, so Cloudflare SFU data is not used.
// If a direct link does not work, that speaker is heard through the SFU instead.
export const P2P_MAX = 8; // people in the room. 0 turns P2P off.

export type Signal = { kind: 'want' | 'offer' | 'answer'; sid: string; sdp?: string };

export function p2pHub(send: (to: string, data: Signal) => void, ice: () => any[], mic: () => any, mySid: () => string | undefined, useSfu: (sid: string) => void) {
  const inbound: Record<string, { pc: any; speaker: string; hold: boolean; timer: ReturnType<typeof setTimeout> }> = {};
  const outbound: Record<string, any> = {};
  const tracks: Record<string, string> = {};
  // STUN only: TURN is never used here.
  const make = () => new RTCPeerConnection({ iceServers: ice().flatMap((s: any) => {
    const urls = [s.urls].flat().filter((u: string) => u.startsWith('stun:'));
    return urls.length ? [{ urls }] : [];
  }) }) as any;
  const gathered = (pc: any) => new Promise<void>((ok) => {
    if (pc.iceGatheringState === 'complete') return ok();
    const t = setTimeout(ok, 1500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  const drop = (sid: string) => { const x = inbound[sid]; if (!x) return; delete inbound[sid]; clearTimeout(x.timer); x.pc.close(); };
  // A held link is only a trial while the SFU is still playing, so its failure needs no fallback.
  const giveUp = (sid: string) => { const x = inbound[sid]; if (!x) return; drop(sid); if (!x.hold) useSfu(sid); };
  const stopSending = () => { for (const id of Object.keys(outbound)) { outbound[id].close(); delete outbound[id]; } };

  return {
    tracks,
    pcs: () => Object.values(inbound).filter((x) => !x.hold).map((x) => x.pc),
    sids: () => Object.keys(inbound).filter((s) => !inbound[s].hold),
    drop,
    connected: (sid: string) => inbound[sid]?.pc.connectionState === 'connected',
    unhold(sid: string) { const x = inbound[sid]; if (!x) return; x.hold = false; x.pc.getReceivers().forEach((r: any) => r.track?._setVolume?.(BOOST)); },
    stopSending,
    close: () => { stopSending(); Object.keys(inbound).forEach(drop); },
    keep: (sids: string[]) => Object.keys(inbound).filter((s) => !sids.includes(s)).forEach(drop),
    listen(sid: string, speaker: string, hold = false) {
      drop(sid);
      const pc = make();
      inbound[sid] = { pc, speaker, hold, timer: setTimeout(() => giveUp(sid), 5000) };
      pc.addEventListener('track', (ev: any) => { tracks[ev.track.id] = sid; ev.track._setVolume?.(inbound[sid]?.hold ? 0 : BOOST); });
      pc.addEventListener('connectionstatechange', () => {
        if (inbound[sid]?.pc !== pc) return;
        if (pc.connectionState === 'connected') clearTimeout(inbound[sid].timer);
        else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') giveUp(sid);
      });
      send(speaker, { kind: 'want', sid });
    },
    async signal(from: string, d: Signal) {
      if (d.kind === 'want') {
        const track = mic()?.getAudioTracks()[0];
        if (!track || d.sid !== mySid() || Object.keys(outbound).length >= P2P_MAX) return;
        outbound[from]?.close();
        const pc = (outbound[from] = make());
        // A listener who left frees the place for the next one.
        pc.addEventListener('connectionstatechange', () => { if (outbound[from] === pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) { delete outbound[from]; pc.close(); } });
        pc.addTransceiver(track, { direction: 'sendonly' });
        await pc.setLocalDescription(await pc.createOffer({}));
        await gathered(pc);
        send(from, { kind: 'offer', sid: d.sid, sdp: pc.localDescription.sdp });
      } else if (d.kind === 'offer') {
        const x = inbound[d.sid];
        if (!x || x.speaker !== from) return;
        await x.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp! });
        await x.pc.setLocalDescription(await x.pc.createAnswer());
        await gathered(x.pc);
        send(from, { kind: 'answer', sid: d.sid, sdp: x.pc.localDescription.sdp });
      } else {
        await outbound[from]?.setRemoteDescription({ type: 'answer', sdp: lowData(d.sdp!) });
      }
    },
  };
}
