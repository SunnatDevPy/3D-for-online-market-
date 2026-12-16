"""Things that stand or move in the town round the shop: park, bus stop, terrace, advertising boards, lorries, bus, aeroplane.

They are not baked: the app lights them with its picture of the street. Materials that start with f_ belong to them only.
"""
import math

import numpy as np

from shoplib import Mesh, mat, srgb

PAVE_Y = -.32
PARK_BOX = (-56.0, -22.0, 32.0, 66.0)             # x0 x1 z0 z1 of the green
PLAZA = (-39.0, 47.0, 6.5)                        # x z radius, the fountain is in the middle
GATE = 2.2                                        # half the width of the way into the park
STOP = (-21.0, 17.6)                              # middle of the bus stop, its back wall
TABLES = [(27.5, 16.0), (31.5, 16.0), (35.5, 16.0), (39.5, 16.0)]
# id, x y z of the middle, width, height, turn (0 looks to +z). Their pictures are drawn by the app, see src/core/ads.ts
BOARDS = [('katta', -34.0, 3.55, 11.7, 6.0, 3.0, 0), ('burchak', 24.2, 3.9, 17.3, 4.0, 2.4, -math.pi / 2), ('devor', 9.30, 4.0, -3.2, 8.4, 3.6, math.pi / 2),
          ('yol', 79.0, 3.55, 14.9, 6.0, 3.0, 0),
          ('bekat', STOP[0] - 3.02, .95, STOP[1] + .72, 1.2, 1.75, math.pi / 2), ('bog', PLAZA[0], 2.95, PARK_BOX[2] + .02, 4.2, .72, math.pi),
          ('muzqaymoq', -46.5, 2.16, 41.32, 2.3, .46, 0)]
COLORS = dict(f_iron=(52, 56, 61), f_wood=(158, 112, 66), f_red=(190, 34, 38), f_blue=(36, 92, 170), f_yellow=(238, 184, 40), f_green=(58, 134, 70),
              f_stone=(188, 182, 170), f_water=(62, 122, 146), f_white=(238, 237, 232), f_pane=(150, 176, 190), f_leaf=(64, 108, 44), f_pink=(224, 92, 140), livery=(240, 240, 238), steelbed=(150, 88, 34),
              signal=(255, 170, 40))


def make_city_materials():
    for k, c in COLORS.items():
        mat(k, srgb(*c))
    mat('grass', image='grass.png')
    mat('hedge', srgb(52, 78, 34))
    mat('sand', srgb(206, 182, 136))


class At:
    """Moves and turns a part: yaw 0 keeps +z as its front."""

    def __init__(self, x, z, yaw=0.0, y=PAVE_Y):
        c, s = math.cos(yaw), math.sin(yaw)
        self.rot, self.pos = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), np.array([x, y, z])

    def __call__(self, p):
        return tuple(self.rot @ np.array(p, float) + self.pos)


def tube(m, a, b, r, material, n=8, r1=None):
    """A round bar from a to b."""
    a, b = np.array(a, float), np.array(b, float)
    ax = (b - a) / np.linalg.norm(b - a)
    u = np.cross(ax, [.31, .12, .94])
    u /= np.linalg.norm(u)
    v = np.cross(ax, u)
    r1 = r if r1 is None else r1
    d = [u * math.cos(2 * math.pi * i / n) + v * math.sin(2 * math.pi * i / n) for i in range(n + 1)]
    for p, q in zip(d, d[1:]):
        m.n[len(m.f)] = (p, q, q, p)
        m.quad([a + p * r, a + q * r, b + q * r1, b + p * r1], [(0, 0)] * 4, material)


def lathe(m, cx, cz, profile, material, n=28, y0=PAVE_Y):
    """Turned body. profile: (radius, y) from the bottom up, seen from outside."""
    p = np.array(profile, float)
    for (r0, ya), (r1, yb) in zip(p, p[1:]):
        ln = math.hypot(r1 - r0, yb - ya)
        nr, ny = (yb - ya) / ln, -(r1 - r0) / ln
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            at = lambda r, t, y: (cx + math.cos(t) * r, y0 + y, cz + math.sin(t) * r)  # noqa: E731
            no = lambda t: np.array([math.cos(t) * nr, ny, math.sin(t) * nr])  # noqa: E731
            m.n[len(m.f)] = (no(b), no(a), no(a), no(b))
            m.quad([at(r0, b, ya), at(r0, a, ya), at(r1, a, yb), at(r1, b, yb)], [(0, 0)] * 4, material)


def bench(m, x, z, yaw):
    f = At(x, z, yaw)
    for i in range(4):
        m.box((-.85, .43, -.20 + .115 * i), (.85, .47, -.10 + .115 * i), 'f_wood', xf=f)
    for i in range(3):
        m.box((-.85, .56 + .12 * i, -.27 - .02 * i), (.85, .66 + .12 * i, -.235 - .02 * i), 'f_wood', xf=f)
    for s in (-.66, .66):
        m.box((s - .03, 0, -.22), (s + .03, .43, -.16), 'f_iron', xf=f)
        m.box((s - .03, 0, .16), (s + .03, .43, .22), 'f_iron', xf=f)
        m.box((s - .03, .40, -.22), (s + .03, .43, .24), 'f_iron', xf=f)
        m.box((s - .03, .43, -.30), (s + .03, .93, -.265), 'f_iron', xf=f)


def build_things():
    """Returns (mesh, boxes that stop the walker, places where people sit)."""
    m, blocks, seats = Mesh('things'), [], []
    b = m.box

    # ---- bus stop: posts, roof, back of glass, bench, sign
    x, z = STOP
    for px in (x - 3, x, x + 3):
        b((px - .04, PAVE_Y, z - .04), (px + .04, 2.2, z + .04), 'f_iron')
    for py in (.02, 1.02, 2.02):
        b((x - 3, PAVE_Y + py + .06, z - .02), (x + 3, PAVE_Y + py + .10, z + .02), 'f_iron')
    for px in (x - 2.96, x + .04):
        b((px, PAVE_Y + .12, z - .008), (px + 2.92, 1.72, z + .008), 'f_pane', r=0)
    b((x - 3.3, 2.2, z - .25), (x + 3.3, 2.32, z + 1.55), 'f_green', r=.03)
    b((x - 3.25, 2.16, z - .2), (x + 3.25, 2.2, z + 1.5), 'f_white')
    b((x - 3.09, PAVE_Y + .28, z + .08), (x - 3.03, 1.90, z + 1.36), 'f_iron')
    bench(m, x + .9, z + .45, 0)
    seats += [(x + .5, z + .48, 0), (x + 1.4, z + .48, 0)]
    tube(m, (x - 4.2, PAVE_Y, 19.6), (x - 4.2, 2.35, 19.6), .035, 'f_iron')
    b((x - 4.5, 1.75, 19.58), (x - 3.9, 2.35, 19.62), 'f_blue')
    b((x - 4.40, 1.92, 19.57), (x - 4.00, 2.16, 19.63), 'f_white')
    for wx in (-4.36, -4.22, -4.08):
        b((x + wx - .035, 2.03, 19.565), (x + wx + .035, 2.12, 19.635), 'f_blue')
    blocks += [(x, z, 6.2, .1), (x - 3.05, z + .72, .12, 1.4), (x + .9, z + .45, 1.8, .55), (x - 4.2, 19.6, .1, .1)]

    # ---- fountain
    cx, cz, _ = PLAZA
    lathe(m, cx, cz, [(2.42, 0), (2.42, .40), (2.50, .42), (2.50, .52), (2.14, .52), (2.14, .30)], 'f_stone', 40)
    lathe(m, cx, cz, [(2.15, .40), (.001, .40)], 'f_water', 40)
    lathe(m, cx, cz, [(.30, .2), (.16, .5), (.14, .85), (.30, 1.0), (.86, 1.16), (.92, 1.22), (.86, 1.24), (.80, 1.18)], 'f_stone', 32)
    lathe(m, cx, cz, [(.82, 1.19), (.001, 1.19)], 'f_water', 32)
    lathe(m, cx, cz, [(.09, 1.15), (.06, 1.5), (.10, 1.56), (.001, 1.62)], 'f_stone', 16)
    for k in range(8):                            # round enough for a walker
        a = math.pi / 4 * k
        blocks.append((cx + math.cos(a) * 1.7, cz + math.sin(a) * 1.7, 1.35, 1.35))
    blocks.append((cx, cz, 3.2, 3.2))

    for k in range(4):
        a = math.pi / 4 + math.pi / 2 * k
        bx, bz, yaw = cx + math.cos(a) * 5.7, cz + math.sin(a) * 5.7, math.atan2(-math.cos(a), -math.sin(a))
        bench(m, bx, bz, yaw)
        blocks.append((bx, bz, 1.3, 1.3))
        seats += [(bx + math.cos(yaw) * s, bz - math.sin(yaw) * s, yaw) for s in (-.42, .42)]

    # ---- gate of the park
    for s in (-1, 1):
        gx = cx + s * (GATE + .18)
        b((gx - .14, PAVE_Y, PARK_BOX[2] - .02), (gx + .14, 3.45, PARK_BOX[2] + .26), 'f_stone', r=.02)
        blocks.append((gx, PARK_BOX[2] + .12, .3, .3))
    b((cx - GATE - .3, 2.55, PARK_BOX[2] + .05), (cx + GATE + .3, 3.35, PARK_BOX[2] + .20), 'f_green', r=.02)

    # ---- ice cream kiosk
    kx, kz = -46.5, 40.4
    b((kx - 1.2, PAVE_Y, kz - .8), (kx + 1.2, .72, kz + .8), 'f_white', r=.04)
    b((kx - 1.1, .72, kz - .72), (kx + 1.1, 1.92, kz + .62), 'f_pane', r=0)
    for sx in (-1.14, 1.14):
        for sz in (-.74, .74):
            b((kx + sx - .05, .70, kz + sz - .05), (kx + sx + .05, 1.95, kz + sz + .05), 'f_white')
    b((kx - 1.3, 1.90, kz - .9), (kx + 1.3, 2.42, kz + .9), 'f_blue', r=.05)
    b((kx - 1.28, .70, kz + .7), (kx + 1.28, .76, kz + 1.06), 'f_wood')
    for i in range(8):                            # striped awning
        xa = kx - 1.3 + .325 * i
        m.quad([(xa, 1.66, kz + 1.75), (xa + .325, 1.66, kz + 1.75), (xa + .325, 1.93, kz + .9), (xa, 1.93, kz + .9)], [(0, 0)] * 4, 'f_blue' if i % 2 else 'f_white')
        m.quad([(xa + .325, 1.655, kz + 1.75), (xa, 1.655, kz + 1.75), (xa, 1.925, kz + .9), (xa + .325, 1.925, kz + .9)], [(0, 0)] * 4, 'f_white')
    blocks.append((kx, kz + .1, 2.5, 2.0))

    # ---- playground: swing, slide, seesaw
    px, pz = -50.2, 57.0
    for s in (-1.7, 1.7):
        for d in (-.75, .75):
            tube(m, (px + s, PAVE_Y, pz + d), (px + s * .94, 1.95, pz), .04, 'f_red')
    tube(m, (px - 1.75, 1.95, pz), (px + 1.75, 1.95, pz), .045, 'f_yellow')
    for c in (-.75, .75):
        for d in (-.2, .2):
            tube(m, (px + c + d, .18, pz), (px + c + d, 1.93, pz), .010, 'f_iron', 5)
        b((px + c - .24, .14, pz - .1), (px + c + .24, .18, pz + .1), 'f_blue')
    blocks += [(px, pz, 3.7, .3), (px - 1.7, pz, .2, 1.6), (px + 1.7, pz, .2, 1.6)]
    sx, sz = -47.0, 61.0
    for s in (-.42, .42):
        for d in (-.4, .4):
            tube(m, (sx + s, PAVE_Y, sz + d), (sx + s, 2.1, sz + d), .035, 'f_blue')
        for i in range(3):
            tube(m, (sx + s, 1.25 + .28 * i, sz - .4), (sx + s, 1.25 + .28 * i, sz + .4), .018, 'f_yellow', 6)
    b((sx - .46, 1.08, sz - .45), (sx + .46, 1.14, sz + .45), 'f_wood')
    b((sx - .55, 2.05, sz - .55), (sx + .55, 2.15, sz + .55), 'f_red', r=.03)
    for i in range(5):
        b((sx - .4, PAVE_Y + .24 + .25 * i, sz + .42), (sx + .4, PAVE_Y + .28 + .25 * i, sz + .56), 'f_yellow')
    run = [(sz - .42, 1.12), (sz - .9, .95), (sz - 2.4, .12), (sz - 3.1, -.06)]
    for (za, ya), (zb, yb) in zip(run, run[1:]):
        m.quad([(sx + .3, ya, za), (sx - .3, ya, za), (sx - .3, yb, zb), (sx + .3, yb, zb)][::-1], [(0, 0)] * 4, 'f_yellow')
        m.quad([(sx - .3, ya - .02, za), (sx + .3, ya - .02, za), (sx + .3, yb - .02, zb), (sx - .3, yb - .02, zb)][::-1], [(0, 0)] * 4, 'f_yellow')
        for s in (-.32, .32):
            tube(m, (sx + s, ya + .09, za), (sx + s, yb + .09, zb), .05, 'f_red', 7)
    blocks += [(sx, sz, 1.0, 1.1), (sx, sz - 1.8, .75, 2.7)]
    tube(m, (-52.6, PAVE_Y, 61.4), (-52.6, .18, 61.4), .09, 'f_iron')
    f = At(-52.6, 61.4, .5, 0)
    b((-.13, .16, -1.5), (.13, .21, 1.5), 'f_green', xf=f)
    for s in (-1.25, 1.25):
        b((-.2, .21, s - .03), (.2, .46, s + .03), 'f_red', xf=f)
    blocks.append((-52.6, 61.4, 1.6, 2.7))

    # ---- terrace of the tea house
    for i, (tx, tz) in enumerate(TABLES):
        lathe(m, tx, tz, [(.26, 0), (.26, .03), (.035, .05), (.035, .70), (.46, .71), (.46, .74), (.001, .745)], 'f_white', 20)
        tube(m, (tx, PAVE_Y + .7, tz), (tx, 2.18, tz), .022, 'f_wood', 7)
        col = ('f_red', 'f_white') if i % 2 else ('f_blue', 'f_white')
        for k in range(8):
            a, e = math.pi / 4 * k, math.pi / 4 * (k + 1)
            p = lambda t, r, y: (tx + math.cos(t) * r, y, tz + math.sin(t) * r)  # noqa: E731
            m.quad([p(e, 1.45, 1.80), p(a, 1.45, 1.80), p(a, .02, 2.24), p(e, .02, 2.24)], [(0, 0)] * 4, col[k % 2])
            m.quad([p(a, 1.45, 1.795), p(e, 1.45, 1.795), p(e, .02, 2.235), p(a, .02, 2.235)], [(0, 0)] * 4, 'f_white')
            m.quad([p(e, 1.46, 1.64), p(a, 1.46, 1.64), p(a, 1.45, 1.80), p(e, 1.45, 1.80)], [(0, 0)] * 4, col[k % 2])
            m.quad([p(a, 1.452, 1.64), p(e, 1.452, 1.64), p(e, 1.442, 1.80), p(a, 1.442, 1.80)], [(0, 0)] * 4, col[k % 2])
        for s in (-1, 1):                         # chairs, they look at the table
            f = At(tx + s * .82, tz, -s * math.pi / 2)
            b((-.2, .42, -.2), (.2, .46, .2), 'f_wood', xf=f)
            b((-.2, .62, -.22), (.2, .86, -.195), 'f_wood', xf=f)
            for lx in (-.17, .17):
                tube(m, f((lx, 0, -.2)), f((lx, .86, -.2)), .012, 'f_iron', 5)
                tube(m, f((lx, 0, .17)), f((lx, .43, .17)), .012, 'f_iron', 5)
            seats.append((tx + s * .80, tz, -s * math.pi / 2))
        blocks.append((tx, tz, 2.1, .9))

    # ---- frames of the advertising boards
    for k, bx, by, bz, w, h, yaw in [b for b in BOARDS if b[0] in ('katta', 'burchak', 'yol')]:
        f = At(bx, bz, yaw, by)
        b((-w / 2 - .09, -h / 2 - .09, -.16), (w / 2 + .09, h / 2 + .09, -.02), 'f_iron', xf=f)
        for s in (-1, 1):
            lx = s * w * .36
            b((lx - .07, PAVE_Y - by, -.15), (lx + .07, -h / 2, -.03), 'f_iron', xf=f)
            q = f((lx, 0, -.09))
            blocks.append((q[0], q[2], .2, .2))
    k, bx, by, bz, w, h, yaw = next(b for b in BOARDS if b[0] == 'devor')
    b((-w / 2 - .08, -h / 2 - .08, -.10), (w / 2 + .08, h / 2 + .08, -.02), 'f_iron', xf=At(bx, bz, yaw, by))

    flowers(m, np.random.default_rng(12))

    # ---- litter bins
    for qx, qz in ((-17.4, 17.4), (-44.0, 31.75), (-32.5, 43.0), (24.6, 31.75), (41.8, 15.4)):
        lathe(m, qx, qz, [(.17, 0), (.21, .62), (.23, .64), (.19, .66), (.17, .5), (.001, .5)], 'f_green', 16)
        blocks.append((qx, qz, .36, .36))
    return m.build(), [[round(float(v), 3) for v in q] for q in blocks], [[round(float(v), 3) for v in s] for s in seats]


def flowers(m, rng):
    """Beds round the plaza and at the gate."""
    cx, cz, _ = PLAZA
    beds = [(cx + s * 3.4, PARK_BOX[2] + 2.6, 1.3, 1.6) for s in (-1, 1)] + [(cx + s * 9.6, cz + t * 2.5, 1.7, .75) for s in (-1, 1) for t in (-1, 1)]
    for bx, bz, rx, rz in beds:
        for (r0, y0), (r1, y1) in (((1, 0), (.9, .10)), ((.9, .10), (.6, .15)), ((.6, .15), (.001, .17))):      # low green mound
            for k in range(20):
                a, e = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
                q = [(bx + math.cos(t) * r * rx, PAVE_Y + y, bz + math.sin(t) * r * rz) for t, r, y in ((e, r0, y0), (a, r0, y0), (a, r1, y1), (e, r1, y1))]
                m.quad(q, [(0, 0)] * 4, 'f_leaf')
        for n in range(300):
            a, r = rng.uniform(0, 2 * math.pi), rng.uniform(0, .94) ** .5
            x, z, h, w = bx + math.cos(a) * r * rx, bz + math.sin(a) * r * rz, rng.uniform(.15, .30), rng.uniform(.028, .05)
            t, up = rng.uniform(0, math.pi), PAVE_Y + h
            for k in (t, t + math.pi / 2):                  # two small leaves crosswise
                d = np.array([math.cos(k) * .05, 0, math.sin(k) * .05])
                p = np.array([x, PAVE_Y + .08, z])
                for q in (d, -d):
                    leaf = [p - q * .3, p + q * .3, p + q + (0, h * .6, 0), p - q + (0, h * .6, 0)]
                    m.quad(leaf, [(0, 0)] * 4, 'f_leaf')          # one for each side: -d turns it round
            col = ('f_red', 'f_yellow', 'f_white', 'f_pink')[int(r * 3.9)]      # rings of one colour
            c, s = math.cos(t) * w, math.sin(t) * w
            for da, db in (((c, s), (-s, c)), ((-s, c), (-c, -s))):            # petals, open to the sky
                m.quad([(x, up - .012, z), (x + da[0], up + .012, z + da[1]), (x + da[0] + db[0], up + .004, z + da[1] + db[1]), (x + db[0], up + .012, z + db[1])][::-1], [(0, 0)] * 4, col)
            for da, db in (((-c, -s), (s, -c)), ((s, -c), (c, s))):
                m.quad([(x, up - .012, z), (x + da[0], up + .012, z + da[1]), (x + da[0] + db[0], up + .004, z + da[1] + db[1]), (x + db[0], up + .012, z + db[1])][::-1], [(0, 0)] * 4, col)


# ------------------------------------------------------------------ the plane

def build_plane():
    """An airliner 34 m long, nose to +x, its middle at the origin."""
    m = Mesh('plane')
    keys = [(-17, .25, 1.0), (-14, .85, .75), (-10, 1.55, .30), (-6, 1.90, 0), (11, 1.90, 0), (14, 1.62, -.10), (15.8, 1.05, -.28), (16.8, .45, -.42), (17, .02, -.46)]
    n = 24
    for i, ((xa, ra, ya), (xb, rb, yb)) in enumerate(zip(keys, keys[1:])):
        sl = (ra - rb) / (xb - xa)
        for k in range(n):
            a, c = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda x, r, y, t: (x, y + math.sin(t) * r, math.cos(t) * r)  # noqa: E731
            nr = [np.array([sl, math.sin(t), math.cos(t)]) / math.hypot(1, sl) for t in (a, a, c, c)]
            m.n[len(m.f)] = (nr[0], nr[1], nr[2], nr[3])
            q = [p(xa, ra, ya, a), p(xb, rb, yb, a), p(xb, rb, yb, c), p(xa, ra, ya, c)]
            m.n[len(m.f)] = (nr[0], nr[0], nr[2], nr[2])
            m.quad(q, [(0, 0)] * 4, 'f_white')
    for g in (1, -1):
        z = g * 1.912
        for x0, x1 in ((-8.5, 10.5),):                      # row of windows
            for k in range(28):
                xa = x0 + (x1 - x0) * k / 28
                p = [(xa, .42, z * .985), (xa + .32, .42, z * .985), (xa + .32, .78, z * .93), (xa, .78, z * .93)]
                m.quad(p if g > 0 else p[::-1], [(0, 0)] * 4, 'carglass')

        def wing(root, tip, t0, t1, material):              # (x front, x back, y, z)
            (a0, a1, ay, az), (c0, c1, cy, cz) = root, tip
            up = [(a1, ay + t0 * .2, az), (a0, ay + t0 * .2, az), (c0, cy + t1 * .2, cz), (c1, cy + t1 * .2, cz)]
            dn = [(x, y - (t0 if i < 2 else t1), z) for i, (x, y, z) in enumerate(up)]
            m.quad(up if g < 0 else up[::-1], [(0, 0)] * 4, material)
            m.quad(dn[::-1] if g < 0 else dn, [(0, 0)] * 4, material)
            for i, j in ((1, 2), (3, 0), (2, 3)):
                q = [up[i], up[j], dn[j], dn[i]]
                m.quad(q if g > 0 else q[::-1], [(0, 0)] * 4, material)
        wing((4.6, -2.2, -.9, g * 1.5), (-3.4, -5.2, .5, g * 16.5), .5, .14, 'f_white')
        wing((-12.6, -15.6, 1.2, g * .7), (-15.4, -16.9, 1.6, g * 6.2), .26, .10, 'f_white')
        ex, ey, ez = 2.6, -1.75, g * 5.6                    # engine
        ring = [(-2.0, .62), (-.4, .98), (1.2, 1.02), (1.6, .90)]
        for (xa, ra), (xb, rb) in zip(ring, ring[1:]):
            for k in range(14):
                a, c = 2 * math.pi * k / 14, 2 * math.pi * (k + 1) / 14
                m.quad([(ex + x, ey + math.sin(t) * r, ez + math.cos(t) * r) for x, r, t in ((xa, ra, a), (xb, rb, a), (xb, rb, c), (xa, ra, c))], [(0, 0)] * 4, 'f_blue')
        for k in range(0, 14, 2):
            a, c, d = (2 * math.pi * (k + j) / 14 for j in range(3))
            m.quad([(ex + 1.45, ey, ez), *[(ex + 1.45, ey + math.sin(t) * .92, ez + math.cos(t) * .92) for t in (d, c, a)]][::-1], [(0, 0)] * 4, 'black')
    for g in (1, -1):                                       # fin
        z = .10 * g
        p = [(-16.6, 1.3, z), (-11.2, 1.7, z), (-15.2, 7.4, z * .4), (-17.4, 7.4, z * .4)]
        m.quad(p if g > 0 else p[::-1], [(0, 0)] * 4, 'f_blue')
    m.quad([(-11.2, 1.7, .10), (-11.2, 1.7, -.10), (-15.2, 7.4, -.04), (-15.2, 7.4, .04)], [(0, 0)] * 4, 'f_white')
    m.quad([(15.35, .52, .72), (16.15, .16, .5), (16.15, .16, -.5), (15.35, .52, -.72)], [(0, 0)] * 4, 'carglass')
    return m.build()

