# Systheme

An open-source modular [Base UI](https://base-ui.com) adaptive component ecosystem whose [shadcn/ui](https://ui.shadcn.com) **Style Target** (`shadcn-systheme`) ships 119 registry items across Tiers 1–3: 34 public UI components, 10 public hooks, and 34 runnable demos.

> **Status:** Pre-release. Requires a `shadcn/ui` Base UI (`base-*`) project targeting `@base-ui/react`. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.

## Quickstart

Install any item directly via the `shadcn` CLI:

```bash
pnpm dlx shadcn@latest add Jbmanllr/systheme/adaptive-dialog
```

Run the `@systheme/docs` public site, 97-component visual catalog (34 `shadcn-systheme` + 63 stock across 9 families), `/families/*` live showcases, and interactive `/playgrounds/*` workbenches locally:

```bash
pnpm install
pnpm dev
```

## Components (34 Public UI Components · 119 Registry Items)

### Tier 1 — Core Layout, Overlays & Shared Responsive Engine (41 items)

- [Adaptive](./docs/components/adaptive.mdx) (`adaptive`)
- [ByInput](./docs/components/by-input.mdx) (`by-input`)
- [DrawerKeyboardShell](./docs/components/drawer-keyboard-shell.mdx) (`drawer-keyboard-shell`)
- [AlertDrawer](./docs/components/alert-drawer.mdx) (`alert-drawer`)
- [AdaptiveDialog](./docs/components/adaptive-dialog.mdx) (`adaptive-dialog`)
- [AdaptivePopover](./docs/components/adaptive-popover.mdx) (`adaptive-popover`)
- [AdaptiveDropdownMenu](./docs/components/adaptive-dropdown-menu.mdx) (`adaptive-dropdown-menu`)
- [AdaptiveSheet](./docs/components/adaptive-sheet.mdx) (`adaptive-sheet`)

### Tier 2 — SaaS Pickers & Menus (53 items)

- [AdaptiveCombobox](./docs/components/adaptive-combobox.mdx) (`adaptive-combobox`)
- [CommandPanel](./docs/components/command-panel.mdx) (`command-panel`)
- [AdaptiveCommandDialog](./docs/components/adaptive-command-dialog.mdx) (`adaptive-command-dialog`)
- [AdaptiveDatePicker](./docs/components/adaptive-date-picker.mdx) (`adaptive-date-picker`)
- [AdaptiveDateRangePicker](./docs/components/adaptive-date-range-picker.mdx) (`adaptive-date-range-picker`)
- [TimePicker](./docs/components/time-picker.mdx) (`time-picker`)
- [AdaptiveTimePicker](./docs/components/adaptive-time-picker.mdx) (`adaptive-time-picker`)
- [TimeRangePicker](./docs/components/time-range-picker.mdx) (`time-range-picker`)
- [AdaptiveTimeRangePicker](./docs/components/adaptive-time-range-picker.mdx) (`adaptive-time-range-picker`)
- [DateTimePicker](./docs/components/date-time-picker.mdx) (`date-time-picker`)
- [AdaptiveDateTimePicker](./docs/components/adaptive-date-time-picker.mdx) (`adaptive-date-time-picker`)
- [AdaptiveSelect](./docs/components/adaptive-select.mdx) (`adaptive-select`)
- [AdaptiveContextMenu](./docs/components/adaptive-context-menu.mdx) (`adaptive-context-menu`)
- [FacetedFilter & FacetedFilterInline](./docs/components/faceted-filter.mdx) (`faceted-filter`)
- [AdaptiveFacetedFilter](./docs/components/adaptive-faceted-filter.mdx) (`adaptive-faceted-filter`)
- [AdaptiveFilters](./docs/components/adaptive-filters.mdx) (`adaptive-filters`)

### Tier 3 — Specialized, Contextual, Navigation & Hybrid Touch Components (25 items)

- [HybridTooltip & HybridActionTooltip](./docs/components/hybrid-tooltip.mdx) (`hybrid-tooltip`)
- [AdaptiveAlertDialog](./docs/components/adaptive-alert-dialog.mdx) (`adaptive-alert-dialog`)
- [AdaptiveHoverCard & AdaptiveLinkHoverCard](./docs/components/adaptive-hover-card.mdx) (`adaptive-hover-card`)
- [AdaptiveBreadcrumb](./docs/components/adaptive-breadcrumb.mdx) (`adaptive-breadcrumb`)
- [AdaptiveNavigationMenu](./docs/components/adaptive-navigation-menu.mdx) (`adaptive-navigation-menu`)
- [AdaptiveMenubar](./docs/components/adaptive-menubar.mdx) (`adaptive-menubar`)
- [AdaptiveActionBar](./docs/components/adaptive-action-bar.mdx) (`adaptive-action-bar`)
- [AdaptiveInspector](./docs/components/adaptive-inspector.mdx) (`adaptive-inspector`)
- [Navbar, useScrollState, useNavIndicator & useVirtualKeyboard](./docs/components/navbar.mdx) (`navbar`, `navbar-demo`, `bar-retraction-lock-context`, `use-scroll-state`, `use-nav-indicator`, `use-virtual-keyboard`)
- [ScrollProgress](./docs/components/scroll-progress.mdx) (`scroll-progress`, `scroll-progress-demo`)

### Public Hooks (10 hooks)

- `use-responsive-surface` (Tier 1)
- `use-input-capability` (Tier 1)
- `use-adaptive-overlay` (Tier 1)
- `use-adaptive-selection` (Tier 1)
- `use-overlay-outside-dismiss` (Tier 1)
- `use-async-facet-items` (Tier 2)
- `use-virtual-facet-list` (Tier 2)
- `use-scroll-state` (Tier 3)
- `use-nav-indicator` (Tier 3)
- `use-virtual-keyboard` (Tier 3)

## Documentation & Agent Discovery

- Agent index: [public/llms.txt](./public/llms.txt)
- Registry manifest: [registry.json](./registry.json)
- Domain vocabulary: [GLOSSARY.md](./GLOSSARY.md)
- Guides & `@systheme/time` reference: [docs/guides/getting-started.mdx](./docs/guides/getting-started.mdx), [docs/guides/installation.mdx](./docs/guides/installation.mdx), [docs/guides/resolution-cascade.mdx](./docs/guides/resolution-cascade.mdx), [docs/guides/selection-commit.mdx](./docs/guides/selection-commit.mdx), [docs/guides/styling.mdx](./docs/guides/styling.mdx), [docs/guides/hooks.mdx](./docs/guides/hooks.mdx), [docs/guides/cli-and-mcp.mdx](./docs/guides/cli-and-mcp.mdx), and [`@systheme/time`](./docs/packages/time/index.mdx)
- Architecture Decision Records: [docs/adr/](./docs/adr/) (`ADR-0001`–[ADR-0018](./docs/adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md))
- Repository: [Jbmanllr/systheme](https://github.com/Jbmanllr/systheme)

## Verification

```bash
pnpm time:build          # Build @systheme/time dist exports (required before standalone docs:check:* on a fresh checkout)
pnpm check:t1            # Prettier, ESLint (@shadcn/lint), deslop, tsc, registry validate/invariants, Vitest unit
pnpm check:t2            # check:t1 + Playwright Chromium browser suite + registry build + verify:cli
pnpm check:t3            # check:t2 + base-nova / base-vega multi-style CLI verification
pnpm docs:check:t1       # @systheme/docs format, lint, deslop, tsc, sync:styles --check, doc parity, docs unit (run pnpm time:build first on a fresh checkout)
pnpm docs:check:t2       # @systheme/docs build + static artifact audit + wrangler dev Playwright/axe E2E (run pnpm time:build first on a fresh checkout)
pnpm test:browser        # Playwright Chromium + axe-core browser suite
pnpm test:browser:webkit # Targeted Playwright WebKit browser suite for 4-edge Navbar & time/datetime picker parity
pnpm verify:cli          # Hermetic loopback shadcn add fixtures
pnpm verify:cli:multi-style  # base-nova + base-vega multi-style verification
```

## License

MIT — see [LICENSE](./LICENSE).
