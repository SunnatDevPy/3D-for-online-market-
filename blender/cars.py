"""The cars of the street. Most shapes are our own and copy no real make.

A car is two smooth skins, body and cabin, both described by a few curves along its length (car_shapes.py). Wheel arches and
air intakes are really cut into the body; lamps, glass, door gaps and stripes are painted on the skin (skin.py).
x points forward, y up from the road, z to the side.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import benz  # noqa: E402
import bmw  # noqa: E402
from car_shapes import CARS  # noqa: E402
from city import tube  # noqa: E402
from shoplib import MATS, Mesh, link, mat, select, srgb, to_bl  # noqa: E402
from skin import Skin, ring  # noqa: E402

COLORS = dict(led=(235, 244, 255), tailled=(230, 24, 20), carbon=(24, 25, 28), stripe=(240, 240, 238), caliper=(206, 36, 28))


def curve(keys, x):
    """Smooth line through (x, value) keys, without overshoot."""
    xs, ys = np.array(keys, float).T
    d = np.diff(ys) / np.diff(xs)
    m = np.concatenate([d[:1], [0 if a * b <= 0 else 2 * a * b / (a + b) for a, b in zip(d, d[1:])], d[-1:]])
    i = int(np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2))
    h = xs[i + 1] - xs[i]
    t = np.clip((x - xs[i]) / h, 0, 1)
    return (2 * t ** 3 - 3 * t ** 2 + 1) * ys[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (3 * t ** 2 - 2 * t ** 3) * ys[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1]


def ease(v):
    return min(max(v, 0.0), 1.0)


def spline(p, counts):
    """Soft line along control points: corner i is rounded with counts[i] points."""
    p = [np.array(q, float) for q in p]
    out = [p[0]]
    for i in range(1, len(p) - 1):
        a = p[0] if i == 1 else (p[i - 1] + p[i]) / 2
        b = p[-1] if i == len(p) - 2 else (p[i] + p[i + 1]) / 2
        n = counts[i - 1]
        for k in range(n):
            t = (k + .5) / n
            out.append(a * (1 - t) ** 2 + p[i] * 2 * t * (1 - t) + b * t * t)
    return np.array([*out, p[-1]])


class Car:
    EDGE = .055                                   # how round the bumpers are at their rims
    ANG = (0, 9, 18, 27, 35, 41, 46, 51, 56, 61, 66, 71, 76, 81, 86, 90)
    SIDE, CROWN = 5, 8                            # cabin, counted from the belt: faces below are side windows, faces above roof and windscreens

    def __init__(self, name):
        self.name, self.s = name, CARS[name]
        self.e = self.s['L'] / 2
        self.d = Mesh('detail')

    # ------------------------------------------------------------------ the body

    def width(self, x):
        s, e = self.s, self.e
        w = s['W'] * (1 - s['nose'] * ease((x - e + .95) / .95) ** 2.3 - s['tail'] * ease((-x - e + .85) / .85) ** 2.3)
        return w - s['flare'] * (1 - max(math.exp(-((x - a) / .50) ** 4) for a in s['axles']))

    def place(self, x, y, z):
        """Bends the ends: their middle stands out, their top lies back."""
        s, e = self.s, self.e
        i, f = (0, ease((x - e + 1.1) / 1.1)) if x > 0 else (1, ease((-x - e + 1.0) / 1.0))
        g = ease((abs(x) - e + .6) / .6)
        lo, be = curve(s['low'], x), curve(s['belt'], x)
        up, down = ease((y - lo) / (be - lo) * 1.6 - .6), ease(1 - (y - lo) / (be - lo) * 3.2)
        back = s['bow'][i] * f ** 1.7 * (abs(z) / s['W']) ** 2.2 + s['lean'][i] * g ** 1.4 * up ** 1.6 + .05 * g ** 2 * down ** 2
        return np.array([x - math.copysign(back, x), y, z])

    def section(self, x, inset=0.0):
        """Right half of the body cut at x, from the middle of the floor to the middle of the bonnet, as (z, y)."""
        s, w = self.s, self.width(x)
        lo, be, dk = (curve(s[k], x) for k in ('low', 'belt', 'deck'))
        H, D = be - lo, dk - be
        p = [(0, lo), (.60 * w, lo), (.875 * w, lo + .004), (.920 * w, lo + .085), (.948 * w, lo + .30 * H), (.972 * w, lo + .50 * H), (w, lo + .64 * H), (w, lo + .80 * H),
             (.972 * w, be - .012), (.925 * w, be + .10 * D + .006), (.80 * w, be + .48 * D), (.52 * w, be + .86 * D), (.22 * w, dk), (0, dk)]
        if s.get('square'):                       # an upright off-roader: flat sides, flat bonnet
            p = [(0, lo), (.60 * w, lo), (.93 * w, lo + .004), (.975 * w, lo + .06), (.99 * w, lo + .30 * H), (.995 * w, lo + .50 * H), (w, lo + .64 * H), (w, lo + .80 * H),
                 (w, be - .03), (.985 * w, be + .78 * D), (.92 * w, be + .93 * D), (.52 * w, be + .97 * D), (.22 * w, dk), (0, dk)]
        q = spline(p, (1, 3, 2, 2, 2, 2, 2, 3, 3, 2, 2, 2))
        if inset:
            cy, hh = (lo + dk) / 2, (dk - lo) / 2
            q = np.stack([q[:, 0] * (1 - inset / w), cy + (q[:, 1] - cy) * (1 - inset / hh)], 1)
        return q

    def body(self):
        e, r = self.e, self.EDGE
        ends = [(e - r + r * math.sin(a), r * (1 - math.cos(a))) for a in np.radians([90, 66, 42, 20])]        # x, how much smaller
        fine = np.arange(e - r, e - 1.15, -.062)
        xs = [*ends, *[(x, 0) for x in fine], *[(x, 0) for x in np.linspace(e - 1.17, -e + 1.17, round((2 * e - 2.34) / .105))], *[(-x, 0) for x in fine[::-1]], *[(-x, i) for x, i in ends[::-1]]][::-1]
        half = [(x, self.section(x, i)) for x, i in xs]
        v, f, k = [], [], len(half[0][1])
        for x, h in half:
            p = [self.place(x, y, z) for z, y in h]
            v += [*p, *[q * (1, 1, -1) for q in p[1:-1]]]
        m = 2 * k - 2
        rim = [*range(k), *range(m - 1, k - 1, -1)]           # up the right side, down the left one
        for i in range(len(xs) - 1):
            for a, b in zip(rim, rim[1:] + rim[:1]):
                f.append((i * m + a, i * m + b, (i + 1) * m + b, (i + 1) * m + a))
        cols = 14
        for at, (x, h) in ((0, half[0]), (len(xs) - 1, half[-1])):       # bumpers: rows from side to side, bent like the rest
            rows = []
            for j in range(k):
                if j in (0, k - 1):
                    rows.append([at * m + j] * (cols + 1))
                    continue
                row = [at * m + j]
                for c in range(1, cols):
                    row.append(len(v))
                    v.append(self.place(x, h[j][1], h[j][0] * (1 - 2 * c / cols)))
                rows.append([*row, at * m + k + j - 1])
            for a, b in zip(rows, rows[1:]):
                for c in range(cols):
                    q = list(dict.fromkeys((a[c], a[c + 1], b[c + 1], b[c])))
                    if len(q) > 2:
                        f.append(tuple(q))
        return Skin(v, f, ['paint'])

    def arch_cutters(self):
        out = []
        for ax in self.s['axles']:
            for sg in (-1, 1):
                z = sg * (self.s['W'] - self.s['tyre'] - .12 + .3)
                bpy.ops.mesh.primitive_cylinder_add(vertices=56, radius=self.s['wheel'] + .040, depth=.6, location=tuple(to_bl((ax, self.s['wheel'] + .012, z))), rotation=(math.pi / 2, 0, 0))
                out.append(bpy.context.object)
        return out

    def hole(self, way, poly, deep, twin=True):
        """Prisms that cut an air intake out of a bumper (front, rear) or out of both sides."""
        out = []
        for sg in (1, -1) if twin or way == 'side' else (1,):
            if way == 'side':
                a, b = sg * (self.s['W'] - deep), sg * (self.s['W'] + .3)
                p = [(x, y, z) for z in (a, b) for x, y in poly]
            else:
                o = 1 if way == 'front' else -1
                a, b = o * (self.e - deep), o * (self.e + .3)
                p = [(x, y, z * sg) for x in (a, b) for z, y in poly]
            n = len(poly)
            me = bpy.data.meshes.new('hole')
            me.from_pydata(to_bl(np.array(p)).tolist(), [], [tuple(range(n)), tuple(range(n, 2 * n))[::-1], *[(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]])
            c = link(bpy.data.objects.new('hole', me))
            select(c)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.mesh.normals_make_consistent(inside=False)
            bpy.ops.object.mode_set(mode='OBJECT')
            out.append(c)
        return out

    # ------------------------------------------------------------------ the cabin

    def cabin(self):
        s = self.s
        c0, c1 = s['roof'][0][0], s['roof'][-1][0]
        top = max(y for _, y in s['roof'])
        marks = sorted({c0, c1, *s['front'], *s['back']})
        fine = np.linspace(c0, c1, 600)
        yy = np.array([curve(s['roof'], x) for x in fine])
        arc = np.concatenate([[0], np.cumsum(np.hypot(np.diff(fine), np.diff(yy)))])
        xs = [c0]
        for a, b in zip(marks, marks[1:]):
            la, lb = np.interp((a, b), fine, arc)
            xs += list(np.interp(np.linspace(la, lb, max(1, round((lb - la) / .075)) + 1)[1:], arc, fine))
        n, rows = s.get('corner', 3.6), []
        f0, b1 = s['front'][0] - .25, s['back'][1] + .25
        for x in xs:
            yb = min(curve(s['belt'], x), curve(s['deck'], x)) - .06
            h = max(curve(s['roof'], x) - yb, .004)
            wide = self.width(0) * (.925 - .06 * ease(x / c1) ** 2 - s.get('hug', .05) * ease(x / c0) ** 2)
            f, b = ease((x - f0) / (c1 - f0)), ease((b1 - x) / (b1 - c0))
            row = []
            for a in np.radians(self.ANG):
                z, y = wide * max(math.cos(a), 0) ** (2 / n), h * math.sin(a) ** (2 / n)
                z *= 1 - s['tumble'] * y / (top - yb)
                u = z / wide
                row.append((x - s.get('bend', .24) * f * u ** 2.4 + s.get('bend', .24) * .54 * b * u ** 3, yb + y, z if a < 1.57 else 0))
            rows.append(np.array(row))
        k = len(self.ANG)
        v, faces, m, tags = [], [], [], []
        slots = list(dict.fromkeys(['paint', 'carglass', 'black', s['top']]))
        for r in rows:
            v += [*r, *(r[:-1][::-1] * (1, 1, -1))]
        w = 2 * k - 1
        for i in range(len(xs) - 1):
            x = (xs[i] + xs[i + 1]) / 2
            for j in range(w - 1):
                q = j if j < k - 1 else w - 2 - j          # counted from the nearer side
                faces.append((i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1))
                glass = q >= self.CROWN and (s['front'][0] < x < s['front'][1] or s['back'][0] < x < s['back'][1])
                roof = q >= self.CROWN and s['back'][1] < x < s['front'][0]
                m.append(1 if glass else 2 if q >= self.CROWN and x > s['front'][1] else slots.index(s['top']) if roof else 0)
                tags.append(1 if q < self.SIDE else 2 if glass else 3 if roof else 0)
        skin = Skin(v, faces, slots, tags, 60)
        assert len(skin.ob.data.polygons) == len(m)
        skin.ob.data.polygons.foreach_set('material_index', m)
        return skin

    def windows(self, trim='black'):
        """The side windows: one dark band with upright posts, slanted at the back."""
        s, c = self.s, self.c
        (x0, x1), xf = s['side']
        top = max(v for _, v in s['roof'])
        y = lambda x: max(curve(s['belt'], x), min(curve(s['deck'], x), curve(s['belt'], x) + .04)) + .012  # noqa: E731
        base = [(x, y(x)) for x in np.linspace(x0, xf, 9)]
        slope = (x1 - x0) / (top - base[0][1])
        back = x0 + slope * (top + .2 - base[0][1])
        c.paint('side', [(x0 - .03, base[0][1] - .016), *[(a, b - .016) for a, b in base[1:]], (xf + .03, top + .2), (back - .03, top + .2)], trim, tag=1)
        c.paint('side', [*base, (xf, top + .2), (back, top + .2)], 'carglass', tag=1)
        for p in s['posts']:
            c.line('side', [(p, .5), (p - .05, top + .2)], .075, 'black', tag=1)

    # ------------------------------------------------------------------ parts that stand on the skin

    def solid(self, *skins):
        v, f = [], []
        for s in skins:
            b = len(v)
            v += [Vector((p.co.x, p.co.z, -p.co.y)) for p in s.ob.data.vertices]
            f += [tuple(b + i for i in p.vertices) for p in s.ob.data.polygons]
        self.tree = BVHTree.FromPolygons(v, f)

    def hit(self, o, d):
        return self.tree.ray_cast(Vector(o), Vector(d))[0]

    def two(self, q, look, material):
        """One plate that looks the given way."""
        a = np.array(q, float)
        self.d.quad(a if np.cross(a[1] - a[0], a[2] - a[0]) @ np.array(look) > 0 else a[::-1], [(0, 0)] * 4, material)

    def lip(self, sg, y0, y1, out, zmax, material='carbon', back=.22):
        """A blade along a bumper: it follows its bend."""
        z = np.linspace(-zmax, zmax, 21)
        ym = (y0 + y1) / 2
        edge = []
        for q in z:
            p = None
            for dy in (0, .03, .06, .09, .12):
                p = p or self.hit((sg * 4, ym + dy, q), (-sg, 0, 0))
            edge.append(p.x + sg * out if p else sg * self.e)
        for (za, xa), (zb, xb) in zip(zip(z, edge), zip(z[1:], edge[1:])):
            q = [(xa, ym, za), (xb, ym, zb), (xb - sg * back, ym, zb), (xa - sg * back, ym, za)]
            up = [(a, y1, c) for a, _, c in q]
            dn = [(a, y0, c) for a, _, c in q]
            self.two(up, (0, 1, 0), material)
            self.two(dn, (0, -1, 0), material)
            self.two([dn[0], dn[1], up[1], up[0]], (sg, 0, 0), material)
            self.two([dn[2], dn[3], up[3], up[2]], (-sg, 0, 0), material)
        for q, x, s in ((z[0], edge[0], -1), (z[-1], edge[-1], 1)):
            self.two([(x, y0, q), (x - sg * back, y0, q), (x - sg * back, y1, q), (x, y1, q)], (0, 0, s), material)

    def wing(self, x0, x1, y, z, up=.0, material='carbon', thickness=.022):
        """A wing across the tail with a real profile."""
        n = 8
        t = np.linspace(0, 1, n + 1)
        top = [(x1 + (x0 - x1) * u, y + up * u ** 2 + thickness * 1.5 * math.sqrt(u) * (1 - u) + .004) for u in t]
        bot = [(x1 + (x0 - x1) * u, y + up * u ** 2 - thickness * .6 * math.sqrt(u) * (1 - u) - .004) for u in t]
        zs = np.linspace(-z, z, 9)
        for za, zb in zip(zs, zs[1:]):
            for line, look in ((top, (0, 1, 0)), (bot, (0, -1, 0))):
                for p, q in zip(line, line[1:]):
                    self.two([(*p, za), (*q, za), (*q, zb), (*p, zb)], look, material)
            for i, look in ((0, (1, 0, 0)), (n, (-1, 0, 0))):
                self.two([(*bot[i], za), (*bot[i], zb), (*top[i], zb), (*top[i], za)], look, material)
        for sg in (1, -1):
            for i in range(n):
                self.two([(*bot[i], sg * z), (*bot[i + 1], sg * z), (*top[i + 1], sg * z), (*top[i], sg * z)], (0, 0, sg), material)

    def blob(self, c, r, material, nu=14, nv=8, p=2.6):
        """A soft rounded body, for mirrors."""
        c, r = np.array(c, float), np.array(r, float)

        def pw(t):
            return math.copysign(abs(t) ** (2 / p), t)

        def at(i, j):
            a, b = 2 * math.pi * i / nu, math.pi * (j / nv - .5)
            if j in (0, nv):
                return np.array([0, -1.0 if j == 0 else 1.0, 0])
            w = math.cos(b) ** (2 / p)
            return np.array([pw(math.cos(a)) * w, pw(math.sin(b)), pw(math.sin(a)) * w])

        def normal(q):
            n = np.sign(q) * np.abs(q) ** (p - 1) / r
            return n / np.linalg.norm(n)
        for i in range(nu):
            for j in range(nv):
                q = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)]
                n = [normal(a) for a in q]
                w = [c + a * r for a in q]
                if np.cross(w[2] - w[0], w[3] - w[1]) @ sum(n) < 0:
                    w, n = w[::-1], n[::-1]
                self.d.n[len(self.d.f)] = tuple(n)
                self.d.quad(w, [(0, 0)] * 4, material)

    def mirrors(self, x, material='paint'):
        y = curve(self.s['belt'], x) + .075
        z = self.width(x) * .925
        for sg in (1, -1):
            tube(self.d, (x + .05, y - .045, sg * (z - .05)), (x + .02, y - .015, sg * (z + .10)), .016, 'black', 8)
            self.blob((x + .035, y + .02, sg * (z + .135)), (.060, .062, .105), material)
            self.blob((x - .010, y + .02, sg * (z + .135)), (.026, .050, .090), 'black', 12, 6)

    def plate(self, sg, y):
        p = self.hit((sg * 4, y + .055, 0), (-sg, 0, 0))
        q = self.hit((sg * 4, y + .055, .24), (-sg, 0, 0))
        x = p.x if abs(p.x - q.x) < .08 else sg * max(abs(p.x), abs(q.x))
        a, b = sorted((x - sg * .05, x + sg * .014))
        self.d.box((a, y - .008, -.268), (b, y + .120, .268), 'black', r=.004)
        a, b = sorted((x, x + sg * .018))
        self.d.box((a, y, -.26), (b, y + .112, .26), 'white', r=.003)

    def exhaust(self, z, y, r=.045, n=1, sides=(1, -1)):
        m = 18
        for sg in sides:
            for i in range(n):
                q = sg * (z + i * (2 * r + .022))
                x = -self.e - .012
                tube(self.d, (x + .28, y, q), (x, y, q), r, 'rim', m)
                tube(self.d, (x, y, q), (x + .01, y, q), r * .86, 'black', m)
                for k in range(m):                        # the rim of the pipe and its dark bottom
                    a, b = 2 * math.pi * k / m, 2 * math.pi * (k + 1) / m
                    at = lambda t, s: (x, y + math.sin(t) * r * s, q + math.cos(t) * r * s)  # noqa: E731
                    self.two([at(a, .84), at(b, .84), at(b, 1), at(a, 1)], (-1, 0, 0), 'rim')
                    self.two([at(a, 0), at(a, .84), at(b, .84), at(b, 0)], (-1, 0, 0), 'black')

    def skirts(self, material='black', out=.012, y0=-.004, h=.05):
        """A step between the wheels that closes the body below."""
        s = self.s
        a, b = s['axles'][0] + s['wheel'] + .06, s['axles'][1] - s['wheel'] - .06
        x = np.linspace(a, b, 9)
        at = lambda q: (self.width(q) * .93 + out, curve(s['low'], q) + y0)  # noqa: E731
        for sg in (1, -1):
            p = lambda q, w, y: (q, y, sg * w)  # noqa: E731
            for xa, xb in zip(x, x[1:]):
                (wa, la), (wb, lb) = at(xa), at(xb)
                self.two([p(xa, wa, la), p(xb, wb, lb), p(xb, wb, lb + h), p(xa, wa, la + h)], (0, 0, sg), material)
                self.two([p(xa, wa, la + h), p(xb, wb, lb + h), p(xb, wb - .08, lb + h + .015), p(xa, wa - .08, la + h + .015)], (0, 1, 0), material)
                self.two([p(xa, wa, la), p(xb, wb, lb), p(xb, wb - .2, lb), p(xa, wa - .2, la)], (0, -1, 0), material)
            for q, look in ((a, -1), (b, 1)):
                w, l = at(q)
                self.two([p(q, w, l), p(q, w, l + h), p(q, w - .2, l + h), p(q, w - .2, l)], (look, 0, 0), material)

    # ------------------------------------------------------------------ everything together

    def build(self):
        dress = DRESS[self.name](self)
        cuts = next(dress)                        # first its holes, after that its paint and the parts that stand out
        self.b, self.c = self.body(), self.cabin()
        self.b.cut([*self.arch_cutters(), *cuts])
        self.solid(self.b, self.c)
        self.b.reach = self.e - self.s.get('reach', .62)
        self.b.open()
        self.c.open()
        self.windows(self.s.get('trim', 'black'))
        self.seams()
        for _ in dress:
            pass
        parts = [self.b.close(), self.c.close(), self.d.build()]
        select(*parts)
        bpy.context.view_layer.objects.active = parts[0]
        bpy.ops.object.join()
        ob = bpy.context.object
        ob.name = 'car_' + self.name
        return ob

    def seams(self):
        """Door gaps, handles and the dark sill."""
        s, b = self.s, self.b
        belt, low = (lambda x: curve(s['belt'], x)), (lambda x: curve(s['low'], x))  # noqa: E731
        d = s['doors']
        a, z = s['axles'][0] + s['wheel'] + .02, s['axles'][1] - s['wheel'] - .02
        b.paint('side', [(a, 0), (z, 0), *[(x, low(x) + .060) for x in np.linspace(z, a, 8)]], 'black', least=.02)
        b.line('side', [(x, low(x) + .105) for x in np.linspace(d[0] + .05, d[-1] - .05, 8)], .007, 'black')
        for i, x in enumerate(d):
            back = -.05 if i else .05
            b.line('side', [(x, belt(x) + .06), (x, belt(x) - .10), (x + back * .3, (belt(x) + low(x)) / 2), (x + back, low(x) + .105)], .008, 'black')
        for x in d[:-1]:
            y = belt(x) - .085
            b.line('side', [(x + .06, y), (x + .23, y - .004)], .026, 'black')
            for sg in (1, -1):
                p = self.hit((x + .14, y, sg * 3), (0, 0, -sg))
                self.blob((x + .14, y + .003, p.z), (.085, .010, .014), 'rim' if self.name in ('mercedes', 'kupe', 'elektro', 'c_class', 'e_class', 's_class', 'gls', 'eqs') else 'paint', 10, 6)


def lamps(c, poly, led, spots=(), r=.036):
    """A head lamp: dark glass, thin lines of light and round lenses."""
    c.b.paint('front', poly, 'carglass', least=.04)
    for line, w in led:
        c.b.line('front', line, w, 'led', least=.04)
    for s in spots:
        c.b.paint('front', ring(s, r), 'lamp', least=.04)


def sedan(c):
    yield [*c.hole('front', [(-.34, .545), (.34, .545), (.40, .64), (-.40, .64)], .22, False), *c.hole('front', [(-.46, .27), (.46, .27), (.40, .40), (-.40, .40)], .24, False),
           *c.hole('front', [(.56, .29), (.70, .31), (.69, .40), (.57, .40)], .34)]
    b = c.b
    lamps(c, [(.43, .56), (.66, .575), (.80, .63), (.80, .695), (.62, .675), (.44, .645)], [([(.45, .636), (.62, .664), (.79, .684)], .014)], [(.53, .604), (.64, .620)], .030)
    b.paint('rear', [(.46, .66), (.82, .66), (.82, .83), (.50, .83)], 'tail', least=.04)
    b.line('rear', [(.50, .80), (.66, .80), (.81, .79)], .022, 'tailled', least=.04)
    b.line('rear', [(-.46, .815), (.46, .815)], .026, 'rim', twin=False)
    b.paint('rear', [(-.55, .22), (.55, .22), (.60, .40), (-.60, .40)], 'black', twin=False)
    b.line('rear', [(.60, .46), (.74, .47)], .030, 'tail')
    b.line('top', [(c.e - .30, .56), (.95, .70)], .008, 'black')
    for i in range(3):
        c.d.box((c.e - .16, .558 + .030 * i, -.40), (c.e - .055, .568 + .030 * i, .40), 'rim', r=.003)
    c.plate(1, .42)
    c.plate(-1, .60)
    c.mirrors(.80)


def hatch(c):
    yield [*c.hole('front', [(-.40, .30), (.40, .30), (.46, .48), (-.46, .48)], .24, False), *c.hole('front', [(-.26, .60), (.26, .60), (.30, .655), (-.30, .655)], .20, False)]
    b = c.b
    lamps(c, [(.36, .60), (.56, .58), (.74, .65), (.745, .735), (.60, .72), (.40, .665)], [([(.39, .612), (.56, .596), (.73, .660)], .014)], [(.50, .642), (.63, .672)], .034)
    b.paint('front', ring((.58, .40), .045), 'lamp')
    b.paint('rear', [(.58, .66), (.80, .66), (.80, .99), (.66, .99)], 'tail', least=.04)
    b.line('rear', [(.64, .70), (.69, .95)], .024, 'tailled', least=.04)
    b.paint('rear', [(-.60, .24), (.60, .24), (.64, .42), (-.64, .42)], 'black', twin=False)
    b.line('rear', [(-.56, .94), (-.52, .60), (.52, .60), (.56, .94)], .008, 'black', twin=False)
    b.line('top', [(c.e - .28, .50), (.85, .64)], .008, 'black')
    c.wing(-1.665, -1.36, 1.425, .50, -.025, 'paint', .030)
    for i in range(3):
        c.d.box((c.e - .20, .335 + .050 * i, -.45), (c.e - .065, .345 + .050 * i, .45), 'black', r=.003)
    c.plate(1, .36)
    c.plate(-1, .70)
    c.mirrors(.70)


def van(c):
    yield [*c.hole('front', [(-.40, .32), (.40, .32), (.40, .45), (-.40, .45)], .18, False)]
    b = c.b
    b.paint('front', [(-.36, .66), (.36, .66), (.36, .735), (-.36, .735)], 'black', twin=False)
    b.line('front', [(-.34, .70), (.34, .70)], .012, 'rim', twin=False)
    lamps(c, [(.42, .62), (.64, .62), (.66, .76), (.44, .755)], [([(.44, .743), (.65, .747)], .012)], [(.535, .685)], .050)
    b.paint('rear', [(.56, .56), (.72, .56), (.72, .92), (.60, .92)], 'tail', least=.04)
    b.line('rear', [(.64, .60), (.66, .88)], .022, 'tailled', least=.04)
    b.line('rear', [(-.56, 1.0), (-.54, .52), (.54, .52), (.56, 1.0)], .008, 'black', twin=False)
    b.paint('rear', [(-.68, .28), (.68, .28), (.68, .42), (-.68, .42)], 'black', twin=False)
    b.line('side', [(-1.45, .80), (-.66, .80)], .012, 'black')
    c.plate(1, .47)
    c.plate(-1, .62)
    c.mirrors(1.10, 'black')


def mercedes(c):
    grille = [(-.35, .50), (.35, .50), (.40, .62), (.36, .765), (-.36, .765), (-.40, .62)]
    yield [*c.hole('front', grille, .22, False), *c.hole('front', [(-.44, .26), (.44, .26), (.40, .36), (-.40, .36)], .24, False), *c.hole('front', [(.54, .27), (.78, .29), (.76, .40), (.60, .37)], .40)]
    b, e = c.b, c.e
    b.line('front', [*grille, grille[0], grille[1]], .022, 'rim', twin=False)
    for i in range(11):                           # upright louvres
        z = -.33 + .066 * i
        x = e - .045 - .16 * abs(z / .95) ** 2.2
        c.d.box((x - .10, .512, z - .0065), (x - .010, .755, z + .0065), 'rim', r=.002)
    x = e + .012                                  # the star in its ring
    n = 28
    for i in range(n):
        p, q = ((x, .632 + .098 * math.sin(2 * math.pi * k / n), .098 * math.cos(2 * math.pi * k / n)) for k in (i, i + 1))
        tube(c.d, p, q, .0085, 'rim', 8)
    for i in range(3):
        t = math.pi / 2 + 2 * math.pi * i / 3
        tube(c.d, (x, .632, 0), (x, .632 + .094 * math.sin(t), .094 * math.cos(t)), .017, 'rim', 8, .004)
    c.d.box((e - .06, .615, -.018), (x - .004, .649, .018), 'black', r=0)
    lamps(c, [(.46, .64), (.66, .635), (.86, .69), (.87, .775), (.70, .765), (.48, .735)], [([(.48, .724), (.70, .752), (.86, .762)], .014), ([(.48, .692), (.66, .712)], .009)], [(.585, .676), (.695, .700)], .027)
    b.line('front', [(-.43, .245), (.43, .245)], .012, 'rim', twin=False)
    b.paint('rear', [(.40, .70), (.90, .69), (.90, .825), (.46, .80)], 'tail', least=.04)
    b.line('rear', [(.46, .775), (.68, .785), (.89, .795)], .020, 'tailled', least=.04)
    b.line('rear', [(.45, .725), (.89, .72)], .014, 'tailled', least=.04)
    b.line('rear', [(-.44, .80), (.44, .80)], .022, 'rim', twin=False)
    b.paint('rear', [(-.70, .20), (.70, .20), (.76, .38), (-.76, .38)], 'black', twin=False)
    b.line('rear', [(-.78, .385), (.78, .385)], .012, 'rim', twin=False)
    b.line('rear', [(-.66, .90), (.66, .90)], .008, 'black', twin=False)
    b.line('side', [(-1.00, .375), (1.02, .365)], .014, 'rim')
    b.line('top', [(e - .28, .46), (1.45, .64), (1.05, .72)], .008, 'black')
    b.line('top', [(1.85, .13), (1.15, .22)], .006, 'black')
    c.exhaust(.55, .315, .036, 1)
    c.plate(1, .375)
    c.plate(-1, .57)
    c.mirrors(.86)


def sport(c):
    e = c.e
    yield [*c.hole('front', [(.34, .20), (.80, .22), (.76, .335), (.44, .305)], .50), *c.hole('front', [(-.26, .19), (.26, .19), (.20, .265), (-.20, .265)], .22, False),
           *c.hole('side', [(-.93, .40), (-.60, .37), (-.50, .62), (-.86, .70)], .16), *c.hole('rear', [(-.58, .50), (.58, .50), (.54, .64), (-.54, .64)], .16, False)]
    b = c.b
    lamps(c, [(.48, .405), (.62, .405), (.83, .52), (.80, .575), (.66, .50)], [([(.50, .414), (.63, .418), (.815, .520)], .013)], [(.672, .468), (.742, .508)], .024)
    b.paint('rear', [(-.80, .655), (.80, .655), (.78, .765), (-.78, .765)], 'black', twin=False)
    b.line('rear', [(-.86, .730), (.86, .730)], .022, 'tailled', twin=False, least=.04)
    b.paint('rear', [(-.74, .20), (.74, .20), (.80, .42), (-.80, .42)], 'carbon', twin=False)
    b.line('top', [(1.95, .34), (1.25, .52), (1.02, .60)], .008, 'black')
    b.paint('top', [(1.60, .22), (1.72, .20), (1.66, .46), (1.52, .50)], 'black')
    for i in range(4):                            # slats over the engine
        x = -1.42 - .10 * i
        b.paint('top', [(x, -.36 + .02 * i), (x, .36 - .02 * i), (x - .045, .36 - .02 * i), (x - .045, -.36 + .02 * i)], 'black', twin=False)
    c.lip(1, .105, .128, .035, .84)
    for z in (-.50, -.25, 0, .25, .50):
        c.d.box((-e - .01, .16, z - .007), (-e + .32, .33, z + .007), 'carbon', r=0)
    c.exhaust(.07, .445, .050)
    c.skirts('carbon')
    for sg in (1, -1):
        c.d.box((-e + .20, .84, sg * .58 - .010), (-e + .34, 1.02, sg * .58 + .010), 'carbon', r=.004)
    c.wing(-e + .04, -e + .38, 1.015, .84, .035)
    c.plate(-1, .52)
    c.mirrors(.80, 'carbon')


def poyga(c):
    e = c.e
    yield [*c.hole('front', [(-.56, .235), (.56, .235), (.50, .43), (-.50, .43)], .30, False), *c.hole('front', [(.66, .24), (.83, .26), (.82, .37), (.67, .36)], .50), *c.hole('side', [(.78, .34), (.90, .34), (.90, .60), (.80, .60)], .10)]
    b = c.b
    for skin, kw in ((b, {}), (c.c, dict(tag=3))):                                      # stripes from nose to tail
        skin.paint('top', [(-e - .1, .07), (e + .1, .07), (e + .1, .25), (-e - .1, .25)], 'stripe', least=.20, **kw)
    lamps(c, [(.54, .50), (.70, .49), (.86, .60), (.84, .685), (.68, .60)], [([(.56, .508), (.71, .502), (.85, .610)], .014)], [(.70, .552), (.775, .602)], .028)
    b.paint('side', ring((.14, .56), .185, 32), 'stripe')                               # the number, places for sponsors
    b.line('side', [(.06, .655), (.22, .655), (.12, .47)], .034, 'black')
    b.paint('side', [(-.86, .255), (.64, .255), (.64, .335), (-.86, .335)], 'stripe')
    for x in (1.00, 1.10, 1.20):                  # vents on the bonnet
        b.line('top', [(x + .03, .36), (x - .03, .58)], .035, 'black')
    b.paint('rear', [(-.82, .62), (.82, .62), (.80, .79), (-.80, .79)], 'black', twin=False)
    b.line('rear', [(.36, .715), (.60, .715), (.88, .735)], .034, 'tailled', least=.04)
    b.paint('rear', [(-.76, .18), (.76, .18), (.82, .40), (-.82, .40)], 'carbon', twin=False)
    c.lip(1, .078, .100, .060, .90)
    for z in (-.60, -.36, -.12, .12, .36, .60):
        c.d.box((-e - .03, .13, z - .007), (-e + .34, .32, z + .007), 'carbon', r=0)
    c.skirts('carbon', .030, -.012, .035)
    for sg in (1, -1):                            # the tall wing
        c.d.box((-e + .24, .88, sg * .40 - .010), (-e + .40, 1.335, sg * .40 + .010), 'carbon', r=.003)
        z = sorted((sg * .905, sg * .921))
        c.d.box((-e - .04, 1.24, z[0]), (-e + .40, 1.43, z[1]), 'carbon', r=.003)
    c.wing(-e + .02, -e + .38, 1.335, .905, .05)
    c.d.box((-.38, 1.215, -.10), (-.02, 1.285, .10), 'carbon', r=.025)                  # air for the driver
    c.exhaust(.52, .30, .048)
    c.mirrors(.72, 'carbon')


def kupe(c):
    yield [*c.hole('front', [(-.34, .30), (.34, .30), (.42, .41), (.36, .555), (-.36, .555), (-.42, .41)], .24, False), *c.hole('front', [(.56, .265), (.79, .285), (.78, .40), (.60, .375)], .42)]
    b = c.b
    lamps(c, [(.47, .535), (.66, .525), (.83, .605), (.83, .69), (.66, .635), (.48, .60)], [([(.49, .546), (.66, .537), (.82, .614)], .013), ([(.49, .589), (.66, .622), (.82, .675)], .010)], [(.62, .578), (.715, .615)], .027)
    b.paint('rear', [(-.84, .74), (.84, .74), (.84, .835), (-.84, .835)], 'tail', twin=False, least=.04)
    b.line('rear', [(.32, .80), (.60, .80), (.84, .815)], .020, 'tailled', least=.04)
    b.paint('rear', [(-.30, .74), (.30, .74), (.30, .835), (-.30, .835)], 'black', twin=False)
    b.paint('rear', [(-.66, .20), (.66, .20), (.74, .41), (-.74, .41)], 'carbon', twin=False)
    b.line('rear', [(-.70, .895), (.70, .895)], .008, 'black', twin=False)
    b.line('top', [(c.e - .34, .48), (1.35, .62), (1.02, .70)], .008, 'black')
    b.line('top', [(1.80, .16), (1.15, .26)], .006, 'black')
    for i in range(8):                            # upright bars in the grille
        z = -.315 + .09 * i
        c.d.box((c.e - .17, .31, z - .005), (c.e - .045 - .10 * abs(z) ** 1.5, .55, z + .005), 'rim', r=.002)
    c.exhaust(.50, .315, .042, 2)
    c.skirts()
    c.wing(-c.e + .07, -c.e + .30, .985, .68, .020, 'carbon', .020)
    c.plate(-1, .57)
    c.plate(1, .205)
    c.mirrors(.84)


def elektro(c):
    # no grille: a light from edge to edge
    yield [*c.hole('front', [(-.60, .24), (.60, .24), (.52, .335), (-.52, .335)], .24, False)]
    b = c.b
    lamps(c, [(.44, .585), (.62, .575), (.82, .62), (.82, .70), (.64, .655), (.44, .632)], [], [(.60, .612), (.70, .634)], .026)
    b.line('front', [(-.82, .688), (-.64, .645), (-.44, .622), (0, .612), (.44, .622), (.64, .645), (.82, .688)], .014, 'led', twin=False, least=.04)
    b.paint('rear', [(-.85, .795), (.85, .795), (.85, .872), (-.85, .872)], 'carglass', twin=False, least=.04)
    b.line('rear', [(-.85, .842), (.85, .842)], .022, 'tailled', twin=False, least=.04)
    b.paint('rear', [(-.66, .22), (.66, .22), (.74, .42), (-.74, .42)], 'carbon', twin=False)
    b.line('rear', [(-.68, .945), (.68, .945)], .008, 'black', twin=False)
    b.line('top', [(c.e - .36, .50), (1.45, .64), (1.15, .72)], .008, 'black')
    b.paint('front', [(.68, .29), (.80, .31), (.79, .43), (.755, .43)], 'black')
    c.skirts()
    c.wing(-c.e + .07, -c.e + .28, 1.025, .62, .016, 'carbon', .018)
    c.plate(-1, .60)
    c.plate(1, .40)
    c.mirrors(.98, 'black')


def krossover(c):
    yield [*c.hole('front', [(-.46, .585), (.46, .585), (.50, .70), (.42, .80), (-.42, .80), (-.50, .70)], .24, False), *c.hole('front', [(-.50, .40), (.50, .40), (.46, .50), (-.46, .50)], .24, False)]
    b, s = c.b, c.s
    a = np.linspace(-.35, math.pi + .35, 26)      # dark plastic round the wheels and below
    for ax in s['axles']:
        r, y = s['wheel'] + .040, s['wheel'] + .012
        b.paint('side', [*[(ax + math.cos(t) * (r + .070), y + math.sin(t) * (r + .070)) for t in a], *[(ax + math.cos(t) * (r - .05), y + math.sin(t) * (r - .05)) for t in a[::-1]]], 'black', least=.05)
    x0, x1 = s['axles']
    b.paint('side', [(x0, 0), (x1, 0), (x1, curve(s['low'], x1) + .17), (x0, curve(s['low'], x0) + .17)], 'black', least=.02)
    b.paint('rear', [(-1, .30), (1, .30), (1, .56), (-1, .56)], 'black', twin=False, least=.04)
    b.paint('front', [(-.94, .30), (.94, .30), (.94, .50), (.62, .50), (.54, .40), (-.54, .40), (-.62, .50), (-.94, .50)], 'black', twin=False, least=.04)
    lamps(c, [(.52, .72), (.82, .75), (.83, .835), (.52, .80)], [([(.53, .786), (.82, .820)], .014)], [(.62, .752), (.72, .770)], .027)
    b.paint('front', [(.62, .52), (.74, .53), (.74, .60), (.64, .61)], 'black')
    b.paint('front', ring((.69, .565), .026), 'lamp')
    b.paint('rear', [(-.88, .86), (.88, .86), (.88, .965), (.56, .965), (.50, .905), (-.50, .905), (-.56, .965), (-.88, .965)], 'tail', twin=False, least=.04)
    b.line('rear', [(-.86, .885), (.86, .885)], .020, 'tailled', twin=False, least=.04)
    b.line('rear', [(-.64, 1.06), (-.62, .60), (.62, .60), (.64, 1.06)], .008, 'black', twin=False)
    b.line('top', [(c.e - .30, .54), (1.35, .66), (1.10, .72)], .008, 'black')
    for i in range(3):
        c.d.box((c.e - .18, .625 + .055 * i, -.47), (c.e - .060, .640 + .055 * i, .47), 'rim', r=.004)
    for sg in (1, -1):                            # rails on the roof
        p = []
        for i, q in enumerate(np.linspace(-1.45, .02, 7)):
            p.append((q, c.hit((q, 3, sg * .60), (0, -1, 0)).y + (.045 if 0 < i < 6 else 0), sg * .60))
        for q, r in zip(p, p[1:]):
            tube(c.d, q, r, .015, 'rim', 8)
    c.wing(-2.06, -1.70, 1.560, .54, -.030, 'carbon', .030)
    c.exhaust(.55, .40, .040)
    c.plate(-1, .68)
    c.plate(1, .52)
    c.mirrors(.92, 'black')


DRESS = dict(sedan=sedan, hatch=hatch, van=van, mercedes=mercedes, sport=sport, poyga=poyga, kupe=kupe, elektro=elektro, krossover=krossover) | benz.DRESS | bmw.DRESS
Car.lamps = lamps


def build_wheel(lorry=False):
    """One wheel, radius 1 and width 1, its outer side to +z: a low tyre on an alloy rim with five twin spokes, or a steel disc for lorries."""
    w = Mesh('wheel_big' if lorry else 'wheel')
    n = 36

    def turn(prof, material, look=1):
        """Turned skin. look 1: seen from outside, -1: from the axle."""
        p = np.array(prof, float)
        d = np.diff(p, axis=0)
        fn = np.stack([-d[:, 1], d[:, 0]], 1)
        fn /= np.linalg.norm(fn, axis=1)[:, None]
        vn = np.concatenate([fn[:1], fn[:-1] + fn[1:], fn[-1:]])
        vn *= look / np.linalg.norm(vn, axis=1)[:, None]
        at = lambda q, t: np.array([math.cos(t) * q[0], math.sin(t) * q[0], q[1]])  # noqa: E731
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            for j in range(len(d)):
                q = [at(p[j], a), at(p[j], b), at(p[j + 1], b), at(p[j + 1], a)]
                m = [at(vn[j], a), at(vn[j], b), at(vn[j + 1], b), at(vn[j + 1], a)]
                if np.cross(q[2] - q[0], q[3] - q[1]) @ sum(m) < 0:
                    q, m = q[::-1], m[::-1]
                w.n[len(w.f)] = tuple(m)
                w.quad(q, [(0, 0)] * 4, material)
    if lorry:
        turn([(.56, -.47), (.86, -.50), (.955, -.46), (1.0, -.36), (1.0, .36), (.955, .46), (.86, .50), (.66, .47), (.56, .42)], 'tyre', -1)
        turn([(.585, .44), (.575, .455), (.545, .44), (.53, .36), (.50, .10), (.44, .02), (.33, .00), (.28, .05), (.22, .22), (.20, .30), (.001, .33)], 'rim', -1)
        for i in range(10):                                       # nuts and the holes between them
            t = 2 * math.pi * i / 10
            at = lambda r, a, z: np.array([math.cos(a) * r, math.sin(a) * r, z])  # noqa: E731
            c = at(.375, t, .01)
            for k in range(6):
                p, q = (c + np.array([math.cos(u), math.sin(u), 0]) * .026 for u in (k * math.pi / 3, (k + 1) * math.pi / 3))
                w.quad([p, q, q + (0, 0, .06), p + (0, 0, .06)], [(0, 0)] * 4, 'rim')
            w.quad([c + (.026 * math.cos(u), .026 * math.sin(u), .06) for u in (0, 2, 3.1, 4.3)], [(0, 0)] * 4, 'rim')
            if i % 2 == 0:
                o = at(.475, t + .31, .075)
                u, v = at(1, t + .31, 0), at(1, t + .31 + math.pi / 2, 0)
                w.quad([o - u * .030 - v * .05 - (0, 0, .026), o + u * .030 - v * .05 + (0, 0, .026), o + u * .030 + v * .05 + (0, 0, .026), o - u * .030 + v * .05 - (0, 0, .026)], [(0, 0)] * 4, 'black')
        return w.build()
    # a profile runs so that its left hand side, seen with the axle below and z to the right, is the outer one
    turn([(.72, -.47), (.90, -.495), (.955, -.46), (.985, -.40), (1.0, -.30), (1.0, .30), (.985, .40), (.955, .46), (.90, .495), (.80, .50), (.735, .485), (.715, .42)], 'tyre', -1)
    turn([(.735, .470), (.725, .475), (.700, .455), (.690, .40), (.672, .30), (.660, -.10), (.640, -.40)], 'rim', -1)
    turn([(.66, -.12), (.001, -.12)], 'black', -1)                # dark behind the disc
    turn([(.50, .10), (.20, .10)], 'rim', -1)                     # brake disc
    turn([(.50, .02), (.50, .10)], 'rim', -1)
    turn([(.145, .28), (.135, .395), (.09, .415), (.001, .418)], 'rim', -1)

    def flat(q, look, material):
        q = [np.array(p, float) for p in q]
        w.quad(q if np.cross(q[1] - q[0], q[2] - q[0]) @ np.array(look, float) > 0 else q[::-1], [(0, 0)] * 4, material)
    for i in range(5):                                            # caliper
        a, b = math.radians(150 + 12 * i), math.radians(162 + 12 * i)
        at = lambda r, t, z: (math.cos(t) * r, math.sin(t) * r, z)  # noqa: E731
        flat([at(.36, a, .17), at(.56, a, .17), at(.56, b, .17), at(.36, b, .17)], (0, 0, 1), 'caliper')
        flat([at(.56, a, .17), at(.56, a, 0), at(.56, b, 0), at(.56, b, .17)], at(1, a, 0), 'caliper')
    for s in range(5):
        for k in (-1, 1):
            m = 2 * math.pi * s / 5
            p, half = [np.array([math.cos(t) * r, math.sin(t) * r, z]) for r, t, z in ((.10, m + k * .10, .375), (.34, m + k * .13, .385), (.685, m + k * .215, .445))], (.046, .036, .040)
            for i in range(2):
                d = p[i + 1] - p[i]
                o = np.array([-d[1], d[0], 0]) / math.hypot(d[0], d[1])
                l0, l1, r0, r1 = p[i] + o * half[i], p[i + 1] + o * half[i + 1], p[i] - o * half[i], p[i + 1] - o * half[i + 1]
                m0, m1, deep = p[i] + (0, 0, .018), p[i + 1] + (0, 0, .018), np.array([0, 0, -.16])       # a slight ridge along the middle
                for q, look in (([r0, r1, m1, m0], (0, 0, 1)), ([m0, m1, l1, l0], (0, 0, 1)), ([l0, l1, l1 + deep, l0 + deep], o), ([r0, r1, r1 + deep, r0 + deep], -o)):
                    flat(q, look, 'rim')
    return w.build()


SPARE = ('sedan', 'hatch', 'van')                  # nobody drives them now: left out to keep the download small


def build_cars():
    for k, v in COLORS.items():
        mat(k, srgb(*v))
    return {k: Car(k).build() for k in CARS if k not in SPARE}


def track(s):
    """Half the distance between the wheels: the tyres stay inside the body."""
    return round(s['W'] - s['tyre'] / 2 - .035, 3)


# ------------------------------------------------------------------ pictures for a check: blender -b -P cars.py -- <folder> [names]

LOOK = dict(paint=((.60, .035, .03, 1), .25, 0), black=((.012, .012, .014, 1), .5, 0), carglass=((.008, .011, .014, 1), .05, 0), lamp=((.75, .8, .85, 1), .1, 0), tail=((.35, .01, .01, 1), .2, 0),
            white=((.85, .85, .83, 1), .5, 0), tyre=((.012, .012, .012, 1), .9, 0), rim=((.55, .57, .6, 1), .25, 1), led=((1, 1, 1, 1), .2, 6), tailled=((1, .03, .02, 1), .2, 4), carbon=((.018, .019, .022, 1), .3, 0),
            stripe=((.85, .85, .83, 1), .35, 0), caliper=((.6, .03, .02, 1), .4, 0), tarmac=((.09, .09, .10, 1), .8, 0), steelbed=((.35, .13, .04, 1), .5, 0), livery=((.7, .7, .7, 1), .4, 0), signal=((1, .5, .05, 1), .3, 0),
            f_wood=((.45, .30, .14, 1), .9, 0), f_blue=((.02, .13, .45, 1), .4, 0))


def studio(cars, wheel, sizes, folder):
    wheel.hide_render = True
    sc = bpy.context.scene
    for k, ob in cars.items():
        s = sizes[k]
        ob['car'] = k
        for ax in s['axles']:
            for sg in (1, -1):
                w = link(bpy.data.objects.new('w', wheel.data))
                w.location = tuple(to_bl((ax, s['wheel'], sg * track(s))))
                w.rotation_euler, w.scale, w['car'] = (0, 0, 0 if sg > 0 else math.pi), (s['wheel'], s['tyre'], s['wheel']), k
        print(k, sum(len(p.vertices) - 2 for p in ob.data.polygons), 'tris', [round(v, 2) for v in ob.dimensions])
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(MATS['tarmac'])
    sc.world = bpy.data.worlds.new('w')
    sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.62, .74, .95, 1)
    sun = link(bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 3.5, .03, (.7, .25, .5)
    for q, size in (((0, 7, 0), 3), ((4, 5, 6), 1.2)):                          # something to mirror
        a = link(bpy.data.objects.new('a', bpy.data.lights.new('a', 'AREA')))
        a.data.shape = 'RECTANGLE'
        a.data.energy, a.data.size, a.data.size_y = 260, 8, size
        a.location = tuple(to_bl(q))
        a.rotation_euler = (Vector((0, 0, .6)) - a.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for dv in p.devices:
        dv.use = dv.type == 'OPTIX'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'GPU', 48, True
    sc.render.resolution_x, sc.render.resolution_y = 960, 540
    sc.view_settings.view_transform = 'AgX'
    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    sc.camera = cam
    for k in cars:
        for o in sc.objects:
            if 'car' in o:
                o.hide_render = o['car'] != k
        far = sizes[k]['L'] / 4.5
        for n, a in enumerate(((4.6, 1.5, 4.2), (-4.7, 1.6, 4.1), (0, 1.1, 6.6), (6.2, 1.2, .9))):
            cam.location, cam.data.lens = tuple(to_bl(np.array(a) * (far, 1 + (far - 1) * .6, far))), 40
            cam.rotation_euler = (Vector((0, 0, .58 * far)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{folder}/car_{k}_{n}.png'
            bpy.ops.render.render(write_still=True)


def studio_colours():
    for k, (col, rough, x) in LOOK.items():
        m = bpy.data.materials.new(k)
        p = m.node_tree.nodes['Principled BSDF']
        p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value = col, rough
        if k in ('led', 'tailled'):
            p.inputs['Emission Color'].default_value, p.inputs['Emission Strength'].default_value = col, x
        elif x:
            p.inputs['Metallic'].default_value = x
        if k == 'paint':
            p.inputs['Coat Weight'].default_value = 1
        MATS[k] = m


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    studio_colours()
    studio({k: Car(k).build() for k in args[1:] or CARS}, build_wheel(), CARS, args[0])
    print('CARS OK')
