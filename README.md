# local-gstack

The full [gstack](https://github.com/garrytan/gstack) skill catalog installed
per Git repo for OpenCode. The current release includes all 63 skills from the
pinned upstream release, with matching `/gstack-*` commands and the `/gstack`
router. Browser workflows use OpenCode Browse.

## Install

Requires Git, Bun 1.4.2 or newer, and OpenCode V2 on macOS or Linux. Connect
OpenCode's Browse tools for browser QA; API, CLI, job, worker and webhook QA
can run without a browser connection.

From the project:

```sh
bun add --dev --exact https://github.com/joewinger/local-gstack/releases/download/v0.2.0/local-gstack-0.2.0.tgz
bun run local-gstack
```

Open the project in OpenCode:

- `/gstack-qa https://your-staging.example --quick` — test, fix and verify.
- `/gstack-qa-only https://your-staging.example --quick` — test and report.
  You can also name a functional target, such as a documented CLI command.
- `/gstack-office-hours`, `/gstack-review`, and `/gstack-ship` are available in
  the same install. Type `/gstack-` to see the full catalog.

The installer writes under `.opencode/`, records the package version and
upstream commit in `local-gstack.lock.json`, and adds ignore entries for the
generated files and local QA reports. Commit the pin, `.gitignore`,
`package.json`, and `bun.lock`. On a fresh clone or worktree, run
`bun install --frozen-lockfile` and `bun run local-gstack`.

To upgrade, change the release tarball version in the `bun add` command, then
run `bun run local-gstack install --update` and commit the updated pins.
If upgrading from 0.1, use the `v0.2.0` URL above, then `install --update`.

Skills that require tools or accounts outside OpenCode still need their
upstream prerequisites. For example, Capy and live-device iOS workflows need
their respective environments. OpenCode safety skills are advisory. The
browser launcher, sign-in and sharing commands use Browse sessions; PDF
printing requires user handoff, and motion recording is real time.

## Maintain

`upstream.json` pins a gstack release tag and full commit SHA. `bun run build`
renders the full OpenCode catalog from that commit and packages its local
runtime. `overlays/` and `scripts/` contain the Browse adaptations. A build
fails if the OpenCode render omits a skill, required patch anchors change, or
generated skill instructions still refer to the upstream browser.

```sh
bun run build
bun test
bun pm pack
```

The upstream workflow checks for new stable releases twice a week and opens a
pin-update PR after the build and clean-repo tests pass. To release a tested
update, bump `package.json`, rebuild and pack, then attach the resulting tarball
to the matching GitHub release.

gstack is MIT-licensed by Garry Tan. Its license is included in the package
and installed bundle.
