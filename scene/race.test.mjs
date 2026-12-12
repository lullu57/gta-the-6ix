import { test, expect } from "bun:test";
import { streetGraph, makeCourses, distance, start, eaton } from "../deck/routes.js";
import { sprint, clock } from "../deck/sprint.js";
import district from "../deck/district.json";

const { courses, directions } = makeCourses(district.roads);
const [mall, harbour, loop] = courses;
const drive = (ticks, x, speed = 10, heading = 0) => ({ ticks, x, z: 0, speed, heading });
const straight = {
  id: "test",
  route: streetGraph([
    {
      name: "Test Street",
      points: [
        [0, 0],
        [210, 0],
      ],
    },
  ])([0, 0], [210, 0]),
};

test("all three events follow the current road network from Bremner", () => {
  expect(courses.map((c) => c.route.gates.length)).toEqual([26, 4, 58]);
  for (const { route } of courses) {
    expect(distance(route.at(0), start)).toBeLessThan(6);
    expect(route.gates.at(-1)).toBe(route.length);
    for (const m of route.gates) {
      const nearest = route.closest(route.at(m), m - 10, m + 10);
      expect(nearest.d).toBeLessThan(0.001);
      expect(nearest.along).toBeCloseTo(m, 3);
    }
  }
  expect(distance(mall.route.at(Infinity), eaton)).toBeLessThan(8);
  expect(mall.route.turns.map((t) => t.name)).toEqual(["Lower Simcoe St", "Front St W", "Yonge St"]);
  expect(harbour.route.turns.map((t) => t.name)).toEqual(["Rees St", "Queens Quay W"]);
  expect(loop.route.at(0)).toEqual(loop.route.at(Infinity));
  expect(loop.route.length).toBeGreaterThan(5500);
  expect(loop.route.turns.slice(-3).map((t) => t.name)).toEqual([
    "Blue Jays Way",
    "Navy Wharf Ct",
    "Bremner Blvd",
  ]);
});

test("the expanded districts have routes to and from Bremner, including one-way streets", () => {
  for (const point of [
    [-1118.77, -2557.4], // trinity at mill
    [-1568.6, 854.67], // augusta in kensington
    [-3020.84, 183.1], // royal ontario museum
    [-2508.92, 36], // legislature
    [-2200.4, 439.2], // st george at the university
    [-897.44, -1640.67], // st lawrence market
    [-2699.94, 1633.2], // bathurst at bloor
  ]) {
    for (const [from, to] of [
      [start, point],
      [point, start],
    ]) {
      const route = directions(from, to);
      expect(distance(route.at(0), from)).toBeLessThan(6);
      expect(distance(route.at(Infinity), to)).toBeLessThan(6);
      expect(route.length).toBeGreaterThan(1800);
    }
  }
});

test("a one-way requires the longer return trip and isolated streets give no route", () => {
  const a = [0, 0],
    b = [40, 0],
    c = [40, 40],
    d = [90, 90],
    e = [180, 90];
  const directions = streetGraph([
    { name: "One", points: [a, b], one: true },
    { name: "Side", points: [b, c, a] },
    { name: "Other", points: [d, e] },
  ]);
  expect(directions(a, b).length).toBe(40);
  expect(directions(b, a).length).toBeGreaterThan(96);
  expect(directions(a, d)).toBeNull();
  expect(directions(b, b)).toBeNull();
});

test("time includes stops, gates must be taken in order and walking cannot finish", () => {
  const trial = sprint(straight);
  trial.update(drive(860, 0, 0));
  expect(trial.phase).toBe("ready");
  trial.update(drive(1000, 0));
  trial.update(drive(1050, 210));
  expect(trial.passed).toBe(0);
  trial.update(drive(1200, 95));
  trial.update({ ...drive(1350, 210), walking: true });
  expect(trial.phase).toBe("racing");
  trial.update(drive(1499, 210));
  expect(trial.phase).toBe("complete");
  expect(trial.record).toBeTrue();
  expect(clock(trial.elapsed)).toBe("0:08.31");
  trial.update(drive(2010, 205));
  expect(trial.elapsed).toBe(499);
  const retry = sprint(straight, trial.best);
  retry.update(drive(0, 0));
  retry.update(drive(100, 45));
  expect(retry.ghost()[0]).toBeCloseTo(210 + (95 - 210) / 3);
  retry.update(drive(220, 95));
  retry.update(drive(555, 210));
  expect(retry.record).toBeFalse();
  expect(retry.best).toBe(trial.best);
});

test("ghost takes the short turn across the heading wrap and vanishes at the end", () => {
  const trial = sprint(straight, {
    ticks: 60,
    frames: [
      [0, 0, 0, 3.11],
      [60, 10, 20, -3.11],
    ],
  });
  expect(trial.ghost()).toBeNull();
  trial.update(drive(0, 0));
  trial.update(drive(30, 5));
  const [x, z, h] = trial.ghost();
  expect(x).toBe(5);
  expect(z).toBe(10);
  expect(h).toBeCloseTo(Math.PI, 5);
  trial.update(drive(61, 10));
  expect(trial.ghost()).toBeNull();
  expect(clock(3600)).toBe("1:00.00");
});

test("the pace car supplies split times and never overwrites a player's record", () => {
  const pace = {
    ticks: 500,
    splits: [240, 500],
    frames: [
      [0, 0, 0, 0],
      [500, 210, 0, 0],
    ],
  };
  const trial = sprint(straight, null, pace);
  trial.update(drive(0, 0));
  trial.update(drive(235, 95));
  expect(trial.delta).toBe(-5);
  expect(trial.ghost(250)).toEqual([105, 0, 0]);
  trial.update(drive(540, 210));
  expect(trial.delta).toBe(40);
  expect(trial.record).toBeTrue();
  expect(trial.best.splits).toEqual([235, 540]);
  const next = sprint(straight, trial.best, pace);
  next.update(drive(0, 0));
  next.update(drive(242, 95));
  expect(next.delta).toBe(7);
});

test("bundled pace runs still pass every gate in the racing simulation", async () => {
  const pace = await Bun.file(new URL("../deck/pace.json", import.meta.url)).json();
  for (const course of courses) {
    const reference = pace[course.id];
    const trial = sprint(course, null, reference);
    for (const [ticks, x, z, heading] of reference.frames) trial.update({ ticks, x, z, heading, speed: 10 });
    expect(trial.phase).toBe("complete");
    expect(trial.elapsed).toBe(reference.ticks);
    expect(trial.passed).toBe(course.route.gates.length);
    expect(trial.delta).toBe(0);
  }
});
