"""Contact sheet of blender/build/people.glb: heads from the front, three quarters and the side, then two whole people."""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shoplib import BUILD, setup_cycles  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
setup_cycles()
bpy.ops.import_scene.gltf(filepath=os.path.join(BUILD, 'people.glb'))
src = {o.name: o for o in bpy.data.objects}
s = bpy.context.scene
s.cycles.samples, s.cycles.use_denoising = 64, True
mt = bpy.data.materials.new('p')
mt.use_nodes = True
nt = mt.node_tree
bs = nt.nodes['Principled BSDF']
bs.inputs['Roughness'].default_value = .6
t = nt.nodes.new('ShaderNodeTexImage')
t.image = bpy.data.images.load(os.path.join(BUILD, 'people.png'))
n = nt.nodes.new('ShaderNodeTexImage')
n.image = bpy.data.images.load(os.path.join(BUILD, 'people_nr.png'))
n.image.colorspace_settings.name = 'Non-Color'
sep, com, nm = (nt.nodes.new(k) for k in ('ShaderNodeSeparateColor', 'ShaderNodeCombineColor', 'ShaderNodeNormalMap'))
com.inputs[2].default_value = .95
for a, b in ((t.outputs[0], bs.inputs['Base Color']), (n.outputs[0], sep.inputs[0]), (sep.outputs[0], com.inputs[0]), (sep.outputs[1], com.inputs[1]), (com.outputs[0], nm.inputs['Color']), (nm.outputs[0], bs.inputs['Normal'])):
    nt.links.new(a, b)


def put(name, x, y, z, yaw=0, pitch=0, flip=False):
    o = src[name].copy()
    o.data = src[name].data.copy()
    o.data.materials.clear()
    o.data.materials.append(mt)
    o.hide_render = False
    s.collection.objects.link(o)
    o.location, o.rotation_mode = (x, -z, y), 'XYZ'
    o.rotation_euler, o.scale = (pitch, 0, yaw), (-1 if flip else 1, 1, 1)


def person(x, yaw, head, torso):
    c, si = math.cos(yaw), math.sin(yaw)

    def at(n, lx, y, lz, pitch=0, flip=False):
        put(n, x + lx * c + lz * si, y, -lx * si + lz * c, yaw, pitch, flip)
    at(torso, 0, .94, 0)
    at(head, 0, 1.475, -.012)
    for k in (1, -1):
        at('arm_upper', k * .186, 1.395, -.012, 0, k < 0)
        at('arm_fore', k * .186, 1.11, -.012, 0, k < 0)
        at('leg_upper', k * .092, .925, 0, 0, k < 0)
        at('leg_lower', k * .092, .485, 0, 0, k < 0)


for o in src.values():
    o.hide_render = True
w = s.world
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .57, .6, 1)
for pos, e in (((-2, -3, 3.2), 160), ((2.5, -2, 2.4), 60), ((10, -2, 1), 60), ((12.5, -2, 1), 60)):
    ld = bpy.data.lights.new('k', 'AREA')
    ld.energy, ld.size = e, 1
    lo = bpy.data.objects.new('k', ld)
    lo.location = pos
    lo.rotation_euler = (Vector((0, 0, 1.2)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(lo)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam)
s.camera = cam
cam.data.type = 'ORTHO'
cam.rotation_euler = (math.pi / 2, 0, 0)
for i, h in enumerate(('head_seller', 'head_man', 'head_woman')):
    for j, yaw in enumerate((0, .7, math.pi / 2)):
        put(h, 10 + .3 * (3 * i + j), 0, 0, yaw)
cam.data.ortho_scale, cam.location = 2.72, (11.2, -3, .14)
s.render.resolution_x, s.render.resolution_y = 1800, 280
s.render.filepath = sys.argv[-1] + '/people_heads.png'
bpy.ops.render.render(write_still=True)
for i, (h, t_, yaw) in enumerate((('head_seller', 'torso_vest', .25), ('head_seller', 'torso_vest', 2.8), ('head_man', 'torso_jacket', -.4), ('head_woman', 'torso_jacket', .5))):
    person(i * .75, yaw, h, t_)
cam.data.ortho_scale, cam.location = 3.1, (1.12, -4, .9)
s.render.resolution_x, s.render.resolution_y = 1500, 900
s.render.filepath = sys.argv[-1] + '/people_all.png'
bpy.ops.render.render(write_still=True)
print('VIEW OK')
