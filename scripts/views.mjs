/** Several pictures in one go. Usage: node scripts/views.mjs <out.png> [--soat 23:30] name:x,z,yaw,pitch ... (or "title") */
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const args = process.argv.slice(2);
const at = args.indexOf('--soat');
const hour = at >= 0 ? args.splice(at, 2)[1] : null;
const [out, ...views] = args;
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.error(String(e)));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.error(m.text().slice(0, 600)));
await page.goto(`http://127.0.0.1:5199/?test${hour ? `&soat=${hour}` : ''}`);
await page.waitForSelector('#start-btn:not([disabled])', { timeout: 90000 });
const shots = [];
if (views[0] === 'title') {
  views.shift();
  await page.waitForTimeout(800);
  shots.push(await page.screenshot());
}
await page.click('#start-btn');
await page.waitForFunction(() => window.__shopTest);
await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
for (const v of views) {
  await page.evaluate((p) => window.__shopTest.setPose(...p), v.split(',').map(Number));
  await page.waitForTimeout(1500);
  shots.push(await page.screenshot());
}
await browser.close();
const w = 960, h = 540;
const tiles = await Promise.all(shots.map(async (s, i) => ({ input: await sharp(s).resize(w, h).toBuffer(), left: (i % 2) * w, top: Math.floor(i / 2) * h })));
await sharp({ create: { width: 2 * w, height: Math.ceil(shots.length / 2) * h, channels: 3, background: '#000' } }).composite(tiles).png().toFile(out);
