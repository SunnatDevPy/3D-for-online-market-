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
        self.name, self.v, self.f, self.uv, self.m, self.mats = name, [], [], [], [], []

    def quad(self, pts, uvs, material):
        if material not in self.mats:
            self.mats.append(material)
        i = len(self.v)
        self.v += [tuple(p) for p in pts]
        self.f.append((i, i + 1, i + 2, i + 3))
        self.uv += list(uvs)
        self.m.append(self.mats.index(material))

    def box(self, lo, hi, material, skip='', xf=None):
        """skip lists faces to leave out: x y z are the low sides, X Y Z the high sides."""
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
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode='OBJECT')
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
    bg.inputs[0].default_value = (0.20, 0.27, 0.42, 1)   # dusk behind the glass front
    bg.inputs[1].default_value = 0.40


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
                              export_yup=True, export_normals=True, export_texcoords=True, export_animations=False)
    print('GLB', name, os.path.getsize(path))


def quat(r):
    q = Matrix(r.tolist()).to_quaternion()
    return [q.x, q.y, q.z, q.w]
