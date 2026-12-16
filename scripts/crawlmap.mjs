/**
 * Shows where the picture shimmers when the camera turns very slowly.
 * A moving clean edge goes one way (dark to light); shimmer goes up and down again. Only the second is marked.
 * Usage: node scripts/crawlmap.mjs <pose> [--url http://127.0.0.1:5173]
 */
import fs from 'node:fs';
import { chromium } from '@playwright/test';
import { PNG } from 'pngjs';
import { POSES as LIST } from './poses.mjs';

const POSES = Object.fromEntries(LIST.map(([name, ...p]) => [name, p]));

const urlArg = process.argv.indexOf('--url');
const url = urlArg > 0 ? process.argv[urlArg + 1] : 'http://127.0.0.1:5173';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${url}/?test`);
await page.click('#start-btn', { timeout: 60000 });
await page.waitForTimeout(3500);
await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
fs.mkdirSync('test-results/measure', { recursive: true });
for (const name of process.argv[2] === 'all' ? Object.keys(POSES) : [process.argv[2] ?? 'kolbasa']) {
  const [x, z, yaw, pitch] = POSES[name];
  const L = [];
  for (let i = 0; i < 10; i++) {
    await page.evaluate((p) => window.__shopTest.setPose(...p), [x, z, yaw + i * 0.00015, pitch]);
    await page.waitForTimeout(90);
    const d = PNG.sync.read(await page.screenshot()).data;
    const l = new Float32Array(d.length / 4);
    for (let k = 0; k < l.length; k++) l[k] = 0.299 * d[k * 4] + 0.587 * d[k * 4 + 1] + 0.114 * d[k * 4 + 2];
    L.push(l);
  }
  const png = new PNG({ width: 1280, height: 720 });
  let bad = 0;
  for (let k = 0; k < L[0].length; k++) {
    let path = 0;
    for (let i = 1; i < L.length; i++) path += Math.abs(L[i][k] - L[i - 1][k]);
    const back = path - Math.abs(L[L.length - 1][k] - L[0][k]);
    if (back > 40) bad++;
    const g = L[0][k] * 0.35;
    png.data.set([Math.min(255, g + back * 4), g, g, 255], k * 4);
  }
  fs.writeFileSync(`test-results/measure/crawl-${name}.png`, PNG.sync.write(png));
  console.log(name, 'shimmerPct', ((100 * bad) / L[0].length).toFixed(4));
}
await browser.close();
