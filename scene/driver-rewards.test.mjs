import { expect, test } from "bun:test";
import { driverReward } from "../deck/driver-rewards.js";

test("each permanent number has one licence and plate finish across tier boundaries", () => {
  for (const [first, last, label, tier] of [
    [1, 100, "Original 100", "original"],
    [101, 1000, "Founding Driver", "founder"],
    [1001, 10000, "Early Adopter", "early"],
    [10001, 100000, "Resident", "resident"],
  ]) {
    for (const number of [first, last]) {
      expect(driverReward(number)).toMatchObject({ tier, label, serial: String(number).padStart(4, "0") });
    }
  }
  expect(driverReward(42).serial).toBe("0042");
  expect(driverReward(10001).serial).toBe("10001");
  expect(new Set([1, 101, 1001, 10001].map(n => driverReward(n).background)).size).toBe(4);
});

test("missing or invalid numbers keep stock plates", () => {
  for (const value of [undefined, null, "1", 0, -1, 1.2, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(driverReward(value)).toBeNull();
  }
});
