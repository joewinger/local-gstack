import { change, cut } from "./browser-phases.mjs";

const readPage = `Open a fresh \`about:blank\` tab with the exact approved origin(s).
Start \`browse.console\` before navigating to the target in that tab, then
inspect the returned URL/status and a fresh \`browse.snapshot\`. Use read-only
\`browse.eval\` for the navigation entry (\`performance.getEntriesByType("navigation")[0]?.toJSON()\`)
or bounded visible text. Read and stop console capture. A disconnected or
blocked tab leaves required checks unverified.`;

export function adaptBrowserContracts(file, text) {
  if (["gstack-land-and-deploy/SKILL.md", "gstack-land-and-deploy/sections/canary.md"].includes(file)) {
    text = change(text, "Smoke: the Aside script below; `responseStatus` in `NAV=` must be 200",
      "Smoke: verify the document HTTP status is 200 and the expected page is rendered");
    text = cut(text, "**Full canary sequence**", "If any fail:", `**Canary sequence — OpenCode Browse**

${readPage}

- **Smoke:** The final URL must be the intended target; require HTTP 200 and
  real expected content. Read \`browse.navigate\`'s status first; use a
  nonzero Navigation Timing \`responseStatus\` only if available on the same
  document. Unknown status, a login wall, challenge, or intercepted
  navigation leaves the check unverified unless it is itself the expected
  behavior. Confirmed bad status or missing expected content is a failure.
- **Backend and full:** Include actual JavaScript errors, uncaught
  exceptions, and critical resource failures from \`browse.console\`.
  Include \`loadEventEnd - startTime\` (must be under 10 seconds) only after
  load is observed and the value is positive; unavailable timing is
  unverified. Inspect bounded visible text or a snapshot for error/blank states.
- **Full:** Save \`post-deploy.png\` (full page) and
  \`post-deploy-annotated.png\` (\`labels: true\`, viewport) with
  \`browse.screenshot\` beneath a fresh target-specific run directory under
  \`.gstack/deploy-reports/\`. Read the files at their actual returned paths.
Close the owned tab after the last evidence capture.

Assess only checks required by the selected depth; mark checks outside
scope N/A. All required checks pass: record HEALTHY for this target.
Staging returns through Step 5a's chosen A/C route; production goes to Step 9.
Preserve deployment uncertainty. Browser or evidence unavailability is
INCONCLUSIVE, never a site failure; report why and offer an authorized
recheck or a report with verification pending. Do not route unavailable
evidence through the rollback prompt. Keep the independent deployment
status and use Step 9's unverified verdict when reporting this outcome.`);
    text = change(text, "If any fail: show the evidence", "If any required check is confirmed to fail: show the evidence");
    if (file.endsWith("/SKILL.md")) {
      text = change(text, "Matching production deployment PASSED but canary skipped/unavailable",
        "Matching production deployment PASSED but canary skipped, unavailable or inconclusive");
      text = change(text, '"verification":"<HEALTHY/DEGRADED/SKIPPED>","staging_status":"<VERIFIED/DEGRADED/SKIPPED/N/A>"',
        '"verification":"<HEALTHY/DEGRADED/INCONCLUSIVE/SKIPPED>","staging_status":"<VERIFIED/DEGRADED/INCONCLUSIVE/SKIPPED/N/A>"');
    }
  }
  if (file === "gstack-design-review/SKILL.md") {
    text = text.replaceAll("Check the Aside browser", "Check OpenCode Browse");
    text = cut(text, "1. Open the target URL in Aside", "3. Write the **First Impression**", `1. Open the authorized target at desktop size in OpenCode Browse. Take a fresh
   snapshot and capture a full-page \`first-impression.png\` under
   \`$REPORT_DIR/screenshots\` with \`browse.screenshot\`.
2. Inspect the file at its returned path. Confirm the final URL and page
   state against Auth Detection (Phase 3) before critiquing the page.`);
    text = cut(text, "One Aside script;", "Structure findings as", `Use read-only \`browse.eval\` on the rendered page. Sample up to 500
visible elements. Return JSON with font-family counts; deduplicated text
and background colors (omit fully transparent values); a sample of computed
padding and margin values; each H1–H6's text, size and weight; and up to 20
interactive elements whose visible target width or height is below 44 px.
Include navigation timings if available. Cite observed values in the audit.`);
    text = cut(text, "For each page in scope, two Aside scripts.", "### DOM dump", `For each page in scope:

1. ${readPage.replaceAll("\n", "\n   ")}
2. Capture \`{page}-annotated.png\` with \`browse.screenshot\` and
   \`labels: true\` at desktop size. Preserve the response and load evidence.
3. In the same tab, use \`browse.emulate\` at mobile 375×812, tablet
   768×1024, and desktop 1440×900. Take full-page PNGs
   \`{page}-mobile.png\`, \`{page}-tablet.png\`, and \`{page}-desktop.png\`
   beneath \`$REPORT_DIR/screenshots\` once the layout settles at each size.
   Inspect all three returned paths. Reset emulation or close the tab
   after the last check, including the DOM dump when required.`);
    text = text.replace("<SAVED= or DUMP= path>", "<verified private DOM dump path>");
    text = cut(text, "Check the `URL=` line every script prints.", "\n---", `Check each navigation's final URL and fresh snapshot. If the page shows
a login wall (often \`/login\`, \`/signin\`, \`/auth\` or \`/sso\`), use
\`browse.handoff\` and wait for the user to sign in. Verify the resulting
account/page before continuing. Never type or copy credentials.`);
    text = cut(text, "Walk 2-3 key user flows", "Evaluate response feel", `Walk 2–3 key user flows and evaluate the feel. Keep a snapshot before
and after each approved action, use fresh refs for clicks or input, and
verify explicit expected text, URL or state with \`browse.wait_for\`.
Capture \`flow-<name>-step-1.png\` and \`flow-<name>-result.png\` under
\`$REPORT_DIR/screenshots\`. Compare state with \`browse.snapshot\` diff
and review any new console errors. Only perform externally mutating
actions within the user's approved scope.`);
    text = text.replace("`pg.getByText(...)`", "a stable text locator or screenshot coordinates");
    text = change(text, "annotate (`annotatedScreenshot(pg)`) to highlight elements",
      "use `browse.screenshot` with `labels: true` to highlight interactive controls when useful");
    text = text.replace("each `SAVED=` file", "each file at the returned screenshot path");
    text = text.replace("`await pg.evaluate(() => getComputedStyle(document.querySelector(\"h1\")).textWrap)`",
      '`browse.eval` with `() => getComputedStyle(document.querySelector("h1")).textWrap` when an H1 is present');
    text = text.replace('`await pg.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)`',
      '`browse.emulate` with reduced motion, then inspect the rendered behavior');
    text = cut(text, "Re-run the Phase 3 read script on the affected page", "### 8e. Classify", `Repeat the Phase 3 Browse check on the affected page. Save a full-page
PNG at \`$REPORT_DIR/screenshots/finding-NNN-after.png\` and inspect it
next to the before shot. Compare actual console entries with the
baseline; a new critical error is a regression. If the screenshot or
console observation is unavailable, state which evidence is pending.
Every fix gets a **before/after screenshot pair**.`);
  }
  if (file === "gstack-design-review/sections/craft-audit.md") {
    text = cut(text, "With a URL, save the page", "\n", `With a URL, use the inspected OpenCode Browse tab and the installed
\`$GSTACK_ROOT/lib/dom-dump.js\` arrow function in \`browse.eval\`. Store a
complete sanitized result as \`{page}.page.html\` in a fresh private
\`mktemp -d\` directory; substitute its actual path below. If unavailable or
truncated, mark the probe blocked. Delete this private evidence after the
check, never copy it into the report. With no running app, use the page's
HTML file in the repository.`);
  }
  if (file === "gstack-design-review/sections/build-loop.md") {
    text = cut(text, "### 2. Preflight", "### 3. Rounds", `### 2. Preflight (before any round)

Check \`browse.status\`; open the preview in an owned tab scoped to the
approved loopback origin or explicitly authorized remote origin. Verify
the response and the inventory's expected state. If the preview cannot
be reached, start or repair the owned preview and recheck once.
For the owned fixture preview only, use a bounded read-only \`browse.eval\`
to GET \`/api/__gstack-preview\` with \`redirect: "error"\`. Require status
204 and response header \`x-gstack-preview: ready\`; verify the app routes
the changed action through fixtures, including any external API paths,
before driving it. If routing is unknown, observe those states only.

The shell's \`gstack-design-build preflight\` and rendered lint cannot
drive this Browse tab or certify live rendering. Complete the manual
checks and report the automated receipt as incomplete or unrendered
when it cannot verify them; never promote screenshots to rendered lint.`);
    text = change(text, 'states by their steps). Aside: `gstack-aside-repl --out` the\n   `SHOT:` path\'s folder (rule 8); $B: /tmp, then cp it to the `SHOT:` path.',
      'states by their steps). Use OpenCode Browse: scope and navigate the tab,\n   emulate the stated viewport, verify the expected state, and use\n   `browse.screenshot` with the exact `SHOT:` path. Inspect the returned file.');
    text = change(text, "An incomplete state (a code in `app.states[]`) is a harness problem, not a\nround: fix its named cause and rerun it.",
      "An incomplete state retains its actual reason in the report. If the cause is the shell renderer's lack of Browse access, continue manual checks and do not retry the unrenderable lint.");
  }
  if (file === "gstack-design-shotgun/SKILL.md") {
    text = cut(text, "of the page the user named, in Aside", "**Generate every variant", `of the named page (PNG, the format the evolve step reads). Open the
authorized page in OpenCode Browse, confirm its final URL and page state,
then call \`browse.screenshot\` with \`fullPage: true\` and path
\`$_DESIGN_DIR/current.png\`. Inspect the image at the returned path so the
user sees what you're evolving from. If the capture is unavailable, ask
for a user-provided screenshot or mark the evolve evidence blocked.`);
    // Live mode (sections/live-variants.md, inlined for OpenCode).
    text = change(text, "Open the page (Aside, or `$B` when Aside is not ready). For each version: it renders,\n" +
      "the console has no errors, and its number key shows it. Save one screenshot per version\n" +
      "to `$_DESIGN_DIR/V<n>.png` and Read each.",
    "Open the page in OpenCode Browse, with `browse.console` started before the load. For\n" +
      "each version: it renders, the console has no errors, and its number key shows it. Save\n" +
      "one screenshot per version with `browse.screenshot` at path `$_DESIGN_DIR/V<n>.png` and\n" +
      "read each image at the returned path.");
  }
  if (file === "gstack-devex-review/SKILL.md") {
    text = change(text, "One `aside repl` script per flow, each re-opening from the URL.",
      "Use an owned origin-scoped tab per flow and inspect, act, then verify in OpenCode Browse.");
    text = change(text, "Open the docs/landing page with the Aside read script from the cookbook (console errors,\nsnapshot, screenshot, text). Read the `SAVED=` screenshot.", `${readPage}
Save the docs/landing screenshot to a fresh report path and inspect the
returned file. Retain actual console, snapshot and visible-text evidence.
Close the owned tab after the last check.`);
    text = text.replace("Aside can test", "OpenCode Browse can test").replace("Aside CANNOT test", "OpenCode Browse cannot test");
    text = text.replace("the Aside error pages", "inspect error pages in OpenCode Browse");
    text = change(text, 'Navigate the docs structure in Aside (search is `pg.fill(<search selector>, <query>)`,\nthen `pg.locator(<search selector>).press("Enter")` — or `pg.getByRole("searchbox").press("Enter")`,\nor a click — then `snapshot`):', `Navigate the docs structure in OpenCode Browse. Use snapshot refs for
\`browse.fill\` and \`browse.press\` (Enter), or click the search button;
verify the results with a new snapshot:`);
    text = change(text, "Aside stays on the docs origin (browser\nrule 2): confirm the links are PRESENT in the Step 1 snapshot or with the same-origin links\nscript from the cookbook, and audit GitHub via `gh` in bash.", `Keep the Browse tab on the authorized docs origin: confirm the links
are present in the Step 1 snapshot or read their href values with a
bounded \`browse.eval\`, and audit GitHub via \`gh\` in Bash.`);
  }
  if (file === "gstack-ship/sections/capy-pr.md") {
    text = change(text, "with the browse\n     flow, or your host's browser, at the same size.",
      "with OpenCode Browse at the same viewport and scale.");
    text = change(text, '`unavailable (…)`: screenshot the printed `shot.html` with your\n   own browser at 880 px wide and use that PNG.',
      '`unavailable (…)`: serve only the output folder on loopback and inspect the printed `shot.html`\n   in OpenCode Browse at 880 px wide. Save and use the actual returned PNG path.');
  }
  if (file === "gstack/SKILL.md") {
    text = text.replace(" (fallback browser; on Aside the tabs are already visible)", "")
      .replace(" (fallback browser; Aside already has the sessions)", "")
      .replaceAll(" (fallback browser)", "")
      .replace("User asks to import cookies for authenticated testing", "User asks to set up or verify an authenticated browser session")
      .replace('User asks to share the browser with another agent, "pair OpenClaw/Codex with my browser"', 'User asks to coordinate browser access with another agent');
  }
  if (file === "reference/howto-diagrams-and-formats.md") {
    text = `# Diagrams and document exports

Use \`/gstack-diagram\` to author or render Mermaid and Excalidraw. The
installed self-contained renderer is
\`.opencode/skills/local-gstack/.runtime/lib/diagram-render/dist/diagram-render.html\`.
Follow the skill for offline staging, editable scene export and verification
through OpenCode Browse. Flowcharts and sequence diagrams can convert to
editable elements; other diagram types may produce an image-only scene.

Use \`/gstack-make-pdf\` to assemble print-ready HTML. Keep editable diagram
sources alongside the document and embed the verified SVG as a local asset.
Fit images to the content box and check wide figures at the intended page
size. Use an available document export or user handoff to print PDF; Browse
print-style emulation is useful for preview but does not create the PDF.
For Word, use a native export that preserves headings, lists, and tables.
`;
  }
  if (file === "reference/howto-preview-a-frontend.md") {
    text = text.replaceAll("node $P ", 'node "$P" ');
    text = text.replace(/`preflight` prints `mutations=fixtures-only` only[\s\S]*?The Vite/m,
      `Confirm the running fixture route at each preview origin: make a read-only
  GET to \`/api/__gstack-preview\` with redirects rejected, and require HTTP
  204 and \`x-gstack-preview: ready\`. Confirm the app's changed actions
  actually route through those fixtures before driving them. An unknown
  fixture route or external API configuration means observation only. The Vite`);
    text = text.replace(/^\| `preflight --inventory [^\n]*$/m,
      "| OpenCode Browse preflight | Check that Browse is connected, confirm the target origin is approved, and verify each preview URL reaches its expected state. The shell preflight cannot attest Browse access. |");
  }
  return text;
}
