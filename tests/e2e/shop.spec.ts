import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';

const FRIDGE: [number, number, number, number] = [3.1, -3.12, -Math.PI / 2, 0];

async function enter(page: Page) {
  await page.goto('/?test');
  const upright = page.locator('#rotate-skip-btn');
  if (await page.evaluate(() => matchMedia('(orientation: portrait) and (pointer: coarse)').matches)) await upright.click();
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await page.waitForFunction(() => window.__shopTest);
}
const pose = (page: Page, p: [number, number, number, number]) =>
  page.evaluate((a) => window.__shopTest!.setPose(...a), p);
const hovered = (page: Page) => page.evaluate(() => window.__shopTest!.hovered());

const player = (page: Page) => page.evaluate(() => window.__shopTest!.player());

async function takeOne(page: Page) {
  await pose(page, FRIDGE);
  await expect.poll(() => hovered(page)).toEqual({ item: null, door: 'kolbasa-door-8' });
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
  await page.waitForTimeout(400); // the title camera stands higher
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

test('after closing time the door stays shut, but lets out whoever is still inside', async ({ page }) => {
  await page.goto('/?test&soat=23:30');
  await expect(page.locator('.title-hours')).toContainText('Yopiq');
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await page.waitForFunction(() => window.__shopTest);
  await page.waitForTimeout(400);
  await page.keyboard.down('KeyW');
  await expect(page.locator('.toast-container')).toContainText('Ertaga 08:00 da ochiladi', { timeout: 15_000 });
  await page.waitForTimeout(2500);
  await page.keyboard.up('KeyW');
  const outside = await player(page);
  expect(outside.z).toBeGreaterThan(8.5);
  expect(outside.doorOpen).toBe(false);
  await pose(page, [0.85, 6.6, Math.PI, 0]);
  await expect.poll(async () => (await player(page)).doorOpen).toBe(true);
});

test('streets: the list of places leads to the park, and the map ends with a word', async ({ page }) => {
  test.setTimeout(90_000);
  await enter(page);
  await page.locator('#city-btn').click();
  await expect(page.locator('#city-panel li')).toHaveCount(14);
  await page.screenshot({ path: 'test-results/e2e-xarita.png' });
  await page.locator('#city-panel button', { hasText: "Bog' va favvora" }).click();
  await expect(page.locator('#city-panel')).toHaveCount(0);
  await expect
    .poll(async () => ((p) => Math.hypot(p.x + 39, p.z - 43))(await player(page)), { timeout: 60_000 })
    .toBeLessThan(1.2);
  await pose(page, [-146, 14, Math.PI / 2, 0]);
  await page.keyboard.down('KeyW');
  await expect(page.locator('.toast-container')).toContainText('Xarita shu yerda tugaydi', { timeout: 15_000 });
  await page.waitForTimeout(1000);
  await page.keyboard.up('KeyW');
  expect((await player(page)).x).toBeGreaterThan(-150);
});

test('jump: the space bar lifts the shopper for a moment, and muting silences the street', async ({ page }) => {
  await enter(page);
  await pose(page, [10.3, 18.6, -2.2, 0]);
  await page.waitForTimeout(800);
  const ground = (await player(page)).y;
  await page.keyboard.press('Space');
  await expect.poll(async () => (await player(page)).y, { intervals: [60] }).toBeGreaterThan(ground + 0.3);
  await expect.poll(async () => Math.abs((await player(page)).y - ground), { timeout: 3000 }).toBeLessThan(0.03);
  const level = () => page.evaluate(() => window.__shopTest!.sound());
  expect(await level()).toBeGreaterThan(0.001);
  await page.locator('[title="Ovozni o\'chirish"]').click();
  await page.waitForTimeout(500);
  expect(await level()).toBeLessThan(0.001);
});

test('every department: open it, take one, pay for all', async ({ page }) => {
  await enter(page);
  // place, door to open first (none for the open counters)
  const L = Math.PI / 2;
  const stops: Array<[[number, number, number, number], string | null]> = [
    [[3.0, 4.35, -L, -0.02], 'sut-door-'],
    [[-4.95, -0.4, L, -0.045], 'sir-door-'],
    [[-4.95, -6.3, L, 0.0], 'osma-door-'],
    [[-0.55, -0.4, -L, -0.85], 'marinad-lid-'],
    [[-0.55, -3.75, -L, -0.85], 'yarimtayyor-lid-'],
    [[-2.75, -0.6, L, -0.5], null],
    [[-2.75, -5.6, L, -0.78], null],
    [[-2.4, 1.7, Math.PI, -0.85], null],
    [[0.3, -5.95, 0, -0.45], null]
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
  await expect(page.locator('#mini-cart')).toContainText((await page.locator('#cart-total-pill').textContent())!);
  await expect(page.locator('.mini-row')).toHaveCount(5);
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
  for (const id of ['#guide-kassa-btn', '#settings-btn', '#mute-btn', '#cart-open-btn']) {
    const box = (await page.locator(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(360);
  }
  await page.locator('#guide-kassa-btn').tap();
  await expect(page.locator('#checkout-enter-btn')).toBeVisible({ timeout: 25_000 });
  await page.screenshot({ path: 'test-results/e2e-telefon.png' });
  await context.close();
});

test('a phone held upright is asked to turn, and the request goes away by itself', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/?test');
  await expect(page.locator('#rotate-overlay')).toBeVisible();
  await expect(page.locator('#rotate-overlay')).toContainText('90°');
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#rotate-overlay')).toHaveCount(0);
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await page.waitForFunction(() => window.__shopTest);
  for (const id of ['#online-btn', '#mute-btn', '#cart-open-btn']) {
    const box = (await page.locator(id).boundingBox())!;
    expect(box.x, id).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, id).toBeLessThanOrEqual(844);
  }
  await pose(page, [-2.75, -5.6, Math.PI / 2, -0.78]);
  await expect.poll(async () => (await hovered(page)).item).not.toBeNull();
  await page.locator('.touch-pick-btn').tap();
  const list = (await page.locator('#mini-cart').boundingBox())!;
  for (const id of ['#cart-open-btn', '.touch-pick-btn', '.touch-jump-btn', '#guide-kassa-btn']) {
    const box = (await page.locator(id).boundingBox())!;
    const apart = box.y + box.height <= list.y || box.y >= list.y + list.height || box.x + box.width <= list.x;
    expect(apart, `${id} is not under the small cart`).toBe(true);
  }
  await page.waitForTimeout(2600);
  await page.screenshot({ path: 'test-results/e2e-yotiq.png' });
  await context.close();
});

test('two visitors are counted and see each other', async ({ page, browser }) => {
  await enter(page);
  await pose(page, [0.85, 6.5, 0, -0.05]);
  await expect(page.locator('#online-btn')).toContainText('1');
  const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const other = await context.newPage();
  await enter(other);
  await pose(other, [1.9, 3.2, Math.PI, 0]);
  await expect(page.locator('#online-btn')).toContainText('2');
  await expect
    .poll(() => page.evaluate(() => window.__shopTest!.scene.getObjectByName('Shoppers')!
          .children.filter((c) => c.name !== 'ism').map((c) => Math.round(c.position.x * 10))))
    .toEqual([19]);
  await page.locator('#online-btn').click();
  await expect(page.locator('#online-panel')).toContainText('2 kishi');
  await expect(page.locator('.map-other')).toHaveCount(1);
  expect((await page.locator('#online-panel').boundingBox())!.height).toBeGreaterThan(300);
  await page.screenshot({ path: 'test-results/e2e-onlayn.png' });
  await context.close();
  await expect(page.locator('#online-btn')).toContainText('1');
});

test('admin: a photo becomes a product that can be bought', async ({ page }) => {
  const photo = await sharp({ create: { width: 600, height: 700, channels: 3, background: '#dcd8d0' } })
    .composite([{ input: await sharp({ create: { width: 260, height: 420, channels: 3, background: '#1d5fa8' } }).png().toBuffer(), left: 170, top: 140 }])
    .jpeg()
    .toBuffer();
  await page.goto('/admin.html');
  await page.locator('#admin-file').setInputFiles({ name: 'choy.jpg', mimeType: 'image/jpeg', buffer: photo });
  await expect(page.locator('[role=radio][aria-checked=true]')).toContainText('Quti');
  await page.locator('#admin-name').fill('Sinov choy');
  await page.locator('#admin-price').fill('25 000');
  await page.locator('#admin-save').click();
  await expect(page.locator('#admin-message')).toContainText('Sinov choy');

  await enter(page);
  await pose(page, [0.33, 3.4, 0, -0.5]);
  await expect.poll(async () => (await hovered(page)).item).toBe('Sinov choy');
  await page.keyboard.press('KeyE');
  await expect(page.locator('#cart-badge')).toHaveText('1');
  await page.screenshot({ path: 'test-results/e2e-stend.png' });

  await page.goto('/admin.html');
  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: "O'chirish" }).click();
  await expect(page.locator('.list li')).toHaveCount(0);
});

test('admin: other sites and broken data are refused', async ({ request }) => {
  const url = '/api/admin/products';
  expect((await request.post(url, { data: '{}', headers: { Origin: 'https://example.com' } })).status()).toBe(403);
  expect((await request.post(url, { data: '{}', headers: { 'X-Forwarded-For': '203.0.113.5' } })).status()).toBe(403);
  expect((await request.post(url, { data: '{"name":"x"}' })).status()).toBe(400);
  expect((await request.post('/api/online/pose', { data: '{"key":"x","x":1,"z":1,"yaw":0}' })).status()).toBe(403);
});

test('a still camera gives a still picture', async ({ page }) => {
  await enter(page);
  await pose(page, FRIDGE);
  await page.addStyleTag({ content: '#ui-root{visibility:hidden!important}' });
  await page.waitForTimeout(2000);
  const shot = async () => sharp(await page.screenshot()).removeAlpha().raw().toBuffer();
  const first = await shot();
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(150);
    const now = await shot();
    // the graphics card may round a few pixels the other way: one step of 255, which nobody can see
    expect(now.reduce((most, v, k) => Math.max(most, Math.abs(v - first[k])), 0)).toBeLessThanOrEqual(2);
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

test('the shopper gets into a car, drives out of the bay and gets out again', async ({ page }) => {
  await enter(page);
  const car = () => page.evaluate(() => window.__shopTest!.car());
  await pose(page, [-3.33, 14.6, Math.PI, -0.2]);
  await expect(page.locator('#car-card')).toContainText('Superkar');
  await page.keyboard.press('KeyF');
  await expect(page.locator('#speed-card')).toBeVisible();
  const z = (await car())!.z;
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await car())!.z - z, { timeout: 15_000 }).toBeGreaterThan(1.5);
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyF');
  await expect.poll(car, { timeout: 8000 }).toBeNull();
  const you = await player(page);
  expect(Math.hypot(you.x + 0.7, you.z - 17.75)).toBeLessThan(9);
  await expect(page.locator('#car-card')).toBeVisible();
});

test('at the beginning the car arrives; it can be skipped', async ({ page }) => {
  await page.goto('/?test&kirish');
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await expect(page.locator('#arrive-skip-btn')).toBeVisible();
  await expect(page.locator('#reticle')).toBeVisible({ timeout: 25_000 }); // ends by itself
  await page.waitForTimeout(300);
  const at = await player(page);
  expect(Math.hypot(at.x - 0.85, at.z - 13.3)).toBeLessThan(0.3);

  await page.reload();
  await page.locator('#start-btn').click({ timeout: 60_000 });
  await page.locator('#arrive-skip-btn').click();
  await expect(page.locator('#reticle')).toBeVisible();
});

test('settings: views, snow, volume and brightness, kept for the next visit', async ({ page }) => {
  await page.goto('/?test');
  await page.locator('#title-settings-btn').click();
  await expect(page.locator('#settings-backdrop')).toContainText('Qo\'l tormozi');
  const snow = page.locator('#set-snow');
  const was = await snow.getAttribute('aria-checked');
  await snow.click();
  await page.locator('#set-brightness').fill('1.2');
  await page.locator('#set-volume').fill('30');
  await page.getByText('Yelkadan').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#settings-backdrop')).toHaveCount(0);

  await enter(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sozlama')!))).toEqual({ snow: was !== 'true', brightness: 1.2, volume: 30, view: 'yelka' });
  expect(!!(await page.evaluate(() => window.__shopTest!.scene.getObjectByName('qor')))).toBe(was !== 'true');
  // from behind the shoulder things can still be taken
  await pose(page, [2.6, -3.12, -Math.PI / 2, 0]);
  await expect.poll(async () => (await hovered(page)).door).toContain('kolbasa-door-');
  await page.screenshot({ path: 'test-results/e2e-yelkadan.png' });
  await page.locator('#settings-btn').click();
  await page.locator('#set-reset-btn').click();
  await expect(snow).toHaveAttribute('aria-checked', was!);
  await page.locator('#settings-close-btn').click();
});

test('the name of a visitor stands above them for the others', async ({ page, browser }) => {
  await enter(page);
  await pose(page, [0.85, 6.5, 0, -0.05]);
  const context = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const other = await context.newPage();
  await other.goto('/?test');
  await other.locator('#visitor-name').fill('Aziz <b>');
  await enter(other);
  await pose(other, [1.2, 3.2, Math.PI, 0]);
  const names = () => page.evaluate(() => window.__shopTest!.scene.getObjectByName('Shoppers')!.children.filter((c) => c.name === 'ism').map((c) => c.userData.text as string));
  await expect.poll(names).toEqual(['Aziz b']);
  await page.screenshot({ path: 'test-results/e2e-ism.png' });
  await context.close();
});

test('goods sold by weight grow by half a kilo and are scanned without haste', async ({ page }) => {
  await enter(page);
  await pose(page, [-2.75, -5.6, Math.PI / 2, -0.78]);
  await expect.poll(async () => (await hovered(page)).item).not.toBeNull();
  await page.keyboard.press('KeyE');
  await page.locator('#cart-open-btn').click();
  const row = page.locator('.cart-list');
  await expect(row).toContainText('0,5 kg');
  await row.getByRole('button', { name: "Ko'paytirish" }).click();
  await expect(row).toContainText('1 kg');
});
