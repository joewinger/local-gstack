# Browser repair verification

Use this only for an already-reproduced browser defect. Re-establish the original
fixture and viewport via OpenCode Browse. Run the minimized sequence from the
same starting URL and confirm the expected result with a fresh snapshot or the
same observable check used before the fix. Resolve new refs for each replay.
Check an adjacent happy path. Use the shared exploratory checkpoints and stop
at the deadline.

Save a fresh `screenshots/issue-NNN-after.png` (add a suffix if it exists) and
compare it with the before evidence for visible changes. Compare reproducible
console results if they were relevant. Link the actual replay and screenshots;
record unavailable checks as not run. Functional repairs skip this section.
