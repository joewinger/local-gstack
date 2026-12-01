import { browserSkills } from "./browser-skills.mjs";

const oldBrowser = /\bAside\b|\baside(?:\.com| repl| exec)\b|ASIDE_[A-Z_]+|NEEDS_ASIDE|ENGINE=(?:aside|browse)|\$\{?B\b|\b(?:gstack-(?:aside|browser-)[\w-]+|browse\/dist\/[\w.-]+|gstack-render(?:\.ts)?)\b|\bgstack(?:'s own|'s)? (?:headless |bundled )?browser\b/;
const browserCode = /\baside (?:repl|exec)\b|_aside_exec|ASIDE_|gstack-(?:aside|browser-)|browse\/dist|\$\{?B\b|\bgstack-render(?:\.ts)?\b|BROWSER_UNAVAILABLE|gstack-motion-capture\.ts\b/;
const runtimePath = ".opencode/skills/local-gstack/.runtime";
const runtimeInit = `GSTACK_ROOT="$(git rev-parse --show-toplevel)/${runtimePath}"
GSTACK_BIN="$GSTACK_ROOT/bin"
export GSTACK_STATE_ROOT="$(git rev-parse --show-toplevel)/.gstack/local-gstack"`;
const generatedPaths = /(?:~|\$HOME|\$\{HOME\})\/(?:\.config\/opencode|\.claude)\/skills\/gstack(?=\/|["'`\s;}):,]|$)/g;

function browserInstructions(code, file) {
  if (/PROMPT_FILE|_aside_exec|command -v aside/.test(code) && !/openTab\(/.test(code)) {
    return "Use OpenCode Browse for this read-only research. Search for the query described here (without private details), verify relevant results and cite their URLs.";
  }
  if (/gstack-browser-ensure/.test(code) && !/capture|screenshot/i.test(code)) {
    return "Check `browse.status` for a connected OpenCode Browse browser before the first visual verification.";
  }
  if (/gstack-render|gstack-motion-capture\.ts/.test(code)) {
    if (file.startsWith("gstack-design-motion/")) {
      return "Open the owned loopback preview in OpenCode Browse. Set the requested viewport and scale with `browse.emulate` and capture the still with `browse.screenshot`. Compare stills on identical dimensions and crop.";
    }
    return "Open the generated page via an owned, scoped loopback preview in OpenCode Browse. Inspect the render and save the requested screenshot via `browse.screenshot`. If the render or an export cannot be verified, report that output as blocked.";
  }
  const instructions = [
    "Use OpenCode Browse on the authorized target: `browse.navigate` with its exact origin, then `browse.snapshot` on the returned tab.",
  ];
  if (/click|fill|keyboard|flow|press|select|waitFor/i.test(code)) {
    instructions.push("Confirm live refs, execute the specified interactions, then take a new snapshot and verify the expected state.");
  }
  if (/console|ERRORS|exception/i.test(code)) {
    instructions.push("If checking console behavior, start `browse.console` before the relevant load or interaction, then read and stop capture.");
  }
  if (/evaluate|performance|\.js\b|dom\.html|doc\.html|document\.|data-stale/i.test(code)) {
    instructions.push("Use a narrow read-only `browse.eval` for the requested DOM or performance observations. Keep the result grounded in the actual page.");
  }
  if (/viewport|responsive|setViewport|deviceMetrics/.test(code)) {
    instructions.push("Use `browse.emulate` for each requested viewport and capture separate evidence.");
  }
  if (/screen|artifact|save|OUT_DIR/i.test(code)) {
    const outputs = [...new Set([...code.matchAll(/["']([^"'\n]*\.(?:png|jpg|jpeg))["']/g)].map((m) => m[1].replace(/\.jpe?g$/i, ".png")))];
    instructions.push(`Save and inspect the evidence with \`browse.screenshot\`${outputs.length ? ` (${outputs.map((name) => `\`${name}\``).join(", ")})` : ""}. Use the run's artifact paths.`);
  }
  return instructions.join(" ");
}

function replaceSection(text, start, end, body) {
  const first = text.indexOf(start);
  const next = text.indexOf(end, first + start.length);
  if (first < 0 || next < 0) throw new Error(`Expected section from ${start} to ${end}`);
  return text.slice(0, first) + body + "\n\n" + text.slice(next);
}

function patchBrowserSections(file, text) {
  if (file === "gstack/SKILL.md") {
    text = replaceSection(text, "   Every gstack browser skill", "3. Otherwise, route by the rules below.",
      "   Browser workflows use OpenCode Browse. Report affected browser steps as\n   blocked if the connection is unavailable.");
  }
  if (file === "gstack-design-motion/SKILL.md") {
    text = replaceSection(text, "## Step 5: Capture\n", "## Important Rules\n", `## Step 5: Capture and verify the loop

Serve the authored page on a scoped loopback URL. Use OpenCode Browse on
the real animation path: confirm that it starts empty, settles at the
reference frame, and returns to the empty state after a complete cycle.
Capture important states and record a cycle with \`browse.recording\` if the
user requests video. Use the timing plan to trim and encode MP4 and GIF
outputs with ffmpeg. Inspect the seam and record the measured duration,
dimensions, and frame rate. Real-time recording does not prove fake-clock,
frame-exact capture; state that limit.`);
    text = text.replace("**Never encode before Steps 3 and 6 pass**", "**Never encode before the still and loop checks pass**")
      .replace("**Never record in real time.** Only the capture contract and the fake clock produce frames.",
        "**Label recording fidelity.** Browse recording is real time; distinguish it from exact frame verification.")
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
    text = replaceSection(text, "### Verification Screenshots\n", "### Refinement Loop\n", `### Verification Screenshots

Serve the HTML from an owned loopback preview so relative assets resolve.
Open it with OpenCode Browse. Use \`browse.emulate\` for mobile (375 px),
tablet (768 px) and desktop (1440 px); take and inspect one screenshot for
each. Check for text overflow, overlap, missing elements and responsive
breakage. Fix and recheck before presenting the result. If Browse is
unavailable, report that viewport verification could not run.`);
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
      "Competitive research is optional. If OpenCode Browse is unavailable, skip that research and continue the design brief.");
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

function adaptFence(lines, language, indent, file) {
  const code = lines.join("\n");
  if (browserCode.test(code)) return [indent + browserInstructions(code, file), ""];
  if (!/^(?:bash|sh|shell|zsh)?$/.test(language)) return null;
  let content = lines.filter((line) =>
    !(/GSTACK_ROOT|GSTACK_BIN/.test(line) && /git rev-parse.*\.opencode\/skills\/gstack|Fix: \.\/setup|^ *GSTACK_BIN=\$GSTACK_ROOT\/bin/.test(line)) &&
    !/^\s*\[ -d "\$GSTACK_ROOT\/bin" \]\|\|GSTACK_ROOT=/.test(line));
  content = content.map((line) => line.replace(generatedPaths, "${GSTACK_ROOT}").replace(
    /(^[ \t]*|\$\(|[;|&][ \t]*)(\$(?:\{GSTACK_(?:ROOT|BIN)\}|GSTACK_(?:ROOT|BIN))\/[\w./-]+)/g,
    '$1"$2"',
  ));
  const changed = content.join("\n") !== code;
  if (changed || /\$\{?GSTACK_(?:ROOT|BIN|DESIGN|STATE_ROOT)\b/.test(code)) {
    content.unshift(...runtimeInit.split("\n").map((line) => indent + line));
  }
  return content;
}

function adaptFences(text, file) {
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
    const body = lines.slice(index + 1, end);
    const adapted = adaptFence(body, open[3], open[1], file);
    if (adapted && browserCode.test(body.join("\n"))) result.push(...adapted);
    else result.push(lines[index], ...(adapted ?? body), lines[end]);
    index = end;
  }
  return result.join("\n");
}

function adaptProse(text) {
  return text
    .replace(/Web research runs in (?:the )?Aside/g, "Web research with OpenCode Browse")
    .replace(/^.*(?:NEEDS_ASIDE|ASIDE_[A-Z_]+|aside\.com).*(?:\n|$)/gm, "")
    .replace(/if the (?:OpenCode Browse) check (?:printed|did not print) `READY`/gi,
      (match) => match.includes("did not") ? "If OpenCode Browse is unavailable" : "If OpenCode Browse is connected")
    .replace(/^.*(?:missing|without|not (?:installed|running|`READY`)) (?:Aside|but `\$B`).*(?:\n|$)/gim, "")
    .replace(/`(?:[^`\n]*\b(?:aside (?:repl|exec)|gstac[k]-(?:aside|browser-)[\w-]+|gstack-render(?:\.ts)?)\b[^`\n]*)`/gi, "`browse.navigate` and `browse.screenshot`")
    .replace(/`\$\{?B\b[^`\n]*`|\$\{?B\b/g, "OpenCode Browse")
    .replace(/(?<![\w-])(?:gstack(?:'s own|'s)? (?:headless |bundled )?browser|gstack-browser|Aside(?:'s own agent|'s agent| browser)?)\b/g, "OpenCode Browse")
    .replace(/(?:gstack-render(?:\.ts)?|gstack-(?:aside|browser-)[\w-]+|browse\/dist\/[\w.-]+|_aside_exec|aside (?:repl|exec))/gi, "OpenCode Browse")
    .replace(/\b(?:OpenCode Browse)[ ,]+(?:or |otherwise )?(?:the )?OpenCode Browse\b/g, "OpenCode Browse")
    .replace(generatedPaths, runtimePath)
    .replace(/\.opencode\/skills\/gstack(?=\/)/g, `${runtimePath}`)
    .replace(/(?:~\/\.config\/opencode|\.opencode)\/skills\/(gstack-[\w-]+)/g, `.opencode/skills/local-gstack/$1`)
    .replace(/~\/\.gstack\b/g, ".gstack/local-gstack")
    .replace(/Fix: \.\/setup --host opencode from your gstack checkout; \.\/setup --status shows it\./g, "Fix: run bun run local-gstack in this repo.")
    .replace(/`\.\/setup`(?: \(?or `\/gstack-upgrade`\)?)?/g, "`bun run local-gstack`")
    .replace(/(?:cd [^"\n]+? && )?\.\/setup\b(?!-)/g, "bun run local-gstack")
    .replace(/`command -v OpenCode Browse`/g, "`browse.status`")
    .replace(/`(?:\.\/)?setup --host (?:opencode|claude|codex)`/g, "`bun run local-gstack`")
    .replace(/`\$GSTACK_BIN\/gstack-motion-capture\.ts [^`\n]*`/g, "OpenCode Browse at the reference viewport and 2× scale")
    .replace(/Read every `SAVED=` file it printed/g, "Inspect each saved screenshot");
}

export function adaptFull(file, markdown) {
  const skill = file.split("/")[0];
  if (file === `${skill}/SKILL.md` && browserSkills[skill]) {
    const [description, body] = browserSkills[skill];
    return `---\nname: ${skill}\ndescription: ${description}\n---\n\n# ${description}\n\n${body}\n`;
  }
  let text = adaptProse(adaptFences(patchBrowserSections(file, markdown), file));
  if (file === `${skill}/SKILL.md`) {
    text = text.replace(/^name: .+$/m, `name: ${skill}`);
    const frontmatterEnd = text.indexOf("\n---\n", 4);
    if (frontmatterEnd < 0) throw new Error(`${file}: expected OpenCode skill frontmatter`);
    const local = `\n\nThis is the project-local gstack skill. For any browser work, use OpenCode Browse. If it is unavailable, mark that portion blocked and continue independent work. Use the current repo's gstack runtime at \`${runtimePath}\`; use the \`gstack-*\` project skill IDs for sibling workflows. Resolve runtime paths from the Git root, not your home directory.\n`;
    text = text.slice(0, frontmatterEnd + 5) + local + text.slice(frontmatterEnd + 5);
  }
  const forbidden = text.match(oldBrowser);
  if (forbidden) throw new Error(`${file}: old browser reference ${JSON.stringify(forbidden[0])}`);
  return text;
}
