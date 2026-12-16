/**
 * Measures FPS, draw calls, triangles and flicker in a real browser.
 * Usage: node scripts/measure.mjs <label> [--url http://127.0.0.1:5173] [--shots] [--low] [--phone]
 *   --only a,b  only these places (see poses.mjs)
 *   --shots  screenshots only    --low  "Past" quality    --phone  390x844 touch screen
 * Output: test-results/measure/<label>.json and screenshots.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { POSES } from './poses.mjs';

const label = process.argv[2] ?? 'run';
const urlArg = process.argv.indexOf('--url');
const url = urlArg > 0 ? process.argv[urlArg + 1] : 'http://127.0.0.1:5173';
const out = path.resolve('test-results/measure');
fs.mkdirSync(out, { recursive: true });

const COUNTER = () => {
  const c = (window.__gl = { draws: 0, tris: 0 });
  const P = WebGL2RenderingContext.prototype;
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const o = P[n];
    P[n] = function (...a) {
      const count = n.startsWith('drawElements') ? a[1] : a[2];
      const inst = n === 'drawElementsInstanced' ? a[4] : n === 'drawArraysInstanced' ? a[3] : 1;
      c.draws++;
      if (a[0] === 4) c.tris += (count / 3) * inst;
      return o.apply(this, a);
    };
  }
};

/** Percentage of pixels whose brightest channel delta exceeds `limit` between two PNGs. */
function diff(a, b, limit = 6) {
  const A = PNG.sync.read(a);
  const B = PNG.sync.read(b);
  let bad = 0;
  let max = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    const d = Math.max(
      Math.abs(A.data[i] - B.data[i]),
      Math.abs(A.data[i + 1] - B.data[i + 1]),
      Math.abs(A.data[i + 2] - B.data[i + 2])
    );
    if (d > limit) bad++;
    if (d > max) max = d;
  }
  return { pct: +((100 * bad) / (A.data.length / 4)).toFixed(3), max };
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--force_high_performance_gpu', '--enable-gpu', '--ignore-gpu-blocklist']
});
const phone = process.argv.includes('--phone');
const page = await browser.newPage(
  phone
    ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 720 } }
);
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
page.on('pageerror', (e) => errors.push(String(e)));
await page.addInitScript(COUNTER);
await page.goto(`${url}/?test`);
const turn = page.locator('#rotate-skip-btn');
if (await turn.count()) await turn.click();
await page.click('#start-btn');
await page.waitForFunction(() => window.__shopTest, null, { timeout: 60000 });
await page.waitForTimeout(2500);
if (process.argv.includes('--low')) await page.click('[title^="Grafika sifati"]');
await page.waitForTimeout(1500);
await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });

const onlyArg = process.argv.indexOf('--only');
const only = onlyArg > 0 ? process.argv[onlyArg + 1].split(',') : null;
const result = { label, gpu: '', poses: {}, errors };
result.gpu = await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const e = gl.getExtension('WEBGL_debug_renderer_info');
  return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown';
});

for (const [name, x, z, yaw, pitch] of POSES.filter((p) => !only || only.includes(p[0]))) {
  await page.evaluate((p) => window.__shopTest.setPose(...p), [x, z, yaw, pitch]);
  await page.waitForTimeout(1200);
  if (process.argv.includes('--shots')) {
    await page.screenshot({ path: path.join(out, `${label}-${name}.png`) });
    continue;
  }
  const perf = await page.evaluate(
    () =>
      new Promise((res) => {
        const dt = [];
        let last = 0;
        const t0 = performance.now();
        window.__gl.draws = 0;
        window.__gl.tris = 0;
        const loop = (t) => {
          if (last) dt.push(t - last);
          last = t;
          if (performance.now() - t0 < 3000) return requestAnimationFrame(loop);
          dt.sort((a, b) => a - b);
          const n = dt.length;
          res({
            fps: +((1000 * n) / dt.reduce((a, b) => a + b, 0)).toFixed(1),
            p99ms: +dt[Math.floor(n * 0.99)].toFixed(1),
            draws: Math.round(window.__gl.draws / n),
            tris: Math.round(window.__gl.tris / n)
          });
        };
        requestAnimationFrame(loop);
      })
  );
  const shots = [];
  for (let i = 0; i < 6; i++) {
    shots.push(await page.screenshot({ type: 'png' }));
    await page.waitForTimeout(60);
  }
  fs.writeFileSync(path.join(out, `${label}-${name}.png`), shots[0]);
  const still = shots.slice(1).map((s) => diff(shots[0], s));
  // Crawl: sub-pixel camera turns. Aliased edges jump by a large amount, smooth edges do not.
  const crawl = [];
  for (let i = 0; i < 7; i++) {
    await page.evaluate((p) => window.__shopTest.setPose(...p), [x, z, yaw + i * 0.0004, pitch]);
    await page.waitForTimeout(120);
    crawl.push(await page.screenshot({ type: 'png' }));
  }
  const moving = crawl.slice(1).map((s, i) => diff(crawl[i], s, 48));
  result.poses[name] = {
    ...perf,
    crawlPct: +(moving.reduce((a, d) => a + d.pct, 0) / moving.length).toFixed(3),
    flickerPct: Math.max(...still.map((d) => d.pct)),
    flickerMax: Math.max(...still.map((d) => d.max))
  };
}
await browser.close();
fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
