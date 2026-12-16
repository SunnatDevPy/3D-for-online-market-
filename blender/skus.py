"""Every product with a realistic model. One atlas cell and one mesh each.

key      mesh name in products.glb and visual.model in the catalogue
shape    roll | loaf | ball | links | vac | jar | cup | box | bottle | can | tub | wheel | tray | cut | sdf
dims     metres. roll/ball: (radius, length); loaf/vac: (half width, half height, length); jar/cup: (radius, height)
look     texture recipe in build_textures.py
label    printed side, band = the part of the side it covers; top = print on the lid
of       this is a cut or second form of another product: sold as that one
"""

SKUS = [
    # shelf 1 (top)
    dict(key='roll_saryog', shape='roll', dims=(0.040, 0.34), look='film', base=(226, 222, 208), label='band_saryog', cap='round_saryog'),
    dict(key='roll_dumba', shape='roll', dims=(0.037, 0.30), look='smoked', base=(140, 62, 34), label='band_dumba'),
    dict(key='ham_press', shape='roll', dims=(0.060, 0.27), look='film', base=(205, 196, 186), label='weigh_press', cut=(176, 84, 88)),
    dict(key='salami_krak', shape='roll', dims=(0.028, 0.36), look='salami', base=(92, 26, 30), label='band_krak'),
    dict(key='roll_moltovuq', shape='roll', dims=(0.046, 0.30), look='smoked', base=(186, 88, 36), label='band_moltovuq'),
    # shelf 2
    dict(key='loaf_sutli', shape='loaf', dims=(0.052, 0.042, 0.30), look='film', base=(222, 208, 194), label='band_sutli', cut=(186, 126, 122)),
    dict(key='roll_oddiy', shape='roll', dims=(0.038, 0.30), look='film', base=(212, 206, 188), label='band_oddiy'),
    dict(key='ball_kurka', shape='ball', dims=(0.066, 0.135), look='net', base=(128, 78, 40)),
    dict(key='loaf_kurka', shape='loaf', dims=(0.045, 0.036, 0.27), look='baked', base=(198, 136, 74), label='weigh_kurka'),
    dict(key='links_sardelka', shape='links', dims=(0.016, 0.17, 5), look='smoked', base=(150, 40, 32), label='weigh_sardelka'),
    # shelf 3
    dict(key='roll_servelat', shape='roll', dims=(0.033, 0.27), look='smoked', base=(196, 92, 46), label='band_servelat'),
    dict(key='roll_rulet', shape='roll', dims=(0.041, 0.28), look='salami', base=(120, 42, 34), label='weigh_rulet'),
    dict(key='roll_otmol', shape='roll', dims=(0.048, 0.26), look='red_net', base=(166, 18, 48), label='band_rulet'),
    dict(key='links_sosiska', shape='links', dims=(0.014, 0.16, 6), look='smoked', base=(206, 104, 66), label='weigh_sosiska'),
    # shelf 4
    dict(key='vac_qazi', shape='vac', dims=(0.050, 0.026, 0.40), look='pale', base=(176, 138, 128), label='weigh_qazi'),
    dict(key='vac_qozoq', shape='vac', dims=(0.062, 0.034, 0.25), look='meat', base=(142, 44, 22), label='weigh_qozoq'),
    dict(key='vac_tovuq', shape='vac', dims=(0.060, 0.030, 0.22), look='baked', base=(178, 112, 58), label='weigh_tovuq'),
    # shelf 5 (bottom)
    dict(key='jar_til', shape='jar', dims=(0.043, 0.112), look='jar', base=(112, 78, 58), label='jar_til', lid=(86, 178, 44)),
    dict(key='jar_mol', shape='jar', dims=(0.043, 0.112), look='jar', base=(124, 52, 36), label='jar_mol', lid=(232, 232, 228)),
    dict(key='cup_holodes', shape='cup', dims=(0.039, 0.082), look='cup', base=(222, 212, 182)),
    dict(key='jar_ot', shape='jar', dims=(0.048, 0.135), look='jar', base=(150, 122, 84), label='jar_ot', lid=(222, 180, 40)),
]



def add(atlas, *rows):
    for r in rows:
        r['atlas'] = atlas
        SKUS.append(r)


for s in SKUS:
    s['atlas'] = 'products'


# ---------------------------------------------------------------- dairy and drinks
def milk(key, base):
    return dict(key=key, shape='box', dims=(.045, .195, .032), look='plain', rough=.34, base=base, label=key, band=(0, 1), cap_xz=(.018, 0), cap_rgb=(240, 240, 238), high=2)


def bottle(key, r, h, base, lid, kind='pet', band=(.12, .74), look='plain', rough=.30):
    return dict(key=key, shape='bottle', dims=(r, h), kind=kind, look=look, rough=rough, base=base, label=key, band=band, lid=lid)


def cup(key, r, h, base, lid=(238, 238, 234)):
    return dict(key=key, shape='tub', dims=(r, h), taper=.80, look='plain', rough=.32, base=base, label=key, band=(.04, .97), lid=lid, high=2)


def butter(key, dims, base, high=3):
    return dict(key=key, shape='box', dims=dims, look='plain', rough=.30, base=base, label=key, band=(0, 1), high=high)


add('dairy',
    milk('m_minsk32', (238, 240, 242)), milk('m_minsk15', (238, 240, 242)), milk('m_savushkin', (240, 240, 236)),
    milk('m_pegah', (236, 240, 244)), milk('m_lacfree', (236, 238, 244)), milk('m_milkhouse', (240, 238, 230)),
    milk('m_sharbat', (150, 24, 44)),
    bottle('b_kefir', .040, .228, (242, 242, 238), (40, 120, 70)), bottle('b_mari', .031, .165, (242, 240, 232), (30, 84, 160)),
    bottle('b_ermigurt', .030, .170, (240, 226, 226), (190, 30, 60)), bottle('b_danone_q', .029, .168, (244, 214, 218), (214, 40, 70)),
    bottle('b_danone_b', .029, .168, (246, 234, 186), (236, 178, 30)), bottle('b_esse', .030, .166, (242, 206, 212), (228, 60, 96)),
    dict(bottle('b_actimel', .020, .085, (244, 244, 244), (206, 34, 46)), high=2),
    cup('c_smetana_pm', .045, .100, (244, 244, 240)), cup('c_smetana_pr', .040, .075, (238, 240, 246)), cup('c_qaymoq_uy', .046, .098, (246, 242, 230)),
    dict(key='j_qaymoq', shape='jar', dims=(.040, .105), look='plain', rough=.10, base=(244, 238, 222), label='j_qaymoq', band=(.16, .84), lid=(206, 160, 52)),
    cup('c_samiya', .038, .080, (246, 232, 170)), cup('c_bomazza', .038, .080, (240, 242, 246)), cup('c_grek', .044, .096, (236, 242, 248)),
    dict(key='t_tvorog', shape='box', dims=(.060, .058, .045), look='plain', rough=.32, base=(244, 244, 240), label='t_tvorog', band=(.05, .95), top='t_tvorog', high=3),
    dict(key='t_viola4', shape='tub', dims=(.058, .060), taper=.90, look='plain', rough=.32, base=(238, 240, 246), label='t_viola4', band=(.06, .95), lid=(30, 80, 168), top='t_viola4', high=3),
    dict(key='t_viola2', shape='tub', dims=(.046, .050), taper=.90, look='plain', rough=.32, base=(238, 240, 246), label='t_viola2', band=(.06, .95), lid=(30, 80, 168), top='t_viola2', high=3),
    dict(key='t_sutach', shape='tub', dims=(.056, .066), taper=.92, look='plain', rough=.32, base=(242, 242, 242), label='t_sutach', band=(.06, .95), lid=(40, 130, 78), top='t_sutach', high=3),
    dict(key='t_palood', shape='tub', dims=(.048, .056), taper=.92, look='plain', rough=.32, base=(242, 242, 242), label='t_palood', band=(.06, .95), lid=(222, 64, 44), top='t_palood', high=3),
    butter('s_svalya', (.050, .060, .095), (240, 222, 120), 2), butter('s_brest', (.055, .040, .036), (236, 226, 190), 4),
    butter('s_lurpak', (.055, .050, .036), (206, 212, 216), 3), butter('s_anchor', (.058, .052, .036), (236, 204, 60), 3),
    dict(key='d_kola', shape='can', dims=(.033, .116), look='plain', rough=.22, base=(120, 16, 22), label='d_kola', band=(0, 1), lid=(186, 190, 194)),
    dict(key='d_orange', shape='can', dims=(.033, .116), look='plain', rough=.22, base=(236, 120, 20), label='d_orange', band=(0, 1), lid=(186, 190, 194)),
    bottle('d_chortoq', .033, .214, (44, 92, 62), (206, 206, 210), 'glass', (.10, .46), rough=.08),
    bottle('d_borjomi', .033, .214, (70, 124, 116), (190, 30, 44), 'glass', (.10, .46), rough=.08))


# ---------------------------------------------------------------- cheese
def brus(key, base, w=.052, h=.050, length=.30, **kw):
    return dict(dict(key=key, shape='loaf', dims=(w, h, length), power=9, look='cheesefilm', base=base, label=key, cap='r_' + key, knot=False), **kw)


def wheel(key, r, h, base, look='rind', **kw):
    return dict(dict(key=key, shape='wheel', dims=(r, h), look=look, base=base, label=key, band=(.22, .78), top='r_' + key, lid=base), **kw)


def wedge(key, of, r, h, arc, base, inner, rind='rind'):
    return dict(key=key, of=of, shape='wheel', dims=(r, h), arc=arc, look=rind, base=base, inner=inner, high=2)


add('cheese',
    brus('ch_svalya', (236, 186, 70)), brus('ch_alisa', (232, 172, 58), w=.056, h=.046), brus('ch_gauda', (238, 178, 48), w=.050, h=.050),
    brus('ch_masdam', (240, 202, 96), w=.062, h=.056, length=.28), brus('ch_marmar', (232, 176, 78), look='marble'), brus('ch_goroden', (240, 206, 112), w=.054, h=.052),
    wheel('ch_lamber', .130, .082, (206, 44, 34)), wheel('ch_prints', .120, .080, (34, 30, 30)), wheel('ch_oskar', .125, .078, (222, 128, 44)),
    wheel('ch_belovej', .120, .076, (226, 170, 58)), wheel('ch_svalya_g', .135, .086, (236, 190, 62)),
    brus('ch_komo', (238, 186, 62), w=.050, h=.046), brus('ch_brinza', (240, 238, 228), look='film', w=.056, h=.048, length=.22),
    dict(key='ch_litov', shape='box', dims=(.055, .042, .040), look='plain', rough=.25, base=(238, 198, 90), label='ch_litov', band=(0, 1), high=4),
    dict(key='ch_narezka', shape='box', dims=(.062, .128, .010), look='plain', rough=.22, base=(240, 206, 104), label='ch_narezka', band=(0, 1), file=True),
    dict(key='ch_brest', shape='box', dims=(.050, .036, .038), look='plain', rough=.25, base=(238, 204, 110), label='ch_brest', band=(0, 1), high=4),
    dict(key='ch_drujba', shape='box', dims=(.036, .022, .026), look='plain', rough=.28, base=(224, 226, 228), label='ch_drujba', band=(0, 1), high=5),
    dict(key='ch_mazzor', shape='box', dims=(.060, .038, .042), look='plain', rough=.25, base=(242, 242, 238), label='ch_mazzor', band=(0, 1), high=4),
    wedge('cut_masdam', 'ch_masdam', .150, .090, 70, (238, 192, 82), 'holes'), wedge('cut_lamber', 'ch_lamber', .130, .082, 180, (206, 44, 34), 'plain'),
    wedge('cut_prints', 'ch_prints', .120, .080, 180, (34, 30, 30), 'plain'), wedge('cut_marmar', 'ch_marmar', .140, .084, 80, (232, 170, 70), 'marble'),
    wedge('cut_svalya', 'ch_svalya', .145, .086, 90, (236, 184, 66), 'small'), wedge('cut_orex', None, .120, .070, 75, (222, 186, 120), 'nuts'),
    dict(key='cut_brie', shape='wheel', dims=(.055, .030), look='plain', rough=.7, base=(240, 236, 224), top='r_brie', lid=(240, 236, 224), high=3),
    dict(key='cut_babybel', shape='wheel', dims=(.026, .022), look='plain', rough=.28, base=(186, 24, 30), top='r_babybel', lid=(186, 24, 30), high=2),
    dict(key='cut_setis', shape='jar', dims=(.050, .100), look='setis', base=(92, 116, 48), label='cut_setis', band=(.30, .80), lid=(40, 110, 60)))


# ---------------------------------------------------------------- freezers and the meat counter
def tray(key, look, base, dims=(.085, .050, .115)):
    return dict(key=key, shape='tray', dims=dims, look=look, base=base, label='w_' + key)


def raw(key, dims, look='raw', base=(150, 42, 40), **kw):
    return dict(dict(key=key, shape='cut', dims=dims, look=look, base=base), **kw)


add('fresh',
    tray('fz_virezka', 'chunk', (150, 46, 28)), tray('fz_moljaz', 'chunk', (164, 62, 34)), tray('fz_qoyjaz', 'chunk', (170, 74, 44)), tray('fz_qoyjaz2', 'chunk', (150, 52, 36)),
    tray('fz_qiyma', 'mince', (158, 62, 46)), tray('fz_boldir', 'chick', (206, 120, 52)), tray('fz_qanot', 'chick', (214, 134, 56)),
    dict(key='fz_ribay', shape='vac', dims=(.075, .020, .24), look='steak', base=(146, 36, 34), label='weigh_ribay'),
    tray('fz_chuchvara', 'dumpling', (236, 222, 196)), tray('fz_manti', 'manti', (234, 218, 192), (.100, .055, .125)), tray('fz_somsa', 'somsa', (226, 186, 118), (.100, .050, .125)),
    tray('fz_nagetsi', 'nugget', (214, 144, 62)), tray('fz_teftel', 'ball', (150, 92, 62)), tray('fz_frikadelka', 'ball', (164, 112, 84)),
    tray('fz_dolma', 'dolma', (128, 134, 74)), tray('fz_sirniki', 'patty', (230, 196, 130)),
    raw('g_sarpanja', (.085, .050, .20)), raw('g_bonfile', (.045, .036, .34), base=(140, 34, 34)), raw('g_tashqison', (.095, .060, .21), base=(146, 38, 38)),
    raw('g_qollahm', (.080, .052, .19), base=(156, 46, 44)), raw('g_shponder', (.110, .024, .26), look='ribs', base=(170, 62, 54)), raw('g_qiyma', (.075, .040, .17), look='mince', base=(176, 66, 60)),
    raw('g_kareyka', (.075, .030, .25), look='ribs', base=(176, 72, 64)), raw('g_qoyson', (.080, .060, .22), base=(168, 62, 56)), raw('g_dumba', (.090, .055, .17), look='fat', base=(240, 226, 206)),
    raw('g_tovuqfile', (.055, .022, .16), look='breast', base=(234, 178, 160)),
    dict(key='f_losos', shape='vac', dims=(.065, .016, .30), look='salmon', base=(228, 110, 62), label='weigh_losos'),
    dict(key='f_skumbriya', shape='vac', dims=(.050, .022, .31), look='mackerel', base=(150, 124, 72), label='weigh_skumbriya'))

# modelled as a whole in carcass.py, one quarter of the sheet 'meat' each
add('meat', dict(key='h_qoy', of='g_qoyson', shape='sdf', base=(206, 150, 132)), dict(key='h_son', of='g_tashqison', shape='sdf', base=(186, 112, 96)),
    dict(key='h_qol', of='g_qollahm', shape='sdf', base=(186, 112, 96)), dict(key='g_tovuq', shape='sdf', base=(232, 196, 160)))

# sheet: (cells per side, pixels per cell)
ATLAS = dict(products=(5, 614), dairy=(6, 512), cheese=(6, 512), fresh=(6, 512), meat=(2, 1024))
PAD = 8
# Inside a cell (0..1): casing side on top, front cap bottom-left, back cap / lid bottom-right
SIDE = (0.02, 0.40, 0.98, 0.98)
CAP_A = (0.195, 0.195, 0.175)   # centre u, centre v, radius
CAP_B = (0.610, 0.195, 0.175)

_n = {}
for s in SKUS:
    i = _n[s['atlas']] = _n.get(s['atlas'], -1) + 1
    g = ATLAS[s['atlas']][0]
    assert i < g * g, s['atlas']
    s['cell'] = (i % g, i // g)


def cell_uv(sku, u, v):
    cx, cy = sku['cell']
    g, px = ATLAS[sku['atlas']]
    m = PAD / px
    return (cx + m + u * (1 - 2 * m)) / g, (cy + m + v * (1 - 2 * m)) / g
