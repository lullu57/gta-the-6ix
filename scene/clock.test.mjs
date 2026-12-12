import { expect, test } from "bun:test";
import { simulationTime, timeText, torontoHour } from "../deck/clock.js";
test("the game clock runs for 24 minutes and wraps at midnight", () => {
  const cycle = { hour: 23.5, mode: "cycle" };
  expect(simulationTime(cycle, 30000)).toBe(0);
  expect(simulationTime(cycle, 1440000)).toBe(23.5);
  expect(timeText(simulationTime({ hour: 5.75, mode: "fixed" }, 40000))).toBe("05:45");
  expect(timeText(-1 / 60)).toBe("23:59");
});
test("the Toronto clock follows daylight saving regardless of the player's timezone", () => {
  expect(torontoHour(new Date("2026-06-14T04:00:00Z"))).toBe(0);
  expect(simulationTime({ mode: "local" }, 0, new Date("2026-12-14T04:00:00Z"))).toBe(23);
});
