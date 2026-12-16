"""A smooth surface that can be painted on.

Drawings are cut into the surface itself instead of being laid on top: nothing floats, nothing flickers, nothing stands askew.
The surface keeps the shading it had before the cuts.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from shoplib import MATS, link, select, to_bl

# how a drawing is laid on: which two directions it uses and the side it is seen from (Blender axes: x, -z, y)
VIEWS = dict(side=(lambda v: (v.x, v.z), Vector((0, 1, 0))), top=(lambda v: (v.x, -v.y), Vector((0, 0, 1))),
             front=(lambda v: (-v.y, v.z), Vector((1, 0, 0))), rear=(lambda v: (-v.y, v.z), Vector((-1, 0, 0))))


def thick(pts, width):
    """The outline of a band along a line."""
    p = np.array(pts, float)
    d = np.diff(p, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    m = np.concatenate([n[:1], n[:-1] + n[1:], n[-1:]])
    m /= np.maximum(np.linalg.norm(m, axis=1), 1e-6)[:, None]
    m[1:-1] /= np.maximum(.5, np.sum(m[1:-1] * n[1:], axis=1))[:, None]
    return [*(p + m * width / 2), *(p - m * width / 2)[::-1]]


def ring(c, r, n=20):
    return [(c[0] + r * math.cos(2 * math.pi * i / n), c[1] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def inside(p, poly):
    hit = False
    for (x0, y0), (x1, y1) in zip(poly, [*poly[1:], poly[0]]):
        if (y0 > p[1]) != (y1 > p[1]) and p[0] < (x1 - x0) * (p[1] - y0) / (y1 - y0) + x0:
            hit = not hit
    return hit


class Skin:
    least = 1500                                  # with fewer faces than this after a cut, something went wrong
    reach = 0.0                                   # lamps wrap round the corners up to here

    def __init__(self, v, f, slots, tags=None, angle=50):
        me = bpy.data.meshes.new('skin')
        me.from_pydata(to_bl(np.array(v)).tolist(), [], f)
        self.ob = link(bpy.data.objects.new('skin', me))
        self.slots = []
        for s in slots:
            self.slot(s)
        if tags is not None:
            me.attributes.new('tag', 'INT', 'FACE').data.foreach_set('value', tags)
        select(self.ob)
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=.0004)
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode='OBJECT')
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
        n = np.empty(len(me.loops) * 3, np.float32)
        me.corner_normals.foreach_get('vector', n)
        me.attributes.new('own', 'FLOAT_VECTOR', 'CORNER').data.foreach_set('vector', n)

    def slot(self, name):
        if name not in self.slots:
            self.slots.append(name)
            self.ob.data.materials.append(MATS[name])
        return self.slots.index(name)

    def cut(self, cutters):
        """Takes the cutters away from the body. What they leave behind is black."""
        ob = self.ob
        for c in cutters:
            md = ob.modifiers.new('cut', 'BOOLEAN')
            md.operation, md.object, md.solver, md.use_self = 'DIFFERENCE', c, 'EXACT', True
        select(ob)
        for md in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=md.name)
        for c in cutters:
            bpy.data.objects.remove(c)
        me = ob.data
        assert len(me.polygons) > self.least, 'the body is gone'
        own = np.empty(len(me.loops) * 3, np.float32)
        me.attributes['own'].data.foreach_get('vector', own)
        bare = np.linalg.norm(own.reshape(-1, 3), axis=1) < .5
        paint = self.slots[0]
        me.materials.clear()
        self.slots = []
        self.slot(paint)
        self.slot('black')
        for p in me.polygons:
            p.material_index = int(bare[p.loop_start])

    def open(self):
        self.bm = bmesh.new()
        self.bm.from_mesh(self.ob.data)
        self.own = self.bm.loops.layers.float_vector['own']
        self.tag = self.bm.faces.layers.int.get('tag')

    def paint(self, way, poly, material, tag=None, least=.10, twin=True, half=0):
        """Cuts a drawing into the skin and colours it. twin: the same on the other side. half: 1 right side only, -1 left side only."""
        flat, look = VIEWS[way]
        k = self.slot(material)
        both = twin and way != 'side'                  # a drawing on the side always goes through to the other one
        for q in [poly] + ([[(-a, b) if way != 'top' else (a, -b) for a, b in poly]] if both else []):
            q = [tuple(map(float, p)) for p in q]
            (x0, y0), (x1, y1) = np.min(q, axis=0) - .002, np.max(q, axis=0) + .002

            def box(f):
                c = [flat(v.co) for v in f.verts]
                return min(a for a, _ in c), min(b for _, b in c), max(a for a, _ in c), max(b for _, b in c)

            def near(f):
                if tag is not None and f[self.tag] != tag or f.loops[0][self.own].length < .5:
                    return False
                if way in ('front', 'rear') and abs(f.calc_center_median().x) < self.reach:
                    return False
                if half * f.calc_center_median().y > 0:
                    return False
                d = f.normal.dot(look)
                if (abs(d) if way == 'side' else d) < least:
                    return False
                b = box(f)
                return b[0] < x1 and b[2] > x0 and b[1] < y1 and b[3] > y0
            found = {f for f in self.bm.faces if near(f)}
            for a, b in zip(q, [*q[1:], q[0]]):
                if math.dist(a, b) < 1e-6:
                    continue
                lo, hi = np.minimum(a, b) - 1e-4, np.maximum(a, b) + 1e-4
                hit = []
                for f in found:
                    c = box(f)
                    if c[0] < hi[0] and c[2] > lo[0] and c[1] < hi[1] and c[3] > lo[1]:
                        hit.append(f)
                if not hit:
                    continue
                d = (b[0] - a[0], b[1] - a[1])
                n = Vector((d[1], 0, -d[0])) if way == 'side' else Vector((d[1], d[0], 0)) if way == 'top' else Vector((0, -d[1], -d[0]))
                o = Vector((a[0], 0, a[1])) if way == 'side' else Vector((a[0], -a[1], 0)) if way == 'top' else Vector((0, -a[0], a[1]))
                geom = [*hit, *{e for f in hit for e in f.edges}, *{v for f in hit for v in f.verts}]
                found -= set(hit)
                r = bmesh.ops.bisect_plane(self.bm, geom=geom, dist=1e-5, plane_co=o, plane_no=n.normalized())
                found |= {g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)}
            for f in found:
                if inside(flat(f.calc_center_median()), q):
                    f.material_index = k

    def line(self, way, pts, width, material, **kw):
        self.paint(way, thick(pts, width), material, **kw)

    def close(self):
        me = self.ob.data
        self.bm.to_mesh(me)
        self.bm.free()
        count = len(me.loops) * 3
        n, own = np.empty(count, np.float32), np.empty(count, np.float32)
        me.attributes['own'].data.foreach_get('vector', n)
        me.corner_normals.foreach_get('vector', own)
        n = n.reshape(-1, 3)
        ln = np.linalg.norm(n, axis=1)
        n = np.where((ln > .5)[:, None], n / np.maximum(ln, .01)[:, None], own.reshape(-1, 3))
        self.weld(me, n)
        for a in ('own', 'tag'):
            if a in me.attributes:
                me.attributes.remove(me.attributes[a])
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.normals_split_custom_set(n.tolist())
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name='UVMap')
        return self.ob

    @staticmethod
    def weld(me, n):
        """Corners that meet in a point and look almost the same way share one direction: fewer points to send to the browser."""
        at = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', at)
        order = np.argsort(at, kind='stable')
        for left in np.split(order, np.flatnonzero(np.diff(at[order])) + 1):
            while len(left) > 1:
                same = (n[left] * n[left[0]]).sum(1) > .995      # not "@": for such short lists its threads cost far more than they bring
                same[0] = True                    # also when its direction is unknown
                m = n[left[same]].sum(axis=0)
                n[left[same]] = m / max(np.linalg.norm(m), 1e-9)
                left = left[~same]
