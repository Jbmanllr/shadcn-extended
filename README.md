# shadcn-extended

An open-source [Base UI](https://base-ui.com) responsive component registry for [shadcn/ui](https://ui.shadcn.com) (52 registry items across Tiers 1–3).

> **Status:** Pre-release. Requires a `shadcn/ui` Base UI (`base-*`) project targeting `@base-ui/react`. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.

## Quickstart

Install any item directly via the `shadcn` CLI:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dialog
```

Run the interactive local dev showcase (all 20 component demos):

```bash
pnpm install
pnpm dev
```

## Components (20 Public Components · 52 Registry Items)

### Tier 1 — Core Overlays & Shared Responsive Engine (15 items)

- [ResponsiveDialog](./docs/components/responsive-dialog.md) (`responsive-dialog`)
- [ResponsivePopover](./docs/components/responsive-popover.md) (`responsive-popover`)
- [ResponsiveDropdownMenu](./docs/components/responsive-dropdown-menu.md) (`responsive-dropdown-menu`)
- [ResponsiveSheet](./docs/components/responsive-sheet.md) (`responsive-sheet`)

### Tier 2 — SaaS Pickers & Menus (21 items)

- [ResponsiveCombobox](./docs/components/responsive-combobox.md) (`responsive-combobox`)
- [ResponsiveCommand](./docs/components/responsive-command.md) (`responsive-command`)
- [ResponsiveDatePicker](./docs/components/responsive-date-picker.md) (`responsive-date-picker`)
- [ResponsiveDateRangePicker](./docs/components/responsive-date-range-picker.md) (`responsive-date-range-picker`)
- [ResponsiveSelect](./docs/components/responsive-select.md) (`responsive-select`)
- [ResponsiveContextMenu](./docs/components/responsive-context-menu.md) (`responsive-context-menu`)
- [FacetedFilter & FacetedFilterInline](./docs/components/faceted-filter.md) (`faceted-filter`)
- [ResponsiveFacetedFilter](./docs/components/responsive-faceted-filter.md) (`responsive-faceted-filter`)
- [ResponsiveFilters](./docs/components/responsive-filters.md) (`responsive-filters`)

### Tier 3 — Specialized, Contextual & Hybrid Touch Components (16 items)

- [HybridTooltip & HybridActionTooltip](./docs/components/hybrid-tooltip.md) (`hybrid-tooltip`)
- [ResponsiveAlertDialog](./docs/components/responsive-alert-dialog.md) (`responsive-alert-dialog`)
- [ResponsiveHoverCard & ResponsiveLinkHoverCard](./docs/components/responsive-hover-card.md) (`responsive-hover-card`)
- [ResponsiveBreadcrumb](./docs/components/responsive-breadcrumb.md) (`responsive-breadcrumb`)
- [ResponsiveNavigationMenu](./docs/components/responsive-navigation-menu.md) (`responsive-navigation-menu`)
- [ResponsiveMenubar](./docs/components/responsive-menubar.md) (`responsive-menubar`)
- [ResponsiveActionBar](./docs/components/responsive-action-bar.md) (`responsive-action-bar`)
- [ResponsiveInspector](./docs/components/responsive-inspector.md) (`responsive-inspector`)

## Documentation & Agent Discovery

- Agent index: [public/llms.txt](./public/llms.txt)
- Registry manifest: [registry.json](./registry.json)
- Domain vocabulary: [GLOSSARY.md](./GLOSSARY.md)
- Architecture Decision Records: [docs/adr/](./docs/adr/)

## Verification

```bash
pnpm check:t1            # Prettier, ESLint (@shadcn/lint), deslop, tsc, registry validate/invariants, Vitest unit
pnpm check:t2            # check:t1 + Playwright Chromium browser suite + registry build + verify:cli + Vite build
pnpm check:t3            # check:t2 + base-nova / base-vega multi-style CLI verification
pnpm test:browser        # Playwright Chromium + axe-core browser suite
pnpm verify:cli          # Hermetic loopback shadcn add fixtures
pnpm verify:cli:multi-style  # base-nova + base-vega multi-style verification
```

## License

MIT — see [LICENSE](./LICENSE).
