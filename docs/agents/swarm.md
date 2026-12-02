# Swarm Discipline

Operational rules for multi-agent swarms on this repository.

- **Monitor large swarms:** spawn a `swarm_monitor` worker whenever a swarm has more than 3 active workers so stalled peers are detected automatically without coordinator status-polling loops.
- **Post atomically before parking:** workers must report their outcome or blocker via `post_message` mentioning `@coordinator` (or the next peer) in the same turn as `swarm_wait`; never go idle silently after finishing work.
- **Keep `merger` idempotent:** before launching any verification gate, check `manage_task{action:"list"}` and the last verified `HEAD` on the board; reuse passing checks on an unchanged commit instead of running duplicate gates.
- **Kill before branch cleanup:** always `swarm{action:"kill"}` a worker before running `git branch -d` on its branch, since an active worktree locks the branch.
- **Report wave boundaries:** post a brief status line to the user at each wave boundary (merged, in progress, blockers/ETA) so long runs stay visible.
