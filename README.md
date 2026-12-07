# shadcn-extended

An open-source [Base UI](https://base-ui.com) responsive component registry for [shadcn/ui](https://ui.shadcn.com) (97 registry items across Tiers 1–3: 30 public UI components, 7 public hooks, and 30 runnable demos).

> **Status:** Pre-release. Requires a `shadcn/ui` Base UI (`base-*`) project targeting `@base-ui/react`. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.

## Quickstart

Install any item directly via the `shadcn` CLI:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dialog
```

Run the interactive local dev showcase (all 30 component demos plus fullscreen `Navbar` and `#playground/time-pickers` playgrounds):

```bash
pnpm install
pnpm dev
```

## Components (30 Public UI Components · 97 Registry Items)

### Tier 1 — Core Overlays & Shared Responsive Engine (21 items)

- [ResponsiveDialog](./docs/components/responsive-dialog.md) (`responsive-dialog`)
- [ResponsivePopover](./docs/components/responsive-popover.md) (`responsive-popover`)
- [ResponsiveDropdownMenu](./docs/components/responsive-dropdown-menu.md) (`responsive-dropdown-menu`)
- [ResponsiveSheet](./docs/components/responsive-sheet.md) (`responsive-sheet`)

### Tier 2 — SaaS Pickers & Menus (52 items)

- [ResponsiveCombobox](./docs/components/responsive-combobox.md) (`responsive-combobox`)
- [ResponsiveCommand](./docs/components/responsive-command.md) (`responsive-command`)
- [ResponsiveCommandDialog](./docs/components/responsive-command-dialog.md) (`responsive-command-dialog`)
- [ResponsiveDatePicker](./docs/components/responsive-date-picker.md) (`responsive-date-picker`)
- [ResponsiveDateRangePicker](./docs/components/responsive-date-range-picker.md) (`responsive-date-range-picker`)
- [TimePicker](./docs/components/time-picker.md) (`time-picker`)
- [ResponsiveTimePicker](./docs/components/responsive-time-picker.md) (`responsive-time-picker`)
- [TimeRangePicker](./docs/components/time-range-picker.md) (`time-range-picker`)
- [ResponsiveTimeRangePicker](./docs/components/responsive-time-range-picker.md) (`responsive-time-range-picker`)
- [DateTimePicker](./docs/components/date-time-picker.md) (`date-time-picker`)
- [ResponsiveDateTimePicker](./docs/components/responsive-date-time-picker.md) (`responsive-date-time-picker`)
- [ResponsiveSelect](./docs/components/responsive-select.md) (`responsive-select`)
- [ResponsiveContextMenu](./docs/components/responsive-context-menu.md) (`responsive-context-menu`)
- [FacetedFilter & FacetedFilterInline](./docs/components/faceted-filter.md) (`faceted-filter`)
- [ResponsiveFacetedFilter](./docs/components/responsive-faceted-filter.md) (`responsive-faceted-filter`)
- [ResponsiveFilters](./docs/components/responsive-filters.md) (`responsive-filters`)

### Tier 3 — Specialized, Contextual, Navigation & Hybrid Touch Components (24 items)

- [HybridTooltip & HybridActionTooltip](./docs/components/hybrid-tooltip.md) (`hybrid-tooltip`)
- [ResponsiveAlertDialog](./docs/components/responsive-alert-dialog.md) (`responsive-alert-dialog`)
- [ResponsiveHoverCard & ResponsiveLinkHoverCard](./docs/components/responsive-hover-card.md) (`responsive-hover-card`)
- [ResponsiveBreadcrumb](./docs/components/responsive-breadcrumb.md) (`responsive-breadcrumb`)
- [ResponsiveNavigationMenu](./docs/components/responsive-navigation-menu.md) (`responsive-navigation-menu`)
- [ResponsiveMenubar](./docs/components/responsive-menubar.md) (`responsive-menubar`)
- [ResponsiveActionBar](./docs/components/responsive-action-bar.md) (`responsive-action-bar`)
- [ResponsiveInspector](./docs/components/responsive-inspector.md) (`responsive-inspector`)
- [Navbar, useScrollState, useNavIndicator & useVirtualKeyboard](./docs/components/navbar.md) (`navbar`, `navbar-demo`, `bar-retraction-lock-context`, `use-scroll-state`, `use-nav-indicator`, `use-virtual-keyboard`)
- [ScrollProgress](./docs/components/scroll-progress.md) (`scroll-progress`, `scroll-progress-demo`)

### Public Hooks (7 hooks)

- `use-responsive-surface` (Tier 1)
- `use-input-capability` (Tier 1)
- `use-async-facet-items` (Tier 2)
- `use-virtual-facet-list` (Tier 2)
- `use-scroll-state` (Tier 3)
- `use-nav-indicator` (Tier 3)
- `use-virtual-keyboard` (Tier 3)

## Documentation & Agent Discovery

- Agent index: [public/llms.txt](./public/llms.txt)
- Registry manifest: [registry.json](./registry.json)
- Domain vocabulary: [GLOSSARY.md](./GLOSSARY.md)
- Architecture Decision Records: [docs/adr/](./docs/adr/) (`ADR-0001`–[ADR-0015](./docs/adr/0015-standalone-time-package-and-stock-first-registry.md))

## Verification

```bash
pnpm check:t1            # Prettier, ESLint (@shadcn/lint), deslop, tsc, registry validate/invariants, Vitest unit
pnpm check:t2            # check:t1 + Playwright Chromium browser suite + registry build + verify:cli + Vite build
pnpm check:t3            # check:t2 + base-nova / base-vega multi-style CLI verification
pnpm test:browser        # Playwright Chromium + axe-core browser suite
pnpm test:browser:webkit # Targeted Playwright WebKit browser suite for 4-edge Navbar & time/datetime picker parity
pnpm verify:cli          # Hermetic loopback shadcn add fixtures
pnpm verify:cli:multi-style  # base-nova + base-vega multi-style verification
```

## License

MIT — see [LICENSE](./LICENSE).
