// Turns "expo export" output (app/dist) into the files the app downloads (site/ota).
const fs = require('fs'), crypto = require('crypto');
const BASE = 'https://zeb-voice.03440512068j.workers.dev/ota/';
const meta = JSON.parse(fs.readFileSync('app/dist/metadata.json')).fileMetadata.android;
const hash = (b, type, enc) => crypto.createHash(type).update(b).digest(enc);
fs.mkdirSync('site/ota', { recursive: true });
const add = (path, ext, contentType) => {
  const data = fs.readFileSync(`app/dist/${path}`), key = hash(data, 'md5', 'hex');
  fs.writeFileSync(`site/ota/${key}.${ext}`, data);
  return { key, hash: hash(data, 'sha256', 'base64url'), contentType, fileExtension: `.${ext}`, url: `${BASE}${key}.${ext}` };
};
const types = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', wav: 'audio/wav', mp4: 'video/mp4', ttf: 'font/ttf' };
const launchAsset = add(meta.bundle, 'bundle', 'application/javascript');
const assets = meta.assets.map((a) => add(a.path, a.ext, types[a.ext] || 'application/octet-stream'));
const h = hash(launchAsset.hash + assets.map((a) => a.hash).join(), 'sha256', 'hex');
const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
fs.writeFileSync('site/ota/manifest-3.json', JSON.stringify({ id, createdAt: new Date().toISOString(), runtimeVersion: '3', launchAsset, assets, metadata: {}, extra: {} }));
fs.writeFileSync('site/_headers', '/ota/manifest-3.json\n  expo-protocol-version: 1\n  expo-sfv-version: 0\n  cache-control: no-cache\n');
console.log(`Update ${id}: ${assets.length} assets`);
