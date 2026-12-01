import { readFileSync } from "node:fs";

const overlay = (name) => readFileSync(new URL(`../overlays/${name}.md`, import.meta.url), "utf8");
const browserSetup = overlay("browser-setup");
const browserVerify = overlay("browser-verify");
const browserWorkflow = overlay("browser-workflow");

// Every changed section has a checked upstream anchor. A moved or renamed
// instruction fails the build instead of quietly keeping the old backend.
function replaceOnce(text, original, replacement) {
  const start = text.indexOf(original);
  if (start < 0 || text.indexOf(original, start + original.length) >= 0) {
    throw new Error(`expected one occurrence of ${JSON.stringify(original)}`);
  }
  return text.slice(0, start) + replacement + text.slice(start + original.length);
}

function replaceBetween(text, first, next, replacement) {
  const start = text.indexOf(first);
  const end = text.indexOf(next, start + first.length);
  if (start < 0 || end < 0 || text.indexOf(first, start + first.length) >= 0 ||
      text.indexOf(next, end + next.length) >= 0) {
    throw new Error(`expected one section from ${JSON.stringify(first)} to ${JSON.stringify(next)}`);
  }
  return text.slice(0, start) + replacement + text.slice(end);
}

const localPreamble = `## Project-local QA

Use the project copy of the skill and its adjacent sections. Respect the
current OpenCode agent's permissions and use its question tool when a choice
requires approval. For a browser surface, use OpenCode Browse as specified by
Browser Setup. Functional QA uses repository-native tools. Keep reports and
evidence in the selected report directory.

`;

function adaptEntry(text, reportOnly) {
  const skill = reportOnly ? "qa-only" : "qa";
  text = replaceOnce(text, `\nname: ${skill}\n`, `\nname: gstack-${skill}\n`);
  text = replaceBetween(text, "## Shared preamble (load first)\n",
    reportOnly ? "# /qa-only: Report-Only QA Testing\n" : "## Step 0: Detect platform and base branch\n",
    localPreamble);

  if (reportOnly) {
    text = replaceBetween(text, "## Test Plan Context\n", "## Select Surfaces and Isolation\n",
      "## Test Plan Context\n\nPrefer a relevant repository or conversation test plan; otherwise use git diff analysis.\n\n");
    return replaceBetween(text, "### Write the checked report\n", "### Output Structure\n",
      "### Write the checked report\n\nWrite the checked report to `REPORT_FILE` in the owned report directory.\n\n");
  }

  text = replaceBetween(text, "## Prior Learnings\n", "## Phases 1-6: QA Baseline\n",
    "## Test Plan Context\n\nPrefer a relevant repository or conversation test plan; otherwise use git diff analysis.\n\n");
  text = replaceOnce(text,
    'qa-patterns.md\'s Phases 1-6 as techniques (touch: `$B device "iPhone 15"`, then `tap`),',
    "qa-patterns.md's Phases 1-6 as OpenCode Browse techniques,");
  text = replaceBetween(text, "### Refresh learnings for the component/page where the bug lives\n",
    "## Phase 8: Fix Loop\n", "---\n\n");
  text = replaceBetween(text, "Write the Output Structure report locally and copy the same content to project context:\n",
    "**Per-issue additions:**", "Write the Output Structure report in the owned report directory.\n\n");
  return replaceBetween(text, "## Capture Learnings\n", "## Additional Rules (qa-specific)\n", "");
}

function adaptExploration(text) {
  text = replaceOnce(text, "Read `sections/qa-patterns.md` in full.",
    "Read `sections/qa-patterns.md` in full. Both surface methods are relative to the installed `gstack-qa` skill.");
  text = replaceOnce(text, "Names used below (quote every path):",
    'For the helpers below, resolve `GSTACK_BIN="$(git rev-parse --show-toplevel)/.opencode/skills/local-gstack/bin"` in each shell that needs it. `DEADLINE_TOOL` and `EVIDENCE_TOOL` stand for those executable paths; invoke them directly, quoted, with their arguments. The helpers already invoke Bun with env and config loading disabled.\n\nNames used below (quote every path):');
  text = replaceBetween(text, "Bounded browsers:", "## 2. Probe loop\n",
    "For Browse, check `DEADLINE_TOOL status DEADLINE_FILE` before each target interaction. Use a tool timeout capped to the remaining milliseconds when supported. If a call cannot be bounded, do not dispatch it with insufficient time. Browse calls are not shell commands; record an overrun and leave unfinished checks not run. Never reset the clock. Deadline receipts are not target observations.\n\n");
  text = replaceOnce(text, "Guard if bounded; await completion.",
    "Use the applicable deadline rule; await completion.");
  text = replaceOnce(text, "   observationCommand: last completed probe's full outer command, including guard.",
    "   observationCommand: for Browse, the tool and arguments; for shell, the full outer command, including any guard.");
  text = replaceOnce(text, "   observed: its exact decoded child JSON (no wrapper/extra keys), or its full non-JSON text.",
    "   observed: the actual safe Browse result, or the decoded child JSON/full non-JSON text for shell.");
  text = replaceOnce(text, "   hypothesis: why nextCommand. nextCommand: exact command/request, guarded if bounded.",
    "   hypothesis: why nextCommand. nextCommand: exact tool and arguments or shell command/request, with any shell guard.");
  text = replaceOnce(text, "   Browser checkpoints use Write.",
    "   If functional QA is unbounded, use `--timeout-ms MS` in place of `--deadline DEADLINE_FILE` for follow-up captures too.\n   Browser checkpoints use Write. Include the URL and locator role/name or selector needed for replay; ref and tab IDs are session evidence, not reusable handles. If a result contains credentials or private data, retain only safe evidence and disclose any replay limits.");
  text = replaceOnce(text, "3. Run that exact probe; DEADLINE_TOOL enforces the deadline when bounded.",
    "3. Run that exact probe, using the applicable deadline rule above.");
  text = replaceOnce(text, "   Another input or a regression test is not that replay.",
    "   For Browse, recreate the initial tab state and resolve fresh refs for the same controls. Another input or a regression test is not that replay.");
  text = replaceOnce(text, "Write PROBE_DIR/annotations.json", "For each functional probe directory, write PROBE_DIR/annotations.json");
  text = replaceOnce(text, " (limits: non-empty string array, not an object; browser-only: evidence [])",
    " (limits: non-empty string array, not an object)");
  return text.replaceAll("`bun DEADLINE_TOOL ", "`DEADLINE_TOOL ").replaceAll("`bun EVIDENCE_TOOL ", "`EVIDENCE_TOOL ");
}

export function adaptMarkdown(file, text) {
  try {
    if (file === "gstack-qa/SKILL.md") text = adaptEntry(text, false);
    if (file === "gstack-qa-only/SKILL.md") text = adaptEntry(text, true);
    if (file.endsWith("/sections/exploratory.md")) text = adaptExploration(text);
    if (file.endsWith("/sections/browser-setup.md")) {
      replaceOnce(text, "# Browser setup\n", "");
      text = browserSetup;
    }
    if (file.endsWith("/sections/browser-verify.md")) {
      replaceOnce(text, "# Browser repair verification\n", "");
      text = browserVerify;
    }
    if (file.endsWith("/sections/qa-patterns.md")) {
      text = replaceBetween(text, " For browser-surface API probes:",
        "**No identifiable pages:**",
        "\n\nUse the documented local app URL or the supplied target. If the URL or ownership is unclear, ask before connecting. Select functional QA when the contract is an API rather than a user interaction.\n\n");
      text = replaceBetween(text, "## Workflow\n", "### Phase 6: Wrap Up\n", browserWorkflow + "\n");
      text = replaceOnce(text,
        "Follow BROWSER SETUP safety/sentinel rules: one AskUserQuestion listing non-LOCAL mutations per run, BEFORE acting. LOOK is not ACT.",
        "Follow Browser Setup and the scope section. Ask before externally mutating a remote target; user approval must identify the target and outcome.");
      text = replaceOnce(text,
        "**Never refuse to use the browser for a selected browser surface**, even backend-only app changes. Tests/curl cannot replace it. API/CLI/job/worker/webhook targets do not select it.",
        "Browser coverage requires OpenCode Browse. If blocked, mark it blocked rather than substituting shell requests or tests. API/CLI/job/worker/webhook targets do not require Browse.");
    }
    if (file.endsWith("/sections/test-bootstrap.md")) {
      text = replaceBetween(text, "With NO test evidence, research:\n", "| Runtime | Primary | Alternative |",
        "With no test evidence, use the repository's docs and identified runtime to make a recommendation:\n\n");
    }
    if (file.endsWith("/references/issue-taxonomy.md")) {
      text = replaceOnce(text, "sign out / switch in Aside and re-run the page scripts",
        "provide an appropriate session via OpenCode Browse handoff, then replay the relevant checks");
      text = replaceOnce(text, "consent first — browser rule 3", "consent first — see browser setup and scope");
    }
    const oldBackend = /\bAside\b|\$\{?B\b|browse\/dist|gstack-(?:as[i]de|browser-|skill-start|upgrade)|\/(?:setup-browser-cookies|open-gstack-browser|browse)\b|~\/\.(?:config\/opencode|gstack|claude)\b/i;
    const match = text.match(oldBackend);
    if (match) throw new Error(`unsupported browser/global runtime reference ${JSON.stringify(match[0])}`);
    return text.replaceAll(".jpg", ".png");
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}
