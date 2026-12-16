import { expect, test, type Page } from '@playwright/test';

const FRIDGE: [number, number, number, number] = [3.1, -3.12, -Math.PI / 2, 0];

async function enter(page: Page) {
  await page.goto('/?test');
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await page.waitForFunction(() => window.__shopTest);
}
const pose = (page: Page, p: [number, number, number, number]) =>
  page.evaluate((a) => window.__shopTest!.setPose(...a), p);
const hovered = (page: Page) => page.evaluate(() => window.__shopTest!.hovered());

const player = (page: Page) => page.evaluate(() => window.__shopTest!.player());

async function takeOne(page: Page) {
  await pose(page, FRIDGE);
  await expect.poll(() => hovered(page)).toEqual({ item: null, door: 'kolbasa-door-5' });
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await hovered(page)).item, { timeout: 8000 }).not.toBeNull();
  const name = (await hovered(page)).item!;
  await page.keyboard.press('KeyE');
  await expect(page.locator('#cart-badge')).toHaveText('1');
  return name;
}

test('open a door, take a sausage, pay, start again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));

  await enter(page);
  const name = await takeOne(page);
  await page.screenshot({ path: 'test-results/e2e-eshik.png' });

  await page.locator('#cart-open-btn').click();
  await expect(page.locator('#cart-backdrop')).toContainText(name);
  await page.locator('#cart-go-checkout-btn').click();
  await page.locator('#checkout-pay-btn').click({ timeout: 15_000 });
  await expect(page.locator('#modal-backdrop')).toContainText(/OKA-\d{4}-\d{6}/);
  await page.locator('#new-shop-btn').click();
  await expect(page.locator('#cart-badge')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('walk in from the street: up the steps, the door opens by itself and closes behind', async ({ page }) => {
  await enter(page);
  const start = await player(page);
  expect(start.z).toBeGreaterThan(11);
  expect(start.doorOpen).toBe(false);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await player(page)).z, { timeout: 15_000 }).toBeLessThan(5);
  await page.keyboard.up('KeyW');
  const inside = await player(page);
  expect(inside.y - start.y).toBeGreaterThan(0.25); // two steps higher than the pavement
  await expect.poll(async () => (await player(page)).doorOpen).toBe(false);
});

test('every department: open it, take one, pay for all', async ({ page }) => {
  await enter(page);
  // place, door to open first (none for the open counters)
  const L = Math.PI / 2;
  const stops: Array<[[number, number, number, number], string | null]> = [
    [[3.0, 4.35, -L, 0.02], 'sut-door-'],
    [[-4.95, -0.4, L, 0.0], 'sir-door-'],
    [[-4.95, -5.4, L, 0.0], 'osma-door-'],
    [[-0.55, -0.7, -L, -0.85], 'marinad-lid-'],
    [[-0.55, -4.2, -L, -0.85], 'yarimtayyor-lid-'],
    [[-2.75, -0.6, L, -0.5], null],
    [[-2.75, -5.6, L, -0.78], null]
  ];
  let n = 0;
  for (const [at, door] of stops) {
    await pose(page, at);
    await page.waitForTimeout(300); // the aim is read 20 times a second
    if (door) {
      await expect.poll(async () => (await hovered(page)).door, { message: door }).toContain(door);
      await page.keyboard.press('KeyE');
    }
    await expect.poll(async () => (await hovered(page)).item, { timeout: 8000, message: String(at) }).not.toBeNull();
    await page.keyboard.press('KeyE');
    await expect(page.locator('#cart-badge')).toHaveText(String(++n));
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/e2e-arava.png' });
  await page.locator('#cart-open-btn').click();
  await page.locator('#cart-go-checkout-btn').click();
  await page.locator('#checkout-pay-btn').click({ timeout: 20_000 });
  await expect(page.locator('#modal-backdrop')).toContainText(/OKA-\d{4}-\d{6}/);
});

test('nothing can be reached past the edge of a closed door', async ({ page }) => {
  await enter(page);
  for (let z = -4.4; z < -1.2; z += 0.06) {
    await pose(page, [3.3, z, -Math.PI / 2, 0]);
    await page.waitForTimeout(90);
    expect((await hovered(page)).item, `z ${z.toFixed(2)}`).toBeNull();
  }
  await pose(page, [1.75, -3.7, 0.75, -0.55]); // the seam of the two freezer lids
  await expect.poll(async () => (await hovered(page)).door).toContain('yarimtayyor-lid-');
});

test('phone: every button is on the screen, and Kassaga walks to the till', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await enter(page);
  await pose(page, [-2.75, -5.6, Math.PI / 2, -0.78]);
  await expect.poll(async () => (await hovered(page)).item).not.toBeNull();
  await page.locator('.touch-pick-btn').tap();
  await expect(page.locator('#cart-badge')).toHaveText('1');
  for (const id of ['#guide-kassa-btn', '#quality-toggle-btn', '#mute-btn', '#cart-open-btn']) {
    const box = (await page.locator(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(360);
  }
  await page.locator('#guide-kassa-btn').tap();
  await expect(page.locator('#checkout-enter-btn')).toBeVisible({ timeout: 25_000 });
  await page.screenshot({ path: 'test-results/e2e-telefon.png' });
  await context.close();
});

test('a still camera gives a still picture', async ({ page }) => {
  await enter(page);
  await pose(page, FRIDGE);
  await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
  await page.waitForTimeout(2000);
  const first = await page.screenshot();
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(150);
    expect((await page.screenshot()).equals(first)).toBe(true);
  }
});

test('a failed download shows a retry button that works', async ({ page }) => {
  let block = true;
  await page.route('**/shop.json', (r) => (block ? r.abort() : r.continue()));
  await page.goto('/?test');
  const retry = page.getByRole('button', { name: 'Qayta urinish' });
  await expect(retry).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#start-btn')).toBeDisabled();
  block = false;
  await retry.click();
  await expect(page.locator('#start-btn')).toBeEnabled({ timeout: 60_000 });
});
