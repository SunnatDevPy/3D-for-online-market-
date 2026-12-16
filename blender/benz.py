"""Ten saloons, off-roaders and coupes after the owner's own collection (A, C, E, S, G, GLC, GLE Coupe, GLS, AMG GT, EQS): its
measures, colours, grilles, lamps and rails, but with a smooth body and the wheels inside the arches."""
import math

import numpy as np

from car_shapes import CARS
from city import tube
from skin import ring


def like(base, L, W, H, wheel, tyre, **own):
    """The outline of another car, stretched to new measures."""
    b = CARS[base]
    kx, ky = L / b['L'], H / max(y for _, y in b['roof'])
    scale = lambda keys: [(round(x * kx, 3), round(y * ky, 3)) for x, y in keys]  # noqa: E731
    s = {**b, **{k: scale(b[k]) for k in ('low', 'belt', 'deck', 'roof')}}
    for k in ('front', 'back', 'posts', 'doors', 'axles'):
        s[k] = tuple(round(x * kx, 3) for x in b[k])
    (a, c), d = b['side']
    s |= dict(L=L, W=W, wheel=wheel, tyre=tyre, side=((a * kx, c * kx), d * kx), top='paint')
    return s | own


CARS |= dict(
    a_class=like('hatch', 4.42, .90, 1.45, .335, .23, reach=.46, nose=.13, bow=(.20, .10), tumble=.19,
                 roof=[(-2.06, .97), (-1.88, 1.16), (-1.52, 1.36), (-1.00, 1.45), (-.50, 1.455), (-.10, 1.40), (.34, 1.21), (.94, .93)],
                 front=(-.06, .84), back=(-1.98, -1.50), side=((-1.62, -1.30), .72), posts=(-1.16, -.32), doors=(-1.10, -.28, .74)),
    c_class=like('mercedes', 4.75, .91, 1.45, .345, .24),
    e_class=like('mercedes', 4.95, .94, 1.48, .355, .25),
    s_class=like('mercedes', 5.22, .96, 1.51, .375, .26, top='carglass'),
    glc=like('krossover', 4.72, .945, 1.65, .380, .25, posts=(-1.00, -.08), lean=(.07, .03),
             low=[(-2.36, 0.35), (-1.96, 0.29), (1.91, 0.28), (2.36, 0.36)],
             belt=[(-2.36, 1.09), (-1.96, 1.12), (-1.3, 1.11), (.3, 1.07), (1.2, 1.06), (1.86, 1.01), (2.36, 0.9)],
             deck=[(-2.36, 1.16), (-1.96, 1.19), (-1.3, 1.17), (.6, 1.14), (1.4, 1.12), (1.96, 1.07), (2.36, 0.985)],
             roof=[(-2.25, 1.10), (-2.10, 1.38), (-1.82, 1.57), (-.9, 1.65), (-.2, 1.65), (.2, 1.595), (.62, 1.41), (1.08, 1.12)],
             front=(.20, 1.00), back=(-2.18, -1.86), side=((-1.90, -1.70), .86), doors=(-.98, -.04, .88)),
    gle=like('krossover', 4.94, 1.00, 1.71, .400, .28, tumble=.20, lean=(.07, .04),
             low=[(-2.47, 0.36), (-2.07, 0.3), (2.02, 0.29), (2.47, 0.37)],
             belt=[(-2.47, 1.13), (-2.07, 1.16), (-1.3, 1.15), (.3, 1.11), (1.2, 1.1), (1.97, 1.05), (2.47, 0.94)],
             deck=[(-2.47, 1.2), (-2.07, 1.23), (-1.3, 1.21), (.6, 1.18), (1.4, 1.16), (2.07, 1.11), (2.47, 1.03)],
             roof=[(-2.28, 1.10), (-1.75, 1.36), (-1.05, 1.62), (-.45, 1.71), (.0, 1.695), (.34, 1.615), (.76, 1.42), (1.24, 1.14)],
             front=(.28, 1.14), back=(-2.06, -1.06), side=((-1.80, -1.28), 1.02), posts=(-.98, -.10), doors=(-.96, -.06, 1.00)),
    gls=like('krossover', 5.21, 1.00, 1.82, .410, .28, tumble=.13, lean=(.06, .02),
             low=[(-2.605, 0.36), (-2.205, 0.3), (2.155, 0.29), (2.605, 0.37)],
             belt=[(-2.605, 1.19), (-2.205, 1.22), (-1.3, 1.21), (.3, 1.17), (1.2, 1.16), (2.105, 1.11), (2.605, 1)],
             deck=[(-2.605, 1.26), (-2.205, 1.29), (-1.3, 1.27), (.6, 1.24), (1.4, 1.22), (2.205, 1.17), (2.605, 1.09)],
             roof=[(-2.50, 1.16), (-2.40, 1.50), (-2.18, 1.73), (-1.2, 1.82), (-.1, 1.82), (.26, 1.765), (.70, 1.55), (1.18, 1.20)],
             front=(.26, 1.10), back=(-2.45, -2.20), side=((-2.22, -2.10), .98), posts=(-1.30, -.16), doors=(-1.26, -.12, .98)),
    g_class=dict(L=4.70, W=.965, wheel=.410, tyre=.27, axles=(-1.42, 1.44), flare=.045, nose=.03, tail=.02, bow=(.05, .02), lean=(.03, .01),
                 low=[(-2.35, .46), (-1.9, .40), (1.9, .40), (2.35, .46)],
                 belt=[(-2.35, 1.16), (-1.8, 1.17), (0, 1.17), (1.2, 1.165), (1.9, 1.155), (2.35, 1.12)],
                 deck=[(-2.35, 1.21), (-1.8, 1.23), (0, 1.23), (1.2, 1.225), (1.9, 1.215), (2.35, 1.17)],
                 roof=[(-2.28, 1.14), (-2.255, 1.72), (-2.15, 1.91), (-1.6, 1.955), (-.3, 1.965), (.30, 1.945), (.48, 1.84), (.66, 1.52), (.86, 1.16)],
                 front=(.44, .80), back=(-2.262, -2.17), side=((-2.10, -2.06), .60), posts=(-1.28, -.28), doors=(-1.26, -.24, .72), reach=.22, hug=.01, tumble=.06, top='paint',
                 square=True, corner=7.0, bend=.05),
    amg=like('kupe', 4.73, .99, 1.35, .365, .29, tumble=.25,
             roof=[(-2.14, .95), (-1.45, 1.14), (-.90, 1.29), (-.42, 1.35), (-.06, 1.325), (.42, 1.15), (1.02, .86)],
             front=(-.02, .92), back=(-1.78, -.92), side=((-1.40, -1.00), .82), posts=(-.62,), doors=(-.66, .76)),
    eqs=like('elektro', 5.22, .96, 1.51, .380, .25))

# grille: louvres (upright) or slats, how many; tail: split, band or low
OWN = dict(
    a_class=dict(slats=2, tail='split', exhaust=0), c_class=dict(slats=1, tail='split', exhaust=1), e_class=dict(slats=3, tail='band', exhaust=1), s_class=dict(slats=4, tail='split', exhaust=1, chrome=1),
    glc=dict(slats=2, tail='band', exhaust=1, high=1, rails=1), gle=dict(louvres=11, tail='band', exhaust=2, high=1), gls=dict(louvres=13, tail='split', exhaust=2, high=1, rails=1, chrome=1),
    g_class=dict(), amg=dict(louvres=13, tail='band', exhaust=2, vents=1), eqs=dict(tail='band', exhaust=0))


def star(c, y, r, out=.012):
    x = max(c.place(c.e, q, 0)[0] for q in (y - r, y)) + out
    n = 26
    at = lambda t, q: (x, y + q * math.sin(t), q * math.cos(t))  # noqa: E731
    for i in range(n):
        tube(c.d, at(2 * math.pi * i / n, r), at(2 * math.pi * (i + 1) / n, r), r * .085, 'rim', 7)
    for i in range(3):
        tube(c.d, (x, y, 0), at(math.pi / 2 + 2 * math.pi * i / 3, r * .96), r * .17, 'rim', 7, r * .04)
    c.d.box((x - out - .05, y - .016, -.018), (x - .004, y + .016, .018), 'black', r=0)


def drum(c, x0, x1, y, z, r, side, face):
    """A short cylinder along the car with a lid at x0."""
    n = 32
    tube(c.d, (x1, y, z), (x0, y, z), r, side, n)
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        c.two([(x0, y, z), (x0, y + r * math.sin(a), z + r * math.cos(a)), (x0, y + r * math.sin(b), z + r * math.cos(b)), (x0, y, z)], (-1, 0, 0), face)


def cladding(c):
    """Dark plastic round the wheels and below."""
    from cars import curve
    b, s = c.b, c.s
    a = np.linspace(-.35, math.pi + .35, 26)
    for ax in s['axles']:
        r, y = s['wheel'] + .040, s['wheel'] + .012
        b.paint('side', [*[(ax + math.cos(t) * (r + .055), y + math.sin(t) * (r + .055)) for t in a], *[(ax + math.cos(t) * (r - .05), y + math.sin(t) * (r - .05)) for t in a[::-1]]], 'black', least=.05)
    x0, x1 = s['axles']
    b.paint('side', [(x0, 0), (x1, 0), (x1, curve(s['low'], x1) + .13), (x0, curve(s['low'], x0) + .13)], 'black', least=.02)


def rails(c, x0, x1, z):
    for sg in (1, -1):
        p = []
        for i, q in enumerate(np.linspace(x0, x1, 8)):
            p.append((q, c.hit((q, 4, sg * z), (0, -1, 0)).y + (.045 if 0 < i < 7 else 0), sg * z))
        for q, r in zip(p, p[1:]):
            tube(c.d, q, r, .016, 'rim', 8)


def road(c):
    """Everything but the G: drawn on the first saloon's nose and moved to where the lamps of each car are."""
    s, o, w = c.s, OWN[c.name], c.s['W'] / .95
    lo, be = s['low'][-1][1], s['belt'][-1][1]
    lo2, be2 = s['low'][0][1], s['belt'][0][1]
    F = lambda p: [(z * w, lo + (y - .21) / .53 * (be - lo)) for z, y in p]  # noqa: E731
    R = lambda p: [(z * w, lo2 + (y - .235) / .635 * (be2 - lo2)) for z, y in p]  # noqa: E731
    e, wide = c.e, 'louvres' in o
    grille = F([(-.37, .47), (.37, .47), (.43, .60), (.37, .765), (-.37, .765), (-.43, .60)] if wide else [(-.33, .49), (.33, .49), (.41, .63), (.36, .765), (-.36, .765), (-.41, .63)])
    low = F([(-.44, .26), (.44, .26), (.40, .36), (-.40, .36)])
    side = F([(.54, .27), (.78, .29), (.76, .40), (.60, .37)])
    electric = c.name == 'eqs'
    yield [*([] if electric else c.hole('front', grille, .24, False)), *c.hole('front', low, .26, False), *c.hole('front', side, .42)]
    b = c.b
    y0, y1 = grille[0][1], grille[2 + 1][1]
    mid = (y0 + y1) / 2
    if electric:                                  # a closed black panel from lamp to lamp
        b.paint('front', F([(-.50, .50), (.50, .50), (.52, .70), (.40, .765), (-.40, .765), (-.52, .70)]), 'carglass', twin=False, least=.04)
        b.line('front', F([(-.86, .772), (-.48, .752), (0, .748), (.48, .752), (.86, .772)]), .012, 'led', twin=False, least=.04)
        for i in range(5):
            for k in range(-4, 5):                # small stars on the panel
                if abs(k) > 1:
                    b.paint('front', ring((k * .095 * w, y0 + (y1 - y0) * (.16 + .17 * i)), .008, 6), 'rim', twin=False)
    else:
        b.line('front', [*grille, grille[0], grille[1]], .022, 'rim', twin=False)
    rim = lambda z: min(c.place(e, y, z)[0] for y in (y0, y1)) - .022  # noqa: E731
    half = lambda y: float(np.interp(y, [grille[1][1], grille[2][1], grille[3][1]], [grille[1][0], grille[2][0], grille[3][0]]))  # noqa: E731
    if wide:
        n = o['louvres']
        for i in range(n):
            z = (i / (n - 1) * 2 - 1) * .34 * w
            c.d.box((rim(z) - .09, y0 + .008, z - .008), (rim(z), y1 - .008, z + .008), 'rim', r=.002)
    for i in range(o.get('slats', 0)):
        n = o['slats']
        y = y0 + (y1 - y0) * (i + 1) / (n + 1)
        z, t = half(y) - .012, .012 if n > 1 else .018
        for k in range(10):                       # bent like the nose
            za, zb = -z + 2 * z * k / 10, -z + 2 * z * (k + 1) / 10
            xa, xb = rim(za), rim(zb)
            c.two([(xa, y - t / 2, za), (xb, y - t / 2, zb), (xb, y + t / 2, zb), (xa, y + t / 2, za)], (1, 0, 0), 'rim')
            c.two([(xa, y + t / 2, za), (xb, y + t / 2, zb), (xb - .05, y + t / 2, zb), (xa - .05, y + t / 2, za)], (0, 1, 0), 'rim')
            c.two([(xa, y - t / 2, za), (xb, y - t / 2, zb), (xb - .05, y - t / 2, zb), (xa - .05, y - t / 2, za)], (0, -1, 0), 'black')
    star(c, mid, min(.105, (y1 - y0) * .40))
    c.lamps(F([(.47, .645), (.66, .64), (.86, .69), (.87, .775), (.70, .768), (.49, .738)]), [(F([(.49, .727), (.70, .755), (.86, .764)]), .015), (F([(.49, .694), (.66, .714)]), .010)], F([(.59, .680), (.70, .704)]), .028)
    b.line('front', F([(-.43, .245), (.43, .245)]), .012, 'rim', twin=False)
    if o['tail'] == 'band':
        b.paint('rear', R([(-.91, .71), (.91, .71), (.91, .81), (-.91, .81)]), 'tail', twin=False, least=.04)
        b.line('rear', R([(-.90, .785), (.90, .785)]), .018, 'tailled', twin=False, least=.04)
        b.line('rear', R([(.58, .735), (.90, .735)]), .014, 'tailled', least=.04)
    else:
        b.paint('rear', R([(.40, .70), (.91, .69), (.91, .825), (.46, .80)]), 'tail', least=.04)
        b.line('rear', R([(.46, .775), (.68, .785), (.90, .795)]), .020, 'tailled', least=.04)
        b.line('rear', R([(.45, .725), (.90, .72)]), .014, 'tailled', least=.04)
        b.line('rear', R([(-.43, .80), (.43, .80)]), .020, 'rim', twin=False)
    b.paint('rear', R([(-.74, .20), (.74, .20), (.80, .40), (-.80, .40)]), 'black', twin=False, least=.04)
    b.line('rear', R([(-.80, .405), (.80, .405)]), .012, 'rim', twin=False)
    if not o.get('high'):
        b.line('rear', R([(-.68, .90), (.68, .90)]), .008, 'black', twin=False)
    a, z = s['axles']
    b.line('top', [(e - .30, .48 * w), (z - .02, .64 * w), (s['front'][1] + .02, .72 * w)], .008, 'black')
    if o.get('high'):
        cladding(c)
    elif c.name != 'amg':
        y = lo + .17
        b.line('side', [(a + .46, y), (z - .48, y)], .014, 'rim')
    if o.get('chrome'):
        b.line('side', [(a + s['wheel'] + .08, lo + .30), (z - s['wheel'] - .08, lo + .28)], .012, 'rim')
    if o.get('rails'):
        x0, x1 = s['side'][0][1], s['front'][0]
        rails(c, x0 + .18, x1 - .28, .58 * w)
    if o.get('vents'):
        for x in (z - .32, z - .22):
            b.line('top', [(x + .02, .34), (x - .02, .56)], .034, 'black')
        c.skirts('carbon')
        c.lip(1, lo - .035, lo - .015, .03, .86 * w)
    if o['exhaust']:
        c.exhaust(.56 * w, R([(0, .31)])[0][1], .038, o['exhaust'])
    c.plate(1, F([(0, .375)])[0][1])
    c.plate(-1, R([(0, .555)])[0][1])
    c.mirrors(s['front'][1] - .22)


def g_class(c):
    """The upright one: round lamps, lamps on the wings, a spare wheel on the back door."""
    e, w = c.e, c.s['W']
    grille = [(-.46, .80), (.46, .80), (.46, 1.06), (-.46, 1.06)]
    yield [*c.hole('front', grille, .16, False), *c.hole('front', [(-.40, .53), (.40, .53), (.40, .63), (-.40, .63)], .16, False)]
    b = c.b
    cladding(c)
    x = c.place(e, .93, .4)[0]
    for i in range(3):
        y = .862 + .068 * i
        c.d.box((x - .09, y - .014, -.45), (x - .012, y + .014, .45), 'rim', r=.005)
    star(c, .93, .115, .022)
    b.line('front', [*grille, grille[0], grille[1]], .020, 'black', twin=False)
    b.paint('front', [(-1, .40), (1, .40), (1, .70), (-1, .70)], 'black', twin=False, least=.04)              # bumpers
    b.paint('rear', [(-1, .40), (1, .40), (1, .66), (-1, .66)], 'black', twin=False, least=.04)
    b.paint('front', ring((.70, .93), .128, 30), 'rim')
    b.paint('front', ring((.70, .93), .112, 30), 'carglass')
    n = 22
    for i in range(n):                            # a ring of light
        p, q = ((.70 + .094 * math.cos(2 * math.pi * k / n), .93 + .094 * math.sin(2 * math.pi * k / n)) for k in (i, i + 1))
        b.line('front', [p, q], .015, 'led')
    b.paint('front', ring((.70, .93), .052), 'lamp')
    for sg in (1, -1):
        top = c.hit((e - .20, 3, sg * .78), (0, -1, 0)).y
        c.blob((e - .20, top + .012, sg * .78), (.085, .028, .040), 'lamp', 14, 8)
        b.paint('side', [(-2.30, .985), (2.22, .985), (2.22, 1.035), (-2.30, 1.035)], 'black', half=sg)         # the strip along the side
        for x in (-1.24, -.22, .74):              # hinges
            for y in (.80, 1.10):
                p = c.hit((x, y, sg * 3), (0, 0, -sg))
                if p:
                    c.blob((x, y, p.z), (.020, .040, .016), 'paint', 8, 6)
        za, zb = sorted((sg * (w - .20), sg * (w + .03)))
        c.d.box((-.92, .395, za), (.92, .430, zb), 'black', r=.012)                                             # a step
    b.paint('rear', [(.66, .70), (.90, .70), (.90, .79), (.66, .79)], 'tail', least=.04)
    b.line('rear', [(.68, .745), (.89, .745)], .026, 'tailled', least=.04)
    b.line('rear', [(-.80, 1.20), (-.80, .68), (.80, .68), (.80, 1.20)], .010, 'black', twin=False)
    drum(c, -e - .17, -e + .03, 1.04, .05, .355, 'black', 'paint')                                             # the spare wheel in its case
    drum(c, -e - .178, -e - .165, 1.04, .05, .315, 'rim', 'rim')
    drum(c, -e - .186, -e - .172, 1.04, .05, .290, 'rim', 'paint')
    for sg in (1, -1):                            # gutters along the roof
        p = [c.hit((x, 4, sg * .74), (0, -1, 0)) for x in np.linspace(-2.02, .28, 9)]
        for q, r in zip(p, p[1:]):
            tube(c.d, (q.x, q.y + .004, q.z), (r.x, r.y + .004, r.z), .013, 'black', 6)
    c.plate(1, .585)
    c.plate(-1, .52)
    c.mirrors(.64, 'black')


DRESS = {k: g_class if k == 'g_class' else road for k in OWN}
