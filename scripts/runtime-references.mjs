import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const runtimePath = ".opencode/skills/local-gstack/.runtime";
const homeInstall = /(?:~|\$HOME|\$\{HOME\})\/(?:\.config\/opencode|\.claude)\/skills\/gstack(?=\/|\s|["'`)]|$)/g;
const homeState = /(?:~|\$HOME|\$\{HOME\})\/\.gstack(?=\/|[\s"'`),]|$)/g;
const hostRegistration = /^## Path 4: Remote MCP setup\b[\s\S]*?(?=^### Why Path 4)/m;

function adaptReference(path, text) {
  if (path === "review/greptile-triage.md") {
    // The example's diagnostic is already double quoted. Keep its fail-closed
    // behavior and point at the quoted command directly beneath it.
    text = text.replace(/Write it, then send by hand: ~\/\.claude\/skills\/gstack\/bin\/gstack-post[^"\n]+/g,
      "Write it, then rerun the command below.");
  }
  if (path === "review/specialists/testing.md") {
    text = text.replace("~/.claude/skills/gstack/docs/test-value-bar.md#caller-check-unavailable",
      "[Caller check unavailable](../../docs/test-value-bar.md#caller-check-unavailable)");
  }
  if (path === "setup-gbrain/memory.md") {
    if (!hostRegistration.test(text)) throw new Error(`${path}: expected remote MCP section`);
    text = text.replace(hostRegistration, `## Path 4: Remote MCP setup

A remote gbrain needs a trusted MCP URL and a credential issued by the brain
admin. With the user's approval, \`gstack-gbrain-mcp-verify\` can verify those
credentials without registering a server. It distinguishes network failures,
auth failures, and invalid MCP responses. Treat the token as a secret.

Verification is independent of OpenCode MCP registration. Use the current
OpenCode MCP configuration instructions only if the user explicitly asks to
register the server and approves the config scope. Keep bearer tokens in an
environment or secret reference, out of tracked config, notes and command
arguments. Confirm connection in OpenCode before reporting it as connected.
Remote registration does not install the local gbrain CLI, run local
diagnostics, enable transcript ingest, or register an indexing source.

An explicitly requested artifact sync can still provision a private artifacts
repo and produce a \`gbrain sources add\` command for the brain admin.

`).replace(/^### CLAUDE\.md block in Path 4\b[\s\S]*?(?=^### Token rotation)/m, `### Remote setup notes

Record only the MCP URL, verified server version, actual registration status,
artifact sync mode, and per-repo trust policy. Do not put the token in project
instructions, including CLAUDE.md or AGENTS.md.

`);
  }
  return text
    .replace(/(["'])(?:~|\$HOME|\$\{HOME\})\/(?:\.config\/opencode|\.claude)\/skills\/gstack\/bin\/([\w.-]+)\1/g,
      (_, _quote, command) => `"$(git rev-parse --show-toplevel)/${runtimePath}/bin/${command}"`)
    .replace(/(?:~|\$HOME|\$\{HOME\})\/(?:\.config\/opencode|\.claude)\/skills\/gstack\/bin\/([\w.-]+)/g,
      (_, command) => `"$(git rev-parse --show-toplevel)/${runtimePath}/bin/${command}"`)
    .replace(homeInstall, runtimePath)
    .replace(homeState, () => "$GSTACK_STATE_ROOT")
    .replace(/(gstack-design-detect\.ts[^\n]*? --host )claude\b/g, "$1opencode");
}

export function adaptRuntimeDocs(destination) {
  // These upstream manuals also describe other hosts, migrations and recovery
  // commands. Keep that reference material and identify which rules apply here.
  const notes = {
    "state-root.md": `For local-gstack, an explicit \`GSTACK_STATE_ROOT\` wins. Otherwise the
locked project's \`.gstack/local-gstack/\` is selected, including when an installed
helper runs from the nested artifacts repository. Resolve and verify paths with:

\`\`\`bash
"$(git rev-parse --show-toplevel)/${runtimePath}/bin/gstack-paths" --explain
\`\`\`

Telemetry consent from a separate install cannot enable it in this project.
Unless explicitly overridden, plans, design API keys, and the opt-in artifacts
remote pointer and artifacts worktree also use this project's state directory.
The host-specific paths and migration examples below describe upstream gstack.`,
    "troubleshooting.md": `The host installation and browser instructions below describe upstream gstack.
For local-gstack use \`bun run local-gstack\` from the project root and the
installed runtime's \`bin/gstack-doctor\`. For browser workflows check
\`browse.status\` in OpenCode. See [state root](state-root.md) for project paths.`,
    "gbrain-sync.md": `For local-gstack, the gstack-managed artifacts repository and settings are at
\`$GSTACK_STATE_ROOT\`, the URL pointer is \`$GSTACK_STATE_ROOT/.gstack-artifacts-remote.txt\`,
and the detached worktree defaults to \`$GSTACK_STATE_ROOT/.brain-worktree\`.
Use the installed runtime's helpers. The home paths and migration steps below
describe a separate upstream gstack installation.`,
    "gbrain-sync-errors.md": `For local-gstack diagnostics, resolve the project state and installed helper
paths as described in [state root](state-root.md) and [artifacts sync](gbrain-sync.md).
The home paths and migration examples below describe upstream gstack.`,
  };
  for (const [file, note] of Object.entries(notes)) {
    const path = join(destination, "docs", file);
    const text = readFileSync(path, "utf8");
    const heading = /^(# [^\n]+)\n/;
    if (!heading.test(text)) throw new Error(`${file}: expected an upstream document heading`);
    writeFileSync(path, text.replace(heading, `$1\n\n${note}\n`));
  }
}

export function adaptRuntimeReferences(destination, skill) {
  const folder = join(destination, skill);
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const file = join(entry.parentPath, entry.name);
    const path = relative(destination, file);
    const original = readFileSync(file, "utf8");
    const text = adaptReference(path, original);
    const forbidden = text.match(homeInstall) ?? text.match(homeState);
    if (forbidden) throw new Error(`${path}: legacy project runtime path ${JSON.stringify(forbidden[0])}`);
    if (text !== original) writeFileSync(file, text);
  }
}
