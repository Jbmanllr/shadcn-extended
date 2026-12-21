# shadcn-extended

shadcn-extended adapts [Base UI](https://base-ui.com) components to viewport width and Input Capability. The [shadcn/ui](https://ui.shadcn.com) Style Target, `shadcn-extended`, ships 89 registry items. These include 28 public UI components, 13 public hooks, 28 runnable demos and 2 opt-in styles (`adaptive-overlay-css`, `patterns`). The remaining dependencies are 5 internal UI items and 13 libraries.

> **Status:** Pre-release. Requires a `shadcn/ui` Base UI (`base-*`) project targeting `@base-ui/react`. Zero `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.

## Quickstart

Install the `Adaptive` component in your Base UI project.

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/adaptive
```

Choose a [date or time control](./docs/learn/date-and-time.mdx) for segmented input, a calendar, a range or a zoned appointment. The CLI installs its Adobe dependencies directly.

To run the docs site from this repository, use the [versions in package.json](./package.json) or newer. The minimum versions are 22.22.0 for Node.js and 12.23.0 for pnpm.

```bash
pnpm install
pnpm dev
```

Open [Adaptive Composer Studio](http://localhost:5173/playgrounds/adaptive) on the default dev server. Edit the project form and resize the preview. The bottom Drawer moves to the right at `md` and becomes a Dialog at `lg`.

shadcn-extended installs UI files in the `shadcn-extended/` subdirectory of your configured UI directory. With the default alias, import the extended Checkbox from `@/components/ui/shadcn-extended/checkbox`. The stock Checkbox stays at `@/components/ui/checkbox`.

## Components (28 Public UI Components · 89 Registry Items)

### Tier 1 — Controls, Core Layout, Overlays, Menus, Navigation & Shared Responsive Engine

- [ActionBar](./docs/components/action-bar.mdx) (`action-bar`)
- [Adaptive](./docs/components/adaptive.mdx) (`adaptive`)
- [BreadcrumbOverflowList](./docs/components/breadcrumb-overflow-list.mdx) (`breadcrumb-overflow-list`)
- [ByInput](./docs/components/by-input.mdx) (`by-input`)
- [Checkbox](./docs/components/extended-checkbox.mdx) (`extended-checkbox`)
- [Container](./docs/components/container.mdx) (`container`)
- [CornerMarks](./docs/components/corner-marks.mdx) (`corner-marks`)
- [DrawerKeyboardShell](./docs/components/drawer-keyboard-shell.mdx) (`drawer-keyboard-shell`)
- [AlertDrawer](./docs/components/alert-drawer.mdx) (`alert-drawer`)
- [Drilldown](./docs/components/drilldown.mdx) (`drilldown`)
- [Grid](./docs/components/grid.mdx) (`grid`)
- [GridIntersections](./docs/components/grid-intersections.mdx) (`grid-intersections`, experimental)
- [MenuList](./docs/components/menu-list.mdx) (`menu-list`)
- [NavLink and NavSection](./docs/components/nav-entries.mdx) (`nav-entries`)
- [NavigationMenuOverflowList](./docs/components/navigation-menu-overflow-list.mdx) (`navigation-menu-overflow-list`)
- [NavList](./docs/components/nav-list.mdx) (`nav-list`)
- [Section](./docs/components/section.mdx) (`section`)

### Tier 2 — SaaS Pickers

- [CommandPanel](./docs/components/command-panel.mdx) (`command-panel`)
- [DateField](./docs/components/date-field.mdx) (`date-field`)
- [TimeField](./docs/components/time-field.mdx) (`time-field`)
- [DatePicker](./docs/components/date-picker.mdx) (`date-picker`)
- [DateRangePicker](./docs/components/date-range-picker.mdx) (`date-range-picker`)
- [TimePicker](./docs/components/time-picker.mdx) (`time-picker`)
- [TimeRangePicker](./docs/components/time-range-picker.mdx) (`time-range-picker`)
- [DateTimePicker](./docs/components/date-time-picker.mdx) (`date-time-picker`)
- [FacetedFilter & FacetedFilterInline](./docs/components/faceted-filter.mdx) (`faceted-filter`)

### Tier 3 — Specialized, Contextual & Navigation Components

- [Navbar, useScrollState, useNavIndicator & useVirtualKeyboard](./docs/components/navbar.mdx) (`navbar`, `navbar-demo`, `bar-retraction-lock-context`, `use-scroll-state`, `use-nav-indicator`, `use-virtual-keyboard`)
- [ScrollProgress](./docs/components/scroll-progress.mdx) (`scroll-progress`, `scroll-progress-demo`)

### Public Hooks (13 hooks)

- `use-responsive-surface` (Tier 1)
- `use-input-capability` (Tier 1)
- `use-adaptive-overlay` (Tier 1)
- `use-adaptive-selection` (Tier 1)
- `use-breadcrumb-collapse` (Tier 1)
- `use-drilldown` (Tier 1)
- `use-staged-value` (Tier 1)
- `use-overlay-outside-dismiss` (Tier 1)
- `use-async-facet-items` (Tier 2)
- [`use-virtual-facet-list`](./docs/adr/0034-tanstack-facet-virtualization.md) (Tier 2, installs `@tanstack/react-virtual` only when selected)
- `use-scroll-state` (Tier 3)
- `use-nav-indicator` (Tier 3)
- `use-virtual-keyboard` (Tier 3)

### Opt-in Functional Styles (2 styles)

- `adaptive-overlay-css` (Tier 1) — zero-JS functional overlay CSS for stock `Dialog`/`Sheet` compositions without `DrawerKeyboardShell` (pulled transitively by `drawer-keyboard-shell`)
- `patterns` (Tier 1) — standalone CSS-only hatched and dotted background utilities (`.pattern-hatched`, `.pattern-dotted`) shared with `GridCell` pattern attributes

## Documentation & Agent Discovery

The docs, previews and playgrounds use the same Nova (`base-nova`) primitives as the tests. Installed components inherit your project's Base UI style and theme tokens.

- Agent index: [public/llms.txt](./public/llms.txt)
- Registry manifest: [registry.json](./registry.json)
- Domain vocabulary: [GLOSSARY.md](./GLOSSARY.md)
- Quick Starts: [React & Vite](./docs/quick-start/vite.mdx), [Next.js App Router](./docs/quick-start/nextjs.mdx), and [Coding Agents & MCP](./docs/quick-start/agents-mcp.mdx)
- Learn (9-chapter path): [Choosing a Surface](./docs/learn/choosing-a-surface.mdx), [Resolution Cascade](./docs/learn/resolution-cascade.mdx), [Overlay Sessions](./docs/learn/overlay-sessions.mdx), [Selection Commit](./docs/learn/selection-commit.mdx), [Date and time](./docs/learn/date-and-time.mdx), [Menus & Navigation](./docs/learn/menus-and-navigation.mdx), [Bars & Scroll](./docs/learn/bars-and-scroll.mdx), [Layout & Grids](./docs/learn/layout-and-grids.mdx), and [Styling](./docs/learn/styling.mdx)
- Guides & Reference: [Guides & Recipes](./docs/guides/index.mdx), [Hooks Reference](./docs/reference/hooks.mdx), [Styles Reference](./docs/reference/styles.mdx), and [Configuration Reference](./docs/reference/configuration.mdx)
- [Architecture and ownership map](./docs/architecture.md)
- [Architecture decisions](./docs/adr/) from `ADR-0001` through [ADR-0041](./docs/adr/0041-drilldown-seams-and-back-guards.md)
- Repository: [Jbmanllr/shadcn-extended](https://github.com/Jbmanllr/shadcn-extended)

## Verification

```bash

pnpm check:t1            # Quality register and floor, Prettier, ESLint (@shadcn/lint), deslop, tsc, registry validate/invariants, Vitest unit
pnpm check:t2            # check:t1 + Playwright Chromium browser suite + registry build + verify:cli
pnpm check:t3            # check:t2 + base-nova / base-vega multi-style CLI verification
pnpm docs:check:t1       # @shadcn-extended/docs format, lint, deslop, tsc, root registry:check, doc parity, docs unit including stock resolution
pnpm docs:check:t2       # @shadcn-extended/docs build, static audit, wrangler dev E2E (test:e2e), live react-router dev smoke (test:e2e:dev)
pnpm test:browser        # Playwright Chromium + axe-core browser suite
pnpm test:browser:webkit # Targeted Playwright WebKit suite: navigation and breadcrumb overflow, Navbar, overlays, pickers and foundation checks
pnpm verify:cli          # Hermetic loopback shadcn add fixtures
pnpm verify:cli:multi-style  # base-nova + base-vega multi-style verification
```

## License

MIT — see [LICENSE](./LICENSE).
