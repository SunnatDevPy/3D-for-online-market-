/** One picture from any place. Usage: node scripts/shot.mjs <file.png> title | x z yaw pitch [--ui] [--phone] [--url ...] */
import { chromium } from '@playwright/test';

const [file, ...rest] = process.argv.slice(2);
const u = rest.indexOf('--url');
const url = u >= 0 ? rest[u + 1] : 'http://127.0.0.1:5199';
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--force_high_performance_gpu'] });
const page = await browser.newPage(
  rest.includes('--phone')
    ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }
    : { viewport: { width: 1280, height: 720 } }
);
page.on('pageerror', (e) => console.error(String(e)));
page.on('console', (m) => m.type() === 'error' && console.error(m.text()));
await page.goto(`${url}/?test`);
await page.waitForSelector('#start-btn:not([disabled])', { timeout: 60000 });
if (rest[0] !== 'title') {
  const turn = page.locator('#rotate-skip-btn');
  if (await turn.count()) await turn.click();
  await page.click('#start-btn');
  await page.waitForFunction(() => window.__shopTest);
  await page.evaluate((p) => window.__shopTest.setPose(...p), rest.slice(0, 4).map(Number));
  if (!rest.includes('--ui')) await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
}
await page.waitForTimeout(1500);
await page.screenshot({ path: file });
await browser.close();
