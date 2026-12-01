import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { adaptFull } from "../scripts/adapt-full.mjs";

test("shell adaptation preserves mixed commands and passes runtime paths as one argument", () => {
  const directory = mkdtempSync(join(tmpdir(), "gstack browser path "));
  try {
    expect(spawnSync("git", ["init", "-q", directory]).status).toBe(0);
    const runtime = join(directory, ".opencode/skills/local-gstack/.runtime");
    mkdirSync(join(runtime, "bin"), { recursive: true });
    writeFileSync(join(runtime, "bin/check.mjs"), 'console.log(process.argv[2]);\n');
    const input = [
      "```bash",
      "GSTACK_BIN=$GSTACK_ROOT/bin",
      "B='1.2.3 base'",
      'printf "version: %s\\n" "${B%% *}"',
      "bun --no-env-file --config=/dev/null run $GSTACK_BIN/check.mjs 'via bin'",
      "bun --no-env-file --config=/dev/null run ${GSTACK_ROOT}/bin/check.mjs 'via root'",
      "bun --no-env-file --config=/dev/null run ~/.config/opencode/skills/gstack/bin/check.mjs 'via install path'",
      "```",
    ].join("\n");
    const output = adaptFull("reference/version-check.md", input);
    const script = output.split("\n").slice(1, -1).join("\n");
    const run = spawnSync("bash", ["-e", "-c", script], {
      cwd: directory,
      encoding: "utf8",
      env: { ...process.env, PATH: `${join(process.execPath, "..")}:${process.env.PATH}` },
    });
    expect(run.stderr).toBe("");
    expect(run.status).toBe(0);
    expect(run.stdout).toBe("version: 1.2.3\nvia bin\nvia root\nvia install path\n");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("state root conversion preserves the legacy eval directory and remote marker", () => {
  const output = adaptFull("reference/paths.md", [
    "Use `~/.gstack` and `~/.gstack/projects`.",
    "Else use `~/.gstack-dev/evals` and `~/.gstack-artifacts-remote.txt`.",
    "Aside from these paths, no other setting is needed.",
  ].join("\n"));
  expect(output).toContain("`.gstack/local-gstack` and `.gstack/local-gstack/projects`");
  expect(output).toContain("`~/.gstack-dev/evals` and `~/.gstack-artifacts-remote.txt`");
});

test("an unhandled browser command or output parser fails closed", () => {
  for (const legacy of ["$B screenshot out.png", "aside repl", "Read `SAVED=`.", "saveArtifact(\"x\", image);"]) {
    expect(() => adaptFull("reference/new-workflow.md", `Keep startup.\n\n\`\`\`bash\n${legacy}\n\`\`\``))
      .toThrow(/reference\/new-workflow\.md:\d+: old browser reference/);
  }
});

test("diagram instructions use the installed page in the main world and export actual artifacts", () => {
  const output = adaptFull("gstack-diagram/SKILL.md", "");
  expect(output).toContain(".opencode/skills/local-gstack/.runtime/lib/diagram-render/dist/diagram-render.html");
  for (const item of ['world: "main"', "__renderMermaid", "__mermaidToExcalidraw", "__excalidrawToSvg", "__rasterize(svg, 1950)", "status: 201"]) {
    expect(output).toContain(item);
  }
});

test("the built canary, benchmark and deploy workflows keep their evidence contracts", () => {
  const bundle = new URL("../dist/bundle/", import.meta.url);
  const skill = (name) => readFileSync(new URL(`gstack-${name}/SKILL.md`, bundle), "utf8");
  const canary = skill("canary");
  expect(canary.match(/^### Phase \d+:/gm)).toHaveLength(7);
  for (const text of ["--quick", "--duration", "--baseline", "--pages", "baseline.json",
    "browse.screenshot_diff", "consecutive", "pre-monitor.json", "-canary.json", "canary-history.jsonl"]) {
    expect(canary).toContain(text);
  }
  const benchmark = skill("benchmark");
  expect(benchmark.match(/^### Phase \d+:/gm)).toHaveLength(9);
  for (const text of ["--diff", "--trend", "PerformanceObserver", "range_ms", "budget", "-benchmark.json"]) {
    expect(benchmark).toContain(text);
  }
  const deploy = skill("land-and-deploy");
  for (const text of ["VERSION_CHECK:", "${B%% *}", "browse.console", "INCONCLUSIVE", "post-deploy.png"]) {
    expect(deploy).toContain(text);
  }
  expect(deploy).not.toMatch(/GSTACK_STEP_OK|CONSOLE_ERRORS=|NAV=|post-deploy\.jpg/);
});

test("planned design lookup and gbrain setup use the installed project runtime", () => {
  const bundle = new URL("../dist/bundle/", import.meta.url);
  const skill = (name) => readFileSync(new URL(`gstack-${name}/SKILL.md`, bundle), "utf8");
  for (const name of ["plan-ceo-review", "plan-devex-review", "autoplan"]) {
    const prompt = skill(name);
    expect(prompt).not.toContain("/browse/bin/remote-slug");
    expect(prompt.match(/SLUG=\$\("\$GSTACK_BIN\/gstack-slug" --get SLUG 2>\/dev\/null \|\| basename/g))
      .toHaveLength(2);
  }
  const setup = skill("setup-gbrain");
  expect(setup).toContain("$GSTACK_STATE_ROOT/.gstack-artifacts-remote.txt");
  expect(setup).not.toContain("~/.gstack-artifacts-remote.txt");
  expect(setup).toContain("separately ask for explicit opt-in");
  expect(setup).not.toMatch(/(?:claude|codex) mcp (?:remove|add)|~\/\.claude\.json/);
});
