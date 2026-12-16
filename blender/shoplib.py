"""Blender helpers shared by the build: materials, box meshes, lights, light baking and GLB export.

Everything here takes three.js coordinates in metres (x right, y up, z towards the entrance).
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, 'build')
OUT = os.path.join(HERE, '..', 'public', 'assets')
QUICK = '--quick' in sys.argv
MATS = {}


def to_bl(p):
    p = np.asarray(p, np.float64)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def srgb(*c):
    c = np.array(c) / 255.0
    return tuple(np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)) + (1.0,)


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def select(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def mat(name, color=(0.5, 0.5, 0.5, 1), image=None, emit=0.0):
    """Diffuse stand-in used for light bounces; the real look is set up in three.js by name."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    sh = nt.nodes.new('ShaderNodeEmission' if emit else 'ShaderNodeBsdfDiffuse')
    sh.inputs['Color'].default_value = color
    if emit:
        sh.inputs['Strength'].default_value = emit
    elif image:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(BUILD, image), check_existing=True)
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'UVMap'
        nt.links.new(uv.outputs[0], t.inputs[0])
        nt.links.new(t.outputs[0], sh.inputs['Color'])
    nt.links.new(sh.outputs[0], out.inputs[0])
    MATS[name] = m
    return m


class Mesh:
    """Quads with material slots and world-scale UVs (one UV unit = 2.4 m)."""

    def __init__(self, name):
        self.name, self.v, self.f, self.uv, self.m, self.mats, self.n, self.lm = name, [], [], [], [], [], {}, {}

    def strip(self, profile, xa, xb, material, xf):
        """Rounded moulding along x. profile: (y, z) from the bottom up; its outer side looks to +z."""
        p = np.array(profile, float)
        d = np.diff(p, axis=0)
        fn = np.stack([-d[:, 1], d[:, 0]], 1) / np.linalg.norm(d, axis=1)[:, None]
        vn = np.concatenate([fn[:1], fn[:-1] + fn[1:], fn[-1:]])
        vn /= np.linalg.norm(vn, axis=1)[:, None]
        run = np.concatenate([[0], np.cumsum(np.linalg.norm(d, axis=1))])
        for i in range(len(d)):
            (y0, z0), (y1, z1) = p[i], p[i + 1]
            a, b = (xf.rot @ np.array([0, *vn[j]]) for j in (i, i + 1))
            self.n[len(self.f)] = (a, a, b, b)
            self.quad([xf(q) for q in ((xa, y0, z0), (xb, y0, z0), (xb, y1, z1), (xa, y1, z1))],
                      [(xa / 2.4, run[i] / 2.4), (xb / 2.4, run[i] / 2.4), (xb / 2.4, run[i + 1] / 2.4), (xa / 2.4, run[i + 1] / 2.4)], material)

    def quad(self, pts, uvs, material):
        if material not in self.mats:
            self.mats.append(material)
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append((i, i + 1, i + 2, i + 3))
        self.uv += list(uvs)
        self.m.append(self.mats.index(material))

    def box(self, lo, hi, material, skip='', xf=None, r=None):
        """skip lists faces to leave out: x y z are the low sides, X Y Z the high sides.

        Edges between two drawn faces are rounded by r (by default a little, as on any real thing)."""
        least = min(b - a for a, b in zip(lo, hi))
        r = (min(.005, .2 * least) if least >= .008 else 0) if r is None else min(r, .49 * least)
        if r > 0:
            return self.rounded(lo, hi, material, skip, xf, r)
        (x0, y0, z0), (x1, y1, z1) = lo, hi
        faces = {
            'x': [(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)],
            'X': [(x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1)],
            'y': [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
            'Y': [(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)],
            'z': [(x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)],
            'Z': [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
        }
        axes = {'x': (2, 1), 'y': (0, 2), 'z': (0, 1)}
        for k, p in faces.items():
            if k not in skip:
                a, b = axes[k.lower()]
                self.quad([xf(q) if xf else q for q in p], [(q[a] / 2.4, q[b] / 2.4) for q in p], material)

    def rounded(self, lo, hi, material, skip, xf, r):
        """A box whose edges are one slanted strip each, shaded as if round. The strips take their
        baked light from the face beside them, so they cost no room in the lightmap."""
        end = ([float(c) for c in lo], [float(c) for c in hi])
        turn = xf.rot if xf else np.eye(3)
        there = {(i, s) for i in range(3) for s in (0, 1) if 'xyz'[i] not in skip and s == 0 or 'XYZ'[i] not in skip and s == 1}
        loop, at, uvs = {}, {}, {}
        for i, s in sorted(there):
            a, b = [(2, 1), (0, 2), (0, 1)][i]
            ring = [(0, 0), (1, 0), (1, 1), (0, 1)]
            p = []
            for sa, sb in ring:
                q = [0.0] * 3
                q[i] = end[s][i]
                for ax, sg in ((a, sa), (b, sb)):
                    q[ax] = end[sg][ax] + ((r if sg == 0 else -r) if (ax, sg) in there else 0)
                p.append(q)
            n = np.cross(np.subtract(p[1], p[0]), np.subtract(p[2], p[0]))[i]
            if (n > 0) != (s == 1):
                ring, p = ring[::-1], p[::-1]
            first = len(self.f) * 4
            for k, (sa, sb) in enumerate(ring):
                signs = [0] * 3
                signs[i], signs[a], signs[b] = s, sa, sb
                key = (i, *signs)
                loop[key], at[key], uvs[key] = first + k, p[k], (p[k][a] / 2.4, p[k][b] / 2.4)
            self.n[len(self.f)] = (turn @ self.unit(i, s),) * 4
            self.quad([xf(q) if xf else q for q in p], [uvs[(i, *self.signs(i, s, a, c[0], b, c[1]))] for c in ring], material)

        def extra(keys, pts, normals, light_from, out):
            g = np.cross(np.subtract(pts[1], pts[0]), np.subtract(pts[2], pts[0]))
            if g @ out < 0:
                keys, pts, normals, light_from = keys[::-1], pts[::-1], normals[::-1], light_from[::-1]
            self.lm[len(self.f)] = tuple(loop[k] for k in light_from)
            self.n[len(self.f)] = tuple(turn @ (n / np.linalg.norm(n)) for n in normals)
            self.quad([xf(q) if xf else q for q in pts], [uvs[k] for k in light_from], material)

        rank = {(1, 1): 0, (2, 1): 1, (0, 1): 2, (0, 0): 3, (2, 0): 4, (1, 0): 5}     # whose light the strip takes
        for i, j in ((0, 1), (0, 2), (1, 2)):
            k = 3 - i - j
            for si in (0, 1):
                for sj in (0, 1):
                    if (i, si) in there and (j, sj) in there:
                        sg = [0] * 3
                        sg[i], sg[j] = si, sj
                        ends = [tuple(sg[:k] + [e] + sg[k + 1:]) for e in (0, 1)]
                        keys = [(i, *ends[0]), (i, *ends[1]), (j, *ends[1]), (j, *ends[0])]
                        best = i if rank[(i, si)] < rank[(j, sj)] else j
                        ni, nj = self.unit(i, si), self.unit(j, sj)
                        extra(keys, [at[q] for q in keys], [ni, ni, nj, nj], [(best, *q[1:]) for q in keys], ni + nj)
        for s in ((a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)):
            if all((i, s[i]) in there for i in range(3)):
                keys = [(i, *s) for i in range(3)]
                n = [self.unit(i, s[i]) for i in range(3)]
                best = min(range(3), key=lambda i: rank[(i, s[i])])
                p = [at[q] for q in keys]
                extra(keys + keys[:1], p + [[(a + b) / 2 for a, b in zip(p[2], p[0])]], n + [n[2] + n[0]], [(best, *s)] * 4, sum(n))

    @staticmethod
    def unit(i, s):
        n = np.zeros(3)
        n[i] = 1.0 if s else -1.0
        return n

    @staticmethod
    def signs(i, s, a, sa, b, sb):
        q = [0] * 3
        q[i], q[a], q[b] = s, sa, sb
        return q

    def loft(self, cx, cz, hx, hz, rad, profile, material, cap=False, segs=6):
        """A body with upright rounded corners. profile: (offset outwards, y) from the bottom up.

        Short pieces of the profile count as rounded edges. cap closes the top."""
        dirs, pts = [], []
        for ox, oz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for k in range(segs + 1):
                a = math.radians(a0 + 90 * k / segs)
                dirs.append((math.cos(a), math.sin(a)))
                pts.append((cx + ox * (hx - rad), cz + oz * (hz - rad)))
        dirs, pts, n = np.array(dirs), np.array(pts), len(dirs)
        dirs[np.abs(dirs) < 1e-9] = 0
        ring = lambda o: pts + dirs * (rad + o)  # noqa: E731
        d = np.diff(np.array(profile, float), axis=0)
        ln = np.hypot(d[:, 0], d[:, 1])
        fn = np.stack([d[:, 1], -d[:, 0]], 1) / ln[:, None]          # (outwards, up)
        soft = ln < .02
        run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.concatenate([ring(0), ring(0)[:1]]), axis=0).T))]) / 2.4
        order = sorted(range(len(d)), key=lambda i: soft[i])         # big faces first: the small ones borrow their light
        first = {}
        for i in order:
            lo, hi = fn[i], fn[i]
            if soft[i]:
                lo = fn[i - 1] if i else fn[i]
                hi = fn[i + 1] if i + 1 < len(d) else (np.array([0, 1.0]) if cap else fn[i])
            (o0, y0), (o1, y1) = profile[i], profile[i + 1]
            a, b = ring(o0), ring(o1)
            lender = next((j for j in (i - 1, i + 1) if soft[i] and (j, 0) in first), None)
            straight = [k for k in range(n) if k % (segs + 1) == segs]
            for k in straight + [k for k in range(n) if k % (segs + 1) != segs]:
                q = (k + 1) % n
                f = len(self.f)
                nv = lambda j, t: np.array([dirs[j][0] * t[0], t[1], dirs[j][1] * t[0]])  # noqa: E731
                self.n[f] = (nv(q, lo), nv(k, lo), nv(k, hi), nv(q, hi))
                if lender is not None:
                    e = first[(lender, k)]
                    top = lender < i
                    self.lm[f] = tuple(e[c] for c in ((3, 2, 2, 3) if top else (0, 1, 1, 0)))
                    first[(i, k)] = self.lm[f]
                elif k in straight:
                    first[(i, k)] = tuple(f * 4 + c for c in range(4))
                else:                                                # a corner: half from each neighbour
                    c, m = divmod(k, segs + 1)
                    before, after = first[(i, (c * (segs + 1) - 1) % n)], first[(i, c * (segs + 1) + segs)]
                    e = (before[0], before[0], before[3], before[3]) if m < segs / 2 else (after[1], after[1], after[2], after[2])
                    self.lm[f] = first[(i, k)] = e
                self.quad([(a[q][0], y0, a[q][1]), (a[k][0], y0, a[k][1]), (b[k][0], y1, b[k][1]), (b[q][0], y1, b[q][1])],
                          [(run[k + 1], y0 / 2.4), (run[k], y0 / 2.4), (run[k], y1 / 2.4), (run[k + 1], y1 / 2.4)], material)
        if cap:
            o, y = profile[-1]
            x, z, r = hx + o, hz + o, rad + o
            up = np.array([0, 1.0, 0])

            def flat(p, lm=None):
                f = len(self.f)
                self.n[f] = (up,) * 4
                if lm:
                    self.lm[f] = lm
                self.quad([(cx + q[0], y, cz + q[1]) for q in p], [(q[0] / 2.4, q[1] / 2.4) for q in p], material)
                return f * 4
            flat([(-x, z - r), (x, z - r), (x, -z + r), (-x, -z + r)])
            south = flat([(-x + r, z), (x - r, z), (x - r, z - r), (-x + r, z - r)])
            north = flat([(-x + r, -z + r), (x - r, -z + r), (x - r, -z), (-x + r, -z)])
            for c, light in enumerate((south + 1, south, north + 3, north + 2)):
                mid = pts[c * (segs + 1)] - (cx, cz)
                for k in range(0, segs, 2):
                    p = [mid] + [mid + dirs[c * (segs + 1) + min(k + s, segs)] * r for s in (2, 1, 0)]
                    flat(p, (light,) * 4)

    def build(self, lightmap=None, margin=0.006):
        """lightmap: None, 'unit' (single quad fills the map) or 'pack'."""
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([tuple(p) for p in to_bl(np.array(self.v))], [], self.f)
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array(self.uv, np.float32).ravel())
        for m in self.mats:
            me.materials.append(MATS[m])
        me.polygons.foreach_set('material_index', self.m)
        ob = link(bpy.data.objects.new(self.name, me))
        if lightmap:
            lm = me.uv_layers.new(name='LM')
            lm.data.foreach_set('uv', np.tile(np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32), len(self.f)))
        if lightmap == 'pack':
            me.uv_layers.active = me.uv_layers['LM']
            select(ob)
            bpy.context.scene.tool_settings.mesh_select_mode = (False, False, True)
            own = np.ones(len(self.f), bool)
            own[list(self.lm)] = False
            me.polygons.foreach_set('select', own)
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode='OBJECT')
            if self.lm:
                data = me.uv_layers['LM'].data
                uv = np.empty(len(data) * 2, np.float32)
                data.foreach_get('uv', uv)
                uv = uv.reshape(-1, 2)
                for _ in range(2):                                   # a strip may borrow from another strip
                    for f, src in self.lm.items():
                        uv[f * 4:f * 4 + 4] = uv[list(src)]
                data.foreach_set('uv', uv.ravel())
        if self.n:
            flat = np.empty(len(self.f) * 3)
            me.polygons.foreach_get('normal', flat)
            ln = np.repeat(flat.reshape(-1, 1, 3), 4, 1)
            for k, q in self.n.items():
                ln[k] = to_bl(np.array(q))
            me.normals_split_custom_set(ln.reshape(-1, 3).tolist())
        return ob


def light(kind, pos, energy, color, aim=None, **kw):
    data = bpy.data.lights.new(kind.lower(), kind)
    data.energy, data.color = energy, color
    for k, v in kw.items():
        setattr(data, k, v)
    o = link(bpy.data.objects.new(kind.lower(), data))
    o.location = tuple(to_bl(pos))
    if aim is not None:
        o.rotation_euler = Vector(to_bl(aim)).to_track_quat('-Z', 'Y').to_euler()
    return o


def area(pos, size, energy, color, aim=(0, -1, 0)):
    return light('AREA', pos, energy, color, aim, shape='RECTANGLE', size=size[0], size_y=size[1])


def setup_cycles():
    scene = bpy.context.scene
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.get_devices()
    for d in p.devices:
        d.use = d.type == 'OPTIX'
    scene.render.engine = 'CYCLES'
    c = scene.cycles
    c.device, c.use_adaptive_sampling = 'GPU', False
    c.max_bounces, c.diffuse_bounces, c.sample_clamp_indirect = 8, 8, 8
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.60, 0.76, 1.0, 1)     # open sky on a sunny day
    bg.inputs[1].default_value = 0.62


def gauss(a, s):
    r = int(s * 3)
    if r < 1:
        return a
    k = np.exp(-np.arange(-r, r + 1) ** 2 / (2 * s * s))
    k /= k.sum()
    p = np.pad(a, ((r, r), (0, 0), (0, 0)), 'edge')
    a = sum(w * p[i:i + a.shape[0]] for i, w in enumerate(k))
    p = np.pad(a, ((0, 0), (r, r), (0, 0)), 'edge')
    return sum(w * p[:, i:i + a.shape[1]] for i, w in enumerate(k))


def bake_lightmap(ob, w, h, samples, blur=0.0, goods=()):
    """Bakes direct + indirect light without surface colour. Saves sRGB-encoded light / scale, returns scale.

    goods: objects the shopper can take away. Their shadow stays light enough for an emptied place to look natural."""
    scene = bpy.context.scene
    scene.cycles.samples = 64 if QUICK else samples
    if QUICK:
        w, h = w // 2, h // 2
    img = bpy.data.images.new('lm_' + ob.name, w, h, alpha=False, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    for slot in ob.material_slots:
        nt = slot.material.node_tree
        n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage')
        n.name, n.image = 'BAKE', img
        for q in nt.nodes:
            q.select = False
        n.select = True
        nt.nodes.active = n
    ob.data.uv_layers.active = ob.data.uv_layers['LM']
    select(ob)
    t = time.time()

    def light():
        r = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, margin_type='EXTEND', uv_layer='LM', use_clear=True)
        assert r == {'FINISHED'}, r
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        return np.clip(px.reshape(h, w, 4)[..., :3], 0, None)

    a = light()
    if goods:
        for g in goods:
            g.hide_render = True
        scene.cycles.samples = max(scene.cycles.samples // 2, 64)
        a = np.maximum(a, light() * .62)
        for g in goods:
            g.hide_render = False
    a = gauss(a, blur)
    scale = float(np.percentile(a.max(2), 99.8))
    x = np.clip(a / scale, 0, 1)
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.where(x <= .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055)
    o = bpy.data.images.new('o', w, h, alpha=False)
    o.colorspace_settings.name = 'Non-Color'
    o.pixels.foreach_set(px.ravel())
    o.filepath_raw = os.path.join(BUILD, 'lm_' + ob.name + '.png')
    o.file_format = 'PNG'
    o.save()
    print(f'BAKE {ob.name} {w}x{h} {time.time() - t:.1f}s scale={scale:.3f} mean={a.mean():.3f}')
    return scale


def export_glb(obs, name):
    select(*obs)
    path = os.path.join(BUILD, name)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_materials='EXPORT', export_image_format='NONE',
                              export_yup=True, export_normals=True, export_texcoords=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    print('GLB', name, os.path.getsize(path))


def quat(r):
    q = Matrix(r.tolist()).to_quaternion()
    return [q.x, q.y, q.z, q.w]
