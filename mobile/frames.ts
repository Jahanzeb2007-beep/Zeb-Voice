// Prices must match src/store.rs (the server decides what is really charged).
export const MONTH_PRICE = 90000;
export const LIFE_PRICE = 150000;
export type FrameItem = { id: string; name: string; hole: number; cx: number; cy: number; week?: number; svip?: number; image: number };
export const FRAMES: FrameItem[] = [
  { id: 'malaysia', name: 'Malaysia', hole: 0.230, cx: 0.505, cy: 0.533, week: 14000, image: require('./assets/frames/malaysia.webp') },
  { id: 'indonesia1', name: 'Indonesia 1', hole: 0.246, cx: 0.501, cy: 0.501, week: 12000, image: require('./assets/frames/indonesia1.webp') },
  { id: 'indonesia2', name: 'Indonesia 2', hole: 0.237, cx: 0.501, cy: 0.524, week: 13000, image: require('./assets/frames/indonesia2.webp') },
  { id: 'indonesia3', name: 'Indonesia 3', hole: 0.240, cx: 0.500, cy: 0.511, week: 15000, image: require('./assets/frames/indonesia3.webp') },
  { id: 'turkey', name: 'Turkey', hole: 0.241, cx: 0.502, cy: 0.525, week: 16000, image: require('./assets/frames/turkey.webp') },
  { id: 'uk', name: 'UK', hole: 0.232, cx: 0.497, cy: 0.515, week: 18000, image: require('./assets/frames/uk.webp') },
  { id: 'usa', name: 'USA', hole: 0.224, cx: 0.493, cy: 0.511, week: 19000, image: require('./assets/frames/usa.webp') },
  { id: 'china', name: 'China', hole: 0.232, cx: 0.502, cy: 0.518, week: 17000, image: require('./assets/frames/china.webp') },
  { id: 'saudi', name: 'Saudi Arabia', hole: 0.244, cx: 0.500, cy: 0.540, week: 20000, image: require('./assets/frames/saudi.webp') },
  { id: 'bhutan', name: 'Bhutan', hole: 0.240, cx: 0.498, cy: 0.521, week: 10000, image: require('./assets/frames/bhutan.webp') },
  { id: 'nepal', name: 'Nepal', hole: 0.235, cx: 0.501, cy: 0.514, week: 11000, image: require('./assets/frames/nepal.webp') },
  { id: 'india', name: 'India', hole: 0.239, cx: 0.500, cy: 0.511, week: 18000, image: require('./assets/frames/india.webp') },
  { id: 'pakistan', name: 'Pakistan', hole: 0.230, cx: 0.500, cy: 0.490, week: 20000, image: require('./assets/frames/pakistan.webp') },
  { id: 'svip1', name: 'SVIP 1', hole: 0.258, cx: 0.499, cy: 0.470, svip: 1, image: require('./assets/frames/svip1.webp') },
  { id: 'svip2', name: 'SVIP 2', hole: 0.235, cx: 0.500, cy: 0.480, svip: 2, image: require('./assets/frames/svip2.webp') },
  { id: 'svip3', name: 'SVIP 3', hole: 0.222, cx: 0.498, cy: 0.470, svip: 3, image: require('./assets/frames/svip3.webp') },
];
