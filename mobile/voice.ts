// Clear speech Opus: 32 kbps mono with FEC for packet loss, 40 ms packets (less overhead on weak internet), no cut-off in pauses.
export const lowData = (sdp: string) => sdp
  .replace(/useinbandfec=1/g, 'useinbandfec=1;maxaveragebitrate=48000;stereo=0')
  .replace(/(a=rtpmap:\d+ opus[^\r\n]*)/g, '$1\r\na=ptime:20');
export const MIC: any = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, googHighpassFilter: true }, video: false };
export const BOOST = 5; // playback gain, 0-10

// Evens out voices: quiet speakers are turned up, loud ones down.
const heard: Record<string, number> = {};
function level(pc: any, id: string, now: number) {
  heard[id] = (heard[id] ?? now) * 0.8 + now * 0.2;
  pc.getReceivers().find((x: any) => x.track?.id === id)?.track._setVolume?.(Math.min(8, Math.max(2, 0.9 / Math.max(heard[id], 0.05))));
}

export async function levels(out: any, inp: any, mine: string | undefined, muted: boolean, tracks: Record<string, string>) {
  const talking: string[] = [];
  if (out && mine && !muted) (await out.getStats()).forEach((r: any) => { if (r.type === 'media-source' && r.audioLevel > 0.02) talking.push(mine); });
  if (inp) (await inp.getStats()).forEach((r: any) => { if (r.type === 'inbound-rtp' && r.audioLevel > 0.01) level(inp, r.trackIdentifier, r.audioLevel);
    if (r.type === 'inbound-rtp' && r.audioLevel > 0.02 && tracks[r.trackIdentifier]) talking.push(tracks[r.trackIdentifier]); });
  return talking.sort().join(',');
}
