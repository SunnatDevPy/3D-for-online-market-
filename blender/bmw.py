"""Ten BMWs after the owner's own pack (scripts/generate_bmw_traffic_pack.py: E30 M3, E34 M5, E38, E39 M5, E46 M3, E60 M5, F90 M5, G82 M4,
X5 M, X6 M): its measures, colours, grilles, lamps and wings, but with a smooth body and the wheels inside the arches."""
import math

import numpy as np

from benz import cladding, like, rails
from car_shapes import CARS
from mathutils import Vector
from skin import ring


def low_car(L, W, H, base, wheel, tyre, glass, lip, two=False, **own):
    """A saloon or a coupe. glass: foot of the windscreen, front and rear end of the roof, foot of the rear window. lip: height of the bonnet's lip."""
    e, k = L / 2, H / 1.45
    front = e - .45 * (L - base)
    xw, xf, xr, xb = glass
    deck = [(-e, .975 * k), (-e + .33, 1.01 * k), (-1.3, 1.015 * k), (.8, .985 * k), (1.4, .95 * k), (e - .30, .885 * k), (e, (lip + .06) * k)]
    foot, back = .95 * k, .985 * k
    s = dict(L=L, W=W, wheel=wheel, tyre=tyre, axles=(round(front - base, 3), round(front, 3)), flare=.03, nose=.12, tail=.08, bow=(.17, .08), lean=(.06, .06),
             low=[(-e, .24), (-e + .42, .185), (e - .42, .175), (e, .20)],
             belt=[(-e, .865 * k), (-e + .38, .93 * k), (-1.2, .935 * k), (0, .91 * k), (1.1, .885 * k), (e - .45, .835 * k), (e, lip * k)], deck=deck,
             roof=[(xb, back), (xb + (xr - xb) * .5, back + (H - back) * .47), (xr, H - .07), (xr + (xf - xr) * .55, H), (xf, H - .022), (xf + (xw - xf) * .42, foot + (H - foot) * .66), (xw, foot)],
             front=(xf + .07, xw - .12), back=(xb + .13, xr + .04), side=((xb + .42, xr - .06), xw - .22), tumble=.21, top='paint')
    s |= dict(posts=(-.46,), doors=(-.48, xw - .24)) if two else dict(posts=(-.17,), doors=(-1.06, -.11, xw - .24))
    return s | own


CARS |= dict(
    bmw_e30=low_car(4.35, .84, 1.37, 2.56, .315, .22, (1.02, .20, -.78, -1.36), .76, True, flare=.045, nose=.06, tail=.05, bow=(.06, .05), lean=(-.02, .03), tumble=.18, corner=4.2, bend=.16),
    bmw_e34=low_car(4.72, .875, 1.40, 2.76, .325, .23, (1.10, .22, -.98, -1.62), .755, flare=.018, nose=.08, tail=.06, bow=(.08, .06), lean=(-.01, .04), tumble=.19, corner=4.0, bend=.18),
    bmw_e38=low_car(5.12, .93, 1.43, 3.07, .340, .24, (1.16, .22, -1.10, -1.80), .745, flare=.012, nose=.09, tail=.07, bow=(.11, .07), lean=(.01, .05), trim='rim', doors=(-1.16, -.13, .92)),
    bmw_e39=low_car(4.78, .90, 1.42, 2.83, .340, .24, (1.10, .16, -.98, -1.70), .735, flare=.020, nose=.10, tail=.07, bow=(.13, .07), lean=(.02, .05)),
    bmw_e46=low_car(4.49, .89, 1.36, 2.73, .335, .25, (1.00, .10, -.82, -1.58), .725, True, flare=.040, nose=.12, bow=(.15, .07), lean=(.04, .06), tumble=.23),
    bmw_e60=low_car(4.86, .925, 1.45, 2.89, .350, .26, (1.12, .14, -1.00, -1.80), .745, flare=.028, nose=.12, bow=(.17, .08), lean=(.05, .06)),
    bmw_f90=low_car(4.97, .95, 1.46, 2.98, .360, .28, (1.14, .12, -1.04, -1.92), .76, flare=.030, nose=.12, bow=(.19, .09), lean=(.05, .07), top='carbon'),
    bmw_g82=low_car(4.79, .945, 1.38, 2.86, .355, .29, (1.06, .04, -.88, -1.86), .77, True, flare=.045, nose=.12, bow=(.18, .09), lean=(.03, .08), tumble=.24, top='carbon'),
    bmw_x5=like('gls', 4.94, 1.005, 1.75, .400, .30, flare=.035, nose=.10, bow=(.15, .07), lean=(.03, .02), axles=(-1.53, 1.44)),
    bmw_x6=like('gle', 4.94, 1.01, 1.68, .400, .31, flare=.035, nose=.10, bow=(.15, .08), lean=(.03, .04), axles=(-1.53, 1.44)))

# kidneys: (inner z, outer z, bottom, top) in parts of half the width and of the height of the nose
OWN = dict(
    bmw_e30=dict(kidney=(.030, .135, .62, 1.02), frame='rim', lamps='quad', tail='block', wing='e30', pipes=(.50, .030, 2, (1,)), strip=1),
    bmw_e34=dict(kidney=(.030, .165, .62, 1.02), frame='rim', lamps='quad', tail='L', wing='lip', pipes=(.46, .032, 2, (1,)), strip=1),
    bmw_e38=dict(kidney=(.030, .205, .64, 1.03), frame='rim', lamps='angel', tail='L', pipes=(.58, .034, 1, (1, -1)), chrome=1),
    bmw_e39=dict(kidney=(.030, .205, .62, 1.03), frame='rim', lamps='angel', tail='modern', wing='lip', pipes=(.50, .036, 2, (1, -1))),
    bmw_e46=dict(kidney=(.030, .205, .62, 1.03), frame='carbon', lamps='angel', tail='modern', wing='duck', pipes=(.44, .038, 2, (1, -1)), dome=1, gill=1),
    bmw_e60=dict(kidney=(.030, .225, .58, 1.02), frame='rim', lamps='hawk', tail='modern', wing='lip', pipes=(.50, .038, 2, (1, -1)), gill=1),
    bmw_f90=dict(kidney=(.022, .275, .56, 1.02), frame='carbon', lamps='double', tail='slim', wing='duck', pipes=(.50, .042, 2, (1, -1)), dome=1, gill=1),
    bmw_g82=dict(kidney=(.020, .225, .20, 1.02), frame='carbon', lamps='double', tail='slim', wing='duck', pipes=(.48, .042, 2, (1, -1)), dome=1, gill=1),
    bmw_x5=dict(kidney=(.022, .290, .52, 1.02), frame='carbon', lamps='double', tail='slim', wing='roof', pipes=(.52, .042, 2, (1, -1)), dome=1, high=1),
    bmw_x6=dict(kidney=(.022, .290, .52, 1.02), frame='led', lamps='double', tail='long', wing='duck', pipes=(.52, .042, 2, (1, -1)), dome=1, high=1))


def badge(c, o, d, r=.041):
    """The round badge, laid flat on the skin where the ray from o along d meets it."""
    p, n, _, _ = c.tree.ray_cast(Vector(o), Vector(d))
    if n @ Vector(d) > 0:
        n = -n
    v = Vector((0, 0, 1)).cross(n).normalized()                        # up the bonnet or the lid
    u = n.cross(v)
    m = 24
    at = lambda q, t, h: p + (u * math.cos(t) + v * math.sin(t)) * q + n * h  # noqa: E731
    for i in range(m):
        a, b = 2 * math.pi * i / m, 2 * math.pi * (i + 1) / m
        c.two([at(r, a, -.012), at(r, b, -.012), at(r, b, .006), at(r, a, .006)], at(1, (a + b) / 2, 0) - p, 'rim')
        c.two([at(r * .92, a, .006), at(r, a, .006), at(r, b, .006), at(r * .92, b, .006)], n, 'rim')
        c.two([at(r * .62, a, .006), at(r * .92, a, .006), at(r * .92, b, .006), at(r * .62, b, .006)], n, 'black')
        c.two([p + n * .006, at(r * .62, a, .006), at(r * .62, b, .006), p + n * .006], n, 'white' if i // (m // 4) % 2 else 'f_blue')


def shelf(c, zmax, edge, material):
    """A wing that grows out of the skin and follows its bend. edge(z): front x, its height, rear x, upper and lower height there."""
    z = np.linspace(-zmax, zmax, 15)
    e = [edge(q) for q in z]
    for (za, (xa, ya, ra, ta, ba)), (zb, (xb, yb, rb, tb, bb)) in zip(zip(z, e), zip(z[1:], e[1:])):
        c.two([(xa, ya, za), (xb, yb, zb), (rb, tb, zb), (ra, ta, za)], (0, 1, 0), material)
        c.two([(ra, ta, za), (rb, tb, zb), (rb, bb, zb), (ra, ba, za)], (-1, 0, 0), material)
        c.two([(xa, ya - .02, za), (xb, yb - .02, zb), (rb, bb, zb), (ra, ba, za)], (0, -1, 0), material)
    for q, (x, y, r, t, b), s in ((z[0], e[0], -1), (z[-1], e[-1], 1)):
        c.two([(x, y, q), (r, t, q), (r, b, q), (x, y - .02, q)], (0, 0, s), material)


def road(c):
    s, o, W, e = c.s, OWN[c.name], c.s['W'], c.e
    lo, be, lo2, be2 = s['low'][-1][1], s['belt'][-1][1], s['low'][0][1], s['belt'][0][1]
    F = lambda p: [(z * W, lo + v * (be - lo)) for z, v in p]  # noqa: E731
    R = lambda p: [(z * W, lo2 + v * (be2 - lo2)) for z, v in p]  # noqa: E731
    z0, z1, v0, v1 = o['kidney']
    h, wide = v1 - v0, z1 - z0
    kind = o['lamps']
    old = kind in ('quad', 'angel')
    k = .16 * wide                                # rounded corners
    kidney = F([(z0 + k, v0), (z1 - 1.5 * k, v0), (z1 - .4 * k, v0 + .10 * h), (z1, v1 - .10 * h), (z1 - k, v1), (z0 + .6 * k, v1), (z0, v1 - .07 * h), (z0, v0 + .09 * h)])
    if old:
        cuts = [*c.hole('front', F([(-.50, .07), (.50, .07), (.46, .27), (-.46, .27)]), .24, False)]
        if c.name == 'bmw_e46' or c.name == 'bmw_e39':
            cuts += c.hole('front', F([(.60, .08), (.80, .11), (.79, .29), (.64, .27)]), .40)
    elif c.name == 'bmw_g82':
        cuts = [*c.hole('front', F([(.30, .07), (.50, .07), (.46, .30), (.30, .30)]), .24), *c.hole('front', F([(.58, .08), (.86, .13), (.84, .44), (.66, .40)]), .44)]
    else:
        cuts = [*c.hole('front', F([(-.46, .06), (.46, .06), (.40, .32), (-.40, .32)]), .24, False), *c.hole('front', F([(.54, .08), (.86, .13), (.84, .44), (.64, .38)]), .44)]
    yield [*c.hole('front', kidney, .13), *cuts]

    b = c.b
    if o.get('high'):
        cladding(c)
    # ---- nose
    if old:                                       # a dark band from lamp to lamp
        band = (.60, 1.0) if kind == 'quad' else (.70, 1.0)
        if kind == 'quad':
            b.paint('front', F([(z1 + .03, band[0]), (.90, band[0]), (.92, band[1]), (z1 + .03, band[1])]), 'black', least=.04)
            for i in range(4):
                v = band[0] + (band[1] - band[0]) * (i + .9) / 4.8
                b.line('front', F([(z1 + .05, v), (.43, v)]), .007, 'carbon')
        else:
            b.paint('front', F([(.40, .74), (.66, .70), (.93, .74), (.94, 1.02), (.66, 1.02), (.40, 1.0)]), 'carglass', least=.04)
        r = .46 * (band[1] - band[0]) * (be - lo)
        for z, q in ((.555, r), (.765, r)):
            (a, y), = F([(z, sum(band) / 2 + (.01 if kind == 'quad' else .02))])
            b.paint('front', ring((a, y), q), 'rim', least=.04)
            if kind == 'quad':
                b.paint('front', ring((a, y), q * .84), 'lamp', least=.04)
                b.paint('front', ring((a, y), q * .34, 12), 'rim', least=.04)
            else:
                b.paint('front', ring((a, y), q * .96), 'led', least=.04)
                b.paint('front', ring((a, y), q * .74), 'carglass', least=.04)
                b.paint('front', ring((a, y), q * .50, 14), 'lamp', least=.04)
    elif kind == 'hawk':
        b.paint('front', F([(.36, .78), (.60, .74), (.90, .92), (.95, 1.12), (.80, 1.10), (.62, 1.0), (.38, .95)]), 'carglass', least=.04)
        b.line('front', F([(.39, .92), (.62, .965), (.80, 1.06), (.93, 1.09)]), .013, 'led', least=.04)
        for z, v in ((.52, .85), (.70, .90)):
            (a, y), = F([(z, v)])
            b.paint('front', ring((a, y), .041), 'led', least=.04)
            b.paint('front', ring((a, y), .031), 'carglass', least=.04)
            b.paint('front', ring((a, y), .021, 14), 'lamp', least=.04)
    else:
        b.paint('front', F([(.38, .76), (.64, .72), (.92, .84), (.95, 1.04), (.68, .99), (.38, .95)]), 'carglass', least=.04)
        for z, v in ((.46, .0), (.69, .035)):     # two bent lights in each lamp
            b.line('front', F([(z - .005, .925 + v), (z, .80 + v), (z + .13, .81 + v * 1.6)]), .014, 'led', least=.04)
            b.paint('front', ring(F([(z + .075, .885 + v * 1.3)])[0], .019, 14), 'lamp', least=.04)
    b.line('front', [*kidney, kidney[0], kidney[1]], .017 if o['frame'] != 'led' else .012, o['frame'], least=.04)
    n = max(4, round(wide * W / (.021 if old else .026)))
    y0, y1 = kidney[0][1], kidney[4][1]
    for i in range(n):                            # upright bars
        z = (z0 + wide * (i + .8) / (n + .6)) * W
        x = min(c.place(e, y, z)[0] for y in (y0, y1)) - .024
        for sg in (1, -1):
            c.d.box((x - .05, y0 + .010, sg * z - .0035), (x, y1 - .010, sg * z + .0035), 'rim' if o['frame'] == 'rim' else 'carbon', r=0)
    if o.get('strip'):                            # bumpers with a rubber strip
        b.line('front', F([(-1, .50), (1, .50)]), .040, 'black', twin=False, least=.02)
        b.line('rear', R([(-1, .50), (1, .50)]), .040, 'black', twin=False, least=.02)
        b.line('side', [(s['axles'][0] + s['wheel'] + .07, lo + .30), (s['axles'][1] - s['wheel'] - .07, lo + .30)], .036, 'black')
    if not old:
        b.line('front', F([(-.50, .02), (.50, .02)]), .016, 'carbon', twin=False)
    badge(c, (e - .115, 3, 0), (0, -1, 0))

    # ---- bonnet
    hinge = s['front'][1] + .04
    b.line('top', [(e - .22, (z1 + .20) * W), (s['axles'][1], .66 * W), (hinge, .74 * W)], .008, 'black')
    if o.get('dome'):
        b.line('top', [(e - .24, (z1 - .01) * W), (hinge + .10, .36 * W)], .006, 'black')
    if o.get('gill'):                             # vents behind the front wheels
        x, y = s['axles'][1] - s['wheel'] - .115, lo + .40
        b.paint('side', [(x - .10, y), (x, y - .01), (x + .010, y + .055), (x - .085, y + .055)], 'black')
        b.line('side', [(x - .09, y + .028), (x + .0, y + .024)], .012, 'rim')
    if o.get('chrome'):
        b.line('side', [(s['axles'][0] + s['wheel'] + .08, lo + .27), (s['axles'][1] - s['wheel'] - .08, lo + .27)], .012, 'rim')

    # ---- the rear window's foot bends forwards: the mark of every BMW
    (xs, xt), _ = s['side']
    top = max(v for _, v in s['roof'])
    foot = max(np.interp(xs, *zip(*s['belt'])), 0)
    slope = (xt - xs) / (top - foot)
    c.c.paint('side', [(xs - .08, foot - .03), (xs + .13 * slope + .15, foot - .03), (xs + .13 * slope + .12, foot + .03), (xs + .14 * slope, foot + .14), (xs + .14 * slope - .10, foot + .14)], 'paint', tag=1)

    # ---- tail
    t = o['tail']
    if t == 'block':
        b.paint('rear', R([(.40, .70), (.95, .70), (.95, .99), (.40, .99)]), 'tail', least=.04)
        b.line('rear', R([(.43, .79), (.92, .79)]), .028, 'tailled', least=.04)
        b.line('rear', R([(.40, .88), (.95, .88)]), .006, 'black', least=.04)
        b.line('rear', R([(.66, .70), (.66, .99)]), .006, 'black', least=.04)
    elif t == 'L':
        b.paint('rear', R([(.40, .70), (.95, .70), (.95, 1.03), (.62, 1.03), (.62, .88), (.40, .88)]), 'tail', least=.04)
        b.line('rear', R([(.67, .99), (.67, .78), (.92, .78)]), .024, 'tailled', least=.04)
    elif t == 'modern':
        b.paint('rear', R([(.44, .74), (.95, .68), (.95, 1.05), (.64, 1.02), (.58, .90), (.44, .88)]), 'tail', least=.04)
        b.line('rear', R([(.47, .82), (.70, .80), (.93, .80)]), .020, 'tailled', least=.04)
        b.line('rear', R([(.68, .98), (.72, .90), (.93, .90)]), .016, 'tailled', least=.04)
    else:
        a = .20 if t == 'long' else .36
        b.paint('rear', R([(a, .82), (.95, .78), (.95, 1.0), (.72, .98), (a + .03, .93)]), 'tail', least=.04)
        b.line('rear', R([(a + .04, .865), (.74, .85), (.92, .835)]), .020, 'tailled', least=.04)
        b.line('rear', R([(.78, .95), (.80, .88), (.93, .87)]), .014, 'tailled', least=.04)
    b.paint('rear', R([(-.70, .0), (.70, .0), (.76, .24), (-.76, .24)]), 'black' if old else 'carbon', twin=False, least=.02)
    if not o.get('high'):
        b.line('rear', R([(-.60, .64), (-.36, .60), (.36, .60), (.60, .64)]), .008, 'black', twin=False)
    if not old:
        for z in (-.22, 0, .22):
            c.d.box((-e + .02, lo2 - .01, z * W - .006), (-e + .24, lo2 + .075, z * W + .006), 'carbon', r=0)
        c.skirts('carbon')
        c.lip(1, lo - .030, lo - .012, .022, .80 * W)
    else:
        c.skirts('black', .004)
    z, r, n, sides = o['pipes']
    c.exhaust(z * W, R([(0, .11 if old else .14)])[0][1], r, n, sides)
    v = .42 if o.get('high') else .70
    c.plate(1, F([(0, .40 if c.name != 'bmw_g82' else .30)])[0][1] - .03)
    c.plate(-1, R([(0, v)])[0][1])
    badge(c, (-9, R([(0, .99 if not o.get('high') else .95)])[0][1], 0), (1, 0, 0), .038)

    # ---- wings
    lid = lambda x: c.hit((x, 3, 0), (0, -1, 0)).y  # noqa: E731
    wing = o.get('wing')
    if wing == 'e30':
        y = lid(-e + .20) + .095
        for sg in (1, -1):
            za, zb = sorted((sg * .60 * W, sg * (.60 * W + .035)))
            c.d.box((-e + .12, y - .16, za), (-e + .24, y + .004, zb), 'paint', r=.008)
        c.wing(-e + .02, -e + .31, y, .83 * W, .020, 'paint', .030)
    elif wing in ('lip', 'duck'):
        h, long = (.014, .13) if wing == 'lip' else (.030, .19)

        def lip(z):
            x = c.place(-e, be2, z)[0] + .045
            y = c.hit((x, 3, z), (0, -1, 0)).y
            return x + long, c.hit((x + long, 3, z), (0, -1, 0)).y + .002, x, y + h, y - .006
        shelf(c, .66 * W, lip, 'paint' if wing == 'lip' else 'carbon')
    elif wing == 'roof':
        x = s['roof'][1][0]

        def visor(z):
            y = c.hit((x + .30, 4, z), (0, -1, 0)).y
            return x + .30, y + .002, x - .05, y - .035, y - .065
        shelf(c, .58 * W, visor, 'carbon')
        rails(c, s['side'][0][1] + .20, s['front'][0] - .28, .58 * W)
    c.mirrors(s['front'][1] - .22, 'paint' if old else 'black')


DRESS = {k: road for k in OWN}
