# ADR-0029: Coordinate time picker lifecycle at the overlay root

Accepted on 2026-12-13.

Each picker root knows when the overlay opens. Its mounted controls know which pending inputs to flush. Register one pair of lifecycle callbacks with [the internal time overlay](../../registry/shadcn/ui/pickers/time/time-picker-base-core.tsx). A registration owns its cleanup. This removes two sets of mutable callback refs in the roots and prevents an old control from detaching its replacement.

Time and Date Time controls share the order of operations. Flush input on open and reset column navigation on both transitions. [Range controls](../../registry/shadcn/ui/pickers/time/time-range-picker-base-controls.tsx) register separately because they restore partial selections, match trigger IDs to bounds and clear Sticky Duration. A common callback with flags for these policies would leak range state into every picker.

[Selection Commit](../../registry/shadcn/ui/foundation/selection-commit.tsx) owns the controlled close request. Schedule before notifying a consumer that might close synchronously. A veto or exception clears only the matching request. Explicit actions already settled their draft. Only ordinary dismissals run dirty-input guards and settlement. Neither policy changes the public picker API.
