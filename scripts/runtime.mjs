import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { browserSkills } from "./browser-skills.mjs";

export function copyRuntime(upstream, destination, bundle, inventory, adapt) {
  const filter = (source) => {
    const path = relative(upstream, source);
    if (/(?:^|\/)(?:node_modules|\.git|\.github|test|fixtures|browser-skills|extension)(?:\/|$)/.test(path)) return false;
    if (/^bin\/(?:gstack-aside-repl|gstack-browser-ensure|gstack-render\.ts|gstack-motion-capture\.ts|gstack-session-update|gstack-update-check|gstack-capy-install|gstack-uninstall|dev-setup)$/.test(path)) return false;
    if (/^scripts\/build\.sh$|^lib\/aside-(?:render|setup|repl)/.test(path)) return false;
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
    for (const entry of readdirSync(join(bundle, skill))) {
      const source = join(bundle, skill, entry);
      const target = join(destination, own, entry);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(source, target, { recursive: true });
    }
  }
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
  writeFileSync(shellPath, bash.replace(shellAnchor, `  _gstack_user_home
  if [ -z "\${GSTACK_STATE_ROOT:-}" ]; then
    local _local_root
    _local_root=$(git rev-parse --show-toplevel 2>/dev/null) || _local_root=""
    if [ -n "$_local_root" ] && [ -f "$_local_root/local-gstack.lock.json" ]; then
      _gstack_sr_root="$_local_root/.gstack/local-gstack"; _gstack_sr_var="local-gstack"
      return
    fi
  fi
  if [ -n "\${GSTACK_STATE_ROOT:-}" ];`));

  const tsPath = join(destination, "lib/state-root.ts");
  const ts = readFileSync(tsPath, "utf8");
  const tsAnchor = "  const home = userHome(env, platform);\n  return home ? `${home}/.gstack` : '.gstack';";
  if (!ts.includes(tsAnchor)) throw new Error("gstack state-root TypeScript adapter anchor changed");
  writeFileSync(tsPath, ts.replace(tsAnchor, `  if (env === process.env) {
    const repo = spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' });
    const root = repo.status === 0 ? repo.stdout.trimEnd() : '';
    if (root && fs.existsSync(\`\${root}/local-gstack.lock.json\`)) return \`\${root}/.gstack/local-gstack\`;
  }
${tsAnchor}`).replace("import * as fs from 'node:fs';", "import * as fs from 'node:fs';\nimport { spawnSync } from 'node:child_process';"));

  const doctor = join(destination, "bin/gstack-doctor");
  const originalDoctor = readFileSync(doctor, "utf8");
  const localDoctor = originalDoctor
    .replace(/check_install\(\) \{[\s\S]*?\n\}\n/, `check_install() {
  if [ -f "$ROOT/../.local-gstack.json" ]; then
    row ok "install root" "$ROOT (OpenCode project install)"
  else
    row fail "install root" "$ROOT (missing local-gstack metadata)" "bun run local-gstack"
  fi
}
`)
    .replace(/check_browse\(\) \{[\s\S]*?\n\}\n/, `check_browse() {
  row ok "browser configuration" "OpenCode Browse; verify connection with browse.status"
}
`)
    .replace("browse/dist/find-browse design/dist/design make-pdf/dist/pdf bin/gstack-global-discover",
      "design/dist/design bin/gstack-global-discover")
    .replace("find-browse, design, pdf, gstack-global-discover launch ($n of 4)",
      "design and gstack-global-discover launch ($n of 2)");
  if (localDoctor === originalDoctor || localDoctor.includes("browse/dist")) {
    throw new Error("gstack doctor adapter anchors changed");
  }
  writeFileSync(doctor, localDoctor);

  const skillStart = join(destination, "bin/gstack-skill-start");
  const originalStart = readFileSync(skillStart, "utf8");
  const prefix = 'echo "SKILL_PREFIX: $_SKILL_PREFIX"';
  if (!originalStart.includes(prefix)) throw new Error("gstack skill-start prefix anchor changed");
  writeFileSync(skillStart, originalStart.replace(prefix, 'echo "SKILL_PREFIX: true"'));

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
