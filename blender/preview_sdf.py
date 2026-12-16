"""Picture of the modelled carcasses from both sides: test-results/sdf.png"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shoplib import BUILD, HERE, area, link, setup_cycles, to_bl  # noqa: E402
from skus import SKUS, cell_uv  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
setup_cycles()
m = bpy.data.materials.new('m')
m.use_nodes = True
nt = m.node_tree
b = nt.nodes['Principled BSDF']
b.inputs['Roughness'].default_value = .4
c, n, nm = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeNormalMap')
c.image = bpy.data.images.load(os.path.join(BUILD, 'meat.png'))
n.image = bpy.data.images.load(os.path.join(BUILD, 'meat_nr.png'))
n.image.colorspace_settings.name = 'Non-Color'
nt.links.new(c.outputs[0], b.inputs['Base Color'])
nt.links.new(n.outputs[0], nm.inputs['Color'])
sep = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(n.outputs[0], sep.inputs[0])
nt.links.new(sep.outputs[2], b.inputs['Roughness'])
x = 0
for s in SKUS:
    if s['atlas'] != 'meat':
        continue
    d = np.load(os.path.join(BUILD, f"sdf_{s['key']}.npz"))
    me = bpy.data.meshes.new(s['key'])
    me.from_pydata(to_bl(d['v']).tolist(), [], d['t'].tolist())
    u, v = cell_uv(s, d['u'][:, 0], d['u'][:, 1])
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([u, v], 1)[d['t'].ravel()].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.normals_split_custom_set_from_vertices(to_bl(d['n']).tolist())
    me.materials.append(m)
    for yaw in (0, math.pi * .85) if s['key'] != 'g_tovuq' else (.5,):
        o = link(bpy.data.objects.new(s['key'], me))
        big = 3 if s['key'] == 'g_tovuq' else 1
        o.location, o.rotation_euler, o.scale = (x, 0, 0 if big == 1 else -.7), (math.radians(40) if big == 3 else 0, 0, yaw), (big,) * 3
        x += .52
area((1.5, 1.2, 2.5), (3, 1), 90, (1, 1, 1), aim=(0, -.7, -1))
area((-1, -.6, 2), (1, 2), 25, (.9, .95, 1), aim=(1, 0, -1))
sc = bpy.context.scene
sc.world.node_tree.nodes['Background'].inputs[1].default_value = .9
cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
sc.camera = cam
cam.location = (x / 2 - .26, -4.6, -.68)
cam.rotation_euler = (math.pi / 2, 0, 0)
cam.data.lens = 42
sc.cycles.samples, sc.cycles.use_denoising = 64, True
sc.render.resolution_x, sc.render.resolution_y = 1600, 700
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = os.path.join(HERE, '..', 'test-results', 'sdf.png')
bpy.ops.render.render(write_still=True)
print('PREVIEW OK')
