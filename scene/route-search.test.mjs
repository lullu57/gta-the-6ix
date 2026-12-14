import { test, expect } from "bun:test";
import { streetGraph } from "../deck/routes.js";

test("route search respects one-way streets and disconnected endpoints", () => {
  const plan = streetGraph([
    { points: [[0, 0], [10, 0]], name: "East", one: true },
    { points: [[10, 0], [5, 5], [0, 0]], name: "West", one: true },
    { points: [[150, 0], [160, 0]], name: "Island" },
  ]);
  expect(plan([0, 0], [10, 0]).length).toBe(10);
  expect(plan([10, 0], [0, 0]).points).toEqual([[10, 0], [5, 5], [0, 0]]);
  expect(plan([0, 0], [160, 0])).toBeNull();
  expect(plan([160, 0], [2000, 0])).toBeNull();
  expect(plan([150, 0], [2000, 0]).length).toBe(10);
});

test("nearest ties at cell boundaries retain insertion order", () => {
  const plan = streetGraph([{ points: [[65, 0], [63, 0], [53, 0]], name: "Road" }]);
  expect(plan([64, 0], [53, 0]).length).toBe(12);
  expect(streetGraph([])([1, 2], [3, 4])).toBeNull();
});

test("only identical endpoints join roads inside one snap cell", () => {
  const plan = streetGraph([
    { points: [[0, 0], [0, 10]], name: "North" },
    { points: [[0, 10], [10, 10]], name: "Cross" },
    { points: [[0, 10.001], [0, 20]], name: "Unconnected" },
  ]);
  expect(plan([0, 0], [10, 10]).points).toEqual([[0, 0], [0, 10], [10, 10]]);
  expect(plan([0, 0], [0, 20])).toBeNull();
});
