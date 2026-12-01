## Workflow

### Phase 1: Initialize

Follow Browser Setup and the shared exploratory clock and checkpoint rules.
Start on the approved URL with a fresh Browse tab, or use a user-lent tab only
when the user has provided it for this run.

### Phase 2: Authenticate (if needed)

Use Browse handoff. Reinspect the tab after the user returns control. If access
remains blocked, record the affected coverage as blocked.

### Phase 3: Orient

Record the URL and navigation result, inspect the accessibility snapshot and
capture `screenshots/initial.png`. Use `browse.console` capture before a reload
or interaction when checking console health; read the results afterward.
Identify key flows and their expected outcomes before interacting.

### Phase 4: Explore

For each probe, inspect, act through `browse.click`, `browse.fill`, `browse.press`
or another purpose-built Browse tool, then confirm the outcome with a fresh
snapshot or a specific wait. For responsive checks, use `browse.emulate` and
compare outcomes at desktop and mobile viewports. Only use `browse.eval` when
there is no suitable Browse tool, for narrow, read-only observations such as
navigation timings. Walk authorized in-scope links and record actual status and
visible results. Do not treat an unchecked link or console as clean.

### Phase 5: Document

Replay a suspected issue once from its initial fixture, then minimize it
within the shared budget. Record the URL, control role/name or selector,
action and expected/observed outcome. For interaction issues, capture
`issue-NNN-step-N.png` and `issue-NNN-result.png` where useful. For static
issues, use `browse.screenshot` with `labels: true` if labels help locate the
defect. Save only evidence safe to retain.
