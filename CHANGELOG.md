# Changelog

Each release's notes are its section here, if it has one, followed by the
upstream gstack releases it picks up. Releases that only update gstack need no
section.

## 0.3.1

- `/gstack-qa worst-case` and `/gstack-qa-only worst-case` check sizes, zoom
  and dark mode with OpenCode Browse. They skip gstack's design-lint, which
  needs gstack's own browser, and say so in the report.
- Design Shotgun's new live mode checks each version in OpenCode Browse.

## 0.3.0

- `/gstack-upgrade`, or `bun run local-gstack upgrade`, upgrades the repo to the
  latest release in one step. It updates `package.json` and `bun.lock`,
  installs the new skills and shows what changed. If any step fails, it
  restores both files.
- Like upstream gstack, skills check for a new release when they start and
  offer to upgrade now, always, later or never. The check looks for
  local-gstack releases, about once an hour, and
  `gstack-config set update_check false` turns it off.
- After pulling a teammate's upgrade, the next skill start installs the
  version the repo now pins.
- New gstack releases are tracked automatically: a passing build opens a pull
  request, and merging it publishes the release.

Upgrading from 0.2.x is one last manual step; see the README.

## 0.2.1

- Review, Ship, and Land and Deploy no longer call helpers from a global gstack install.
- Plan reviews find Office Hours design docs again, and QA picks up test plans from Plan Eng Review and Ship.
- Canary, Benchmark, Scrape, and Diagram run upstream's full workflows through OpenCode Browse.
- Land and Deploy no longer expects output from the old browser, so it can't trigger a false rollback.
- The installer verifies a bundle checksum, removes commands for retired skills, and can recover an interrupted install with `install --recover`.
- Commands work in repo paths that contain spaces.

## 0.2.0

Installs all 63 skills from gstack v1.105.4.0, with OpenCode slash commands
and repo-local runtime helpers. Browser workflows use OpenCode Browse.

## 0.1.0

First release: `/gstack-qa` and `/gstack-qa-only`, using OpenCode Browse for
browser checks.
