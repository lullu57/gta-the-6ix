import { test } from "bun:test";
import assert from "node:assert/strict";
import { contact, transfer } from "../deck/traffic-contact.js";

const driver = { carX: 0, carZ: 0, carHeading: 0, speed: 19, vehicle: "gt" };
const traffic = { x: 0, z: -4.05, dx: 0, dz: -1, speed: 5, style: 1 };

test("a rear end transfers speed and reports only the first contact", () => {
  const car = { ...traffic };
  const events = [];
  transfer(driver, [car], 1 / 60, (c) => events.push(c));
  assert.equal(events.length, 1);
  assert.equal(events[0][3], -1);
  assert.equal(events[0][5], -5);
  assert.ok(car.speed > 11 && car.speed < 14);
  transfer(driver, [car], 1 / 60, (c) => events.push(c));
  assert.equal(events.length, 1);
});

test("adjacent lanes, spectators, raised road and a departing car do not hit", () => {
  const fail = () => assert.fail("unexpected collision");
  for (const extra of [{ walking: true }, { spectating: true }, { roadY: 11.35 }, { roadY: 0 }, { speed: 4 }])
    transfer({ ...driver, ...extra }, [{ ...traffic }], 1 / 60, fail);
  assert.equal(contact(driver, { ...traffic, x: 2.1 }), undefined);
  assert.equal(contact(driver, { ...traffic, z: -4.5 }), undefined);
});

test("a side impact displaces a cross street driver then recentres the car", () => {
  const car = { ...traffic, dx: 1, dz: 0, z: -2.85 };
  transfer(driver, [car], 1 / 60, () => {});
  assert.ok(car.recovery.vz < -1);
  for (let i = 0; i < 600; i++) {
    car.z = -2.85;
    transfer(null, [car], 1 / 60, () => {});
    if (i === 15) assert.ok(car.z < -3.4);
  }
  assert.ok(!car.recovery);
});
