import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function patchRuntimeFile(destination, path, replacements) {
  const file = join(destination, path);
  let text = readFileSync(file, "utf8");
  for (const [anchor, replacement] of replacements) {
    const found = typeof anchor === "string" ? text.includes(anchor) : text.search(anchor) !== -1;
    if (!found) throw new Error(`${path}: runtime adapter anchor changed: ${anchor}`);
    text = text.replace(anchor, replacement);
  }
  writeFileSync(file, text);
}

function adaptDesignHelpers(upstream, destination) {
  // Preserve the shape consumed by static lint and PR shot preparation. These
  // shell CLIs cannot call the OpenCode session's browser tools.
  const source = readFileSync(join(upstream, "lib/aside-render.ts"), "utf8");
  const types = source.match(/^export interface PdfStepOptions \{[\s\S]*?^export interface RenderResult \{[\s\S]*?^\}/m)?.[0];
  if (!types) throw new Error("design render interfaces changed");
  writeFileSync(join(destination, "lib/local-render.ts"), `${types}

export const noBrowser = 'no browser available to this CLI; use OpenCode Browse and verify its connection with browse.status';
export type EngineChoice = { engine: 'aside' } | { engine: 'browse'; bin: string } | { engine: null; error: string };
export function pickEngine(): EngineChoice {
  return { engine: null, error: noBrowser };
}
export async function render(_spec: RenderSpec): Promise<RenderResult> {
  return { ok: false, outputs: [], evals: {}, stdout: '', error: noBrowser };
}
export async function renderWithBrowse(spec: RenderSpec, _bin?: string): Promise<RenderResult> {
  return render(spec);
}
`);
  for (const file of ["lib/design-lint/render.ts", "lib/design-lint/render-app.ts", "bin/gstack-pr-shots"]) {
    patchRuntimeFile(destination, file, [["/aside-render'", "/local-render'"]]);
  }
  patchRuntimeFile(destination, "lib/design-build.ts", [
    [/^import \{ launchBrowse,.*\nimport \{ sandboxFailure.*\n/m, "import { noBrowser } from './local-render';\n"],
    [/^export interface PreflightDeps .*?\n[\s\S]*?(?=^\/\*\* Map a gstack-skill-start transcript)/m,
      `/** The shell cannot attest live rendering in the OpenCode session. */
export async function preflight(_inv: Inventory, _grants: string[]): Promise<{ lines: string[]; exit: number }> {
  return { lines: [buildLine({ outcome: 'unrendered', code: 'NO_BROWSER', detail: noBrowser })], exit: 4 };
}

`],
    [/^  INSTALL:.*$/m, '  INSTALL: "run bun run local-gstack from the project root",'],
    [/^  NO_BROWSER:.*$/m, "  NO_BROWSER: 'verify in the OpenCode session with Browse; this CLI cannot certify live rendering',"],
    [/^  BROWSER_SANDBOX:.*\n/m, ""],
  ]);
  const renderNote = "use OpenCode Browse for visual checks and report the automated render unverified";
  for (const file of ["lib/design-lint/app-cli.ts", "lib/design-lint/render-app.ts"]) {
    patchRuntimeFile(destination, file, [["gstack-browser-ensure, then rerun", renderNote]]);
  }
}

export function adaptRuntimeHelpers(upstream, destination) {
  adaptDesignHelpers(upstream, destination);
  patchRuntimeFile(destination, "design/src/auth.ts", [
    ['import path from "path";', 'import path from "path";\nimport { resolveStateRoot } from "../../lib/state-root";'],
    ['path.join(process.env.HOME || "~", ".gstack", PROVIDERS[provider].file)', 'path.join(resolveStateRoot(), PROVIDERS[provider].file)'],
    ['function configPath(', 'export function configPath('],
    [/~\/\.gstack\/\$\{file\}/g, "${configPath(provider)}"],
    ["checked ${configPath(provider)}", "checked ${configPath(forced as ProviderName)}"],
    ['"  or save to ~/.gstack/openai.json: { \\"api_key\\": \\"sk-...\\" }",',
      '`  or save to ${configPath("openai")}: { "api_key": "sk-..." }`,'],
  ]);
  patchRuntimeFile(destination, "design/src/cli.ts", [
    ["import { resolveProvider, saveApiKey,", "import { configPath, resolveProvider, saveApiKey,"],
    ['import { spawn as nodeSpawn } from "child_process";\n', ""],
    ['console.log("\\nAuth: OpenAI (~/.gstack/openai.json, then OPENAI_API_KEY) when set, else Gemini (~/.gstack/gemini.json, then GEMINI_API_KEY).");',
      'console.log(`\\nAuth: OpenAI (${configPath("openai")}, then OPENAI_API_KEY) when set, else Gemini (${configPath("gemini")}, then GEMINI_API_KEY).`);'],
    ["Key saved to ~/.gstack/${provider}.json", "Key saved to ${configPath(provider)}"],
    ['  openBrowser(result.url);', '  console.error("Open BOARD_URL in the connected OpenCode Browse tab.");'],
    [/^\/\*\* Open a URL in the default browser\.[\s\S]*?^\}\n\n/m, ""],
  ]);
  patchRuntimeFile(destination, "design/src/serve.ts", [
    ['import { spawn } from "child_process";\n', ""],
    ['  // Auto-open in user\'s default browser\n  openBrowser(boardUrl);',
      '  console.error(`BOARD_URL: ${boardUrl}`);\n  console.error("Open BOARD_URL in the connected OpenCode Browse tab.");'],
    [/^\/\*\*\n \* Open a URL in the user's default browser\.[\s\S]*?^\}\n/m, ""],
  ]);
  patchRuntimeFile(destination, "design/src/daemon-client.ts", [
    [/  const execBase = path\.basename\(process\.execPath\)[\s\S]*?(?=^}\n)/m,
      `  const script = scriptOverride ?? defaultDaemonScript();
  return {
    command: process.execPath,
    args: ["--no-env-file", "--config=/dev/null", script, "--marker", CMDLINE_MARKER],
  };
`],
  ]);
  patchRuntimeFile(destination, "design/src/daemon-state.ts", [
    [/  try \{\n    const root = execFileSync\("git", \["rev-parse", "--show-toplevel"\],[\s\S]*?  return path\.join\(process\.cwd\(\), "\.gstack", "design\.json"\);/,
      '  return path.join(resolveStateRoot(), "design.json");'],
  ]);

  for (const file of ["gstack-brain-restore", "gstack-brain-uninstall", "gstack-gbrain-source-wireup"]) {
    patchRuntimeFile(destination, `bin/${file}`, [
      [/^if \[ -f "\$HOME\/\.gstack-artifacts-remote\.txt" \]; then\n[\s\S]*?^fi$/m,
        'REMOTE_FILE="$GSTACK_HOME/.gstack-artifacts-remote.txt"'],
    ]);
  }
  patchRuntimeFile(destination, "bin/gstack-artifacts-init", [
    ['REMOTE_FILE="$HOME/.gstack-artifacts-remote.txt"', 'REMOTE_FILE="$GSTACK_HOME/.gstack-artifacts-remote.txt"'],
    ['git -C ~/.gstack remote set-url origin <url>', 'git -C "$GSTACK_HOME" remote set-url origin <url>'],
    [/cd ~\/\.gstack && git /g, 'cd \\"$GSTACK_HOME\\" && git '],
    ["(canonical form, in ~/.gstack-artifacts-remote.txt)", "(canonical form, in $REMOTE_FILE)"],
    ["in that machine's home directory", "in this project's state root on that machine"],
  ]);
  patchRuntimeFile(destination, "bin/gstack-brain-restore", [
    ["gstack-brain-restore: ~/.gstack/.git already points at:", "gstack-brain-restore: $GSTACK_HOME/.git already points at:"],
    ['echo "Copying tracked files into ~/.gstack/ ..."', 'echo "Copying tracked files into $GSTACK_HOME/ ..."'],
  ]);
  patchRuntimeFile(destination, "bin/gstack-brain-uninstall", [
    [/(^# ---- remove sync files ----\n)([\s\S]*?)(^# ---- unregister gbrain federated source[\s\S]*?\nfi\n\n)/m,
      (_0, heading, removal, unregister) => unregister.replace("# launchd plist (future). All best-effort; uninstall continues on failure.",
        "# while the artifacts Git repository still owns the detached worktree.") + heading + removal],
    [/~\/\.gstack\/\.git/g, "$GSTACK_HOME/.git"],
    ["Sync is off. ~/.gstack/ is a plain directory again.", "Sync is off. $GSTACK_HOME/ is a plain directory again."],
    ["To re-enable sync later: gstack-brain-init", 'To re-enable sync later: "$SCRIPT_DIR/gstack-artifacts-init"'],
  ]);
  for (const file of ["gstack-artifacts-init", "gstack-brain-restore"]) {
    patchRuntimeFile(destination, `bin/${file}`, [
      ['"$SCRIPT_DIR/gstack-jsonl-merge %O %A %B"', '"$(printf \'%q\' "$SCRIPT_DIR/gstack-jsonl-merge") %O %A %B"'],
    ]);
  }
  patchRuntimeFile(destination, "bin/gstack-gbrain-detect", [
    ['function detectMcpMode(): McpMode | "none" {', `function detectMcpMode(): McpMode | "none" {
  // Claude registration cannot establish OpenCode MCP readiness.
  if (process.env.GSTACK_USE_CLAUDE_GBRAIN !== "1") return "none";`],
    [/^  const newPath = join\(userHome\(\), "\.gstack-artifacts-remote\.txt"\);\n  const oldPath = .*\n  for \(const p of \[newPath, oldPath\]\)/m,
      '  for (const p of [join(STATE_DIR, ".gstack-artifacts-remote.txt")])'],
  ]);
  for (const file of ["gstack-gbrain-source-wireup", "gstack-brain-sync"]) {
    patchRuntimeFile(destination, `bin/${file}`, [
      ['${GSTACK_BRAIN_WORKTREE:-$HOME/.gstack-brain-worktree}', '${GSTACK_BRAIN_WORKTREE:-$GSTACK_HOME/.brain-worktree}'],
    ]);
  }
  patchRuntimeFile(destination, "bin/gstack-gbrain-sync.ts", [
    ['const HOME = homedir();\n', ""],
    ['  const home = (env ?? process.env).HOME || HOME;\n  const owned = new Set([', '  const owned = new Set(['],
    ['join(home, ".gstack-brain-worktree")', 'join(GSTACK_HOME, ".brain-worktree")'],
  ]);
  patchRuntimeFile(destination, "bin/gstack-gbrain-source-wireup", [
    [/^PLIST_PATH=.*\n/m, ""],
    [/^  # Cron-stub:.*\n  rm -f "\$PLIST_PATH".*\n\n/m, ""],
    [/# Refuse to rm anything outside \$HOME\/\.[\s\S]*?(?=^# ---- source-id derivation)/m,
      `# Only git worktree remove may delete a registered worktree. Never remove
# an unrelated directory found at the configured path.
safe_rm_worktree() {
  die "not a removable worktree of $GSTACK_HOME: $1" 1
}

`],
    ['    # already exists; advance the detached HEAD to parent\'s current HEAD', `    local state_git worktree_git
    state_git=$(cd "$GSTACK_HOME/.git" && pwd -P) || return 1
    worktree_git=$(git -C "$WORKTREE" rev-parse --absolute-git-dir 2>/dev/null) || return 1
    case "$worktree_git/" in
      "$state_git"/worktrees/*/) ;;
      *) die "not a registered worktree of $GSTACK_HOME: $WORKTREE" 1 ;;
    esac
    # already exists; advance the detached HEAD to parent's current HEAD`],
  ]);
  patchRuntimeFile(destination, "bin/gstack-brain-cache", [
    ["    const skillRoot = join(homedir(), '.claude', 'skills', 'gstack');\n    const bin = join(skillRoot, 'bin', 'gstack-config');",
      "    const bin = join(import.meta.dir, 'gstack-config');"],
    ["claudeJsonPath: string = join(homedir(), '.claude.json')",
      "claudeJsonPath: string = process.env.GSTACK_USE_CLAUDE_GBRAIN === '1' ? join(homedir(), '.claude.json') : ''"],
  ]);
  patchRuntimeFile(destination, "bin/gstack-config", [
    [/^  _claude_json="\$HOME\/\.claude\.json"$/gm,
      '  _claude_json=""\n  [ "${GSTACK_USE_CLAUDE_GBRAIN:-}" != 1 ] || _claude_json="$HOME/.claude.json"'],
  ]);
  patchRuntimeFile(destination, "lib/skill-bill.ts", [
    ['    join(cwd, ".claude", "skills"),', `    join(top.ok ? top.out : cwd, ".opencode", "skills", "local-gstack"),
    join(cwd, ".claude", "skills"),`],
  ]);

  patchRuntimeFile(destination, "bin/gstack-skill-start", [
    ['echo "SKILL_PREFIX: $_SKILL_PREFIX"', 'echo "SKILL_PREFIX: true"'],
    // gstack-update-check is local-gstack's own (scripts/update-check.mjs).
    ['read \\`$_ROOT_DIR/gstack-upgrade/SKILL.md\\` and follow the "Inline upgrade flow" (auto-upgrade if configured, otherwise AskUserQuestion with 4 options, write snooze state if declined). If it shows \\`JUST_UPGRADED <from> <to>\\`: print "Running gstack v{to} (just updated!)".',
      'read \\`$_ROOT_DIR/../gstack-upgrade/SKILL.md\\` and follow its "Inline upgrade flow" (auto-upgrade if configured, otherwise AskUserQuestion with 4 options, write snooze state if declined). If it shows \\`LOCAL_GSTACK_OUT_OF_SYNC <installed> <pinned>\\`: read the same file and follow its "Repo pin changed" section. If it shows \\`JUST_UPGRADED <from> <to>\\`: print "Running local-gstack v{to} (just updated!)".'],
    [/^if \[ -f "\$HOME\/\.gstack-artifacts-remote\.txt" \]; then\n[\s\S]*?^fi$/m,
      '_BRAIN_REMOTE_FILE="$_GH/.gstack-artifacts-remote.txt"'],
    ['if command -v jq >/dev/null 2>&1 && [ -f "$HOME/.claude.json" ]',
      'if [ "${GSTACK_USE_CLAUDE_GBRAIN:-}" = 1 ] && command -v jq >/dev/null 2>&1 && [ -f "$HOME/.claude.json" ]'],
    [/^# Vendoring deprecation .*?\n[\s\S]*?(?=^fi # end interactive-onboarding guard)/m, ""],
    [/\\`(\$_(?:BIN\/gstack-config|BRAIN_CONFIG_BIN))(?= set )/g, '\\`"$1"'],
    ['for _PF in $(find "$_GH/analytics" -maxdepth 1 -name \'.pending-*\' 2>/dev/null); do',
      'for _PF in "$_GH"/analytics/.pending-*; do'],
    ['the update check asks GitHub for the latest version about hourly',
      'the update check asks GitHub for the latest local-gstack release about hourly'],
    ['If A/B and \\`~/.gstack/.git\\` is missing', 'If A/B and \\`$_GH/.git\\` is missing'],
  ]);
  patchRuntimeFile(destination, "bin/gstack-paths", [
    [/elif \[ -n "\$\{HOME:-\}" \]; then\n  _plan_root=.*\nelse\n  _plan_root=.*\nfi/, 'else\n  _plan_root="$_state_root/plans"\nfi'],
    ['reinstall gstack with ./setup (in the gstack checkout) or /gstack-upgrade.', 'run bun run local-gstack from the project root.'],
  ]);
}
