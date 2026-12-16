"""The street before the shop on a sunny day: car park, road, crossroads with traffic lights, houses, trees and cars.

The main road runs along x behind the car park. To the right of the shop a small road crosses it, farther on a wide one with four lanes.
"""
import math

import bpy
import numpy as np

from car_shapes import CARS
from cars import build_cars, build_wheel, track
import district
from city import At, BOARDS, GATE, PARK_BOX, PLAZA, build_plane, build_things, flowers, make_city_materials, tube
from shoplib import MATS, Mesh, light, link, select, to_bl
from trucks import BIG, build_big

ROAD_Y, PAVE_Y = -.44, -.32
FAR = 160.0                                       # how far the roads run before a house closes the view
LIMIT = (-150.0, 92.0, -30.0, 226.0)               # x0 x1 z0 z1: the shopper can walk this far
MAIN = (20.2, 27.8)                               # z of the edges of the main road
CROSS = (11.8, 19.4)                              # x of the edges of the other road
WIDE = (55.0, 69.4)                               # x of the edges of the road with four lanes
# x0 x1 z0 z1: behind the houses, nobody can go there
CLOSED = [(22, 92, 70, 240), (9, 22, 160, 240), (-20.5, 9, 70, 120.5), (-20.5, 9, 144, 240), (-62, -20.5, 66.3, 84.2), (-92.5, -58, 32, 84.2), (-150, -120, 32, 82.2), (-150, -61, -30, 8.6)]
PARK = dict(x0=-12.4, x1=8.4, z0=15.38, bays=8)
SUN = (.45, -1.0, -.60)

PAINTS = dict(oq=(236, 237, 235), kumush=(168, 173, 178), qora=(30, 32, 36), kok=(34, 62, 112), qizil=(150, 26, 30), yashil=(36, 70, 58), sariq=(226, 160, 28), bus=(38, 140, 84),
              apelsin=(226, 84, 22), moviy=(24, 104, 190), titan=(84, 88, 94), limon=(196, 206, 40), bordo=(96, 18, 34), poltat=(108, 134, 155), bronza=(176, 142, 104), havorang=(143, 188, 206),
              # the colours of the owner's BMWs
              henna=(203, 48, 48), gagat=(44, 47, 53), orient=(48, 66, 93), kumushrang=(203, 211, 219), laguna=(14, 132, 192), grafit=(121, 126, 139), marina=(26, 72, 168), yamrang=(8, 100, 70), oqish=(241, 242, 245), mis=(202, 96, 30))
BAY = (PARK['x1'] - PARK['x0']) / PARK['bays']
# model, bay, paint, side shift, turned round. The first one is the car the shopper comes in; all of them can be driven
PARKED = [('mercedes', 4, 'kumush', 0, 0), ('sport', 3, 'apelsin', -.03, 0), ('g_class', 0, 'yashil', .05, 0), ('bmw_x6', 1, 'mis', -.04, 0), ('bmw_f90', 2, 'marina', .04, 0),
          ('s_class', 5, 'qora', .02, 1), ('amg', 6, 'qizil', .03, 0), ('bmw_g82', 7, 'yamrang', -.03, 0)]
# x, z and the way the arm points; the two short ones stand in the park
LAMPS = [(-9.6, 14.9, 0, 1), (9.3, 14.9, 0, 1), (-28, 19.8, 0, 1), (-50, 19.8, 0, 1), (30, 19.8, 0, 1), (48.6, 19.8, 0, 1), (77, 19.8, 0, 1), (-18, 28.2, 0, -1), (2, 28.2, 0, -1),
         (36, 28.2, 0, -1), (50, 28.2, 0, -1), (75, 28.2, 0, -1), (-43.6, 28.2, 0, -1), (11.4, -3, 1, 0), (19.8, -19, -1, 0), (11.4, 45, 1, 0), (19.8, 58, -1, 0), (54.6, -8, 1, 0), (69.8, -24, -1, 0), (54.6, 46, 1, 0), (69.8, 60, -1, 0),
         (-44.6, 41.4, 0, 0), (-33.4, 52.6, 0, 0), *district.LAMPS]
# x, z, size, turn, kind
TREES = [(-6.6, 14.3, 1.0, .3, 0), (6.3, 14.3, .95, 2.1, 1), (-12.6, 13.9, 1.1, 4.0, 1), (10.1, 16.6, .9, 1.2, 0), (-13.9, 18.5, 1.05, 5.2, 0),
         *[(x, 29.2, 1.0 + .16 * math.sin(x * 1.7), x * 1.3, i % 2) for i, x in enumerate(
             (-150, -138, -126, -114, -93, -83, -74, -65, -56.5, -48, -33, -25.5, -14, -8.5, -2.5, 5.2, 24.5, 31, 41, 46.5, 78.5, 84, 90, 97, 105, 117, 129, 142))],
         *[(x, 18.6, 1.05 + .12 * math.sin(x), x * .7, i % 2) for i, x in enumerate((-34.5, -43.5, -56, -65, -75, -86, -98, -111, -125, -140))],
         *[(x, 19.3, 1.0 + .12 * math.sin(x), x * .7, i % 2) for i, x in enumerate((26.6, 35, 44.5, 80.5, 86.5, 92, 98, 106, 117, 131, 146))],
         *[(20.35, z, 1.0 + .1 * math.sin(z), z, i % 2) for i, z in enumerate((11, 2, -11, -27, -38, -52, -68, -86, -106))],
         *[(11.15, z, .92 + .06 * math.sin(z), z * 2, i % 2) for i, z in enumerate((4, -9.5, -22, -35, -50, -66, -84, -104))],
         *[(11.15, z, 1.0, z, i % 2) for i, z in enumerate((37, 52, 62, 74, 88, 104, 120, 146))], *[(20.0, z, 1.05, z, i % 2) for i, z in enumerate((39, 49, 68, 80, 96, 114, 134))],
         *[(54.35, z, .95, z, i % 2) for i, z in enumerate((10, -2, -16, -30, -46, -64, -84, 38, 54, 66, 80, 98, 118))],
         *[(70.05, z, 1.0, z * 2, i % 2) for i, z in enumerate((6, -9, -33, -50, -70, -92, 36, 50, 70, 86, 104, 126))],
         # the park
         *[(x, z, 1.15 + .2 * math.sin(x + z), x, (i + i // 3) % 2) for i, (x, z) in enumerate(
             ((-53.5, 35), (-48.5, 35.6), (-29.5, 35.2), (-24.6, 36.2), (-53.6, 42.5), (-52.8, 51.8), (-25, 43.5), (-29.8, 40.4), (-24.8, 52), (-30.5, 56.5),
              (-25.2, 60.5), (-33.2, 62.6), (-44.2, 57.2), (-43.2, 63.4), (-54.2, 63.6), (-47.5, 52.6)))], *district.trees()]


# ------------------------------------------------------------------ ground

def build_ground():
    near, far, new = Mesh('street'), Mesh('city'), Mesh('district')       # each has its own picture of the light: what is walked on gets the finer one
    blocks = []

    def at(x, z):
        if district.here(x, z):
            return new
        return near if -70 < x < 98 and -38 < z < 78 else far

    def ground(x0, x1, z0, z1, y, material, s, chunk=10.0):
        nx, nz = max(1, round((x1 - x0) / chunk)), max(1, round((z1 - z0) / chunk))
        for i in range(nx):
            for j in range(nz):
                a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
                c, d = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
                at((a + b) / 2, (c + d) / 2).quad([(a, y, d), (b, y, d), (b, y, c), (a, y, c)], [(a / s, -d / s), (b / s, -d / s), (b / s, -c / s), (a / s, -c / s)], material)

    (ma, mb), (ca, cb), (wa, wb) = MAIN, CROSS, WIDE
    ground(-FAR, FAR, ma, mb, ROAD_Y, 'asphalt', 3.6)
    ground(ca, cb, -FAR, ma, ROAD_Y, 'asphalt', 3.6)
    ground(ca, cb, mb, FAR, ROAD_Y, 'asphalt', 3.6)
    ground(wa, wb, -FAR, ma, ROAD_Y, 'asphalt', 3.6)
    ground(wa, wb, mb, FAR, ROAD_Y, 'asphalt', 3.6)
    ground(PARK['x0'], PARK['x1'], PARK['z0'], ma, ROAD_Y, 'asphalt', 3.6)
    pave = lambda *a: ground(*a, PAVE_Y, 'pavement', 2.4)  # noqa: E731
    pave(-FAR, -14, 8.5, ma)
    pave(-14, PARK['x0'], 15.2, ma)
    pave(PARK['x1'], ca, 15.2, ma)
    pave(9.2, ca, -FAR, 8.5)
    pave(cb, 23, -FAR, 14)
    pave(cb, wa, 14, ma)
    pave(wb, FAR, 14, ma)
    for a, b in ((51.5, wa), (wb, 73.0)):
        pave(a, b, -FAR, 14)
        pave(a, b, 32, FAR)
    (sx, _), (_, ez) = district.D['roads']['janub'][0], district.D['roads']['sharq'][0]      # where the winding road begins and ends
    h = district.HALF
    pave(-FAR, sx - h, mb, 32)
    pave(sx + h, ca, mb, 32)
    pave(cb, wa, mb, 32)
    pave(wb, FAR, mb, 32)
    pave(9.0, ca, 32, ez - h)
    pave(9.0, ca, ez + h, FAR)
    pave(cb, 22.0, 32, FAR)

    # ---- the park: grass, paths, the round place with the fountain
    (gx0, gx1, gz0, gz1), (cx, cz, cr) = PARK_BOX, PLAZA
    ground(gx0 - 2, gx1 + 2, gz0, gz1 + 1, PAVE_Y, 'grass', 3.0, 8.0)

    def path(x0, x1, z0, z1):
        ground(x0, x1, z0, z1, PAVE_Y + .02, 'pavement', 2.4, 8.0)
    path(cx - 2, cx + 2, gz0, cz - cr + .4)
    path(cx - 1.5, cx + 1.5, cz + cr - .4, 64.5)
    path(gx0 + 2.4, cx - cr + .4, cz - 1.4, cz + 1.4)
    path(cx + cr - .4, gx1 - 2.4, cz - 1.4, cz + 1.4)
    for i in range(0, 40, 2):
        a = [2 * math.pi * (i + k) / 40 for k in range(3)]
        q = [(cx, cz)] + [(cx + math.cos(t) * cr, cz + math.sin(t) * cr) for t in a[::-1]]
        near.quad([(x, PAVE_Y + .03, z) for x, z in q], [(x / 2.4, -z / 2.4) for x, z in q], 'pavement')
    ground(-55.0, -44.9, 54.2, 63.6, PAVE_Y + .015, 'sand', 3.0, 6.0)

    def hedge(x0, x1, z0, z1):
        n = max(1, round(max(x1 - x0, z1 - z0) / 6))
        for i in range(n):
            a, b = (x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n) if x1 - x0 > z1 - z0 else (x0, x1)
            c, d = (z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n) if x1 - x0 <= z1 - z0 else (z0, z1)
            near.box((a, PAVE_Y, c), (b, .72, d), 'hedge', 'y', r=.10)
        blocks.append(((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))
    hedge(gx0, cx - GATE - .4, gz0 + .05, gz0 + .75)
    hedge(cx + GATE + .4, gx1, gz0 + .05, gz0 + .75)
    hedge(gx0, gx0 + .7, gz0 + .75, gz1)
    hedge(gx1 - .7, gx1, gz0 + .75, gz1)
    hedge(gx0 + .7, gx1 - .7, gz1 - .7, gz1)

    def kerb(xa, za, xb, zb, lo=ROAD_Y):          # its road side looks to the right of the way from a to b
        n = max(1, round(max(abs(xb - xa), abs(zb - za)) / 12))
        dx, dz = np.sign(xb - xa), np.sign(zb - za)
        rx, rz = -dz * .15, dx * .15
        for i in range(n):
            a, b = (xa + (xb - xa) * i / n, za + (zb - za) * i / n), (xa + (xb - xa) * (i + 1) / n, za + (zb - za) * (i + 1) / n)
            ln, t = 12 / 2.4, PAVE_Y + .012
            m = at(*a)
            m.quad([(b[0], lo, b[1]), (a[0], lo, a[1]), (a[0], t, a[1]), (b[0], t, b[1])][::-1], [(0, 0), (ln, 0), (ln, .06), (0, .06)][::-1], 'granite')
            m.quad([(a[0], t, a[1]), (a[0] - rx, t, a[1] - rz), (b[0] - rx, t, b[1] - rz), (b[0], t, b[1])][::-1], [(0, 0), (0, .06), (ln, .06), (ln, 0)][::-1], 'granite')

    kerb(-FAR, ma, PARK['x0'], ma)
    kerb(PARK['x0'], ma, PARK['x0'], PARK['z0'] - .18)
    kerb(PARK['x1'], PARK['z0'] - .18, PARK['x1'], ma)
    kerb(PARK['x1'], ma, ca, ma)
    kerb(ca, ma, ca, -FAR)
    kerb(cb, -FAR, cb, ma)
    kerb(cb, ma, wa, ma)
    kerb(wa, ma, wa, -FAR)
    kerb(wb, -FAR, wb, ma)
    kerb(wb, ma, FAR, ma)
    kerb(FAR, mb, wb, mb)
    kerb(wb, mb, wb, FAR)
    kerb(wa, FAR, wa, mb)
    kerb(wa, mb, cb, mb)
    kerb(cb, mb, cb, FAR)
    kerb(ca, FAR, ca, ez + h)
    kerb(ca, ez - h, ca, mb)
    kerb(ca, mb, sx + h, mb)
    kerb(sx - h, mb, -FAR, mb)
    district.build_ground(new, far, blocks, ground, kerb)

    # ---- paint on the road
    def paint(x0, x1, z0, z1):
        y = ROAD_Y + .008
        at(x0, z0).quad([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'marking')

    mid, cm = sum(MAIN) / 2, sum(CROSS) / 2
    for i in range(int((FAR + 9) / 5)):
        paint(5 - 5 * i, 8 - 5 * i, mid - .06, mid + .06) if 5 - 5 * i > -FAR else None
    for i in range(int((FAR - 24) / 5)):
        if not wa - 6 < 24 + 5 * i < wb + 3.4:
            paint(24 + 5 * i, 27 + 5 * i, mid - .06, mid + .06)
        paint(cm - .06, cm + .06, 33 + 5 * i, 36 + 5 * i)
    for i in range(34):
        paint(cm - .06, cm + .06, 12 - 5 * i, 15 - 5 * i)
    for k in range(7):                            # zebra crossings on all four sides
        z = ma + .55 + k * 1.0
        paint(9.5, 11.5, z, z + .5)
        paint(19.7, 21.7, z, z + .5)
        x = ca + .55 + k * 1.0
        paint(x, x + .5, 17.9, 19.9)
        paint(x, x + .5, 28.1, 30.1)
    paint(8.6, 8.95, mid + .15, mb - .2)           # stop lines
    paint(22.25, 22.6, ma + .2, mid - .15)
    paint(ca + .2, cm - .15, 16.95, 17.3)
    paint(cm + .15, cb - .2, 30.7, 31.05)
    wm, lane = (wa + wb) / 2, (wb - wa) / 4        # the wide road: a double line in the middle, dashes between the lanes
    for a, b in ((-FAR, 16.9), (31.1, FAR)):
        n = round((b - a) / 12)
        for i in range(n):
            for o in (-.16, .06):
                paint(wm + o, wm + o + .10, a + (b - a) * i / n, a + (b - a) * (i + 1) / n)
    for i in range(int((FAR - 34) / 5)):
        for o in (-lane, lane):
            paint(wm + o - .06, wm + o + .06, 34 + 5 * i, 37 + 5 * i)
            paint(wm + o - .06, wm + o + .06, 11 - 5 * i, 14 - 5 * i)
    for k in range(7):
        z = ma + .55 + k * 1.0
        paint(wa - 2.3, wa - .3, z, z + .5)
        paint(wb + .3, wb + 2.3, z, z + .5)
    for k in range(14):
        x = wa + .45 + k * 1.0
        paint(x, x + .5, 17.9, 19.9)
        paint(x, x + .5, 28.1, 30.1)
    paint(wa - 3.2, wa - 2.85, mid + .15, mb - .2)
    paint(wb + 2.85, wb + 3.2, ma + .2, mid - .15)
    paint(wa + .2, wm - .25, 16.95, 17.3)
    paint(wm + .25, wb - .2, 30.7, 31.05)
    for i in range(PARK['bays'] + 1):
        x = PARK['x0'] + BAY * i
        x = min(max(x, PARK['x0'] + .06), PARK['x1'] - .06)
        paint(x - .05, x + .05, PARK['z0'] + .1, ma - .25)

    # ---- houses
    inside = lambda x0, x1, z0, z1: x1 > LIMIT[0] and x0 < LIMIT[1] and z1 > LIMIT[2] and z0 < LIMIT[3]  # noqa: E731

    def house(x0, x1, z0, z1, floors, tone, faces, shops=True):
        g, top = PAVE_Y + 4.0 if shops else PAVE_Y, 0
        top = g + 3.2 * floors
        sides = dict(z=[(x1, z0), (x0, z0)], Z=[(x0, z1), (x1, z1)], x=[(x0, z0), (x0, z1)], X=[(x1, z1), (x1, z0)])
        for k in faces:
            (ax, az), (bx, bz) = sides[k]
            full = abs(bx - ax) + abs(bz - az)
            n = max(1, round(full / 12.8))
            for i in range(n):
                p, q = [(ax + (bx - ax) * t, az + (bz - az) * t) for t in (i / n, (i + 1) / n)]
                if shops:
                    u0 = (3 * i + len(k + tone) + int(abs(x0))) % 6 / 6
                    far.quad([(p[0], PAVE_Y, p[1]), (q[0], PAVE_Y, q[1]), (q[0], g, q[1]), (p[0], g, p[1])], [(u0, 0), (u0 + .5, 0), (u0 + .5, 1), (u0, 1)], 'shopfronts')
                for lo in range(0, floors, 4):
                    hi = min(lo + 4, floors)
                    far.quad([(p[0], g + 3.2 * lo, p[1]), (q[0], g + 3.2 * lo, q[1]), (q[0], g + 3.2 * hi, q[1]), (p[0], g + 3.2 * hi, p[1])],
                             [(i, 0), (i + 1, 0), (i + 1, (hi - lo) / 4), (i, (hi - lo) / 4)], tone)
        far.box((x0 - .3, top, z0 - .3), (x1 + .3, top + .5, z1 + .3), 'panel', r=0)
        if inside(x0, x1, z0, z1):
            blocks.append(((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))

    def wall(x0, x1, z0, z1):                      # closes a gap between two houses
        near.box((x0, PAVE_Y, z0), (x1, 2.3, z1), 'panel', 'y', r=.01)
        blocks.append(((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))

    house(-27, -14, -8, 8.5, 4, 'facade_b', 'ZxXz')
    house(-58, -29, -8, 10, 5, 'facade_a', 'ZXxz')
    house(-98, -61, -8, 9, 6, 'facade_c', 'ZXxz')
    house(-FAR, -102, -8, 10, 5, 'facade_b', 'ZXz')
    house(23, 51.5, -8, 14, 4, 'facade_b', 'xXZz')
    house(73, 106, -8, 14, 6, 'facade_c', 'ZxzX')
    house(106, FAR, -8, 14, 5, 'facade_a', 'Zxz')
    house(23, 51.5, -44, -14, 6, 'facade_a', 'xXZz')
    house(23, 51.5, -88, -48, 5, 'facade_b', 'xXZz')
    district.tower(far, 23, 51.5, -130, -92, 22, 'tower_b')
    house(73, 100, -46, -14, 5, 'facade_b', 'xZXz')
    district.tower(far, 73, 100, -90, -48, 26, 'tower_a')
    house(73, 100, -134, -90, 5, 'facade_c', 'xZXz')
    house(-10, 9.2, -46, -14.1, 5, 'facade_c', 'XZxz')
    house(-10, 9.2, -90, -50, 6, 'facade_a', 'XZxz')
    house(-10, 9.2, -130, -94, 4, 'facade_b', 'XZxz')
    house(-92, -58, 32, 48, 5, 'facade_b', 'zxXZ')
    house(-FAR, -120, 32, 46, 7, 'facade_c', 'zXZ')
    house(-FAR, -122, 50, 82, 8, 'facade_a', 'zXZ')
    house(-92, -58, 52, 84, 6, 'facade_a', 'zxXZ')
    house(-56, -24, 67, 84, 6, 'facade_c', 'zxXZ', False)
    house(-20, 9, 32, 46, 5, 'facade_a', 'zXxZ')
    house(-20, 9, 50, 84, 4, 'facade_b', 'zXxZ')
    house(-20, 9, 88, 120, 6, 'facade_c', 'zXxZ')
    house(22, 51.5, 32, 48, 6, 'facade_c', 'zxXZ')
    house(73, 104, 32, 48, 5, 'facade_a', 'zxXZ')
    house(104, FAR, 32, 48, 6, 'facade_b', 'zxZ')
    house(22, 51.5, 54, 84, 5, 'facade_a', 'zxXZ')
    house(22, 51.5, 88, 124, 4, 'facade_b', 'zxXZ')
    house(22, 51.5, 128, FAR, 6, 'facade_c', 'zxX')
    house(73, 100, 48, 86, 7, 'facade_c', 'zxXZ')
    house(73, 100, 86, 128, 5, 'facade_b', 'zxXZ')
    house(73, 100, 128, FAR, 6, 'facade_a', 'zxX')
    district.tower(far, 47, 78, 161, 181, 28, 'tower_a')
    house(47, 78, -176, -161, 7, 'facade_a', 'ZxX')
    house(-176, -161, 8, 46, 7, 'facade_a', 'XzZ')    # the ends of the roads
    house(161, 176, 8, 46, 7, 'facade_c', 'xzZ')
    house(3, 28, 161, 176, 6, 'facade_a', 'zxX')
    house(3, 28, -176, -161, 6, 'facade_b', 'ZxX')
    wall(-29, -27, 8.5, 8.7)
    wall(-61, -58, 8.7, 8.9)
    wall(22.8, 23.0, -14, -8)
    wall(51.5, 51.7, -14, -8)
    wall(72.8, 73.0, -14, -8)
    wall(51.5, 51.7, 48, 54)
    wall(-58, -56, 31.8, 32.0)
    wall(-22, -20, 31.8, 32.0)
    wall(21.8, 22.0, 48, 54)
    wall(9.0, 9.2, 46, 50)
    wall(-58, -57.8, 48, 52)
    wall(-24, -20, 66.2, 66.4)
    m = near

    # ---- traffic lights, street lamps, the parking sign
    def pole(x, z, h, r=.055, n=10, y0=PAVE_Y):
        m = at(x, z)
        p = [(x + math.cos(2 * math.pi * i / n) * r, z + math.sin(2 * math.pi * i / n) * r) for i in range(n + 1)]
        for a, b in zip(p, p[1:]):
            m.quad([(b[0], y0, b[1]), (a[0], y0, a[1]), (a[0], y0 + h, a[1]), (b[0], y0 + h, b[1])], [(0, 0), (.1, 0), (.1, 1), (0, 1)], 'iron')

    lamps = Mesh('signals')
    posts = [(*p, 'm', 'c') for p in ((11.15, 19.55, 1, -1), (20.05, 19.55, 1, 1), (11.15, 28.45, -1, -1), (20.05, 28.45, -1, 1))]
    posts += [(*p, 'a', 'b') for p in ((wa - .65, 19.55, 1, -1), (wb + .65, 19.55, 1, 1), (wa - .65, 28.45, -1, -1), (wb + .65, 28.45, -1, 1))]
    for x, z, fx, fz, along, across in posts:
        pole(x, z, 3.55)
        for group, (dx, dz) in ((along, (fx, 0)), (across, (0, fz))):     # one head for each road
            c = (x + dx * .17, z + dz * .17)
            hx, hz = (.10, .17) if dx else (.17, .10)
            m.box((c[0] - hx, PAVE_Y + 2.45, c[1] - hz), (c[0] + hx, PAVE_Y + 3.45, c[1] + hz), 'black', r=.02)
            for i, k in enumerate('gyr'):
                y, o = PAVE_Y + 2.63 + .32 * i, .115
                q = []
                for a in range(12):
                    t = 2 * math.pi * a / 12
                    side = math.cos(t) * .105
                    q.append((c[0] + dx * o, y + math.sin(t) * .105, c[1] - dx * side) if dx else (c[0] + dz * side, y + math.sin(t) * .105, c[1] + dz * o))
                for a in range(0, 10, 2):
                    lamps.quad([q[0], q[a + 1], q[a + 2], q[min(a + 3, 11)]] if a else [q[0], q[1], q[2], q[3]], [(0, 0)] * 4, group + k)
                lo, hi = (c[0] - .12, c[1] - .12), (c[0] + .12, c[1] + .12)
                if dx:
                    xa, xb = sorted((c[0] + dx * .10, c[0] + dx * .26))
                    m.box((xa, y + .115, lo[1]), (xb, y + .13, hi[1]), 'black', r=0)
                else:
                    za, zb = sorted((c[1] + dz * .10, c[1] + dz * .26))
                    m.box((lo[0], y + .115, za), (hi[0], y + .13, zb), 'black', r=0)
    pools = []
    for x, z, dx, dz in LAMPS:
        short = abs(dx) + abs(dz) == 0
        h = 3.7 if short else 6.4
        pole(x, z, h, .07)
        blocks.append((x, z, .16, .16))
        ex, ez = x + dx * 1.5, z + dz * 1.5
        if dx and dz:                             # over the winding road
            tube(at(x, z), (x, PAVE_Y + 6.36, z), (ex, PAVE_Y + 6.36, ez), .035, 'iron', 6)
            at(x, z).box((-.34, 6.27, -.13), (.34, 6.37, .13), 'dark', xf=At(ex, ez, math.atan2(-dz, dx)))
        elif short:
            m.box((x - .16, PAVE_Y + h, z - .16), (x + .16, PAVE_Y + h + .26, z + .16), 'dark')
        else:
            m.box((min(x, ex) - .035, PAVE_Y + 6.33, min(z, ez) - .035), (max(x, ex) + .035, PAVE_Y + 6.40, max(z, ez) + .035), 'iron', r=0)
            hx, hz = (.34, .13) if dx else (.13, .34)
            m.box((ex - hx, PAVE_Y + 6.27, ez - hz), (ex + hx, PAVE_Y + 6.37, ez + hz), 'dark')
        pools.append([round(ex, 2), round(ez, 2)])
    blocks += [(8.75, 15.5, .1, .1)] + [(x, z, .14, .14) for x in (11.15, 20.05, wa - .65, wb + .65) for z in (19.55, 28.45)]
    pole(8.75, 15.5, 2.5, .035)
    m.box((8.45, PAVE_Y + 1.9, 15.44), (9.05, PAVE_Y + 2.5, 15.463), 'blueboard', r=0)
    m.box((8.48, PAVE_Y + 1.93, 15.43), (9.02, PAVE_Y + 2.47, 15.4395), 'marking', 'Z', r=0)
    m.box((8.50, PAVE_Y + 1.95, 15.425), (9.00, PAVE_Y + 2.45, 15.4295), 'blueboard', 'Z', r=0)
    for x0, x1, y0, y1 in ((8.80, 8.87, 2.02, 2.38), (8.67, 8.80, 2.32, 2.38), (8.67, 8.80, 2.16, 2.22), (8.62, 8.69, 2.19, 2.35)):     # the letter P
        m.box((x0, PAVE_Y + y0, 15.418), (x1, PAVE_Y + y1, 15.4245), 'marking', 'Z', r=0)
    return near, far, new, lamps, blocks, pools


# ------------------------------------------------------------------ trees

def build_tree(kind):
    """Trunk and branches, and leafy twigs on cards. The light in the crown is kept in vertex colours."""
    rng = np.random.default_rng(40 + kind)
    wood, leaf = Mesh(f'tree_wood_{kind}'), Mesh(f'tree_leaf_{kind}')
    H = 5.9 if kind == 0 else 6.8
    crown = np.array([0, H * .63, 0])
    size = np.array([2.15, 2.05, 2.15]) if kind == 0 else np.array([1.65, 2.75, 1.65])

    def limb(a, b, ra, rb, n=7):
        ax = (b - a) / np.linalg.norm(b - a)
        u = np.cross(ax, [.3, .1, 1.0])
        u /= np.linalg.norm(u)
        v = np.cross(ax, u)
        c = lambda o, r, i: o + (u * math.cos(2 * math.pi * i / n) + v * math.sin(2 * math.pi * i / n)) * r  # noqa: E731
        for i in range(n):
            nr = [(c(a, 1, j) - a) for j in (i, i + 1, i + 1, i)]
            wood.n[len(wood.f)] = tuple(nr)
            wood.quad([c(a, ra, i), c(a, ra, i + 1), c(b, rb, i + 1), c(b, rb, i)], [(0, 0)] * 4, 'bark')

    top = np.array([.08, H * .55, -.05])
    mid = np.array([.05, H * .28, .03])
    limb(np.zeros(3), mid, .15, .115)
    limb(mid, top, .115, .07)
    for i in range(7):
        a = i * 2.4 + kind
        s = mid + (top - mid) * (.15 + .12 * i)
        limb(s, crown + size * .62 * np.array([math.cos(a), -.15 + .13 * i, math.sin(a)]), .05, .018, 5)
    lumps = [crown + size * .52 * d / np.linalg.norm(d) * rng.uniform(.7, 1.0) for d in rng.normal(size=(11, 3)) * (1, .8, 1)] + [crown]
    sun = -np.array(SUN) / np.linalg.norm(SUN)
    cols = []
    for i in range(330):
        c = lumps[i % len(lumps)]
        d = rng.normal(size=3)
        d /= np.linalg.norm(d)
        p = c + d * size * .46 * rng.uniform(.55, 1.0) ** .5
        out = (p - crown) / size
        depth = np.linalg.norm(out)
        nrm = out / depth * .7 + d * .5 + rng.normal(size=3) * .35
        nrm /= np.linalg.norm(nrm)
        u = np.cross(nrm, rng.normal(size=3))
        u /= np.linalg.norm(u)
        v, r = np.cross(nrm, u), rng.uniform(.46, .68)
        cx, cy = (rng.integers(0, 2) * .5, rng.integers(0, 2) * .5)
        leaf.quad([p - u * r - v * r, p + u * r - v * r, p + u * r + v * r, p - u * r + v * r],
                  [(cx, cy), (cx + .5, cy), (cx + .5, cy + .5), (cx, cy + .5)], 'leaves')
        tint = rng.uniform(.90, 1.10)
        for q in leaf.v[-4:]:
            o = (np.array(q) - crown) / size
            g = np.linalg.norm(o) + 1e-6
            side = .5 + .5 * (o / g) @ sun
            lum = (.20 + .34 * np.clip(g, 0, 1.1) ** 2 * (.5 + .5 * o[1] / g) + .72 * np.clip(g, 0, 1.15) ** 2 * side ** 1.5) * tint
            cols.append((lum * 1.05, lum, lum * .80, 1))
    lo = leaf.build()
    ca = lo.data.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    ca.data.foreach_set('color', np.array(cols, np.float32).ravel())
    return wood.build(), lo


def leaf_material():
    """In the bake the twigs let the light through between the leaves."""
    m = MATS['leaves']
    nt = m.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    sh = next(n for n in nt.nodes if n.type == 'BSDF_DIFFUSE')
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    mix, clear = nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeBsdfTransparent')
    nt.links.new(tex.outputs['Alpha'], mix.inputs[0])
    nt.links.new(clear.outputs[0], mix.inputs[1])
    nt.links.new(sh.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])


def build_dome():
    """The sky. Its lowest row of pixels is the horizon."""
    d, R, n, k = Mesh('backdrop'), 330.0, 48, 14
    p = lambda i, j: (math.cos(2 * math.pi * i / n) * math.cos(math.pi / 2 * j / k) * R, math.sin(math.pi / 2 * j / k) * R - 1.5,  # noqa: E731
                      math.sin(2 * math.pi * i / n) * math.cos(math.pi / 2 * j / k) * R)
    for i in range(n):
        d.quad([(p(i, 0)[0], -40, p(i, 0)[2]), (p(i + 1, 0)[0], -40, p(i + 1, 0)[2]), p(i + 1, 0), p(i, 0)], [(i / n, .002), ((i + 1) / n, .002), ((i + 1) / n, .003), (i / n, .003)], 'backdrop')
        for j in range(k):
            d.quad([p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)],
                   [(i / n, .003 + .99 * j / k), ((i + 1) / n, .003 + .99 * j / k), ((i + 1) / n, .003 + .99 * (j + 1) / k), (i / n, .003 + .99 * (j + 1) / k)], 'backdrop')
    return d.build()


def build_street():
    """Returns (two baked meshes, parts to export, copies that only throw shadows, numbers for the app)."""
    make_city_materials()
    near, far, new, lamps, blocks, pools = build_ground()
    street, city, quarter = (q.build('pack', margin=.0015) for q in (near, far, new))
    things, more, seats = build_things()
    places, round_places = district.build_places()
    cars = build_cars()
    big = {k: build_big(k) for k in BIG}
    wheels = [build_wheel(), build_wheel(True)]
    leaf_material()
    trees = [build_tree(k) for k in (0, 1)]
    shades, parked = [], []

    def copy(ob, x, y, z, yaw, size=(1, 1, 1)):
        o = link(bpy.data.objects.new('b_' + ob.name, ob.data))
        o.location, o.rotation_euler, o.scale = tuple(to_bl((x, y, z))), (0, 0, yaw), size
        shades.append(o)

    for model, bay, color, dx, turned in PARKED:
        x, z, yaw = PARK['x0'] + BAY * (bay + .5) + dx, 17.75, math.pi / 2 * (-1 if turned else 1)
        parked.append(dict(model=model, x=round(x, 3), z=z, yaw=round(yaw, 4), color=color))
    for x, z, s, turn, kind in TREES:
        for ob in trees[kind]:
            copy(ob, x, PAVE_Y, z, turn, (s, s, s))
    copy(things, 0, 0, 0, 0)
    copy(places, 0, 0, 0, 0)
    export = [*cars.values(), *big.values(), things, places, build_plane(), *wheels, lamps.build(), *[o for t in trees for o in t], build_dome()]
    for o in export:
        o.hide_render = True

    export[-1].visible_shadow = export[-1].visible_diffuse = False      # the sky must not stop the sun
    light('SUN', (0, 60, 40), 4.6, (1.0, .95, .86), SUN, angle=math.radians(1.2))
    data = dict(road=ROAD_Y, pavement=PAVE_Y, parked=parked, paints={k: list(v) for k, v in PAINTS.items()},
                trees=[[round(v, 3) for v in t] for t in TREES],
                blocks=[[round(float(v), 3) for v in b] for b in (*blocks, *more, *round_places)], closed=[list(c) for c in CLOSED],
                lamps=[p for p in pools if not district.here(*p)], lamps2=[p for p in pools if district.here(*p)], seats=seats, limit=LIMIT,
                boards=[dict(id=i, pos=[round(x, 3), round(y, 3), round(z, 3)], w=w, h=h, yaw=round(t, 4)) for i, x, y, z, w, h, t in BOARDS],
                cars={k: dict(length=c['L'], width=2 * c['W'], wheel=c['wheel'], tyre=c['tyre'], track=track(c), axles=list(c['axles'])) for k, c in (CARS | BIG).items()})
    return street, city, quarter, export, shades, data
