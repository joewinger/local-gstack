import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, test } from "bun:test";

const bundle = fileURLToPath(new URL("../dist/bundle", import.meta.url));
let scratch;
let cwd;
let runtime;
let state;
let env;

function run(command, args = [], extraEnv = {}) {
  const result = spawnSync(command, args, { cwd, env: { ...env, ...extraEnv }, encoding: "utf8", timeout: 15_000 });
  if (result.error) throw result.error;
  return result;
}

function success(command, args = [], extraEnv) {
  const result = run(command, args, extraEnv);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  return result.stdout.trim();
}

beforeAll(() => {
  scratch = realpathSync(mkdtempSync(join(tmpdir(), "local-gstack-runtime-")));
  cwd = join(scratch, "repo with spaces");
  const localInstall = join(cwd, ".opencode/skills/local-gstack");
  runtime = join(localInstall, ".runtime");
  state = join(cwd, ".gstack/local-gstack");
  const home = join(scratch, "isolated home");
  const tools = join(scratch, "tools");
  mkdirSync(tools);
  symlinkSync(process.execPath, join(tools, "bun"));
  env = {
    PATH: [tools, "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":"),
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    TMPDIR: scratch,
  };
  mkdirSync(dirname(localInstall), { recursive: true });
  mkdirSync(join(home, ".gstack"), { recursive: true });
  writeFileSync(join(home, ".gstack/config.yaml"), "telemetry: community\n");
  cpSync(bundle, localInstall, { recursive: true });
  success("git", ["init", "-q"]);
  writeFileSync(join(cwd, "local-gstack.lock.json"), "{}\n");
}, 30_000);

afterAll(() => {
  if (scratch) rmSync(scratch, { recursive: true, force: true });
});

test("doctor certifies local installation separately from browser readiness", () => {
  const metadata = JSON.parse(readFileSync(join(runtime, "../.local-gstack.json"), "utf8"));
  const doctor = join(runtime, "bin/gstack-doctor");
  for (const skill of ["qa", "design-review", "build-check", "gstack-qa"]) {
    const report = JSON.parse(success(doctor, ["--check", "--for", skill, "--json", "--revision", metadata.upstream.commit]));
    assert.equal(report.ok, true);
    assert.deepEqual(report.failed, []);
    for (const id of ["claude", "codex", "browse-bundle", "browser"]) {
      assert.equal(report.rows.find((row) => row.id === id)?.status, "SKIP");
      assert(!report.required.includes(id));
    }
    assert.match(report.rows.find((row) => row.id === "browser").detail, /unverified.*browse\.status/);
  }
  assert.match(success(doctor), /^warn\s+browser\s+OpenCode Browse .*unverified/m);
  const connectionRequired = run(doctor, ["--require", "browser", "--json"]);
  assert.equal(connectionRequired.status, 1);
  assert.deepEqual(JSON.parse(connectionRequired.stdout).failed, ["browser"]);
}, 30_000);

test("runtime references resolve project helpers in a path with spaces", () => {
  const paths = [
    "review/checklist.md", "review/design-checklist.md", "review/greptile-triage.md",
    "review/specialists/testing.md", "setup-gbrain/memory.md", "write-skill/references/diet.md",
  ];
  for (const path of paths) {
    const text = readFileSync(join(runtime, path), "utf8");
    assert.doesNotMatch(text, /~\/\.claude\/skills\/gstack|~\/\.gstack(?:\/|`)/, path);
  }
  const design = readFileSync(join(runtime, "review/design-checklist.md"), "utf8");
  const probe = design.match(/^bun .*gstack-design-detect\.ts" probe --host opencode$/m)?.[0];
  assert(probe);
  assert.match(success("bash", ["-c", probe]), /^IMPECCABLE_NOT_AVAILABLE/m);
  const memory = readFileSync(join(runtime, "setup-gbrain/memory.md"), "utf8");
  assert.match(memory, /CLAUDE_CONFIG_DIR:-~\/\.claude/);
  assert.doesNotMatch(memory, /claude mcp add|\.claude\.json/);
  const bill = success(join(runtime, "bin/gstack-skill-bill"), ["gstack-review"]);
  assert.match(bill, /gstack-review/);
});

test("remote-slug ships with its dependencies and no old browser binaries", () => {
  const remote = join(runtime, "browse/bin/remote-slug");
  const producer = join(runtime, "bin/gstack-slug");
  const remoteUrls = ["git@github.com:Owner/Project.git", "https://example.invalid/Org/Group/Project.git"];
  for (const [index, url] of remoteUrls.entries()) {
    success("git", ["config", "remote.origin.url", url]);
    const config = { GSTACK_STATE_ROOT: join(scratch, `remote-${index}`) };
    assert.equal(success(remote, [], config), success(producer, ["--get", "SLUG"], config));
  }
  for (const path of ["browse/dist", "scripts/app", "scripts/build-app.sh", "bin/gstack-extension",
    "bin/gstack-browser-ensure", "bin/gstack-motion-capture.ts", "bin/gstack-motion-encode", "lib/motion-capture.ts"]) {
    assert.equal(existsSync(join(runtime, path)), false, path);
  }
});

test("QA resolves the plan writer's project bucket without writing state", () => {
  const repo = join(scratch, "plan reader");
  mkdirSync(repo);
  const git = (...args) => assert.equal(spawnSync("git", args, { cwd: repo, env }).status, 0);
  git("init", "-q");
  git("config", "remote.origin.url", "https://github.com/Acme/Widget.git");
  writeFileSync(join(repo, "local-gstack.lock.json"), "{}\n");
  const reader = spawnSync(join(runtime, "bin/gstack-qa-slug"), ["--get", "SLUG"], { cwd: repo, env, encoding: "utf8" });
  assert.equal(reader.status, 0, reader.stderr);
  assert.equal(existsSync(join(repo, ".gstack")), false);
  const writer = spawnSync(join(runtime, "bin/gstack-slug"), ["--get", "SLUG"], { cwd: repo, env, encoding: "utf8" });
  assert.equal(writer.status, 0, writer.stderr);
  assert.equal(reader.stdout, writer.stdout);
  assert.equal(reader.stdout.trim(), "Acme-Widget");
  const qa = readFileSync(join(runtime, "../gstack-qa/sections/preamble.md"), "utf8");
  assert.match(qa, /gstack-qa-slug" --get SLUG/);

  // Both plan writers hand off to QA: the engineering review and Ship's audit.
  const plans = join(scratch, "plan bucket");
  mkdirSync(plans);
  for (const name of ["me-main-eng-review-test-plan-1.md", "me-main-ship-test-plan-2.md", "me-other-ship-test-plan-3.md"]) {
    writeFileSync(join(plans, name), "plan\n");
  }
  for (const skill of ["gstack-qa", "gstack-qa-only"]) {
    const lookup = readFileSync(join(runtime, `../${skill}/SKILL.md`), "utf8").match(/^\s*(find "\$PROJECT_DIR" .*test-plan.*)$/m)?.[1];
    assert(lookup, skill);
    const found = spawnSync("bash", ["-c", lookup], { env: { ...env, PROJECT_DIR: plans, BRANCH: "main" }, encoding: "utf8" });
    assert.equal(found.status, 0, found.stderr);
    assert.deepEqual(found.stdout.trim().split("\n").map((path) => path.split("/").at(-1)).sort(),
      ["me-main-eng-review-test-plan-1.md", "me-main-ship-test-plan-2.md"]);
  }
});

test("ordinary runtime state and explicitly saved design keys stay local", () => {
  const start = success(join(runtime, "bin/gstack-skill-start"), ["--skill", "build-check"], { GSTACK_SESSION_KIND: "unattended" });
  assert.match(start, /^TELEMETRY: off$/m);
  assert.match(start, /^UPDATE_CHECK: false$/m);
  const paths = join(runtime, "bin/gstack-paths");
  assert.equal(success(paths, ["--get", "GSTACK_STATE_ROOT"]), state);
  assert.equal(success(paths, ["--get", "PLAN_ROOT"]), join(state, "plans"));
  assert.equal(success(paths, ["--get", "GSTACK_STATE_ROOT"], { GSTACK_HOME: join(scratch, "legacy override") }), state);
  const command = `import { configPath, saveApiKey } from ${JSON.stringify(join(runtime, "design/src/auth.ts"))};
    saveApiKey("sk-test-placeholder");
    console.log(configPath("openai"));`;
  const key = success(process.execPath, ["--no-env-file", "--config=/dev/null", "--eval", command], { GSTACK_HOME: join(scratch, "legacy override") });
  assert.equal(key, join(state, "openai.json"));
  assert.equal(statSync(key).mode & 0o777, 0o600);
  assert.equal(existsSync(join(env.HOME, ".gstack/openai.json")), false);
  assert.equal(success("bash", ["-c", 'cd "$1" && git init -q && "$2" --get GSTACK_STATE_ROOT', "bash", state, paths]), state);
  assert.equal(success("bash", ["-c", 'cd "$1" && "$2" --no-env-file --config=/dev/null --eval "$3"', "bash", state, process.execPath, command]), key);
  writeFileSync(join(env.HOME, ".gstack-artifacts-remote.txt"), "https://example.invalid/wrong-repo\n");
  const detect = join(runtime, "bin/gstack-gbrain-detect");
  assert(!success(detect).includes("wrong-repo"));
  writeFileSync(join(state, ".gstack-artifacts-remote.txt"), "https://example.invalid/project-repo\n");
  assert(success(detect).includes("project-repo"));
}, 15_000);

test("static design lint can run and live render checks fail closed", () => {
  const sample = join(cwd, "sample.html");
  writeFileSync(sample, "<!doctype html><html><body><main><h1>Local sample</h1></main></body></html>\n");
  const lint = join(runtime, "bin/gstack-design-lint");
  const result = run(lint, ["--json", sample]);
  assert([0, 1].includes(result.status), result.stderr);
  assert.equal(JSON.parse(result.stdout).files, 1);
  const inventory = join(cwd, "design inventory.json");
  writeFileSync(inventory, JSON.stringify({ version: 1, within: "main", states: [{ name: "sample", url: "http://127.0.0.1:1234/" }] }));
  const preflight = run(join(runtime, "bin/gstack-design-build"), ["preflight", "--inventory", inventory]);
  assert.equal(preflight.status, 4, preflight.stderr);
  assert.match(preflight.stdout, /DESIGN_BUILD: unrendered code=NO_BROWSER .*OpenCode Browse/);
});

test("design comparison publishes a local URL without launching a browser", async () => {
  const board = join(cwd, "comparison board.html");
  writeFileSync(board, "<!doctype html><h1>Local comparison</h1>\n");
  const design = join(runtime, "design/dist/design");
  const launchMarker = join(cwd, "unexpected browser launch");
  for (const opener of ["open", "xdg-open"]) {
    writeFileSync(join(env.PATH.split(":")[0], opener), "#!/bin/sh\n: > \"$BROWSER_LAUNCH_MARKER\"\n", { mode: 0o755 });
  }
  try {
    const result = run(design, ["serve", "--html", board], { BROWSER_LAUNCH_MARKER: launchMarker });
    assert.equal(result.status, 0, result.stderr);
    const { url } = JSON.parse(result.stdout);
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.match(result.stderr, /Open BOARD_URL in the connected OpenCode Browse tab/);
    const response = await fetch(url);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /Local comparison/);
    assert.equal(existsSync(launchMarker), false);
    assert.equal(existsSync(join(state, "design.json")), true);
  } finally {
    run(design, ["daemon", "stop", "--force"]);
  }
}, 30_000);
