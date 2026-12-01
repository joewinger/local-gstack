import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("the README installs this version (scripts/set-version.mjs keeps it in step)", () => {
  const { version } = JSON.parse(read("package.json"));
  const urls = read("README.md").match(/\/releases\/download\/[^\s)]+/g) ?? [];
  expect(urls.length).toBeGreaterThan(0);
  for (const url of urls) expect(url).toBe(`/releases/download/v${version}/local-gstack-${version}.tgz`);
});
