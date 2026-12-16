"""Hanging carcasses and a whole chicken, modelled as smooth distance fields.

Writes blender/build/sdf_<key>.npz (low-poly mesh) and sdf_<key>_c.png / _n.png (colour, normal + roughness).
Space: y up with the hook point at 0, z towards the shopper. Run after build_textures.py, then build the sheet 'meat'.
"""
import math
import os
import sys

import bpy
import numpy as np
import openvdb as vdb

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shoplib import BUILD, link, select, setup_cycles, srgb, to_bl  # noqa: E402
from skus import ATLAS  # noqa: E402

PX = ATLAS['meat'][1]


def smin(a, b, k):
    h = np.clip(.5 + .5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def cone(p, a, b, ra, rb, flat=(1, 1, 1)):
    """Rounded cone from a to b; flat squeezes it along x / y / z."""
    s = 1 / np.array(flat, float)
    q, a, b = p * s, np.array(a) * s, np.array(b) * s
    ab = b - a
    t = np.clip(((q - a) @ ab) / (ab @ ab), 0, 1)
    return (np.linalg.norm(q - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)) * min(flat)


def egg(p, c, r):
    r = np.array(r, float)
    k = np.linalg.norm((p - np.array(c)) / r, axis=-1)
    return (k - 1) * r.min()


def noise3(p, freq, seed, octaves=3):
    """Cheap smooth noise from a few random waves, about -1..1."""
    rng = np.random.default_rng(seed)
    out, amp, tot = 0, 1.0, 0
    for _ in range(octaves):
        for _ in range(5):
            d = rng.normal(size=3)
            d *= freq / np.linalg.norm(d)
            out = out + amp * np.sin(p @ d + rng.uniform(0, 6.28) + 1.3 * np.sin(p @ d[[1, 2, 0]] * .7 + rng.uniform(0, 6.28)))
        tot += amp * 1.6
        freq, amp = freq * 2.1, amp * .55
    return out / tot


def ribs(p, y0, y1, pitch, slope):
    """1 on a rib, 0 between two ribs, fading outside y0..y1."""
    y = p[..., 1] + slope * np.abs(p[..., 0])
    f = np.clip((y - y0) / .06, 0, 1) * np.clip((y1 - y) / .06, 0, 1)
    return f, .5 + .5 * np.cos(2 * np.pi * y / pitch)


def sheep(p):
    m = p * [1, 1, 1]
    m[..., 0] = np.abs(m[..., 0])                     # both halves are the same
    d = cone(m, (.150, -.02, 0), (.142, -.15, .005), .016, .024)
    d = smin(d, cone(m, (.142, -.15, .005), (.098, -.36, -.005), .034, .082, (.92, 1, 1.12)), .05)
    d = smin(d, cone(m, (.090, -.36, -.01), (.045, -.54, -.03), .085, .088, (.95, 1, 1.05)), .06)
    d = smin(d, cone(m, (0, -.56, -.035), (0, -.76, -.030), .088, .098, (1.05, 1, .85)), .06)
    d = smin(d, egg(m, (0, -.92, -.005), (.142, .255, .150)), .07)
    d = smin(d, cone(m, (.095, -1.00, -.03), (.118, -1.13, .035), .070, .050), .05)
    d = smin(d, cone(m, (.118, -1.13, .035), (.098, -1.30, .085), .036, .017), .03)
    d = smin(d, cone(m, (0, -1.10, -.03), (0, -1.34, -.005), .066, .046), .05)
    hollow = smin(egg(m, (0, -.90, .045), (.098, .225, .115)), cone(m, (0, -.56, .05), (0, -.78, .05), .030, .062), .05)
    slit = cone(m, (0, -.50, .13), (0, -1.06, .17), .030, .052, (1, 1, 2.2))
    d = smax(d, -smin(hollow, slit, .03), .012)
    f, r = ribs(p, -1.10, -.70, .036, .45)
    d = d + .0035 * f * (1 - r)
    inner = np.clip(1 - np.abs(hollow) / .012, 0, 1)
    return d + .0025 * noise3(p, 26, 1), dict(f=f, r=r, inner=inner)


def leg(p):
    """Beef hind quarter: shank, round, rump and loin. The sawn inner side is flat (+z)."""
    d = cone(p, (0, 0, -.02), (0, -.22, -.02), .030, .050)
    d = smin(d, cone(p, (0, -.22, -.02), (.005, -.40, -.03), .062, .130, (1.05, 1, .95)), .06)
    d = smin(d, egg(p, (.015, -.56, -.035), (.205, .27, .165)), .07)
    d = smin(d, egg(p, (-.015, -.82, -.030), (.165, .20, .125)), .08)
    d = smin(d, cone(p, (-.035, -.92, -.03), (-.045, -1.30, -.03), .118, .105, (1.12, 1, .68)), .07)
    d = smin(d, cone(p, (.085, -.90, -.01), (.115, -1.22, .0), .055, .042, (1.3, 1, .45)), .06)
    cut = p[..., 2] - .055 - .02 * np.sin(p[..., 1] * 5)
    d = smax(d, cut, .016)
    d = smax(d, -(p[..., 1] + 1.31), .010)
    return d + .004 * noise3(p, 18, 2), dict(cut=np.clip(1 + cut / .012, 0, 1), end=np.clip(1 - (p[..., 1] + 1.31) / .014, 0, 1))


def fore(p):
    """Beef fore quarter: ribs on top, shoulder, neck and the hanging foreleg."""
    d = cone(p, (-.02, -.10, -.03), (-.01, -.62, -.03), .165, .205, (1.10, 1, .42))
    d = smin(d, egg(p, (.02, -.72, -.02), (.215, .27, .150)), .08)
    d = smin(d, cone(p, (-.10, -.80, -.02), (-.165, -1.02, -.01), .115, .080, (1, 1, .85)), .07)
    d = smin(d, cone(p, (.085, -.84, .0), (.10, -1.05, .01), .098, .060), .06)
    d = smin(d, cone(p, (.10, -1.05, .01), (.095, -1.32, .02), .048, .030), .04)
    cut = p[..., 2] - .060
    d = smax(d, cut, .018)
    d = smax(d, p[..., 1] + .035, .012)
    f, r = ribs(p, -.70, -.04, .062, -.18)
    back = np.clip(p[..., 2] / .03, 0, 1)             # ribs show on the inner side
    d = d + .009 * f * (1 - r) * back
    return d + .004 * noise3(p, 18, 3), dict(cut=np.clip(1 + cut / .012, 0, 1), f=f * back, r=r, end=np.clip(1 + (p[..., 1] + .035) / .014, 0, 1))


def chicken(p):
    """Lies on its back, legs towards the shopper. Origin in the middle, y up."""
    m = p * [1, 1, 1]
    m[..., 0] = np.abs(m[..., 0])
    d = egg(m, (0, 0, -.010), (.070, .056, .100))
    d = smin(d, egg(m, (.026, .030, -.035), (.044, .032, .072)), .03)
    d = smin(d, cone(m, (.052, .004, .045), (.040, .022, .098), .038, .020), .018)
    d = smin(d, cone(m, (.040, .022, .098), (.026, .030, .132), .012, .011), .012)
    d = smin(d, cone(m, (.066, .006, -.060), (.088, .002, -.005), .017, .014), .012)
    d = smin(d, cone(m, (.088, .002, -.005), (.070, .010, -.048), .012, .008), .008)
    return d + .0012 * noise3(p, 90, 4), {}


FAT, MEAT, BONE = srgb(226, 205, 178)[:3], srgb(132, 44, 40)[:3], srgb(226, 210, 184)[:3]


def mix(a, b, t):
    return a + (np.asarray(b) - a) * np.clip(t, 0, 1)[..., None]


def paint(key, p, x):
    """Linear colour and roughness of every point of the surface."""
    n1, n2, n3 = noise3(p, 9, 11), noise3(p, 34, 12), noise3(p * [1, .25, 1], 120, 13)
    c = np.broadcast_to(np.array(MEAT), p.shape) * (1 + .22 * n3 + .18 * n2)[..., None]
    if key == 'g_tovuq':
        c = np.broadcast_to(np.array(srgb(236, 200, 160)[:3]), p.shape) * (1 + .06 * n2)[..., None]
        c = mix(c, srgb(226, 150, 130)[:3], (n1 - .1) * .8)
        return c, np.full(len(p), .36)
    patch = n1 + .7 * n2 + .35 * noise3(p, 75, 16)
    fat = np.clip(.5 + .85 * (patch + (.38 if key == 'h_qoy' else .16)), 0, 1)                 # fat cover with red showing through
    if key == 'h_qoy':
        fat = np.clip(fat + np.clip((-.52 - p[:, 1]) * 2.4, 0, .35) - np.clip((p[:, 1] + .50) * 1.0, 0, .42), 0, 1)
    else:
        fat = np.clip(fat - np.clip((p[:, 1] + .30) * 1.2, 0, .4), 0, 1)
    c = mix(c, srgb(188, 116, 100)[:3], np.clip(fat * 1.6, 0, 1) * .75)          # thin skin over the muscle
    c = mix(c, np.array(FAT) * (.96 + .07 * n2)[..., None], np.clip(fat * 1.35 - .30, 0, 1) * .90)
    if 'f' in x:
        w = .22 + .78 * x['inner'] if 'inner' in x else 1                       # ribs show inside, outside they lie under fat
        c = mix(c, srgb(158, 74, 62)[:3], x['f'] * (1 - x['r']) * .55 * w)
        c = mix(c, BONE, x['f'] * np.clip(x['r'] * 2 - 1, 0, 1) * .55 * w)
    if 'inner' in x:
        c = mix(c, np.array(srgb(176, 96, 84)[:3]), x['inner'] * (.75 - .3 * x['r'] * x['f']))
    if 'cut' in x:
        face = np.broadcast_to(np.array(srgb(136, 42, 40)[:3]), p.shape) * (1 + .20 * n3 + .22 * n2 + .20 * n1)[..., None]
        face = mix(face, FAT, np.clip((1 - np.abs(noise3(p, 13, 14) + .12 * n2) * 16), 0, 1) * .45)    # seams between muscles
        face = mix(face, FAT, np.clip((noise3(p * [1, .5, 1], 95, 17) - .42) * 4, 0, 1) * .55)         # marbling
        face = mix(face, FAT, np.clip((n1 - .55) * 3, 0, 1) * .8)
        if key == 'h_son':                             # backbone and pelvis along the sawn side
            spine = np.abs(p[:, 0] + .100 + .004 * np.sin(p[:, 1] * 130))
            face = mix(face, BONE, np.clip((.030 - spine) / .008, 0, 1) * np.clip((-.62 - p[:, 1]) * 20, 0, 1) * (.62 + .38 * np.clip(2 * np.cos(p[:, 1] * 130) + 1, 0, 1)))
            face = mix(face, BONE, np.clip((.034 - np.hypot(p[:, 0] - .02, (p[:, 1] + .60) * .8)) / .008, 0, 1))
        else:
            face = mix(face, BONE, x['f'] * np.clip(x['r'] * 2.4 - 1, 0, 1) * .80)
        c = mix(c, face, x['cut'])
    if 'end' in x:
        face = np.broadcast_to(np.array(srgb(146, 38, 38)[:3]), p.shape) * (1 + .2 * n2)[..., None]
        c = mix(c, mix(face, FAT, np.clip(1 - np.abs(noise3(p, 30, 15)) * 9, 0, 1) * .5), x['end'])
    tip = np.clip((p[:, 1] + .06) / .04, 0, 1) if key != 'h_qol' else np.clip((-1.28 - p[:, 1]) / .03, 0, 1)
    c = mix(c, BONE, tip * .9)
    if key == 'h_qoy':                                 # neck and front shanks are cut off
        c = mix(c, np.array(srgb(140, 46, 42)[:3]), np.clip((-1.345 - p[:, 1]) / .012, 0, 1) * .9)
    return c, .42 - .10 * fat


def build(key, fn, lo, hi, voxel, tris):
    ax = [np.arange(a, b, voxel) for a, b in zip(lo, hi)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    d = np.concatenate([fn(P[i:i + 24])[0] for i in range(0, len(P), 24)])
    g = vdb.FloatGrid(background=float(voxel * 4))
    g.copyFromArray(np.clip(d, -voxel * 4, voxel * 4).astype(np.float32))
    pts, quads = g.convertToQuads(isovalue=0)
    p = pts.astype(float) * voxel + np.array(lo)
    _, x = fn(p)
    col, rough = paint(key, p, x)
    quads = quads[:, ::-1]

    def mesh(name, v, f):
        me = bpy.data.meshes.new(name)
        me.from_pydata(to_bl(v).tolist(), [], f.tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        return link(bpy.data.objects.new(name, me))

    high = mesh(key + '_high', p, quads)
    n = np.empty(len(p) * 3)
    high.data.vertices.foreach_get('normal', n)
    if (n.reshape(-1, 3) * (to_bl(p) - to_bl(p).mean(0))).sum() < 0:
        high.data.flip_normals()
    fine = .0006 * noise3(p * [1, .3, 1], 260, 21) + .0008 * noise3(p, 130, 22)
    high.data.vertices.foreach_get('normal', n)
    co = to_bl(p) + n.reshape(-1, 3) * fine[:, None]
    high.data.vertices.foreach_set('co', co.ravel())
    at = high.data.color_attributes.new('c', 'FLOAT_COLOR', 'POINT')
    at.data.foreach_set('color', np.concatenate([np.clip(col, 0, 1), np.clip(rough, 0, 1)[:, None]], 1).astype(np.float32).ravel())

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
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.012)
    bpy.ops.object.mode_set(mode='OBJECT')

    def emit(socket):
        mt = bpy.data.materials.new('m')
        mt.use_nodes = True
        nt = mt.node_tree
        nt.nodes.clear()
        o, e, a = (nt.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeEmission', 'ShaderNodeVertexColor'))
        a.layer_name = 'c'
        nt.links.new(a.outputs[socket], e.inputs[0])
        nt.links.new(e.outputs[0], o.inputs[0])
        return mt

    def bake(kind, socket=None):
        img = bpy.data.images.new('i', PX, PX, alpha=False, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        high.data.materials.clear()
        high.data.materials.append(emit(socket or 'Color'))
        lm = bpy.data.materials.new('low')
        lm.use_nodes = True
        t = lm.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = img
        lm.node_tree.nodes.active = t
        low.data.materials.clear()
        low.data.materials.append(lm)
        select(high, low)
        bpy.context.view_layer.objects.active = low
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.03, margin=10)
        a = np.empty(PX * PX * 4, np.float32)
        img.pixels.foreach_get(a)
        return a.reshape(PX, PX, 4)[..., :3].copy()

    def save(name, a):
        px = np.ones((PX, PX, 4), np.float32)
        px[..., :3] = np.clip(a, 0, 1)
        img = bpy.data.images.new('o', PX, PX, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(px.ravel())
        img.filepath_raw = os.path.join(BUILD, name)
        img.file_format = 'PNG'
        img.save()

    c = bake('EMIT')
    save(f'sdf_{key}_c.png', np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055))
    nm = bake('NORMAL')
    nm[..., 2] = bake('EMIT', 'Alpha')[..., 0]
    save(f'sdf_{key}_n.png', nm)

    me = low.data
    me.calc_loop_triangles()
    loops = np.array([t.loops for t in me.loop_triangles])
    vi = np.empty(len(me.loops), int)
    me.loops.foreach_get('vertex_index', vi)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get('uv', uv)
    co, no = np.empty(len(me.vertices) * 3), np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', co)
    me.vertices.foreach_get('normal', no)
    back = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)  # noqa: E731
    row = np.concatenate([np.round(uv.reshape(-1, 2), 5), vi[:, None]], 1)
    uq, inv = np.unique(row, axis=0, return_inverse=True)
    k = uq[:, 2].astype(int)
    np.savez(os.path.join(BUILD, f'sdf_{key}.npz'), v=back(co.reshape(-1, 3))[k], n=back(no.reshape(-1, 3))[k], u=uq[:, :2], t=inv.ravel()[loops])
    high.hide_render = low.hide_render = True
    print('SDF', key, len(p), 'high', len(loops), 'tris', len(uq), 'verts', p.min(0).round(3), p.max(0).round(3))


bpy.ops.wm.read_factory_settings(use_empty=True)
setup_cycles()
bpy.context.scene.cycles.samples = 4
build('h_qoy', sheep, (-.26, -1.42, -.22), (.26, .04, .22), .0045, 5200)
build('h_son', leg, (-.28, -1.36, -.25), (.28, .06, .12), .0050, 4200)
build('h_qol', fore, (-.32, -1.40, -.22), (.32, .02, .12), .0050, 4600)
build('g_tovuq', chicken, (-.13, -.09, -.15), (.13, .10, .16), .0022, 1300)
