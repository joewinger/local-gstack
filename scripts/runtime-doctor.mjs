import { patchRuntimeFile } from "./runtime-helpers.mjs";

const browserStatus = "OpenCode Browse connection and rendering are unverified; check browse.status in the OpenCode session";

export function adaptRuntimeDoctor(destination) {
  patchRuntimeFile(destination, "bin/gstack-doctor", [
    [/check_install\(\) \{[\s\S]*?\n\}\n/, `check_install() {
  if [ -f "$ROOT/../.local-gstack.json" ]; then
    row ok "install root" "$ROOT (OpenCode project install)"
  else
    row fail "install root" "$ROOT (missing local-gstack metadata)" "bun run local-gstack"
  fi
}
`],
    [/check_browse\(\) \{[\s\S]*?\n\}\n/, `check_browse() {
  row warn "browser" "${browserStatus}"
}
`],
    ["browse/dist/find-browse design/dist/design make-pdf/dist/pdf bin/gstack-global-discover",
      "design/dist/design bin/gstack-global-discover"],
    ["find-browse, design, pdf, gstack-global-discover launch ($n of 4)",
      "design and gstack-global-discover launch ($n of 2)"],
    ["\ncheck_rescue_refs\ncheck_state_root\ncheck_bun\ncheck_hooks\n", "\ncheck_state_root\ncheck_bun\n"],
    ["\ncheck_codex_hooks\n", "\n"],
    ["\ncheck_journal\ncheck_guard_log\ncheck_claude_md\n", "\ncheck_guard_log\n"],
    ["Claude Code CLI not found; the Claude Code host and Claude outside reviews are unavailable",
      "Optional Claude Code CLI not found; Claude outside reviews are unavailable"],
    ["(PowerShell user variable or the env block of ~/.claude/settings.json), then restart Claude Code",
      "in the environment used to launch OpenCode"],
    ["reinstall gstack from a fresh checkout of https://github.com/garrytan/gstack, then run its ./setup",
      "bun run local-gstack from the project root"],
    ["reinstall gstack from a fresh checkout of https://github.com/garrytan/gstack",
      "bun run local-gstack from the project root"],
    [/cd \$SRC && \.\/setup(?! --host)/g, "run bun run local-gstack from the project root"],
  ]);

  patchRuntimeFile(destination, "bin/gstack-doctor-components.sh", [
    ['GSTACK_DOCTOR_COMPONENTS="claude', 'GSTACK_DOCTOR_COMPONENTS="install claude'],
    ['GSTACK_DOCTOR_CORE="runtime pins state-root privacy cores revision floor wrapper"',
      'GSTACK_DOCTOR_CORE="install runtime pins state-root privacy cores revision floor"'],
    ['GSTACK_DOCTOR_SKILLS="autoplan', 'GSTACK_DOCTOR_SKILLS="gstack autoplan'],
    ['GSTACK_BROWSER_LAZY_REASON="lazy; gstack-browser-ensure installs on first use"',
      `GSTACK_BROWSER_LAZY_REASON="${browserStatus}"`],
    ["    claude) printf '%s' 'Claude skills' ;;",
      "    install) printf '%s' 'OpenCode project installation' ;;\n    claude) printf '%s' 'Claude skills' ;;"],
    ["'Chromium launch and render'", "'OpenCode Browse connection and rendering'"],
    ["    claude) printf '%s' 'host' ;;", "    install) printf '%s' 'core' ;;\n    claude) printf '%s' 'host' ;;"],
    ["printf '%s' 'claude codex patch codex-cli'", "printf '%s' 'codex-cli'"],
    ["printf '%s' 'claude codex patch browse-bundle browser'", "printf '%s' ''"],
    ["printf '%s' 'claude codex patch'", "printf '%s' ''"],
    ["|build-check) printf '%s' 'claude'", "|build-check|gstack) printf '%s' ''"],
    ["|build-check) printf '%s' ''", "|build-check|gstack) printf '%s' ''"],
    ["setup-browser-cookies|connect-chrome|land-and-deploy) printf '%s' 'codex-cli'",
      "setup-browser-cookies|connect-chrome|land-and-deploy) printf '%s' ''"],
  ]);

  patchRuntimeFile(destination, "bin/gstack-doctor-check.sh", [
    [/^\. "\$BIN\/gstack-install-registry\.sh".*\n/m, ""],
    ['  if [ -n "$CHECK_FOR" ]; then\n    extra=$(gstack_doctor_skill_requires', `  if [ -n "$CHECK_FOR" ]; then
    case "$CHECK_FOR" in gstack-upgrade) ;; gstack-*) CHECK_FOR="\${CHECK_FOR#gstack-}" ;; esac
    extra=$(gstack_doctor_skill_requires`],
    [/  else\n    for host in \$GSTACK_DOCTOR_HOSTS; do[\s\S]+?\n  fi\n  _dc_required=/, `  else
    _dc_label="for=opencode"
  fi
  _dc_required=`],
    [/# _dc_host_status HOST[\s\S]*?(?=^_dc_check_codex_cli)/m, `_dc_check_install() {
  if [ ! -f "$ROOT/../.local-gstack.json" ]; then
    _dc_row FAIL install "missing local-gstack metadata at $ROOT/.." "run bun run local-gstack from the project root" COMPONENT_MISSING
  elif [ -n "$CHECK_FOR" ] && [ "$CHECK_FOR" != review-voice ] &&
       [ ! -f "$ROOT/\${CHECK_FOR#gstack-}/SKILL.md" ]; then
    _dc_row FAIL install "the installed $CHECK_FOR skill is missing under $ROOT" "run bun run local-gstack from the project root" COMPONENT_MISSING
  else
    _dc_row PASS install "$ROOT (OpenCode project install)"
  fi
}

_dc_check_upstream_component() {
  _dc_fail_or_skip "$1" "$(gstack_doctor_component_title "$1") is outside this OpenCode project install" "check the separate upstream installation if you need that component" COMPONENT_MISSING "not part of the OpenCode project install"
}

`],
    ['optional_note="optional; a Claude subagent serves as the outside voice"',
      'optional_note="optional outside review CLI"'],
    ['  cfg codex_reviews enabled; reviews=$_cfg',
      `  if ! _dc_has "$_dc_required $_dc_optional" codex-cli && [ "$LIVE" -ne 1 ]; then
    _dc_row SKIP codex-cli "not needed for the selected check; use --require codex-cli to check this integration"
    return
  fi
  cfg codex_reviews enabled; reviews=$_cfg`],
    [/_dc_check_browse_bundle\(\) \{[\s\S]*?\n# _dc_check_helpers/, `_dc_check_browser() {
  if _dc_has "$_dc_required" browser; then
    _dc_row FAIL browser "$GSTACK_BROWSER_LAZY_REASON" "verify the connection and page in OpenCode with browse.status and browse.navigate" BROWSER_UNAVAILABLE
  else
    _dc_row SKIP browser "$GSTACK_BROWSER_LAZY_REASON"
  fi
}

# _dc_check_helpers`],
    ["install Bun $GSTACK_BUN_TESTED with the checksum-verified recipe in $SRC/bin/gstack-capy-install (or: bun upgrade), then cd $SRC && ./setup",
      "install or upgrade Bun to $GSTACK_BUN_TESTED or newer (https://bun.sh)"],
    ["(bin/gstack-capy-install installs gstack's verified Bun alongside when a pin names it)", ""],
    ["update_check=$(_dc_cfg update_check true)", "update_check=off (managed by local-gstack)"],
    ['  head=$(git -C "$ROOT_REAL" rev-parse --short HEAD 2>/dev/null | clamp \'0-9a-f\' 12)',
      `  head=$(sed -n 's/^[[:space:]]*"commit":[[:space:]]*"\\([0-9a-f]\\{40\\}\\)".*$/\\1/p' "$ROOT/../.local-gstack.json" 2>/dev/null | head -1)`],
    [/  target=\$\(git -C "\$ROOT_REAL" rev-parse --verify[\s\S]*?\n\}/, `  case "$want" in
    *[!0-9a-f]*) ;;
    *) if [ "\${#want}" -ge 7 ] && [ "\${head#"$want"}" != "$head" ]; then
         _dc_row PASS revision "$installed ($head) matches --revision $want$_dc_min_note"
         return
       fi ;;
  esac
  _dc_row FAIL revision "installed \${installed:-unknown}\${head:+ at $head} (requested $want)" "install a local-gstack release whose upstream pin matches $want" REVISION_UNMET
}`],
    [/_dc_check_wrapper\(\) \{[\s\S]*?\n\}/, `_dc_check_wrapper() {
  _dc_fail_or_skip wrapper "Capy wrappers are outside this OpenCode project install" "check with the Capy installer if you need that integration" CAPY_WRAPPER_STALE "not a Capy install"
}
`],
    // Explicit --require wrapper must fail; it is not a core component.
    ["      claude|codex) _dc_check_host \"$id\" ;;\n      patch) _dc_check_patch ;;",
      '      install) _dc_check_install ;;\n      claude|codex|patch|browse-bundle) _dc_check_upstream_component "$id" ;;'],
    ["      browse-bundle) _dc_check_browse_bundle ;;\n", ""],
  ]);
}
