/**
 * Looks for surfaces that are only visible from one side: everything seen from behind is painted pink.
 * Usage: node scripts/backs.mjs <out folder> (dev server on port 5199)
 */
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import fs from 'node:fs';

const out = process.argv[2] ?? 'test-results/orqa';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.error(String(e)));
await page.goto('http://127.0.0.1:5199/?test&fasl=yoz');
await page.waitForSelector('#start-btn:not([disabled])', { timeout: 90000 });
await page.click('#start-btn');
await page.waitForFunction(() => window.__shopTest);
await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
await page.evaluate(() => {
  const done = new Set();
  window.__shopTest.scene.traverse((o) => {
    for (const m of [o.material].flat()) {
      if (!m || done.has(m) || m.side === 2 || m.transparent || o.name === 'sky') continue;
      done.add(m);
      const before = m.onBeforeCompile;
      const key = m.customProgramCacheKey.bind(m)();
      m.side = 2;
      m.onBeforeCompile = (s, r) => {
        before?.call(m, s, r);
        s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'if ( ! gl_FrontFacing ) gl_FragColor = vec4( 6.0, 0.0, 6.0, 1.0 ); }');
      };
      m.customProgramCacheKey = () => `${key}pink`;
      m.needsUpdate = true;
    }
  });
});
await page.waitForTimeout(3000);
const spots = [];
for (const [x, z] of [[0.85, 13], [-10, 13], [-30, 12], [-60, 13], [-76, 12], [9.6, 0], [10, -20], [10, -43], [22, -43], [21.9, 0], [33, 17], [50, 17], [53, -42], [72, -42], [74, 17], [107, 17], [107, 30], [80, 30.6], [53, 60], [53, 83], [72, 83], [40, 30], [22, 83], [10, 83], [10, 50], [-10, 30], [-39, 34], [-30, 58], [-52, 58], [-48, 42], [-70, 30.6], [1.5, 5], [2, -3], [-0.5, -6], [-2, 2], [16, 24], [62, 24], [-20, 24],
  [-100, 34], [-112, 56], [-100, 74], [-124, 100], [-143, 126], [-140, 172], [-120, 206], [-84, 206], [-58, 200], [-36, 180], [-28, 150], [-30, 132], [-8, 134], [6, 126], [-50, 100], [-38, 104], [-64, 148], [-80, 130], [-116, 154], [-108, 174], [-92, 112]]) {
  for (let k = 0; k < 4; k++) spots.push([x, z, (k * Math.PI) / 2 + 0.4, -0.05]);
}
const found = [];
for (const [i, p] of spots.entries()) {
  await page.evaluate((a) => window.__shopTest.setPose(...a), p);
  await page.waitForTimeout(160);
  const png = await page.screenshot();
  const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0;
  for (let j = 0; j < data.length; j += 3) if (data[j] > 190 && data[j + 2] > 190 && data[j + 1] < 110) n++;
  if (n > 60) {
    // whose back is it?
    const spot = [];
    for (let j = 0, k = 0; j < data.length; j += 3) if (data[j] > 190 && data[j + 2] > 190 && data[j + 1] < 110 && k++ % Math.ceil(n / 12) === 0) spot.push([((j / 3) % 960) / 480 - 1, 1 - Math.floor(j / 3 / 960) / 270]);
    const names = await page.evaluate(async (at) => {
      const T = await import('/node_modules/three/build/three.module.js');
      const { scene, camera } = window.__shopTest;
      const ray = new T.Raycaster();
      ray.near = 1.6; // not the shopper's own things
      ray.camera = camera;
      const count = {};
      for (const [x, y] of at) {
        ray.setFromCamera(new T.Vector2(x, y), camera);
        const h = ray.intersectObjects(scene.children, true).find((q) => q.object.isMesh && !q.object.material.transparent && q.object.name !== "sky");
        const g = h && (h.object.material.name || '#' + h.object.material.color?.getHexString());
        const k = h ? `${h.object.name || h.object.parent?.name || '?'}/${g}@${[h.point.x, h.point.y, h.point.z].map((v) => v.toFixed(1))}` : 'none';
        count[k] = (count[k] ?? 0) + 1;
      }
      return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e[0]);
    }, spot).catch((e) => [String(e).slice(0, 200)]);
    found.push([n, i, p.map((v) => +v.toFixed(2)).join(','), names.join('  ')]);
    fs.writeFileSync(`${out}/${i}.png`, png);
  }
}
found.sort((a, b) => b[0] - a[0]);
for (const f of found.slice(0, 40)) console.log(...f);
console.log(`${found.length} of ${spots.length} views show a back`);
await browser.close();
