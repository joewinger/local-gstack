import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { adaptMarkdown, adaptQaSlug } from "./adapt.mjs";
import { adaptFull } from "./adapt-full.mjs";
import { browserSkills } from "./browser-skills.mjs";
import { copyRuntime } from "./runtime.mjs";
import { bundleSha256 } from "../bin/bundle-integrity.mjs";
import { releaseSource } from "../bin/releases.mjs";
import { assertSkillSectionReferences, namespaceSkillInvocations, withOpenCodeSections } from "./skill-references.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const pin = JSON.parse(readFileSync(join(root, "upstream.json"), "utf8"));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const { version } = packageJson;
if (!Bun.YAML) throw new Error("Building upstream skills requires Bun 1.4.2 or newer.");
if (!/^v\d+(\.\d+)+$/.test(pin.tag) || !/^[0-9a-f]{40}$/.test(pin.commit)) {
  throw new Error("upstream.json must pin a release tag and a full commit SHA");
}

function run(args, cwd) {
  const result = Bun.spawnSync(args, { cwd, stdout: "pipe", stderr: "pipe" });
  if (!result.success) {
    throw new Error(`${args[0]} failed (${result.exitCode}):\n${result.stdout.toString()}${result.stderr.toString()}`);
  }
}

const temp = mkdtempSync(join(root, ".build-"));
try {
  const upstream = join(temp, "upstream");
  const rendered = join(temp, "rendered");
  const browseRender = join(temp, "browse-render");
  const dist = join(temp, "dist");
  const bundle = join(dist, "bundle");
  mkdirSync(upstream);
  mkdirSync(join(bundle, "bin"), { recursive: true });

  const archive = join(temp, "upstream.tgz");
  // The pinned upstream archive is tens of MB and may be served slowly.
  const response = await fetch(`https://codeload.github.com/garrytan/gstack/tar.gz/${pin.commit}`, {
    signal: AbortSignal.timeout(10 * 60_000),
  });
  if (!response.ok) throw new Error(`Upstream download failed: HTTP ${response.status}`);
  await Bun.write(archive, response);
  run(["tar", "-xzf", archive, "--strip-components=1"], upstream);
  const actualTag = `v${readFileSync(join(upstream, "VERSION"), "utf8").trim()}`;
  if (actualTag !== pin.tag) throw new Error(`Pinned commit reports ${actualTag}; expected ${pin.tag}`);

  const source = join(rendered, ".opencode", "skills");
  copyFileSync(join(root, "scripts/render.mjs"), join(upstream, "local-gstack-render.mjs"));
  withOpenCodeSections(upstream, () => {
    run([process.execPath, "--no-env-file", "--config=/dev/null",
      "scripts/gen-skill-docs.ts", "--host", "opencode", "--out-dir", rendered], upstream);
    run([process.execPath, "--no-env-file", "--config=/dev/null",
      "local-gstack-render.mjs", browseRender], upstream);
  });
  const browseSource = join(browseRender, ".opencode", "skills");
  const inventory = readdirSync(source, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(source, entry.name, "SKILL.md")))
    .map((entry) => entry.name).sort();
  const upstreamSkills = readdirSync(upstream, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(upstream, entry.name, "SKILL.md.tmpl")));
  const expected = new Set(["gstack", ...upstreamSkills.map((entry) => entry.name === "gstack-upgrade" ? entry.name : `gstack-${entry.name}`)]);
  if (inventory.length !== expected.size || inventory.some((name) => !expected.has(name))) {
    throw new Error(`OpenCode render omitted upstream skills: ${[...expected].filter((name) => !inventory.includes(name)).join(", ")}`);
  }
  const aliases = new Set(inventory.filter((name) => name.startsWith("gstack-")).map((name) => name.slice(7)));
  const namespaceInvocations = (text) => namespaceSkillInvocations(text, aliases);
  const skillFiles = {
    "gstack-qa": [
      "SKILL.md", "sections/preamble.md", "sections/scope.md", "sections/exploratory.md",
      "sections/system-functional.md", "sections/browser-setup.md",
      "sections/browser-verify.md", "sections/qa-patterns.md", "sections/test-bootstrap.md",
      "sections/worst-case.md", "templates/functional-report-template.md",
    ],
    "gstack-qa-only": ["SKILL.md", "sections/preamble.md", "sections/exploratory.md", "sections/reporting.md"],
  };
  for (const [skill, paths] of Object.entries(skillFiles)) {
    // A new upstream section needs a conscious decision about inclusion.
    const sections = readdirSync(join(source, skill, "sections")).sort();
    const expected = paths.filter((file) => file.startsWith("sections/"))
      .map((file) => file.slice("sections/".length)).sort();
    if (JSON.stringify(sections) !== JSON.stringify(expected)) {
      throw new Error(`${skill}: upstream section inventory changed: ${sections.join(", ")}`);
    }
    for (const file of paths) {
      const relative = `${skill}/${file}`;
      const destination = join(bundle, relative);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, namespaceInvocations(adaptMarkdown(relative, readFileSync(join(source, relative), "utf8"))));
    }
  }

  for (const file of ["references/issue-taxonomy.md", "references/worst-case-values.md", "templates/qa-report-template.md"]) {
    const destination = join(bundle, "gstack-qa", file);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, adaptMarkdown(`gstack-qa/${file}`, readFileSync(join(upstream, "qa", file), "utf8")));
  }

  const copyMarkdown = (from, to, base) => {
    mkdirSync(to, { recursive: true });
    for (const item of readdirSync(from, { withFileTypes: true })) {
      const file = join(from, item.name);
      const target = join(to, item.name);
      const relative = `${base}/${item.name}`;
      if (item.isDirectory()) copyMarkdown(file, target, relative);
      else if (item.isFile() && item.name.endsWith(".md")) {
        writeFileSync(target, namespaceInvocations(adaptFull(relative, readFileSync(file, "utf8"))));
      }
    }
  };
  for (const skill of inventory) {
    if (Object.hasOwn(skillFiles, skill)) continue;
    copyMarkdown(join(browseSource, skill), join(bundle, skill), skill);
    // A rewritten browser skill replaces upstream's SKILL.md; drop the
    // section files only the replaced text referred to.
    const sections = join(bundle, skill, "sections");
    if (Object.hasOwn(browserSkills, skill) && existsSync(sections) &&
        !readFileSync(join(bundle, skill, "SKILL.md"), "utf8").includes("sections/")) {
      rmSync(sections, { recursive: true });
    }
  }
  assertSkillSectionReferences(bundle, inventory);

  for (const name of ["gstack-qa-deadline", "gstack-qa-evidence"]) {
    const entry = join("bin", `${name}.ts`);
    copyFileSync(join(upstream, "bin", name), join(upstream, entry));
    const output = join(bundle, "bin", name);
    run([process.execPath, "--no-env-file", "--config=/dev/null", "build", "--target", "bun",
      entry, "--outfile", output], upstream);
    chmodSync(output, 0o755);
  }

  copyFileSync(join(upstream, "LICENSE"), join(bundle, "LICENSE.gstack"));
  copyRuntime(upstream, join(bundle, ".runtime"), bundle, inventory, adaptFull);
  // QA's preamble resolves the engineering review's plan bucket through a
  // read-only copy of gstack-slug, so report-only runs never write its cache.
  const qaSlug = join(bundle, ".runtime", "bin", "gstack-qa-slug");
  writeFileSync(qaSlug, adaptQaSlug(readFileSync(join(upstream, "bin", "gstack-slug"), "utf8")));
  chmodSync(qaSlug, 0o755);
  // Skill start checks this package's own releases instead of upstream gstack's.
  const updateCheck = join(bundle, ".runtime", "bin", "gstack-update-check");
  run([process.execPath, "--no-env-file", "--config=/dev/null", "build", "--target", "bun",
    join(root, "scripts", "update-check.mjs"), "--outfile", updateCheck,
    "--define", `LOCAL_GSTACK_RELEASES=${JSON.stringify(releaseSource(packageJson.repository))}`], root);
  chmodSync(updateCheck, 0o755);
  const commands = Object.fromEntries(inventory.map((skill) => {
    const text = readFileSync(join(bundle, skill, "SKILL.md"), "utf8");
    const header = text.slice(4, text.indexOf("\n---", 4));
    const description = Bun.YAML.parse(header).description.trim().replace(/\s+/g, " ");
    return [skill, description];
  }));
  const commandManifest = join(dist, "commands.json");
  writeFileSync(commandManifest, JSON.stringify(commands, null, 2) + "\n");
  const metadata = { version, upstream: pin, bundleSha256: bundleSha256(bundle, commandManifest) };
  writeFileSync(join(bundle, ".local-gstack.json"), JSON.stringify(metadata, null, 2) + "\n");
  rmSync(join(root, "dist"), { recursive: true, force: true });
  renameSync(dist, join(root, "dist"));
  console.log(`Built ${inventory.length} skills for local-gstack ${version} from gstack ${pin.tag} (${pin.commit}).`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
