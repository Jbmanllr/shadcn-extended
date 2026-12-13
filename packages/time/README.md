# `@systheme/time`

Zero-dependency, pure TypeScript, RSC-safe temporal engines powering `Systheme` (`shadcn-systheme`) time, time-range, and date-time pickers (`sideEffects: false`, zero runtime dependencies, no React, no Base UI, no `date-fns`).

## Installation

Use Node.js 22.22.0 or later. During the preview, [configure the package in your workspace or npm registry](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/guides/installation.mdx#standalone-systhemetime-package) before running the install command.

```bash
pnpm add @systheme/time
```

## Subpath Exports (No Root Barrel)

This package intentionally exposes **no root barrel export** (`"@systheme/time"`). Import strictly from the subpath you need:

- `@systheme/time/grid` — `00:00:00`-anchored **Wall Time** step grids, O(1) enablement, **Overnight Window** bounds (`min > max`), circular stepping, `ColumnGoal` resolution, and typed time parsing.
- `@systheme/time/range` — **Time Range** validation, **Partial Selection** helpers, duration formatting, **Sticky Duration** shifting, and two-click **Time Slot** transitions.
- `@systheme/time/format` — Canonical 24-hour **Wall Time** parsing/formatting, bounded-cache UTC `Intl` **Hour Cycle** detection, label/locale stabilization, and tolerant localized input parsing.
- `@systheme/time/dst` — ECMAScript `TimeClip` validation, IANA/ISO timezone normalization, host cache invalidation with `getHostTimeZoneCacheKey()`, wall-clock part reading, TC39 Temporal-aligned **DST Disambiguation**, and spring-forward gap / fall-back fold detection.

## Documentation

Full API reference, auto-extracted type tables, and picker integration guides live in [`docs/packages/time`](https://github.com/Jbmanllr/shadcn-extended/tree/main/docs/packages/time):

- [Overview](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/index.mdx) (`index`)
- [Grid Engine](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/grid.mdx) (`@systheme/time/grid`)
- [Range Engine](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/range.mdx) (`@systheme/time/range`)
- [Formatting & Parsing](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/format.mdx) (`@systheme/time/format`)
- [DST Disambiguation](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/dst.mdx) (`@systheme/time/dst`)

Repository source: [Jbmanllr/shadcn-extended](https://github.com/Jbmanllr/shadcn-extended/tree/main/packages/time).

## License

MIT — Copyright (c) 2026 Jean-Baptiste Manillier.
