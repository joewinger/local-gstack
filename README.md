# local-gstack

[gstack](https://github.com/garrytan/gstack) QA skills installed per Git repo
for OpenCode. Browser QA uses OpenCode Browse. The package includes the two
upstream QA workflows, their report templates, and their deadline and evidence
helpers.

## Install

Requires Git, Bun 1.4.2 or newer, and OpenCode V2 on macOS or Linux. Connect
OpenCode's Browse tools for browser QA; API, CLI, job, worker and webhook QA
can run without a browser connection.

From the project:

```sh
bun add --dev --exact https://github.com/joewinger/local-gstack/releases/download/v0.1.0/local-gstack-0.1.0.tgz
bun run local-gstack
```

Open the project in OpenCode:

- `/gstack-qa https://your-staging.example --quick` — test, fix and verify.
- `/gstack-qa-only https://your-staging.example --quick` — test and report.
  You can also name a functional target, such as a documented CLI command.

The installer writes under `.opencode/`, records the package version and
upstream commit in `local-gstack.lock.json`, and adds ignore entries for the
generated files and local QA reports. Commit the pin, `.gitignore`,
`package.json`, and `bun.lock`. On a fresh clone or worktree, run
`bun install --frozen-lockfile` and `bun run local-gstack`.

To upgrade, change the release tarball version in the `bun add` command, then
run `bun run local-gstack install --update` and commit the updated pins.

## Maintain

`upstream.json` pins a gstack release tag and full commit SHA. `bun run build`
renders OpenCode skills from that commit and packages the two QA workflows.
`overlays/` contains the OpenCode Browse instructions; `scripts/adapt.mjs`
applies them and removes upstream's global preamble. A build fails if patch
anchors or section inventories change, or if generated instructions reference
an upstream browser or global gstack runtime.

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
