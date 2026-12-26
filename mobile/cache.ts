// Things that are saved on the phone, so they show at once and are not asked from the server again.
import { File, Paths } from 'expo-file-system';

export function read<T>(name: string, empty: T): T {
  try {
    const f = new File(Paths.document, `${name}.json`);
    return f.exists ? (JSON.parse(f.textSync()) as T) : empty;
  } catch { return empty; }
}
export function save(name: string, value: unknown) {
  try {
    const f = new File(Paths.document, `${name}.json`);
    if (!f.exists) f.create();
    f.write(JSON.stringify(value));
  } catch {}
}

// Image numbers: an image is downloaded again only when its number changes.
let images = read<Record<string, number>>('images', {});
let imagesAt = 0;
export const imageNo = (id: string) => images[id] || 1;
export function imageChanged(id: string) { images = { ...images, [id]: Date.now() }; save('images', images); }
export async function refreshImages(url: string, force = false) {
  if (!force && Date.now() - imagesAt < 30 * 60000) return false;
  imagesAt = Date.now();
  const res = await fetch(`${url}/api/images`);
  if (!res.ok) return false;
  images = await res.json();
  save('images', images);
  return true;
}

export function setImages(list: Record<string, number>) { images = list; imagesAt = Date.now(); save('images', images); }

// Frames of the people on the seats, kept for one day.
type Frames = Record<string, { frame: string; at: number }>;
const frames = read<Frames>('frames', {});
export function keepFrames(ids: string[], worn: Record<string, string>) {
  for (const id of ids) frames[id] = { frame: worn[id] || '', at: Date.now() };
  save('frames', frames);
}
export async function framesFor(ids: string[], ask: (list: string) => Promise<Record<string, string>>) {
  const old = ids.filter((id) => !frames[id] || Date.now() - frames[id].at > 86400000);
  if (old.length) keepFrames(old, await ask(old.join(',')));
  return Object.fromEntries(ids.filter((id) => frames[id]?.frame).map((id) => [id, frames[id].frame]));
}

// Tells an open room that my own frame changed, so it updates at once.
export const frameBus: { changed?: (photo?: boolean) => void } = {};
