/**
 * Pictures of the houses: a piece of wall with windows (12.8 x 12.8 m, white, tinted later)
 * and a row of small shops for the ground floor (24 x 4 m).
 * Usage: node blender/make-street.mjs
 */
import path from 'node:path';
import sharp from 'sharp';

const OUT = path.resolve('blender/build');
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const R = (x, y, w, h, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
const defs = `<defs>
<linearGradient id="g" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="#9dbdd6"/><stop offset=".45" stop-color="#5d7c94"/><stop offset="1" stop-color="#34495a"/></linearGradient>
<linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3a44"/><stop offset="1" stop-color="#6d7f88"/></linearGradient></defs>`;

// ---- wall: 4 windows by 4 floors, 80 px per metre
{
  const u = 256;
  let s = R(0, 0, 1024, 1024, '#f1ece2');
  for (let f = 0; f < 4; f++) {
    const y = f * u;
    s += R(0, y + 246, 1024, 10, '#d9d2c4') + R(0, y + 244, 1024, 2, '#fffdf8');
    for (let i = 0; i < 4; i++) {
      const x = i * u, balcony = i % 2 === 1;
      const w = balcony ? 176 : 116, x0 = x + (u - w) / 2, y0 = y + 52, h = balcony ? 182 : 128;
      s += R(x0 - 8, y0 - 8, w + 16, h + 16, '#e2dbcd') + R(x0 - 3, y0 + h + 4, w + 6, 6, '#c9c1b2') + R(x0, y0, w, h, 'url(#g)');
      if (rnd() < 0.6) s += R(x0 + 4, y0 + 4, w * (0.2 + rnd() * 0.25), h - 8, pick(['#e9e4da', '#d8cdb6', '#c9d2d6']), 'opacity=".55"');
      for (let k = 0; k <= (balcony ? 3 : 2); k++) s += R(x0 + (k * (w - 6)) / (balcony ? 3 : 2), y0, 6, h, '#faf8f3');
      s += R(x0, y0, w, 6, '#faf8f3') + R(x0, y0 + h - 6, w, 6, '#faf8f3');
      if (balcony) s += R(x0 - 12, y0 + 104, w + 24, 82, '#dcd4c5') + R(x0 - 12, y0 + 102, w + 24, 5, '#fffdf7') + R(x0 - 12, y0 + 186, w + 24, 8, '#b9b1a2');
      else if (rnd() < 0.5) s += R(x0 + w + 14, y0 + 86, 40, 30, '#e8e8e6') + `<circle cx="${x0 + w + 30}" cy="${y0 + 101}" r="11" fill="#b4b8ba"/>`;
    }
  }
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${defs}${s}</svg>`)).png().toFile(path.join(OUT, 'facade.png'));
}

// ---- ground floor: six shops, 85 px per metre
{
  const W = 2048, H = 342, n = 6, w = W / n;
  const shops = [['DORIXONA', '#1f8a4c'], ['KITOBLAR', '#2a4f8f'], ['GULLAR', '#b23a6a'], ['CHOYXONA', '#a5652a'], ['OPTIKA', '#24313f'], ['NON UYI', '#c98a1e']];
  let s = R(0, 0, W, H, '#cfc8ba') + R(0, H - 26, W, 26, '#8d877b');
  shops.forEach(([name, col], i) => {
    const x = i * w + 10, ww = w - 20;
    s += R(x, 22, ww, 62, col, 'rx="3"') + `<text x="${x + ww / 2}" y="68" font-family="Arial Black" font-size="40" letter-spacing="2" fill="#fff" text-anchor="middle">${name}</text>`;
    s += R(x, 92, ww, 224, '#2b2f33');
    const door = i % 2 ? 4 : ww - 96;
    for (const [a, b] of i % 2 ? [[104, (ww - 112) / 2], [108 + (ww - 112) / 2, (ww - 112) / 2]] : [[6, (ww - 112) / 2], [10 + (ww - 112) / 2, (ww - 112) / 2]]) {
      s += R(x + a, 98, b, 210, 'url(#d)');
      for (let k = 0; k < 7; k++) s += R(x + a + 6 + (k * (b - 14)) / 7, 250 - rnd() * 46, (b - 30) / 7, 56, pick(['#d9b15c', '#c9564a', '#e8e2d2', '#5f8f6a', '#4d78a8']), 'opacity=".6"');
      s += `<polygon points="${x + a + b * 0.3},98 ${x + a + b * 0.62},98 ${x + a + b * 0.3},308 ${x + a - 0},308" fill="#fff" opacity=".10"/>`;
    }
    s += R(x + door + 4, 98, 84, 214, 'url(#d)') + R(x + door + 74, 190, 5, 46, '#d8dadb');
  });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${defs}${s}</svg>`)).png().toFile(path.join(OUT, 'shopfronts.png'));
}
// ---- glass tower: 4 windows by 4 floors, bluish panes with thin bars
{
  const u = 128;
  let s = '';
  for (let f = 0; f < 4; f++) {
    for (let i = 0; i < 4; i++) {
      const [x, y] = [i * u, f * u];
      const k = 0.82 + rnd() * 0.3;
      const c = (r, g, b) => `rgb(${[r, g, b].map((v) => Math.min(255, Math.round(v * k))).join()})`;
      s += R(x, y, u, u, c(62, 98, 126)) + R(x, y, u, u, 'url(#t)') + R(x, y + 96, u, 32, c(44, 66, 84));
      if (rnd() < 0.35) s += R(x + 8, y + 8, 50 + rnd() * 50, 80, '#b9c9d2', 'opacity=".22"');
      s += R(x, y, 5, u, '#c3cbd0') + R(x + 64, y, 2, 96, '#8fa0ab') + R(x, y + 94, u, 4, '#aeb9bf') + R(x, y, u, 5, '#d5dbde');
    }
  }
  const t = '<defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#dcebf5" stop-opacity=".42"/><stop offset=".5" stop-color="#7fa6c2" stop-opacity=".12"/><stop offset="1" stop-color="#16242f" stop-opacity=".3"/></linearGradient></defs>';
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${t}${s}</svg>`)).png().toFile(path.join(OUT, 'tower_a.png'));
}
// ---- flats: white walls, a warm stripe, glazed balconies
{
  const u = 128;
  let s = R(0, 0, 512, 512, '#f0ede6');
  for (let f = 0; f < 4; f++) {
    for (let i = 0; i < 4; i++) {
      const [x, y] = [i * u, f * u];
      const loggia = i % 2 === 1;
      if (loggia) s += R(x, y, u, u, '#c9774a') + R(x + 6, y + 18, u - 12, 78, 'url(#g)') + R(x + 6, y + 70, u - 12, 34, '#e6e1d7') + [0, 1, 2, 3].map((k) => R(x + 6 + (k * (u - 15)) / 3, y + 18, 3, 78, '#f7f5f0')).join('');
      else s += R(x + 26, y + 22, 76, 70, '#d8d3c8') + R(x + 30, y + 26, 68, 62, 'url(#g)') + R(x + 62, y + 26, 3, 62, '#fbfaf6') + (rnd() < 0.4 ? R(x + 104, y + 60, 18, 14, '#dfe1e1') : '');
      s += R(x, y + 120, u, 8, '#d6d1c6');
    }
  }
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512">${defs}${s}</svg>`)).png().toFile(path.join(OUT, 'tower_b.png'));
}
console.log('OK');
