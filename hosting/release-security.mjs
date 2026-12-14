// this check is read-only. release credentials stay with the publishing commands.
const repo = "rami-maalouf/open-city-streets";
const workflow = ".github/workflows/security.yml";

export function requireGate(sha, runs, jobsFor) {
  // github may also return pr runs with a matching source commit.
  const [run] = runs.filter(item =>
    item.head_branch === "main" && item.head_sha === sha && item.path === workflow &&
    item.head_repository?.full_name === repo && ["push", "workflow_dispatch"].includes(item.event)
  ).sort((a, b) => b.id - a.id);
  if (!run || run.status !== "completed" || run.conclusion !== "success") {
    throw Error("No passing security workflow for " + sha + ". Check " +
      (run?.html_url || "https://github.com/" + repo + "/actions/workflows/security.yml"));
  }
  const gate = jobsFor(run).find(job => job.name === "Security gate");
  if (gate?.status !== "completed" || gate.conclusion !== "success") {
    throw Error("Security gate did not pass for " + sha);
  }
  return run.html_url;
}

function read(...cmd) {
  const child = Bun.spawnSync(cmd, { cwd: import.meta.dir, timeout: 30000 });
  if (!child.success) throw Error(cmd[0] + " failed. Check access and try again.");
  return child.stdout.toString().trim();
}

if (import.meta.main) {
  const api = path => JSON.parse(read("gh", "api", "--hostname", "github.com", "repos/" + repo + "/" + path));
  const sha = read("git", "rev-parse", "HEAD");
  if (read("git", "status", "--porcelain", "--untracked-files=normal")) {
    throw Error("Release from a clean checkout of the tested commit.");
  }
  if (api("git/ref/heads/main").object.sha !== sha) throw Error("Release the current commit on main.");
  const runs = api("actions/workflows/security.yml/runs?branch=main&head_sha=" + sha).workflow_runs;
  const url = requireGate(sha, runs, run =>
    api("actions/runs/" + run.id + "/attempts/" + run.run_attempt + "/jobs").jobs);
  console.log("Security gate passed for", sha, url);
}
