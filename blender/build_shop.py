"""Builds the whole shop, bakes the light and exports GLB + JSON for three.js.

Run: blender -b --factory-startup --python-exit-code 1 --python blender/build_shop.py -- [--quick] [--save] [--nobake]
"""
import json
import math
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fixtures import (COUNTERS, FREEZERS, FZ_H, FZ_L, FZ_W, WALL_L, WALL_R, Y0, Y1, Goods, build_counter, build_door,  # noqa: E402
                      build_freezer, build_fridge, build_lid, fridges)
from departments import OBSTACLES, build_back_wall, build_bakery, build_decor, build_dry, build_till  # noqa: E402
from front import DOOR, GROUND, PLATFORM, build_front, build_letters  # noqa: E402
from street import build_street  # noqa: E402
from shoplib import (BUILD, MATS, OUT, QUICK, Mesh, area, bake_lightmap, export_glb, light, link, mat, quat,  # noqa: E402
                     select, setup_cycles, srgb, to_bl)
from skus import SKUS, cell_uv  # noqa: E402

X0, X1 = -5.2, 5.2          # front part of the room; the back part is wider on the left
Z0, Z1 = -8.5, 8.5
STEP = 1.75                 # here the left wall moves out to WALL_L
CEIL = 3.30                 # grid ceiling
PENDANTS = [(-3.55, z) for z in (.5, -.8, -2.1, -4.0, -5.3, -6.6, -7.8)] + [(-1.05, -7.15), (.55, -7.15)]


def make_materials():
    mat('wood', image='wood.png')
    mat('floor', image='floor.png')
    for name, c in dict(black=(34, 36, 39), dark=(46, 49, 53), rail=(112, 122, 138), steel=(176, 180, 184), panel=(176, 173, 167),
                        blue=(70, 104, 132), ceiling=(26, 27, 30), white=(232, 232, 228), cream=(226, 214, 190), band=(38, 104, 168),
                        red=(176, 26, 34), snow=(226, 232, 240), yellow=(232, 184, 36), iron=(58, 61, 66), charcoal=(58, 61, 68),
                        silver=(196, 198, 200), pine=(206, 164, 108), tile=(206, 214, 222), greenglass=(70, 128, 104), brass=(168, 142, 100), taupe=(96, 92, 88),
                        navy=(26, 44, 92), mint=(150, 206, 178), redboard=(206, 52, 44), greenboard=(60, 168, 62), blueboard=(40, 96, 176), cord=(38, 92, 190),
                        redlamp=(220, 30, 24), concrete=(176, 173, 167), subway=(222, 220, 212), ornament=(110, 140, 176), wicker=(140, 92, 46)).items():
        mat(name, srgb(*c))
    for name in ('pavement', 'granite', 'asphalt', 'awning', 'backdrop', 'leaves', 'shopfronts'):
        mat(name, image=name + '.png')
    for name in ('facade_a', 'facade_b', 'facade_c'):
        mat(name, image='facade.png')
    for name, c in dict(marking=(232, 232, 226), mirror=(60, 78, 92), paint=(190, 190, 190), carglass=(30, 36, 42), lamp=(230, 232, 236), tail=(150, 20, 22),
                        tyre=(28, 28, 30), rim=(176, 180, 184), bark=(98, 80, 62), mr=(220, 30, 24), my=(240, 180, 30), mg=(40, 190, 90), ar=(220, 30, 24), ay=(240, 180, 30), ag=(40, 190, 90), br=(220, 30, 24), by=(240, 180, 30), bg=(40, 190, 90),
                        cr=(220, 30, 24), cy=(240, 180, 30), cg=(40, 190, 90)).items():
        mat(name, srgb(*c))
    for name in ('tower_a', 'tower_b'):
        mat(name, image=name + '.png')
    mat('glow', (1, 1, 1, 1))        # visible tubes; their light comes from the area lamps beside them
    mat('led', (1, 1, 1, 1), emit=1.0)
    mat('letter', (1, .97, .92, 1), emit=1.5)


def build_room(cases, glass):
    fl = Mesh('floor')
    fl.quad([(WALL_L, 0, Z1), (X1, 0, Z1), (X1, 0, Z0), (WALL_L, 0, Z0)],
            [(WALL_L / 2.4, -Z1 / 4.8), (X1 / 2.4, -Z1 / 4.8), (X1 / 2.4, -Z0 / 4.8), (WALL_L / 2.4, -Z0 / 4.8)], 'floor')
    floor = fl.build('unit')
    ce = Mesh('ceiling')             # the grid is drawn by a shader
    ce.quad([(WALL_L, CEIL, Z0), (X1, CEIL, Z0), (X1, CEIL, Z1), (WALL_L, CEIL, Z1)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'ceiling')
    ceiling = ce.build('unit')

    w = Mesh('walls')

    def oak(x, za, zb, ya, yb):
        n = max(1, round((zb - za) / 1.6))
        for i in range(n):
            a, b = za + (zb - za) * i / n, za + (zb - za) * (i + 1) / n
            p = [(x, ya, a), (x, ya, b), (x, yb, b), (x, yb, a)]
            uv = [(q[2] / 2.4, q[1] / 2.4) for q in p]
            w.quad(p if x > 0 else p[::-1], uv if x > 0 else uv[::-1], 'wood')

    for x, end in ((WALL_R, Z1), (WALL_L, STEP)):
        z = Z0
        for c in sorted((c for c in cases if c['frame'].x * x > 0), key=lambda c: c['frame'].z):
            a, b = c['frame'].z - c['length'] / 2, c['frame'].z + c['length'] / 2
            oak(x, z, a, 0, CEIL)
            oak(x, a, b, 0, Y0)
            oak(x, a, b, Y1, CEIL)
            z = b
        oak(x, z, end, 0, CEIL)
    w.quad([(WALL_L, CEIL, STEP), (X0, CEIL, STEP), (X0, 0, STEP), (WALL_L, 0, STEP)], [(0, 1.375), (.29, 1.375), (.29, 0), (0, 0)], 'wood')
    for i in range(4):               # grey panels on the left wall behind the till
        a, b = STEP + (Z1 - STEP) * i / 4, STEP + (Z1 - STEP) * (i + 1) / 4
        w.quad([(X0, 0, b), (X0, 0, a), (X0, CEIL, a), (X0, CEIL, b)], [(b / 2.4, 0), (a / 2.4, 0), (a / 2.4, 1.375), (b / 2.4, 1.375)], 'concrete')
        w.box((X0, 0, b - .014), (X0 + .004, CEIL, b), 'black', 'xyY')
    w.box((X0, 0, STEP), (X0 + .015, .09, Z1), 'black', 'xyzZ')
    w.box((X0, 3.04, Z1 - .075), (WALL_R, CEIL, Z1 - .01), 'black', 'xXYZ')      # above the glass front
    t = Mesh('tracks')
    build_back_wall(w, t, glass, WALL_L, WALL_R, Z0, CEIL)
    walls = w.build('pack')
    parts = []
    for tx, side in ((-1.95, -1), (2.35, 1)):
        t.box((tx - .018, CEIL - .055, Z0 + .4), (tx + .018, CEIL - .012, Z1 - .3), 'black')
        z = Z0 + 1.0
        while z + 1.2 < Z1 - .3:
            t.box((tx - .016, CEIL - .082, z), (tx + .016, CEIL - .055, z + 1.2), 'led', 'Y')
            area((tx, CEIL - .095, z + .6), (.05, 1.2), 72, (1.0, .97, .93))
            hz = z + 1.575
            if hz < Z1 - .5:         # spot head between two bars, washing the wall
                bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=.034, depth=.15, location=tuple(to_bl((tx, CEIL - .13, hz))),
                                                    rotation=(0, math.radians(-38 * side), 0))
                c = bpy.context.object
                c.data.materials.append(MATS['black'])
                c.data.uv_layers[0].name = 'UVMap'
                parts.append(c)
                at = np.array([tx + .08 * side, CEIL - .23, hz])
                wall = WALL_R if side > 0 else (WALL_L if hz < STEP else X0)
                light('SPOT', at, 230 if side > 0 else 300, (1.0, .84, .64), np.array([wall, 2.6, hz]) - at,
                      spot_size=math.radians(56 if side > 0 else 48), spot_blend=.75, shadow_soft_size=.04)
            z += 1.95
    tracks = t.build()
    select(tracks, *parts)
    bpy.ops.object.join()
    for x, z in PENDANTS:            # dome pendants over the counters
        light('POINT', (x, 2.28, z), 26, (1.0, .86, .68), shadow_soft_size=.06)
    return floor, ceiling, walls, tracks


def build_copies(goods):
    """Real copies of every piece, so the light bake sees the actual piles."""
    sold, pieces, tris = [], 0, 0
    for s in SKUS:
        if s['key'] not in goods.pos:
            print('ESLATMA joylanmagan:', s['key'])
            continue
        v, _, _, t = s['mesh']
        pos, rots = s['inst'] = (np.array(goods.pos[s['key']]), np.array(goods.rots[s['key']]))
        s['face'] = goods.face[s['key']]
        k = len(pos)
        V = np.einsum('kij,vj->kvi', rots, v) + pos[:, None]
        F = (t[None] + (np.arange(k) * len(v))[:, None, None]).reshape(-1, 3)
        me = bpy.data.meshes.new('b_' + s['key'])
        me.from_pydata(to_bl(V.reshape(-1, 3)).tolist(), [], F.tolist())
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
        if '--save' in sys.argv:      # printed packs, only to look at the file
            cu, cv = cell_uv(s, s['mesh'][1][:, 0], s['mesh'][1][:, 1])
            me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.tile(np.stack([cu, cv], 1), (k, 1))[F.ravel()].astype(np.float32).ravel())
            me.materials.append(mat('sheet_' + s['atlas'], image=s['atlas'] + '.png'))
        else:
            me.materials.append(mat('p_' + s['key'], srgb(*[c * .86 for c in s['base']])))
        s['ob'] = link(bpy.data.objects.new('b_' + s['key'], me))
        sold.append(s)
        pieces, tris = pieces + k, tris + k * len(t)
    print('PRODUCTS', len(sold), 'kinds', pieces, 'pieces', tris, 'tris', {s['key']: len(s['inst'][0]) for s in sold})
    return sold


def bake_products(sold):
    """Bakes light to vertices and keeps four numbers per piece: from above, front, sides and below."""
    bpy.context.scene.cycles.samples = 64 if QUICK else 512
    t0, res = time.time(), {}
    for s in sold:
        ob = s['ob']
        select(ob)
        ob.data.color_attributes.active_color_index = 0
        r = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        assert r == {'FINISHED'}, r
        n = len(ob.data.vertices)
        a = np.empty(n * 4, np.float32)
        ob.data.color_attributes[0].data.foreach_get('color', a)
        pos, rots = s['inst']
        lum = (a.reshape(n, 4)[:, :3] @ np.array([.2126, .7152, .0722])).reshape(len(pos), -1)
        nw = np.einsum('kij,vj->kvi', rots, s['mesh'][2])
        side = s['face']              # 0: lies in a freezer and is seen from both sides
        front = np.abs(nw[..., 0]) if side in (0, 2) else np.clip(side * nw[..., 0], 0, 1)
        third = np.clip(nw[..., 2], 0, 1) if side == 2 else nw[..., 2]         # 2: looks to +z, so the third number is its front
        ws = [np.clip(nw[..., 1], 0, 1) ** 2, front ** 2, third ** 2, np.clip(-nw[..., 1], 0, 1) ** 2]
        own = np.stack([(lum * w).sum(1) / (w.sum(1) + 1e-6) for w in ws], 1)
        # film and casings let light through, so neighbours differ less than the opaque bake says
        res[s['key']] = own * .6 + own.mean(0) * .4
        if side in (0, 2):            # a minus in the second number: lit from both sides
            res[s['key']][:, 1] = -np.maximum(res[s['key']][:, 1], 1e-3)
        if side == 1:                 # a minus in the third: the front is +x
            res[s['key']][:, 2] = -np.maximum(res[s['key']][:, 2], 1e-3)
    allv = np.concatenate(list(res.values()))
    print(f'BAKE products {time.time() - t0:.1f}s up/front/side/down = {np.abs(allv).mean(0).round(3)}')
    return res


def product_meshes(sold):
    obs = []
    for s in sold:
        v, u, n, t = s['mesh']
        cu, cv = cell_uv(s, u[:, 0], u[:, 1])
        me = bpy.data.meshes.new(s['key'])
        me.from_pydata(to_bl(v).tolist(), [], t.tolist())
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.stack([cu, cv], 1)[t.ravel()].astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth', [True] * len(t))
        me.normals_split_custom_set_from_vertices(to_bl(n).tolist())
        me.materials.append(MATS['white'])
        obs.append(link(bpy.data.objects.new(s['key'], me)))
    return obs


def main():
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_cycles()
    make_materials()
    cases, goods = fridges(), Goods()
    sausage, cold, low, dry, bakery, counter_glass = (Mesh(n) for n in ('fridge', 'fridges', 'counters', 'dry', 'bakery', 'counter_glass'))
    floor, ceiling, walls, tracks = build_room(cases, counter_glass)
    for c in cases:
        build_fridge(sausage if c['name'] == 'kolbasa' else cold, goods, c)
    for c in COUNTERS:
        build_counter(low, counter_glass, goods, c)
    for f in FREEZERS:
        build_freezer(low, goods, f)
    build_dry(dry, goods)
    build_till(dry, goods)
    build_bakery(bakery, counter_glass, goods)
    build_decor(bakery, goods, cases)
    baked = [m.build('pack', margin=.003) for m in (sausage, cold, low, dry, bakery)]
    door, door_glass, dw, dh = build_door()
    lid, lid_glass, lid_half = build_lid()
    moving = [door, door_glass, lid, lid_glass, counter_glass.build()]
    for o in moving:
        o.hide_render = True
    front = build_front()
    street, city, quarter, street_parts, shades, street_data = build_street()
    letters = build_letters(WALL_R, WALL_L)
    sold = build_copies(goods)
    if '--save' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, 'shop.blend'))
    if '--nobake' in sys.argv:
        return

    jobs = dict(floor=(floor, 1024, 1568, 2048, .8), walls=(walls, 2048, 2048, 1536, .6), ceiling=(ceiling, 256, 392, 2048, 1.2),
                **{o.name: (o, 2048, 2048, 1024, .5, [s['ob'] for s in sold]) for o in baked}, outside=(front['outside'], 2048, 2048, 1024, .7),
                street=(street, 2048, 2048, 512, .6), city=(city, 2048, 2048, 256, .6),
                district=(quarter, 2048, 2048, 384, .6))
    only, old = list(jobs), {}
    if '--only' in sys.argv:          # e.g. --only counters: keeps the other lightmaps of the last full bake
        only = sys.argv[sys.argv.index('--only') + 1].split(',')
        with open(os.path.join(OUT, 'shop.json')) as f:
            old = json.load(f)['lightmapScale']
    scale = {k: bake_lightmap(*job) if k in only or k not in old else old[k] for k, job in jobs.items()}
    if '--oldlight' in sys.argv:      # nothing has moved in the hall: the goods keep the light of the last bake
        with open(os.path.join(OUT, 'shop.json')) as f:
            lit = {p['key']: [q[7:] for q in p['pieces']] for p in json.load(f)['products']}
        assert all(len(lit[s['key']]) == len(s['inst'][0]) for s in sold)
    else:
        lit = bake_products(sold)

    export_glb([floor, ceiling, walls, tracks, *baked, *moving, letters, *front.values(), street, city, quarter, *street_parts], 'room.glb')
    export_glb(product_meshes(sold), 'products.glb')
    r4 = lambda v: round(float(v), 4)  # noqa: E731
    loose = ('roll', 'loaf', 'ball', 'links', 'vac', 'cut', 'bun', 'pillow', 'patir')
    items = [dict(key=s['key'], of=s.get('of') or s['key'], sheet=s['atlas'],
                  # how far sideways a piece still rests on this one; hanging carcasses stay when something is bought
                  reach=.115 if s['shape'] in loose else r4(min(np.ptp(s['mesh'][0][:, 0]), np.ptp(s['mesh'][0][:, 2])) * .45),
                  **(dict(fixed=True) if s.get('fixed') or s['key'].startswith('h_') else {}),
                  pieces=[[r4(x) for x in (*p, *quat(r), *lit[s['key']][i])] for i, (p, r) in enumerate(zip(*s['inst']))]) for s in sold]
    with open(os.path.join(OUT, 'shop.json'), 'w') as f:
        json.dump(dict(
            lightmapScale={k: r4(v) for k, v in scale.items()}, ceilingY=CEIL, pendants=PENDANTS,
            room=dict(wallR=WALL_R, wallL=WALL_L, frontL=X0, step=STEP, z0=Z0, z1=Z1),
            door=dict(width=r4(dw), height=r4(dh), y=r4(Y0 + .085), y0=Y0, y1=Y1),
            fridges=[dict(id=c['name'], x=r4(c['frame'].x), z=c['frame'].z, face=c['frame'].face, length=c['length'], doors=c['doors']) for c in cases],
            counters=[dict(id=c['name'], x=c['frame'].x, z=c['frame'].z, length=c['length'], width=1.2) for c in COUNTERS],
            obstacles=[[r4(v) for v in o] for o in OBSTACLES],
            freezers=[dict(id=f['name'], x=f['x'], z=f['z'], length=FZ_L, width=FZ_W, height=FZ_H, lidHalf=r4(lid_half)) for f in FREEZERS],
            entrance=dict(x=DOOR['x'], half=DOOR['half'], height=DOOR['height'], z=Z1, ground=GROUND, x0=PLATFORM['x0'], x1=PLATFORM['x1'],
                          edge=PLATFORM['z1'], step=PLATFORM['step']),
            street=street_data, tags=goods.tags, products=items), f, separators=(',', ':'))
    print('DONE')


main()
