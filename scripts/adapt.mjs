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

function removeTail(text, anchor) {
  const start = text.indexOf(anchor);
  if (start < 0 || text.indexOf(anchor, start + anchor.length) >= 0) {
    throw new Error(`expected one final section starting with ${JSON.stringify(anchor)}`);
  }
  return text.slice(0, start);
}

const localPreamble = `## Shared preamble (load first)

Read \`sections/preamble.md\` in full beside this installed skill before proceeding,
unless the local-gstack QA preamble is already in context. Follow its OpenCode
decision gates, project context recovery, evidence and completion rules. This
entrypoint governs which writes are permitted. If the preamble is unavailable,
report the missing guidance and keep the caller's existing write restrictions.

`;

const priorLearnings = `## Prior Learnings

If the preamble resolved the current project directory and the caller permits
project reads, read its existing \`learnings.jsonl\`. Use relevant entries about
the scoped behavior, fixtures and previous failures as leads. Cite a matching
entry as "Prior learning applied: [key] (confidence N/10, from [date])" only
after checking today's behavior. Distinguish a missing store from a denied or
failed read. This lookup never creates a store or reads across projects.

`;

const testPlanContext = `## Test Plan Context

1. Use an explicit plan the user or caller supplied (path or conversation)
   first. Otherwise use the relevant approved plan already in conversation.
   Resolve relative paths in the project. If an explicit plan cannot be
   read or applied, say why and which requirements remain unknown; a fallback
   cannot satisfy a caller-required plan.
2. Otherwise look in the preamble's current project directory for the newest
   applicable test plan: \`*-eng-review-test-plan-*.md\` from
   \`/gstack-plan-eng-review\` or \`*-ship-test-plan-*.md\` from \`/gstack-ship\`'s
   coverage audit. Use the same sanitized branch supplied by the preamble.
   List candidates read-only in that directory, newest modified first; do not
   descend into other projects or follow symlinks:

   \`\`\`bash
   find "$PROJECT_DIR" -maxdepth 1 -type f -name "*-\${BRANCH}-*test-plan-*.md" -exec ls -1td {} +
   \`\`\`

   Run the listing only with a resolved, existing project directory and a
   known branch. Read candidates in order: check the plan's Branch, Repo and
   scope against the current work before using its approved requirements. A
   filename suffix alone can match a different branch. On detached HEAD, use
   an explicit plan; do not guess a branch match. If the directory or lookup
   cannot be read, report that the persisted plan lookup was unavailable.
3. If there is no usable plan, fall back to the user's scope, documented
   contracts and the relevant git diff (base and working tree when available).
   Distinguish no applicable plan from an unavailable lookup. If no base can be
   verified, use the available local changes or documented behavior and state
   that branch-diff coverage was unavailable.

Record the chosen plan path, conversation source or fallback and its limits in
the report. Map approved in-scope checks to charters before probing; report
pending decisions and blocked/not-run requirements separately. Neither a plan
nor a prior learning grants new target, mutation, test-edit or repair authority.

`;

const projectOutcome = `If the caller permits a project outcome copy in addition to the owned report,
copy the checked report to the preamble's project directory as
\`{user}-{branch}-test-outcome-{datetime}.md\`. Use \`git config user.name\` and
the resolved branch (fallbacks: \`unknown-user\` / \`detached\`); sanitize each
to letters, digits and hyphens. Use UTC \`YYYYMMDDTHHMMSSZ\` and a fresh suffix
on collision. Report any unavailable requested copy. Fixed destinations and
permissions take precedence; never create a second copy outside them.

`;

function adaptPreamble(text) {
  text = replaceBetween(text, "## Plan Mode Safe Operations\n", "### Format\n", `## Plan Mode Safe Operations

Follow OpenCode's current permissions and the caller's scope. Plan mode and
report-only QA cannot grant themselves a write or execution exception. Keep
out-of-scope and blocked actions pending; continue independent permitted steps.
Use OpenCode Browse for selected browser surfaces and repository-native tools
for selected functional surfaces.

## AskUserQuestion Format

Use OpenCode's \`question\` tool. If unavailable in an interactive session,
present the same decision in chat and wait. Without an interactive user, leave
approval, irreversible actions and scope decisions blocked; continue only
independent permitted work. Do not read preferences, set hooks or infer consent.

`);
  text = replaceBetween(text, "Accepted shortcuts leave a trail:", "`Pros / cons:` in question text;",
    "Record accepted coverage limits and what would close them in the QA report.\n\n");
  text = replaceOnce(text,
    "Keep the \`(recommended)\` label; AUTO_DECIDE depends on it.",
    "Keep the \`(recommended)\` label so the recommendation is clear.");
  text = replaceOnce(text,
    "\`(recommended)\` STAYS on the default option for AUTO_DECIDE.",
    "\`(recommended)\` stays on the default option.");
  text = replaceBetween(text, "when unsure): sequential \`D<N>.k\`", "**Full rule, worked examples, Hold/dependency semantics:**",
    "when unsure): sequential \`D<N>.k\` calls, each with its stakes, recommendation\nand clear option labels. Check dependencies between the questions and show\nthe assembled choice for confirmation.\n\n");
  text = replaceOnce(text, "$GSTACK_ROOT/docs/askuserquestion-split.md", ".opencode/skills/local-gstack/.runtime/docs/askuserquestion-split.md");
  text = replaceOnce(text, "$GSTACK_ROOT/docs/askuserquestion-cjk.md", ".opencode/skills/local-gstack/.runtime/docs/askuserquestion-cjk.md");
  text = replaceBetween(text, "- [ ] You are calling the tool", "- [ ] Non-ASCII characters",
    "- [ ] You are using OpenCode's question tool, or the interactive fallback above.\n");
  text = replaceBetween(text, "## Artifacts Sync (skill start)\n", "## Voice\n", "");
  text = replaceBetween(text, "## Context Recovery\n", "## Writing Style",
    `## Context Recovery

For optional plan and learning lookups, use the current checkout's project
state. Resolve the state only when project reads are in scope. In each shell
that needs the paths, run from the project being tested:

\`\`\`bash
REPO_ROOT="$(git rev-parse --show-toplevel)" || exit 1
GSTACK_STATE_ROOT="$REPO_ROOT/.gstack/local-gstack"
GSTACK_BIN="$REPO_ROOT/.opencode/skills/local-gstack/.runtime/bin"
SLUG="$("$GSTACK_BIN/gstack-qa-slug" --get SLUG)" || exit 1
BRANCH="$("$GSTACK_BIN/gstack-qa-slug" --get BRANCH)" || exit 1
PROJECT_DIR="$GSTACK_STATE_ROOT/projects/$SLUG"
printf 'PROJECT_DIR: %s\\nBRANCH: %s\\n' "$PROJECT_DIR" "$BRANCH"
\`\`\`

\`gstack-qa-slug\` uses the same project and branch identity as the engineering
review's \`gstack-slug\` without updating its cache. Do not use the write-capable
slug helper, global state, telemetry or synchronization as fallback. Validate
that the resolved project directory stays inside this checkout before using
it. Missing checkout/helper/state is an optional context limit; continue
independent QA. After compaction, recover the current run's selected plan,
scope, charters and retained evidence from their established paths.

`);
  text = replaceOnce(text, " (skip entirely if \`EXPLAIN_LEVEL: terse\` appears in the preamble echo OR the user's current message explicitly requests terse / no-explanations output)",
    " (respect the user's requested level of detail)");
  text = replaceOnce(text, "Curated jargon list lives at \`$GSTACK_ROOT/scripts/jargon-list.json\`.",
    "The installed jargon list is at \`.opencode/skills/local-gstack/.runtime/scripts/jargon-list.json\`.");
  text = replaceOnce(text, "Consider escalation or /context-save.", "Consider escalating with retained evidence.");
  text = replaceOnce(text, "- Wait on CI with one \`gstack-pr-wait <n> --until green\` call, never a poll loop or \`gh pr checks --watch\`.\n", "");
  text = replaceBetween(text, "## Operational Self-Improvement\n", "## Plan Status Footer\n",
    `## Operational Self-Improvement

Look for a durable, verified observation that would save time in another run.
Record it in the report. The entrypoint's write policy governs any separate
project note: require an authorized repository-local destination and permitted
write tool. No automatic memory, config changes or sync. If there is nothing
durable, say so briefly.

`);
  return removeTail(text, "## Plan Status Footer\n");
}

// Keep the plan producer's identity and cache lookup rules, but remove all
// write paths that can run during its identity lookups. The other upstream
// modes stay unreachable so QA-only can use this without state permission.
export function adaptQaSlug(text) {
  text = replaceOnce(text, "set -euo pipefail\n", `set -euo pipefail

if [[ "$#" != 2 || "$1" != --get || ( "$2" != SLUG && "$2" != BRANCH ) ]]; then
  echo "Usage: gstack-qa-slug --get SLUG|BRANCH" >&2
  exit 2
fi
QA_REPO_ROOT="$(git rev-parse --show-toplevel)" || exit 1
export GSTACK_STATE_ROOT="$QA_REPO_ROOT/.gstack/local-gstack"
for dir in "$QA_REPO_ROOT/.gstack" "$GSTACK_STATE_ROOT" "$GSTACK_STATE_ROOT/slug-cache"; do
  if [[ -L "$dir" ]]; then
    echo "gstack-qa-slug: refusing symlinked project state" >&2
    exit 1
  fi
done
`);
  text = replaceBetween(text, "_write_cache_entry() {", 'if [[ -n "$MARKER_ROOT" ]]; then\n  PROJECT_ROOT=',
    "_write_cache_entry() { :; }\n");
  text = replaceBetween(text, "# A worktree whose own pre-#2767 entry", "# One notice on the resolve", "");
  text = replaceOnce(text, '  if [[ "$MODE_ARG" == BRANCH ]]; then printf \'%s\\n\' "$BRANCH"; else printf \'%s\\n\' "$SLUG"; fi',
    `  if [[ "$MODE_ARG" == BRANCH ]]; then
    printf '%s\\n' "$BRANCH"
  else
    case "$SLUG" in ""|.|..) exit 1 ;; esac
    printf '%s\\n' "$SLUG"
  fi`);
  // The only supported modes return above; omit the unreachable writers.
  return removeTail(text, '\nFORMER_FILE="$GSTACK_STATE_ROOT/projects/$SLUG/.former-slugs"\n') + "\n";
}

function adaptEntry(text, reportOnly) {
  const skill = reportOnly ? "qa-only" : "qa";
  text = replaceOnce(text, `\nname: ${skill}\n`, `\nname: gstack-${skill}\n`);
  text = replaceBetween(text, "## Shared preamble (load first)\n",
    reportOnly ? "# /qa-only: Report-Only QA Testing\n" : "## Step 0: Detect platform and base branch\n",
    localPreamble);

  if (reportOnly) {
    text = replaceBetween(text, "## Test Plan Context\n", "## Select Surfaces and Isolation\n",
      testPlanContext + priorLearnings);
    text = replaceOnce(text, "**NEVER fix anything or change product tests.** Write only reports, evidence and\nowned temporary fixtures; the Additional Rules below define these limits.",
      "**NEVER fix anything or change product tests.** Write only authorized reports,\nevidence, owned temporary fixtures and explicitly permitted learning notes.\nThe Additional Rules and reporting procedure define these limits.");
    return replaceBetween(text, "### Write the checked report\n", "### Output Structure\n",
      "### Write the checked report\n\nWrite the checked report to `REPORT_FILE` in the owned report directory.\n\n" + projectOutcome);
  }

  text = replaceBetween(text, "## Prior Learnings\n", "## Test Plan Context\n", priorLearnings);
  text = replaceBetween(text, "## Test Plan Context\n", "## Phases 1-6: QA Baseline\n", testPlanContext);
  text = replaceOnce(text, "If all fail, fall back to `main`.",
    "If all fail, verify any documented local base ref before using it. Without a verified base, report that branch-diff coverage is unavailable.");
  text = replaceOnce(text,
    'qa-patterns.md\'s Phases 1-6 as techniques (touch: `$B device "iPhone 15"`, then `tap`),',
    "qa-patterns.md's Phases 1-6 as OpenCode Browse techniques,");
  text = replaceBetween(text, "### Refresh learnings for the component/page where the bug lives\n",
    "## Phase 8: Fix Loop\n", `### Refresh learnings for the component/page where the bug lives

Before the fix loop, look for notes specific to the reproduced component or
page in the same project learning store, if available. Reuse the prior Read
when it contains the relevant entries. Name an applicable note or continue;
neither an old note nor a missing one changes the diagnosis and repair gates.

---

`);
  text = replaceBetween(text, "Write the Output Structure report locally and copy the same content to project context:\n",
    "**Per-issue additions:**", "Write the Output Structure report in the owned report directory.\n\n" + projectOutcome);
  return replaceBetween(text, "## Capture Learnings\n", "## Additional Rules (qa-specific)\n",
    `## Capture Learnings

Keep a verified, reusable observation in the report. If the caller authorizes
the project learning store, append a sanitized note to the existing
\`learnings.jsonl\` format using the permitted file tool. Preserve existing
entries. Use \`skill\` (qa), \`type\`, \`key\`, \`insight\`, \`confidence\` (1–10),
\`source\`, \`ts\` (ISO UTC) and relevant repo-relative \`files\`. Capture a
pattern, pitfall or operational finding that would save work on a later run.
If the store or permitted append interface is unavailable, keep the note in
the report. Do not use a logging helper that also enqueues synchronization.

`);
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

function adaptWorstCase(text) {
  text = replaceOnce(text, "and RTL when the app supports them (a dark theme, an RTL locale or `dir` handling).\n",
    "and RTL when the app supports them (a dark theme, an RTL locale or `dir` handling).\n" +
    "Set each size with `browse.emulate` in an owned tab (`viewport: {width, height,\n" +
    "deviceScaleFactor}`) and reset the emulation when done.\n");
  text = replaceBetween(text, "Dark without an app toggle:", "RTL without a locale switch:",
    "Dark without an app toggle: `browse.emulate` with `colorScheme: \"dark\"`.\n");
  // The runtime's design-lint renders pages with gstack's own browser, which
  // local-gstack doesn't include; the Browse checks above cover the states.
  return replaceBetween(text, "Lint each URL-reachable state.", "## 5. Report\n",
    "Record \"design-lint not run: OpenCode Browse checks only\" for every state; the\n" +
    "runtime's design-lint cannot render pages without gstack's own browser.\n\n");
}

export function adaptMarkdown(file, text) {
  try {
    if (file === "gstack-qa/SKILL.md") text = adaptEntry(text, false);
    if (file === "gstack-qa-only/SKILL.md") text = adaptEntry(text, true);
    if (file.endsWith("/sections/preamble.md")) text = adaptPreamble(text);
    if (file.endsWith("/sections/exploratory.md")) text = adaptExploration(text);
    if (file.endsWith("/sections/worst-case.md")) text = adaptWorstCase(text);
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
      text = replaceOnce(text, "Take a screenshot (the Read-a-page script; `annotatedScreenshot(pg)` when you need ref labels).",
        "Take a `browse.screenshot` (with `labels: true` when you need numbered controls).");
      text = replaceOnce(text, "Print `CONSOLE_ERRORS=` after interactions. Any new JS errors or failed requests?",
        "Start `browse.console` before the interaction, read it afterwards, then stop it. Any new JS errors or failed requests?");
    }
    const oldBackend = /\bAside\b|\$\{?B\b|browse\/dist|gstack-(?:as[i]de|browser-|skill-start|upgrade)|\/(?:setup-browser-cookies|open-gstack-browser|browse)\b|~\/\.(?:config\/opencode|gstack|claude)\b|CONSOLE_ERRORS=|SAVED=|saveArtifact\(|annotatedScreenshot\(|GSTACK_STEP_OK|Read-a-page script/i;
    const match = text.match(oldBackend);
    if (match) throw new Error(`unsupported browser/global runtime reference ${JSON.stringify(match[0])}`);
    return text.replaceAll(".jpg", ".png");
  } catch (error) {
    throw new Error(`${file}: ${error.message}`, { cause: error });
  }
}
