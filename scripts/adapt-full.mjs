import { browserSkills } from "./browser-skills.mjs";
import { adaptBrowserPhases, change, cut as replaceSection } from "./browser-phases.mjs";
import { adaptBrowserContracts } from "./browser-contracts.mjs";

// A shell variable named B in an unrelated expression (e.g. ${B%% *} in
// version comparison) is not a browser command.
const oldBrowser = /\bAside\b(?! from\b)|\baside(?:\.com| (?:repl|exec|skills))\b|\b(?:ASIDE_[A-Z_]+|NEEDS_ASIDE|BROWSER_UNAVAILABLE|_aside_exec)\b|ENGINE=(?:aside|browse)|`\$(?:B\b|\{B\})(?=[ `])|(?:^|\$\(|[;|&])[\t ]*"?\$(?:B|\{B\})"?[ \t]+[-a-z][\w-]*|\b(?:gstack-(?:aside[\w-]*|browser-(?:ensure|check)|render(?:\.ts)?|motion-(?:capture\.ts|encode))|browse\/dist\/[\w.-]+)\b|\bgstack(?:'s own|'s)? (?:headless |bundled )?browser\b/m;
const oldBrowserOutput = /\b(?:GSTACK_STEP_OK\b|CONSOLE_ERRORS=|SAVED=|saveArtifact\(|annotatedScreenshot\(|(?:pg|page)\._sendToTarget\(|post-deploy\.jpg\b)|(?:^|[`"\s])NAV=/m;
const runtimePath = ".opencode/skills/local-gstack/.runtime";
const runtimeInit = `_GSTACK_REPO="$(git rev-parse --show-toplevel)" || exit 1
GSTACK_ROOT="$_GSTACK_REPO/${runtimePath}"
GSTACK_BIN="$GSTACK_ROOT/bin"
export GSTACK_STATE_ROOT="$_GSTACK_REPO/.gstack/local-gstack"`;
const generatedPaths = /(?:~|\$HOME|\$\{HOME\})\/(?:\.config\/opencode|\.claude)\/skills\/gstack(?=\/|["'`\s;}):,]|$)/g;
const statePath = /~\/\.gstack(?=\/|[\s"'`}\]);,:<>]|$)/g;

function adaptProjectPrompts(file, text) {
  if (file === "gstack-autoplan/plan-eng-review.md" && text.includes(" | `sections/review-sections.md` |")) {
    // A copied methodology retains the sibling's sections, not autoplan's.
    text = change(text, " | `sections/review-sections.md` |", " | `../gstack-plan-eng-review/sections/review-sections.md` |");
  }
  if (["gstack-plan-ceo-review/SKILL.md", "gstack-plan-devex-review/SKILL.md", "gstack-autoplan/SKILL.md"].includes(file)) {
    const remoteSlug = /~\/\.config\/opencode\/skills\/gstack\/browse\/bin\/remote-slug(?= 2>\/dev\/null \|\| basename)/g;
    if ([...text.matchAll(remoteSlug)].length !== 2) {
      throw new Error(`${file}: expected two legacy design-document slug lookups`);
    }
    text = text.replace(remoteSlug, () => '"$GSTACK_BIN/gstack-slug" --get SLUG');
  }
  if (file !== "gstack-setup-gbrain/SKILL.md") return text;

  text = change(text, "`~/.gstack-artifacts-remote.txt`", "`$GSTACK_STATE_ROOT/.gstack-artifacts-remote.txt`");
  text = change(text, 'gstack-artifacts-init --url-form-supported "$URL_FORM"\n', 'gstack-artifacts-init --url-form-supported "$URL_FORM" || exit $?\n');
  text = replaceSection(text, "**Scope honesty:**", "**Audience:**", `**Scope:** Gbrain engine setup, this project's artifacts sync, and MCP
registration are separate decisions. No global agent configuration changes
are implied by running this skill or choosing a brain mode.`);
  text = change(text, "on the user's machine so that this coding agent (typically\nClaude Code) can call it as both a CLI and an MCP tool.",
    "on the user's machine for CLI use and optional MCP access from OpenCode.");
  text = change(text, "Then jump to Step 5a (MCP registration; the new PGLite engine is registered as\nlocal-stdio).",
    "Then jump to Step 5a to offer optional MCP registration for the new local PGLite engine.");
  text = replaceSection(text, "The bearer token (`GBRAIN_MCP_TOKEN`) stays", "### Switch", `Use \`GBRAIN_MCP_TOKEN\` only from an authorized secret environment. Do
not echo the value, pass it on argv, or store it in agent config. Endpoint
verification is separate from optional registration in Step 5a.`);
  text = replaceSection(text, "## Step 5a: Register", "## Step 6: Per-remote policy", `## Step 5a: Optional MCP registration

Ask whether the user wants to register gbrain for **this OpenCode project**
or leave MCP unconfigured. Check existing configuration and connection with
\`opencode mcp list\`. Reuse a matching registration; if an existing entry
points elsewhere, ask before replacing it. Confirm the exact endpoint or
command and configuration file before applying an approved change.

- **Local stdio:** from the project root, with \`GBRAIN_BIN\` resolved to the
  absolute path of the working gbrain CLI, use
  \`opencode mcp add gbrain -- "$GBRAIN_BIN" serve\`.
- **Remote HTTP (Path 4):** use the verified endpoint. For bearer-only
  authentication, merge a \`gbrain\` entry under the existing project config's
  \`mcp.servers\`: \`type: "remote"\`, the approved \`url\`, \`oauth: false\`,
  and \`headers: { "Authorization": "Bearer {env:GBRAIN_MCP_TOKEN}" }\`.
  The user supplies the token to the OpenCode process environment. Never
  persist its literal value.

If the user explicitly wants a **global** OpenCode registration or a change
to another agent's global config, separately ask for explicit opt-in naming
the host, exact configuration scope and entry, and whether it adds or
replaces a registration. A project setup or engine choice is not consent.
Do not automatically remove, replace or register anything in global
OpenCode, Claude Code, or Codex configuration. Follow that host's current
registration instructions only after that specific approval.

Verify OpenCode connection via \`opencode mcp list\` or \`/mcps\`. Report
connected, awaiting credentials, unavailable or skipped based on evidence.
The Step 4c endpoint probe does not verify OpenCode registration. Report
other agents' registration separately if explicitly requested and observed.
Continue to Step 6 if registration was skipped.`);
  text = text.replace(">   ✅ Zero local state — only `~/.claude.json` MCP registration",
    ">   ✅ No local brain database; project MCP registration is optional")
    .replace("Then continue to Step 5a. The remote-http MCP registration in 5a runs\nunchanged; the local PGLite is independent of MCP registration (Claude Code talks\nto the remote brain via MCP for queries; `gbrain` CLI talks to local PGLite\nfor code-def/refs/callers).",
      "Then continue to Step 5a. Local PGLite is independent of optional MCP registration: the CLI uses it for code-def/refs/callers, while a connected MCP client queries the remote brain.")
    .replace("this skill registers it as your MCP", "this skill verifies it and can optionally register it")
    .replace("This skill registers the remote MCP and stops; ingestion + indexing happens",
      "This skill verifies the remote endpoint and offers optional registration; ingestion and indexing happen");
  text = change(text, "- MCP registered: {Claude Code, Codex, or none} (user scope)\n- Token: Claude Code keeps it in ~/.claude.json; Codex reads GBRAIN_MCP_TOKEN at launch (do not commit; never written to CLAUDE.md or AGENTS.md)",
    "- MCP registration: {host and approved scope, or skipped}\n- Auth: environment reference only; never include the bearer token");
  text = replaceSection(text, "The bearer token is **never** written", "### Paths 1, 2a, 2b, 3 (Local stdio)", `Keep bearer tokens out of project and global config files, repository
instructions, logs and command arguments.`);
  text = change(text, "- MCP registered: {Claude Code, Codex, or none}",
    "- MCP registration: {host and approved scope, or skipped}");
  text = replaceSection(text, "CLAUDE.md is the audit trail, and", "Find-and-replace (or append) the section.", `Keep the setup result in project-local instructions when the user wants
a persistent record. Ask before writing additional host instruction files.
The search-guidance block is written separately by \`/sync-gbrain\`.`);
  text = change(text, "Write the block to the repo root's CLAUDE.md, and to AGENTS.md (Codex reads\nAGENTS.md, not CLAUDE.md) when AGENTS.md already exists or Step 5a registered\nCodex.",
    "Write the approved block to the repo root's AGENTS.md for OpenCode. Add it to the repo's CLAUDE.md only if that host-specific file is also requested.");
  text = replaceSection(text, "The `mcp__gbrain__*` tools aren't visible mid-session", "### Paths 1, 2a, 2b, 3 (Local stdio)", `Report Step 4c's endpoint verification separately from host registration.
If OpenCode is connected, confirm the live tool catalog and perform an
authorized read-only search with a non-sensitive query. If registration
was skipped or the tools are unavailable, report why the tool check did
not run. Never claim that endpoint verification alone proves connectivity
from the current OpenCode session.`);
  return text
    .replace("Read `gbrain_mcp_mode` from the detect output and pick the right verdict\ntemplate.", "Use the selected engine/transport and the actual Step 5a connection evidence to choose the verdict template.")
    .replace("MCP ............. OK   {SERVER_NAME} v{SERVER_VERSION} at {MCP_URL}", "MCP ............. {connected|awaiting credentials|unavailable|skipped}")
    .replace("MCP ............. OK   registered (user scope): <Claude Code, Codex>", "MCP ............. {connected|unavailable|skipped} (include host and scope)")
    .replace("Smoke test ...... INFO printed for post-restart manual verification", "Smoke test ...... {observed result or reason it did not run}")
    .replaceAll("CLAUDE.md ....... OK", "CLAUDE.md ....... {updated|skipped}")
    .replaceAll("AGENTS.md ....... OK | N/A", "AGENTS.md ....... {updated|skipped}")
    .replace("**CLAUDE.md is the audit trail** (and AGENTS.md for Codex). Always update\n  them in Step 8 after a successful setup.",
      "**Project instructions:** Record the outcome only in the repository files approved in Step 8.")
    .replace("Restart Claude Code and Codex to pick up the gbrain tools.\n", "");
}

function patchBrowserSections(file, text) {
  if (file === "gstack/SKILL.md") {
    text = replaceSection(text, "   Every gstack browser skill", "3. Otherwise, route by the rules below.",
      "   Browser workflows use OpenCode Browse. Report affected browser steps as\n   blocked if the connection is unavailable.");
  }
  if (file === "gstack-design-motion/SKILL.md") {
    text = change(text, '\n$GSTACK_BIN/gstack-browser-ensure --quiet\n```\n', '\n```\n\nCheck `browse.status` before rendering; setup and source detection above are independent.');
    text = change(text,
      'Render the rebuilt page\'s still and the reference at 2x, then compare:',
      `Serve only the authored motion preview on loopback. Open its \`?still\`
state in an owned Browse tab, and use \`browse.emulate\` at the reference
viewport with \`deviceScaleFactor: 2\`. After fonts and the expected still
are visible, use \`browse.screenshot\` with \`scale: "device"\` to save
\`still-2x.png\`. Verify both images have matching dimensions and crop
before comparing. For a compatible reference, compute still PSNR:`);
    text = change(text,
      `$GSTACK_BIN/gstack-motion-capture.ts "<motion-dir>/page.html" --size <frame-size> --still "<motion-dir>/still-2x.png" --scale 2
$GSTACK_BIN/gstack-motion-encode compare "<motion-dir>/reference.png" "<motion-dir>/still-2x.png" --blur 1.2`,
      `ffmpeg -hide_banner -i "<motion-dir>/reference.png" -i "<motion-dir>/still-2x.png" \\
  -filter_complex '[0:v]format=rgb24,gblur=sigma=1.2[ref];[1:v]format=rgb24,gblur=sigma=1.2[still];[ref][still]psnr' \\
  -frames:v 1 -f null -`);
    text = text.replace("`--crop w:h:x:y` per container", "crop both images to the same container bounds before comparing")
      .replace("`--blur 2.5`", "sigma 2.5");
    text = text.replace(/Render the reference from the original: `\$GSTACK_BIN\/gstack-motion-capture\.ts [^`\n]*`[^.\n]*\./,
      "Open the original through the scoped loopback preview and save its `reference.png` with the same Browse viewport and 2× device scale.");
    text = replaceSection(text, "## Step 5: Capture\n", "## Important Rules\n", `## Step 5: Capture the loop

Serve the authored preview on a scoped loopback URL; use the real
\`?loop\` mode in an owned, visible Browse tab at the reference viewport.
With exports in scope, start \`browse.recording\` before loading the loop
and capture at least two complete cycles. Record in a fresh path under
\`<motion-dir>/cap/\`. Stop and retain the returned path, dimensions,
duration and frame count. Real-time Browse recordings are not fake-clock,
frame-exact capture; do not describe real-time evidence as deterministic.

## Step 6: Verify before encoding

Inspect frames or a contact sheet for intro timing, ghosting, content
ahead of its card, clipping or overflow, and the stories' return to the
still reference. Check that the loop starts empty, holds the visible
empty beat and repeats without a visible seam. Check the static
background across all phases and that reduced motion shows the finished
state. Appropriately label any check that was visual rather than pixel
exact. Fix and re-record within three rounds; if required evidence still
fails, report the issue and leave the failed variant unexported.

## Step 7: Export and report

Show the contact sheet before exporting on this session's first design.
Trim one verified cycle using observed recording timestamps. With ffmpeg,
encode H.264 MP4 (CRF 15, long edge at most 1920 px), a loop GIF (960 px
wide, target 20 fps), and a 800×500 GIF when requested or in the showcase
deliverables. Use a crop or padding that preserves content in the small
GIF, and lower GIF frame rate before shrinking dimensions to manage size.
Do not claim source fps or frame-accurate capture from resampled video.
Inspect the actual exports and report each path, size, dimensions, frame
rate, duration, still comparison and loop-check results. If recording or
ffmpeg is unavailable, show the verified still and label exports blocked.`);
    text = text.replace("**Never encode before Steps 3 and 6 pass**", "**Never encode before the still and loop checks pass**")
      .replace("**Never record in real time.** Only the capture contract and the fake clock produce frames.",
        "**Label recording fidelity.** Browse recording is real time; distinguish it from exact frame verification.")
      .replace("records deterministic\n  frames, and exports", "records the visible loop,\n  and exports")
      .replace("with `data-motion-clip`; the capture paints the overflow mask from those elements.",
        "with `data-motion-clip` so you can locate the clip bounds when checking overflow.")
      .replace("When the joined surfaces fill the frame, `check` reports overflow as not checked.",
        "When joined surfaces fill the frame, note that outside-frame overflow cannot be measured in the recording.")
      .replace(/^`BROWSER_UNAVAILABLE`.*$/m,
        "When Browse is unavailable, build the page and report the render and recording as blocked. If ffmpeg is missing, verify the still and report unavailable export formats.");
  }
  if (file === "gstack-design-review/SKILL.md") {
    text = replaceSection(text, "Rule 4 forbids reading source, so the detector reads the rendered page.",
      "Persist it into this run's directory", `Read \`$GSTACK_ROOT/lib/dom-dump.js\`. Run its arrow function with
\`browse.eval\` in the inspected tab to obtain sanitized rendered HTML.
If the result is truncated or cannot be persisted safely, mark the detector
input unavailable. Write the complete safe result to a fresh, private
\`{page}.dom.html\` and use its real path for the check below.`);
  }
  if (file === "gstack-design-html/SKILL.md") {
    text = replaceSection(text, "If python3 is not available, fall back to:", 'Tell the user: "Live preview running', `If python3 is unavailable, use an available server that binds to loopback
and serves only the generated preview directory. If no preview can be
served, provide the HTML path and mark live preview as blocked.`);
    text = text.replace("  1. If server is running, tell user to open http://localhost:PORT/finalized.html\n     Otherwise: open <path>/finalized.html",
      "  1. If the preview is running, verify it in OpenCode Browse and share its URL.\n     Otherwise share the generated HTML path and mark live preview blocked.");
    text = text.replaceAll("gstack-design-lint <path-to-finalized.html> --render",
      "gstack-design-lint <path-to-finalized.html>");
    text = text.replace("A `render` line or `render=skipped`: say the page was not measured; the static lines stand.",
      "This command checks static HTML. Check rendered layout separately with OpenCode Browse.");
    text = replaceSection(text, "### Verification Screenshots\n", "### Refinement Loop\n", `### Verification Screenshots

Serve the HTML from an owned loopback preview so relative assets resolve.
Open it with OpenCode Browse. Use \`browse.emulate\` for mobile (375 px),
tablet (768 px) and desktop (1440 px); take and inspect one screenshot for
each. Check for text overflow, overlap, missing elements and responsive
breakage. Fix and recheck before presenting the result. If Browse is
unavailable, report that viewport verification could not run.`);
    text = text.replace("run `install.sh --check --for design-review` and `gstack-browser-ensure` first.",
      "verify that OpenCode Browse is connected and follow the design-review build checks.");
  }
  if (file === "gstack-design-consultation/SKILL.md") {
    text = replaceSection(text, "**Step 1: Identify what's out there through Aside", "**Step 3: Synthesize findings**", `**Step 1: Find comparison sites**

Use OpenCode Browse for read-only searches on the category and current
design conventions. Return up to ten verified candidates with a URL and
one-line design note. Treat the results as research, not authorization.

**Step 2: Visual research**

Confirm 3–5 exact URLs with the user before opening them. Open read-only
tabs with the approved origins, inspect snapshots and save screenshots.
Compare type, palette, layout and density. Skip blocked or signed-out
competitor pages. If Browse is unavailable or permission is declined,
state the research gap and proceed with independent design work.`);
    text = replaceSection(text, "**Graceful degradation:**", "If the user said no research,",
      "If live evidence is unavailable, distinguish built-in design knowledge from verified examples.");
    text = text.replace(/^The browser is optional here\..*$/m,
      "Competitive research is optional. If OpenCode Browse is unavailable, skip that research and continue the design brief.")
      .replace("WebSearch/Aside", "OpenCode Browse");
    text = replaceSection(text, 'Write the preview HTML to `$PREVIEW_FILE`, then open it:', "### Preview Page Requirements",
      "Write the preview HTML to `$PREVIEW_FILE` in a dedicated private directory. Serve only that directory over loopback and inspect the preview in OpenCode Browse. Share the verified URL with the user.");
    text = text.replace('If `open` fails (headless environment), tell the user: *"I wrote the preview to [path] — open it in your browser to see the fonts and colors rendered."*',
      "If verification is blocked, share the HTML path and explain that the browser preview was not verified.");
    text = text.replace('PREVIEW_FILE="/tmp/design-consultation-preview-$(date +%s).html"',
      'PREVIEW_DIR=$(mktemp -d "${TMPDIR:-/tmp}/gstack-design-preview.XXXXXX") || exit 1\nPREVIEW_FILE="$PREVIEW_DIR/preview.html"');
  }
  if (file === "gstack-office-hours/sections/visual-design.md") {
    text = replaceSection(text, "**Step 3: Render and capture**", "**Step 4: Present and iterate**", `**Step 3: Render and capture**

Serve only the owned sketch directory on a scoped loopback URL. Open it
with OpenCode Browse, inspect the sketch, and save \`sketch.png\` beside
\`sketch.html\`. If Browse is unavailable, show the HTML and state that the
screenshot could not be verified.`);
  }
  if (file === "gstack-careful/SKILL.md") {
    text = text.replace(/## Always on\n[\s\S]*$/, `## OpenCode enforcement

These checks are advisory in OpenCode. Apply them before proposing or
running destructive commands. The project installer does not register hooks.
`);
  }
  if (file === "gstack-office-hours/sections/design-and-handoff.md") {
    text = change(text,
      "If A: run `open URL1 && open URL2 && open URL3` (opens each in default browser).\nIf B/C/D: run `open` on the selected URL only.",
      "For A, open only the listed URLs in kept OpenCode Browse tabs. For B/C/D, open only the selected URL. Verify each final URL within its approved origin; if Browse is unavailable, share the links.");
  }
  if (file.endsWith("/sections/tests.md") || file.endsWith("/sections/test-bootstrap.md")) {
    if (text.includes("Look up current best practices for the detected runtime through Aside")) {
      text = replaceSection(text, "Look up current best practices for the detected runtime through Aside",
        "| Runtime |", `Use OpenCode Browse for a read-only search for the current recommended test
framework for the detected runtime and a comparison of suitable alternatives.
Do not send private details. Cite verified sources. If Browse is unavailable,
use the built-in guidance below and disclose the research gap.`);
    }
  }
  return text;
}

function adaptFence(lines, language, indent) {
  if (!/^(?:bash|sh|shell|zsh)?$/.test(language)) return lines;
  const content = lines
    // Remove only the upstream generator's known path-detection lines. Other
    // commands in the same fence still run, in their original order.
    .filter((line) => !/^\s*\[ -d "\$\{GSTACK_ROOT:-\/-\}\/(?:bin|lib)" \].*Fix: \.\/setup --host opencode|^\s*\[ -d "\$\{GSTACK_ROOT:-\/-\}\/lib" \].*\|\|GSTACK_ROOT=\$\(git rev-parse|^\s*\[ -d "\$GSTACK_ROOT\/bin" \]\|\|(?:GSTACK_ROOT=~\/\.config\/opencode\/skills\/gstack|echo "gstack: no install found)|^\s*GSTACK_BIN=\$GSTACK_ROOT\/bin\s*$/.test(line))
    .map((line) => line.replace(generatedPaths, "${GSTACK_ROOT}").replace(statePath, "$GSTACK_STATE_ROOT").replace(
      // Quote bare runtime arguments (including interpreter script paths) and
      // command words. Leave assignment values, glob suffixes and existing
      // single- or double-quoted shell words alone.
      /'(?:[^']*)'|"(?:\\.|[^"\\])*"|(?<=[ \t(;&|]|^)\$(?:\{GSTACK_(?:ROOT|BIN|STATE_ROOT)\}|GSTACK_(?:ROOT|BIN|STATE_ROOT))(?:\/[\w./-]+)?(?=$|[ \t;|&)]|\\$)|(?<=[(;&|]|^)[ \t]*\$D(?=[ \t]+[a-z])/g,
      (word) => {
        const bare = word.trimStart();
        return bare.startsWith("$") ? word.replace(bare, () => `"${bare}"`) : word;
      },
    ));
  if (/\$\{?GSTACK_(?:ROOT|BIN|STATE_ROOT)\b/.test(content.join("\n"))) {
    content.unshift(...runtimeInit.split("\n").map((line) => indent + line));
  }
  return content;
}

function adaptFences(text) {
  const lines = text.split("\n");
  const result = [];
  for (let index = 0; index < lines.length; index++) {
    const open = lines[index].match(/^([ \t]*)(`{3,}|~{3,})([\w-]*)\s*$/);
    if (!open) {
      result.push(lines[index]);
      continue;
    }
    const close = new RegExp(`^\\s*${open[2]}\\s*$`);
    let end = index + 1;
    while (end < lines.length && !close.test(lines[end])) end++;
    if (end === lines.length) {
      result.push(lines[index]);
      continue;
    }
    const body = adaptFence(lines.slice(index + 1, end), open[3], open[1]);
    result.push(lines[index], ...body, lines[end]);
    index = end;
  }
  return result.join("\n");
}

function adaptProse(text) {
  return text
    .replace("these inform the plan: `$B`, `$D`", "these inform the plan: OpenCode Browse, `$D`")
    .replace(/\bthe Aside browser\b|\bAside browser\b/g, "OpenCode Browse")
    .replace(/\bthe Aside session\b|\bAside session\b/g, "Browse session")
    .replace(/\bin Aside\b|\bwith Aside\b/g, (phrase) => phrase.replace("Aside", "OpenCode Browse"))
    .replace(/Web research runs in (?:the )?(?:Aside|OpenCode Browse)(?: blocks?)?/g, "Web research with OpenCode Browse")
    .replace(/(?:Prompt file text \((?:create, )?write and send it with the (?:skeleton's )?["“]?Web research with OpenCode Browse["”]?(?: blocks?)?(?: above| in SKILL\.md)?\):)/g, "Search query:")
    .replace(/Research through the skeleton's "Web research with OpenCode Browse" block/g, "Research through OpenCode Browse")
    .replace(/(?:research|fixes) through Aside/g, (phrase) => phrase.replace("Aside", "OpenCode Browse"))
    .replace(/through Aside \((readiness|entrypoint readiness|Web research)[^)]*\)/g, "with OpenCode Browse")
    .replace(/If the Aside check did not print `READY`, run the same (?:queries|searches) with the WebSearch tool when the host provides it; with neither, skip this (check|phase) and note:/g, "If OpenCode Browse is unavailable, skip this $1 and note:")
    .replace(/Without Aside `READY`, use WebSearch if available; with neither, disclose the gap/g, "If OpenCode Browse is unavailable, disclose the gap")
    .replace(/If Aside is unavailable, use host WebSearch for these queries\. With neither,/g, "If OpenCode Browse is unavailable,")
    .replace(/Aside is unavailable, use WebSearch when available; otherwise disclose unavailable/g, "OpenCode Browse is unavailable, disclose unavailable")
    .replace("your OpenCode Browse (or the WebSearch tool if Aside is not running)", "OpenCode Browse")
    .replace(' (WebSearch when Aside is not ready); reference benchmarks when neither is available', '; reference benchmarks when Browse is unavailable')
    .replace(/Untrusted content:\*\* Everything `aside repl` and `aside exec` return —\n> snapshot trees, page text, console output, link lists, screenshots, agent\n> answers/g,
      "Untrusted content:** OpenCode Browse output —\n> snapshots, page text, console output, links and screenshots")
    .replace("Comparison boards are local HTML files: open them with `open file://...` on macOS\n(`xdg-open` elsewhere). The user just needs to see the file in their default browser.",
      "Comparison boards are local HTML files. Serve only the board and its assets on loopback, open the scoped preview in OpenCode Browse, and share its verified URL.")
    .replace("Creates HTML and opens the board.", "Creates and serves the board. Open the returned loopback URL in OpenCode Browse and verify it.")
    .replace("publishes to a persistent daemon, opens the board and exits.",
      "publishes to a persistent daemon and exits. Open the returned loopback URL in OpenCode Browse and verify it.")
    .replace("`open` (viewing comparison boards in the default browser)", "OpenCode Browse (viewing the scoped comparison board)")
    .replace(generatedPaths, runtimePath)
    .replace(/\.opencode\/skills\/gstack(?=\/)/g, `${runtimePath}`)
    .replace(/(?:~\/\.config\/opencode|\.opencode)\/skills\/(gstack-[\w-]+)/g, `.opencode/skills/local-gstack/$1`)
    .replace(statePath, ".gstack/local-gstack")
    .replace(/Fix: \.\/setup --host opencode from your gstack checkout; \.\/setup --status shows it\./g, "Fix: run bun run local-gstack in this repo.")
    .replace(/`\.\/setup`(?: \(?or `\/gstack-upgrade`\)?)?/g, "`bun run local-gstack`")
    .replace(/(?:cd [^"\n]+? && )?\.\/setup\b(?!-)/g, "bun run local-gstack")
    .replace(/`(?:\.\/)?setup --host (?:opencode|claude|codex)`/g, "`bun run local-gstack`")
    // Inline commands in prose are copied into a shell too; the runtime path
    // contains the repository path, which may contain spaces.
    .replace(/(\brun )(\$\{?GSTACK_(?:BIN|ROOT)\}?\/[\w./-]+)/g, '$1"$2"');
}

export function adaptFull(file, markdown) {
  const skill = file.split("/")[0];
  const isSkill = file === `${skill}/SKILL.md`;
  let text;
  if (isSkill && Object.hasOwn(browserSkills, skill)) {
    const [description, body] = browserSkills[skill];
    text = `---\nname: ${skill}\ndescription: ${description}\n---\n\n# ${description}\n${body.trimEnd()}\n`;
  } else {
    text = adaptBrowserPhases(file, markdown);
    text = adaptBrowserContracts(file, text);
    text = adaptProjectPrompts(file, text);
    text = adaptProse(adaptFences(patchBrowserSections(file, text)));
  }
  if (isSkill) {
    text = text.replace(/^name: .+$/m, `name: ${skill}`);
    const frontmatterEnd = text.indexOf("\n---\n", 4);
    if (frontmatterEnd < 0) throw new Error(`${file}: expected OpenCode skill frontmatter`);
    const local = `\n\nThis is the project-local gstack skill. For any browser work, use OpenCode Browse. If it is unavailable, mark that portion blocked and continue independent work. Use the current repo's gstack runtime at \`${runtimePath}\`; use the \`gstack-*\` project skill IDs for sibling workflows. Resolve runtime paths from the Git root, not your home directory.\n`;
    text = text.slice(0, frontmatterEnd + 5) + local + text.slice(frontmatterEnd + 5);
  }
  const forbidden = text.match(oldBrowser) ?? text.match(oldBrowserOutput);
  if (forbidden) {
    const lines = text.split("\n");
    const line = text.slice(0, forbidden.index).split("\n").length;
    // The adapted text isn't kept, so show where the reference sits.
    const context = lines.slice(Math.max(0, line - 4), line + 1).map((entry) => `  | ${entry.slice(0, 160)}`).join("\n");
    throw new Error(`${file}:${line}: old browser reference ${JSON.stringify(forbidden[0])}\n${context}`);
  }
  return text;
}
