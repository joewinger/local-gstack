import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { compareVersions, findRelease, releaseNotes, releaseSource, releaseVersion } from "./releases.mjs";

const fields = ["devDependencies", "dependencies", "optionalDependencies"];
const statePath = ".gstack/local-gstack";

function version(path) {
  try {
    const found = JSON.parse(readFileSync(path, "utf8")).version;
    return typeof found === "string" && releaseVersion.test(found) ? found : null;
  } catch {
    return null;
  }
}

// Directories from `start` up to the repo root, nearest first.
function* upTo(start, root) {
  for (let dir = resolve(start); !relative(root, dir).startsWith(".."); dir = dirname(dir)) {
    yield dir;
    if (dir === root) return;
  }
}

function findManifest(root) {
  for (const dir of upTo(process.cwd(), root)) {
    const path = join(dir, "package.json");
    if (!existsSync(path)) continue;
    const json = JSON.parse(readFileSync(path, "utf8"));
    const field = fields.find((name) => typeof json[name]?.["local-gstack"] === "string");
    if (field) return { dir, path, spec: json[field]["local-gstack"] };
  }
  throw new Error("No package.json between here and the repo root depends on local-gstack.");
}

function findUp(start, root, names) {
  for (const dir of upTo(start, root)) {
    for (const name of names) if (existsSync(join(dir, name))) return join(dir, name);
  }
  return null;
}

// Edit only the local-gstack entry so the rest of package.json keeps its formatting.
function replaceSpec(text, spec, next) {
  const quoted = JSON.stringify(spec).replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const pattern = new RegExp(`("local-gstack"\\s*:\\s*)${quoted}`, "g");
  if (text.match(pattern)?.length !== 1) throw new Error("Can't find one local-gstack entry to update in package.json.");
  return text.replace(pattern, (_, key) => key + JSON.stringify(next));
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${[command, ...args].join(" ")} failed:\n${(result.stderr + result.stdout).trim()}`);
  return result.stdout;
}

// Install with the package node_modules now holds, which may be newer than this code.
// Every release keeps `install` and `install --update`, the version field of
// local-gstack.lock.json and .local-gstack.json, and the files in
// .gstack/local-gstack/ working, because older releases' copies of this file and
// of the update check rely on them. CI upgrades from published releases to prove it.
function runInstaller(manifest, root, expected, args) {
  const installer = findUp(manifest.dir, root, ["node_modules/local-gstack/bin/local-gstack.mjs"]);
  const installed = installer && version(join(dirname(installer), "../package.json"));
  if (installed !== expected) {
    throw new Error(`bun install left local-gstack ${installed ?? "missing"} in node_modules, not ${expected}.`);
  }
  return run(process.execPath, ["--no-env-file", "--config=/dev/null", installer, ...args], root).trim();
}

function changedFiles(root, paths) {
  const status = spawnSync("git", ["status", "--porcelain", "--", ...paths], { cwd: root, encoding: "utf8" });
  return status.status === 0 ? status.stdout.split("\n").filter(Boolean).map((line) => line.slice(3)) : paths;
}

export async function upgrade(root, packageJson, { check, to }) {
  const source = releaseSource(packageJson.repository);
  const pinned = version(join(root, "local-gstack.lock.json")) ?? packageJson.version;
  const installed = version(join(root, ".opencode/skills/local-gstack/.local-gstack.json"));
  const release = await findRelease(source, to);
  const state = join(root, statePath);
  rmSync(join(state, "last-update-check"), { force: true });

  const newer = compareVersions(release.version, pinned) > 0;
  if (check) {
    console.log(newer ? `UPGRADE_AVAILABLE ${pinned} ${release.version}` : `UP_TO_DATE ${pinned}`);
    if (newer) console.log(`local-gstack v${release.version} is available (this repo is on v${pinned}): ${release.page}`);
    if (installed && installed !== pinned) {
      console.log(`This repo pins v${pinned} but v${installed} is installed. Run bun install --frozen-lockfile && bun run local-gstack.`);
    }
    return;
  }

  const manifest = findManifest(root);
  if (release.version === pinned || (!to && !newer)) {
    if (installed === pinned && packageJson.version === pinned) {
      console.log(`This repo is on the latest local-gstack (v${pinned}).`);
      return;
    }
    // A teammate changed the pin, or node_modules is stale: install what the repo pins.
    run(process.execPath, ["install", "--frozen-lockfile"], manifest.dir);
    console.log(runInstaller(manifest, root, pinned, ["install"]));
    return;
  }

  const lockfile = findUp(manifest.dir, root, ["bun.lock", "bun.lockb"]);
  const saved = [manifest.path, lockfile].filter(Boolean).map((path) => [path, readFileSync(path)]);
  writeFileSync(manifest.path, replaceSpec(readFileSync(manifest.path, "utf8"), manifest.spec, release.url));
  let output;
  try {
    run(process.execPath, ["install"], manifest.dir);
    output = runInstaller(manifest, root, release.version, ["install", "--update"]);
    if (version(join(root, "local-gstack.lock.json")) !== release.version) {
      throw new Error("The installer finished without recording the new pin.");
    }
  } catch (error) {
    for (const [path, bytes] of saved) writeFileSync(path, bytes);
    const reinstall = spawnSync(process.execPath, ["install"], { cwd: manifest.dir, encoding: "utf8" });
    throw new Error(`${error.message}\nRestored ${saved.map(([path]) => relative(root, path)).join(" and ")}; ` +
      `this repo stays on v${pinned}.` + (reinstall.status === 0 ? "" : " Run bun install to restore node_modules."));
  }

  // The next skill start reports the upgrade and checks again from scratch.
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, "just-upgraded-from"), `${pinned}\n`);
  rmSync(join(state, "update-snoozed"), { force: true });
  const files = changedFiles(root, [...saved.map(([path]) => path), join(root, "local-gstack.lock.json"), join(root, ".gitignore")]);
  console.log(output);
  console.log(`${newer ? "Upgraded" : "Moved"} local-gstack v${pinned} → v${release.version}: ${release.page}`);
  const notes = newer ? await releaseNotes(source, pinned, release.version) : "";
  console.log(notes ? `\nRelease notes:\n\n${notes}\n` : `Release notes: ${release.page}`);
  console.log(`Commit these files so teammates get the same version: ${files.join(", ")}`);
}
