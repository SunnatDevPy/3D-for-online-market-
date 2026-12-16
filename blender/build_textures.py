"""Procedural textures. All noise is made in the frequency domain, so every sheet tiles without seams.

Run: blender -b --factory-startup --python blender/build_textures.py
"""
import json
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from skus import ATLAS, SKUS, PAD, SIDE, CAP_A, CAP_B  # noqa: E402

BUILD = os.path.join(HERE, 'build')
PAL = json.load(open(os.path.join(BUILD, 'palette.json')))


def noise(h, w, beta=1.6, stretch=(1.0, 1.0), seed=0, lo=0, hi=1e9):
    """Tileable gaussian noise, zero mean, unit variance. stretch=(x, y): larger is longer features."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(h)[:, None] * h * stretch[1]
    fx = np.fft.rfftfreq(w)[None, :] * w * stretch[0]
    f = np.sqrt(fx * fx + fy * fy)
    amp = np.where((f > lo) & (f < hi), 1.0 / np.maximum(f, 1.0) ** beta, 0.0)
    amp[0, 0] = 0
    sp = amp * np.exp(2j * np.pi * rng.random(amp.shape))
    n = np.fft.irfft2(sp, s=(h, w))
    return (n - n.mean()) / (n.std() + 1e-9)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def rgb(c):
    return np.array(c, np.float32) / 255.0


def save(name, arr):
    arr = np.clip(arr, 0, 1)
    if arr.ndim == 2:
        arr = np.repeat(arr[..., None], 3, 2)
    h, w = arr.shape[:2]
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = arr[..., :3]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(BUILD, name + '.png')
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    print('TEX', name, w, h)


def normal_from(height, strength):
    """Tangent-space normal (OpenGL) from a tiling height map given in pixels."""
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * 0.5 * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * 0.5 * strength
    n = np.dstack([-dx, -dy, np.ones_like(dx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    return n * 0.5 + 0.5


def load_label(name):
    img = bpy.data.images.load(os.path.join(BUILD, 'labels', name + '.png'))
    img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)


def paste(dst, label, x0, y0, x1, y1, rough=None, r=0.35, height=None):
    """Resamples a label into pixel box x0..x1, y0..y1 (area average)."""
    W, H = int(x1 - x0), int(y1 - y0)
    lh, lw = label.shape[:2]
    k = 3
    xs = ((np.arange(W * k) + 0.5) / (W * k) * lw).astype(int)
    ys = ((np.arange(H * k) + 0.5) / (H * k) * lh).astype(int)
    s = label[ys][:, xs].reshape(H, k, W, k, 4).mean((1, 3))
    x0, y0 = int(x0), int(y0)
    a = s[..., 3:4]
    reg = dst[y0:y0 + H, x0:x0 + W]
    reg[:] = reg * (1 - a) + s[..., :3] * a
    if rough is not None:
        rr = rough[y0:y0 + H, x0:x0 + W]
        rr[:] = rr * (1 - a[..., 0]) + r * a[..., 0]
    if height is not None:
        hh = height[y0:y0 + H, x0:x0 + W]
        hh[:] = hh * (1 - 0.65 * a[..., 0]) + 1.5 * a[..., 0]


# ---------------------------------------------------------------- room sheets
def wood():
    """Oak laminate, 2.4 x 2.4 m, grain along v, panel joints every 1.2 m."""
    n = 2048
    d, m, l = (rgb(PAL['wood'][k]) for k in ('dark', 'mid', 'light'))
    x = np.arange(n)[None, :] / n
    warp = noise(n, n, 2.0, (1.0, 5.0), 1)
    broad = noise(n, n, 1.7, (1.0, 16.0), 2)
    rings = 0.5 + 0.5 * np.sin(2 * np.pi * (x * 14 + warp * 0.75))
    fine = noise(n, n, 0.75, (1.0, 46.0), 3, lo=60)
    pores = smooth(1.1, 2.4, noise(n, n, 0.35, (1.0, 60.0), 4, lo=220))
    t = np.clip(0.5 + 0.16 * broad + 0.20 * (rings - 0.5) + 0.11 * fine, 0, 1)
    c = mix(mix(d * 0.80, m, smooth(0, 0.55, t)), l * 1.06, smooth(0.5, 1, t))
    c *= (1 - 0.26 * pores)[..., None]
    joint = np.minimum(np.abs(x - 0.0), np.minimum(np.abs(x - 0.5), np.abs(x - 1.0))) * n
    c *= (1 - 0.72 * (1 - smooth(1.2, 3.0, joint)))[..., None]
    save('wood', c)
    save('wood_nr', np.dstack([normal_from(fine * 0.22 - pores * 0.8, 0.30)[..., :2], 0.50 + 0.07 * pores - 0.04 * rings]))


def floor():
    """Glossy weathered-stone porcelain, 2.4 x 4.8 m sheet with four 1.2 x 2.4 m tiles."""
    n = 2048
    base = rgb((146, 139, 129))
    col = np.empty((n, n, 3), np.float32)
    rough = np.empty((n, n), np.float32)
    big = noise(n, n, 1.8, (1.0, 2.6), 11)
    streak = noise(n, n, 1.25, (1.0, 3.6), 12)
    fine = noise(n, n, 0.9, (1.0, 4.0), 13, lo=24)
    rust = noise(n, n, 1.6, (1.0, 3.4), 14)
    blue = noise(n, n, 1.7, (1.0, 2.2), 15)
    c = np.broadcast_to(base, col.shape).copy()
    c = mix(c, rgb((122, 127, 130)), smooth(-0.1, 1.7, blue) * 0.80)
    c = mix(c, rgb((140, 106, 82)), smooth(0.5, 2.0, rust + 0.35 * streak) * 0.80)
    c = mix(c, rgb((178, 173, 163)), smooth(0.6, 2.1, streak + 0.4 * fine) * 0.62)
    c = mix(c, rgb((88, 84, 80)), smooth(0.8, 2.3, -streak + 0.45 * fine) * 0.60)
    c *= (1 + 0.055 * big + 0.045 * fine)[..., None]
    r = 0.20 + 0.035 * np.clip(fine, -2, 2) + 0.04 * smooth(0.5, 2, streak)
    h = n // 2
    for i in range(2):
        for j in range(2):
            s = (i * 613 + j * 271, j * 457 + i * 149)
            cc = np.roll(c, s, (0, 1))
            rr = np.roll(r, s, (0, 1))
            if (i + j) % 2:
                cc, rr = cc[::-1], rr[::-1]
            col[i * h:(i + 1) * h, j * h:(j + 1) * h] = cc[:h, :h]
            rough[i * h:(i + 1) * h, j * h:(j + 1) * h] = rr[:h, :h]
    yy, xx = np.mgrid[0:n, 0:n]
    gx = np.minimum(xx % h, h - xx % h) * (2.4 / n)
    gy = np.minimum(yy % h, h - yy % h) * (4.8 / n)
    g = 1 - smooth(0.0012, 0.0034, np.minimum(gx, gy))
    col = mix(col, rgb((70, 67, 63)), g * 0.85)
    rough = rough + (0.75 - rough) * g
    save('floor', col)
    save('floor_rough', rough)


def blobs(n, count, seed, rmin=.6, stretch=1.0):
    """Packed lumps: (which lump, height 0..1, distance from its middle 0..1), tiling."""
    rng = np.random.default_rng(seed)
    g = int(np.ceil(np.sqrt(count)))
    jj, ii = np.mgrid[0:g, 0:g]
    px = (ii.ravel() + .5 + .5 * (jj.ravel() % 2) + rng.uniform(-.22, .22, g * g)) / g
    py = (jj.ravel() + .5 + rng.uniform(-.22, .22, g * g)) / g
    rad = rng.uniform(rmin, 1, g * g) * .62 / g
    ang = rng.uniform(0, np.pi, g * g)
    yy, xx = (np.mgrid[0:n, 0:n] + .5) / n
    best, idx = np.full((n, n), 9.0), np.zeros((n, n), int)
    for k in range(g * g):
        dx, dy = (xx - px[k] + .5) % 1 - .5, (yy - py[k] + .5) % 1 - .5
        c, si = np.cos(ang[k]), np.sin(ang[k])
        d = np.hypot((dx * c + dy * si) / stretch, dy * c - dx * si) / rad[k]
        m = d < best
        best[m], idx[m] = d[m], k
    return idx, np.sqrt(np.clip(1 - best ** 2, 0, 1)), best


def pavement():
    """Evening pavement with trodden snow, 2.4 x 2.4 m."""
    n = 1024
    yy, xx = np.mgrid[0:n, 0:n]
    q = n // 4
    g = 1 - smooth(1.5, 4, np.minimum(np.minimum(xx % q, q - xx % q), np.minimum(yy % q, q - yy % q)))
    c = np.broadcast_to(rgb((96, 97, 99)), (n, n, 3)) * (1 + .10 * noise(n, n, 1.0, seed=71) + .07 * noise(n, n, .4, seed=72))[..., None]
    c = mix(c, rgb((48, 48, 50)), g * .8)
    sn = noise(n, n, 1.5, seed=73) + .35 * noise(n, n, .7, seed=74)
    c = mix(c, rgb((214, 220, 230)), smooth(.1, 1.0, sn) * .92)
    save('pavement', c * (1 - .05 * np.clip(noise(n, n, .8, seed=75), -2, 2))[..., None])
    c = np.broadcast_to(rgb((62, 63, 66)), (n, n, 3)) * (1 + .22 * noise(n, n, .25, seed=76) + .05 * noise(n, n, 1.6, seed=77))[..., None]
    c = mix(c, rgb((206, 212, 222)), smooth(1.0, 1.9, noise(n, n, 1.6, seed=78) + .3 * noise(n, n, .6, seed=79)) * .85)
    save('granite', c)


def backdrop():
    """The other side of the street at dusk: sky, houses with lit windows, bare trees."""
    h, w = 512, 2048
    rng = np.random.default_rng(81)
    yy, xx = np.mgrid[0:h, 0:w]
    v = yy / h
    c = mix(np.broadcast_to(rgb((74, 84, 112)), (h, w, 3)).copy(), rgb((22, 30, 54)), smooth(.12, .95, v))
    c *= (1 + .05 * noise(h, w, 1.8, (1, 3), 82))[..., None]
    x = 0
    while x < w:
        bw, bh = int(rng.integers(130, 260)), int(rng.integers(170, 330))
        tone = rgb((34, 37, 46)) * rng.uniform(.75, 1.25)
        c[:bh, x:x + bw] = tone
        c[bh - 5:bh, x:x + bw] = rgb((150, 158, 176))            # snow on the roof
        for wy in range(64, bh - 30, 34):
            for wx in range(x + 12, min(x + bw, w) - 22, 30):
                if rng.random() < .78:
                    lit = rng.random()
                    col = rgb((236, 186, 112)) * rng.uniform(.55, .95) if lit < .34 else rgb((150, 176, 206)) * .5 if lit < .40 else tone * .55
                    c[wy:wy + 20, wx:wx + 15] = col
                    c[wy:wy + 20, wx + 7:wx + 8] = tone * .6
        if rng.random() < .7:                                    # shop on the ground floor
            c[14:44, x + 10:x + bw - 12] = rgb((206, 176, 126)) * rng.uniform(.35, .8)
            c[46:56, x + 10:x + bw - 12] = rgb((90, 40, 44)) if rng.random() < .5 else rgb((40, 70, 100))
        x += bw + int(rng.integers(0, 26))

    def branch(px, py, a, ln, wd):
        if ln < 5:
            return
        ex, ey = px + np.cos(a) * ln, py + np.sin(a) * ln
        k = int(ln * 2)
        for t in np.linspace(0, 1, k):
            ax, ay, r = int(px + (ex - px) * t), int(py + (ey - py) * t), max(1, int(wd * (1 - .3 * t)))
            if 0 <= ay < h and r <= ax < w - r:
                c[max(ay - r // 2, 0):ay + (r + 1) // 2, ax - r // 2:ax + (r + 1) // 2] = rgb((18, 18, 24))
        for d in (-.45, .38, rng.uniform(-.2, .2)):
            branch(ex, ey, a + d + rng.uniform(-.15, .15), ln * rng.uniform(.62, .78), wd * .66)

    for tx in (210, 760, 1290, 1830):
        branch(tx, 0, np.pi / 2, 82, 9)
    c[:14] = rgb((120, 126, 140)) * (1 + .1 * noise(14, w, 1, seed=83))[..., None]
    save('backdrop', c)


def copy_sheet(name):
    a = load_label(name)
    save(name, a[..., :3])


def meat_sheet():
    """Joins what carcass.py baked: colour + normal/roughness, two by two."""
    g, px = ATLAS['meat']
    col, nr = np.full((g * px, g * px, 3), .5, np.float32), np.full((g * px, g * px, 3), .5, np.float32)
    for s in SKUS:
        if s['atlas'] == 'meat':
            x, y = s['cell']
            for dst, kind in ((col, 'c'), (nr, 'n')):
                img = bpy.data.images.load(os.path.join(BUILD, f"sdf_{s['key']}_{kind}.png"))
                a = np.empty(px * px * 4, np.float32)
                img.colorspace_settings.name = 'Non-Color'
                img.pixels.foreach_get(a)
                dst[y * px:(y + 1) * px, x * px:(x + 1) * px] = a.reshape(px, px, 4)[..., :3]
    save('meat', col)
    save('meat_nr', nr)


# ---------------------------------------------------------------- product atlas
def food(look, n, sd, base, soft, fine, ridged):
    """Colour, height and roughness of loose food. Returns None for other looks."""
    base = base * .80 + base.mean() * .12            # fresh meat is darker and less pure than a swatch
    col = np.broadcast_to(base, (n, n, 3)).copy()
    if look in ('raw', 'steak', 'breast', 'fat', 'ribs'):
        fib = noise(n, n, 1.1, (1.0, 6.0), sd + 5)
        col *= (1 + .13 * fib + .10 * soft + .04 * fine)[..., None]
        fat = rgb((236, 218, 198))
        if look in ('raw', 'steak'):
            vein = smooth(.86, 1.0, ridged(sd + 6, (1.0, 2.6), 2.3))
            col = mix(col, fat, vein * .55)
            col = mix(col, fat, smooth(1.0, 1.7, noise(n, n, 1.9, (1, 1.6), sd + 8)) * .88)
        if look == 'ribs':
            yy, xx = (np.mgrid[0:n, 0:n] + .5) / n
            rib = .5 + .5 * np.cos(2 * np.pi * (yy * 12 + .10 * soft))
            col = mix(col, rgb((232, 204, 186)), smooth(.45, .95, rib) * .78)
            return col, 2.0 * rib + .6 * fib, .34
        if look == 'fat':
            col = mix(col, rgb((232, 190, 168)), smooth(.8, 2.0, soft) * .5)
            return col, .8 * soft + .5 * fine, .42
        return col, .9 * fib + .6 * soft, .30
    if look == 'mince':
        idx, hh, d = blobs(n, 900, sd + 4, .7, 2.4)
        rnd = np.random.default_rng(sd).random(idx.max() + 1)[idx]
        col = mix(col * (.72 + .5 * hh)[..., None], rgb((232, 196, 182)), (rnd > .80) * .75)
        return col, 5.0 * hh, .36
    if look in ('salmon', 'mackerel'):
        band = np.sin((noise(n, n, 1.9, (1, 1), sd + 3) * .5 + np.mgrid[0:n, 0:n][0] / n * 17) * 2 * np.pi)
        if look == 'salmon':
            col = mix(col, rgb((248, 190, 150)), smooth(.72, .98, band) * .7)
        else:
            col = mix(col, rgb((62, 66, 62)), smooth(.1, .9, band) * .75)
            col = mix(col, rgb((214, 186, 120)), smooth(.6, 1.6, soft) * .5)
        return col * (1 + .06 * fine)[..., None], .6 * soft, .18
    kinds = dict(chunk=(34, .75, 1.25), chick=(15, .85, 1.9), dumpling=(52, .85, 1.1), manti=(15, .9, 1.0), somsa=(12, .9, 1.1), nugget=(30, .85, 1.35),
                 ball=(34, .92, 1.0), dolma=(16, .9, 1.9), patty=(13, .95, 1.0), setis=(40, .8, 1.2))
    if look not in kinds:
        return None
    cnt, rm, st = kinds[look]
    idx, hh, d = blobs(n, cnt, sd + 4, rm, st)
    rnd = np.random.default_rng(sd + 9).random((idx.max() + 1, 2))[idx]
    col = col * (.46 + .66 * hh ** .7)[..., None] * (.86 + .28 * rnd[..., :1]) * (1 + .07 * fine + .05 * soft)[..., None]
    if look == 'chunk':      # marinated meat: fat edges, pepper and herbs
        col = mix(col, rgb((222, 176, 136)), smooth(.9, 1.8, noise(n, n, 1.5, (1, 1), sd + 6)) * hh * .7)
        col = mix(col, rgb((46, 38, 20)), smooth(2.0, 2.6, noise(n, n, .2, (1, 1), sd + 7, lo=40)) * .8)
        return col, 15 * hh + 1.2 * fine, .24
    if look in ('chick', 'nugget', 'patty'):
        col = mix(col, rgb((122, 58, 20)), smooth(.7, 2.0, noise(n, n, 1.3, (1, 1), sd + 6)) * .5)
        return col, 16 * hh + 1.6 * fine, .34 if look == 'chick' else .62
    if look in ('dumpling', 'manti', 'somsa'):
        a = np.sin(noise(n, n, 1.7, (1, 1), sd + 6) * 5 + d * 9)
        return col * (1 + .05 * a)[..., None], 15 * hh + 1.6 * a * hh, .66
    return col, 15 * hh + .8 * fine, .44


def cheese(kind, n, sd, base, soft, fine):
    col = np.broadcast_to(base, (n, n, 3)) * (1 + .035 * soft + .015 * fine)[..., None]
    if kind == 'marble':
        v = noise(n, n, 1.7, (1, 1), sd + 60)
        col = mix(col, np.clip(base * np.array([.98, .62, .42], np.float32), 0, 1), smooth(-.25, .35, np.sin(v * 3.4)) * .85)
    elif kind in ('holes', 'small'):
        idx, hh, d = blobs(n, 70 if kind == 'holes' else 260, sd + 61, .25)
        rnd = np.random.default_rng(sd).random(idx.max() + 1)[idx]
        hole = (1 - smooth(.50, .62, d)) * (rnd > (.35 if kind == 'holes' else .72))
        col = mix(col, base * np.array([.74, .62, .42], np.float32), hole * .9)
    elif kind == 'nuts':
        idx, hh, d = blobs(n, 120, sd + 61, .4)
        rnd = np.random.default_rng(sd).random(idx.max() + 1)[idx]
        col = mix(col, rgb((122, 78, 42)), (1 - smooth(.6, .75, d)) * (rnd > .55) * .9)
    return col.astype(np.float32)


def product_cell(i, s):
    n = ATLAS[s['atlas']][1]
    k0 = n / 614
    sd = 100 + i * 17
    base = rgb(s['base'])
    look = s['look']
    if look in ('smoked', 'baked', 'meat', 'red_net', 'salami'):
        # cured meat is darker and greyer than a swatch picked from a photo looks
        base = (base * 0.80 + base.mean() * 0.20) * 0.86
    yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n
    soft = noise(n, n, 1.7, (1, 1), sd)
    fine = noise(n, n, 0.8, (1, 1), sd + 1, lo=14)
    ridged = lambda seed, st, b=1.3: 1 - np.abs(noise(n, n, b, st, seed, lo=3))  # noqa: E731
    col = np.broadcast_to(base, (n, n, 3)).copy()
    h = np.zeros((n, n), np.float32)
    rough = np.full((n, n), 0.38, np.float32)

    if look == 'film':
        col *= (1 + 0.035 * soft + 0.02 * fine)[..., None]
        wr = np.clip(ridged(sd + 2, (1.0, 2.4)), -1, 1)
        h += 1.5 * smooth(0.55, 1, wr) + 0.5 * soft
        col = mix(col, np.ones(3), smooth(0.72, 1, wr) * 0.28)
        rough[:] = 0.24
    elif look == 'smoked':
        col *= (1 + 0.16 * soft + 0.06 * fine)[..., None]
        col = mix(col, base * 0.42, smooth(0.7, 2.3, soft) * 0.6)
        h += 0.7 * fine + 0.8 * soft
        rough[:] = 0.30
    elif look == 'salami':
        fat = smooth(1.0, 1.9, noise(n, n, 0.9, (1, 1), sd + 3, lo=26, hi=90))
        col *= (1 + 0.14 * soft)[..., None]
        col = mix(col, rgb((176, 122, 110)), fat * 0.45)
        h += 2.6 * np.clip(ridged(sd + 4, (1.0, 3.2)), -1, 1) + 0.6 * fine
        rough[:] = 0.42
    elif look in ('net', 'red_net'):
        col *= (1 + 0.16 * soft + 0.05 * fine)[..., None]
        h += 0.9 * soft
        rough[:] = 0.36 if look == 'net' else 0.22
    elif look == 'baked':
        col = mix(col, base * np.array([0.62, 0.48, 0.36], np.float32), smooth(-0.2, 1.9, soft) * 0.75)
        col = mix(col, np.minimum(base * 1.24, 1), smooth(0.4, 2.0, -soft) * 0.5)
        h += 0.9 * fine + 0.9 * soft
        rough[:] = 0.34
    elif look == 'meat':
        fib = noise(n, n, 1.2, (5.0, 1.0), sd + 5)
        col *= (1 + 0.22 * fib + 0.12 * soft)[..., None]
        col = mix(col, rgb((206, 150, 104)), smooth(1.1, 2.2, soft + 0.4 * fib) * 0.8)
        col = mix(col, base * 0.38, smooth(0.9, 2.2, -soft) * 0.7)
        h += 1.3 * fib + 1.2 * np.clip(ridged(sd + 6, (1, 1.6)), -1, 1)
        rough[:] = 0.20
    elif look == 'pale':
        col *= (1 + 0.10 * soft)[..., None]
        col = mix(col, rgb((140, 84, 80)), smooth(0.4, 2.0, noise(n, n, 1.5, (1, 3), sd + 7)) * 0.55)
        h += 2.2 * np.clip(ridged(sd + 6, (1, 3.0)), -1, 1)
        rough[:] = 0.18
    elif look == 'jar':
        chunk = noise(n, n, 1.15, (1.2, 1), sd + 8, lo=5)
        col = mix(col * 0.72, np.minimum(base * 1.45 + 0.05, 1), smooth(-1.1, 1.6, chunk))
        col = mix(col, rgb((214, 196, 158)), smooth(1.3, 2.3, chunk) * 0.75)
        rough[:] = 0.07
    elif look == 'cup':
        col *= (1 + 0.012 * soft)[..., None]
        rough[:] = 0.42
    elif look == 'plain':
        col *= (1 + 0.010 * soft)[..., None]
        rough[:] = s.get('rough', .35)
    elif look in ('cheesefilm', 'rind', 'marble', 'holes', 'small'):
        col = cheese(look, n, sd, base, soft, fine)
        if look in ('cheesefilm', 'marble'):
            wr = np.clip(ridged(sd + 2, (1.0, 2.4)), -1, 1)
            h += 1.1 * smooth(.6, 1, wr) + .4 * soft
            col = mix(col, np.ones(3), smooth(.8, 1, wr) * .18)
            rough[:] = .22
        else:
            h += .5 * fine + .5 * soft
            rough[:] = .34
    else:
        f = food(look, n, sd, base, soft, fine, ridged)
        if f is not None:
            col, h, rough[:] = f[0].astype(np.float32), f[1].astype(np.float32), f[2]
    if s['shape'] == 'tray':
        # clear lid: white gloss lines, darker rim, frost
        h = h * .75
        col = mix(col, np.ones(3), smooth(1.1, 2.4, noise(n, n, 1.2, (1, 1), sd + 41)) * .16)
        rough[:] = np.minimum(rough, .30)

    # --- side: net and label
    x0, y0, x1, y1 = (np.array(SIDE) * n)
    side = (yy * n >= y0) & (yy * n <= y1)
    su = (xx * n - x0) / (x1 - x0)
    sv = (yy * n - y0) / (y1 - y0)
    if look in ('net', 'red_net'):
        k, m, wd = (20, 11, 0.085) if look == 'net' else (8, 5, 0.045)
        lon = np.abs(((su * k) % 1) - 0.5)
        lat = np.abs(((sv * m) % 1) - 0.5)
        line = np.maximum(1 - smooth(wd * 0.6, wd * 1.4, lon), 0.9 * (1 - smooth(wd * 0.6, wd * 1.4, lat)))
        line *= side
        col = mix(col, rgb((226, 206, 168)) if look == 'net' else rgb((236, 226, 224)), line * 0.9)
        h += 4.5 * line
        rough = rough + (0.72 - rough) * line
    if s.get('label', '').startswith('w_'):          # sticker in a corner of the tray lid
        lw, lh = .42 * (x1 - x0), .44 * (y1 - y0)
        paste(col, load_label(s['label']), x1 - lw - .05 * n, y0 + .03 * n, x1 - .05 * n, y0 + .03 * n + lh, rough, .5, h)
    elif s.get('label') and not s['label'].startswith('weigh'):
        f0, f1 = s.get('band') or ((0.12, 0.88) if s['shape'] in ('jar',) else (0.24, 0.72))
        paste(col, load_label(s['label']), x0, y0 + f0 * (y1 - y0), x1, y0 + f1 * (y1 - y0), rough, 0.34, h)
    elif s.get('label'):
        w = 0.30 * (x1 - x0)
        cx = x0 + 0.25 * (x1 - x0)   # u=0.25 is the top of the pack
        cy = y0 + 0.60 * (y1 - y0)
        paste(col, load_label(s['label']), cx - w / 2, cy - 0.17 * (y1 - y0), cx + w / 2, cy + 0.17 * (y1 - y0), rough, 0.5, h)

    # --- caps
    for which, (cu, cv, cr) in enumerate((CAP_A, CAP_B)):
        dx, dy = (xx - cu) / cr, (yy - cv) / cr
        r = np.hypot(dx, dy)
        th = np.arctan2(dy, dx)
        m = r < 1.12
        if s['shape'] in ('roll', 'loaf', 'ball') and s.get('power', 0) < 5:
            # gathered casing: radial folds that fade towards the rim
            wob = 2.2 * noise(n, n, 1.8, (1, 1), sd + 20 + which)
            folds = np.sin(th * 17 + wob) * 0.6 + np.sin(th * 29 - wob * 1.7) * 0.4
            fade = smooth(0.02, 0.14, r) * (1 - smooth(0.55, 1.0, r))
            amp = {'film': 7.0, 'salami': 5.0, 'net': 3.0}.get(look, 5.0)
            hh = h + amp * folds * fade
            h = np.where(m, hh, h)
            shade = 1 + 0.13 * folds * fade - 0.28 * (1 - smooth(0.0, 0.20, r))
            col = np.where(m[..., None], col * shade[..., None], col)
            if look in ('net', 'red_net'):
                k = 20 if look == 'net' else 8
                ln = np.abs((((th / (2 * np.pi)) * k) % 1) - 0.5) * r
                wd = 0.034 if look == 'net' else 0.026
                line = (1 - smooth(wd * 0.6, wd * 1.5, ln))
                for rr in ((0.30, 0.62, 0.94) if look == 'net' else (0.55,)):
                    line = np.maximum(line, 1 - smooth(0.012, 0.034, np.abs(r - rr)))
                line = np.where(m, line, 0)
                col = mix(col, rgb((226, 206, 168)) if look == 'net' else rgb((236, 226, 224)), line * 0.9)
                h += 4.0 * line
            if s.get('cut') is not None and which == 1:
                # sliced face behind clear film
                meat = np.broadcast_to(rgb(s['cut']), col.shape) * (1 + 0.07 * soft + 0.08 * fine)[..., None]
                fat = smooth(1.2, 2.0, noise(n, n, 0.9, (1, 1), sd + 31, lo=20, hi=70))
                meat = mix(meat, rgb((226, 186, 178)), fat * 0.8)
                meat = mix(meat, rgb((232, 214, 202)), smooth(0.90, 0.97, r))
                col = np.where(m[..., None], meat, col)
                h = np.where(m, 1.6 * smooth(0.6, 1, ridged(sd + 33, (1, 1))), h)
            # metal clip
            clip = (np.abs(dx) < 0.16) & (np.abs(dy) < 0.055) & (s['atlas'] == 'products')
            col = np.where(clip[..., None], rgb((196, 198, 202)), col)
        if s.get('cap') and which == 0:
            lb = load_label(s['cap'])
            q = (0.66 if s.get('power', 0) < 5 else .62) * cr * n
            # the casing folds stay visible under the sticker
            paste(col, lb, cu * n - q, cv * n - q, cu * n + q, cv * n + q, rough, 0.30, h)
        if s['shape'] == 'cut' and which == 0 and look in ('raw', 'ribs'):     # fresh cut across the grain
            face = np.broadcast_to(base * 1.08, col.shape) * (1 + .10 * soft + .10 * fine)[..., None]
            face = mix(face, rgb((238, 222, 204)), smooth(.84, 1, ridged(sd + 33, (1, 1), 2.1)) * .6)
            face = mix(face, rgb((238, 224, 206)), smooth(.84, .95, r) * .85)
            if look == 'ribs':
                face = mix(face, rgb((232, 214, 194)), (1 - smooth(.20, .30, np.hypot(dx, dy * 1.0))) * .9)
            col = np.where(m[..., None], face, col)
        if s.get('inner') and which == 0:
            m = np.maximum(np.abs(dx), np.abs(dy)) < 1.12
            pale = base if base.mean() > .5 and base[0] < 1.9 * base[1] else rgb((240, 200, 104))
            col = np.where(m[..., None], cheese(s['inner'], n, sd + 50, pale, soft, fine), col)
            h = np.where(m, .4 * fine, h)
            rough = np.where(m, .38, rough)
        if s['shape'] in ('tub', 'can', 'bottle', 'wheel') and s.get('lid') and which == 1:
            lid = np.broadcast_to(rgb(s['lid']), col.shape) * (1 + .04 * soft)[..., None]
            col = np.where(m[..., None], lid, col)
        if s.get('top') and which == 1:
            sq = s['shape'] == 'box'
            lb = load_label(s['top'])
            lb = lb[int(lb.shape[0] * .0):, :lb.shape[1] // 2] if not s['top'].startswith('r_') else lb
            q = (1.0 if sq else .70) * cr * n
            paste(col, lb, cu * n - q, cv * n - q, cu * n + q, cv * n + q, rough, .30, h)
        if s['shape'] == 'box' and which == 0 and s.get('cap_rgb'):
            col = np.where(m[..., None], rgb(s['cap_rgb']), col)
        if s['shape'] == 'tray' and which == 0:
            col = np.where(m[..., None], np.broadcast_to(base * .55 + .35, col.shape), col)
            h, rough = np.where(m, 0, h), np.where(m, .25, rough)
        if s['shape'] == 'jar' and which == 1:
            lid = np.broadcast_to(rgb(s['lid']), col.shape) * (1 - 0.14 * smooth(0.80, 0.86, r) + 0.10 * smooth(0.90, 0.96, r))[..., None]
            col = np.where(m[..., None], lid, col)
            rough = np.where(m, 0.30, rough)
            h = np.where(m, 5.0 * smooth(0.82, 0.88, r), h)
        if s['shape'] == 'cup' and which == 1:
            h = np.where(m, 4.0 * smooth(0.84, 0.90, r), h)
    nrm = normal_from(h, 0.42 * k0)
    return np.clip(col, 0, 1), nrm, np.clip(rough, 0.05, 1)


def atlas(sheet):
    g, cell = ATLAS[sheet]
    n = g * cell
    col = np.full((n, n, 3), 0.5, np.float32)
    nr = np.dstack([np.full((n, n), 0.5), np.full((n, n), 0.5), np.full((n, n), 0.4)]).astype(np.float32)
    for i, s in enumerate(SKUS):
        if s['atlas'] != sheet:
            continue
        c, nm, r = product_cell(i, s)
        cx, cy = s['cell']
        ys, xs = slice(cy * cell, (cy + 1) * cell), slice(cx * cell, (cx + 1) * cell)
        # content is inset by PAD pixels; the border repeats the edge so mipmaps never bleed
        k = np.clip(((np.arange(cell) - PAD) / (cell - 2 * PAD) * cell).astype(int), 0, cell - 1)
        col[ys, xs] = c[k][:, k]
        nr[ys, xs, :2] = nm[k][:, k][..., :2]
        nr[ys, xs, 2] = r[k][:, k]
    save(sheet, col)
    save(sheet + '_nr', nr)


JOBS = dict(wood=wood, floor=floor, pavement=pavement, backdrop=backdrop, awning=lambda: copy_sheet('awning'), meat=meat_sheet,
            **{k: (lambda k=k: atlas(k)) for k in ('products', 'dairy', 'cheese', 'fresh')})
# optional names after "--" rebuild only those sheets
for job in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [j for j in JOBS if j != 'meat']):
    JOBS[job]()
