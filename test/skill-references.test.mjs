import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { assertSkillSectionReferences, namespaceSkillInvocations, withOpenCodeSections } from "../scripts/skill-references.mjs";

function withFiles(files, run) {
  const root = mkdtempSync(join(tmpdir(), "skill-references-"));
  try {
    for (const [file, text] of Object.entries(files)) {
      const path = join(root, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    return run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("enables lazy sections only for the selected OpenCode skills and restores the generator", () => {
  const resolver = "scripts/resolvers/sections.ts";
  const original = [
    "const CARVED_ON_EVERY_HOST = ['qa'];",
    "function usesLazySections(host, skill) {",
    "  return host === 'claude' || CARVED_ON_EVERY_HOST.includes(skill);",
    "}",
  ].join("\n");
  withFiles({ [resolver]: original }, (upstream) => {
    const fail = () => withOpenCodeSections(upstream, () => {
      const usesLazySections = new Function(`${readFileSync(join(upstream, resolver), "utf8")}\nreturn usesLazySections;`)();
      for (const skill of ["autoplan", "plan-design-review", "plan-devex-review", "spec"]) {
        expect(usesLazySections("opencode", skill)).toBe(true);
        expect(usesLazySections("codex", skill)).toBe(false);
      }
      expect(usesLazySections("opencode", "review")).toBe(false);
      expect(usesLazySections("opencode", "qa")).toBe(true);
      expect(usesLazySections("claude", "review")).toBe(true);
      throw new Error("renderer failed");
    });
    expect(fail).toThrow("renderer failed");
    expect(readFileSync(join(upstream, resolver), "utf8")).toBe(original);
  });
});

test("rejects generator drift before running the renderer", () => {
  const resolver = "scripts/resolvers/sections.ts";
  withFiles({ [resolver]: "a new upstream selector\n" }, (upstream) => {
    const render = () => {
      throw new Error("render must not run");
    };
    expect(() => withOpenCodeSections(upstream, render)).toThrow("Upstream lazy-section selector changed");
  });
});

test("checks local and sibling references from both skill and section Markdown", () => {
  withFiles({
    "gstack-review/SKILL.md": [
      "Read `sections/preamble.md`.",
      "Then Read `../gstack-qa/sections/exploratory.md`.",
      "Read QA's `sections/scope.md`.",
      "Read `sections/browser-setup.md`",
      "relative to the installed `gstack-qa` SKILL.md directory.",
      "[reference](./sections/preamble.md#shared)",
      "Examples: `sections/*.md`, https://example.com/sections/remote.md, https://example.com/?file=sections/remote.md.",
    ].join("\n"),
    "gstack-review/sections/preamble.md": "Read `sections/nested/next.md`.",
    "gstack-review/sections/nested/next.md": "A section.",
    "gstack-qa/sections/exploratory.md": "Read `sections/scope.md`.",
    "gstack-qa/sections/scope.md": "A section.",
    "gstack-qa/sections/browser-setup.md": "A section.",
    "gstack-qa-only/sections/exploratory.md": [
      "Read `sections/system-functional.md` in full.",
      "Read `sections/qa-patterns.md` in full.",
      "Both surface methods are relative to the installed `gstack-qa` skill.",
    ].join("\n"),
    "gstack-qa/sections/system-functional.md": "A section.",
    "gstack-qa/sections/qa-patterns.md": "A section.",
  }, (bundle) => {
    expect(() => assertSkillSectionReferences(bundle, ["gstack-review", "gstack-qa", "gstack-qa-only"])).not.toThrow();
  });
});

test("reports all broken references with file, line, and resolved target", () => {
  withFiles({
    "gstack-autoplan/SKILL.md": [
      "Autoplan",
      "Read `sections/unattended.md`.",
      "Read `../../gstack-autoplan/sections/preamble.md`.",
      "Read `.opencode/skills/local-gstack/gstack-spec/sections/gate-and-file.md`.",
    ].join("\n"),
    ".runtime/autoplan/sections/unattended.md": "The runtime copy does not satisfy the installed skill reference.",
    "gstack-autoplan/sections/preamble.md": "Read [the next phase](sections/phase.md).",
    "gstack-plan-design-review/SKILL.md": "Read `sections/review-sections.md`.",
    "gstack-plan-devex-review/SKILL.md": "Read `sections/review-sections.md`.",
    "gstack-spec/SKILL.md": "Read `sections/gate-and-file.md`.",
  }, (bundle) => {
    const inventory = ["gstack-autoplan", "gstack-plan-design-review", "gstack-plan-devex-review", "gstack-spec"];
    expect(() => assertSkillSectionReferences(bundle, inventory)).toThrow([
      "Unresolved skill section references:",
      "gstack-autoplan/SKILL.md:2: sections/unattended.md (expected gstack-autoplan/sections/unattended.md)",
      "gstack-autoplan/SKILL.md:3: ../../gstack-autoplan/sections/preamble.md (invalid skill-relative base)",
      "gstack-autoplan/SKILL.md:4: .opencode/skills/local-gstack/gstack-spec/sections/gate-and-file.md (expected gstack-spec/sections/gate-and-file.md)",
      "gstack-autoplan/sections/preamble.md:1: sections/phase.md (expected gstack-autoplan/sections/phase.md)",
      "gstack-plan-design-review/SKILL.md:1: sections/review-sections.md (expected gstack-plan-design-review/sections/review-sections.md)",
      "gstack-plan-devex-review/SKILL.md:1: sections/review-sections.md (expected gstack-plan-devex-review/sections/review-sections.md)",
      "gstack-spec/SKILL.md:1: sections/gate-and-file.md (expected gstack-spec/sections/gate-and-file.md)",
    ].join("\n"));
  });
});

test("namespaces catalog invocations in prose and examples without changing paths or shell code", () => {
  const normalize = (text) => namespaceSkillInvocations(text, new Set(["review", "qa", "office-hours", "retro", "health"]));
  const changed = [
    ["`core`: only /office-hours, /review, /qa.", "`core`: only /gstack-office-hours, /gstack-review, /gstack-qa."],
    ["Run `/review src/app.ts` then **/qa**.", "Run `/gstack-review src/app.ts` then **/gstack-qa**."],
    ["Ask whether to run /qa?", "Ask whether to run /gstack-qa?"],
    ["Run /health now.", "Run /gstack-health now."],
    ["```text\n  /retro compare 14d\n```", "```text\n  /gstack-retro compare 14d\n```"],
  ];
  for (const [before, after] of changed) {
    expect(normalize(before)).toBe(after);
    expect(normalize(after)).toBe(after);
  }
  const untouched = [
    "/gstack-review /help /reset /plan-*-review",
    "curl http://localhost:3000/review",
    "Target `/health`, `GET /review`, `GET /review?test=1`, `/review/`, and `./src/review`.",
    "[Route](  /review) and [Route](/review#anchor).",
    "`/review.md`",
    "```bash",
    "test -d /review && printf '%s\\n' '/qa'",
    "```",
  ].join("\n");
  expect(normalize(untouched)).toBe(untouched);
  expect(namespaceSkillInvocations("Run /review.", new Set(["qa"]))).toBe("Run /review.");
});
