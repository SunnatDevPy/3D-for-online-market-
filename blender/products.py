"""Product meshes (numpy only) and how they are stacked on the shelves.

Product space: z points at the shopper, y up, origin in the middle of the piece.
A mesh is (vertices, uvs in cell space 0..1, normals, triangles).
"""
import math
import os

import numpy as np

from skus import CAP_A, CAP_B, SIDE

TAU = 2 * np.pi
RNG = np.random.default_rng(2026)


def grid_mesh(P, UV):
    """P[rings][segs + 1]; first and last column coincide (UV seam)."""
    r, c = P.shape[:2]
    dv = np.gradient(P, axis=0)
    du = np.empty_like(P)
    du[:, 1:-1] = (P[:, 2:] - P[:, :-2]) * .5
    du[:, 0] = du[:, -1] = (P[:, 1] - P[:, -2]) * .5
    n = np.cross(du, dv)
    ln = np.linalg.norm(n, axis=2, keepdims=True)
    n = np.where(ln > 1e-12, n / np.maximum(ln, 1e-12), 0)
    idx = np.arange(r * c).reshape(r, c)
    a, b, d, e = idx[:-1, :-1].ravel(), idx[:-1, 1:].ravel(), idx[1:, 1:].ravel(), idx[1:, :-1].ravel()
    tris = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, e], 1)])
    return P.reshape(-1, 3), UV.reshape(-1, 2), n.reshape(-1, 3), tris


def merge(parts):
    V, U, N, T, o = [], [], [], [], 0
    for v, u, n, t in parts:
        V.append(v)
        U.append(u)
        N.append(n)
        T.append(t + o)
        o += len(v)
    return np.concatenate(V), np.concatenate(U), np.concatenate(N), np.concatenate(T)


def clean(m):
    """Averages normals over coincident vertices and drops zero-area triangles."""
    v, u, n, t = m
    _, inv = np.unique(np.round(v * 20000).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    acc = np.zeros((inv.max() + 1, 3))
    np.add.at(acc, inv, n)
    nn = acc[inv]
    ln = np.linalg.norm(nn, axis=1, keepdims=True)
    nn = np.where(ln > 1e-9, nn / np.maximum(ln, 1e-9), [0, 0, 1])
    a = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1)
    return v, u, nn, t[a > 1e-10]


def side_uv(th, q):
    return np.stack([SIDE[0] + (SIDE[2] - SIDE[0]) * th / TAU,
                     np.full_like(th, SIDE[1] + (SIDE[3] - SIDE[1]) * q)], 1)


def tube(hw, hh, length, power, segs, side_rings, dome, sag=0.0, knot=True, wob=0.0, seed=0, both_ends=False):
    """Casing along z with gathered ends. Cross-section is a superellipse (power 2 = round)."""
    ph = np.random.default_rng(seed).random(6) * TAU
    th = np.linspace(0, TAU, segs + 1)
    ct, st = np.cos(th), np.sin(th)
    k = (np.abs(ct) ** power + np.abs(st) ** power) ** (-1 / power)
    body = length / 2 - dome

    def ring(z):
        q = (1 + wob * (np.sin(th * 2 + ph[0] + z * 21) + .6 * np.sin(th * 3 + ph[1] - z * 33))) * (1 + wob * 2.5 * math.sin(z * 30 + ph[2]))
        q[-1] = q[0]
        return np.stack([hw * k * ct * q, hh * k * st * q + sag * (z / length) ** 2, np.full_like(th, z)], 1)

    zs = np.linspace(-body, body, side_rings)
    P = np.stack([ring(z) for z in zs])
    parts = [grid_mesh(P, np.stack([side_uv(th, (z + body) / (2 * body)) for z in zs]))]
    if knot:
        rs = [1.0, .93, .78, .55, .30, .12, .07, .10, 0.0]
        zz = [0, .34, .66, .88, .98, 1.02, 1.16, 1.30, 1.31]
    else:
        rs, zz = [1.0, .93, .78, .50, 0.0], [0, .34, .66, .90, 1.0]
    for sgn, cap, rim in ((1, CAP_A, P[-1]), (-1, CAP_B, P[0])):
        Q, U = [], []
        # the back end is hardly ever seen: three rings are enough unless pieces get turned round
        rows = list(zip(rs, zz)) if sgn > 0 or both_ends else [(1.0, 0), (.70, .75), (0.0, 1.0)]
        for r, z in rows:
            p = rim * [r, r, 1]
            p[:, 2] = sgn * (body + dome * z)
            ru = .05 if z > 1.1 else r
            Q.append(p)
            U.append(np.stack([cap[0] + cap[2] * ru * ct * sgn, cap[1] + cap[2] * ru * st], 1))
        Q, U = np.stack(Q), np.stack(U)
        parts.append(grid_mesh(Q, U) if sgn > 0 else grid_mesh(Q[::-1], U[::-1]))
    return clean(merge(parts))


def ball(r, segs=20):
    th = np.linspace(0, TAU, segs + 1)
    ring = lambda a: np.stack([r * math.cos(a) * np.cos(th), r * math.cos(a) * np.sin(th), np.full_like(th, r * math.sin(a))], 1)  # noqa: E731
    lat = np.radians(np.linspace(-52, 52, 8))
    parts = [grid_mesh(np.stack([ring(a) for a in lat]), np.stack([side_uv(th, i / 7) for i in range(8)]))]
    aa = np.radians([52, 63, 74, 84, 90])
    rr = np.cos(aa) / np.cos(aa[0])
    for sgn, cap in ((1, CAP_A), (-1, CAP_B)):
        Q = np.stack([ring(a) * [1, 1, sgn] for a in aa])
        U = np.stack([np.stack([cap[0] + cap[2] * q * np.cos(th) * sgn, cap[1] + cap[2] * q * np.sin(th)], 1) for q in rr])
        parts.append(grid_mesh(Q, U) if sgn > 0 else grid_mesh(Q[::-1], U[::-1]))
    return clean(merge(parts))


def vacuum_pack(hw, hh, length, seed, segs=18, rings=10):
    """Lumpy piece in film; thickness falls to a flat sealed edge at both ends."""
    ph = np.random.default_rng(seed).random(8) * TAU
    th = np.linspace(0, TAU, segs + 1)
    c, st = np.cos(th), np.sin(th)
    k = (np.abs(c) ** 2.3 + np.abs(st) ** 2.3) ** (-1 / 2.3)
    P, U = [], []
    for i in range(rings):
        q = i / (rings - 1)
        e = min(q, 1 - q)
        thick = min(1.0, max(0.0, (e - .045) / .20))
        thick = math.sqrt(1 - (1 - thick) ** 2)
        hk = .0012 + hh * thick * (1 + .10 * math.sin(q * 9 + ph[0]))
        wk = hw * (.80 + .20 * min(1, e / .12)) * (1 + .05 * math.sin(q * 7 + ph[1]))
        lump = 1 + .07 * np.sin(th * 2 + q * 8 + ph[2]) + .05 * np.sin(th * 3 - q * 11 + ph[3])
        lump[-1] = lump[0]
        P.append(np.stack([wk * k * c, hk * k * st * lump, np.full_like(th, (q - .5) * length)], 1))
        U.append(side_uv(th, q))
    return clean(grid_mesh(np.stack(P), np.stack(U)))


def lathe_y(profile, segs=20):
    """profile rows: (radius, y, zone, t). The first of the two printed labels faces the shopper."""
    th = np.linspace(0, TAU, segs + 1)
    fi = th + math.pi / 2
    parts = []
    for zone in ('side', 'lid'):
        P, U = [], []
        for r, y, _, t in (p for p in profile if p[2] == zone):
            P.append(np.stack([-r * np.sin(fi), np.full_like(th, y), -r * np.cos(fi)], 1))
            if zone == 'side':
                U.append(side_uv(th, t))
            else:
                U.append(np.stack([CAP_B[0] - CAP_B[2] * t * np.sin(fi), CAP_B[1] + CAP_B[2] * t * np.cos(fi)], 1))
        v, u, n, tr = grid_mesh(np.stack(P), np.stack(U))
        if (n[:, 0] * v[:, 0] + n[:, 2] * v[:, 2]).sum() < 0:
            n, tr = -n, tr[:, ::-1]
        parts.append((v, u, n, tr))
    return clean(merge(parts))


def rrect(hx, hz, rad, per=2):
    """Rounded rectangle seen from above: starts at the left, then front (+z), right, back. Returns points and arc 0..1."""
    rad = min(rad, hx * .98, hz * .98)
    pts = [(-hx, 0)]
    for cx, cz, a0 in ((-hx + rad, hz - rad, math.pi), (hx - rad, hz - rad, math.pi / 2), (hx - rad, -hz + rad, 0), (-hx + rad, -hz + rad, -math.pi / 2)):
        for i in range(per + 1):
            a = a0 - i / per * math.pi / 2
            pts.append((cx + rad * math.cos(a), cz + rad * math.sin(a)))
    pts.append((-hx, 0))
    p = np.array(pts)
    arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return p, arc / arc[-1]


def prism(hx, h, hz, rad, top_uv=None, side_cap=None, edge=.004, taper=1.0):
    """Box with rounded corners. Front label is centred at u = .25. top_uv 'side' prints the lid with the large part of the cell."""
    P, U, parts = [], [], []
    rows = [(edge, 0, 0), (0, edge, .02), (0, h - edge, .98), (edge, h, 1)]
    for inset, y, t in rows:
        k = taper + (1 - taper) * y / h
        p, arc = rrect(hx * k - inset, hz * k - inset, rad)
        P.append(np.stack([p[:, 0], np.full(len(p), y - h / 2), p[:, 1]], 1))
        if side_cap:
            U.append(np.stack([side_cap[0] + side_cap[2] * (arc * 1.6 - .8), np.full(len(p), side_cap[1] + side_cap[2] * (t - .5) * .5)], 1))
        else:
            U.append(side_uv(arc * TAU, t))
    parts.append(grid_mesh(np.stack(P), np.stack(U)))
    for top in (True, False):
        ring = P[-1] if top else P[0]
        if not top:
            ring = ring[::-1]
        V = np.concatenate([[[0, ring[0, 1], 0]], ring])
        x, z = V[:, 0] / hx, V[:, 2] / hz
        if top and top_uv == 'side':
            uv = np.stack([SIDE[0] + (SIDE[2] - SIDE[0]) * (x * .5 + .5), SIDE[1] + (SIDE[3] - SIDE[1]) * (.5 - z * .5)], 1)
        else:
            c = CAP_B if not side_cap else side_cap
            uv = np.stack([c[0] + c[2] * .96 * x, c[1] - c[2] * .96 * z], 1)
        n = np.tile([0, 1.0 if top else -1.0, 0], (len(V), 1))
        i = np.arange(1, len(ring))
        parts.append((V, uv, n, np.stack([np.zeros_like(i), i, i + 1], 1)))
    m = outward(clean(merge(parts)))
    return m


def outward(m):
    """Turns triangles so that they agree with the vertex normals."""
    v, u, n, t = m
    g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    bad = (g * n[t].sum(1)).sum(1) < 0
    t = t.copy()
    t[bad] = t[bad][:, ::-1]
    return v, u, n, t


def disc_cap(r, y, cx, cz, h, uv, segs=12):
    """Small screw cap standing on a carton."""
    th = np.linspace(0, TAU, segs + 1)
    ring = lambda q, yy: np.stack([cx + q * np.sin(th), np.full_like(th, yy), cz + q * np.cos(th)], 1)  # noqa: E731
    P = np.stack([ring(r, y), ring(r, y + h), ring(r * .9, y + h), ring(0, y + h)])
    return outward(clean(grid_mesh(P, np.tile(np.array(uv)[None, None, :2], (4, segs + 1, 1)))))


def slab(r, h, arc, segs=24):
    """Cheese wheel, or the part of it that is left: the cut faces show CAP_A. A cut faces the shopper."""
    if arc >= 360:
        e = min(.014, h * .3)
        bow = [(r - e * (1 - math.cos(q)), h / 2 - e * (1 - math.sin(q)), q) for q in np.linspace(0, math.pi / 2, 4)]
        return lathe_y([(0, -h / 2, 'side', 0), (r - e, -h / 2, 'side', .02), (r - e * .3, -h / 2 + e * .3, 'side', .05), (r, -h / 2 + e, 'side', .08)]
                       + [(a, y, 'side', .92 + .08 * q / (math.pi / 2)) for a, y, q in bow] + [(r - e, h / 2, 'lid', .98), (0, h / 2, 'lid', 0)], segs)
    a = math.radians(arc)
    k = max(6, int(segs * 1.7 * arc / 360))
    th = np.linspace(0, a, k + 1) + (math.pi if arc == 180 else math.pi / 2 + .25)      # angle from +x, y up
    rim = np.stack([np.cos(th), np.sin(th)], 1)
    e = .015
    bow = [(r - e * (1 - math.cos(q)), h / 2 - e * (1 - math.sin(q))) for q in np.linspace(0, math.pi / 2, 5)]
    prof = [(q, -y) for q, y in bow[::-1]] + bow
    P = np.stack([np.stack([rim[:, 0] * q, np.full(k + 1, y), -rim[:, 1] * q * (1 if arc != 180 else -1)], 1)
                  for q, y in prof])
    if arc == 180:
        P[..., 2] = -np.abs(P[..., 2])
    v, u, n, t = grid_mesh(P, np.stack([side_uv((th - th[0]) / a * TAU * .9, t) for t in [(y / h) + .5 for _, y in prof]]))
    parts = [(v, u, n if (n * v * [1, 0, 1]).sum() > 0 else -n, t)]
    for row, sg in ((P[-1], 1), (P[0], -1)):
        V = np.concatenate([[[0, sg * h / 2, 0]], row])
        uv = np.stack([CAP_B[0] + CAP_B[2] * V[:, 0] / r, CAP_B[1] + CAP_B[2] * V[:, 2] / r], 1)
        i = np.arange(1, k + 1)
        parts.append((V, uv, np.tile([0, float(sg), 0], (len(V), 1)), np.stack([np.zeros_like(i), i, i + 1], 1)))
    for end, sg in ((0, -1), (-1, 1)):
        c = P[:, end]
        V = np.array([[0, -h / 2, 0], *c, [0, h / 2, 0]])
        q = np.hypot(V[:, 0], V[:, 2]) / r
        uv = np.stack([CAP_A[0] + CAP_A[2] * (q * 1.9 - .95) * sg, CAP_A[1] + CAP_A[2] * V[:, 1] / r * 1.9], 1)
        d = c[0] * [1, 0, 1] / np.linalg.norm(c[0] * [1, 0, 1])
        nn = np.cross(d, [0, 1, 0])
        mid = P[0].mean(0) * [1, 0, 1]
        nn = -nn if nn @ mid > 0 else nn
        parts.append((V, uv, np.tile(nn, (len(V), 1)), np.array([[0, i, i + 1] for i in range(1, len(V) - 1)])))
    v, u, n, t = outward(merge(parts))
    return v, u, n, t


def meat_cut(hw, hh, length, seed, segs=18, rings=9):
    """Boneless cut lying along z: soft uneven cross-section, the front end sliced flat."""
    ph = np.random.default_rng(seed).random(8) * TAU
    th = np.linspace(0, TAU, segs + 1)
    ct, st = np.cos(th), np.sin(th)
    P, U = [], []
    for i in range(rings):
        q = i / (rings - 1)
        e = math.sqrt(max(0, 1 - max(0, (.30 - q) / .30) ** 2)) * .98 + .02     # the back end is rounded
        a = 1 + .09 * np.sin(th * 2 + q * 5 + ph[0]) + .06 * np.sin(th * 3 - q * 8 + ph[1]) + .03 * np.sin(th * 5 + q * 11 + ph[2])
        a[-1] = a[0]
        k = (np.abs(ct) ** 2.5 + np.abs(st) ** 2.5) ** (-1 / 2.5)
        y = hh * k * st * a * e
        y = np.where(y < 0, np.maximum(y, -hh * .82), y)                        # lies flat on the tray
        P.append(np.stack([hw * k * ct * a * e * (1 + .05 * math.sin(q * 7 + ph[3])), y, np.full_like(th, (q - .5) * length)], 1))
        U.append(side_uv(th, q))
    front = P[-1]
    Q = np.stack([front * [k, k, 1] + [0, 0, d] for k, d in ((1, 0), (.95, .006), (.5, .008), (0, .008))])
    V = np.stack([np.stack([CAP_A[0] + CAP_A[2] * k * ct, CAP_A[1] + CAP_A[2] * k * st], 1) for k in (1, .95, .5, 0)])
    return clean(merge([grid_mesh(np.stack(P), np.stack(U)), grid_mesh(Q, V)]))


def round_bread(r, h, kind):
    """Flat bread with a thick rim and a stamped middle, a bun, or a bun pinched into three corners."""
    y = lambda q: (q - .5) * h  # noqa: E731
    if kind == 'patir':
        rows = [(0, 0, 'side', 0), (.86, 0, 'side', .10), (.97, .18, 'side', .40), (1, .45, 'side', .70), (.96, .76, 'side', 1), (.96, .76, 'lid', .98),
                (.86, .96, 'lid', .88), (.74, .98, 'lid', .76), (.60, .74, 'lid', .62), (.48, .50, 'lid', .50), (.24, .46, 'lid', .25), (0, .50, 'lid', 0)]
    elif kind == 'pizza':
        rows = [(0, 0, 'side', 0), (.92, 0, 'side', .2), (1, .5, 'side', .8), (.97, .85, 'side', 1), (.97, .85, 'lid', .98), (.90, 1, 'lid', .90), (.80, .68, 'lid', .80), (0, .72, 'lid', 0)]
    else:
        rows = [(0, 0, 'side', 0), (.80, 0, 'side', .10), (.96, .18, 'side', .45), (1, .38, 'side', .75), (.95, .62, 'side', 1), (.95, .62, 'lid', .99), (.80, .82, 'lid', .82),
                (.52, .95, 'lid', .54), (.25, .99, 'lid', .26), (0, 1, 'lid', 0)]
    v, u, n, t = lathe_y([(r * a, y(b), z, q) for a, b, z, q in rows], 20 if kind == 'patir' else 14)
    if kind == 'pillow':
        k = 1 + .17 * np.cos(3 * np.arctan2(v[:, 0], v[:, 2]))
        v = v * np.stack([k, np.ones(len(v)), k], 1)
    return v, u, n, t


def pouch(hx, h, hz, segs=20):
    """Stand-up bag: oval at the bottom, flat sealed edge on top."""
    th = np.linspace(0, TAU, segs + 1)
    P, U = [], []
    for q in (0, .02, .10, .25, .45, .65, .82, .93, 1):
        d = hz * (1 - max(0, (q - .10) / .84) ** 1.7) if q < .94 else 0
        k = .97 if q < .02 else 1
        e = 2 / 2.6
        c, si = np.cos(th), np.sin(th)
        P.append(np.stack([-hx * k * np.sign(c) * np.abs(c) ** e, np.full_like(th, (q - .5) * h), max(d * k, .0012) * np.sign(si) * np.abs(si) ** e], 1))
        U.append(side_uv(th, q))
    P.insert(0, P[0] * [0, 1, 0])
    U.insert(0, U[0])
    return outward(clean(grid_mesh(np.stack(P), np.stack(U))))


def eggs(hx, h, hz, grid):
    """A tray of eggs. Seen from above the texture shows the same grid of eggs, see look 'eggs' in build_textures.py."""
    gx, gz = grid
    k = 4
    X, Z = np.meshgrid(np.linspace(-1, 1, gx * k + 1), np.linspace(-1, 1, gz * k + 1))
    lx, lz = ((X * .5 + .5) * gx) % 1 * 2 - 1, ((Z * .5 + .5) * gz) % 1 * 2 - 1
    dome = np.sqrt(np.clip(1 - (lx ** 2 + lz ** 2) / .86, 0, 1))
    Y = (-.5 + .42 + .58 * dome) * h
    P = np.stack([X * hx, Y, Z * hz], -1)
    U = np.stack([SIDE[0] + (SIDE[2] - SIDE[0]) * (X * .5 + .5), SIDE[1] + (SIDE[3] - SIDE[1]) * (.5 - Z * .5)], -1)
    parts = [grid_mesh(P, U)]
    v, u, n, t = parts[0]
    n = np.where(n[:, 1:2] < 0, -n, n)
    parts = [(v, u, n, t)]
    for edge, uv, out, along in ((P[-1], U[-1], (0, 0, 1), gx), (P[0], U[0], (0, 0, -1), gx), (P[:, -1], U[:, -1], (1, 0, 0), gz), (P[:, 0], U[:, 0], (-1, 0, 0), gz)):
        low = edge.copy()
        low[:, 1] = -h / 2
        mid = (edge + low) / 2 + np.array(out) * .006
        q = np.linspace(0, 1, len(edge))
        half = .5 / (gz if along == gx else gx)
        rows = []
        for t_ in (0, .55, 1):                         # the side shows one row of eggs of the same picture
            if along == gx:
                rows.append(np.stack([uv[:, 0], np.full(len(q), SIDE[1] + (SIDE[3] - SIDE[1]) * half * (2 - 1.9 * t_))], 1))
            else:
                rows.append(np.stack([np.full(len(q), SIDE[0] + (SIDE[2] - SIDE[0]) * half * (2 - 1.9 * t_)), uv[:, 1]], 1))
        V = np.concatenate([edge, mid, low])
        m = len(edge)
        i = np.arange(m - 1)
        T = np.concatenate([np.stack([a + i, a + i + 1, a + m + i + 1], 1) for a in (0, m)] + [np.stack([a + i, a + m + i + 1, a + m + i], 1) for a in (0, m)])
        parts.append((V, np.concatenate(rows), np.tile(np.array(out, float), (len(V), 1)), T))
    return outward(merge(parts))


def bent(points, radii, uv=None, segs=6):
    """Tube through points; uv puts the whole tube on one spot of the picture."""
    pts, rings, us = np.array(points, float), [], []
    th = np.linspace(0, TAU, segs + 1)
    for i, r in enumerate(radii):
        d = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]
        d /= np.linalg.norm(d)
        a = np.cross(d, [0, 0, 1.0] if abs(d[2]) < .8 else [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        rings.append(pts[i] + r * (np.cos(th)[:, None] * a + np.sin(th)[:, None] * b))
        us.append(side_uv(th, i / (len(radii) - 1)) if uv is None else np.tile(np.array(uv, float), (segs + 1, 1)))
    v, u, n, t = grid_mesh(np.stack(rings), np.stack(us))
    mid = np.repeat(pts[:len(radii)], segs + 1, 0)
    n = np.where(((v - mid) * n).sum(1, keepdims=True) < 0, -n, n)
    return outward((v, u, n, t))


def pepper(at, d, length, r, uv=None):
    at, d = np.array(at, float), np.array(d, float) / np.linalg.norm(d)
    q = np.linspace(0, 1, 6)
    pts = [at + d * length * k + np.array([0, -.16 * length * k * k, 0]) for k in q]
    return bent(pts, [r * a for a in (.30, .62, 1, .92, .60, .04)], uv)


def chili_string(length, seed):
    """Dried red peppers tied to a string; hangs from its origin."""
    rng = np.random.default_rng(seed)
    parts = [bent([(0, 0, 0), (0, -length * .5, .002), (0, -length * .98, 0)], [.0016] * 3, (.5, SIDE[1] + .01), 4)]
    for i in range(24):
        y = -.05 - (length - .14) * i / 24
        a = i * 2.4 + rng.uniform(-.4, .4)
        parts.append(pepper((0, y, 0), (math.cos(a) * .75, -.75 - rng.uniform(0, .5), math.sin(a) * .75), rng.uniform(.060, .085), rng.uniform(.0075, .0105)))
    return merge(parts)


LEAF = np.array([(0, -.16), (.42, -.38), (.46, .02), (.82, .30), (.34, .40), (0, 1), (-.34, .40), (-.82, .30), (-.46, .02), (-.42, -.38)])


def ivy(half, sag, seed):
    """Garland of ivy with a few peppers, along x."""
    rng = np.random.default_rng(seed)
    line = lambda x: np.array([x, -sag * (1 - (x / half) ** 2) + .012 * math.sin(x * 19), 0])  # noqa: E731
    xs = np.linspace(-half, half, 12)
    parts = [bent([line(x) for x in xs], [.0022] * 12, (.06, SIDE[1] + .02), 4)]
    for i in range(54):
        x = -half + 2 * half * (i + rng.uniform(.1, .9)) / 54
        r = rot(rng.uniform(-.7, .7), rng.uniform(-.5, .6), rng.uniform(0, TAU))
        k = rng.uniform(.020, .034)
        P = np.concatenate([[[0, .10, .10]], np.stack([LEAF[:, 0], LEAF[:, 1], np.zeros(10)], 1)]) * k @ r.T + line(x) + [0, 0, rng.uniform(.004, .022)]
        uv = np.stack([SIDE[0] + (SIDE[2] - SIDE[0]) * (.5 + .5 * np.r_[0, LEAF[:, 0]]), SIDE[1] + (SIDE[3] - SIDE[1]) * (.28 + .7 * np.r_[.1, LEAF[:, 1]].clip(-.38, 1))], 1)
        i0 = np.arange(1, 11)
        T = np.stack([np.zeros(10, int), i0, i0 % 10 + 1], 1)
        nn = r @ np.array([0, 0, 1.0])
        nn = nn if nn[2] > 0 else -nn
        for sg in (1, -1):
            parts.append(outward((P, uv, np.tile(nn * sg, (11, 1)), T)))
    for x in (-half * .72, -half * .2, half * .35, half * .8):
        parts.append(pepper(line(x), (rng.uniform(-.3, .3), -1, .1), .075, .0085, (CAP_A[0], CAP_A[1])))
    return merge(parts)


def bunch(r, length, n, seed):
    """Sausages or dried meat hanging side by side from one hook."""
    rng = np.random.default_rng(seed)
    parts = []
    for i in range(n):
        ln = length * rng.uniform(.82, 1)
        v, u, nn, t = tube(r, r * .92, ln, 2.1, 9, 3, r * 1.1, sag=r * .8, wob=.03, seed=seed + i, both_ends=True)
        a = TAU * i / n
        o = np.array([math.cos(a), 0, math.sin(a)]) * (r * (1.1 if n < 4 else 1.75))
        R = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)
        parts.append((v @ R.T + o + [0, -ln / 2 - .05, 0], u, nn @ R.T, t))
        parts.append(bent([(0, 0, 0), o + [0, -.05, 0]], [.0012, .0012], (CAP_A[0], CAP_A[1]), 4))
    return merge(parts)


def make_product(s):
    sh = s['shape']
    if sh == 'sdf':
        a = np.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build', f"sdf_{s['key']}.npz"))
        s['dims'] = tuple(np.abs(a['v']).max(0))
        return a['v'], a['u'], a['n'], a['t']
    d = s['dims']
    seed = sum(map(ord, s['key']))
    if sh in ('patir', 'bun', 'pillow'):
        return round_bread(*d, 'pizza' if s['look'] == 'pizza' else sh)
    if sh == 'pouch':
        return pouch(*d)
    if sh == 'sack':
        v, u, n, t = prism(*d, .05, edge=.022)
        k = 1 + .16 * np.sin(v[:, 0] * 23 + 1) * np.cos(v[:, 1] * 17)
        return v * np.stack([np.ones(len(v)), np.ones(len(v)), k], 1), u, n, t
    if sh == 'eggs':
        return eggs(*d, s['grid'])
    if sh == 'chili':
        return chili_string(d[1], seed)
    if sh == 'ivy':
        return ivy(d[0], d[1], seed)
    if sh == 'bunch':
        return bunch(*d, seed)
    if s['look'] == 'crust' and sh == 'loaf':
        return tube(d[0], d[1], d[2], 2.7, 20, 4, d[1] * .62, wob=.014, seed=seed, knot=False)
    if sh == 'box':
        m = prism(d[0], d[1], d[2], .006, edge=.0025)
        if 'cap_xz' in s:
            m = merge([m, disc_cap(.013, d[1] / 2, *s['cap_xz'], .012, CAP_A)])
        return m
    if sh == 'tray':
        return prism(d[0], d[1], d[2], .016, top_uv='side', side_cap=CAP_A, edge=.004, taper=.93)
    if sh == 'wheel':
        return slab(d[0], d[1], s.get('arc', 360), 28 if d[0] > .1 else 16)
    if sh == 'cut':
        return meat_cut(*d, seed)
    if sh in ('tub', 'can', 'bottle'):
        r, h = d
        y = lambda q: (q - .5) * h  # noqa: E731
        if sh == 'tub':
            k = s['taper']
            return lathe_y([(0, y(0), 'side', 0), (r * k * .97, y(0), 'side', .01), (r * k, y(.02), 'side', .03), (r * .97, y(.88), 'side', 1.0),
                            (r, y(.885), 'lid', .99), (r, y(.985), 'lid', .95), (r * .97, y(1), 'lid', .92), (r * .9, y(.985), 'lid', .86), (0, y(.985), 'lid', 0)], 16)
        if sh == 'can':
            return lathe_y([(0, y(0), 'side', 0), (r * .80, y(0), 'side', .01), (r, y(.05), 'side', .06), (r, y(.90), 'side', .95), (r * .84, y(.975), 'side', 1),
                            (r * .84, y(.975), 'lid', .99), (r * .84, y(1), 'lid', .97), (r * .78, y(.975), 'lid', .90), (0, y(.975), 'lid', 0)], 14)
        if s['kind'] == 'glass':
            prof = [(0, 0, 0), (.92, 0, .01), (1, .02, .03), (1, .56, .56), (.86, .66, .66), (.42, .84, .84), (.38, .93, .96)]
            lid = [(.42, .93, .99), (.43, .985, .93), (.36, 1, .85), (0, 1, 0)]
        else:
            prof = [(0, 0, 0), (.90, 0, .01), (1, .03, .04), (1, .72, .74), (.90, .80, .83), (.52, .88, .92), (.46, .90, .96)]
            lid = [(.50, .90, .99), (.50, .985, .93), (.46, 1, .88), (0, 1, 0)]
        return lathe_y([(r * a, y(b), 'side', t) for a, b, t in prof] + [(r * a, y(b), 'lid', t) for a, b, t in lid], 14)
    if sh == 'loaf' and s.get('power'):
        return tube(d[0], d[1], d[2], s['power'], 24, 2, d[1] * .16, wob=.002, seed=seed, knot=False)
    if sh == 'roll':
        return tube(d[0], d[0], d[1], 2.0, 16, 3, d[0] * .62, sag=-.006, wob=.010, seed=seed)
    if sh == 'loaf':
        return tube(d[0], d[1], d[2], 3.6, 20, 3, d[1] * .42, wob=.006, seed=seed, knot=s['look'] == 'film', both_ends='cut' in s)
    if sh == 'ball':
        return ball(d[0])
    if sh == 'links':
        r, length, n = d
        parts = []
        for i in range(n):
            v, u, nn, t = tube(r, r, length, 2.0, 9, 2, r * .95, sag=.004, knot=False, seed=seed + i)
            parts.append((v + [(i - (n - 1) / 2) * r * 1.94, 0, 0], u, nn, t))
        return merge(parts)
    if sh == 'vac':
        return vacuum_pack(*d, seed)
    r, h = d
    y = lambda q: (q - .5) * h  # noqa: E731
    if sh == 'jar':
        return lathe_y([
            (0, y(0), 'side', 0), (r * .86, y(0), 'side', .01), (r * .98, y(.03), 'side', .04), (r, y(.08), 'side', .10),
            (r, y(.66), 'side', .88), (r * .97, y(.74), 'side', .95), (r * .87, y(.80), 'side', 1.0),
            (r * .93, y(.80), 'lid', .99), (r * .95, y(.815), 'lid', .98), (r * .95, y(.965), 'lid', .93),
            (r * .92, y(.99), 'lid', .90), (r * .82, y(1.0), 'lid', .84), (r * .78, y(.988), 'lid', .80), (0, y(.988), 'lid', 0)])
    return lathe_y([  # cup
        (0, y(0), 'side', 0), (r * .72, y(0), 'side', .02), (r * .75, y(.02), 'side', .05), (r * .93, y(.88), 'side', 1.0),
        (r * .97, y(.88), 'lid', .99), (r, y(.895), 'lid', .98), (r, y(.985), 'lid', .93), (r * .97, y(1.0), 'lid', .90),
        (r * .90, y(1.0), 'lid', .86), (r * .87, y(.975), 'lid', .82), (0, y(.975), 'lid', 0)])


# ---------------------------------------------------------------- stacking
def rot(yaw=0.0, pitch=0.0, roll=0.0):
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    return ry @ rx @ rz


def jit(a):
    return float(RNG.uniform(-a, a))


def stack(s, xa, xb, y, room, front=.255, whole=False):
    """Fills local x = xa..xb on shelf height y. Returns [(position, rotation)] in fridge space."""
    d, sh = s['dims'], s['shape']
    out = []
    if sh in ('box', 'bottle', 'tub', 'can', 'wheel', 'pouch', 'eggs') or (sh == 'jar' and s['atlas'] != 'products'):
        return stand(s, xa, xb, y, room, front)
    if sh in ('roll', 'ball', 'loaf') and not whole and (xb - xa) / (2 * d[0]) > 11:
        # one long even pile looks machine-made: make two of different height
        m = xa + (xb - xa) * float(RNG.uniform(.42, .60))
        lower = room if RNG.random() < .4 else room - 1.8 * (d[1] * 2 if sh == 'loaf' else d[0] * 1.732) * .5
        a, b = (room, lower) if RNG.random() < .5 else (lower, room)
        return stack(s, xa, m - .012, y, a, front, True) + stack(s, m + .012, xb, y, b, front, True)
    if sh in ('roll', 'ball'):
        r, length = d[0] * 1.02, d[1]
        rows = min(5, int((room - 2 * r) / (r * 1.732)) + 1)
        n0 = int((xb - xa) / (2 * r))
        off = ((xb - xa) - n0 * 2 * r) / 2
        for k in range(rows):
            n = n0 - k
            # a shop pile is never complete: the top row is short
            miss = int(RNG.integers(1, max(2, n0 // 2))) if k == rows - 1 else 0
            left = int(RNG.integers(0, miss + 1)) if miss else 0
            for i in range(left, n - (miss - left)):
                out.append(((xa + off + r * (1 + k) + i * 2 * r + jit(.0015), y + r + k * r * 1.732,
                             front - length / 2 - d[0] * .25 + jit(.020)),
                            rot(yaw=jit(.05), roll=jit(.5) if s.get('cap') else jit(3.1))))
    elif sh == 'loaf':
        hw, hh, length = d
        w = 2.04 * hw
        rows = min(4, int(room / (2 * hh)))
        n0 = int((xb - xa) / w)
        for k in range(rows):
            n = n0 - (k % 2)
            for i in range(n):
                if k == rows - 1 and RNG.random() < .35:
                    continue
                flip = math.pi if (s.get('cut') and RNG.random() < .3) else 0
                out.append(((xa + ((xb - xa) - n * w) / 2 + (i + .5) * w, y + hh + k * hh * 1.98, front - length / 2 + jit(.012)),
                            rot(yaw=flip + jit(.03))))
    elif sh == 'links':
        r, length, n = d
        w = r * 1.94 * n + .012
        rows = min(6, int(room / (2 * r)))
        for c in range(int((xb - xa) / w)):
            for k in range(max(2, rows - int(RNG.integers(0, 3)))):
                out.append(((xa + w * (c + .5) + jit(.004), y + r + k * r * 1.94, front - length / 2 + jit(.016)), rot(yaw=jit(.05))))
    elif sh == 'vac' and d[2] > .35:   # long packs lean side by side
        hw, hh, length = d
        w = hw * 1.36
        for i in range(int((xb - xa) / w)):
            for k in range(2):
                out.append(((xa + w * (i + .5 + .25 * k), y + hh * 1.3 + k * hh * 1.75, front - length / 2 + jit(.02)),
                            rot(yaw=.16 + jit(.07), roll=.42 + jit(.12))))
    elif sh == 'vac':
        hw, hh, length = d
        w = hw * 1.94
        n = int((xb - xa) / w)
        for k in range(min(4, int(room / (hh * 1.8)))):
            for i in range(n - (k % 2)):
                if k >= 2 and RNG.random() < .25:
                    continue
                out.append(((xa + w * (i + .5 + .5 * (k % 2)) + jit(.008), y + hh * .95 + k * hh * 1.72, front - length / 2 + jit(.025)),
                            rot(yaw=jit(.22) + (math.pi if RNG.random() < .4 else 0), pitch=jit(.05), roll=jit(.10))))
    else:                              # jars and cups stand in two lines
        r, h = d
        w = 2 * r + .008
        rows = 2 if sh == 'cup' else 1
        for line in range(2):
            for i in range(int((xb - xa) / w)):
                for k in range(rows):
                    if line == 0 and k == rows - 1 and RNG.random() < .10:
                        break
                    out.append(((xa + w * (i + .5), y + h / 2 + k * h * .985 + .0005, front - r - line * w - .01 + jit(.004)), rot(yaw=jit(.5))))
    return out


def stand(s, xa, xb, y, room, front):
    """Packs standing in straight lines, label to the shopper, the odd one missing at the front."""
    d, sh = s['dims'], s['shape']
    hx, h, hz = d if sh in ('box', 'pouch', 'eggs') else (d[0], d[1], d[0])
    pitch = h * (.965 if sh == 'tub' else 1) + .0006
    high = max(1, min(s.get('high', 1), int((room - .004) / pitch)))
    if sh == 'wheel' and 'high' not in s:
        high = max(1, int((room - .01) / pitch))
    w = 2 * hx + (.012 if sh == 'wheel' else .005)
    n = int((xb - xa) / w)
    gap = ((xb - xa) - n * w) / max(1, n)          # spread over the whole slot
    lines = 1 if hz > .1 else max(1, min(3 if hz < .034 else 2, int(.56 / (2 * hz + .004))))
    if s.get('file'):                              # flat packs stand one behind the other, leaning back
        return [((xa + (w + gap) * (i + .5), y + h / 2 * .985 + .003, front - .012 - .019 * k), rot(pitch=-.14 + jit(.02), yaw=jit(.02))) for i in range(n) for k in range(8)]
    out = []
    for line in range(lines):
        for i in range(n):
            gone = int(RNG.random() < .10) + (high if RNG.random() < .03 else 0) if line == 0 else 0
            for k in range(high - min(gone, high)):
                out.append(((xa + (w + gap) * (i + .5) + jit(.0015), y + h / 2 + k * pitch + .0005, front - hz - .004 - line * (2 * hz + .004) + jit(.003)),
                            rot(yaw=jit(.04 if sh == 'box' else .16))))
    return out


def heap(s, xa, xb, y, za, zb, layers, yaw=3.1, tight=.96):
    """A pile that gets smaller towards the top, as in a basket."""
    v = s['mesh'][0]
    w, h, dz = np.ptp(v, 0) * [tight, .74, tight]
    out = []
    for k in range(layers):
        e = k * .42 * min(w, dz)
        a, b, c, d = xa + e, xb - e, za + e, zb - e
        nx, nz = int((b - a) / w), int((d - c) / dz)
        if nx < 1 or nz < 1:
            break
        px, pz = (b - a) / nx, (d - c) / nz
        for j in range(nz):
            for i in range(nx):
                if k == layers - 1 and RNG.random() < .25:
                    continue
                tip = .10 + .10 * k
                out.append(((a + px * (i + .5) + jit(.006), y + h * .68 + k * h + jit(.003), c + pz * (j + .5) + jit(.006)), rot(yaw=jit(yaw), pitch=jit(tip), roll=jit(tip))))
    return out


def lay(s, xa, xb, y, za, zb, high=1, yaw=.10, gap=.008, tilt=0.0):
    """Covers a flat deck (counter or freezer) between za (back) and zb (front) with pieces lying down."""
    d, sh = s['dims'], s['shape']
    off = np.zeros(3)
    if 'arc' in s:                                 # a wedge takes less room than the full wheel
        lo, hi = s['mesh'][0].min(0), s['mesh'][0].max(0)
        off, d = -(lo + hi) / 2 * [1, 0, 1], (hi - lo) / 2
    hx, h, hz = (d[0], d[1] * 2, d[2]) if 'arc' in s else {'tray': lambda: d, 'box': lambda: d, 'cut': lambda: (d[0], d[1] * 1.82, d[2] / 2), 'vac': lambda: (d[0], d[1] * 2, d[2] / 2), 'loaf': lambda: (d[0], d[1] * 2, d[2] / 2),
                 'sdf': lambda: (d[0], d[1] * 1.5, d[2])}.get(sh, lambda: (d[0], d[1], d[0]))()
    lift = {'cut': d[1] * .82, 'vac': d[1] * .95, 'sdf': .058}.get(sh, h / 2)
    wx, wz = 2 * hx + gap, 2 * hz + gap
    nx, nz = max(1, int((xb - xa) / wx)), max(1, int((zb - za) / wz))
    px, pz = (xb - xa) / nx, (zb - za) / nz
    out = []
    for k in range(high):
        for j in range(nz):
            for i in range(nx):
                if k and k == high - 1 and RNG.random() < .30:
                    continue
                r = rot(yaw=jit(yaw) + (math.pi if sh == 'vac' else 0), pitch=tilt)     # the sticker reads from the front
                o = r @ off
                out.append(((xa + px * (i + .5) + jit(.004) + o[0], y + lift + k * h * .97 + .001, za + pz * (j + .5) + jit(.005) + o[2]), r))
    return out
