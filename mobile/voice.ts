// Low-data Opus: 16 kbps mono, FEC for packet loss, DTX in silence, 40 ms packets.
export const lowData = (sdp: string) => sdp
  .replace(/useinbandfec=1/g, 'useinbandfec=1;usedtx=1;maxaveragebitrate=16000;stereo=0')
  .replace(/(a=rtpmap:\d+ opus[^\r\n]*)/g, '$1\r\na=ptime:40');
export const MIC: any = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };
export const BOOST = 4; // playback gain, 0-10

export async function levels(out: any, inp: any, mine: string | undefined, muted: boolean, tracks: Record<string, string>) {
  const talking: string[] = [];
  if (out && mine && !muted) (await out.getStats()).forEach((r: any) => { if (r.type === 'media-source' && r.audioLevel > 0.02) talking.push(mine); });
  if (inp) (await inp.getStats()).forEach((r: any) => { if (r.type === 'inbound-rtp' && r.audioLevel > 0.02 && tracks[r.trackIdentifier]) talking.push(tracks[r.trackIdentifier]); });
  return talking.sort().join(',');
}
