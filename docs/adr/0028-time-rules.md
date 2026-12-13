# ADR-0028: Keep range validation and wall clock formatting in the time package

Accepted on 2026-12-13.

A second click in a Time Range Picker may complete the selection or start it again. The [range engine](../../packages/time/src/range.ts) already knows whether the endpoints belong to the same Overnight Window, whether crossing midnight is allowed and whether the duration is valid. Ask it once. Keep the same-slot clear or zero-length decision in the transition, and consult start eligibility only when choosing a new start. A valid end can be too late to start another range.

Host and named zones use the same [wall parts formatter](../../packages/time/src/dst.ts). Separate lifetimes remain necessary. Host changes invalidate the current formatter. Named zones cache valid and rejected lookups. The [calendar adapter](../../registry/core/lib/pickers/calendar-date-helpers.ts) uses the package's exported formatter cache bound while managing its own localized formatter keys. The DST tests share a child process fixture that loads the installed subpath. The calendar matrix separately transpiles the adapter into a temporary consumer.

## Pending confirmation

The two host offset probes must run on either side of the installation boundary. Sharing the probe through a private import would bypass the four package exports. A new named export would require a decision about the minimum supported [preview package](../guides/installation.mdx#standalone-systhemetime-package). Keep the existing public contract until a package release can coordinate that change.
