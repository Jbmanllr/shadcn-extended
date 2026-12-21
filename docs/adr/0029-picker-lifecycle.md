# ADR-0029: Coordinate time picker lifecycle at the overlay root

> [ADR-0033](0033-adobe-date-and-time.md) replaces the temporal package, picker APIs and time-specific lifecycle described here.

Accepted on 2026-12-13.

Each picker root knows when the overlay opens. Its mounted controls know which pending inputs to flush. Register one pair of lifecycle callbacks with the internal time overlay. A registration owns its cleanup. This removes two sets of mutable callback refs in the roots and prevents an old control from detaching its replacement.

Time and Date Time controls share the order of operations. Flush input on open and reset column navigation on both transitions. Range controls register separately because they restore partial selections, match trigger IDs to bounds and clear Sticky Duration. A common callback with flags for these policies would leak range state into every picker.

Selection Commit (retired into [temporal-picker](../../registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx) by [ADR-0033](0033-adobe-date-and-time.md)) owned the controlled close request. Schedule before notifying a consumer that might close synchronously. A veto or exception clears only the matching request. Explicit actions already settled their draft. Only ordinary dismissals run dirty-input guards and settlement. Neither policy changes the public picker API.

## Cancelable notifications

A synthesized change needs live cancellation and propagation flags for exactly one notification. [React utilities](../../registry/core/lib/runtime/react-utils.ts) create those controls for Adaptive Selection, outside dismissal, Menu List, Action Bar, Command Panel, Temporal Picker, Drilldown, Overlay Session, Bar Disclosure, and Overflow List. Each supplies its event, reason and any trigger or unmount hook. Forward existing event details unchanged. The separate test stand-in models details supplied by a host.

Every migrated item already installs React utilities. The former `overlay-surface-contract` library has been retired, and [overlay-session.ts](../../registry/core/lib/overlay/overlay-session.ts) (used by [useAdaptiveOverlay](../../registry/core/hooks/use-adaptive-overlay.ts)) uses `createCancelableChangeDetails` from React utilities directly.
