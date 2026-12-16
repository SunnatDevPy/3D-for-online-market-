"""Refrigerated cases: wall fridges with sliding doors, laid-down counters and chest freezers.

Local space of a case: lx along it, y up, lz out of it towards the shopper. face = +1 looks to +x, -1 to -x.
"""
import bpy
import numpy as np

from products import RNG, lay, make_product, rot, stack
from shoplib import Mesh, area, select
from skus import SKUS

BY = {s['key']: s for s in SKUS}
Y0, Y1 = 0.45, 2.42                  # glass opening of every wall fridge
SHELVES = [1.83, 1.50, 1.18, 0.86, 0.555]
ROOM_ABOVE = [0.50, 0.256, 0.246, 0.246, 0.22]
DOOR_PITCH = 0.65
WALL_R, WALL_L = 4.17, -5.90         # faces of the oak walls
DEPTH = 0.48                         # wall face to the middle of the fridge


class Frame:
    def __init__(self, x, z, face):
        self.x, self.z, self.face = x, z, face
        self.rot = np.array([[0, 0, face], [0, 1, 0], [-face, 0, 0]], float)

    def __call__(self, p):
        return (self.x + self.face * p[2], p[1], self.z - self.face * p[0])


class Goods:
    """Collects every piece of every product, and the price tags."""

    def __init__(self):
        self.pos, self.rots, self.face, self.tags = {}, {}, {}, []

    @staticmethod
    def sku(key):
        """The product with its mesh; the size of a distance-field model is known only after loading it."""
        s = BY[key]
        if 'mesh' not in s:
            s['mesh'] = make_product(s)
        return s

    def add(self, key, frame, inst, tag=None, face=None):
        self.sku(key)
        self.pos.setdefault(key, []).extend(frame(p) for p, _ in inst)
        self.rots.setdefault(key, []).extend(frame.rot @ r for _, r in inst)
        self.face[key] = frame.face if face is None else face
        if tag:
            self.tag(key, frame, tag)

    def tag(self, key, frame, at):
        self.tags.append(dict(key=key, pos=[round(float(c), 4) for c in frame(at)], face=frame.face))


def fridges():
    """The wall fridges. plan: product and its share of the shelf width, top shelf first."""
    def case(name, wall, z, doors, plan):
        face = 1 if wall < 0 else -1
        return dict(name=name, frame=Frame(wall - face * DEPTH, z, face), length=round(doors * DOOR_PITCH + .10, 3), doors=doors, plan=plan)
    return [
        case('kolbasa', WALL_R, -2.8, 10, [                  # docs/namuna/01-kolbasa-vitrina.webp
            [('roll_saryog', 1.5), ('roll_dumba', 1.15), ('ham_press', 1.15), ('salami_krak', 1.0), ('roll_moltovuq', 1.2)],
            [('loaf_sutli', 1.25), ('roll_oddiy', 1.2), ('ball_kurka', 1.35), ('loaf_kurka', 1.1), ('links_sardelka', 1.1)],
            [('links_sosiska', 1.2), ('roll_servelat', 1.4), ('roll_rulet', 1.4), ('roll_otmol', 1.5)],
            [('vac_qazi', 1.7), ('vac_qozoq', 2.0), ('vac_tovuq', 1.8)],
            [('jar_til', 1.2), ('jar_mol', 1.3), ('cup_holodes', 1.6), ('jar_ot', 1.3)]]),
        case('sut', WALL_R, 4.1, 8, [
            [('m_minsk32', 1.1), ('m_minsk15', .9), ('m_savushkin', 1.1), ('m_pegah', .9), ('m_lacfree', .8), ('m_milkhouse', .9), ('m_sharbat', .8)],
            [('b_kefir', 1), ('b_mari', 1), ('b_ermigurt', .9), ('b_danone_q', .9), ('b_danone_b', .9), ('b_esse', .9), ('b_actimel', .8)],
            [('c_smetana_pm', 1.1), ('c_smetana_pr', 1), ('c_qaymoq_uy', 1.1), ('j_qaymoq', .9), ('c_samiya', .9), ('c_bomazza', .9), ('c_grek', 1)],
            [('t_tvorog', 1.2), ('t_viola4', 1), ('t_viola2', .9), ('t_sutach', 1), ('t_palood', 1), ('s_svalya', 1), ('s_brest', 1),
             ('s_lurpak', 1), ('s_anchor', 1)],
            [('d_kola', 1), ('d_orange', 1), ('d_chortoq', 1.2), ('d_borjomi', 1.2)]]),
        case('sir', WALL_L, -.62, 6, [
            [('ch_svalya', 1.3), ('ch_alisa', 1.3), ('ch_gauda', 1.1)],
            [('ch_masdam', 1), ('ch_marmar', 1.1), ('ch_goroden', 1)],
            [('ch_lamber', 1), ('ch_prints', 1), ('ch_oskar', 1)],
            [('ch_svalya_g', 1.1), ('ch_belovej', 1), ('ch_komo', .8), ('ch_brinza', .8)],
            [('ch_litov', 1), ('ch_narezka', .9), ('ch_brest', .9), ('ch_drujba', .8), ('ch_mazzor', .9)]]),
        case('osma', WALL_L, -5.62, 8, None),                # hanging carcasses, no shelves
    ]


def build_fridge(m, g, f):
    fr, L, hang, face = f['frame'], f['length'] / 2, f['plan'] is None, DEPTH

    def b(lo, hi, material, skip=''):
        m.box(lo, hi, material, skip, xf=fr)

    wall = 'white' if hang else 'dark'
    b((-L, Y0, face - .09), (L, Y0 + .075, face + .006), 'black')
    b((-L, Y1 - .05, face - .09), (L, Y1, face + .006), 'black')
    b((-L, Y0 + .075, face - .09), (-L + .05, Y1 - .05, face + .006), 'black')
    b((L - .05, Y0 + .075, face - .09), (L, Y1 - .05, face + .006), 'black')
    b((-L + .05, Y0 + .075, face - .085), (L - .05, Y0 + .083, face - .002), 'steel', 'y')
    i = L - .01
    floor_y = Y0 + .10 if hang else SHELVES[-1] - .004
    b((-i, Y0 + .03, -.44), (i, Y1 - .01, -.43), wall, 'zxXyY')
    n = round(f['length'] / .66)
    for k in range(1, n):
        x = -i + 2 * i * k / n
        b((x - .003, Y0 + .1, -.43), (x + .003, Y1 - .05, -.428), 'steel' if hang else 'black', 'zxXyY')
    b((-i, Y0 + .03, -.43), (-i + .01, Y1 - .01, face - .09), wall, 'xyYzZ')
    b((i - .01, Y0 + .03, -.43), (i, Y1 - .01, face - .09), wall, 'XyYzZ')
    b((-i, Y1 - .05, -.43), (i, Y1 - .04, face - .09), wall, 'YxXzZ')
    b((-i, Y0 + .03, -.43), (i, floor_y, face - .09), 'steel' if hang else 'dark', 'xXyz')
    k = (f['length'] - .3) / 6.3

    if hang:
        hang_carcasses(b, g, f, i, k)
        return

    parts = max(3, round(f['length'] / 1.32))
    for y in SHELVES[:-1]:
        for s in range(parts):
            xa, xb = -i + 2 * i * s / parts + .006, -i + 2 * i * (s + 1) / parts - .006
            b((xa, y - .022, -.36), (xb, y - .004, .285), 'dark')
            b((xa, y - .066, .285), (xb, y + .004, .291), 'rail')
            b((xa, y - .004, .291), (xb, y + .004, .296), 'steel', 'z')
            b((xa, y - .066, .291), (xb, y - .058, .298), 'steel', 'z')
            b((xa, y - .030, .291), (xb, y - .027, .2935), 'steel', 'z')
    for j, y in enumerate([Y1 - .04] + SHELVES[:-1]):
        area(fr((0, y - .03, .245)), (f['length'] - .3, .03), (15 if j else 34) * k, (.90, .96, 1.0), aim=(-.42 * fr.face, -.9, 0))
    usable = f['length'] - .16
    for y, room, row in zip(SHELVES, ROOM_ABOVE, f['plan']):
        total = sum(w for _, w in row)
        x = -usable / 2
        for key, w in row:
            xe = x + usable * w / total
            at = ((x + xe) / 2, y - .030, .3005) if y != SHELVES[-1] else ((x + xe) / 2, Y0 + .037, face + .0085)
            g.add(key, fr, stack(g.sku(key), x + .02, xe - .02, y, room), at)
            x = xe


def hang_carcasses(b, g, f, i, k):
    """Whole sheep and quarters of beef on two steel tubes."""
    fr, face = f['frame'], DEPTH
    rail = Y1 - .125
    for z in (-.16, .06):
        b((-i, rail - .012, z - .012), (i, rail + .012, z + .012), 'steel', 'xX')
        for s in range(5):
            x = -i + .3 + (2 * i - .6) * s / 4
            b((x - .008, rail, z - .008), (x + .008, Y1 - .05, z + .008), 'steel', 'yY')
    area(fr((0, Y1 - .07, .30)), (f['length'] - .3, .05), 46 * k, (1, .95, .92), aim=(-.75 * fr.face, -.66, 0))
    for s in (-1, 1):
        area(fr((s * (i - .03), 1.4, .30)), (.04, 1.6), 9, (1, .95, .92), aim=(-.5 * fr.face, 0, s * fr.face))
    row = ['h_qoy'] * 4 + ['h_son'] * 3 + ['h_qol'] * 3 + ['h_qoy'] * 2
    yaws = dict(h_qoy=(0, 2.7, .35, 3.4, -.3, 2.9), h_son=(.2, 2.9, -.5), h_qol=(-.15, 2.8, .4))
    step, seen, spans = (2 * i - .60) / (len(row) - 1), {}, []
    for j, key in enumerate(row):
        x = -i + .30 + step * j
        tube = (-.16, .06)[j % 2]
        z = tube + (.02 if j % 2 == 0 else -.02)
        q = seen[key] = seen.get(key, -1) + 1
        hook = rail - .10                              # where the hook goes through the meat
        g.add(key, fr, [((x, hook + (.03 if key == 'h_qol' else 0), z), rot(yaw=yaws[key][q] + float(RNG.uniform(-.1, .1))))])
        if not spans or spans[-1][0] != key:
            spans.append((key, []))
        spans[-1][1].append(x)
        if key == 'h_qoy':                             # spreader between the hind legs
            b((x - .16, hook - .010, z - .006), (x + .16, hook + .002, z + .006), 'steel')
        b((x - .005, hook - .015, z - .005), (x + .005, rail - .012, z + .005), 'steel', 'Y')
        b((x - .006, rail + .010, tube - .018), (x + .006, rail + .020, tube + .018), 'steel')
    for key, xs in spans:
        g.tag(key, fr, (sum(xs) / len(xs), Y0 + .037, face + .0085))


# ---------------------------------------------------------------- laid-down counters
# plan: back row, front row, glass shelf
COUNTERS = [
    dict(name='sir', frame=Frame(-3.85, -.75, 1), length=3.5, meat=False, plan=[
        [('cut_svalya', 1), ('cut_masdam', 1), ('cut_marmar', 1)],
        [('cut_lamber', 1), ('cut_prints', 1), ('cut_orex', 1)],
        [('cut_brie', 1), ('cut_setis', 1), ('cut_babybel', .7)]]),
    dict(name='gosht', frame=Frame(-3.85, -5.75, 1), length=4.6, meat=True, plan=[
        [('g_bonfile', 1), ('g_sarpanja', 1), ('g_tashqison', 1), ('g_qollahm', 1), ('g_qoyson', 1), ('g_tovuq', 1.5)],
        [('g_qiyma', 1), ('g_shponder', 1.2), ('g_kareyka', 1.1), ('g_dumba', 1), ('g_tovuqfile', 1), ('f_losos', .8), ('f_skumbriya', .7)]]),
]
DECK, TOP = .80, 1.26


def build_counter(m, glass, g, c):
    fr, L, meat = c['frame'], c['length'] / 2, c['meat']

    def b(lo, hi, material, skip=''):
        m.box(lo, hi, material, skip, xf=fr)

    b((-L + .02, .0, -.44), (L - .02, .10, .44), 'black', 'yY')
    b((-L, .10, -.50), (L, DECK - .06, .50), 'rail' if meat else 'black', 'y')
    b((-L, DECK - .06, -.52), (L, DECK - .012, .54), 'black')
    b((-L, DECK - .075, .50), (L, DECK - .06, .548), 'steel', 'z')
    b((-L, .30, .50), (L, .345, .512), 'steel', 'z')
    b((-L + .03, DECK - .012, -.52), (L - .03, DECK, .50), 'steel', 'xXyzZ')
    b((-L + .03, DECK - .012, .50), (L - .03, DECK + .035, .54), 'black', 'xXy')
    for s in (-1, 1):                # solid end panels
        xa = L - .03 if s > 0 else -L
        b((xa, DECK - .012, -.50), (xa + .03, TOP, .54), 'black', 'y')
    b((-L + .03, TOP - .028, .42), (L - .03, TOP, .52), 'black', 'xX')       # lamp housing; the rest of the top is glass
    b((-L + .03, TOP - .020, .02), (L - .03, TOP, .04), 'steel', 'xX')
    area(fr((0, TOP - .04, .46)), (c['length'] - .12, .08), 17 * c['length'] / 3.5, (1, .93, .88) if meat else (1, .97, .92), aim=(-.40 * fr.face, -1, 0))
    p = [fr((x, y, .521)) for x, y in ((-L + .03, DECK + .035), (L - .03, DECK + .035), (L - .03, TOP - .028), (-L + .03, TOP - .028))]
    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
    glass.quad(p, uv, 'white')
    glass.quad([(x - .003 * fr.face, y, z) for x, y, z in p[::-1]], uv, 'white')
    p = [fr(q) for q in ((-L + .03, TOP - .005, .42), (L - .03, TOP - .005, .42), (L - .03, TOP - .005, .04), (-L + .03, TOP - .005, .04))]
    glass.quad(p, uv, 'white')
    glass.quad([(x, y - .003, z) for x, y, z in p[::-1]], uv, 'white')
    inner = c['length'] - .10
    if meat:
        for (z0, z1), n in (((-.50, -.02), 6), ((.02, .48), 7)):     # rims of the steel trays
            for s in range(n):
                xa, xb = -inner / 2 + inner * s / n + .006, -inner / 2 + inner * (s + 1) / n - .006
                for lo, hi in (((xa, DECK, z0), (xa + .006, DECK + .022, z1)), ((xb - .006, DECK, z0), (xb, DECK + .022, z1)),
                               ((xa, DECK, z1 - .006), (xb, DECK + .022, z1)), ((xa, DECK, z0), (xb, DECK + .022, z0 + .006))):
                    b(lo, hi, 'steel', 'y')
    else:
        b((-L + .03, 1.045, -.50), (L - .03, 1.055, -.06), 'steel')
        for z0, z1 in ((-.48, -.02), (.0, .47)):       # pale boards under the cheese
            b((-inner / 2, DECK, z0), (inner / 2, DECK + .012, z1), 'cream', 'y')
    # tags: front row on the black edge, back row on the body below it, glass shelf on its edge
    tag_at = [(.655, .5025), (DECK - .036, .5425), (1.050, -.058)]
    rows = [(-.49, -.03, DECK), (.03, .47, DECK), (-.47, -.09, 1.0555)]
    for r, row in enumerate(c['plan']):
        za, zb, y = rows[r]
        total = sum(w for _, w in row)
        x = -inner / 2
        for key, w in row:
            s = g.sku(key)
            xe = x + inner * w / total
            lift = y + (.0125 if not meat and r < 2 else .001)
            high = 2 if key in ('g_sarpanja', 'g_qollahm', 'g_bonfile', 'f_losos', 'f_skumbriya', 'g_tovuqfile') else s.get('high', 1)
            z2 = (za + .012, zb - .012)
            if meat and s['shape'] != 'sdf':           # one piece deep, in the middle of the tray
                mid, half = (za + zb) / 2, s['dims'][2] / 2 + .006
                z2 = (mid - half, mid + half)
            g.add(key, fr, lay(s, x + .018, xe - .018, lift, *z2, high=high, yaw=.14 if meat else .22))
            g.tag(key, fr, ((x + xe) / 2, *tag_at[r]))
            x = xe


# ---------------------------------------------------------------- chest freezers
FREEZERS = [
    dict(name='marinad', x=.45, z=-1.15, plan=[['fz_moljaz', 'fz_virezka', 'fz_qiyma', 'fz_ribay'], ['fz_qoyjaz', 'fz_qoyjaz2', 'fz_boldir', 'fz_qanot']]),
    dict(name='yarimtayyor', x=.45, z=-4.65, plan=[['fz_chuchvara', 'fz_manti', 'fz_somsa', 'fz_nagetsi'], ['fz_teftel', 'fz_frikadelka', 'fz_dolma', 'fz_sirniki']]),
]
FZ_L, FZ_W, FZ_H = 2.60, 1.16, .86


def build_freezer(m, g, f):
    X, Z = f['x'], f['z']
    L, W2, t, fl = FZ_L / 2, FZ_W / 2, .075, .40

    def b(lo, hi, material, skip=''):
        m.box((X + lo[0], lo[1], Z + lo[2]), (X + hi[0], hi[1], Z + hi[2]), material, skip)

    b((-W2 + .05, 0, -L + .05), (W2 - .05, .09, L - .05), 'black', 'yY')
    for xa, xb, za, zb in ((-W2, -W2 + t, -L, L), (W2 - t, W2, -L, L), (-W2 + t, W2 - t, -L, -L + t), (-W2 + t, W2 - t, L - t, L)):
        ends = '' if xb - xa < .2 else 'xX'
        b((xa, .09, za), (xb, FZ_H - .05, zb), 'white', 'Y' + ends)
        b((xa, FZ_H - .05, za), (xb, FZ_H, zb), 'dark', 'y' + ends)
    for sx in (-1, 1):               # blue band and bumper
        xa = W2 if sx > 0 else -W2 - .006
        b((xa, .60, -L), (xa + .006, FZ_H - .05, L), 'band', 'x' if sx > 0 else 'X')
        b((xa, .16, -L), (xa + .006, .20, L), 'steel', 'x' if sx > 0 else 'X')
    for sz in (-1, 1):
        za = L if sz > 0 else -L - .006
        b((-W2 - .006, .60, za), (W2 + .006, FZ_H - .05, za + .006), 'band', 'z' if sz > 0 else 'Z')
    b((-W2 + t, fl - .01, -L + t), (W2 - t, fl, L - t), 'white', 'xXyzZ')
    b((-.008, fl, -L + t), (.008, .74, L - t), 'white', 'y')
    for s in (-1, 1):                # LED strips under the rim
        area((X + s * (W2 - t - .012), FZ_H - .07, Z), (FZ_L - .3, .02), 3.5, (.93, .97, 1), aim=(-s * .55, -.8, 0))
    cell = (FZ_L - 2 * t) / 4
    for k in range(1, 4):
        z = -L + t + cell * k
        b((-W2 + t, fl, z - .005), (W2 - t, .70, z + .005), 'white', 'yxX')
    for side, row in zip((-1, 1), f['plan']):          # left half is read from the left, right half from the right
        fr = Frame(X, Z, side)
        for k, key in enumerate(row):
            s = g.sku(key)
            xa = -L + t + cell * k
            high = int((.745 - fl) / (s['dims'][1] * (1.94 if s['shape'] == 'vac' else .97)))
            g.add(key, fr, lay(s, xa + .012, xa + cell - .012, fl + .001, .014, W2 - t - .006, high=high, yaw=.06),
                  (xa + cell / 2, .70, W2 + .0075), face=0)


def build_lid():
    """One sliding glass lid centred on the origin; two per freezer run on two tracks."""
    w, half, t = FZ_W / 2 - .045, FZ_L / 4 + .02, .009
    m = Mesh('lid_frame')
    m.box((-w, -t, -half), (-w + .034, t, half), 'black')
    m.box((w - .034, -t, -half), (w, t, half), 'black')
    m.box((-w + .034, -t, -half), (w - .034, t, -half + .034), 'black', 'xX')
    m.box((-w + .034, -t, half - .034), (w - .034, t, half), 'black', 'xX')
    g = Mesh('lid_glass')
    a, c = w - .03, half - .03
    g.quad([(-a, 0, c), (a, 0, c), (a, 0, -c), (-a, 0, -c)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'white')
    return m.build(), g.build(), half


def build_door():
    """One sliding door centred on x with its bottom at y = 0; instanced at runtime."""
    w, h, t = DOOR_PITCH + .030, Y1 - Y0 - .135, .011
    m = Mesh('door_frame')
    for xa in (-w / 2, w / 2 - .034):
        m.box((xa, 0, -t), (xa + .034, h, t), 'black')
    m.box((-w / 2 + .034, 0, -t), (w / 2 - .034, .038, t), 'black', 'xX')
    m.box((-w / 2 + .034, h - .032, -t), (w / 2 - .034, h, t), 'black', 'xX')
    m.box((w / 2 - .026, h * .42, t), (w / 2 - .008, h * .58, t + .012), 'steel', 'z')
    frame = m.build()
    select(frame)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=.00005)
    bpy.ops.object.mode_set(mode='OBJECT')
    bv = frame.modifiers.new('b', 'BEVEL')
    bv.width, bv.segments, bv.limit_method, bv.harden_normals = .0022, 2, 'ANGLE', True
    bpy.ops.object.modifier_apply(modifier='b')
    g = Mesh('door_glass')
    g.quad([(-w / 2 + .03, .034, 0), (w / 2 - .03, .034, 0), (w / 2 - .03, h - .028, 0), (-w / 2 + .03, h - .028, 0)],
           [(0, 0), (1, 0), (1, 1), (0, 1)], 'white')
    return frame, g.build(), w, h
