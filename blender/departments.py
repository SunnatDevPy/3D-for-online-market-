"""Dry shelf, till, bakery corner with its kitchen window, bread rack and the decorations (docs/namuna/05..11)."""
import math

import numpy as np

from fixtures import DEPTH, Frame, build_counter
from products import RNG, heap, rot, stack
from shoplib import area

UV = [(0, 0), (1, 0), (1, 1), (0, 1)]
OBSTACLES = []                       # x, z, width along x, length along z
FLOOR = -8.5                         # z of the back wall


class Slope(Frame):
    """A tray in frame fr that leans towards the shopper."""

    def __init__(self, fr, y, z, angle):
        super().__init__(fr.x, fr.z, fr.face)
        self.base, self.at, self.tip = fr, np.array([0, y, z]), rot(pitch=angle)
        self.rot = fr.rot @ self.tip

    def __call__(self, p):
        return self.base(self.at + self.tip @ np.array(p, float))


def fill(g, fr, row, x0, x1, tag_at, put):
    """Shares the width between the products of one row; put(sku, xa, xb) returns the pieces."""
    total, x = sum(w for _, w in row), x0
    for key, w in row:
        xe = x + (x1 - x0) * w / total
        g.add(key, fr, put(g.sku(key), x + .012, xe - .012))
        if tag_at:
            tag_at(key, (x + xe) / 2)
        x = xe


# ---------------------------------------------------------------- dry shelf behind the till
DRY = dict(x=-4.90, z=4.9, length=5.4, levels=[
    (2.02, .34, [('o_berio', 1), ('o_coop', 1), ('o_picasso', 1), ('o_veranda', 1), ('s_teryaki', .8), ('t_earl', 1.1), ('s_ketchup', 1), ('s_chili', .9), ('s_mayonez', .9), ('y_pipe', 1.2), ('y_chifferi', 1.2)]),
    (1.71, .275, [('q_mari', 1.3), ('q_banka', 1), ('q_aleks', 1.1), ('t_pekoe', 1.1), ('t_green', 1.1), ('k_kakao', .9), ('k_oro', .9), ('y_spag', .9)]),
    (1.41, .265, [('a_qirgiz', 1), ('a_tog', 1), ('l_biscoff', 1), ('j_qulupnay', 1), ('j_olcha', 1), ('j_apelsin', 1), ('c_oka', .9)]),
    (1.12, .255, [('z_qora', 1), ('z_picasso', 1), ('z_yashil', 1), ('b_pesto', 1), ('b_tomat', 1)]),
    (.84, .245, [('u_bodring', 1.2), ('u_ikra', 1.2), ('u_pomidor', 1)]),
    (.56, .245, [('u_lecho', 1), ('u_tomat', 1)])])


def build_dry(m, g):
    fr, L = Frame(DRY['x'], DRY['z'], 1), DRY['length'] / 2
    OBSTACLES.append([DRY['x'] + .02, DRY['z'], .66, DRY['length'] + .06])

    def b(lo, hi, material, skip=''):
        m.box(lo, hi, material, skip, xf=fr)

    b((-L, .14, -.29), (L, 2.10, -.275), 'black', 'zy')
    for k in range(5):                               # uprights between the sections
        x = -L + 2 * L * k / 4
        b((x - .012, 0, -.275), (x + .012, 2.12, -.245), 'black', 'zy')
    for s in (-1, 1):
        x = s * (L + .012)
        b((x - .012, 0, -.29), (x + .012, 2.04, .10), 'dark', 'y')
        b((x - .012, 0, .10), (x + .012, .50, .30), 'dark', 'yz')
    b((-L, 0, -.27), (L, .135, .285), 'black', 'yz')
    b((-L, .135, -.27), (L, .152, .30), 'dark', 'z')
    b((-L, .105, .30), (L, .156, .306), 'rail', 'z')
    for y, room, row in DRY['levels']:
        for s in range(4):
            xa, xb = -L + 2 * L * s / 4 + .004, -L + 2 * L * (s + 1) / 4 - .004
            b((xa, y - .024, -.275), (xb, y - .004, .175), 'dark', 'z')
            b((xa, y - .066, .175), (xb, y + .006, .181), 'rail', 'z')
            b((xa, y - .066, .181), (xb, y - .060, .187), 'steel', 'z')
            b((xa, y, .181), (xb, y + .006, .186), 'steel', 'z')
        fill(g, fr, row, -L + .03, L - .03, lambda key, x, y=y: g.tag(key, fr, (x, y - .030, .1885)),
             lambda s, a, e, y=y, r=room: stack(s, a, e, y - .003, r, .172))
    b((-L + .02, 2.045, .170), (L - .02, 2.049, .174), 'steel')          # wire along the top shelf
    g.add('e_dobriy', fr, stack(g.sku('e_dobriy'), -L + .02, L - .02, .153, .36, .288))
    for x in (-1.8, 0, 1.8):
        g.tag('e_dobriy', fr, (x, .118, .3085))
    area(fr((0, 3.12, 1.35)), (5.0, .16), 62, (1, .97, .93), aim=(-.80, -.62, 0))


# ---------------------------------------------------------------- till
def build_till(m, g):
    X, Z = -2.45, 4.9
    OBSTACLES.append([X, Z, 1.02, 3.66])
    b = m.box
    for s in (-1, 1):
        z0, z1 = Z + s * .905 - .895, Z + s * .905 + .895
        for a, e in ((z0 + .04, z0 + .40), (z1 - .40, z1 - .04)):
            b((X - .36, .03, a), (X + .36, .66, e), 'charcoal', 'Y')
            b((X - .33, .0, a + .03), (X + .33, .03, e - .03), 'black', 'yY')
        b((X + .20, .10, z0 + .40), (X + .235, .66, z1 - .40), 'charcoal', 'zZY')
        # ribbed black bumper with the silver strips
        for y0, y1, o, mt in ((.66, .690, .41, 'charcoal'), (.690, .722, .455, 'silver'), (.722, .752, .450, 'black'),
                              (.755, .785, .455, 'black'), (.788, .818, .455, 'black'), (.82, .862, .440, 'silver')):
            e = .004
            m.loft(X, (z0 + z1) / 2, o, (z1 - z0) / 2 - .45 + o, .07, [(-e, y0), (0, y0 + e), (0, y1 - e), (-e, y1)], mt, cap=True)
        m.loft(X, (z0 + z1) / 2, .395, (z1 - z0) / 2 - .055, .04, [(0, .862), (-.001, .8645)], 'dark', cap=True)

    def put(x, z, y, lo, hi, material, skip=''):
        b((x + lo[0], y + lo[1], z + lo[2]), (x + hi[0], y + hi[1], z + hi[2]), material, skip)

    top = .8645
    # laptop of the second till, its back to the shopper
    put(X - .05, Z + 1.12, top, (-.12, 0, -.17), (.12, .016, .17), 'black', 'y')
    lid = [(X + .075, top + .016, Z + 1.29), (X + .075, top + .016, Z + .95), (X + .155, top + .235, Z + .95), (X + .155, top + .235, Z + 1.29)]
    m.quad(lid, UV, 'black')
    m.quad([(x - .006, y, z) for x, y, z in lid[::-1]], UV, 'black')
    # barcode scanner on a stand
    put(X + .16, Z + .60, top, (-.045, 0, -.045), (.045, .05, .045), 'black', 'y')
    put(X + .155, Z + .60, top, (-.03, .05, -.03), (.03, .10, .03), 'black', 'yY')
    put(X + .17, Z + .60, top, (-.05, .10, -.045), (.05, .17, .045), 'black')
    put(X + .17, Z + .60, top, (.05, .115, -.03), (.052, .155, .03), 'redlamp', 'x')
    # OKA stand with mints and lip balm
    sx, sz = X + .20, Z + 1.55
    put(sx, sz, top, (-.10, 0, -.15), (.10, .012, .15), 'white', 'y')
    for k, y in enumerate((.012, .14, .27)):
        put(sx - .03 * k, sz, top, (-.07, y, -.15), (.07, y + .006, .15), 'white')
        put(sx - .03 * k, sz, top, (.064, y, -.15), (.07, y + .045, .15), 'navy')
        for i in range(6):
            put(sx - .03 * k, sz, top, (-.05, y + .006, -.135 + .046 * i), (.055, y + .075 + .006 * (i % 3), -.100 + .046 * i), ('mint', 'white', 'redboard')[(i + k) % 3], 'y')
    put(sx - .13, sz, top, (-.004, .0, -.15), (.0, .56, .15), 'navy')
    # trays of eggs tied with blue cord
    fr = Frame(0, 0, 1)
    s = g.sku('e_oddiy')
    for x, z, n in ((-2.26, 2.80, 10), (-2.60, 2.78, 7)):
        h = .0445
        inst = [((-z + float(RNG.uniform(-.006, .006)), .031 + h * k, x + float(RNG.uniform(-.006, .006))), rot(yaw=float(RNG.uniform(-.03, .03)))) for k in range(n)]
        g.add('e_oddiy', fr, inst, face=0)
        t = .031 + h * (n - 1) + s['dims'][1] / 2
        OBSTACLES.append([x, z, .33, .33])
        for lo, hi in (((x - .004, t, z - .158), (x + .004, t + .004, z + .158)), ((x - .158, t, z - .004), (x + .158, t + .004, z + .004)),
                       ((x - .004, 0, z - .162), (x + .004, t + .004, z - .158)), ((x + .158, 0, z - .004), (x + .162, t + .004, z + .004))):
            b(lo, hi, 'cord')
    g.tag('e_oddiy', fr, (-2.80, .30, -2.26 + .1655))


# ---------------------------------------------------------------- bakery corner
KX0, KX1, KZ = -3.25, 2.62, -11.1    # kitchen behind the window
SILL, HEAD = 1.12, 2.26


def build_back_wall(w, t, glass, wall_l, wall_r, z0, ceil):
    """Back wall with the kitchen window, and the kitchen itself. w: walls, t: lamps."""
    def wall(xa, xb, ya, yb, material, z=z0):
        w.quad([(xa, ya, z), (xb, ya, z), (xb, yb, z), (xa, yb, z)], [(xa / 2.4, ya / 2.4), (xb / 2.4, ya / 2.4), (xb / 2.4, yb / 2.4), (xa / 2.4, yb / 2.4)], material)

    D1, M = -1.80, .55               # double door from KX0 to D1, then the window with a post at M
    for a, e in ((wall_l, -4.6), (-4.6, KX0)):
        wall(a, e, 0, ceil, 'subway')
    wall(KX1, wall_r, 0, ceil, 'concrete')
    for a, e in ((KX0, -1.1), (-1.1, 1.0), (1.0, KX1)):
        wall(a, e, HEAD, ceil, 'charcoal')
    for a, e in ((D1, .6), (.6, KX1)):
        wall(a, e, 0, SILL, 'tile')
    w.box((KX1, 0, z0), (KX1 + .02, ceil, z0 + .012), 'black', 'zyY')
    w.box((KX0 - .02, 0, z0), (KX0, ceil, z0 + .012), 'black', 'zyY')
    f = .035                         # frames
    w.box((KX0, HEAD - .07, z0 - .05), (KX1, HEAD, z0 + .03), 'black', 'xX')
    w.box((D1, SILL - .05, z0 - .05), (KX1, SILL, z0 + .03), 'black', 'xX')
    for x in (KX0 + f, D1, M, KX1 - f):
        w.box((x - f, 0 if x <= D1 else SILL, z0 - .05), (x + f, HEAD - .07, z0 + .03), 'black', 'yY')
    mid = (KX0 + f + D1) / 2
    for xa, xb in ((KX0 + 2 * f, mid - .004), (mid + .004, D1 - f)):      # door leaves
        for lo, hi in (((xa, .02, z0 - .02), (xa + .075, HEAD - .08, z0 + .02)), ((xb - .075, .02, z0 - .02), (xb, HEAD - .08, z0 + .02)),
                       ((xa + .075, .02, z0 - .02), (xb - .075, .16, z0 + .02)), ((xa + .075, HEAD - .16, z0 - .02), (xb - .075, HEAD - .08, z0 + .02))):
            w.box(lo, hi, 'black')
    w.box((mid + .03, .98, z0 + .02), (mid + .05, 1.18, z0 + .05), 'steel')

    def pane(xa, xb, ya, yb):
        p = [(xa, ya, z0 + .003), (xb, ya, z0 + .003), (xb, yb, z0 + .003), (xa, yb, z0 + .003)]
        glass.quad(p, UV, 'white')
    pane(KX0 + f, D1, .1, HEAD - .07)
    pane(D1 + f, M - f, SILL, HEAD - .07)
    pane(M + f, KX1 - f, SILL, HEAD - .07)

    # ---- kitchen
    def room(p, material):
        ax = 0 if abs(p[0][0] - p[1][0]) > .01 else 2
        ay = 1 if abs(p[0][1] - p[2][1]) > .01 else 2
        w.quad(p, [(q[ax] / 2.4, q[ay] / 2.4) for q in p], material)
    z1 = z0 - .05
    room([(KX0, 0, z1), (KX1, 0, z1), (KX1, 0, KZ), (KX0, 0, KZ)], 'steel')
    room([(KX0, 2.9, KZ), (KX1, 2.9, KZ), (KX1, 2.9, z1), (KX0, 2.9, z1)], 'black')
    for ya, yb, mt in ((0, .95, 'tile'), (.95, 1.70, 'ornament'), (1.70, 2.9, 'tile')):
        room([(KX0, ya, KZ), (KX1, ya, KZ), (KX1, yb, KZ), (KX0, yb, KZ)], mt)
        room([(KX0, ya, z1), (KX0, ya, KZ), (KX0, yb, KZ), (KX0, yb, z1)], mt)
        room([(KX1, ya, KZ), (KX1, ya, z1), (KX1, yb, z1), (KX1, yb, KZ)], mt)
    # hood with the oven under it, work table with dough, shelf with pots
    w.box((-2.9, 1.95, KZ), (-1.3, 2.25, KZ + 1.0), 'steel', 'z')
    w.box((-2.5, 2.25, KZ), (-1.7, 2.9, KZ + .7), 'steel', 'zyY')
    w.box((-2.8, 0, KZ), (-1.4, .92, KZ + .85), 'dark', 'zy')
    w.box((-2.6, .25, KZ + .85), (-1.6, .75, KZ + .87), 'black', 'z')
    w.box((-2.5, .80, KZ + .85), (-1.7, .83, KZ + .90), 'steel', 'z')
    w.box((-.9, .86, -9.75), (2.3, .90, -9.0), 'steel')
    for x in (-.8, .75, 2.2):
        for z in (-9.68, -9.07):
            w.box((x - .02, 0, z - .02), (x + .02, .86, z + .02), 'steel', 'yY')
    for i in range(6):
        x = -.6 + .34 * i
        w.box((x - .09, .90, -9.5), (x + .09, .94, -9.32), 'cream', 'y')
    w.box((1.75, .90, -9.6), (2.2, 1.16, -9.2), 'snow', 'y')
    w.box((0, 1.9, KZ), (2.5, 1.93, KZ + .3), 'steel', 'z')
    for i, (r, h) in enumerate(((.10, .2), (.12, .16), (.08, .24), (.11, .2), (.10, .15))):
        x = .25 + .48 * i
        w.box((x - r, 1.93, KZ + .04), (x + r, 1.93 + h, KZ + .04 + 1.7 * r), 'steel', 'y')
    for xa, z in ((-.9, -9.3), (.8, -9.3), (-2.4, -9.9)):
        t.box((xa, 2.86, z - .02), (xa + 1.5, 2.885, z + .02), 'led', 'Y')
        area((xa + .75, 2.84, z), (1.5, .06), 48, (.93, .97, 1.0))
    t.box((-1.3, 3.02, -7.62), (1.7, 3.05, -7.58), 'led', 'Y')            # bar lamps over the counter
    t.box((-1.3, 3.05, -7.625), (1.7, 3.075, -7.575), 'black', 'y')
    area((.2, 3.0, -7.6), (3.0, .06), 70, (1, .92, .80))


def build_bakery(m, glass, g):
    Z0 = FLOOR
    back = Frame(0, Z0, 2)
    # ---- window sill with leaning breads
    m.box((-1.76, SILL, Z0 + .03), (KX1 - .03, SILL + .012, Z0 + .22), 'pine', 'z')
    m.box((-1.76, SILL - .03, Z0 + .20), (KX1 - .03, SILL + .045, Z0 + .22), 'pine')
    row = [('n_patir', 1.5), ('n_yopilgan', 1.2), ('n_goshtli', 1.1), ('n_yongoq', .7)]

    def lean(s, xa, xb):
        r, h = s['dims']
        out, x, k = [], xa + r, 0
        while x + r * .6 < xb:
            a = 1.24 + float(RNG.uniform(-.05, .05))
            out.append(((x, SILL + .014 + r * math.sin(a) + h * .5 * math.cos(a), .045 + r * math.cos(a) + h * .6 + .02 * (k % 2)),
                        rot(pitch=a) @ rot(yaw=float(RNG.uniform(-3, 3)))))
            x += r * 1.75
            k += 1
        return out
    fill(g, back, row, -1.72, 1.55, lambda key, x: g.tag(key, back, (x, SILL + .008, .2225)), lean)
    # ---- magnetic rail with knives, work top with cutting boards
    m.box((.35, SILL - .115, Z0), (1.35, SILL - .075, Z0 + .018), 'steel', 'z')
    for i, (wd, ln, hd) in enumerate(((.075, .17, 'steel'), (.075, .17, 'steel'), (.028, .20, 'navy'), (.034, .22, 'navy'), (.026, .18, 'navy'), (.030, .14, 'navy'), (.05, .15, 'black'))):
        x = .43 + .135 * i
        m.box((x - wd / 2, SILL - .10 - ln * .55, Z0 + .018), (x + wd / 2, SILL - .06, Z0 + .021), 'steel', 'z')
        m.box((x - .012, SILL - .06, Z0 + .014), (x + .012, SILL - .002, Z0 + .030), hd)
    m.box((-1.76, 0, Z0), (KX1 - .03, .86, Z0 + .32), 'charcoal', 'zy')
    m.box((-1.78, .86, Z0), (KX1 - .01, .89, Z0 + .34), 'dark', 'zy')
    for x, w, mt in ((-1.1, .50, 'redboard'), (-.55, .32, 'greenboard'), (.75, .50, 'blueboard')):
        m.box((x - w / 2, .89, Z0 + .03), (x + w / 2, .906, Z0 + .31), mt, 'y')
    OBSTACLES.append([.42, Z0 + .17, 4.4, .40])
    # ---- cooled counter
    c = dict(name='non', frame=Frame(-.20, -7.25, 2), length=3.0, meat=True, plan=[
        [('p_pitsa', 1.2), ('p_blin_g', .9), ('p_blin_t', .9)], [('g_sur', 1.3), ('f_yogli', 1.3)]])
    build_counter(m, glass, g, c)
    OBSTACLES.append([-.20, -7.22, 3.04, 1.16])
    build_cabinet(m, glass, g)
    build_rack(m, g)


def build_cabinet(m, glass, g):
    """Tall glass case with wicker baskets full of pastry."""
    fr, W, D = Frame(1.92, -7.25, 2), .52, .44
    OBSTACLES.append([fr.x, fr.z, 2 * W + .02, 2 * D + .04])

    def b(lo, hi, material, skip=''):
        m.box(lo, hi, material, skip, xf=fr)
    b((-W + .02, 0, -D + .02), (W - .02, .66, D - .02), 'taupe', 'y')
    b((-W, .66, -D), (W, .70, D), 'taupe')
    T, e = 2.06, .004
    for x0, z0, x1, z1 in ((-W, D, W, D), (W, D, W, -D), (W, -D, -W, -D), (-W, -D, -W, D)):
        glass.quad([fr(p) for p in ((x0, .70, z0), (x1, .70, z1), (x1, T, z1), (x0, T, z0))], UV, 'white')
    for x in (-W, W):                                   # polished green edges
        for z in (-D, D):
            b((x - e, .70, z - e), (x + e, T, z + e), 'greenglass', 'yY')
        b((x - e, T - .008, -D), (x + e, T, D), 'greenglass', 'zZ')
        b((x - e, .70, -D), (x + e, .708, D), 'greenglass', 'zZ')
    for z in (-D, D):
        b((-W, T - .008, z - e), (W, T, z + e), 'greenglass', 'xX')
        b((-W, .70, z - e), (W, .708, z + e), 'greenglass', 'xX')
    for x in (-.45, .45):
        for z in (-.34, .34):
            b((x - .014, .70, z - .014), (x + .014, 1.90, z + .014), 'brass', 'yY')
    rows = [(.735, ['p_tovuq', 'p_kartoshka']), (1.03, ['p_somsa', 'p_qovoq']), (1.32, ['p_belyash', 'p_limonnik']), (1.62, ['p_bulochka', 'p_ponchik'])]
    for j, (y, keys) in enumerate(rows):
        b((-.45, y - .022, -.34), (.45, y - .004, .34), 'steel')
        b((-.45, y - .030, .34), (.45, y, .352), 'brass')
        top = y + .29 if j < 3 else 1.90
        b((-.44, top - .044, .30), (.44, top - .036, .32), 'steel')
        area(fr((0, top - .05, .26)), (.84, .03), 4.6, (1, .83, .58), aim=tuple(fr.rot @ np.array([0, -1, -.45])))
        for s, key in zip((-1, 1), keys):
            cx, hw, hd, h, o, zc = s * .222, .185, .27, .075, .025, .02
            for a, c in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
                lo = [(cx + q[0] * hw, y, zc + q[1] * hd) for q in (a, c)]
                hi = [(cx + q[0] * (hw + o), y + h, zc + q[1] * (hd + o)) for q in (c, a)]
                ln = 2 * (hw if a[1] == c[1] else hd) / 2.4
                uv = [(0, 0), (ln, 0), (ln, h / 2.4), (0, h / 2.4)]
                m.quad([fr(q) for q in (*lo, *hi)], uv, 'wicker')
                m.quad([fr((q[0] * .985 + cx * .015, q[1] + .002, (q[2] - zc) * .985 + zc)) for q in (lo[1], lo[0], hi[1], hi[0])], uv, 'wicker')
            b((cx - hw, y, zc - hd), (cx + hw, y + .004, zc + hd), 'cream', 'yxXzZ')
            r0, r1, z0, z1 = cx - hw - o, cx + hw + o, zc - hd - o, zc + hd + o      # thick rim
            for lo, hi in (((r0 - .006, y + h - .010, z0), (r0 + .008, y + h + .008, z1)), ((r1 - .008, y + h - .010, z0), (r1 + .006, y + h + .008, z1)),
                           ((r0, y + h - .010, z1 - .008), (r1, y + h + .008, z1 + .006)), ((r0, y + h - .010, z0 - .006), (r1, y + h + .008, z0 + .008))):
                b(lo, hi, 'wicker')
            g.add(key, fr, heap(g.sku(key), cx - hw, cx + hw, y + .004, zc - hd, zc + hd, 4))
            g.tag(key, fr, (cx, y - .004, .3535))


def build_rack(m, g):
    """Black frame with three leaning pine trays of bread, beside the kitchen window."""
    L, D = .74, .26
    fr = Frame(3.41, FLOOR + D + .01, 2)
    OBSTACLES.append([fr.x, fr.z, 2 * L + .04, 2 * D + .04])

    def b(lo, hi, material, skip='', f=fr):
        m.box(lo, hi, material, skip, xf=f)
    for x in (-L, L):
        for z in (-D + .015, D - .015):
            b((x - .015, 0, z - .015), (x + .015, 2.05, z + .015), 'black', 'y')
    for y in (.12, .52, .98, 1.42, 2.02):
        for z in (-D, D - .03):
            b((-L, y, z), (L, y + .03, z + .03), 'black', 'xX')
        for x in (-L, L):
            b((x - .015, y, -D + .03), (x + .015, y + .03, D - .03), 'black', 'zZ')
    b((-L, 2.05, -D), (L, 2.07, D), 'wood')
    b((-L, .15, -D), (L, .17, D), 'wood')
    b((-L, .17, -D), (L, .52, -D + .015), 'wood', 'z')
    def loaves(s, a, e):             # two lines deep where they fit, piled two high
        length = s['dims'][2]
        out = stack(s, a, e, .002, 4.2 * s['dims'][1], .205, True)
        return out + (stack(s, a, e, .002, 4.2 * s['dims'][1], .200 - length, True) if length < .205 else [])
    trays = [(1.56, [('n_qora', 1), ('n_borodin', 1), ('n_rjanoy', 1), ('n_diabet', 1)]),
             (1.12, [('n_gamburger', 1.5), ('n_hotdog', 1.5), ('n_baton', 1.1), ('n_harrys', 1)]),
             (.67, [('n_prezident', 1), ('n_tartin', 1.15), ('n_tosterniy', 1), ('n_toster', 1)])]
    for y, row in trays:
        t = Slope(fr, y, 0, .36)
        b((-L + .025, -.012, -.24), (L - .025, 0, .235), 'pine', f=t)
        b((-L + .025, 0, .222), (L - .025, .085, .235), 'pine', 'y', f=t)
        b((-L + .025, 0, -.24), (L - .025, .16, -.228), 'pine', 'y', f=t)
        for x in (-L + .025, L - .037):
            b((x, 0, -.228), (x + .012, .10, .222), 'pine', 'yzZ', f=t)
        lip = t((0, .045, .2365))
        fill(g, t, row, -L + .05, L - .05, lambda key, x, lip=lip: g.tag(key, fr, (x, lip[1], lip[2] - fr.z + .024)),
             loaves)
    g.add('x_komir', fr, [((x, .17 + .15, -.02), rot(yaw=float(RNG.uniform(-.1, .1)), pitch=-.10)) for x in (-.52, -.18, .16, .50)])
    area((3.4, 3.1, -6.9), (1.2, .14), 34, (1, .95, .88), aim=(0, -.80, -.62))


# ---------------------------------------------------------------- decorations
def build_decor(m, g, cases):
    by = {c['name']: c for c in cases}
    sir, osma = by['sir'], by['osma']
    fr, half = sir['frame'], sir['length'] / 2
    for y, z in ((2.315, .20), (1.515, .272), (1.195, .272)):
        n = 3
        for i in range(n):
            x = -half + sir['length'] * (i + .5) / n
            g.add('x_ivy', fr, [((x, y + (.03 if y < 2 else 0), z), rot())])
    # dried peppers, horse sausage and salami over the cold room
    fr, half, z = osma['frame'], osma['length'] / 2, DEPTH + .055
    for a, e in ((-half + .05, -1.05), (1.05, half - .05)):
        m.box((a, 3.12, z - .006), (e, 3.132, z + .006), 'steel', xf=fr)
        n = 6
        for i in range(n):
            x = a + (e - a) * (i + .5) / n
            key = ('x_chili', 'x_qazi', 'x_chili', 'x_kolbasa', 'x_chili', 'x_kolbasa')[i]
            g.add(key, fr, [((x, 3.12, z), rot(yaw=float(RNG.uniform(0, 6))))])
    # charcoal at the foot of the meat counter
    fr = Frame(-3.85, -5.75, 1)
    g.add('x_komir', fr, [((-2.1 + .36 * i, .15, .515), rot(yaw=float(RNG.uniform(-.12, .12)), pitch=-.06)) for i in range(12) if i % 5 != 4], face=2)
