// Chat and picture updates phone to phone (DataChannel) in small rooms. The socket is the fallback.
import { RTCPeerConnection } from 'react-native-webrtc';

export function dataMesh(send: (to: string, data: object) => void, ice: () => any[], got: (from: string, msg: any) => void) {
  const links: Record<string, { pc: any; dc?: any; at: number }> = {};
  const drop = (id: string) => { links[id]?.pc.close(); delete links[id]; };
  const make = (id: string) => {
    drop(id);
    const pc = new RTCPeerConnection({ iceServers: ice().flatMap((s: any) => {
      const urls = [s.urls].flat().filter((u: string) => u.startsWith('stun:'));
      return urls.length ? [{ urls }] : [];
    }) }) as any;
    links[id] = { pc, at: Date.now() };
    pc.addEventListener('connectionstatechange', () => { if (links[id]?.pc === pc && pc.connectionState === 'failed') drop(id); });
    return pc;
  };
  const wire = (id: string, dc: any) => {
    if (!links[id]) return;
    links[id].dc = dc;
    dc.addEventListener('message', (e: any) => { try { got(id, JSON.parse(e.data)); } catch {} });
    dc.addEventListener('close', () => { if (links[id]?.dc === dc) drop(id); });
  };
  const gathered = (pc: any) => new Promise<void>((ok) => {
    if (pc.iceGatheringState === 'complete') return ok();
    const t = setTimeout(ok, 1500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } });
  });
  const open = (id: string) => links[id]?.dc?.readyState === 'open';

  return {
    // Of two phones, the one with the smaller id calls. A link that never opened is tried again.
    sync(mine: string, others: string[]) {
      Object.keys(links).filter((id) => !others.includes(id)).forEach(drop);
      for (const id of others) {
        if (mine > id || open(id) || (links[id] && Date.now() - links[id].at < 10000)) continue;
        const pc = make(id);
        wire(id, pc.createDataChannel('room'));
        (async () => {
          await pc.setLocalDescription(await pc.createOffer({}));
          await gathered(pc);
          send(id, { ch: 'mesh', sdp: pc.localDescription.sdp, type: 'offer' });
        })().catch(() => drop(id));
      }
    },
    async signal(from: string, d: { type: string; sdp: string }) {
      if (d.type === 'answer') return links[from]?.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp });
      const pc = make(from);
      pc.addEventListener('datachannel', (e: any) => wire(from, e.channel));
      await pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      send(from, { ch: 'mesh', sdp: pc.localDescription.sdp, type: 'answer' });
    },
    // True only when every person can be reached, so nobody misses a message.
    ready: (others: string[]) => others.length > 0 && others.every(open),
    send: (msg: object) => Object.keys(links).filter(open).forEach((id) => links[id].dc.send(JSON.stringify(msg))),
    close: () => Object.keys(links).forEach(drop),
  };
}
