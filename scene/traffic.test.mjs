import { test, expect } from "bun:test";
import * as T from "../deck/three.js";
import { demand, intersections, roadNetwork, trafficFlow } from "../deck/traffic-flow.js";
import { createProps } from "../deck/props.js";
import survey from "../deck/traffic.json";
import district from "../deck/district.json";

const oneWay = {
  name: "Queen Street West",
  one: true,
  width: 10.8,
  points: [
    [0, 500],
    [0, -500],
  ],
};
const focus = { x: 0, z: 0, spectating: true };
const lane = () => trafficFlow([oneWay], [], [], 1);
const crossing = (x, z, dx, dz) => ({ x, y: 5.82, z, dx, dz });

test("traffic varies by reported hourly volumes, survey age and time of day", () => {
  const high = demand([[0, 0, 2026, 950, 2100, 1250]]);
  const old = demand([[0, 0, 2010, 950, 2100, 1250]]);
  expect(high(0, 0, 8.25)).toBeGreaterThan(high(0, 0, 17));
  expect(high(0, 0, 8.25)).toBeGreaterThan(old(0, 0, 8.25));
  expect(high(0, 0, 17)).toBeGreaterThan(high(0, 0, 14));
  expect(high(0, 0, 14)).toBeGreaterThan(high(0, 0, 1));
  expect(high(2000, 0, 12)).toBe(1);
  expect(survey.sites.length).toBeGreaterThan(500);
  const local = demand(survey.sites);
  expect(local(21.745, -268.604, 15)).toBeGreaterThan(local(21.745, -268.604, 3));
});

test("one-way and two-way vehicles follow their right hand lanes", () => {
  const east = lane().update(focus, 0)[0];
  expect(east.x).toBeCloseTo(3.6, 3);
  expect(east.dz).toBe(-1);
  const both = trafficFlow([{ ...oneWay, one: false, width: 14.4 }], [], [], 18);
  const fleet = both.update(focus, 0);
  expect(new Set(fleet.map((c) => c.dz)).size).toBe(2);
  for (const car of fleet) expect(car.x * car.dz).toBeCloseTo(-5.4, 3);
});

test("cross traffic shares signal phases, including amber and all-red clearance", () => {
  const heads = [crossing(0, 10, 0, -1), crossing(0, -10, 0, 1), crossing(10, 0, -1, 0)];
  const { junctions } = roadNetwork([
    {
      ...oneWay,
      points: [
        [0, 500],
        [0, 0],
        [0, -500],
      ],
    },
    {
      ...oneWay,
      name: "Yonge Street",
      points: [
        [500, 0],
        [0, 0],
        [-500, 0],
      ],
    },
  ]);
  const sim = intersections(junctions, heads);
  expect(heads.map((h) => h.color)).toEqual(["red", "red", "green"]);
  expect(sim.signal(4, 30, 0, -1)).toBeCloseTo(17.77, 2);
  expect(sim.signal(4, 3, 0, -1)).toBe(Infinity);
  expect(sim.signal(20, 30, 0, -1)).toBe(Infinity);
  sim.step(19);
  expect(heads[2].color).toBe("amber");
  sim.step(22);
  expect(heads.map((h) => h.color)).toEqual(["red", "red", "red"]);
  sim.step(24);
  expect(heads.map((h) => h.color)).toEqual(["green", "green", "red"]);
  expect(sim.signal(4, 30, 0, -1)).toBe(Infinity);
});

function signalScene(poles) {
  const scene = new T.Scene();
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({
    getContext: () => ({ fillRect() {}, strokeRect() {}, fillText() {} }),
  }) };
  try {
    return { scene, props: createProps(scene, { props: poles, buildings: [] }) };
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

test("toronto has one breakable assembly per signal site and no duplicate solid poles", () => {
  const poles = district.props.filter(p => p.kind === "signal");
  const { props } = signalScene(poles);
  const { heads } = props.signals;
  const fixed = new Set(district.obstacles.map(([x, z]) => [x, z].join()));
  expect(poles.length).toBeGreaterThan(800);
  expect(poles.every(p => !fixed.has([p.x, p.z].join()))).toBeTrue();
  expect(heads.length).toBe(poles.length + poles.filter(p => p.detailed).length);
  expect(heads.every(h => h.y > 4 && h.y < 6 && Math.abs(Math.hypot(h.dx, h.dz) - 1) < 1e-6)).toBeTrue();
  expect(heads.some(h => Math.hypot(h.x - 21.745, h.z + 268.604) < 85)).toBeTrue();
});

test("a signal takes both heads and its sign down, releases traffic and resets independently", () => {
  const pole = { kind: "signal", sign: "bremner", x: 0, z: 0, angle: 0 };
  const { props, scene } = signalScene([{ ...pole, detailed: true }, { ...pole, x: 40 }]);
  const { heads } = props.signals;
  const lights = intersections(roadNetwork([]).junctions, heads);
  lights.step(22);
  const stop = () => lights.signal(-6.6, 20, 0, -1);
  const matrix = (name, index = 0) => {
    const m = new T.Matrix4();
    scene.getObjectByName(name).getMatrixAt(index, m);
    return m;
  };
  const mast = () => matrix("street-twin-signal");
  const sign = () => matrix("street-name-bremner");
  const other = matrix("street-name-bremner", 1);
  const before = mast();
  expect(stop()).toBeLessThan(20);
  const hit = "0,0,-16,0,1";
  expect(props.sync(hit)).toBe(1);
  expect(props.sync(hit)).toBe(0);
  expect(heads.map(h => h.disabled)).toEqual([true, true, false]);
  expect(stop()).toBe(Infinity);
  expect(lights.signal(33.4, 20, 0, -1)).toBeLessThan(20);
  props.update(pole, 0.1);
  expect(mast()).not.toEqual(before);
  expect(sign()).toEqual(mast());
  expect(matrix("street-name-bremner", 1)).toEqual(other);
  for (let frame = 0; frame < 720 && props.active; frame++) props.update(pole, 1 / 60);
  expect(props.active).toBe(0);
  expect(sign()).toEqual(mast());
  const tip = new T.Vector3(-6.6, 6.25, 0.31).applyMatrix4(mast());
  expect(tip.y).toBeGreaterThan(0);
  expect(tip.y).toBeLessThan(1);
  props.sync("");
  expect(mast()).toEqual(before);
  expect(sign()).toEqual(before);
  expect(heads.every(h => !h.disabled)).toBeTrue();
  expect(stop()).toBeLessThan(20);
});

test("traffic in the curb lane waits behind opening streetcar doors, then continues", () => {
  const sim = lane(),
    car = sim.update(focus, 0)[0];
  const tram = { x: 0, z: car.z - 29, dx: 0, dz: -1, speed: 0, radius: 1.42, doors: 0.4 };
  for (let i = 0; i < 400; i++) sim.update(focus, 1 / 30, null, 15, [], [tram]);
  expect(car.speed).toBeLessThan(0.1);
  expect(car.z - tram.z).toBeGreaterThanOrEqual(5);
  expect(car.braking).toBe(true);
  tram.doors = 0;
  for (let i = 0; i < 145; i++) sim.update(focus, 1 / 30, null, 15, [], [tram]);
  expect(car.z).toBeLessThan(tram.z - 2);
  expect(car.speed).toBeGreaterThan(4);
});

test("traffic stops for a pedestrian, the player's car and streetcars crossing the lane", () => {
  for (const kind of ["walker", "player", "tram"]) {
    const sim = lane(),
      car = sim.update(focus, 0)[0];
    const { x } = car,
      z = car.z - 22;
    const tram = { x, z, dx: 1, dz: 0, radius: 1.42 };
    const driver = { x, z, carX: x, carZ: z, carHeading: 0, speed: 0 };
    for (let i = 0; i < 350; i++)
      sim.update(
        kind === "player" ? driver : focus,
        1 / 30,
        null,
        15,
        kind === "walker" ? [{ x, z }] : [],
        kind === "tram" ? [tram] : [],
      );
    expect(car.z - z).toBeGreaterThan(3);
    expect(car.speed).toBeLessThan(0.1);
  }
});

test("local traffic stays bounded and active across Toronto and resets on distant jumps", () => {
  const flow = trafficFlow(district.roads, survey.sites);
  for (const [x, z] of [
    [21.745, -268.604],
    [-1696, -871],
    [-1119, -2557],
    [-2200, 439],
  ]) {
    const pose = { x, z, spectating: true };
    const fleet = flow.update(pose, 0);
    const start = fleet.map((c) => [c.x, c.z]);
    expect(fleet.length).toBeGreaterThan(4);
    expect(fleet.length).toBeLessThanOrEqual(32);
    expect(start.every(([a, b]) => Math.hypot(x - a, z - b) < 246)).toBe(true);
    for (let i = 0; i < 120; i++) flow.update(pose, 1 / 30);
    expect(flow.obstacles.length).toBe(fleet.length * 2);
    expect(fleet.some((c, i) => start[i] && Math.hypot(c.x - start[i][0], c.z - start[i][1]) > 18)).toBe(
      true,
    );
  }
});

test("a one-way street with streetcar rails in the curb lane uses the opposite lane", () => {
  const services = [
    {
      points: [
        [3.6, 500],
        [3.6, -500],
      ],
    },
  ];
  const traffic = trafficFlow([oneWay], [], [], 1, services);
  const car = traffic.update(focus, 0)[0];
  expect(car.x).toBeCloseTo(-3.6, 2);
  expect(car.dz).toBeCloseTo(-1, 2);
});

test("a driver yields before a turning streetcar reaches a crossing, then clears it", () => {
  const sim = lane(),
    car = sim.update(focus, 0)[0];
  const crossingZ = car.z - 26;
  // initially the streetcar and driver are parallel. the track bends into the lane.
  const tram = {
    x: car.x - 14,
    z: crossingZ + 6,
    dx: 0,
    dz: -1,
    speed: 6,
    front: true,
    sample(s) {
      const d = s - 15.1;
      return { x: this.x + Math.max(0, d - 6), z: this.z - Math.min(d, 6) };
    },
  };
  for (let i = 0; i < 210; i++) sim.update(focus, 1 / 30, null, 15, [], [tram]);
  expect(car.z - crossingZ).toBeCloseTo(8.5, 1);
  expect(car.speed).toBeLessThan(0.1);
  for (let i = 0; i < 130; i++) sim.update(focus, 1 / 30);
  expect(car.z).toBeLessThan(crossingZ);
});
