#!/usr/bin/env -S bun --no-env-file --config=/dev/null
// local-gstack's gstack-update-check, run by gstack-skill-start. It keeps
// upstream's output lines, cache timings and snooze file:
//   JUST_UPGRADED <from> <to>                      after `local-gstack upgrade`
//   LOCAL_GSTACK_OUT_OF_SYNC <installed> <pinned>  the repo now pins another version
//   UPGRADE_AVAILABLE <installed> <latest>         a newer release is published
// It prints nothing when up to date, snoozed, turned off or offline.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { compareVersions, findRelease, releaseVersion } from "../bin/releases.mjs";

/* global LOCAL_GSTACK_RELEASES -- replaced by the build with "owner/repo" */
const bin = import.meta.dir;
const install = resolve(bin, "../..");
const project = resolve(install, "../../..");
// The same place `local-gstack upgrade` and the upgrade skill's snooze write.
const state = join(project, ".gstack", "local-gstack");
const cacheFile = join(state, "last-update-check");
const snoozeFile = join(state, "update-snoozed");

const read = (path) => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
};
const versionAt = (path) => {
  try {
    const found = JSON.parse(read(path)).version;
    return releaseVersion.test(found) ? found : null;
  } catch {
    return null;
  }
};

const installed = versionAt(join(install, ".local-gstack.json"));
if (!installed) process.exit(0);

const marker = join(state, "just-upgraded-from");
const from = read(marker)?.trim();
if (from !== undefined) {
  rmSync(marker, { force: true });
  rmSync(snoozeFile, { force: true });
  if (releaseVersion.test(from) && from !== installed) console.log(`JUST_UPGRADED ${from} ${installed}`);
}

// A pulled pin needs a local install, not a newer release; this needs no network.
const pinned = versionAt(join(project, "local-gstack.lock.json"));
if (pinned && pinned !== installed) {
  console.log(`LOCAL_GSTACK_OUT_OF_SYNC ${installed} ${pinned}`);
  process.exit(0);
}

const config = spawnSync(join(bin, "gstack-config"), ["get", "update_check"], { encoding: "utf8" });
if (config.stdout?.trim() === "false") process.exit(0);

const ttlMinutes = { UP_TO_DATE: 60, UPGRADE_AVAILABLE: 720, CHECK_FAILED: 10 };
let result = read(cacheFile)?.split("\n")[0] ?? "";
const [kind, cachedVersion] = result.split(" ");
let ageMinutes = Infinity;
try {
  ageMinutes = (Date.now() - statSync(cacheFile).mtimeMs) / 60_000;
} catch {}
if (!(cachedVersion === installed && ageMinutes < (ttlMinutes[kind] ?? 0))) {
  try {
    const latest = (await findRelease(LOCAL_GSTACK_RELEASES, undefined, 3_000)).version;
    result = compareVersions(latest, installed) > 0 ? `UPGRADE_AVAILABLE ${installed} ${latest}` : `UP_TO_DATE ${installed}`;
  } catch {
    result = `CHECK_FAILED ${installed}`;
  }
  try {
    mkdirSync(state, { recursive: true });
    writeFileSync(cacheFile, `${result}\n`);
  } catch {}
}

if (!result.startsWith("UPGRADE_AVAILABLE ")) process.exit(0);
const latest = result.split(" ")[2];
const [snoozedVersion, level, epoch] = (read(snoozeFile) ?? "").trim().split(/\s+/);
const snoozeSeconds = { 1: 86_400, 2: 172_800 }[level] ?? 604_800;
if (snoozedVersion === latest && /^\d+$/.test(level ?? "") && /^\d+$/.test(epoch ?? "") &&
    Date.now() / 1000 < Number(epoch) + snoozeSeconds) {
  process.exit(0);
}
console.log(result);
