// Skills whose purpose was tied to the old browser's operator interface.
// Keep their command IDs and replace that interface with OpenCode equivalents.
export const browserSkills = {
  "gstack-browse": ["Drive the browser through OpenCode Browse", `Use for interactive web browsing, inspection and verification. Establish the
target, allowed origins, and whether the task is read-only. Use \`browse.status\`,
\`browse.navigate\`, and \`browse.snapshot\`; act on live refs, then inspect again.
Use purpose-built tools for input, screenshots, console, network and waits.
Use \`browse.eval\` for narrow read-only DOM checks when no narrower tool exists.
Use handoff for user-only steps. Verify outcomes; close your owned tabs.`],
  "gstack-open-gstack-browser": ["Open a visible tab with OpenCode Browse", `Check \`browse.status\`. If needed, show the user the connection step returned
by Browse. With a URL, open it in the chosen connected browser using
\`browse.navigate\` and verify the URL and title with a snapshot. With no URL,
ask for the target or report the connected browser. The user can inspect or
lend a tab in the Browse extension; use handoff when their intervention is
needed. Close tabs you opened unless the user wants to keep one.`],
  "gstack-setup-browser-cookies": ["Use a signed-in browser session through OpenCode Browse", `Check \`browse.status\` and open the authorized site in the appropriate connected
browser profile. If a session is missing, use \`browse.handoff\` so the user can
sign in themselves; verify the resulting account or page with a fresh
snapshot. Never request, copy, export or inspect cookies or credentials.`],
  "gstack-pair-agent": ["Coordinate browser work with another agent through OpenCode Browse", `Confirm the other agent, its task, permitted origin and actions. Have each
agent use its own Browse connection and open its own scoped tabs. If the user
wants to provide a tab, ask them to lend it through the Browse extension and
explicitly designate the recipient. Verify that each agent can inspect its
assigned page. Do not share credentials, relay tokens or the same writable
tab among agents; report remote connection setup as blocked if the other
agent has no Browse access.`],
  "gstack-scrape": ["Extract structured data from a page with OpenCode Browse", `Ask for the URL and fields if unclear. Use a read-only Browse tab and exact
allowed origins. Snapshot first; use narrow read-only evaluation for
structured fields when necessary. Preserve record boundaries, distinguish
missing from empty values, and follow approved pagination with bounded work.
Do not submit forms or perform external mutations. Verify a sample against
the page. Return the requested JSON, CSV or table, including source URLs and
coverage limits. Use /gstack-skillify if the user wants a reusable workflow.`],
  "gstack-skillify": ["Save a verified Browse workflow as a reusable project skill", `Require an observed successful scrape or an explicitly demonstrated flow.
When steps are unknown, use \`browse.demonstrate\` with the user's consent.
Extract stable role/name or CSS locators, typed inputs, allowed origins,
output schema and explicit success checks. Keep secrets, personal data and
live session IDs out of written files. Replay against authorized synthetic
or public data and report what was actually verified. Stage a
\`.opencode/skills/<name>/SKILL.md\` and optional synthetic fixtures only after
the user approves its name, scope and trigger. Validate that the skill can be
loaded and defaults to read-only actions; report any unverified paths.`],
  "gstack-upgrade": ["Upgrade the repository's pinned local-gstack release", `Read \`local-gstack.lock.json\` and the package manifest. Compare against a
versioned local-gstack GitHub release; present its version, upstream pin and
changes. After approval, install the exact release tarball with Bun, then run
\`bun run local-gstack install --update\`. Verify the pin and list the files the
repo should commit. When the user asks only to check, make no changes. This
upgrade applies to the current repo.`],
  "gstack-make-pdf": ["Prepare publication-quality documents from Markdown", `Read the Markdown and its local assets. Preserve headings, links, tables, code
and citations. Build a self-contained print-ready HTML document with CSS
\`@media print\` and page breaks; use embedded assets and convert supported
diagrams before printing. Use OpenCode Browse to preview the rendered HTML
from an owned loopback preview when available. Check page widths, margins,
overflow and legibility. Browse does not export PDFs directly: hand the
preview to the user to save as PDF via the browser's Print action, or deliver
the HTML and mark the requested PDF as pending. Use an available native
document export for Word when the user requests it. Never claim an export
that does not exist.`],
  "gstack-diagram": ["Create editable diagrams and verify their render", `Determine the diagram's purpose and audience. Draft Mermaid source and
editable Excalidraw JSON with matching labels, edges and grouping. Keep
source and outputs together. Use the bundled diagram render page through an
owned, scoped loopback preview in OpenCode Browse to inspect the diagram.
Once \`#status\` says ready, call \`window.__renderMermaid(id, text)\` via
\`browse.eval\` for SVG and \`window.__mermaidToExcalidraw(text)\` for an
editable scene. For existing Excalidraw input, use
\`window.__excalidrawToSvg(sceneJson)\`. Transfer only complete results to
files. Use \`window.__rasterize(svg, width)\` for PNG data when it can be
transferred intact, or capture and label a Browse screenshot. Verify rendered
labels and directionality before delivering. Report unavailable formats.`],
  "gstack-benchmark": ["Measure browser performance and compare baselines", `Select authorized URLs, viewport and scenario. Check Browse connectivity;
open each page with an exact origin and collect repeated navigation and
resource timings from \`performance.getEntriesByType\` via \`browse.eval\`.
Keep observations under \`.gstack/benchmark-reports/\` or the requested path.
With \`--baseline\`, save target URL, environment, sample count and median and
range per metric. For comparisons, match environment, scope, cache policy
and metric definitions; show deltas and variance, flag results exceeding
the requested budget, and name the slowest observed resources. Do not report
simulated Core Web Vitals or infer unmeasured latency. With \`--trend\`, compare
compatible prior baselines. Close owned tabs.`],
  "gstack-canary": ["Watch a deployment's browser health", `Identify the deployment URL, critical flows, baseline, and finite monitoring
window. Confirm scope before probing. With OpenCode Browse, check HTTP
navigation, accessible page state, console errors, transitions and
screenshots. Verify each flow against explicit expected outcomes on the same
viewport and account; compare compatible baseline images via
\`browse.screenshot_diff\`. \`--baseline\` captures current observations for
later comparisons. Repeat on the agreed cadence, unless interrupted;
do not perform unapproved external mutations. Report confirmed regressions,
evidence, timing, and any blocked coverage separately. Retain the old
baseline unless the user authorizes replacing it.`],
};
