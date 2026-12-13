# `@shadcn-extended/time`

Zero-dependency, pure TypeScript, RSC-safe temporal engines powering `shadcn-extended` time, time-range, and date-time pickers (`sideEffects: false`, zero runtime dependencies, no React, no Base UI, no `date-fns`).

## Installation

Use Node.js 22.22.0 or later. During the preview, [configure the package in your workspace or npm registry](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/guides/installation.mdx#standalone-shadcn-extendedtime-package) before running the install command.

```bash
pnpm add @shadcn-extended/time
```

## Subpath Exports (No Root Barrel)

This package intentionally exposes **no root barrel export** (`"@shadcn-extended/time"`). Import strictly from the subpath you need:

- `@shadcn-extended/time/grid` — `00:00:00`-anchored **Wall Time** step grids, O(1) enablement, **Overnight Window** bounds (`min > max`), circular stepping, `ColumnGoal` resolution, and typed time parsing.
- `@shadcn-extended/time/range` — **Time Range** validation, **Partial Selection** helpers, duration formatting, **Sticky Duration** shifting, and two-click **Time Slot** transitions.
- `@shadcn-extended/time/format` — Canonical 24-hour **Wall Time** parsing/formatting, bounded-cache UTC `Intl` **Hour Cycle** detection, label/locale stabilization, and tolerant localized input parsing.
- `@shadcn-extended/time/dst` — ECMAScript `TimeClip` validation, IANA/ISO timezone normalization, host cache invalidation with `getHostTimeZoneCacheKey()`, wall-clock part reading, TC39 Temporal-aligned **DST Disambiguation**, and spring-forward gap / fall-back fold detection.

## Documentation

Full API reference, auto-extracted type tables, and picker integration guides live in [`docs/packages/time`](https://github.com/Jbmanllr/shadcn-extended/tree/main/docs/packages/time):

- [Overview](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/index.mdx) (`index`)
- [Grid Engine](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/grid.mdx) (`@shadcn-extended/time/grid`)
- [Range Engine](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/range.mdx) (`@shadcn-extended/time/range`)
- [Formatting & Parsing](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/format.mdx) (`@shadcn-extended/time/format`)
- [DST Disambiguation](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/packages/time/dst.mdx) (`@shadcn-extended/time/dst`)

Repository source: [Jbmanllr/shadcn-extended](https://github.com/Jbmanllr/shadcn-extended/tree/main/packages/time).

## License

MIT — Copyright (c) 2026 Jean-Baptiste Manillier.
