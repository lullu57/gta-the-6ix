// Run with Bun, passing a baseline checkout directory as the first argument.
import { resolve } from "node:path";
import assert from "node:assert/strict";
import district from "../deck/district.json";
import * as current from "../deck/routes.js";
const base = await import(resolve(process.argv[2], "deck/routes.js"));
const variants = [base, current];
const runs = variants.map(({ makeCourses }) => makeCourses(district.roads));
const stops = runs[0].courses.flatMap(({ route }) =>
  route.points.length > 1 && route.points[0] !== route.points.at(-1)
    ? [[route.points[0], route.points.at(-1)]] : [],
);
const plan = i => stops.map(pair => runs[i].directions(...pair));
const init = i => variants[i].makeCourses(district.roads).courses.map(c => c.route);
for (const task of [plan, init]) {
  assert.deepEqual(task(0).map(r => r?.points), task(1).map(r => r?.points));
  const times = [[], []];
  for (let j = 0; j < 26; j++) {
    for (const i of j % 2 ? [0,1] : [1,0]) {
      const start = performance.now();
      task(i);
      if (j >= 5) times[i].push(performance.now() - start);
    }
  }
  const [before, after] = times.map(t => t.sort((a,b) => a-b)[10]);
  console.log(task.name, { before, after, speedup: before / after });
}
