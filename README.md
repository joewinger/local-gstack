# local-gstack

> **Want to use [gstack](https://github.com/garrytan/gstack) but don't want to
> install it globally?** Me too. That's why this repo exists.
>
> local-gstack installs all of gstack's skills into one Git repo, pinned to an
> exact release. Its state stays in the repo, and it doesn't touch your global
> agent setup.
>
> **It's built for OpenCode with OpenCode Browse connected.** Every browser step
> runs through Browse; gstack's own browser isn't included. If you don't use
> OpenCode, or don't use Browse, this won't work for you. Use upstream gstack.
>
> **It isn't a hand-copied repackage of the skills.** Each release is built
> from a pinned upstream gstack release: the build downloads that exact commit,
> renders the skills with gstack's own generator, then applies checked patches
> for OpenCode Browse and repo-local state. If upstream changes something a
> patch depends on, the build fails instead of shipping stale instructions.

## Install

Requires Git, Bun 1.4.2 or newer, and OpenCode V2 on macOS or Linux, with
OpenCode Browse connected for browser work. API, CLI, job, worker and webhook
QA can run without a browser connection.

From the project:

```sh
bun add --dev --exact https://github.com/joewinger/local-gstack/releases/download/v0.3.0/local-gstack-0.3.0.tgz
bun run local-gstack
```

Open the project in OpenCode and type `/gstack-` to see the full catalog.
For example:

- `/gstack-office-hours` — pressure-test an idea and write a design doc.
- `/gstack-review` — review the current diff before it lands.
- `/gstack-qa https://your-staging.example --quick` — test, fix and verify.
- `/gstack-qa-only https://your-staging.example --quick` — test and report.
- `/gstack-ship` — run tests, review and open the PR.

The installer writes under `.opencode/`, records the package version, upstream
commit and bundle checksum in `local-gstack.lock.json`, and adds ignore rules
for generated files and gstack's state in `.gstack/`. Commit the pin,
`.gitignore`, `package.json` and `bun.lock`. On a fresh clone or worktree, run
`bun install --frozen-lockfile` and `bun run local-gstack`.

## Upgrade

Like upstream gstack, skills check for a newer release when they start and
offer to upgrade: now, always automatically, not now (asks again in a day,
then two, then a week) or never. You can also run `/gstack-upgrade` in
OpenCode, or from the shell:

```sh
bun run local-gstack upgrade           # latest release
bun run local-gstack upgrade --check   # report only
bun run local-gstack upgrade --to X.Y.Z
```

The upgrade points `package.json` at the new release tarball, updates
`bun.lock`, installs the new skills and prints the release notes. If any step
fails, it restores `package.json` and `bun.lock` and leaves the repo on its
current version. Commit the files it lists. When a teammate pulls that commit,
their next skill start notices the new pin and runs
`bun install --frozen-lockfile && bun run local-gstack`.

The installer replaces only files it generated; your own commands and ignore
rules are left alone. If an install is interrupted,
`bun run local-gstack install --recover` rolls it back or finishes it.

Upgrading from 0.2.x is a one-time manual step, since those versions don't
have the upgrade command:

```sh
bun remove local-gstack
bun add --dev --exact https://github.com/joewinger/local-gstack/releases/download/v0.3.0/local-gstack-0.3.0.tgz
bun run local-gstack install --update
```

## What's different from upstream

- **Browser:** OpenCode Browse only. There's no `$B` binary, Aside or bundled
  Chromium. When Browse isn't connected, the browser part of a workflow is
  reported as blocked and the rest continues.
- **Rewritten skills:** seven skills existed to operate gstack's own browser or
  its global install, so they're short OpenCode versions with the same
  commands: `/gstack-browse`, `/gstack-open-gstack-browser`,
  `/gstack-setup-browser-cookies` (uses your browser's existing session and
  never imports cookies), `/gstack-pair-agent`, `/gstack-skillify` (saves a
  project skill), `/gstack-upgrade` (upgrades this repo's pin) and
  `/gstack-make-pdf`. `/gstack-diagram` uses gstack's bundled diagram renderer
  through Browse. The other 55 skills are upstream's workflows, adapted.
- **Browse limits:** Browse can't export a PDF, so `/gstack-make-pdf` builds
  print-ready HTML and hands the final Save as PDF to you.
  `/gstack-design-motion` records in real time, not frame by frame.
- **State and privacy:** gstack's state, plans, reports and design API keys go
  in `.gstack/local-gstack/`, inside the repo. Update checks ask GitHub for
  local-gstack's latest release, not upstream gstack's, about once an hour;
  `.opencode/skills/local-gstack/.runtime/bin/gstack-config set update_check false`
  turns them off. Telemetry stays off unless you turn it on for this project.
- **Safety skills:** `/gstack-careful`, `/gstack-freeze` and `/gstack-guard` are
  advisory in OpenCode; the installer registers no hooks.
- **Other tools:** skills that call Codex, Claude Code, Capy, Ubicloud, GBrain
  or a physical iOS device still need those tools. `/gstack-setup-gbrain` asks
  separately before changing any global agent configuration.

## Maintain

`upstream.json` pins a gstack release tag and full commit SHA. `bun run build`
downloads that commit, renders the OpenCode catalog and packages the local
runtime. `overlays/` and `scripts/` contain the adaptations. The build fails if
the render omits an upstream skill, a patch no longer matches, a skill
references a missing section, or an adapted skill still points at the old
browser or a global gstack install.

```sh
bun run build
bun test
bun pm pack
```

Twice a week, a workflow checks for a new stable gstack release. When it finds
one, it bumps the patch version and runs the build, tests and a packed install
on macOS and Linux. If those pass, it opens a PR and closes any older update
PR, so there's only one to merge. If they fail, usually because upstream
changed text a patch matches, it opens an issue that links the failing run.
The next successful run closes that issue.

Merging releases: when `package.json` on `main` has a version with no release
yet, a workflow runs the same checks, packs the tarball and publishes
`v<version>`. Repos see it at their next skill start. The release notes are the
version's `CHANGELOG.md` section, if any, followed by the notes of every
upstream gstack release since the previous release. To release by hand, run
`bun scripts/set-version.mjs X.Y.Z`, which also updates the install commands
above, and merge to `main`.

Every check also upgrades the candidate from published releases, using their
own upgrade code: the first release with `local-gstack upgrade` (0.3.0) and the
latest one. So a change that would strand repos on an old release fails CI.
Releases are immutable, and the installer checks each bundle against its
recorded checksum.

GitHub pauses scheduled workflows in public repos after 60 days without
activity, and emails a warning first. Merging update PRs counts as activity.
If the update workflow is ever paused, re-enable it in the Actions tab or run
`gh workflow enable upstream.yml`.

gstack is MIT-licensed by Garry Tan. Its license is included in the package
and installed bundle.
