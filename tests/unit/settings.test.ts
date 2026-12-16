import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript of the server
import { cleanName } from '../../server/online.mjs';
import { isWinter } from '../../src/core/season';
import { readSettings } from '../../src/core/settings';
import { buildStoreLayoutData } from '../../src/r3f/StoreLayoutData';
import type { ShopData } from '../../src/scene/assets';
import { onRoad } from '../../src/world/city';

const shop = JSON.parse(fs.readFileSync('public/assets/shop.json', 'utf8')) as ShopData;

describe('settings', () => {
  it('snow follows the calendar until somebody chooses', () => {
    expect(isWinter('', new Date('2026-12-16T09:00:00Z'))).toBe(true);
    expect(isWinter('', new Date('2026-06-16T09:00:00Z'))).toBe(false);
    expect(isWinter('?fasl=yoz', new Date('2026-12-16T09:00:00Z'))).toBe(false);
    expect(isWinter('?fasl=qish', new Date('2026-06-16T09:00:00Z'))).toBe(true);
    expect(readSettings({}, true).snow).toBe(true);
    expect(readSettings({ snow: false }, true).snow).toBe(false);
  });
  it('broken values do no harm', () => {
    expect(readSettings({ view: 'x', volume: 900, sensitivity: 'a', brightness: -3 }, false)).toEqual({
      view: 'koz',
      snow: false,
      volume: 100,
      sensitivity: 1,
      brightness: 0.7
    });
    expect(readSettings(null, false).volume).toBe(80);
  });
  it('names are cleaned', () => {
    expect(cleanName('  Aziz <b>\n')).toBe('Aziz b');
    expect(cleanName("O'ktam")).toBe("O'ktam");
    expect(cleanName('a'.repeat(40))).toHaveLength(16);
    expect(cleanName(42)).toBe('');
  });
});

describe('driving', () => {
  const start = () => {
    const { garage, collision } = buildStoreLayoutData([], shop);
    const car = garage.cars[0];
    garage.enter(car);
    return { garage, collision, car };
  };
  const pedals = (gas: number, wheel = 0) => ({ gas, wheel, handbrake: false });

  it('never goes through houses, posts or other cars, whatever the driver does', () => {
    const { garage, collision, car } = start();
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let [gas, wheel, far] = [-1, 0, 0];
    for (let i = 0; i < 60 * 300; i++) {
      if (i % 50 === 49) [gas, wheel] = [random() < 0.72 ? 1 : -1, random() < 0.4 ? 0 : random() * 2 - 1];
      garage.drive(1 / 60, pedals(gas, wheel), []);
      far = Math.max(far, Math.hypot(car.x - car.home.x, car.z - car.home.z));
      expect(Number.isFinite(car.x + car.z + car.yaw)).toBe(true);
      const at = collision.resolve(car.x, car.z, 0.5);
      expect(Math.hypot(at.x - car.x, at.z - car.z)).toBeLessThan(0.25);
      // the square before the shop belongs to the people
      expect(car.x > -13 && car.x < 10 && car.z < 14.7).toBe(false);
    }
    expect(far).toBeGreaterThan(15);
  });

  it('brakes for people', () => {
    const { garage, car } = start();
    Object.assign(car, { x: -30, z: 22.1, yaw: 0, v: 0 });
    const person = { x: 5, z: 22.1 };
    for (let i = 0; i < 60 * 12; i++) garage.drive(1 / 60, pedals(1), [person]);
    expect(person.x - car.x - car.size.length / 2).toBeGreaterThan(0.4);
    expect(car.x).toBeGreaterThan(-10);
  });

  it('the driver gets out on free ground, and the traffic knows about a car left on the road', () => {
    const { garage, collision, car } = start();
    Object.assign(car, { x: -30, z: 22.1, yaw: 0, v: 0 });
    const at = garage.leave()!;
    expect(collision.free(at.x, at.z, 0.34)).toBe(true);
    expect(garage.driving).toBeNull();
    expect(garage.onStreet().length).toBeGreaterThan(4);
    expect(garage.onStreet().every((p) => onRoad(p.x, p.z))).toBe(true);
    garage.tow({ x: 60, z: 60 });
    expect(car.x).toBe(car.home.x);
    expect(garage.onStreet()).toEqual([]);
  });
});
