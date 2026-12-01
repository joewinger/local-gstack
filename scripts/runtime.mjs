import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { browserSkills } from "./browser-skills.mjs";
import { adaptRuntimeDoctor } from "./runtime-doctor.mjs";
import { adaptRuntimeDocs, adaptRuntimeReferences } from "./runtime-references.mjs";
import { adaptRuntimeHelpers } from "./runtime-helpers.mjs";

export function copyRuntime(upstream, destination, bundle, inventory, adapt) {
  const filter = (source) => {
    const path = relative(upstream, source);
    if (/(?:^|\/)(?:node_modules|\.git|\.github|test|fixtures|browser-skills|extension)(?:\/|$)/.test(path)) return false;
    if (/^bin\/(?:gstack-aside-repl|gstack-browser-ensure|gstack-extension|gstack-render\.ts|gstack-motion-(?:capture\.ts|encode)|gstack-session-update|gstack-update-check|gstack-capy-install|gstack-uninstall|dev-setup)$/.test(path)) return false;
    if (/^scripts\/(?:build(?:-app)?\.sh$|app(?:\/|$))|^lib\/(?:aside-(?:render|setup|repl)|motion-(?:capture|encode)\.ts$)/.test(path)) return false;
    return !/(?:^|\/)SKILL\.md(?:\.tmpl)?$/.test(path);
  };
  mkdirSync(destination, { recursive: true });
  for (const item of [
    "bin", "lib", "scripts", "hosts", "modules", "crew", "design/src", "docs",
    "agents", "model-overlays", "capy", "supabase", ".gstack", "ETHOS.md", "NOTICE.md", "VERSION",
    "package.json", "licenses",
  ]) {
    cpSync(join(upstream, item), join(destination, item), { recursive: true, filter });
  }
  for (const skill of inventory) {
    const own = skill === "gstack" ? "gstack" : skill.replace(/^gstack-/, "");
    const folder = join(upstream, own);
    if (!Object.hasOwn(browserSkills, skill) && existsSync(folder)) {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        if (/^README\.md$|^SKILL\.md|^\./.test(entry.name) || entry.name === "sections") continue;
        if (entry.isSymbolicLink()) continue;
        const into = join(destination, own, entry.name);
        if (existsSync(into)) continue;
        mkdirSync(dirname(into), { recursive: true });
        cpSync(join(folder, entry.name), into, { recursive: true, filter });
      }
    }
    adaptRuntimeReferences(destination, own);
    for (const entry of readdirSync(join(bundle, skill))) {
      const source = join(bundle, skill, entry);
      const target = join(destination, own, entry);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(source, target, { recursive: true });
    }
    const manifest = join(folder, "sections/manifest.json");
    if (existsSync(manifest)) {
      const sections = join(destination, own, "sections");
      mkdirSync(sections, { recursive: true });
      copyFileSync(manifest, join(sections, "manifest.json"));
      // Autoplan's lightweight runner reads the checklists named by these
      // manifests without going through the OpenCode skill-loading path.
      for (const { file, runner_only } of JSON.parse(readFileSync(manifest, "utf8")).sections) {
        if (runner_only && !existsSync(join(sections, file))) {
          throw new Error(`${own}: packaged runner section is missing: ${file}`);
        }
      }
    }
  }
  const remoteSlug = join(destination, "browse/bin/remote-slug");
  mkdirSync(dirname(remoteSlug), { recursive: true });
  copyFileSync(join(upstream, "browse/bin/remote-slug"), remoteSlug);
  chmodSync(remoteSlug, 0o755);

  // Use the upstream design CLI source directly. It is independent of browser
  // automation. The entry point disables cwd dotenv and bunfig discovery.
  const design = join(destination, "design/dist/design");
  mkdirSync(dirname(design), { recursive: true });
  writeFileSync(design, '#!/usr/bin/env bash\nexec bun --no-env-file --config=/dev/null "$(dirname "$0")/../src/cli.ts" "$@"\n');
  chmodSync(design, 0o755);
  const discover = join(destination, "bin/gstack-global-discover");
  writeFileSync(discover, '#!/usr/bin/env bash\nexec bun --no-env-file --config=/dev/null "$(dirname "$0")/gstack-global-discover.ts" "$@"\n');
  chmodSync(discover, 0o755);

  // Direct helper invocations also resolve state in the repo. Preserve explicit
  // GSTACK_STATE_ROOT for callers who already pass one.
  const shellPath = join(destination, "bin/gstack-state-root.sh");
  const bash = readFileSync(shellPath, "utf8");
  const shellAnchor = '  _gstack_user_home\n  if [ -n "${GSTACK_STATE_ROOT:-}" ];';
  if (!bash.includes(shellAnchor)) throw new Error("gstack state-root shell adapter anchor changed");
  const shellPrivacyAnchor = '  _gstack_config_from_root "$_gstack_cfg_legacy" "$1"\n  [ -n "$_gstack_cfg_one" ] || return 0';
  if (!bash.includes(shellPrivacyAnchor)) throw new Error("gstack state-root shell privacy anchor changed");
  writeFileSync(shellPath, bash.replace(shellAnchor, `  _gstack_user_home
  if [ -z "\${GSTACK_STATE_ROOT:-}" ]; then
    local _local_root
    _local_root=$(git rev-parse --show-toplevel 2>/dev/null) || _local_root=""
    if [ -z "$_local_root" ] || [ ! -f "$_local_root/local-gstack.lock.json" ]; then
      # Subprocesses can run inside the nested artifacts Git repository.
      case "\${BASH_SOURCE[0]}" in
        */.opencode/skills/local-gstack/.runtime/bin/gstack-state-root.sh)
          _local_root=$(cd "\${BASH_SOURCE[0]%/.opencode/skills/local-gstack/.runtime/bin/gstack-state-root.sh}" && pwd -P)
          ;;
      esac
    fi
    if [ -n "$_local_root" ] && [ -f "$_local_root/local-gstack.lock.json" ]; then
      _gstack_sr_root="$_local_root/.gstack/local-gstack"; _gstack_sr_var="local-gstack"
      return
    fi
  fi
  if [ -n "\${GSTACK_STATE_ROOT:-}" ];`).replace(shellPrivacyAnchor, `${shellPrivacyAnchor}
  # Consent from another install cannot turn on this project's telemetry.
  if [ "$1" = telemetry ] && [ -z "$_gstack_cfg_value" ]; then
    case "$_gstack_cfg_one" in anonymous|community) return 0 ;; esac
  fi`));

  const tsPath = join(destination, "lib/state-root.ts");
  const ts = readFileSync(tsPath, "utf8");
  const tsAnchor = "  for (const name of STATE_ROOT_VARS) {";
  const tsPrivacyAnchor = "    if (value === null) continue;";
  if (!ts.includes(tsAnchor) || !ts.includes(tsPrivacyAnchor)) {
    throw new Error("gstack state-root TypeScript adapter anchor changed");
  }
  writeFileSync(tsPath, ts.replace(tsAnchor, `  if (env.GSTACK_STATE_ROOT) return env.GSTACK_STATE_ROOT;
  const repo = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  const root = repo.status === 0 ? repo.stdout.replace(/\\r?\\n$/, '') : '';
  if (root && fs.existsSync(\`\${root}/local-gstack.lock.json\`)) return \`\${root}/.gstack/local-gstack\`;
  const marker = '/.opencode/skills/local-gstack/.runtime/lib';
  const installDir = import.meta.dir?.replace(/\\\\/g, '/');
  if (installDir?.endsWith(marker)) {
    const project = installDir.slice(0, -marker.length);
    if (fs.existsSync(\`\${project}/local-gstack.lock.json\`)) return \`\${project}/.gstack/local-gstack\`;
  }
${tsAnchor}`)
    .replace(tsPrivacyAnchor, `${tsPrivacyAnchor}
    if (key === 'telemetry' && root !== candidates[0] && best.value === null &&
        (value === 'anonymous' || value === 'community')) continue;`)
    .replace("import * as fs from 'node:fs';", "import * as fs from 'node:fs';\nimport { spawnSync } from 'node:child_process';"));

  adaptRuntimeDoctor(destination);
  adaptRuntimeHelpers(upstream, destination);
  adaptRuntimeDocs(destination);

  // The docs copied into the runtime are reference material used by installed
  // prompts. Apply the same browser contract where they mention an old driver.
  const docs = join(destination, "docs");
  for (const file of ["askuserquestion-split.md", "askuserquestion-cjk.md", "test-value-bar.md",
    "howto-preview-a-frontend.md", "howto-diagrams-and-formats.md"]) {
    const path = join(docs, file);
    if (existsSync(path)) writeFileSync(path, adapt(`reference/${file}`, readFileSync(path, "utf8")));
  }
  copyFileSync(join(bundle, "LICENSE.gstack"), join(destination, "LICENSE"));
}
