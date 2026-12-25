"""Checks that all 16 frames really animate and fit around the DP."""
import re, sys
import numpy as np
from PIL import Image
sys.path.insert(0, 'tools')
from build_frames import M, S

app = dict(re.findall(r"id: '(\w+)'.*?hole: ([\d.]+)", open('mobile/frames.ts').read()))
circle = {n: v for n, *v in re.findall(r"id: '(\w+)'.*?hole: ([\d.]+), cx: ([\d.]+), cy: ([\d.]+)", open('mobile/frames.ts').read())}
ui = open('mobile/FrameStore.tsx').read()
rules = open('src/store.rs').read()
bad = []
if ui.find('<Image source={source}') < ui.find('<Animated source={item.image}'): bad.append('DP must be drawn above the frame'); print('FAIL', bad[0])
if set(app) != set(M) or len(app) != 16: bad.append('app list is not the 16 frames')
yy, xx = np.mgrid[0:S, 0:S]
for name, regions in M.items():
    errors = []
    im = Image.open(f'mobile/assets/frames/{name}.webp')
    frames = []
    for i in range(getattr(im, 'n_frames', 1)):
        im.seek(i); frames.append(np.array(im.convert('RGBA')).astype(int))
    frames = np.stack(frames)
    if len(frames) < 12: errors.append(f'only {len(frames)} frames')
    # Shine, sparks and current only ADD light, so a pixel that gets darker means the art itself moved.
    lit = frames[..., :3] * frames[..., 3:] // 255
    moved = (lit[0] - lit).max(axis=(0, 3)) > 30
    for kind, x, y, rx, ry in regions:
        inside = ((xx - x * S / 1254) / (rx * S / 1254)) ** 2 + ((yy - y * S / 1254) / (ry * S / 1254)) ** 2 < .6
        if moved[inside].mean() < .03: errors.append(f'{kind} at {x},{y} does not move')
    # the ring must surround the photo on (almost) every side
    hole, cx, cy = (float(v) * S for v in circle.get(name, (0, 0, 0)))
    ang = np.linspace(0, 2 * np.pi, 180)
    around = frames[0, (cy + hole * 1.08 * np.sin(ang)).astype(int), (cx + hole * 1.08 * np.cos(ang)).astype(int), 3]
    if (around > 128).mean() < .85: errors.append(f'ring does not fit the DP ({(around > 128).mean():.0%})')
    if frames[0, 2, 2, 3] > 10: errors.append('background is not transparent')
    if f'"{name}"' not in rules: errors.append('server does not know this frame')
    print('FAIL' if errors else 'PASS', name, f'{len(frames)} frames, {moved.mean():.0%} of pixels move', *errors)
    bad += errors
sys.exit(1 if bad else 0)
