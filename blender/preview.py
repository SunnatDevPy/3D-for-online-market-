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
    kassa=((-.2, 1.65, 3.4), (-3.4, 1.0, 5.2), 22), polka=((-3.2, 1.6, 4.9), (-5.2, 1.15, 4.9), 15), non=((-.2, 1.65, -5.3), (.2, 1.2, -8.5), 20),
    nonjavon=((2.9, 1.6, -6.1), (3.4, 1.1, -8.5), 20), osiq=((-2.2, 1.65, -4.2), (-5.9, 2.2, -6.4), 22), uzun=((-.6, 1.6, -3.3), (4.2, 1.5, -3.3), 17),
    kolbasa=((1.4, 1.6, -2.8), (4.6, 1.42, -2.8), 22), sut=((1.2, 1.6, 4.1), (4.6, 1.42, 4.1), 22),
    sirlar=((-.6, 1.65, -.7), (-6, 1.25, -.7), 20), gosht=((-.9, 1.65, -5.7), (-6, 1.3, -5.7), 20),
    marinad=((-1.2, 1.65, -.2), (.45, .7, -1.4), 24), yarim=((2.2, 1.7, -3.6), (.45, .6, -4.8), 24),
    hall=((.85, 1.65, 7.4), (-.6, 1.3, -4), 20), kocha=((1.4, 1.5, 14.6), (-.3, 1.75, 8.5), 20), zina=((2.2, 1.35, 12.0), (.4, 1.3, 8.5), 20),
    chorraha=((7.6, 1.3, 13.2), (14, .9, 24), 22), park=((-1, 1.35, 13.5), (-9, .6, 19.5), 22), oyna=((-.6, 1.6, 5.2), (1.6, 1.2, 14), 20),
    mashina=((1.2, .9, 14.6), (4.9, .2, 17.6), 30), old=((-8.4, .7, 23.6), (-6.2, .2, 18.6), 30), kvartal=((-16, 22, 4), (6, -2, 24), 22), bog=((-38, 2.2, 30), (-39.5, .5, 47), 22), favvora=((-35.5, 1.4, 40.5), (-40, .5, 48), 22), bola=((-44.5, 1.6, 53.5), (-50, .4, 59.5), 22),
    bekat=((-15.5, 1.4, 20.5), (-22, .8, 17.6), 24), ayvon=((25, 1.5, 18.4), (33, .6, 15.6), 22), reklama=((-26, 1.6, 18.5), (-34, 2.2, 11), 24), shahar=((40, 70, 110), (-8, 0, 25), 26),
    keng=((47.5, 2.6, 17.2), (64, -.5, 25.5), 18), kengtepa=((62, 34, 62), (62, 0, 22), 22), kengyol=((58.6, 1.4, 48), (62.5, 1.6, 15), 20), sharq=((90, 1.5, 17.5), (60, 1, 22), 22),
    shimol=((11, 1.4, 12), (14.5, 1.2, -20), 20), osma=((-4.9, 1.6, -4.6), (-6.2, 1.5, -6), 20), tepa=((-.8, 9, 0), (-.8, 0, -.01), 20))
only = [a for a in sys.argv[sys.argv.index('--') + 1:-1]]
for name in only or VIEWS:
    pos, aim, lens = VIEWS[name]
    for ob in bpy.data.objects:
        if ob.name in ('ceiling', 'tracks'):
            ob.hide_render = name == 'tepa'
        if ob.name == 'backdrop' and name != 'tepa':
            ob.hide_render = False
    p, a = (Vector((v[0], -v[2], v[1])) for v in (pos, aim))
    cam.location, cam.data.lens = p, lens
    cam.rotation_euler = (a - p).to_track_quat('-Z', 'Y').to_euler()
    s.render.filepath = f'{out}/pv_{name}.png'
    bpy.ops.render.render(write_still=True)
print('PREVIEW OK')
