"""The street side: steps, glass front with the automatic door, sign, awning and the opposite side of the street."""
import math
import os

import bpy

from fixtures import FREEZERS, FZ_L
from shoplib import MATS, Mesh, area, light, link, select, to_bl

ZF = 8.5                             # plane of the glass front
GROUND = -.32
DOOR = dict(x=.85, half=.95, height=2.32)
PLATFORM = dict(x0=-1.35, x1=3.05, z1=9.85, step=.36)
UV = [(0, 0), (1, 0), (1, 1), (0, 1)]


def text(body, size, pos, depth, yaw=0.0, bevel=0.0):
    """Raised letters centred on pos. yaw 0 faces +z."""
    cu = bpy.data.curves.new('text', 'FONT')
    cu.body, cu.size, cu.extrude, cu.align_x, cu.align_y = body, size, depth / 2, 'CENTER', 'CENTER'
    cu.space_character, cu.resolution_u, cu.bevel_depth, cu.bevel_resolution = 1.07, 4, bevel, 1
    cu.font = bpy.data.fonts.load(os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', 'ariblk.ttf'), check_existing=True)
    ob = link(bpy.data.objects.new('text', cu))
    select(ob)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.object
    ob.rotation_euler = (math.pi / 2, 0, yaw)
    ob.location = tuple(to_bl(pos))
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.clear()
    ob.data.materials.append(MATS['letter'])
    if not ob.data.uv_layers:
        ob.data.uv_layers.new()
    ob.data.uv_layers[0].name = 'UVMap'
    return ob


def build_front():
    m, glass = Mesh('outside'), Mesh('front_glass')
    b = m.box
    P, w, dh = PLATFORM, DOOR['half'], DOOR['height']
    d0, d1 = DOOR['x'] - w, DOOR['x'] + w             # door opening
    s0, s1 = d0 - w, d1 + w                           # with the fixed panes the leaves slide behind

    # ---- pavement, road, steps
    def ground(x0, x1, z0, z1, y, material, s=2.4):
        m.quad([(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], [(x0 / s, -z1 / s), (x1 / s, -z1 / s), (x1 / s, -z0 / s), (x0 / s, -z0 / s)], material)

    for i in range(4):
        ground(-14 + 7 * i, -7 + 7 * i, ZF, 15.2, GROUND, 'pavement')
    b((-14, GROUND - .12, 15.2), (14, GROUND, 15.38), 'granite', 'yxXz')
    ground(-14, 14, 15.38, 27, GROUND - .12, 'asphalt', 5.5)
    b((P['x0'], GROUND, ZF), (P['x1'], 0, P['z1']), 'granite', 'yz')
    b((P['x0'], GROUND, P['z1']), (P['x1'], GROUND / 2, P['z1'] + P['step']), 'granite', 'yz')

    # ---- aluminium front
    for x0, x1, y0 in ((-5.9, P['x0'], GROUND), (P['x1'], 4.17, GROUND), (P['x0'], s0, 0), (s1, P['x1'], 0)):
        if x1 - x0 > .02:
            b((x0, y0, ZF - .05), (x1, .12, ZF + .06), 'black', 'yxX')
    b((s0, -.005, ZF - .05), (s1, .006, ZF + .05), 'steel', 'yxX')
    for x in (-5.17, -3.3, s0 - .035, s1 + .035, 4.14):
        b((x - .035, .0, ZF - .06), (x + .035, 3.30, ZF + .06), 'black', 'yY')
    b((-5.2, dh + .02, ZF - .062), (4.17, dh + .16, ZF + .062), 'black', 'xX')
    for side in (-1, 1):                              # automatic operator with its sensor, inside and outside
        za, zb = (ZF + .062, ZF + .12) if side > 0 else (ZF - .12, ZF - .062)
        b((s0, dh + .03, za), (s1, dh + .15, zb), 'dark', 'z' if side > 0 else 'Z')
        za, zb = (ZF + .12, ZF + .15) if side > 0 else (ZF - .15, ZF - .12)
        b((DOOR['x'] - .06, dh + .05, za), (DOOR['x'] + .06, dh + .10, zb), 'black', 'z' if side > 0 else 'Z')

    def pane(xa, xb, ya, yb, z=ZF):
        p = [(xa, ya, z + .004), (xb, ya, z + .004), (xb, yb, z + .004), (xa, yb, z + .004)]
        glass.quad(p, UV, 'white')
        glass.quad([(x, y, z - .004) for x, y, _ in p[::-1]], UV, 'white')

    sides = ((-5.135, -3.335), (-3.265, s0 - .07), (s1 + .07, 4.105))
    for xa, xb in sides:
        pane(xa, xb, .12, dh + .02)
    for xa, xb in sides + ((s0, s1),):
        pane(xa, xb, dh + .16, 3.06)
    pane(s0, d0, .006, dh + .02, ZF - .03)
    pane(d1, s1, .006, dh + .02, ZF - .03)
    for x in (d0, d1):
        b((x - .02, .006, ZF - .05), (x + .02, dh + .03, ZF - .01), 'black', 'yY')

    # ---- sign band, awning, the rest of the building
    b((4.17, GROUND, ZF - .1), (5.6, 3.06, ZF + .08), 'panel', 'yzY')
    b((-6.4, GROUND, ZF - .1), (-5.2, 3.06, ZF + .08), 'panel', 'yzY')
    b((-6.4, 3.06, ZF - .08), (5.6, 4.16, ZF + .42), 'red', 'zY')
    b((-6.42, 4.16, ZF - .08), (5.62, 4.20, ZF + .45), 'snow', 'zy')
    b((-6.42, 3.02, ZF + .06), (5.62, 3.06, ZF + .45), 'steel', 'z')
    for i in range(3):
        xa, xb = -6.4 + 4 * i, -2.4 + 4 * i
        ty, tz, ly, lz = 3.02, ZF + .44, 2.80, ZF + .98
        uv = [(i, 0), (i + 1, 0), (i + 1, 1), (i, 1)]
        m.quad([(xa, ly, lz), (xb, ly, lz), (xb, ty, tz), (xa, ty, tz)], uv, 'awning')
        m.quad([(xb, ly - .004, lz), (xa, ly - .004, lz), (xa, ty - .004, tz), (xb, ty - .004, tz)], uv, 'awning')
        m.quad([(xa, ly - .10, lz), (xb, ly - .10, lz), (xb, ly, lz), (xa, ly, lz)], [(i, 0), (i + 1, 0), (i + 1, .06), (i, .06)], 'awning')
        m.quad([(xb, ly - .10, lz - .004), (xa, ly - .10, lz - .004), (xa, ly, lz - .004), (xb, ly, lz - .004)], [(i, 0), (i + 1, 0), (i + 1, .06), (i, .06)], 'awning')
    for xa, xb in ((-14, -6.4), (5.6, 14)):           # neighbours
        b((xa, GROUND, ZF + .02), (xb, 4.16, ZF + .06), 'panel', 'yzxXY')
        for i in range(3):
            xc = xa + (xb - xa) * (i + .5) / 3
            b((xc - .85, .5, ZF + .06), (xc + .85, 2.7, ZF + .09), 'black', 'z')
            b((xc - .78, .57, ZF + .09), (xc + .78, 2.63, ZF + .095), 'dark', 'zxXyY')
    b((-14, 4.16, ZF + .04), (14, 8.7, ZF + .10), 'black', 'yzxX')
    for i in range(10):
        xa = -14 + 2.8 * i
        b((xa + .03, 4.24, ZF + .10), (xa + 2.77, 6.3, ZF + .14), 'dark', 'z')
        b((xa + .03, 6.36, ZF + .10), (xa + 2.77, 8.6, ZF + .14), 'dark', 'z')
    b((2.50, 0, 8.72), (2.86, .52, 9.02), 'dark', 'yY')          # bin with the yellow lid, as in the photo
    b((2.47, .52, 8.69), (2.89, .60, 9.05), 'yellow')
    out = m.build('pack', margin=.004)

    # ---- railings on both sides of the steps
    r = Mesh('rails')
    posts = [(8.62, 0), (9.22, 0), (9.80, 0), (10.16, GROUND / 2)]
    for x in (P['x0'] + .06, P['x1'] - .06):
        for z, y in posts:
            r.box((x - .022, y, z - .022), (x + .022, y + .98, z + .022), 'iron', 'yY')
            r.box((x - .034, y + .98, z - .034), (x + .034, y + 1.04, z + .034), 'iron')
        for (za, ya), (zb, yb) in zip(posts, posts[1:]):
            for h0, h1, t in ((.86, .90, .016), (.10, .13, .012), (.70, .72, .010)):
                a, c = za + .02, zb - .02
                q = [(x - t, ya + h0, a), (x - t, yb + h0, c), (x - t, yb + h1, c), (x - t, ya + h1, a)]
                e = [(x + t, y, z) for _, y, z in q]
                for face in (q, e[::-1], [q[3], q[2], e[2], e[3]], [e[0], e[1], q[1], q[0]]):
                    r.quad(face, UV, 'iron')
            k = round((zb - za) / .11)
            for i in range(1, k):
                z, y = za + (zb - za) * i / k, ya + (yb - ya) * i / k
                r.box((x - .007, y + .11, z - .007), (x + .007, y + .87, z + .007), 'iron', 'yY')
    rails = r.build()

    # ---- one leaf of the automatic door, its inner edge at x = 0 (the other one is mirrored by turning it round)
    leaf, pane2 = Mesh('auto_frame'), Mesh('auto_glass')
    for xa in (0, w - .045):
        leaf.box((xa, .012, -.018), (xa + .045, dh, .018), 'black')
    leaf.box((.045, .012, -.018), (w - .045, .085, .018), 'black', 'xX')
    leaf.box((.045, dh - .05, -.018), (w - .045, dh, .018), 'black', 'xX')
    q = [(.04, .08, .003), (w - .04, .08, .003), (w - .04, dh - .045, .003), (.04, dh - .045, .003)]
    pane2.quad(q, UV, 'white')
    pane2.quad([(x, y, -.003) for x, y, _ in q[::-1]], UV, 'white')

    back = Mesh('backdrop')
    R, k = 19.0, 28
    for i in range(k):
        p = [(math.cos(math.pi * j / k) * R * 1.05, math.sin(math.pi * j / k) * R + 8.0) for j in (i, i + 1)]
        back.quad([(p[0][0], GROUND - .15, p[0][1]), (p[1][0], GROUND - .15, p[1][1]), (p[1][0], 13, p[1][1]), (p[0][0], 13, p[0][1])],
                  [(i / k * 2, 0), ((i + 1) / k * 2, 0), ((i + 1) / k * 2, 1), (i / k * 2, 1)], 'backdrop')

    parts = dict(outside=out, rails=rails, front_glass=glass.build(), auto_frame=leaf.build(), auto_glass=pane2.build(), backdrop=back.build())
    for key in ('front_glass', 'auto_frame', 'auto_glass', 'backdrop'):
        parts[key].hide_render = True

    # ---- evening light: lamps on the sign and under the awning, street lamps
    area((-.4, 4.25, ZF + 1.5), (9, .2), 60, (1, .95, .88), aim=(0, -.35, -1))
    for x in (-4.2, -1.2, .85, 2.9):
        light('SPOT', (x, 2.74, ZF + .85), 95, (1, .90, .76), (0, -1, .12), spot_size=math.radians(110), spot_blend=.9, shadow_soft_size=.08)
    for x in (-8.5, .5, 9.5):
        light('POINT', (x, 5.6, 15.6), 1100, (1, .78, .52), shadow_soft_size=.15)
    return parts


def build_letters(wall_r, wall_l):
    """The shop sign, and the names of the departments on the oak above the fridges."""
    y, r, le = 2.76, math.pi / -2, math.pi / 2
    parts = [text("OKA GO'SHT", .86, (-.4, 3.60, ZF + .455), .07, bevel=.004),
             text('KOLBASA VA QAZI', .20, (wall_r - .012, y, -2.8), .022, r),
             text('SUT MAHSULOTLARI', .20, (wall_r - .012, y, 4.1), .022, r),
             text('SIRLAR', .20, (wall_l + .012, y, -.62), .022, le),
             text("XOM GO'SHT", .20, (wall_l + .012, y, -5.62), .022, le)]
    for f, name in zip(FREEZERS, ('MARINADLAR', 'YARIM TAYYOR')):
        parts += [text(name, .105, (f['x'], .708, f['z'] + e * (FZ_L / 2 + .012)), .012, 0 if e > 0 else math.pi) for e in (1, -1)]
    select(*parts)
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = 'letters'
    return ob
