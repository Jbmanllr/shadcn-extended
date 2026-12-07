# `@shadcn-extended/time`

Zero-dependency, pure TypeScript, RSC-safe temporal engines powering `shadcn-extended` date, time, time-range, and date-time pickers (`sideEffects: false`, no React, no Base UI, no `date-fns`).

## Subpath exports

This package intentionally exposes **no root barrel export** (`"@shadcn-extended/time"`). Import strictly from the subpath you need:

- `@shadcn-extended/time/dst` — ECMAScript `TimeClip` validation, IANA/ISO timezone normalization, wall-clock part reading, TC39 Temporal-aligned `±24 h` DST disambiguation (`resolveWallDateTime`), and `±25 h` spring-forward gap / fall-back fold detection (`getDstGapsForDay`, `getDstFoldsForDay`).
- `@shadcn-extended/time/format` — Canonical 24-hour wall-time parsing and formatting, SSR-safe UTC `Intl.DateTimeFormat` formatting with bounded caching, label/locale stabilization, and tolerant localized input parsing (`parseTimeInput`).
- `@shadcn-extended/time/grid` — `00:00:00`-anchored wall-time step grids (`createTimeGrid`), O(1) enablement (`hasEnabledTime`), overnight windows (`isOvernightWindow`), circular navigation, `ColumnGoal` resolution, and chronological grid enumeration.
- `@shadcn-extended/time/range` — Time-range types, labels, validation, duration formatting (`formatDuration`), sticky-duration shifting (`shiftTimeBySeconds`, `computeStickyDurationTarget`), and two-click slot transitions.

## License

MIT — Copyright (c) 2026 Jean-Baptiste Manillier.
