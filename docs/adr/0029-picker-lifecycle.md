# ADR-0029: Coordinate time picker lifecycle at the overlay root

Accepted on 2026-12-13.

Each picker root knows when the overlay opens. Its mounted controls know which pending inputs to flush. Register one pair of lifecycle callbacks with [the internal time overlay](../../registry/shadcn/ui/pickers/time/time-picker-base-core.tsx). A registration owns its cleanup. This removes two sets of mutable callback refs in the roots and prevents an old control from detaching its replacement.

Time and Date Time controls share the order of operations. Flush input on open and reset column navigation on both transitions. [Range controls](../../registry/shadcn/ui/pickers/time/time-range-picker-base-controls.tsx) register separately because they restore partial selections, match trigger IDs to bounds and clear Sticky Duration. A common callback with flags for these policies would leak range state into every picker.

[Selection Commit](../../registry/shadcn/ui/foundation/selection-commit.tsx) owns the controlled close request. Schedule before notifying a consumer that might close synchronously. A veto or exception clears only the matching request. Explicit actions already settled their draft. Only ordinary dismissals run dirty-input guards and settlement. Neither policy changes the public picker API.

## Cancelable notifications

A synthesized change needs live cancellation and propagation flags for exactly one notification. [React utilities](../../registry/core/lib/runtime/react-utils.ts) create those controls for Adaptive Selection, outside dismissal, Menu List, Action Bar, Command Panel and the picker shell. Each supplies its event, reason and any trigger or unmount hook. Forward existing event details unchanged. The separate test stand-in models details supplied by a host.

Every migrated item already installs React utilities. The [overlay surface contract](../../registry/core/lib/overlay/overlay-surface-contract.ts) is also used without this client module. It retains its own factory with an unmount callback under its [capability rule](../../scripts/lib/capability-isolation.mjs). Sharing across that boundary would add a client dependency or expand every standalone hook's installation.
