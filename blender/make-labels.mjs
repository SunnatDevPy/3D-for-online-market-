/** Draws product stickers and labels (SVG -> PNG) that build_textures.py pastes onto the product atlas. */
import fs from 'node:fs';
import sharp from 'sharp';

const OUT = 'blender/build/labels';
fs.mkdirSync(OUT, { recursive: true });
const F = 'font-family="Arial Black, Arial, sans-serif" font-weight="900"';
const bars = (x, y, w, h, seed = 7) => {
  let s = '';
  let cx = x;
  let r = seed;
  while (cx < x + w) {
    r = (r * 16807) % 2147483647;
    const bw = 2 + (r % 4);
    s += `<rect x="${cx}" y="${y}" width="${bw}" height="${h}" fill="#111"/>`;
    cx += bw + 2 + (r % 3);
  }
  return s;
};
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`;

/** Round end sticker, as on the white rolls in the reference photo. */
const round = (top, mid, red, yellow, low = "GO'SHT") =>
  svg(400, 400, `<circle cx="200" cy="200" r="196" fill="${red}"/><circle cx="200" cy="200" r="176" fill="none" stroke="${yellow}" stroke-width="7"/>
  <rect x="16" y="150" width="368" height="104" fill="${yellow}"/>
  <text x="200" y="124" ${F} font-size="74" fill="#fff" text-anchor="middle">${top}</text>
  <text x="200" y="224" ${F} font-size="${Math.min(58, 460 / mid.length)}" fill="${red}" text-anchor="middle">${mid}</text>
  <text x="200" y="316" ${F} font-size="44" fill="#fff" text-anchor="middle">${low}</text>`);

/** Printed band around a casing. */
const band = (name, bg, fg, accent) =>
  svg(1000, 320, `<rect width="1000" height="320" fill="${bg}"/><rect y="0" width="1000" height="26" fill="${accent}"/><rect y="294" width="1000" height="26" fill="${accent}"/>
  ${[0, 500].map((x) => `<text x="${x + 250}" y="150" ${F} font-size="104" fill="${fg}" text-anchor="middle">OKA</text>
  <text x="${x + 250}" y="236" ${F} font-size="${Math.min(50, 560 / name.length)}" fill="${fg}" text-anchor="middle">${name}</text>`).join('')}`);

/** White scale label stuck on vacuum packs. */
const weigh = (name) =>
  svg(420, 260, `<rect width="420" height="260" rx="14" fill="#f7f7f4"/><text x="24" y="50" font-family="Arial" font-weight="700" font-size="32" fill="#1d1d1d">OKA GO'SHT</text>
  <text x="24" y="92" font-family="Arial" font-weight="700" font-size="28" fill="#1d1d1d">${name}</text>
  <rect x="24" y="108" width="372" height="2" fill="#777"/>${bars(24, 130, 240, 84)}
  <text x="288" y="168" font-family="Arial" font-size="24" fill="#222">NETTO kg</text><text x="288" y="206" font-family="Arial" font-weight="700" font-size="34" fill="#222">0.500</text>`);

const jar = (name, bg, fg) =>
  svg(1000, 360, `<rect width="1000" height="360" fill="${bg}"/>${[0, 500].map((x) => `<rect x="${x + 60}" y="36" width="380" height="288" fill="none" stroke="${fg}" stroke-width="7"/>
  <text x="${x + 250}" y="142" ${F} font-size="96" fill="#b3202a" text-anchor="middle">OKA</text>
  <text x="${x + 250}" y="210" ${F} font-size="46" fill="${fg}" text-anchor="middle">TUSHONKA</text>
  <text x="${x + 250}" y="270" ${F} font-size="38" fill="${fg}" text-anchor="middle">${name}</text>`).join('')}`);

const esc = (t) => t.replace(/&/g, '&amp;');
const fit = (t, w, max) => Math.min(max, w / (t.length * 0.74));
/** Printed pack: front and back are the same. fruit = colours of the round fruits, if any. */
const pack = (brand, name, info, bg, fg, accent, fruit = []) =>
  svg(1000, 600, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity=".88"/></linearGradient></defs>
  <rect width="1000" height="600" fill="#fff"/><rect width="1000" height="600" fill="url(#g)"/>
  ${[0, 500].map((x) => `<path d="M${x} 430 q125 -70 250 0 t250 0 V600 H${x} Z" fill="${accent}"/><path d="M${x} 452 q125 -70 250 0 t250 0" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="10"/>
  ${fruit.map((c, i) => `<circle cx="${x + 190 + i * 62}" cy="${404 - (i % 2) * 26}" r="46" fill="${c}"/><circle cx="${x + 176 + i * 62}" cy="${388 - (i % 2) * 26}" r="12" fill="#fff" fill-opacity=".5"/>`).join('')}
  <text x="${x + 250}" y="150" ${F} font-size="${fit(brand, 300, 84)}" fill="${fg}" text-anchor="middle">${esc(brand)}</text>
  <text x="${x + 250}" y="242" ${F} font-size="${fit(name, 300, 60)}" fill="${fg}" text-anchor="middle">${esc(name)}</text>
  <text x="${x + 250}" y="${fruit.length ? 306 : 340}" ${F} font-size="${fruit.length ? 44 : 66}" fill="${fg}" fill-opacity=".85" text-anchor="middle">${esc(info)}</text>`).join('')}`);
/** Round print for lids and cheese. */
const disc = (brand, name, bg, fg, accent) =>
  svg(400, 400, `<circle cx="200" cy="200" r="198" fill="${bg}"/><circle cx="200" cy="200" r="180" fill="none" stroke="${accent}" stroke-width="10"/><path d="M34 252 q83 -44 166 0 t166 0 A180 180 0 0 1 34 252 Z" fill="${accent}"/>
  <text x="200" y="160" ${F} font-size="${fit(brand, 300, 70)}" fill="${fg}" text-anchor="middle">${esc(brand)}</text>
  <text x="200" y="214" ${F} font-size="${fit(name, 290, 44)}" fill="${fg}" text-anchor="middle">${esc(name)}</text>`);
const W = '#ffffff', NAVY = '#17408f', RED = '#c01f2e', GREEN = '#1f7a45', GOLD = '#d9a326', INK = '#222222';
const PACKS = {
  m_minsk32: ['MINSKAYA', 'SUT', '3.2%', W, RED, RED], m_minsk15: ['MINSKAYA', 'SUT', '1.5%', W, GREEN, '#57a86f'],
  m_savushkin: ['SAVUSHKIN', 'MOLOKO', '3.1%', '#eaf3fb', NAVY, '#2f6fc4'], m_pegah: ['PEGAH', 'SUT', '3%', W, '#0a66b0', '#37a3dc'],
  m_lacfree: ['SUTACH', 'LACTOSE FREE', '1 L', '#efeaf7', '#57348f', '#7d58b8'], m_milkhouse: ['MILK HOUSE', 'SUT', '2%', '#fbf6e6', '#7a4a1c', GOLD],
  m_sharbat: ['CHORTOQ', 'ANOR SHARBATI', '1 L', '#8f1630', W, '#5c0c1e', ['#c9233f', '#a3142f', '#d8405a']],
  b_kefir: ['BOMAZZA', 'KEFIR', '2.5%', W, GREEN, '#3d9c62'], b_mari: ['MARI MOLOKO', 'SUT', '350 g', '#fdf8ea', NAVY, '#4d8fd6'],
  b_ermigurt: ['ERMIGURT', 'YOGURT', '290 g', '#fbe9ec', '#a51b41', '#d13a62', ['#c21d3e', '#e04a5e']],
  b_danone_q: ['DANONE', 'QULUPNAY', '1.3%', '#fdeef0', NAVY, '#e2506c', ['#d52343', '#e64058', '#c41b38']],
  b_danone_b: ['DANONE', 'BANAN', '1.3%', '#fff8dc', NAVY, '#f0c030', ['#f5d24a', '#eebf2a']],
  b_esse: ['ESSE', 'QULUPNAY', '1.5%', '#fce2e7', '#b01a44', '#e8668a', ['#d52343', '#e64058']],
  b_actimel: ['ACTIMEL', 'YOGURT', '95 g', W, NAVY, RED], c_smetana_pm: ['PURE MILKY', 'SMETANA', '20%', W, NAVY, '#58a6e0'],
  c_smetana_pr: ['PREZIDENT', 'SMETANA', '15%', '#1c3f8c', W, RED], c_qaymoq_uy: ['UY', 'QAYMOQ', '400 g', '#fbf3da', '#7a4a1c', '#e3b95a'],
  j_qaymoq: ['XILOL', 'QAYMOQ', '400 g', '#f8efd6', '#6d3d17', GOLD], c_samiya: ['SAMIYA', 'BANAN', '4%', '#fff6cc', '#7a4a1c', '#f0c030', ['#f5d24a', '#eebf2a']],
  c_bomazza: ['BOMAZZA', 'YOGURT', '200 g', W, NAVY, '#57a8d8'], c_grek: ['NEW TEAM', 'GRECHESKIY', '4.5%', '#dcecf8', NAVY, '#2f6fc4'],
  t_tvorog: ['MOLOCHNIY KRAY', 'TVOROG', '400 g', W, GREEN, '#7cc08e'], t_viola4: ['VIOLA', 'CREAMY', '400 g', '#1d4fa6', W, '#f2cf4a'],
  t_viola2: ['VIOLA', 'CREAMY', '200 g', '#2a66c2', W, '#f2cf4a'], t_sutach: ['SUTACH', 'LABNE', '400 g', W, GREEN, '#3d9c62'], t_palood: ['PALOOD', 'PISHLOQ', '250 g', W, RED, '#e8573c'],
  s_svalya: ['SVALYA', "SARYOG'", '82%', '#f6e08c', RED, '#e8b832'], s_brest: ['BREST-LITOVSK', 'MASLO', '82.5%', '#f4ead0', '#6d3d17', GOLD],
  s_lurpak: ['LURPAK', 'BUTTER', '400 g', '#dfe5e8', NAVY, '#9fb0ba'], s_anchor: ['ANCHOR', 'BUTTER', '500 g', '#f4d03c', RED, NAVY],
  d_kola: ['SARIYER', 'KOLA', '330 ml', '#8c1018', W, '#4c060b'], d_orange: ['SARIYER', 'ORANGE', '330 ml', '#f08a1c', W, '#c9540c', ['#ffb13b', '#ff9a1f']],
  d_chortoq: ['CHORTOQ', 'MINERAL SUV', '0.5 L', W, GREEN, '#2a6cb0'], d_borjomi: ['BORJOMI', 'MINERAL SUV', '0.5 L', '#f3f6f4', RED, '#1f6a78'],
  ch_litov: ['SVALYA', 'LITOVSKIY', '45%', '#f6d778', RED, '#c9302f'], ch_narezka: ['SVALYA', 'GURMANAM', '180 g', '#f8de8a', RED, GREEN],
  ch_brest: ['BREST-LITOVSK', 'SLIVOCHNIY', '50%', '#f8e4a6', NAVY, '#2f6fc4'], ch_drujba: ['DRUJBA', 'SIR', '45%', '#d8dde2', NAVY, RED],
  ch_mazzor: ['MAZZOR', 'MOZZARELLA', '400 g', W, GREEN, '#4fae74'], cut_setis: ['SETIS', 'PEYNIR', 'DOLGULU', '#f6efd8', GREEN, RED]
};
const CHEESE = {
  ch_svalya: ['SVALYA', '45-50%', '#f7e6a4', RED, '#c9302f'], ch_alisa: ['ALISA', 'PISHLOQ', '#fbe9b0', '#a3281e', '#e07b28'], ch_gauda: ['GAUDA', 'FRIENDSHIP', '#f6d25e', NAVY, '#e0861c'],
  ch_masdam: ['MASDAM', '45%', '#fbeec0', GREEN, '#3d9c62'], ch_marmar: ['MARMAR', '45%', '#f8e2b2', '#8a3a14', '#d4702a'], ch_goroden: ['GORODEN', 'RUSTAM', '#faeec4', NAVY, '#5a92cc'],
  ch_lamber: ['LAMBER', 'PISHLOQ', '#f3cf4c', RED, '#8c141b'], ch_prints: ['CHORNIY PRINTS', 'RUSTAM', '#d8b048', INK, '#222222'], ch_oskar: ['OSKAR', 'MRAMOR', '#fbe9c0', '#8a3a14', '#b8541a'],
  ch_belovej: ['BELOVEJSKIY', 'MALBER', '#f4ecd0', GREEN, '#2d7a48'], ch_svalya_g: ['SVALYA', 'GURMANAM', '#f7e6a4', RED, GREEN], ch_komo: ['KOMO', 'GAUDA 45%', '#f3ecd8', NAVY, RED],
  ch_brinza: ['BRINZA', 'IBRAGIMOV', '#eef2f6', NAVY, '#6aa0d4']
};

const files = {
  ...Object.fromEntries(Object.entries(PACKS).map(([k, v]) => [k, pack(...v)])),
  ...Object.fromEntries(Object.entries(CHEESE).flatMap(([k, [b, n, bg, fg, ac]]) => [[k, band(n, bg, fg, ac).replaceAll('>OKA<', `>${b}<`).replaceAll('font-size="104"', `font-size="${fit(b, 420, 104)}"`)], ['r_' + k, disc(b, n, bg, fg, ac)]])),
  r_brie: disc('KASEREI', 'BRIE', '#f4f1e6', NAVY, '#2f6fc4'),
  r_babybel: disc('BABYBEL', 'CHEESE', '#b8202a', W, '#8c141b'),
  ...Object.fromEntries(Object.entries({
    virezka: 'Mol virezka marinad', moljaz: 'Mol jaz marinad', qoyjaz: "Qo'y jaz marinad", qoyjaz2: "Qo'y jaz dumbasiz", qiyma: 'Qiyma marinad', boldir: 'Tovuq boldir', qanot: 'Tovuq qanot',
    chuchvara: 'Xom chuchvara', manti: "Go'shtli manti", somsa: 'Tugunli somsa', nagetsi: 'Nagetsi', teftel: 'Teftel', frikadelka: 'Frikadelka', dolma: 'Karam dolma', sirniki: 'Sirniki'
  }).map(([k, v]) => ['w_fz_' + k, weigh(v)])),
  weigh_ribay: weigh('Ribay'),
  weigh_losos: weigh('Losos kopch.'),
  weigh_skumbriya: weigh('Skumbriya'),
  awning: svg(2048, 256, `<rect width="2048" height="256" fill="#1c5a9c"/><rect width="2048" height="12" fill="#e8edf2"/>${[0, 1, 2, 3].map((i) => `<ellipse cx="${256 + i * 512}" cy="134" rx="170" ry="76" fill="none" stroke="#9cc3ea" stroke-width="7"/><text x="${256 + i * 512}" y="168" ${F} font-size="96" fill="#cfe2f5" text-anchor="middle">OKA</text>`).join('')}`),
  round_saryog: round('OKA', "SARYOG'LI", '#b71f2b', '#f3c02f'),
  band_saryog: band("SARYOG'LI", '#f2efe6', '#b71f2b', '#e2b12c'),
  band_dumba: band('DUMBA DUDLANGAN', '#5d1a14', '#f4e2b8', '#c8902c'),
  band_krak: band('KRAKOSKIY SUR', '#3c0f14', '#f2dcae', '#b98b2b'),
  band_moltovuq: band('MOL + TOVUQ', '#7d2c12', '#ffe9b8', '#d79a2b'),
  band_sutli: band('SUTLI', '#eef1f5', '#28549a', '#28549a'),
  band_oddiy: band('QAYNATMA', '#eeeeec', '#7a2430', '#9a9a9a'),
  band_servelat: band('SERVELAT', '#1f1a19', '#f6d488', '#b3202a'),
  band_rulet: band('OT + MOL RULET', '#8f1230', '#ffffff', '#e0b040'),
  weigh_qazi: weigh('Qazi ichakli'),
  weigh_qozoq: weigh('Qazi Qozoq'),
  weigh_tovuq: weigh('Tovuq semiz'),
  weigh_kurka: weigh('Kurka file'),
  weigh_press: weigh('Mol press'),
  weigh_rulet: weigh('Mol tandir rulet'),
  weigh_sardelka: weigh('Sardelka mol'),
  weigh_sosiska: weigh('Sosiska sirli'),
  jar_til: jar('MOL TILI', '#e9dfc8', '#2f5d2c'),
  jar_mol: jar("MOL GO'SHTI", '#efe6d2', '#3b2a22'),
  jar_ot: jar("OT GO'SHTI", '#f0e3bb', '#5a3a12')
};
for (const [n, s] of Object.entries(files)) await sharp(Buffer.from(s)).png().toFile(`${OUT}/${n}.png`);

// Mean colours of the real shop, used to tint procedural wood and floor
const mean = async (f, box) => {
  const { data } = await sharp(f).extract(box).removeAlpha().resize(64, 64, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  const c = Array.from({ length: 4096 }, (_, i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]).sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const at = (q) => c[Math.floor(q * 4095)];
  return { dark: at(0.08), mid: at(0.5), light: at(0.92) };
};
const pal = {
  wood: await mean('docs/namuna/01-kolbasa-vitrina.webp', { left: 20, top: 1080, width: 920, height: 155 }),
  floor: await mean('docs/namuna/03-umumiy-zal.webp', { left: 520, top: 900, width: 260, height: 200 })
};
fs.writeFileSync('blender/build/palette.json', JSON.stringify(pal));
console.log(Object.keys(files).length, 'yorliq', JSON.stringify(pal));
