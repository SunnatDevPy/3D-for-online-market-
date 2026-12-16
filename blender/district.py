"""The new part of the town: a winding road round a lake, tower blocks, a football pitch and a petrol station.

The roads are soft curves (uniform cubic B-splines) through a few points. The same points are read by the app, so that cars,
people and the height of the ground follow the same lines: src/world/district.json and src/world/district.ts.
"""
import json
import math
import os

import numpy as np

from city import At, PAVE_Y, bench, lathe, tube
from shoplib import Mesh

ROAD_Y = -.44
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'world', 'district.json')) as _f:
    D = json.load(_f)
HALF, WALK = D['half'], D['walk']
WATER_Y = -.82
# x0 x1 z0 z1 floors picture: the tall ones
TOWERS = [(-128, -106, 220, 238, 14, 'tower_b'), (-98, -76, 222, 240, 17, 'tower_a'), (-68, -46, 213, 231, 36, 'tower_a'), (-38, -20, 196, 214, 22, 'tower_b'),
          (-172, -154, 182, 206, 18, 'tower_b'), (-172, -154, 146, 168, 26, 'tower_a'), (-172, -154, 108, 132, 15, 'tower_b'),
          (-21, 1, 147, 169, 30, 'tower_a'), (-21, 1, 175, 199, 21, 'tower_b')]
PLAZA = tuple(D['plaza'])
PIER = tuple(D['pier'])
STATION = D['yards'][0]


def soft(points, closed):
    """Points about a metre apart on the curve."""
    p = [np.array(q, float) for q in points]
    if not closed:
        p = [p[0], p[0], *p, p[-1], p[-1]]
    n, out = len(p), []
    for i in range(n if closed else n - 3):
        a, b, c, d = (p[(i + k) % n] for k in ((-1, 0, 1, 2) if closed else (0, 1, 2, 3)))
        m = max(1, round(math.hypot(*(c - b))))
        for k in range(m):
            t = k / m
            out.append(((1 - t) ** 3 * a + (3 * t ** 3 - 6 * t * t + 4) * b + (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c + t ** 3 * d) / 6)
    if not closed:
        out.append(p[-1])
    return np.array(out)


def joint(name):
    i, r = int(name.split(':')[1]), [np.array(q, float) for q in D['ring']]
    return (r[i - 1] + 4 * r[i] + r[(i + 1) % len(r)]) / 6


LINES = {'ring': soft(D['ring'], True), **{k: soft([joint(q) if isinstance(q, str) else q for q in v], False) for k, v in D['roads'].items()}}
LAKE = soft(D['lake'], True)


def aside(line, closed):
    """The direction to the right of every point."""
    if closed:
        t = np.roll(line, -1, 0) - np.roll(line, 1, 0)
    else:
        t = np.gradient(line, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    return np.stack([-t[:, 1], t[:, 0]], 1)


def off(p, line):
    return float(np.min(np.hypot(line[:, 0] - p[0], line[:, 1] - p[1])))


def in_lake(p):
    x, z = p
    a, b = LAKE, np.roll(LAKE, -1, 0)
    cut = (a[:, 1] > z) != (b[:, 1] > z)
    return bool(np.sum(cut & (x < (b[:, 0] - a[:, 0]) * (z - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]) + a[:, 0])) % 2)


def near(line, p):
    return int(np.argmin(np.hypot(line[:, 0] - p[0], line[:, 1] - p[1])))


# paved ways from the ring to the lake, each with a zebra over the ring, and one from the lake to the pitch
ZEBRAS = [near(LINES['ring'], p) for p in D['ways']]
WAYS = [(LINES['ring'][k], LAKE[near(LAKE, p)]) for k, p in zip(ZEBRAS, D['ways'])]
_c = np.array([(D['pitch'][0] + D['pitch'][1]) / 2, D['pitch'][2] - 1.0])
WAYS.append((LAKE[near(LAKE, _c)], _c))


def edge(p):
    """Metres to the nearest road, yard or water; below 0 on them."""
    d = min(off(p, q) for q in LINES.values()) - HALF
    for x0, x1, z0, z1 in D['yards']:
        dx, dz = max(x0 - p[0], p[0] - x1), max(z0 - p[1], p[1] - z1)
        d = min(d, math.hypot(max(dx, 0), max(dz, 0)) + min(max(dx, dz), 0))
    w = off(p, LAKE)
    return min(d, -w if in_lake(p) else w)


def here(x, z):
    """The part of the map that this file builds."""
    return (x < 9 and z > 86) or (-124 < x < -92 and z > 32)


def flat(m, pts, y, material, s):
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, [*pts[1:], pts[0]]))
    q = pts if area < 0 else pts[::-1]
    m.quad([(float(x), y, float(z)) for x, z in q], [(float(x) / s, -float(z) / s) for x, z in q], material)


def facing(m, pts, look, material, uv=None):
    a = np.array(pts, float)
    ok = np.cross(a[1] - a[0], a[2] - a[0]) @ np.array(look, float) > 0
    uv = uv or [(0, 0)] * 4
    m.quad(a if ok else a[::-1], uv if ok else uv[::-1], material)


def borrow(m, first, src, ends):
    """The small faces from number first on take the light of face src at its two corners that lie at ends:
    they are too narrow for a place of their own in the lightmap."""
    at = lambda k: np.array((m.v[k][0], m.v[k][2]))  # noqa: E731
    two = [min(range(src * 4, src * 4 + 4), key=lambda k: math.hypot(*(at(k) - e))) for e in ends]
    for f in range(first, len(m.f)):
        m.lm[f] = tuple(min(two, key=lambda k: math.hypot(*(at(k) - at(v)))) for v in range(f * 4, f * 4 + 4))


def build_ground(m, far, blocks, ground, kerb):
    """m: the mesh of what is walked on here; ground and kerb come from street.py"""
    # ---- roads, kerbs, pavements
    for name, line in LINES.items():
        closed = name == 'ring'
        side, n = aside(line, closed), len(line)
        others = [q for k, q in LINES.items() if k != name]
        y = ROAD_Y if closed else ROAD_Y - .006
        at = lambda i, o: line[i % n] + side[i % n] * o  # noqa: E731
        for i in range(0, n if closed else n - 1):
            j, road = i + 1, len(m.f)
            for a, b in ((-HALF, 0), (0, HALF)):
                flat(m, [at(i, a), at(j, a), at(j, b), at(i, b)], y, 'asphalt', 3.6)
            for s in (-1, 1):
                q = [at(i, s * HALF), at(j, s * HALF), at(j, s * (HALF + WALK)), at(i, s * (HALF + WALK))]
                if any(off(p, o) < HALF - .05 for p in q[:2] for o in others) or any(x0 < p[0] < x1 and z0 < p[1] < z1 for p in q[:2] for x0, x1, z0, z1 in D['yards']):
                    continue
                t, r = PAVE_Y + .012, side[i % n]
                a, b = q[0], q[1]
                c, d = at(j, s * (HALF + .15)), at(i, s * (HALF + .15))
                walk = not (name == 'janub' and min(p[1] for p in q) < 32 or name == 'sharq' and max(p[0] for p in q) > 9)      # there lies the pavement of the straight road
                walk = walk and not any(off(p, o) < HALF - .05 for p in q[2:] for o in others)
                walk = walk and (q[2] - q[3]) @ (q[1] - q[0]) > 0      # inside of a tight bend the strip would fold over itself
                if walk:
                    flat(m, q, PAVE_Y, 'pavement', 2.4)
                first = len(m.f)
                ln = float(np.hypot(*(b - a))) / 2.4
                facing(m, [(a[0], y - .02, a[1]), (b[0], y - .02, b[1]), (b[0], t, b[1]), (a[0], t, a[1])], (-s * r[0], 0, -s * r[1]), 'granite', [(0, 0), (ln, 0), (ln, .06), (0, .06)])
                flat(m, [a, b, c, d], t, 'granite', 2.4)
                facing(m, [(d[0], PAVE_Y - .02, d[1]), (c[0], PAVE_Y - .02, c[1]), (c[0], t, c[1]), (d[0], t, d[1])], (s * r[0], 0, s * r[1]), 'granite')
                borrow(m, first, first - 1 if walk else road + (s > 0), q[2:] if walk else [at(j, 0), at(i, 0)])
        for i in range(6, n - 6, 5):              # dashes along the middle
            if min(off(line[i + 1], o) for o in others) > HALF + 1.5:
                for k in range(2):
                    flat(m, [at(i + k, -.06), at(i + k + 1, -.06), at(i + k + 1, .06), at(i + k, .06)], ROAD_Y + .008, 'marking', 1)
    for p in (joint('ring:9'), joint('ring:0'), joint('ring:12')):              # asphalt in the corners of the junctions
        ground(p[0] - 12, p[0] + 12, p[1] - 12, p[1] + 12, ROAD_Y - .03, 'asphalt', 3.6, 6.0)

    ring = LINES['ring']                          # zebras, and the ways from them to the water
    side = aside(ring, True)
    for k in ZEBRAS:
        t = np.array([side[k][1], -side[k][0]])
        for i in range(8):
            c = ring[k] + side[k] * (-3.5 + i)
            flat(m, [c + t * 1.5 - side[k] * .25, c + t * 1.5 + side[k] * .25, c - t * 1.5 + side[k] * .25, c - t * 1.5 - side[k] * .25], ROAD_Y + .009, 'marking', 1)
    for a, b in WAYS:
        ln = math.hypot(*(b - a))
        t = (b - a) / ln
        r = np.array([-t[1], t[0]]) * 1.3
        u0 = HALF + WALK - .4 if off(a, ring) < .1 else WALK - .4
        u1 = ln - (WALK - .4 if off(b, LAKE) < .1 else 0)
        n = max(1, round((u1 - u0) / 2.4))
        for i in range(n):
            p, q = a + t * (u0 + (u1 - u0) * i / n), a + t * (u0 + (u1 - u0) * (i + 1) / n)
            flat(m, [p - r, p + r, q + r, q - r], PAVE_Y - .004, 'pavement', 2.4)

    # ---- the lake: a promenade all round, the wall of the bank
    side = aside(LAKE, True)
    out = 1 if not in_lake(LAKE[0] + side[0]) else -1
    n = len(LAKE)
    for i in range(n):
        a, b = LAKE[i], LAKE[(i + 1) % n]
        ra, rb = side[i] * out, side[(i + 1) % n] * out
        facing(m, [(a[0], -1.0, a[1]), (b[0], -1.0, b[1]), (b[0], PAVE_Y + .05, b[1]), (a[0], PAVE_Y + .05, a[1])], (-ra[0], 0, -ra[1]), 'granite', [(0, 0), (.4, 0), (.4, .3), (0, .3)])
        flat(m, [a, b, b + rb * WALK, a + ra * WALK], PAVE_Y + .004, 'pavement', 2.4)
        first, wide = len(m.f), [b + rb * WALK, a + ra * WALK]
        flat(m, [a, b, b + rb * .32, a + ra * .32], PAVE_Y + .05, 'granite', 2.4)
        a, b = a + ra * .32, b + rb * .32
        facing(m, [(a[0], PAVE_Y, a[1]), (b[0], PAVE_Y, b[1]), (b[0], PAVE_Y + .05, b[1]), (a[0], PAVE_Y + .05, a[1])], (ra[0], 0, ra[1]), 'granite')
        borrow(m, first, first - 1, wide)
    for i in range(0, n, 2):                      # nobody walks into the water
        p = LAKE[i] - side[i] * out * .9
        if abs(p[1] - LAKE[near(LAKE, PIER)][1]) > 2.6 or p[0] < -80:
            blocks.append((p[0], p[1], 2.1, 2.1))
    px, pz = LAKE[near(LAKE, PIER)]               # on the pier one can walk out
    for s in (-1, 1):
        blocks.append((px - 4.3, pz + s * 2.2, 8.6, 2.0))
    blocks.append((px - 9.6, pz, 2.2, 6.0))

    # ---- grass, finer along the curves
    def grass(x, z, size):
        d, h = edge((x + size / 2, z + size / 2)), size * .708
        corners = [(x, z), (x + size, z), (x + size, z + size), (x, z + size)]
        if d > h + .15:
            return flat(m, corners, PAVE_Y - .012, 'grass', 3.0)
        if d < -h:
            return None
        if size > 2:
            return [grass(x + i * size / 2, z + j * size / 2, size / 2) for i in (0, 1) for j in (0, 1)]
        return flat(m, corners, PAVE_Y - .012, 'grass', 3.0) if min(edge(p) for p in corners) > .12 else None
    for x0, x1, z0, z1 in ((-176, -24, 84, 244), (-24, 8, 120, 208), (-124, -92, 32, 80)):
        for x in range(x0, x1, 8):
            for z in range(z0, z1, 8):
                grass(x, z, 8)
    ground(-124, -92, 80, 84, PAVE_Y - .014, 'grass', 3.0) if edge((-108, 82)) > 99 else [grass(x, z, 4) for x in range(-124, -92, 4) for z in (80,)]

    # ---- the petrol station's yard
    for x0, x1, z0, z1 in D['yards']:
        ground(x0, x1, z0, z1, ROAD_Y - .003, 'asphalt', 3.6, 6.0)
        za, zb = 89.6, 98.4                       # the way in
        kerb(x0, z0, x1, z0)
        kerb(x1, z0, x1, z1)
        kerb(x1, z1, x0, z1)
        kerb(x0, z1, x0, zb)
        kerb(x0, za, x0, z0)
        for q in ((x0 - 3, x1 + 3, z0 - 2, z0), (x0 - 3, x1 + 3, z1, z1 + 3), (x1, x1 + 3, z0, z1), (x0 - 3, x0, z0, za), (x0 - 3, x0, zb, z1)):
            ground(*q, PAVE_Y - .004, 'pavement', 2.4, 6.0)

    # ---- pitch, plaza, ways to them
    def line(x0, x1, z0, z1):
        flat(m, [(x0, z1), (x1, z1), (x1, z0), (x0, z0)], PAVE_Y + .012, 'marking', 1)
    (x0, x1, z0, z1), w = D['pitch'], .10
    xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
    for a in (x0, xm - w / 2, x1 - w):
        line(a, a + w, z0, z1)
    for a in (z0, z1 - w):
        line(x0, x1, a, a + w)
    for s, e in ((1, x0), (-1, x1)):
        xa, xb = sorted((e, e + s * 4))
        line(xa, xb, zm - 4, zm - 4 + w)
        line(xa, xb, zm + 4 - w, zm + 4)
        xa, xb = sorted((e + s * 4, e + s * (4 - w)))
        line(xa, xb, zm - 4, zm + 4)
    for i in range(28):
        a, b = (2 * math.pi * k / 28 for k in (i, i + 1))
        flat(m, [(xm + math.cos(t) * r, zm + math.sin(t) * r) for t, r in ((a, 2.9), (b, 2.9), (b, 3.0), (a, 3.0))], PAVE_Y + .012, 'marking', 1)
    px, pz = PLAZA
    for i in range(0, 32, 2):
        a = [2 * math.pi * (i + k) / 32 for k in range(3)]
        flat(m, [(px, pz), *[(px + math.cos(t) * 6.5, pz + math.sin(t) * 6.5) for t in a]], PAVE_Y + .016, 'pavement', 2.4)
    ground(px - 2, px + 2, 194, pz, PAVE_Y + .006, 'pavement', 2.4, 4.0) if edge((px, 196)) > 0 else ground(px - 2, px + 2, 198, pz, PAVE_Y + .006, 'pavement', 2.4, 4.0)

    # ---- towers: shops below, a shaft of glass or flats, a smaller top and a mast
    for x0, x1, z0, z1, floors, tone in TOWERS:
        tower(far, x0, x1, z0, z1, floors, tone)
        blocks.append(((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))


def tower(far, x0, x1, z0, z1, floors, tone):
    def walls(x0, x1, z0, z1, lo, n, material, tile):
        for (ax, az), (bx, bz) in (((x1, z0), (x0, z0)), ((x0, z1), (x1, z1)), ((x0, z0), (x0, z1)), ((x1, z1), (x1, z0))):
            k = max(1, round((abs(bx - ax) + abs(bz - az)) / 12.8))
            for i in range(k):
                p, q = [(ax + (bx - ax) * t, az + (bz - az) * t) for t in (i / k, (i + 1) / k)]
                if tile == 'shop':
                    u = (3 * i + int(abs(x0))) % 6 / 6
                    far.quad([(p[0], PAVE_Y, p[1]), (q[0], PAVE_Y, q[1]), (q[0], lo, q[1]), (p[0], lo, p[1])], [(u, 0), (u + .5, 0), (u + .5, 1), (u, 1)], 'shopfronts')
                    continue
                for a in range(0, n, 4):
                    b = min(a + 4, n)
                    far.quad([(p[0], lo + 3.2 * a, p[1]), (q[0], lo + 3.2 * a, q[1]), (q[0], lo + 3.2 * b, q[1]), (p[0], lo + 3.2 * b, p[1])],
                             [(i, a / 4), (i + 1, a / 4), (i + 1, b / 4), (i, b / 4)], material)
        return lo + 3.2 * n
    g = PAVE_Y + 4.0
    walls(x0, x1, z0, z1, g, 0, None, 'shop')
    far.box((x0 - .5, g, z0 - .5), (x1 + .5, g + .5, z1 + .5), 'panel', r=0)
    step = floors * 3 // 4 if floors > 20 else floors
    y = walls(x0 + .6, x1 - .6, z0 + .6, z1 - .6, g + .5, step, tone, '')
    far.box((x0 + .3, y, z0 + .3), (x1 - .3, y + .8, z1 - .3), 'panel', r=0)
    if floors > step:
        y = walls(x0 + 3.2, x1 - 3.2, z0 + 3.2, z1 - 3.2, y + .8, floors - step, tone, '')
        far.box((x0 + 2.9, y, z0 + 2.9), (x1 - 2.9, y + .8, z1 - 2.9), 'panel', r=0)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    far.box((cx - 3, y + .8, cz - 2.4), (cx + 3, y + 4.2, cz + 2.4), 'panel', r=0)
    if floors > 24:
        far.box((cx - .25, y + 4.2, cz - .25), (cx + .25, y + 17, cz + .25), 'iron', r=0)


def trees():
    """x, z, size, turn, kind"""
    out = []

    def add(x, z, size):
        clear = [*[(a - 3, b + 3, c - 3, d + 3) for a, b, c, d, *_ in TOWERS], (D['pitch'][0] - 2, D['pitch'][1] + 2, D['pitch'][2] - 2, D['pitch'][3] + 2), (-200, -92, 20, 50.5), (-92, -24, 20, 86.5), (-21, 12, 20, 124), (PLAZA[0] - 8, PLAZA[0] + 8, 190, 214)]
        if any(abs((np.array((x, z)) - a) @ np.array([-(b - a)[1], (b - a)[0]])) / math.hypot(*(b - a)) < 2.6 and -2 < (np.array((x, z)) - a) @ (b - a) / math.hypot(*(b - a)) < math.hypot(*(b - a)) + 2 for a, b in WAYS):
            return
        if edge((x, z)) < WALK + 1.3 or any(a < x < b and c < z < d for a, b, c, d in clear) or not -144 < x < 6 or z > 226 or any(math.hypot(x - t[0], z - t[1]) < 6 for t in out):
            return
        i = len(out)
        out.append((round(x, 2), round(z, 2), round(size + .16 * math.sin(i * 2.3), 2), round(i * 1.7 % 6.28, 2), (i + i // 3) % 2))
    for name, line in LINES.items():
        side = aside(line, name == 'ring')
        for i in range(5, len(line), 15):
            for s in (-1, 1):
                add(*(line[i] + side[i] * s * (HALF + WALK + 1.9)), 1.05)
    side = aside(LAKE, True)
    for i in range(0, len(LAKE), 13):
        for s in (-1, 1):
            add(*(LAKE[i] + side[i] * s * (WALK + 2.6)), 1.2)
    return out


LAMPS = []                                        # x, z and the way the arm points: over the winding road
for _k, _step in (('janub', 24), ('sharq', 22), ('ring', 32)):
    _s = aside(LINES[_k], _k == 'ring')
    for _i in range(12, len(LINES[_k]) - 6, _step):
        _p, _r = LINES[_k][_i] + _s[_i] * (HALF + .6), -_s[_i]
        if min(off(_p, q) for k, q in LINES.items() if k != _k) > HALF + 1:
            LAMPS.append((round(float(_p[0]), 2), round(float(_p[1]), 2), float(_r[0]), float(_r[1])))


def build_places():
    """What stands here and is not baked. Returns (mesh, boxes that stop the walker)."""
    m, blocks = Mesh('places'), []
    b = m.box

    # ---- water and the pier with boats
    c = LAKE.mean(0)
    for i in range(0, len(LAKE)):
        p, q = LAKE[i], LAKE[(i + 1) % len(LAKE)]
        for r0, r1 in ((0, .5), (.5, 1)):
            flat(m, [c + (p - c) * r0, c + (q - c) * r0, c + (q - c) * r1, c + (p - c) * r1], WATER_Y, 'f_water', 1)
    px, pz = LAKE[near(LAKE, PIER)]
    for i in range(34):                           # planks out over the water, to -x
        x = px + .5 - .27 * i
        b((x - .25, PAVE_Y - .02, pz - 1.25), (x, PAVE_Y + .06, pz + 1.25), 'f_wood', r=.01)
    for i in range(4):
        for s in (-1, 1):
            x = px - .6 - 2.6 * i
            tube(m, (x, -1.1, pz + s * 1.2), (x, .62, pz + s * 1.2), .06, 'f_wood', 8)
            if i < 3:
                tube(m, (x, .55, pz + s * 1.2), (x - 2.6, .55, pz + s * 1.2), .025, 'f_white', 6)
    tube(m, (px - 8.4, .55, pz - 1.2), (px - 8.4, .55, pz + 1.2), .025, 'f_white', 6)
    for i, (dx, dz, yaw) in enumerate(((-3.2, 2.7, .1), (-7.0, -2.8, -.15), (-15, 5, .9), (-21, -4, 2.2))):
        boat(m, px + dx, pz + dz, yaw, ('f_red', 'f_blue', 'f_yellow', 'f_green')[i])
    side = aside(LAKE, True)
    out = 1 if not in_lake(LAKE[0] + side[0]) else -1
    for i in range(8, len(LAKE), 16):
        p = LAKE[i] + side[i] * out * 3.35
        if math.hypot(p[0] - px, p[1] - pz) < 4 or any(abs((p - a) @ np.array([-(b - a)[1], (b - a)[0]])) / math.hypot(*(b - a)) < 2.6 and -2 < (p - a) @ (b - a) / math.hypot(*(b - a)) < math.hypot(*(b - a)) + 3 for a, b in WAYS):
            continue
        bench(m, *p, math.atan2(-side[i][0] * out, -side[i][1] * out))
        blocks.append((p[0], p[1], 1.3, 1.3))

    # ---- goals
    x0, x1, z0, z1 = D['pitch']
    zm = (z0 + z1) / 2
    for s, x in ((-1, x0), (1, x1)):
        for z in (zm - 1.8, zm + 1.8):
            tube(m, (x, PAVE_Y, z), (x, 1.75, z), .05, 'f_white', 8)
            tube(m, (x, 1.75, z), (x + s * 1.1, PAVE_Y, z), .025, 'f_white', 6)
            blocks.append((x, z, .15, .15))
        tube(m, (x, 1.75, zm - 1.85), (x, 1.75, zm + 1.85), .05, 'f_white', 8)
        tube(m, (x + s * 1.1, PAVE_Y + .03, zm - 1.8), (x + s * 1.1, PAVE_Y + .03, zm + 1.8), .025, 'f_white', 6)
        for i in range(1, 12):                    # the net
            z = zm - 1.8 + .3 * i
            tube(m, (x, 1.75, z), (x + s * 1.1, PAVE_Y + .03, z), .007, 'f_white', 4)
        for i in range(1, 6):
            t = i / 6
            tube(m, (x + s * 1.1 * t, 1.75 + (PAVE_Y - 1.75) * t, zm - 1.8), (x + s * 1.1 * t, 1.75 + (PAVE_Y - 1.75) * t, zm + 1.8), .007, 'f_white', 4)
    for x in (x0 + 7, x1 - 7):
        bench(m, x, z0 - 1.6, 0)
        blocks.append((x, z0 - 1.6, 1.8, .6))

    # ---- petrol station: roof on four posts, pumps, the shop
    (sx, _, sz, _), y = STATION, ROAD_Y
    b((sx + 2.2, 4.0, sz + 2.2), (sx + 11.2, 4.7, sz + 14), 'f_white', r=.05)
    b((sx + 2.15, 4.15, sz + 2.15), (sx + 11.25, 4.42, sz + 14.05), 'f_green', r=.05)
    for x in (sx + 4.4, sx + 9.0):
        for z in (sz + 4.6, sz + 11.4):
            b((x - .16, y, z - .16), (x + .16, 4.02, z + .16), 'f_white', r=.03)
            blocks.append((x, z, .36, .36))
    for z in (sz + 4.6, sz + 11.4):
        b((sx + 4.0, y, z - .55), (sx + 9.4, y + .14, z + .55), 'f_stone', r=.03)
        blocks.append((sx + 6.7, z, 5.4, 1.1))
        for x in (sx + 5.8, sx + 7.6):
            b((x - .36, y + .14, z - .24), (x + .36, y + 1.75, z + .24), 'f_green', r=.04)
            for s in (-1, 1):
                za, zb = sorted((z + s * .235, z + s * .25))
                b((x - .28, y + 1.15, za), (x + .28, y + 1.62, zb), 'f_pane', r=0)
                b((x - .30, y + .55, za), (x + .30, y + 1.05, zb), 'f_white', r=0)
                tube(m, (x + .40, y + 1.2, z + s * .12), (x + .42, y + .5, z + s * .14), .018, 'f_iron', 6)
                b((x + .36, y + 1.05, z + s * .12 - .05), (x + .44, y + 1.32, z + s * .12 + .05), 'f_iron', r=.01)
    x0, x1, z0, z1 = sx + 12.6, sx + 16.6, sz + 2.4, sz + 13.6
    b((x0, y, z0), (x1, 2.9, z1), 'f_white', r=.02)
    b((x0 - .6, 2.75, z0 - .2), (x1 + .1, 3.25, z1 + .2), 'f_green', r=.04)
    for i in range(5):
        z = z0 + .5 + 2.1 * i
        b((x0 - .02, y + (.12 if i == 2 else .75), z), (x0 + .02, 2.45, z + 1.9), 'f_pane', r=0)
    blocks.append(((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))
    tx, tz = sx - 1.6, STATION[3] + 1.2           # the sign with the prices
    b((tx - .75, PAVE_Y, tz - .14), (tx + .75, 4.6, tz + .14), 'f_green', r=.04)
    for i in range(4):
        b((tx - .62, 1.25 + .62 * i, tz - .155), (tx + .62, 1.72 + .62 * i, tz + .155), 'f_white', r=0)
    b((tx - .62, 3.80, tz - .155), (tx + .62, 4.45, tz + .155), 'f_yellow', r=0)
    blocks.append((tx, tz, 1.6, .4))

    # ---- the plaza below the towers: rings of steel on a stone, benches
    cx, cz = PLAZA
    lathe(m, cx, cz, [(2.0, 0), (2.0, .35), (1.5, .37), (1.5, .75), (.001, .77)], 'f_stone', 36)
    for r, h, tilt, col in ((1.75, 2.7, .25, 'f_white'), (1.35, 2.7, 1.1, 'f_yellow'), (.95, 2.7, 2.0, 'f_blue')):
        n = 40
        at = lambda t: (cx + math.cos(t) * r * math.cos(tilt), h + math.sin(t) * r, cz + math.cos(t) * r * math.sin(tilt))  # noqa: E731
        for i in range(n):
            tube(m, at(2 * math.pi * i / n), at(2 * math.pi * (i + 1) / n), .085, col, 9)
    tube(m, (cx, .4, cz), (cx, 1.1, cz), .22, 'f_stone', 14, .12)
    blocks.append((cx, cz, 3.5, 3.5))
    for k in range(4):
        a = math.pi / 4 + math.pi / 2 * k
        x, z = cx + math.cos(a) * 5.4, cz + math.sin(a) * 5.4
        bench(m, x, z, math.atan2(-math.cos(a), -math.sin(a)))
        blocks.append((x, z, 1.3, 1.3))
    return m.build(), [[round(float(v), 3) for v in q] for q in blocks]


def boat(m, x, z, yaw, color):
    """A rowing boat: rows of ribs joined to a hull."""
    f = At(x, z, yaw, WATER_Y)
    rib = lambda t: (1.75 * t, .62 * (1 - abs(t) ** 2.6) + .03, .38 + .14 * t * t)  # noqa: E731  length, half width, height of the rim
    ts = np.linspace(-1, 1, 11)
    for a, c in zip(ts, ts[1:]):
        (xa, wa, ha), (xc, wc, hc) = rib(a), rib(c)
        for s in (-1, 1):
            q = [(xa, -.12, s * wa * .55), (xc, -.12, s * wc * .55), (xc, hc, s * wc), (xa, ha, s * wa)]
            for pts, mat in ((q if s > 0 else q[::-1], color), (q[::-1] if s > 0 else q, 'f_wood')):
                m.quad([f(p) for p in pts], [(0, 0)] * 4, mat)
            tube(m, f((xa, ha, s * wa)), f((xc, hc, s * wc)), .03, 'f_white', 6)
        m.quad([f(p) for p in ((xa, .06, wa * .7), (xc, .06, wc * .7), (xc, .06, -wc * .7), (xa, .06, -wa * .7))], [(0, 0)] * 4, 'f_wood')
    for t in (-.45, .35):
        _, w, h = rib(t)
        m.box((1.75 * t - .13, h - .10, -w + .03), (1.75 * t + .13, h - .06, w - .03), 'f_wood', xf=f)
