import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const installer = fileURLToPath(new URL("../bin/local-gstack.mjs", import.meta.url));
const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "local-gstack-test-"));
  const cwd = join(root, "repo with spaces");
  const home = join(root, "home");
  roots.push(root);
  mkdirSync(cwd);
  mkdirSync(home);
  const run = (cmd, directory = cwd) => {
    const result = Bun.spawnSync(cmd, {
      cwd: directory,
      env: {
        ...process.env,
        HOME: home,
        XDG_CONFIG_HOME: join(home, ".config"),
        BUN_RUNTIME_TRANSPILER_CACHE_PATH: "0",
        PATH: `${dirname(process.execPath)}:${process.env.PATH}`,
      },
    });
    return { code: result.exitCode, out: result.stdout.toString(), err: result.stderr.toString() };
  };
  expect(run(["git", "init", "-q"]).code).toBe(0);
  const install = (args = [], directory) => run([process.execPath, "--no-env-file",
    "--config=/dev/null", installer, ...args], directory);
  return { cwd, home, initialHome: readdirSync(home), install, run };
}

test("installs both OpenCode commands and QA helpers in a clean repo", () => {
  const { cwd, home, initialHome, install, run } = fixture();
  const subdir = join(cwd, "packages");
  mkdirSync(subdir);
  writeFileSync(join(cwd, ".gitignore"), "/existing/\n");
  expect(install([], subdir)).toMatchObject({ code: 0 });
  expect(install()).toMatchObject({ code: 0 });

  const bundle = join(cwd, ".opencode/skills/local-gstack");
  expect(readdirSync(bundle).sort()).toEqual([
    ".local-gstack.json", "LICENSE.gstack", "bin", "gstack-qa", "gstack-qa-only",
  ]);
  expect(readFileSync(join(cwd, "local-gstack.lock.json"), "utf8"))
    .toBe(readFileSync(join(bundle, ".local-gstack.json"), "utf8"));
  expect(readFileSync(join(cwd, ".gitignore"), "utf8").match(/local-gstack generated/g)).toHaveLength(1);
  expect(readFileSync(join(cwd, ".gitignore"), "utf8")).toStartWith("/existing/\n");
  for (const skill of ["gstack-qa", "gstack-qa-only"]) {
    const command = `.opencode/commands/${skill}.md`;
    expect(readFileSync(join(cwd, command), "utf8")).toContain(`Load the project skill \`${skill}\``);
    expect(readFileSync(join(bundle, skill, "SKILL.md"), "utf8")).toContain(`name: ${skill}\n`);
    expect(run(["git", "check-ignore", command, `.opencode/skills/local-gstack/${skill}/SKILL.md`]).code).toBe(0);
  }
  expect(readFileSync(join(bundle, "gstack-qa/sections/browser-setup.md"), "utf8")).toContain("browse.status");
  const reports = join(cwd, ".gstack/qa-reports");
  mkdirSync(reports, { recursive: true });
  const deadline = join(reports, "deadline.json");
  expect(run([join(bundle, "bin/gstack-qa-deadline"), "start", deadline, "60"]).code).toBe(0);
  const capture = run([join(bundle, "bin/gstack-qa-evidence"), "capture", reports, "001",
    "--deadline", deadline, "--", "printf", "synthetic QA result\\n"]);
  expect(capture).toMatchObject({ code: 0 });
  expect(capture.out + capture.err).toContain('"status":"complete"');
  expect(readdirSync(home)).toEqual(initialHome);
});

test("requires explicit permission to change the project's pin", () => {
  const { cwd, install } = fixture();
  const pin = join(cwd, "local-gstack.lock.json");
  const other = { version: "99.0.0", upstream: { tag: "v99.0.0", commit: "1".repeat(40) } };
  writeFileSync(pin, JSON.stringify(other));
  expect(install()).toMatchObject({ code: 1, err: expect.stringContaining("99.0.0") });
  expect(JSON.parse(readFileSync(pin, "utf8"))).toEqual(other);
  expect(install(["install", "--update"])).toMatchObject({ code: 0 });
  expect(JSON.parse(readFileSync(pin, "utf8")).version).not.toBe(other.version);
});

test("protects an existing command and does not leave a partial install", () => {
  const { cwd, install } = fixture();
  const command = join(cwd, ".opencode/commands/gstack-qa-only.md");
  mkdirSync(dirname(command), { recursive: true });
  writeFileSync(command, "");
  expect(install()).toMatchObject({ code: 1, err: expect.stringContaining("unmanaged command") });
  expect(readFileSync(command, "utf8")).toBe("");
  expect(existsSync(join(cwd, "local-gstack.lock.json"))).toBe(false);
  expect(existsSync(join(cwd, ".opencode/skills/local-gstack"))).toBe(false);
  expect(existsSync(join(cwd, ".opencode/commands/gstack-qa.md"))).toBe(false);
});

test("refuses to install through a symlink into a home directory", () => {
  const { cwd, home, initialHome, install } = fixture();
  symlinkSync(home, join(cwd, ".opencode"), "dir");
  expect(install()).toMatchObject({ code: 1, err: expect.stringContaining("real directory") });
  expect(readdirSync(home)).toEqual(initialHome);
});
