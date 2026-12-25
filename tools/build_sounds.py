"""Makes the shop sounds (original, synthesised): python tools/build_sounds.py"""
import wave
import numpy as np
R = 22050

def save(name, notes, gap, length, sparkle=0.0):
    out = np.zeros(int(R * (gap * len(notes) + length)))
    for i, hz in enumerate(notes):
        t = np.arange(int(R * length)) / R
        tone = sum(np.sin(2 * np.pi * hz * k * t) * a for k, a in ((1, 1), (2.01, .35), (3.02, .15)))
        tone *= np.exp(-t * 5) * np.minimum(1, t * 200)
        tone += sparkle * np.sin(2 * np.pi * hz * 4 * t) * np.exp(-t * 12) * (1 + np.sin(2 * np.pi * 18 * t))
        start = int(R * gap * i); out[start:start + len(t)] += tone
    out *= .6 / np.abs(out).max()
    with wave.open(f'mobile/assets/sounds/{name}.wav', 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((out * 32767).astype('<i2').tobytes())

save('select', [880, 1319], .07, .45, .2)
save('success', [523, 659, 784, 1047, 1319], .09, .8, .35)
save('locked', [196, 147], .14, .5)
