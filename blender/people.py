"""Sellers and shoppers, modelled as smooth distance fields. Nobody real: invented faces.

Every part turns around its own origin (neck, hips, shoulder, elbow, hip joint, knee), so the site can let them walk.
Space: y up, the face looks to +z, metres. Output: blender/build/people.glb, people.png (colour), people_nr.png
(normal in RG, in B how much the cloth takes the colour chosen on the site).
Run: blender -b --factory-startup --python blender/people.py   (after `npm run labels`, which draws the OKA logo)
"""
import math
import os
import sys

import bpy
import numpy as np
import openvdb as vdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdf import cone, egg, noise3, smax, smin  # noqa: E402
from shoplib import BUILD, export_glb, link, select, setup_cycles, srgb, to_bl  # noqa: E402

PX, GRID = 768, 3


def lin(r, g, b):
    return np.array(srgb(r, g, b)[:3])


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (np.asarray(b) - a) * np.clip(t, 0, 1)[..., None]


def half(p):
    m = p.copy()
    m[..., 0] = np.abs(m[..., 0])
    return m


def folds(p, amp, seed, freq=20, squash=(1, 1, 1)):
    """Soft creases of cloth."""
    n = noise3(p * np.array(squash), freq, seed, 2)
    return amp * (np.abs(n) - .4)


# ---------------------------------------------------------------- heads, origin at the neck
SKIN, LIP, HAIR = lin(214, 162, 130), lin(176, 100, 88), lin(34, 26, 22)


def face(p, woman):
    m = half(p)
    w = .93 if woman else 1
    d = egg(p, (0, .205, -.012), (.077, .092, .098))
    d = smin(d, egg(p, (0, .137, .022), (.058 * w, .078, .068)), .035)
    d = smin(d, egg(p, (0, .080, .062), (.024 * w, .017, .018)), .030)
    d = smin(d, egg(m, (.040, .148, .052), (.024, .020, .024)), .024)
    d = smin(d, cone(m, (.046, .186, .062), (.012, .183, .080), .008, .008), .016 if woman else .011)
    d = smax(d, -egg(m, (.031, .169, .100), (.019, .0115, .020)), .012)
    ball = egg(m, (.0305, .1685, .0680), (.0132, .0132, .0132))
    d = smin(d, ball, .0015)
    lid = smax(egg(m, (.0305, .1685, .0678), (.0150, .0150, .0150)), (.1738 - 20 * (m[..., 0] - .0305) ** 2) - p[..., 1], .0012)
    low = smax(egg(m, (.0305, .1685, .0676), (.0146, .0146, .0146)), p[..., 1] - (.1636 + 14 * (m[..., 0] - .0305) ** 2), .0012)
    d = smin(smin(d, lid, .0022), low, .0030)
    d = smin(d, cone(p, (0, .180, .080), (0, .146, .100), .0075, .0095), .012)
    d = smin(d, egg(p, (0, .139, .104), (.0115 * w, .0100, .0110)), .008)
    d = smin(d, egg(m, (.0115 * w, .1355, .0935), (.0068, .0066, .0085)), .005)
    d = smax(d, -egg(m, (.0058, .1285, .0985), (.0034, .0030, .0050)), .003)
    d = smin(d, cone(m, (0, .1095, .0905), (.0215, .1040, .0790), .0056, .0030), .006)          # lips
    d = smin(d, cone(m, (0, .1000, .0890), (.0180, .1020, .0790), .0066 if woman else .0060, .0030), .005)
    line = np.abs(p[..., 1] - (.1046 + 1.6 * p[..., 0] ** 2)) + np.maximum(m[..., 0] - .0235, 0)
    d = d + .0022 * np.exp(-(line / .0012) ** 2) * step(.06, .075, p[..., 2])
    ear = cone(m, (.077, .178, -.016), (.073, .140, -.004), .0125, .0085, (.55, 1, 1))
    ear = smax(ear, -egg(m, (.0845, .164, -.008), (.0055, .0145, .0078)), .004)
    d = smin(d, ear, .006)
    d = smin(d, cone(p, (0, -.05, -.030), (0, .100, -.016), .062 * w, .052 * w), .020)
    d = smin(d, cone(m, (.048, .115, -.020), (.010, -.005, .030), .010, .009), .022)
    return d


def hairline(p):
    """Above 0 where hair grows."""
    m = np.abs(p[..., 0])
    front = p[..., 1] - (.252 - 9 * m ** 2 + .004 * np.sin(p[..., 0] * 140))
    side = -p[..., 2] + .030 - .10 * np.clip(p[..., 1] - .17, -.1, .1) - .35 * np.clip(.205 - p[..., 1], 0, .1)
    back = np.minimum(-p[..., 2] - .012, p[..., 1] - .075)
    return np.maximum(np.maximum(front, np.minimum(side, p[..., 1] - .150)), back)


def head_seller(p):
    d = face(p, False)
    top = p[..., 1] + .26 * p[..., 2]                                                            # cap pulled lower at the back
    rim = smax(egg(p, (0, .208, -.014), (.0890, .1010, .1095)), .2035 - top, .004)
    band = smax(egg(p, (0, .208, -.014), (.0945, .1060, .1150)), np.maximum(.2035 - top, top - .2480), .005)
    cap = smin(rim, band, .003)
    ribs_ = .0011 * np.cos(np.arctan2(p[..., 0], p[..., 2] + .014) * 64)
    return np.minimum(d, cap + ribs_), dict(cap=step(.0016, -.0004, cap + ribs_ - d), hair=step(-.004, .004, hairline(p) - .002))


def head_man(p):
    d = face(p, False)
    h = hairline(p)
    n = noise3(p * [1, .45, .6], 150, 31, 2)
    shell = d - (.0035 + .0105 * step(.13, .25, p[..., 1])) * step(-.002, .016, h) * (1 + .22 * n) - .008 * step(.23, .29, p[..., 1])
    return shell, dict(cap=np.zeros(p.shape[:-1]), hair=step(-.002, .005, h))


def head_woman(p):
    d = face(p, True)
    m = half(p)
    h = hairline(p)
    n = noise3(p * [1, .22, 1], 130, 32, 2)
    top = d - .0115 * step(-.002, .018, h) - .008 * step(.22, .29, p[..., 1])
    long = smax(cone(m, (.062, .205, -.032), (.066, .030, -.052), .036, .030, (.85, 1, 1.25)), p[..., 2] - .030 + .18 * (p[..., 1] - .12), .010)
    long = smin(long, cone(p, (0, .20, -.065), (0, .015, -.078), .052, .048, (1.35, 1, .75)), .020)
    hair = smin(top, long + .0018 * n, .008)
    return hair, dict(cap=np.zeros(p.shape[:-1]), hair=np.maximum(step(-.002, .005, h), step(.004, .0, long)))


def paint_head(p, x, woman, cap=None):
    m = np.abs(p[:, 0])
    n = noise3(p, 60, 41)
    c = np.broadcast_to(SKIN, p.shape) * (1 + .05 * n)[:, None]
    c = mix(c, lin(208, 128, 104), step(.040, .0, np.hypot(m - .044, p[:, 1] - .138)) * step(.02, .05, p[:, 2]) * .45)      # cheeks
    c = mix(c, lin(206, 124, 102), step(.020, .0, np.hypot(p[:, 0], p[:, 1] - .139)) * .35)
    c = mix(c, lin(198, 118, 96), step(.066, .080, m) * step(.20, .18, p[:, 1]) * .45)
    if not woman:                                                                              # shaved beard
        jaw = step(.128, .096, p[:, 1]) * step(.030, .052, p[:, 1]) + step(.055, .068, m) * step(.165, .140, p[:, 1]) * .8
        lipline = step(.012, .006, np.abs(p[:, 1] - .1185)) * step(.030, .022, m)
        c = mix(c, lin(122, 96, 84), np.clip(np.maximum(jaw, lipline), 0, 1) * step(-.02, .03, p[:, 2]) * (.40 + .10 * noise3(p, 420, 42)))
    f = p[:, 2] > .05
    lips = step(.0090, .0060, np.abs(p[:, 1] - (.1046 + 1.2 * p[:, 0] ** 2)) + .16 * m) * step(.0250, .0215, m) * f
    c = mix(c, lin(188, 84, 80) if woman else LIP, lips * (.85 if woman else .6))
    c = mix(c, lin(84, 36, 32), np.exp(-((p[:, 1] - (.1046 + 1.6 * p[:, 0] ** 2)) / .0011) ** 2) * step(.0245, .0205, m) * f * .9)
    # brows
    by = .1905 + .10 * (m - .030) - 5.5 * np.maximum(m - .036, 0) ** 2 * 3
    brow = step(.0052 if not woman else .0036, .0024 if not woman else .0014, np.abs(p[:, 1] - by)) * step(.0105, .0150, m) * step(.0540, .0440, m) * f
    c = mix(c, HAIR, brow * (.86 + .14 * n))
    # eyes
    ex, ey = m - .0305, p[:, 1] - .1685
    top_, bot = .1738 - 20 * ex ** 2, .1636 + 14 * ex ** 2
    eye = step(-.0004, .0006, np.minimum(top_ - p[:, 1], p[:, 1] - bot)) * step(.0138, .0126, np.abs(ex)) * f
    r = np.hypot(ex, ey)
    white = np.broadcast_to(lin(228, 222, 216), p.shape)
    ball = mix(white, lin(66, 40, 24), step(.0064, .0057, r))
    ball = mix(ball, lin(8, 6, 6), np.maximum(step(.0031, .0025, r), np.exp(-((r - .0061) / .0006) ** 2) * .7))
    ball = mix(ball, lin(255, 255, 255), step(.0015, .0009, np.hypot(ex - .0018, ey - .0022)))
    c = mix(c, ball, eye)
    lash = np.exp(-((p[:, 1] - top_ - .0002) / (.0011 if woman else .0008)) ** 2) * step(.0155, .0130, np.abs(ex)) * f
    c = mix(c, lin(24, 16, 14), lash * .9)
    strands = noise3(p * [1, .12, .5], 420, 43, 2)
    hair_c = np.broadcast_to(lin(58, 36, 24) if woman else HAIR, p.shape) * (1 + .35 * strands)[:, None]
    hair_c = hair_c * (.75 + .5 * step(.10, .29, p[:, 1]))[:, None]
    c = mix(c, hair_c, x['hair'])
    if cap is not None:
        a = np.arctan2(p[:, 0], p[:, 2] + .014)
        knit = 1 + .16 * np.cos(a * 64) + .06 * noise3(p, 300, 44)
        c = mix(c, np.broadcast_to(np.array(cap), p.shape) * knit[:, None], x['cap'])
        u, v = (p[:, 0] / .050 + .5), ((p[:, 1] + .26 * p[:, 2]) - .2110) / .030                # small sewn logo on the band
        c = mix(c, lin(230, 232, 234), logo(u, v) * step(.05, .07, p[:, 2]) * x['cap'])
    return c, np.zeros(len(p))


# ---------------------------------------------------------------- bodies, origin between the hip joints
def body(p, belly=0.0):
    m = half(p)
    d = egg(p, (0, -.005, -.004), (.168, .125, .118))
    d = smin(d, egg(p, (0, .145, .006 + belly * .3), (.156 + belly * .4, .170, .112 + belly)), .06)
    d = smin(d, egg(p, (0, .335, -.002), (.178, .185, .122)), .07)
    d = smin(d, cone(m, (0, .452, -.012), (.150, .440, -.013), .070, .062), .05)
    return smin(d, cone(p, (0, .44, -.018), (0, .545, -.030), .075, .066), .030)


def hood(p):
    ring = np.hypot(np.hypot(p[..., 0] * .92, (p[..., 2] + .022)) - .070, (p[..., 1] - .522 - .30 * np.clip(-p[..., 2], -.06, .10)) * .70) - .019
    back = cone(half(p), (.0, .470, -.118), (.070, .488, -.085), .040, .034, (1, 1, .8))
    return smin(ring, back, .030)


def torso_vest(p):
    d = body(p, .012)
    m = np.abs(p[..., 0])
    d = d + folds(p, .0035, 51, 22, (.6, 1.4, .6))
    arm = np.hypot((p[..., 1] - .430) * .78, p[..., 2] + .012) - .098                            # arm hole
    in_vest = np.minimum(np.minimum(arm + .22 * np.maximum(.150 - m, 0), p[..., 1] + .060), .520 - p[..., 1] - .25 * m)
    open_ = m + .10 * np.clip(.50 - p[..., 1], 0, .5) - .012 - .10 * np.clip(p[..., 1] - .40, 0, .2) * 3
    front = np.where(p[..., 2] > 0, open_, 1)
    in_vest = np.minimum(in_vest, front)
    vest = step(-.004, .006, in_vest)
    quilt = np.abs(np.sin((p[..., 1] + .02) * math.pi / .085)) ** .35
    d = d - vest * (.011 + .0055 * quilt) + .004 * vest * folds(p, 1, 52, 30, (.5, 1.2, .5))
    h = hood(p) + folds(p, .0020, 53, 40)
    hem = smax(egg(p, (0, -.055, 0), (.172, .060, .122)), np.abs(p[..., 1] + .085) - .026, .010) - .002
    return smin(smin(d, h, .010), hem, .008), dict(vest=vest, legs=step(-.100, -.112, p[..., 1]))


def torso_jacket(p):
    d = body(p, .010)
    quilt = np.abs(np.sin((p[..., 1] + .035) * math.pi / .098)) ** .45
    skirt = step(-.150, -.142, p[..., 1])
    d = d - skirt * (.014 + .0075 * quilt) + folds(p, .0035, 61, 26, (.6, 1.5, .6)) * skirt
    zip_ = np.where(p[..., 2] > 0, np.abs(p[..., 0]), 1)
    d = d + .0045 * np.exp(-(zip_ / .004) ** 2)
    hem = smax(egg(p, (0, -.040, 0), (.186, .160, .136)), np.abs(p[..., 1] + .075) - .052, .010)
    d = smin(d, hem, .012)
    ring = np.hypot(np.hypot(p[..., 0] * .95, p[..., 2] + .022) - .072, (p[..., 1] - .530) * .55) - .018
    return smin(d, ring, .014), dict(zip=step(.0055, .0035, zip_), legs=step(-.126, -.134, p[..., 1]))


def paint_body(p, x, vest):
    n, fine = noise3(p, 30, 54), noise3(p, 420, 55, 2)
    jeans = lin(36, 40, 50) * np.ones(p.shape) * (1 + .10 * fine)[:, None]
    if vest:
        c = np.broadcast_to(lin(30, 31, 34), p.shape) * (1 + .12 * fine + .08 * n)[:, None]
        blue = np.broadcast_to(lin(18, 74, 178), p.shape) * (1 + .05 * n)[:, None]
        seam = np.exp(-((np.abs(((p[:, 1] + .02) / .085 + .5) % 1 - .5)) / .022) ** 2)
        blue = blue * (1 - .28 * seam)[:, None]
        chest = logo((p[:, 0] - .052) / .086 + .5, (p[:, 1] - .322) / .052) * (p[:, 2] > 0)
        back = logo(-p[:, 0] / .230 + .5, (p[:, 1] - .235) / .138) * (p[:, 2] < 0)
        c = mix(c, mix(blue, lin(240, 242, 246), np.maximum(chest, back)), x['vest'])
        return mix(c, jeans, x['legs']), np.zeros(len(p))
    c = np.broadcast_to(lin(206, 206, 206), p.shape) * (1 + .05 * n + .03 * fine)[:, None]
    seam = np.exp(-((np.abs(((p[:, 1] + .035) / .098 + .5) % 1 - .5)) / .020) ** 2)
    c = c * (1 - .30 * seam)[:, None]
    c = mix(c, lin(60, 60, 62), x['zip'])
    return mix(c, jeans, x['legs']), (1 - x['zip']) * (1 - x['legs'])


# ---------------------------------------------------------------- limbs: for the left side (+x); mirrored on the site for the right
def arm_upper(p):
    d = cone(p, (-.012, .0, 0), (0, -.285, 0), .0600, .0475)
    ring = .0040 * np.exp(-((p[..., 1] + .255) / .012) ** 2) + .0035 * np.exp(-((p[..., 1] + .215) / .011) ** 2)
    return d + folds(p, .0060, 71, 24, (.8, 1.3, .8)) - ring, {}


def arm_fore(p):
    sleeve = cone(p, (0, .0, 0), (0, -.215, .004), .0485, .036)
    sleeve = smax(sleeve + folds(p, .0060, 72, 26, (.8, 1.5, .8)), -.226 - p[..., 1], .004)
    cuff = smax(cone(p, (0, -.195, .004), (0, -.232, .004), .0385, .0355), np.maximum(-.236 - p[..., 1], p[..., 1] + .200), .004)
    d = smin(sleeve, cuff, .004)
    hand = cone(p, (0, -.215, .003), (0, -.262, .004), .0245, .0270, (.85, 1, 1))
    hand = smin(hand, egg(p, (.002, -.287, .004), (.0165, .042, .0395)), .014)
    for i, (ln, r) in enumerate(((.062, .0086), (.072, .0090), (.068, .0088), (.052, .0078))):     # fingers, a little bent inwards
        z = .030 - .0185 * i
        a, b, c = (.003, -.315, z), (-.004, -.315 - ln * .52, z * .96), (-.019, -.315 - ln * .93, z * .92)
        hand = smin(hand, smin(cone(p, a, b, r * 1.08, r), cone(p, b, c, r, r * .84), .002), .005)
    hand = smin(hand, smin(cone(p, (-.006, -.262, .030), (-.016, -.298, .050), .0125, .0105), cone(p, (-.016, -.298, .050), (-.026, -.330, .050), .0102, .0085), .003), .008)
    return np.minimum(d, hand), dict(hand=step(.0008, -.0008, hand - d))


def paint_arm(p, x):
    n, fine = noise3(p, 34, 74), noise3(p, 420, 75, 2)
    c = np.broadcast_to(lin(206, 206, 206), p.shape) * (1 + .06 * n + .05 * fine)[:, None]
    if 'hand' not in x:
        return c, np.ones(len(p))
    h = np.broadcast_to(SKIN, p.shape) * (1 + .06 * n)[:, None]
    h = mix(h, lin(204, 128, 104), np.exp(-(((p[:, 1] + .318) / .010) ** 2)) * .45)
    h = mix(h, lin(226, 182, 160), step(-.355, -.372, p[:, 1]) * step(.0, .006, p[:, 0] + .017) * .6)
    return mix(c, h, x['hand']), 1 - x['hand']


def leg_upper(p):
    d = cone(p, (0, -.005, -.004), (0, -.440, .004), .092, .066, (1, 1, 1.05))
    return d + folds(p, .0060, 81, 20, (.8, 1.3, .8)), {}


def leg_lower(p):
    d = cone(p, (0, 0, .004), (0, -.385, -.014), .067, .054, (.95, 1, 1.05))
    bunch = .006 * np.exp(-((p[..., 1] + .350) / .014) ** 2) + .005 * np.exp(-((p[..., 1] + .315) / .013) ** 2)
    d = smax(d + folds(p, .0065, 82, 22, (.8, 1.4, .8)) - bunch, -.412 - p[..., 1], .006)
    shoe = smin(cone(p, (0, -.425, -.050), (.004, -.438, .105), .046, .038, (.95, .95, 1)), cone(p, (0, -.395, -.030), (0, -.425, .020), .046, .046), .03)
    shoe = smax(shoe, -.470 - p[..., 1], .006)
    sole = smax(cone(p, (0, -.462, -.052), (.005, -.462, .112), .050, .044), np.abs(p[..., 1] + .466) - .0165, .004)
    return np.minimum(np.minimum(d, shoe), sole), dict(shoe=step(.0008, -.0008, np.minimum(shoe, sole) - d), sole=step(.0008, -.0008, sole - np.minimum(shoe, d)))


def paint_leg(p, x):
    n, fine = noise3(p, 24, 84), noise3(p * [1, .4, 1], 420, 85, 2)
    c = np.broadcast_to(lin(36, 40, 50), p.shape) * (1 + .12 * fine + .16 * n)[:, None]
    if 'shoe' in x:
        c = mix(c, lin(26, 26, 28), x['shoe'])
        lace = step(.2, .7, np.sin(p[:, 2] * 330)) * step(.020, .015, np.abs(p[:, 0])) * step(.03, .04, p[:, 2]) * step(.088, .080, p[:, 2])
        c = mix(c, lin(200, 200, 200), lace * x['shoe'] * (1 - x['sole']) * step(-.43, -.42, p[:, 1]))
        c = mix(c, lin(206, 204, 198), x['sole'])
    return c, np.zeros(len(p))


# ---------------------------------------------------------------- build
_logo = None


def logo(u, v):
    """White OKA letters; u, v run from 0 to 1 over the picture."""
    global _logo
    if _logo is None:
        img = bpy.data.images.load(os.path.join(BUILD, 'labels', 'logo_oka.png'))
        a = np.empty(img.size[0] * img.size[1] * 4, np.float32)
        img.pixels.foreach_get(a)
        _logo = a.reshape(img.size[1], img.size[0], 4)[..., 3]
    h, w = _logo.shape
    ok = (u > 0) & (u < 1) & (v > 0) & (v < 1)
    return _logo[np.clip((v * h).astype(int), 0, h - 1), np.clip((u * w).astype(int), 0, w - 1)] * ok


def mesh(name, v, f):
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_bl(v).tolist(), [], f.tolist())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return link(bpy.data.objects.new(name, me))


def field(fn, P):
    return np.concatenate([fn(P[i:i + 20000])[0] for i in range(0, len(P), 20000)])


def build(cell, key, fn, paint, lo, hi, voxel, tris, sheets):
    ax = [np.arange(a, b, voxel) for a, b in zip(lo, hi)]
    shape = [len(a) for a in ax]
    d = np.concatenate([field(fn, np.stack(np.meshgrid(ax[0][i:i + 8], ax[1], ax[2], indexing='ij'), -1).reshape(-1, 3)) for i in range(0, shape[0], 8)]).reshape(shape)
    g = vdb.FloatGrid(background=float(voxel * 4))
    g.copyFromArray(np.clip(d, -voxel * 4, voxel * 4).astype(np.float32))
    pts, quads = g.convertToQuads(isovalue=0)
    p = pts.astype(float) * voxel + np.array(lo)
    _, x = fn(p)
    col, tint = paint(p, x)
    high = mesh(key + '_high', p, quads[:, ::-1])
    n = np.empty(len(p) * 3)
    high.data.vertices.foreach_get('normal', n)
    if (n.reshape(-1, 3) * (to_bl(p) - to_bl(p).mean(0))).sum() < 0:
        high.data.flip_normals()
        high.data.vertices.foreach_get('normal', n)
    n = np.stack([n[0::3], n[2::3], -n[1::3]], 1)
    occ = 1
    for h in (.006, .016, .040):                       # how open the surface is, straight from the distance field
        occ = occ * (1 - .42 * np.clip(1 - field(fn, p + n * h) / h, 0, 1))
    col = np.clip(col * occ[:, None], 0, 1)
    at = high.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([col, np.clip(tint, 0, 1)[:, None]], 1).astype(np.float32).ravel())

    low = high.copy()
    low.data = high.data.copy()
    link(low)
    m = low.modifiers.new('d', 'DECIMATE')
    m.ratio = tris / (len(quads) * 2)
    select(low)
    bpy.ops.object.modifier_apply(modifier='d')
    low.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.010)
    bpy.ops.object.mode_set(mode='OBJECT')

    def bake(kind, socket='Color'):
        mt = bpy.data.materials.new('m')
        mt.use_nodes = True
        nt = mt.node_tree
        nt.nodes.clear()
        o, e, a = (nt.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeVertexColor'))
        a.layer_name = 'c'
        nt.links.new(a.outputs[socket], e.inputs[0])
        nt.links.new(e.outputs[0], o.inputs[0])
        high.data.materials.clear()
        high.data.materials.append(mt)
        img = bpy.data.images.new('i', PX, PX, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        lm = bpy.data.materials.new('low')
        lm.use_nodes = True
        t = lm.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        lm.node_tree.nodes.active = t
        low.data.materials.clear()
        low.data.materials.append(lm)
        select(high, low)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.008, max_ray_distance=.02, margin=8)
        a = np.empty(PX * PX * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(PX, PX, 4)[..., :3].copy()

    cx, cy = cell % GRID, cell // GRID
    at = (slice(cy * PX, (cy + 1) * PX), slice(cx * PX, (cx + 1) * PX))
    c = np.clip(bake('EMIT'), 0, 1)
    sheets[0][at] = np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055)
    nm = bake('NORMAL')
    nm[..., 2] = bake('EMIT', 'Alpha')[..., 0]
    sheets[1][at] = nm
    uv = np.empty(len(low.data.loops) * 2)
    low.data.uv_layers[0].data.foreach_get('uv', uv)
    uv = (uv.reshape(-1, 2) + (cx, cy)) / GRID
    low.data.uv_layers[0].data.foreach_set('uv', uv.ravel())
    low.name = low.data.name = key
    low.data.materials.clear()
    for a in list(low.data.color_attributes):
        low.data.color_attributes.remove(a)
    high.hide_render = low.hide_render = True
    print('PART', key, len(p), 'high', len(low.data.polygons), 'tris', p.min(0).round(3), p.max(0).round(3))
    return low


def save(name, a):
    h, w = a.shape[:2]
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(a, 0, 1)
    img = bpy.data.images.new('o', w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px.ravel())
    img.filepath_raw = os.path.join(BUILD, name)
    img.file_format = 'PNG'
    img.save()


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_cycles()
    bpy.context.scene.cycles.samples = 4
    S = [np.zeros((PX * GRID, PX * GRID, 3), np.float32) for _ in range(2)]
    H = ((-.125, -.055, -.150), (.125, .335, .130))
    parts = [
        ('head_seller', head_seller, lambda p, x: paint_head(p, x, False, lin(24, 24, 27)), *H, .0018, 7000),
        ('head_man', head_man, lambda p, x: paint_head(p, x, False), *H, .0018, 7000),
        ('head_woman', head_woman, lambda p, x: paint_head(p, x, True), *H, .0018, 7000),
        ('torso_vest', torso_vest, lambda p, x: paint_body(p, x, True), (-.26, -.16, -.20), (.26, .60, .19), .0036, 5200),
        ('torso_jacket', torso_jacket, lambda p, x: paint_body(p, x, False), (-.26, -.16, -.20), (.26, .60, .19), .0036, 5200),
        ('arm_upper', arm_upper, paint_arm, (-.09, -.36, -.09), (.09, .09, .09), .0026, 1200),
        ('arm_fore', arm_fore, paint_arm, (-.075, -.42, -.075), (.075, .07, .085), .0018, 2600),
        ('leg_upper', leg_upper, paint_leg, (-.13, -.54, -.13), (.13, .12, .13), .0034, 1400),
        ('leg_lower', leg_lower, paint_leg, (-.10, -.50, -.13), (.10, .09, .18), .0028, 2000)]
    obs = [build(i, *q, S) for i, q in enumerate(parts)]
    save('people.png', S[0])
    save('people_nr.png', S[1])
    export_glb(obs, 'people.glb')


main()
