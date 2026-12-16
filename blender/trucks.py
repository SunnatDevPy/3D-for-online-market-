"""The bus and the lorries (they look to +x, the origin is on the road under the middle). Cabs and the bus body are smooth
skins like those of the cars; boxes, beds and frames are plain parts."""
import math

import bpy
import numpy as np

from city import tube
from shoplib import Mesh, link, select, to_bl
from skin import Skin, ring

BIG = dict(
    furgon=dict(L=6.7, W=1.08, wheel=.42, tyre=.26, axles=(-2.0, 2.25)),
    samosval=dict(L=7.4, W=1.16, wheel=.48, tyre=.30, axles=(-2.5, -1.35, 2.45)),
    avtobus=dict(L=10.6, W=1.24, wheel=.47, tyre=.28, axles=(-2.9, 3.1)))


def ease(v):
    return min(max(v, 0.0), 1.0)


def hull(x0, x1, w, lo, hi, top=.16, low=.06, edge=.07, bow=(.12, .03), lean=((0, 0), (1, 0)), tumble=.03):
    """A long body with round edges. bow: how far the middle of the front and of the back stands out; lean: (height, how far the front lies back)."""
    arc = lambda cz, cy, r, a0, a1, n: [(cz + r * math.cos(t), cy + r * math.sin(t)) for t in np.radians(np.linspace(a0, a1, n))]  # noqa: E731
    half = [(0, lo), *arc(w - low, lo + low, low, -90, 0, 4), *[(w, y) for y in np.linspace(lo + low, hi - top, 7)[1:-1]], *arc(w - top, hi - top, top, 0, 90, 8), (w * .45, hi + .012), (0, hi + .020)]
    half = np.array([(z * (1 - tumble * ease((y - lo - .9) / (hi - lo - .9)) ** 1.5), y) for z, y in half])
    k, cy, hh = len(half), (lo + hi) / 2, (hi - lo) / 2
    ly, lx = np.array(lean, float).T

    def place(x, y, z):
        f, b = ease((x - x1 + .7) / .7), ease((x0 + .5 - x) / .5)
        u = (abs(z) / w) ** 2.6
        return np.array([x - f ** 1.6 * (bow[0] * u + np.interp(y, ly, lx)) + b ** 1.6 * bow[1] * u, y, z])
    ends = [(edge * (1 - math.sin(a)), edge * (1 - math.cos(a))) for a in np.radians([90, 64, 38, 16])]      # from the tip, how much smaller
    run = [*np.linspace(x0 + edge, x0 + .5, 5), *np.linspace(x0 + .5, x1 - .7, max(2, round((x1 - x0 - 1.2) / .3) + 1))[1:-1], *np.linspace(x1 - .7, x1 - edge, 8)]
    xs = [*[(x0 + d, i) for d, i in ends], *[(x, 0) for x in run], *[(x1 - d, i) for d, i in ends[::-1]]]
    rows = [(x, np.stack([half[:, 0] * (1 - i / w), cy + (half[:, 1] - cy) * (1 - i / hh)], 1)) for x, i in xs]
    v, f, m = [], [], 2 * k - 2
    for x, h in rows:
        p = [place(x, y, z) for z, y in h]
        v += [*p, *[q * (1, 1, -1) for q in p[1:-1]]]
    rim = [*range(k), *range(m - 1, k - 1, -1)]
    for i in range(len(xs) - 1):
        for a, b in zip(rim, rim[1:] + rim[:1]):
            f.append((i * m + a, i * m + b, (i + 1) * m + b, (i + 1) * m + a))
    cols = 12
    for at, (x, h) in ((0, rows[0]), (len(xs) - 1, rows[-1])):
        lines = []
        for j in range(k):
            if j in (0, k - 1):
                lines.append([at * m + j] * (cols + 1))
                continue
            row = [at * m + j]
            for c in range(1, cols):
                row.append(len(v))
                v.append(place(x, h[j][1], h[j][0] * (1 - 2 * c / cols)))
            lines.append([*row, at * m + k + j - 1])
        for a, b in zip(lines, lines[1:]):
            for c in range(cols):
                q = list(dict.fromkeys((a[c], a[c + 1], b[c + 1], b[c])))
                if len(q) > 2:
                    f.append(tuple(q))
    s = Skin(v, f, ['paint'])
    s.least = 300
    return s


def prism(pts, z0, z1):
    """A block with an outline in x and y, to cut with."""
    n = len(pts)
    me = bpy.data.meshes.new('hole')
    me.from_pydata(to_bl(np.array([(x, y, z) for z in (z0, z1) for x, y in pts])).tolist(), [], [tuple(range(n)), tuple(range(n, 2 * n))[::-1], *[(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]])
    c = link(bpy.data.objects.new('hole', me))
    select(c)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return c


def arches(s, axles, w, gap=.06):
    r, deep = s['wheel'] + gap, s['tyre'] + .12
    return [prism(ring((ax, s['wheel'] + .01), r, 48), *sorted((g * (w - deep), g * (w + .4)))) for ax in axles for g in (1, -1)]


def mouth(x, deep, y0, y1, z):
    """A block for a grille or an air intake in the front."""
    return prism([(x - deep, y0), (x + .3, y0), (x + .3, y1), (x - deep, y1)], -z, z)


def mirrors(m, x, y, w, h=.42):
    for g in (1, -1):
        for dy in (.02, -h + .06):
            tube(m, (x - .12, y + dy, g * (w - .03)), (x + .05, y + dy, g * (w + .15)), .012, 'black', 6)
        za, zb = sorted((g * (w + .07), g * (w + .25)))
        m.box((x, y - h, za), (x + .09, y + .08, zb), 'black', r=.035)


def plate(m, x, y, d, z=0):
    a, b = sorted((x - d * .03, x + d * .016))
    m.box((a, y, z - .26), (b, y + .112, z + .26), 'white', r=.003)


def bus(m, s):
    e, w, lo, hi = s['L'] / 2, s['W'], .30, 2.98
    k = hull(-e, e, w, lo, hi, .20, .05, .08, (.20, .05), ((1.0, 0), (2.98, .20)), .02)
    k.cut([*arches(s, s['axles'], w), mouth(e, .20, .50, .62, .62)])
    k.open()
    k.reach = e - .55
    # one dark band of glass with thin posts; the doors are on the side of the pavement only
    k.paint('side', [(-e + .22, 1.18), (e - .62, 1.18), (e - .70, 2.46), (-e + .22, 2.46)], 'carglass')
    for x in np.linspace(-e + .22, e - .62, 9)[1:-1]:
        k.line('side', [(x, 1.18), (x, 2.46)], .035, 'black')
    for x0, x1 in ((e - 1.86, e - .66), (-.60, .70)):
        k.paint('side', [(x0, lo + .10), (x1, lo + .10), (x1, 2.50), (x0, 2.50)], 'black', half=1)
        c = (x0 + x1) / 2
        for a, b in ((x0 + .05, c - .025), (c + .025, x1 - .05)):
            k.paint('side', [(a, lo + .20), (b, lo + .20), (b, 2.42), (a, 2.42)], 'carglass', half=1)
        for g in (-.05, .05):                     # handles
            tube(m, (c + g, 1.05, w + .02), (c + g, 1.55, w + .02), .012, 'rim', 6)
    k.paint('side', [(-e + .06, 1.02), (e - .30, 1.02), (e - .30, 1.08), (-e + .06, 1.08)], 'white')
    k.paint('side', [(-e, .28), (e, .28), (e, .40), (-e, .40)], 'black', least=.02)
    k.paint('front', [(-1.3, 1.02), (1.3, 1.02), (1.3, 2.80), (-1.3, 2.80)], 'carglass', twin=False, least=.10)
    k.paint('front', [(-.82, 2.48), (.82, 2.48), (.82, 2.74), (-.82, 2.74)], 'signal', twin=False)
    k.paint('front', [(-1.3, .28), (1.3, .28), (1.3, .46), (-1.3, .46)], 'black', twin=False, least=.04)
    k.paint('front', [(.66, .58), (1.10, .62), (1.12, .84), (.74, .78)], 'carglass')
    k.line('front', [(.70, .765), (1.11, .825)], .022, 'led')
    for z in (.82, .98):
        k.paint('front', ring((z, .695), .050), 'lamp')
    k.paint('rear', [(-1.02, 1.50), (1.02, 1.50), (1.0, 2.50), (-1.0, 2.50)], 'carglass', twin=False)
    k.paint('rear', [(.92, .72), (1.12, .72), (1.12, 1.34), (.92, 1.34)], 'tail', least=.04)
    for y in (.82, 1.03, 1.24):
        k.paint('rear', ring((1.015, y), .060), 'tailled', least=.04)
    for i in range(5):                            # air for the engine
        k.line('rear', [(-.66, .80 + .07 * i), (.66, .80 + .07 * i)], .030, 'black', twin=False)
    k.paint('rear', [(-1.3, .28), (1.3, .28), (1.3, .46), (-1.3, .46)], 'black', twin=False, least=.04)
    m.box((-3.6, hi - .03, -.82), (-1.2, hi + .20, .82), 'white', r=.08)
    m.box((.8, hi - .03, -.74), (2.6, hi + .15, .74), 'white', r=.07)
    for g in (1, -1):                             # wipers
        tube(m, (e + .012, 1.10, g * .10), (e - .058, 1.62, g * .56), .010, 'black', 6)
    mirrors(m, e - .06, 2.36, w - .06)
    plate(m, e + .005, .48, 1)
    plate(m, -e - .002, .52, -1)
    return [k]


def cab(m, s, x0, x1, w, lo, hi):
    """A cab over the engine."""
    belt = lo + (hi - lo) * .50
    k = hull(x0, x1, w, lo, hi, .17, .05, .07, (.16, .01), ((belt - .12, 0), (hi, .24)), .05)
    k.cut([*arches(s, s['axles'][-1:], w), mouth(x1, .16, lo + .42, belt - .20, .62)])
    k.open()
    k.reach = x1 - .34
    a = s['axles'][-1]
    k.paint('front', [(-2, belt), (2, belt), (2, hi - .20), (-2, hi - .20)], 'carglass', twin=False, least=.25)
    k.paint('side', [(x0 + .36, belt), (x1 - .40, belt), (x1 - .56, hi - .25), (x0 + .36, hi - .25)], 'carglass')
    k.paint('side', [(x0 + .36, belt - .025), (x1 - .38, belt - .025), (x1 - .38, belt), (x0 + .36, belt)], 'black')
    k.line('side', [(x0 + .26, hi - .16), (x0 + .26, lo + .10)], .012, 'black')
    k.line('side', [(x0 + .26, hi - .16), (x1 - .58, hi - .16), (x1 - .34, belt - .05), (x1 - .34, belt - .35)], .012, 'black')
    k.line('side', [(x0 + .36, belt - .12), (x0 + .56, belt - .12)], .040, 'black')
    r = s['wheel'] + .06
    t = np.linspace(-.1, math.pi + .1, 22)
    k.paint('side', [*[(a + math.cos(q) * (r + .07), s['wheel'] + math.sin(q) * (r + .07)) for q in t], *[(a + math.cos(q) * (r - .05), s['wheel'] + math.sin(q) * (r - .05)) for q in t[::-1]]], 'black', least=.05)
    k.paint('front', [(-2, 0), (2, 0), (2, lo + .28), (-2, lo + .28)], 'black', twin=False, least=.04)
    k.paint('front', [(w - .46, lo + .08), (w - .09, lo + .10), (w - .09, lo + .25), (w - .44, lo + .23)], 'carglass', least=.04)
    k.line('front', [(w - .44, lo + .218), (w - .10, lo + .238)], .018, 'led', least=.04)
    for z in (w - .34, w - .20):
        k.paint('front', ring((z, lo + .155), .045), 'lamp', least=.04)
    n = 5
    for i in range(n):
        y = lo + .44 + (belt - .64 - lo) * (i + .5) / n
        m.box((x1 - .13, y - .014, -.60), (x1 - .055, y + .014, .60), 'black' if i % 2 else 'rim', r=.005)
    for g in (1, -1):                             # wipers and the step
        tube(m, (x1 + .010, belt + .03, g * .08), (x1 - .065, belt + .42, g * .50), .009, 'black', 6)
    mirrors(m, x1 - .20, hi - .34, w, .46)
    plate(m, x1 + .002, lo + .09, 1)
    return k


def chassis(m, s, cab0, low):
    e, w = s['L'] / 2, s['W']
    b = m.box
    for g in (1, -1):                             # two girders, crossbars, tank, guards, mudflaps, lamps
        za, zb = sorted((g * .34, g * .44))
        b((-e + .12, low, za), (cab0 + .5, low + .20, zb), 'black', r=.01)
        za, zb = sorted((g * (w - .46), g * (w - .08)))
        b((-.30, .46, za), (.80, .88, zb), 'black' if g < 0 else 'rim', r=.07)
        for y in (.50, .72):
            za, zb = sorted((g * (w - .10), g * (w - .07)))
            x0, x1 = (-.95, -.36) if len(s['axles']) == 2 else (-.70, -.36)
            b((x0, y, za), (x1, y + .10, zb), 'black', r=.01)
        za, zb = sorted((g * (w - .36), g * (w - .03)))
        b((s['axles'][0] - s['wheel'] - .14, .20, za), (s['axles'][0] - s['wheel'] - .125, .86, zb), 'black', r=0)
        za, zb = sorted((g * (w - .42), g * (w - .06)))
        b((-e + .00, .72, za), (-e + .05, .86, zb), 'tail', r=.012)
        za, zb = sorted((g * (w - .24), g * (w - .12)))
        b((-e - .006, .76, za), (-e + .01, .82, zb), 'tailled', r=.004)
        tube(m, (-e + .10, .78, g * .39), (-e + .35, low + .06, g * .39), .03, 'black', 6)
    for x in (-e + .9, -.2):
        b((x, low + .04, -.36), (x + .10, low + .16, .36), 'black', r=.01)
    b((-e + .04, .70, -w + .05), (-e + .11, .88, w - .05), 'black', r=.012)
    b((-e + .05, .48, -w + .14), (-e + .11, .58, w - .14), 'black', r=.012)
    plate(m, -e + .035, .73, -1)
    for ax in s['axles'][:-1]:
        tube(m, (ax, s['wheel'], -w + .2), (ax, s['wheel'], w - .2), .075, 'black', 10)


def furgon(m, s):
    e, w = s['L'] / 2, s['W']
    cab0, hi = e - 1.78, 2.40
    k = cab(m, s, cab0, e, w - .04, .44, hi)
    chassis(m, s, cab0, .72)
    b = m.box
    x0, x1, y0, y1 = -e, cab0 - .12, .98, 3.12
    b((x0, y0, -w), (x1, y1, w), 'white', r=.05)
    for g in (1, -1):
        z = g * (w + .006)
        p = [(x0 + .10, y0 + .14, z), (x1 - .10, y0 + .14, z), (x1 - .10, y1 - .12, z), (x0 + .10, y1 - .12, z)]
        m.quad(p if g > 0 else p[::-1], [(0, 0), (1, 0), (1, 1), (0, 1)] if g > 0 else [(1, 1), (0, 1), (0, 0), (1, 0)], 'livery')
        za, zb = sorted((g * (w - .02), g * (w + .012)))
        b((x0 + .02, y0 - .02, za), (x1 - .02, y0 + .07, zb), 'rim', r=.006)            # rails along the box
        za, zb = sorted((g * .10, g * .13))                                              # bars of the doors
        b((x0 - .035, y0 + .06, za), (x0 - .006, y1 - .08, zb), 'rim', r=.006)
        za, zb = sorted((g * (w - .16), g * (w - .13)))
        b((x0 - .030, y0 + .06, za), (x0 - .006, y1 - .08, zb), 'rim', r=.006)
        za, zb = sorted((g * (w - .14), g * (w - .04)))
        b((x0 - .010, y1 - .12, za), (x0 + .01, y1 - .06, zb), 'tail', r=.004)
    b((x0 - .008, y0 + .03, -.008), (x0 + .01, y1 - .04, .008), 'black', r=0)
    # the hood on the cab leads the air over the box
    xs = np.linspace(0, 1, 9)
    line = [(x1 + .08 + (e - .62 - x1 - .08) * u, hi + .02 + (y1 - hi - .10) * (1 - u ** 2.2)) for u in xs]
    z0, z1 = w - .16, w - .30
    for (xa, ya), (xb, yb), ua, ub in zip(line, line[1:], xs, xs[1:]):
        za, zb = z0 + (z1 - z0) * ua, z0 + (z1 - z0) * ub
        d = np.array([yb - ya, -(xb - xa)]) / math.hypot(xb - xa, yb - ya) * -1
        m.n[len(m.f)] = ((d[0], d[1], 0),) * 4
        m.quad([(xa, ya, za), (xb, yb, zb), (xb, yb, -zb), (xa, ya, -za)], [(0, 0)] * 4, 'paint')
        for g in (1, -1):
            q = [(xa, hi - .02, g * za), (xb, hi - .02, g * zb), (xb, yb, g * zb), (xa, ya, g * za)]
            m.quad(q if g > 0 else q[::-1], [(0, 0)] * 4, 'paint')
    q = [(line[0][0], hi - .02, -z0), (line[0][0], hi - .02, z0), (line[0][0], line[0][1], z0), (line[0][0], line[0][1], -z0)]
    m.quad(q, [(0, 0)] * 4, 'paint')
    return [k]


def samosval(m, s):
    e, w = s['L'] / 2, s['W']
    cab0, hi = e - 1.80, 2.70
    k = cab(m, s, cab0, e, w - .04, .52, hi)
    chassis(m, s, cab0, .84)
    b = m.box
    x0, x1, y0, y1 = -e, cab0 - .14, 1.12, 2.40
    for g in (1, -1):
        za, zb = sorted((g * (w - .06), g * w))
        b((x0, y0, za), (x1, y1, zb), 'steelbed', r=.01)
        for i in range(7):
            xr = x0 + .04 + (x1 - x0 - .18) * i / 6
            za, zb = sorted((g * (w - .01), g * (w + .06)))
            b((xr, y0, za), (xr + .10, y1 - .02, zb), 'steelbed', r=.015)
        za, zb = sorted((g * (w - .05), g * (w + .08)))
        b((x0, y1 - .10, za), (x1, y1 + .02, zb), 'steelbed', r=.025)
        b((x0, y0 - .02, za), (x1, y0 + .10, zb), 'steelbed', r=.025)
        for ax in s['axles'][:2]:                 # mudguards over the wheels
            za, zb = sorted((g * (w - .36), g * (w - .01)))
            t = np.radians(np.linspace(25, 155, 8))
            for p, q in zip(t, t[1:]):
                r = s['wheel'] + .07
                at = lambda a: (ax + math.cos(a) * r, s['wheel'] + math.sin(a) * r)  # noqa: E731
                (xa, ya), (xb, yb) = at(p), at(q)
                m.quad([(xa, ya, zb), (xa, ya, za), (xb, yb, za), (xb, yb, zb)], [(0, 0)] * 4, 'black')
                m.quad([(xa, ya, za), (xa, ya, zb), (xb, yb, zb), (xb, yb, za)], [(0, 0)] * 4, 'black')
    b((x0 - .02, y0 + .02, -w + .02), (x0 + .05, y1 - .10, w - .02), 'steelbed', r=.015)
    for z in (-.62, 0, .62):
        b((x0 - .07, y0 + .04, z - .05), (x0 - .01, y1 - .14, z + .05), 'steelbed', r=.015)
    b((x1 - .07, y0, -w), (x1, y1 + .46, w), 'steelbed', r=.015)
    b((x1 - .02, y1 + .40, -w + .08), (e - .62, y1 + .46, w - .08), 'steelbed', r=.015)
    b((x0, y0 - .10, -w + .02), (x1, y0, w - .02), 'steelbed', r=.015)
    xs, zs = np.linspace(x0 + .05, x1 - .07, 12), np.linspace(-w + .06, w - .06, 8)      # a load of sand
    hill = lambda x, z: y1 - .42 + .52 * math.exp(-((x - (x0 + x1) / 2 - .2) / 1.5) ** 2) * (1 - (z / w) ** 2) + .03 * math.sin(5 * x + 3 * z)  # noqa: E731
    for xa, xb in zip(xs, xs[1:]):
        for za, zb in zip(zs, zs[1:]):
            m.quad([(xa, hill(xa, zb), zb), (xb, hill(xb, zb), zb), (xb, hill(xb, za), za), (xa, hill(xa, za), za)], [(0, 0)] * 4, 'f_wood')
    return [k]


def build_big(name):
    m = Mesh('detail')
    skins = dict(furgon=furgon, samosval=samosval, avtobus=bus)[name](m, BIG[name])
    parts = [*[k.close() for k in skins], m.build()]
    select(*parts)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = 'car_' + name
    return ob
