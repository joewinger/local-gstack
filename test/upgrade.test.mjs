import { afterAll, beforeAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Two releases of this build, served by a local stand-in for GitHub.
const source = fileURLToPath(new URL("..", import.meta.url));
const [older, newer, missing] = ["0.90.0", "0.90.1", "0.90.2"];
let root, server, base, project, env, releases, beforeUpgrade;
// What a repo commits after an upgrade.
const tracked = ["package.json", "bun.lock", "local-gstack.lock.json", ".gitignore"];

const serverCode = `
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const release = (version) => ({ tag_name: "v" + version, draft: false, prerelease: false,
  assets: [{ name: "local-gstack-" + version + ".tgz" }], body: "Notes for " + version + "." });
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
  const { pathname } = new URL(request.url);
  if (pathname.startsWith("/api/")) appendFileSync(join(dir, "api.log"), pathname + "\\n");
  if (pathname === "/api/releases/latest") return Response.json(release(readFileSync(join(dir, "latest"), "utf8").trim()));
  let match = pathname.match(/^\\/api\\/releases\\/tags\\/v(\\d+\\.\\d+\\.\\d+)$/);
  if (match) return Response.json(release(match[1]));
  match = pathname.match(/^\\/download\\/v[\\d.]+\\/(local-gstack-[\\d.]+\\.tgz)$/);
  if (match && existsSync(join(dir, match[1]))) return new Response(Bun.file(join(dir, match[1])));
  return new Response("not found", { status: 404 });
} });
console.log(server.port);
`;

function run(args, options = {}) {
  const result = spawnSync(args[0], args.slice(1), { cwd: project, env, encoding: "utf8", ...options });
  return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() };
}
const bun = (...args) => run([process.execPath, ...args]);
const updateCheck = () => run([join(project, ".opencode/skills/local-gstack/.runtime/bin/gstack-update-check")]);
const state = (...parts) => join(project, ".gstack/local-gstack", ...parts);
const versionOf = (path) => JSON.parse(readFileSync(join(project, path), "utf8")).version;
const apiCalls = () => existsSync(join(releases, "api.log")) ? readFileSync(join(releases, "api.log"), "utf8").split("\n").length - 1 : 0;
const setLatest = (version) => writeFileSync(join(releases, "latest"), version);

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
  pack(older);
  pack(newer);
  setLatest(older);
  writeFileSync(join(root, "server.mjs"), serverCode);
  server = Bun.spawn([process.execPath, "--no-env-file", join(root, "server.mjs"), releases], { stdout: "pipe" });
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
  expect(bun("add", "--dev", "--exact", `${base}/download/v${older}/local-gstack-${older}.tgz`)).toMatchObject({ code: 0 });
  expect(bun("run", "local-gstack")).toMatchObject({ code: 0 });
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
  const calls = apiCalls();
  expect(updateCheck().out).toBe(`UPGRADE_AVAILABLE ${older} ${newer}`);
  expect(apiCalls()).toBe(calls);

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
  const flow = start.out.match(/read `([^`]+\/gstack-upgrade\/SKILL\.md)` and follow its "Inline upgrade flow"/)?.[1];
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
  expect(upgrade.code).toBe(0);
  expect(upgrade.out).toContain(`Upgraded local-gstack v${older} → v${newer}`);
  expect(upgrade.out).toContain(`Notes for ${newer}.`);
  const commit = upgrade.out.match(/^Commit these files so teammates get the same version: (.*)$/m)?.[1].split(", ");
  expect(commit).toEqual(expect.arrayContaining(["package.json", "bun.lock", "local-gstack.lock.json"]));
  const manifest = JSON.parse(readFileSync(join(project, "package.json"), "utf8"));
  expect(manifest.devDependencies["local-gstack"]).toBe(`${base}/download/v${newer}/local-gstack-${newer}.tgz`);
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
  const calls = apiCalls();
  expect(updateCheck().out).toBe(`LOCAL_GSTACK_OUT_OF_SYNC ${older} ${newer}`);
  expect(apiCalls()).toBe(calls);
  sync();
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(newer);
  expect(updateCheck().out).toBe("");
}, 120_000);

test("a failed upgrade restores package.json and bun.lock", () => {
  setLatest(missing);
  const before = ["package.json", "bun.lock", "local-gstack.lock.json"].map((file) => readFileSync(join(project, file)));
  const upgrade = bun("run", "local-gstack", "upgrade");
  expect(upgrade.code).not.toBe(0);
  expect(upgrade.err).toContain("Restored package.json and bun.lock");
  expect(upgrade.err).toContain(`stays on v${newer}`);
  expect(["package.json", "bun.lock", "local-gstack.lock.json"].map((file) => readFileSync(join(project, file)))).toEqual(before);
  expect(versionOf(".opencode/skills/local-gstack/.local-gstack.json")).toBe(newer);
  expect(bun("run", "local-gstack", "--version").out).toStartWith(newer);
}, 120_000);
