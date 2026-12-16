"""Lighter copies of the people parts for the passers-by in the street: blender/build/people.glb -> crowd.glb.

Run: blender -b --factory-startup --python-exit-code 1 --python blender/crowd.py
"""
import os

import bpy

BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build')
KEEP = dict(head_man=.22, head_woman=.22, torso_jacket=.16, arm_upper=.16, arm_fore=.20, leg_upper=.16, leg_lower=.18)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(BUILD, 'people.glb'), merge_vertices=True)
total = 0
for ob in list(bpy.data.objects):
    ratio = KEEP.get(ob.name)
    if ob.type != 'MESH' or not ratio:
        bpy.data.objects.remove(ob)
        continue
    bpy.context.view_layer.objects.active = ob
    md = ob.modifiers.new('less', 'DECIMATE')
    md.ratio = ratio
    bpy.ops.object.modifier_apply(modifier='less')
    ob.data.calc_loop_triangles()
    print('CROWD', ob.name, len(ob.data.loop_triangles))
    total += len(ob.data.loop_triangles)
assert len(bpy.data.objects) == len(KEEP), [o.name for o in bpy.data.objects]
bpy.ops.export_scene.gltf(filepath=os.path.join(BUILD, 'crowd.glb'), export_format='GLB', export_materials='NONE', export_animations=False)
print('CROWD OK')
