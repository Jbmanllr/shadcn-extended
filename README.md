# shadcn-extended

An open-source [Base UI](https://base-ui.com) responsive component registry for [shadcn/ui](https://ui.shadcn.com) (97 registry items across Tiers 1–3: 30 public UI components, 7 public hooks, and 30 runnable demos).

> **Status:** Pre-release. Requires a `shadcn/ui` Base UI (`base-*`) project targeting `@base-ui/react`. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.

## Quickstart

Install any item directly via the `shadcn` CLI:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dialog
```

Run the `@shadcn-extended/docs` public site, 93-component visual catalog (30 extended + 63 stock across 9 families), `/families/*` live showcases, and interactive `/playgrounds/*` workbenches locally:

```bash
pnpm install
pnpm dev
```

## Components (30 Public UI Components · 97 Registry Items)

### Tier 1 — Core Overlays & Shared Responsive Engine (21 items)

- [ResponsiveDialog](./docs/components/responsive-dialog.mdx) (`responsive-dialog`)
- [ResponsivePopover](./docs/components/responsive-popover.mdx) (`responsive-popover`)
- [ResponsiveDropdownMenu](./docs/components/responsive-dropdown-menu.mdx) (`responsive-dropdown-menu`)
- [ResponsiveSheet](./docs/components/responsive-sheet.mdx) (`responsive-sheet`)

### Tier 2 — SaaS Pickers & Menus (52 items)

- [ResponsiveCombobox](./docs/components/responsive-combobox.mdx) (`responsive-combobox`)
- [ResponsiveCommand](./docs/components/responsive-command.mdx) (`responsive-command`)
- [ResponsiveCommandDialog](./docs/components/responsive-command-dialog.mdx) (`responsive-command-dialog`)
- [ResponsiveDatePicker](./docs/components/responsive-date-picker.mdx) (`responsive-date-picker`)
- [ResponsiveDateRangePicker](./docs/components/responsive-date-range-picker.mdx) (`responsive-date-range-picker`)
- [TimePicker](./docs/components/time-picker.mdx) (`time-picker`)
- [ResponsiveTimePicker](./docs/components/responsive-time-picker.mdx) (`responsive-time-picker`)
- [TimeRangePicker](./docs/components/time-range-picker.mdx) (`time-range-picker`)
- [ResponsiveTimeRangePicker](./docs/components/responsive-time-range-picker.mdx) (`responsive-time-range-picker`)
- [DateTimePicker](./docs/components/date-time-picker.mdx) (`date-time-picker`)
- [ResponsiveDateTimePicker](./docs/components/responsive-date-time-picker.mdx) (`responsive-date-time-picker`)
- [ResponsiveSelect](./docs/components/responsive-select.mdx) (`responsive-select`)
- [ResponsiveContextMenu](./docs/components/responsive-context-menu.mdx) (`responsive-context-menu`)
- [FacetedFilter & FacetedFilterInline](./docs/components/faceted-filter.mdx) (`faceted-filter`)
- [ResponsiveFacetedFilter](./docs/components/responsive-faceted-filter.mdx) (`responsive-faceted-filter`)
- [ResponsiveFilters](./docs/components/responsive-filters.mdx) (`responsive-filters`)

### Tier 3 — Specialized, Contextual, Navigation & Hybrid Touch Components (24 items)

- [HybridTooltip & HybridActionTooltip](./docs/components/hybrid-tooltip.mdx) (`hybrid-tooltip`)
- [ResponsiveAlertDialog](./docs/components/responsive-alert-dialog.mdx) (`responsive-alert-dialog`)
- [ResponsiveHoverCard & ResponsiveLinkHoverCard](./docs/components/responsive-hover-card.mdx) (`responsive-hover-card`)
- [ResponsiveBreadcrumb](./docs/components/responsive-breadcrumb.mdx) (`responsive-breadcrumb`)
- [ResponsiveNavigationMenu](./docs/components/responsive-navigation-menu.mdx) (`responsive-navigation-menu`)
- [ResponsiveMenubar](./docs/components/responsive-menubar.mdx) (`responsive-menubar`)
- [ResponsiveActionBar](./docs/components/responsive-action-bar.mdx) (`responsive-action-bar`)
- [ResponsiveInspector](./docs/components/responsive-inspector.mdx) (`responsive-inspector`)
- [Navbar, useScrollState, useNavIndicator & useVirtualKeyboard](./docs/components/navbar.mdx) (`navbar`, `navbar-demo`, `bar-retraction-lock-context`, `use-scroll-state`, `use-nav-indicator`, `use-virtual-keyboard`)
- [ScrollProgress](./docs/components/scroll-progress.mdx) (`scroll-progress`, `scroll-progress-demo`)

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
- Guides & `@shadcn-extended/time` reference: [docs/guides/getting-started.mdx](./docs/guides/getting-started.mdx), [docs/guides/installation.mdx](./docs/guides/installation.mdx), [docs/guides/resolution-cascade.mdx](./docs/guides/resolution-cascade.mdx), [docs/guides/selection-commit.mdx](./docs/guides/selection-commit.mdx), [docs/guides/styling.mdx](./docs/guides/styling.mdx), [docs/guides/hooks.mdx](./docs/guides/hooks.mdx), [docs/guides/cli-and-mcp.mdx](./docs/guides/cli-and-mcp.mdx), and [`@shadcn-extended/time`](./docs/packages/time/index.mdx)
- Architecture Decision Records: [docs/adr/](./docs/adr/) (`ADR-0001`–[ADR-0016](./docs/adr/0016-static-docs-site-and-multi-style-preview.md))

## Verification

```bash
pnpm check:t1            # Prettier, ESLint (@shadcn/lint), deslop, tsc, registry validate/invariants, Vitest unit
pnpm check:t2            # check:t1 + Playwright Chromium browser suite + registry build + verify:cli
pnpm check:t3            # check:t2 + base-nova / base-vega multi-style CLI verification
pnpm docs:check:t1       # @shadcn-extended/docs format, lint, deslop, tsc, sync:styles --check, doc parity, docs unit
pnpm docs:check:t2       # @shadcn-extended/docs build + static artifact audit + wrangler dev Playwright/axe E2E
pnpm test:browser        # Playwright Chromium + axe-core browser suite
pnpm test:browser:webkit # Targeted Playwright WebKit browser suite for 4-edge Navbar & time/datetime picker parity
pnpm verify:cli          # Hermetic loopback shadcn add fixtures
pnpm verify:cli:multi-style  # base-nova + base-vega multi-style verification
```

## License

MIT — see [LICENSE](./LICENSE).
