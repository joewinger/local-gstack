# Browser repair verification

Use this only for an already-reproduced browser defect. Re-establish the original
fixture and viewport via OpenCode Browse. Run the minimized sequence from the
same starting URL and confirm the expected result with a fresh snapshot or the
same observable check used before the fix. Resolve new refs for each replay.
Check an adjacent happy path. Use the shared exploratory checkpoints and stop
at the deadline.

Follow Browser Setup's safe capture rules. Use `browse.screenshot` to save a
fresh `screenshots/issue-NNN-after.png` (add a suffix if it exists) with the same
viewport, scale and region as the safe before PNG. Compare only like-for-like
captures. A pixel difference alone does not verify the repair. Compare console
results captured across the same interaction if relevant. Link the actual
replay, observation and saved screenshots; mark unavailable checks as blocked
or not run. Functional repairs skip this section.
