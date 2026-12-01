import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { releaseSource } from "../bin/releases.mjs";

// A repo moves between releases published on a local stand-in for GitHub. The
// newer release is this checkout's build. The older one is too, unless
// LOCAL_GSTACK_UPGRADE_FROM=X.Y.Z names a published release: then the repo
// starts on that release's own code, which must still find and install this one.
// Assertions that may run against an older release check behavior and the
// update-check protocol, not wording.
const source = fileURLToPath(new URL("..", import.meta.url));
const repo = releaseSource(JSON.parse(readFileSync(join(source, "package.json"), "utf8")).repository);
const from = process.env.LOCAL_GSTACK_UPGRADE_FROM;
const [older, newer, broken] = [from ?? "99.0.0", "99.0.1", "99.0.2"];
let root, server, base, project, env, releases, beforeUpgrade;
// What a repo commits after an upgrade.
const tracked = ["package.json", "bun.lock", "local-gstack.lock.json", ".gitignore"];

function run(args, options = {}) {
  const result = spawnSync(args[0], args.slice(1), { cwd: project, env, encoding: "utf8", ...options });
  return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() };
}
const bun = (...args) => run([process.execPath, ...args]);
const updateCheck = () => run([join(project, ".opencode/skills/local-gstack/.runtime/bin/gstack-update-check")]);
const state = (...parts) => join(project, ".gstack/local-gstack", ...parts);
const versionOf = (path) => JSON.parse(readFileSync(join(project, path), "utf8")).version;
const lookups = () => existsSync(join(releases, "lookups.log")) ? readFileSync(join(releases, "lookups.log"), "utf8").split("\n").length - 1 : 0;
const setLatest = (version) => writeFileSync(join(releases, "latest"), version);
const tarball = (version) => `${base}/${repo}/releases/download/v${version}/local-gstack-${version}.tgz`;

function pack(version) {
  const copy = join(root, `package-${version}`);
  for (const item of ["package.json", "README.md", "LICENSE", "bin", "dist"]) cpSync(join(source, item), join(copy, item), { recursive: true });
  for (const file of ["package.json", "dist/bundle/.local-gstack.json"]) {
    const json = JSON.parse(readFileSync(join(copy, file), "utf8"));
    writeFileSync(join(copy, file), JSON.stringify({ ...json, version }, null, 2) + "\n");
  }
  const packed = spawnSync(process.execPath, ["pm", "pack", "--destination", releases], { cwd: copy, encoding: "utf8" });
  if (packed.status !== 0) throw new Error(packed.stderr);
  rmSync(copy, { recursive: true });
}

beforeAll(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "local-gstack-upgrade-")));
  releases = join(root, "releases");
  project = join(root, "project with spaces");
  mkdirSync(releases);
  mkdirSync(project);
  if (from) {
    const published = await fetch(`https://github.com/${repo}/releases/download/v${from}/local-gstack-${from}.tgz`);
    if (!published.ok) throw new Error(`Can't download local-gstack v${from}: HTTP ${published.status}`);
    writeFileSync(join(releases, `local-gstack-${from}.tgz`), new Uint8Array(await published.arrayBuffer()));
  } else {
    pack(older);
  }
  pack(newer);
  writeFileSync(join(releases, `local-gstack-${broken}.tgz`), "not a tarball\n");
  setLatest(older);
  server = Bun.spawn([process.execPath, "--no-env-file", join(source, "test/release-server.mjs"), releases], { stdout: "pipe" });
  const reader = server.stdout.getReader();
  const { value } = await reader.read();
  reader.releaseLock();
  base = `http://127.0.0.1:${new TextDecoder().decode(value).trim()}`;
  const home = join(root, "home");
  const tools = join(root, "tools");
  mkdirSync(home);
  mkdirSync(tools);
  symlinkSync(process.execPath, join(tools, "bun"));
  env = {
    PATH: `${tools}:/usr/bin:/bin`,
    HOME: home,
    BUN_INSTALL_CACHE_DIR: join(root, "bun-cache"),
    BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    LOCAL_GSTACK_RELEASES_BASE: base,
  };
  expect(run(["git", "init", "-q"]).code).toBe(0);
  writeFileSync(join(project, "package.json"), '{\n  "name": "fixture",\n  "private": true\n}\n');
  expect(bun("add", "--dev", "--exact", tarball(older))).toMatchObject({ code: 0 });
  expect(bun("run", "local-gstack")).toMatchObject({ code: 0 });
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(older);
}, 180_000);

afterAll(() => {
  server?.kill();
  if (root) rmSync(root, { recursive: true, force: true });
});

test("skill start reports a new release once an hour and honors snooze and opt-out", () => {
  expect(updateCheck()).toMatchObject({ code: 0, out: "" });
  setLatest(newer);
  expect(updateCheck().out).toBe("");
  rmSync(state("last-update-check"));
  expect(updateCheck().out).toBe(`UPGRADE_AVAILABLE ${older} ${newer}`);
  const calls = lookups();
  expect(updateCheck().out).toBe(`UPGRADE_AVAILABLE ${older} ${newer}`);
  expect(lookups()).toBe(calls);

  writeFileSync(state("update-snoozed"), `${newer} 1 ${Math.floor(Date.now() / 1000)}\n`);
  expect(updateCheck().out).toBe("");
  rmSync(state("update-snoozed"));

  const config = join(project, ".opencode/skills/local-gstack/.runtime/bin/gstack-config");
  expect(run([config, "set", "update_check", "false"]).code).toBe(0);
  expect(updateCheck().out).toBe("");
  expect(run([config, "set", "update_check", "true"]).code).toBe(0);
  expect(updateCheck().out).toBe(`UPGRADE_AVAILABLE ${older} ${newer}`);

  // Any skill's start sends the agent to the installed upgrade flow.
  const start = run([join(project, ".opencode/skills/local-gstack/.runtime/bin/gstack-skill-start"), "--skill", "review"],
    { env: { ...env, GSTACK_SESSION_KIND: "interactive" } });
  expect(start.out).toContain(`UPGRADE_AVAILABLE ${older} ${newer}`);
  const flow = start.out.match(/`([^`]+\/gstack-upgrade\/SKILL\.md)`/)?.[1];
  expect(flow).toBeDefined();
  expect(readFileSync(flow, "utf8")).toContain("## Inline upgrade flow");
  expect(readFileSync(flow, "utf8")).toContain("## Repo pin changed");
}, 60_000);

test("upgrade --check changes nothing; upgrade moves the pin and installs it", () => {
  const before = ["package.json", "bun.lock"].map((file) => readFileSync(join(project, file), "utf8"));
  const check = bun("run", "local-gstack", "upgrade", "--check");
  expect(check.code).toBe(0);
  expect(check.out).toStartWith(`UPGRADE_AVAILABLE ${older} ${newer}`);
  expect(["package.json", "bun.lock"].map((file) => readFileSync(join(project, file), "utf8"))).toEqual(before);

  beforeUpgrade = tracked.map((file) => readFileSync(join(project, file)));
  const upgrade = bun("run", "local-gstack", "upgrade");
  expect(upgrade).toMatchObject({ code: 0, err: "" });
  expect(upgrade.out).toContain(`v${newer}`);
  expect(upgrade.out).toContain(`Notes for ${newer}.`);
  expect(upgrade.out).toContain("local-gstack.lock.json");
  const manifest = JSON.parse(readFileSync(join(project, "package.json"), "utf8"));
  expect(manifest.devDependencies["local-gstack"]).toBe(tarball(newer));
  const lock = readFileSync(join(project, "bun.lock"), "utf8");
  expect([...new Set(lock.match(/local-gstack-\d+\.\d+\.\d+\.tgz/g))]).toEqual([`local-gstack-${newer}.tgz`]);
  const frozen = bun("install", "--frozen-lockfile");
  expect(frozen.code).toBe(0);
  expect(frozen.out + frozen.err).not.toContain("Duplicate key");
  expect(versionOf("local-gstack.lock.json")).toBe(newer);
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(newer);

  expect(updateCheck().out).toBe(`JUST_UPGRADED ${older} ${newer}`);
  expect(updateCheck().out).toBe("");
  expect(bun("run", "local-gstack", "upgrade").out).toContain(`on the latest local-gstack (v${newer})`);
}, 120_000);

test("a teammate who pulls the upgrade is told to install it, offline", () => {
  const sync = () => {
    expect(bun("install", "--frozen-lockfile").code).toBe(0);
    expect(bun("run", "local-gstack")).toMatchObject({ code: 0 });
  };
  const pulled = tracked.map((file) => readFileSync(join(project, file)));
  tracked.forEach((file, i) => writeFileSync(join(project, file), beforeUpgrade[i]));
  sync();
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(older);

  tracked.forEach((file, i) => writeFileSync(join(project, file), pulled[i]));
  const calls = lookups();
  expect(updateCheck().out).toBe(`LOCAL_GSTACK_OUT_OF_SYNC ${older} ${newer}`);
  expect(lookups()).toBe(calls);
  sync();
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(newer);
  expect(updateCheck().out).toBe("");
}, 120_000);

test("an unpublished version is refused before anything changes", () => {
  const before = tracked.map((file) => readFileSync(join(project, file)));
  const upgrade = bun("run", "local-gstack", "upgrade", "--to", "99.0.9");
  expect(upgrade.code).not.toBe(0);
  expect(upgrade.err).toContain("v99.0.9 is not a published release");
  expect(tracked.map((file) => readFileSync(join(project, file)))).toEqual(before);
});

test("a failed upgrade restores package.json and bun.lock", () => {
  setLatest(broken);
  const before = tracked.map((file) => readFileSync(join(project, file)));
  const upgrade = bun("run", "local-gstack", "upgrade");
  expect(upgrade.code).not.toBe(0);
  expect(upgrade.err).toContain("Restored package.json and bun.lock");
  expect(upgrade.err).toContain(`stays on v${newer}`);
  expect(tracked.map((file) => readFileSync(join(project, file)))).toEqual(before);
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(newer);
  expect(bun("run", "local-gstack", "--version").out).toStartWith(newer);
}, 120_000);
