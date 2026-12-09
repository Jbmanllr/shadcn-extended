# `@systheme/time`

Zero-dependency, pure TypeScript, RSC-safe temporal engines powering `Systheme` (`shadcn-systheme`) date, time, time-range, and date-time pickers (`sideEffects: false`, zero runtime dependencies, no React, no Base UI, no `date-fns`).

## Installation

```bash
pnpm add @systheme/time
```

## Subpath Exports (No Root Barrel)

This package intentionally exposes **no root barrel export** (`"@systheme/time"`). Import strictly from the subpath you need:

- `@systheme/time/grid` — `00:00:00`-anchored **Wall Time** step grids, O(1) enablement, **Overnight Window** bounds (`min > max`), circular stepping, `ColumnGoal` resolution, and typed time parsing.
- `@systheme/time/range` — **Time Range** validation, **Partial Selection** helpers, duration formatting, **Sticky Duration** shifting, and two-click **Time Slot** transitions.
- `@systheme/time/format` — Canonical 24-hour **Wall Time** parsing/formatting, bounded-cache UTC `Intl` **Hour Cycle** detection, label/locale stabilization, and tolerant localized input parsing.
- `@systheme/time/dst` — ECMAScript `TimeClip` validation, IANA/ISO timezone normalization, wall-clock part reading, TC39 Temporal-aligned **DST Disambiguation**, and spring-forward gap / fall-back fold detection.

## Documentation

Full API reference, auto-extracted type tables, and picker integration guides live in the documentation site at [/docs/packages/time](/docs/packages/time):

- [Overview](/docs/packages/time) (`index`)
- [Grid Engine](/docs/packages/time/grid) (`@systheme/time/grid`)
- [Range Engine](/docs/packages/time/range) (`@systheme/time/range`)
- [Formatting & Parsing](/docs/packages/time/format) (`@systheme/time/format`)
- [DST Disambiguation](/docs/packages/time/dst) (`@systheme/time/dst`)

Repository source: [Jbmanllr/systheme](https://github.com/Jbmanllr/systheme/tree/main/packages/time).

## License

MIT — Copyright (c) 2026 Jean-Baptiste Manillier.
