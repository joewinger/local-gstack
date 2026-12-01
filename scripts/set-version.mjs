// Sets package.json's version and points README.md's install commands at
// that release. Usage: bun scripts/set-version.mjs X.Y.Z
import { readFileSync, writeFileSync } from "node:fs";

const version = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) throw new Error("Usage: bun scripts/set-version.mjs X.Y.Z");
const path = (file) => new URL(`../${file}`, import.meta.url);

const packageJson = JSON.parse(readFileSync(path("package.json"), "utf8"));
writeFileSync(path("package.json"), JSON.stringify({ ...packageJson, version }, null, 2) + "\n");
const readme = readFileSync(path("README.md"), "utf8");
writeFileSync(path("README.md"), readme.replace(/\/releases\/download\/v\d+\.\d+\.\d+\/local-gstack-\d+\.\d+\.\d+\.tgz/g,
  `/releases/download/v${version}/local-gstack-${version}.tgz`));
