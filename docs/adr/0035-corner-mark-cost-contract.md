# ADR-0035: Share one corner mark budget across layout hosts

Accepted on 2026-12-14 as an amendment to [ADR-0022](0022-shared-path-cost-contracts.md#shared-paths). The `corner-marks` module in the shadcn Style Target owns the drawing rules for [standalone marks, Container and Grid](0032-grid-guides.md#standalone-corner-marks). A page may mix all three entry points, so count work per decorated box and shared assets once per installation.

Omitting the decoration costs zero elements and zero placement calculations. Drawing all four corners takes at most one element, with no geometry reads, observers or subscriptions. Server-only composition adds zero client references and zero bytes of client JavaScript. Allow at most 768 bytes of shared CSS and 256 additional bytes of JavaScript for a direct client import, measured separately with gzip. Count optional intersection detection separately.

The [quality register](../testing.md#planned-corner-mark-limits) records the targets and measurement conditions. Verify the three installed entry points with and without marks. Add the executable counters, commands, tiers and measured values to the enforced inventory once those checks pass. The [prototype measurements](../testing/grid-parity.md#corner-mark-performance) inform the targets only.
