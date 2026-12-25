"""Makes the animated frames from your original PNGs: python tools/build_frames.py"""
import json, math, os
import numpy as np
from PIL import Image
from scipy import ndimage

SRC, OUT, S, N = 'tools/frames_src', 'mobile/assets/frames', 360, 20
# region: (kind, x, y, radius_x, radius_y) in the 1254px original
F = lambda x, y, rx, ry: ('flag', x, y, rx, ry)     # waves like cloth
A = lambda x, y, rx, ry: ('animal', x, y, rx, ry)   # head turns and breathes
D = lambda x, y, rx, ry: ('dance', x, y, rx, ry)    # sways
W = lambda x, y, rx, ry: ('wing', x, y, rx, ry)     # flaps
M = {
 'malaysia':  [F(650,140,330,140), A(230,500,190,200), D(1085,720,170,210)],
 'indonesia1':[F(150,150,160,130), F(1100,150,160,130), W(630,110,170,110), A(200,670,190,150), D(1090,710,160,220)],
 'indonesia2':[F(170,150,170,130), F(1080,150,170,130), W(625,130,200,120), A(200,720,200,170), D(1080,720,170,220)],
 'indonesia3':[F(390,160,160,130), F(880,160,160,130), W(628,110,160,110), A(190,570,180,190), D(1070,720,170,220)],
 'turkey':    [F(620,110,290,130), F(230,150,140,110), F(1030,150,140,110), D(180,620,190,210), A(1110,610,130,170), W(75,275,60,45), W(330,240,65,45)],
 'uk':        [F(170,200,190,170), F(1080,200,190,170), A(1070,780,180,220), A(862,930,75,130)],
 'usa':       [F(180,200,200,160), F(1070,200,200,160), F(625,70,240,80), W(620,170,330,130)],
 'china':     [F(200,200,170,140), F(1050,200,170,140), A(230,330,210,160), A(1030,330,210,160), A(230,800,200,190)],
 'saudi':     [F(170,195,120,90), F(1080,195,120,90), A(160,740,160,220), A(1060,760,170,220)],
 'bhutan':    [F(200,170,150,110), F(625,140,170,120), F(1060,170,150,110), A(220,590,220,190), A(1035,590,220,190)],
 'nepal':     [F(180,170,150,120), F(1070,170,150,120), A(200,680,160,180), A(1050,680,160,180), A(985,1045,100,110)],
 'india':     [F(200,160,180,100), F(1055,160,180,100), W(370,140,80,90), W(885,140,80,90), D(220,840,180,220), D(1040,830,180,220), A(260,1150,100,90), A(990,1150,100,90)],
 'pakistan':  [F(200,190,210,140), F(1050,190,210,140), W(150,620,170,200), W(1105,620,170,200)],
 'svip3':     [A(265,420,170,200), A(990,420,170,200), A(240,870,160,140), A(1010,870,160,140), W(70,740,90,110), W(1185,740,90,110)],
 'svip2':     [A(215,360,190,220), A(1040,360,190,220), W(110,740,130,150), W(1145,740,130,150), A(225,880,150,150), A(1030,880,150,150)],
 'svip1':     [A(130,470,150,180), A(1125,470,150,180), W(310,180,160,130), W(945,180,160,130)],
}
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)

def cutout(path):
    src = Image.open(path)
    im = np.array(src.convert('RGBA')).astype(np.float32)
    if src.mode == 'RGB':  # solid black background -> transparent
        lab, _ = ndimage.label(im[..., :3].max(2) <= 14)
        edge = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1], lab[627, 627:628]])) - {0}
        bg = ndimage.binary_dilation(np.isin(lab, list(edge)), iterations=1)
        im[..., 3] = ndimage.gaussian_filter(np.where(bg, 0, 255).astype(np.float32), 0.7)
    return np.array(Image.fromarray(im.astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS)).astype(np.float32)

def hole(alpha):
    c, rays = S // 2, []
    for t in np.linspace(0, 2 * math.pi, 180, endpoint=False):
        r = 0
        while r < S // 2 - 1 and alpha[int(c + r * math.sin(t)), int(c + r * math.cos(t))] < 128: r += 1
        rays.append(r)
    return float(np.percentile(rays, 85))

def animate(name):
    base = cutout(f'{SRC}/{name}.png'); r = hole(base[..., 3]); k = S / 1254
    pre = base.copy(); pre[..., :3] *= pre[..., 3:] / 255          # premultiplied: no dark edges
    dist = np.hypot(xx - S / 2, yy - S / 2)
    ring = 1 - np.exp(-((dist - r * 1.05) / (S * .03)) ** 2)       # the gold ring stays still
    rng = np.random.default_rng(len(name))
    ys, xs = np.where((base[..., :3].mean(2) > 190) & (base[..., 3] > 240))
    stars = [(xs[i], ys[i], rng.random()) for i in rng.choice(len(xs), 26, replace=False)]
    frames = []
    for f in range(N):
        p = 2 * math.pi * f / N
        dx, dy = np.zeros((S, S), np.float32), np.zeros((S, S), np.float32)
        for i, (kind, x, y, rx, ry) in enumerate(M[name]):
            u, v = (xx - x * k) / (rx * k), (yy - y * k) / (ry * k)
            w = np.clip(1.5 * (1 - (u * u + v * v)), 0, 1) * ring
            side = 1 if x < 627 else -1
            if kind == 'flag':
                dy += w * 8.5 * np.sin(p * 2 - u * 4.5 + i); dx += w * 2.0 * np.cos(p * 2 - v * 3)
            elif kind == 'animal':
                q = p + i * 1.7
                dx += w * side * 6.5 * np.sin(q) - w * u * 3.5 * np.sin(q * 2)
                dy += w * 4.5 * np.sin(q * 2) * np.clip(-v + .3, 0, 1) - w * v * 2.0 * np.sin(q)
            elif kind == 'dance':
                dx += w * 8.5 * np.sin(p + i) * np.clip(.8 - v, 0, 1.5); dy += w * 3.0 * np.sin(2 * p) * np.abs(u)
            else:
                dy += w * 12.0 * np.abs(u) * np.sin(p * 2)
        img = np.dstack([ndimage.map_coordinates(pre[..., c], [yy - dy, xx - dx], order=1) for c in range(4)])
        al = img[..., 3].copy()
        rgb = img[..., :3] * 255 / np.maximum(al, 1)[..., None]
        d = (xx + yy) / (2 * S) - (f / N * 1.6 - .3)               # shine sweep
        rgb += 70 * np.exp(-(d / .045) ** 2)[..., None] * (al / 255)[..., None]
        ang = np.arctan2(yy - S / 2, xx - S / 2)                   # electric current on the ring
        jag = np.sin(ang * 23 + f * 2.3) * 2.2 + np.sin(ang * 41 - f * 3.7) * 1.3
        arc = np.maximum(0, np.cos(ang - p)) ** 10 + np.maximum(0, np.cos(ang - p - math.pi)) ** 10
        e = np.exp(-((dist - r * 1.05 - jag) / 1.5) ** 2) * arc
        rgb += e[..., None] * np.array([180, 220, 255.]); al = np.maximum(al, e * 230)
        for x, y, ph in stars:                                     # twinkling stars
            g = max(0, math.sin(p * 2 + ph * 7)) ** 4
            if g < .05: continue
            u, v = np.abs(xx - x), np.abs(yy - y)
            star = g * (np.exp(-u / 4 - v / .8) + np.exp(-v / 4 - u / .8))
            rgb += 255 * star[..., None]; al = np.maximum(al, np.clip(star, 0, 1) * 255)
        frames.append(Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.clip(al, 0, 255)]).astype(np.uint8), 'RGBA'))
    frames[0].save(f'{OUT}/{name}.webp', save_all=True, append_images=frames[1:], duration=80, loop=0, quality=60, method=4)
    return r / S

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    holes = {n: round(animate(n), 3) for n in M}
    # copy any changed hole sizes into mobile/frames.ts
    print(holes)
