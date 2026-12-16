"""Quick look at blender/build/shop.blend. Run: blender -b shop.blend --python blender/preview.py -- [names] <out dir>"""
import sys

import bpy
from mathutils import Vector

p = bpy.context.preferences.addons['cycles'].preferences
p.compute_device_type = 'OPTIX'
p.get_devices()
for d in p.devices:
    d.use = d.type == 'OPTIX'

out = sys.argv[-1]
s = bpy.context.scene
s.cycles.samples, s.cycles.use_denoising = 96, True
s.render.resolution_x, s.render.resolution_y = 1280, 720
s.view_settings.view_transform = 'AgX'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
s.collection.objects.link(cam)
s.camera = cam
VIEWS = dict(
    kolbasa=((1.4, 1.6, -2.8), (4.6, 1.42, -2.8), 22), sut=((1.2, 1.6, 4.1), (4.6, 1.42, 4.1), 22),
    sirlar=((-.6, 1.65, -.7), (-6, 1.25, -.7), 20), gosht=((-.9, 1.65, -5.7), (-6, 1.3, -5.7), 20),
    marinad=((-1.2, 1.65, -.2), (.45, .7, -1.4), 24), yarim=((2.2, 1.7, -3.6), (.45, .6, -4.8), 24),
    hall=((.85, 1.65, 7.4), (-.6, 1.3, -4), 20), kocha=((1.4, 1.5, 14.6), (-.3, 1.75, 8.5), 20), zina=((2.2, 1.35, 12.0), (.4, 1.3, 8.5), 20),
    osma=((-4.9, 1.6, -4.6), (-6.2, 1.5, -6), 20), tepa=((-.8, 9, 0), (-.8, 0, -.01), 20))
only = [a for a in sys.argv[sys.argv.index('--') + 1:-1]]
for name in only or VIEWS:
    pos, aim, lens = VIEWS[name]
    for ob in bpy.data.objects:
        if ob.name in ('ceiling', 'tracks'):
            ob.hide_render = name == 'tepa'
        if ob.name == 'backdrop':
            ob.hide_render = False
    p, a = (Vector((v[0], -v[2], v[1])) for v in (pos, aim))
    cam.location, cam.data.lens = p, lens
    cam.rotation_euler = (a - p).to_track_quat('-Z', 'Y').to_euler()
    s.render.filepath = f'{out}/pv_{name}.png'
    bpy.ops.render.render(write_still=True)
print('PREVIEW OK')
