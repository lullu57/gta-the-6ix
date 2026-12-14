import { expect, test } from "bun:test";
import { requireGate } from "./release-security.mjs";

const run = {
  id: 12, head_sha: "current", head_branch: "main", event: "push",
  head_repository: { full_name: "rami-maalouf/open-city-streets" },
  path: ".github/workflows/security.yml", html_url: "https://example.invalid/12",
  status: "completed", conclusion: "success",
};
const gate = { name: "Security gate", status: "completed", conclusion: "success" };
const check = (runs, jobs = [gate]) => requireGate("current", runs, () => jobs);

test("require the exact main revision and a successful gate on the latest eligible run", () => {
  expect(check([run])).toBe(run.html_url);
  expect(check([{ ...run, event: "workflow_dispatch" }])).toBe(run.html_url);
  expect(() => check([])).toThrow();
  for (const change of [
    { head_sha: "previous" }, { head_branch: "feature" }, { event: "pull_request" },
    { path: ".github/workflows/other.yml" }, { head_repository: { full_name: "fork/example" } },
  ]) expect(() => check([{ ...run, ...change }])).toThrow();
  for (const change of [{ status: "queued" }, { conclusion: "cancelled" }, { conclusion: "failure" }]) {
    expect(() => check([run, { ...run, id: 13, ...change }])).toThrow();
  }
});

test("missing, renamed and skipped gate jobs cannot authorize publishing", () => {
  expect(() => check([run], [])).toThrow();
  for (const change of [{ name: "other" }, { conclusion: "skipped" }, { conclusion: "failure" }]) {
    expect(() => check([run], [{ ...gate, ...change }])).toThrow();
  }
});
