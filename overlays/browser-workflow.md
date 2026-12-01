## Workflow

### Phase 1: Initialize

Follow Browser Setup and the shared exploratory clock and checkpoint rules.
Start on the approved URL with a fresh Browse tab, or use a user-lent tab only
when the user has provided it for this run. To observe the first load's console,
open a fresh `about:blank` tab with `browse.tabs` (`action: "new"` and the approved
origins), start `browse.console({action: "start", tab})`, then navigate that tab
to the authorized URL. If starting capture only after navigation, report the
first load's console as unobserved.

### Phase 2: Authenticate (if needed)

Use Browse handoff. Reinspect the tab after the user returns control. If access
remains blocked, record the affected coverage as blocked.

### Phase 3: Orient

Record the safe URL and navigation result, inspect the accessibility snapshot
and capture `screenshots/initial.png` when safe under Browser Setup. Use
`browse.console({action: "start", tab})` before a permitted load or interaction
and `browse.console({action: "read", tab})` afterward. Record only safe relevant
entries with their observed type/source; identify the interval observed and any
buffer or filtering limits. A console message does not prove an uncaught error
or failed request. Stop capture when done (`action: "stop"`).
Identify key flows and their expected outcomes before interacting.

### Phase 4: Explore

For each probe, inspect, act through `browse.click`, `browse.fill`, `browse.press`
or another purpose-built Browse tool, then confirm the outcome with a fresh
snapshot or `browse.wait_for` with a concrete URL, locator or text condition.
For responsive checks, use `browse.emulate` with `viewport: {width, height,
mobile: true}` and `touch: true` as needed in an owned tab; record the dimensions,
compare with desktop and label the result as Chromium emulation. Use the
observed control or a real device handoff when touch behavior matters; emulation
does not prove physical-device or Safari behavior. Only use `browse.eval` when
there is no suitable Browse tool, for narrow read-only observations such as
navigation timings; its results are unredacted. Walk authorized in-scope links
and record the actual status when available and the visible result. Do not treat
an unchecked link or console as clean.

### Phase 5: Document

Replay a suspected issue once from its initial fixture, then minimize it
within the shared budget. Record the URL, control role/name or selector,
action and expected/observed outcome. For interaction issues, capture
`issue-NNN-step-N.png` and `issue-NNN-result.png` where useful. For static
issues, use `browse.screenshot` with `labels: true` if labels help locate the
defect (viewport PNG). Use the safe capture rules in Browser Setup for both
images and the label list; keep the actual sanitized observation and specify
when no screenshot was retained. Do not count unsaved, blocked or unsafe
captures as evidence files.
