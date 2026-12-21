# ADR-0031: Use shadcn-extended for the registry, packages and UI directory

> [ADR-0033](0033-adobe-date-and-time.md) retired the `@shadcn-extended/time` workspace package; only `@shadcn-extended/docs` remains in `pnpm-workspace.yaml`.

Accepted on 2026-12-13. Amends the UI target and naming rules in [ADR-0017](0017-modular-architecture-and-rebrand.md), [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md) and the Checkbox exception in [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md).

## Decision

Use the repository name `shadcn-extended` for the project, registry and shadcn/ui **Style Target**. The optional registry namespace is `@shadcn-extended`. The workspace packages are `@shadcn-extended/docs` and `@shadcn-extended/time` (retired by [ADR-0033](0033-adobe-date-and-time.md)). This replaces the earlier branding in [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md), [ADR-0016](0016-static-docs-site-and-multi-style-preview.md) and [ADR-0017](0017-modular-architecture-and-rebrand.md). Earlier records retain historical identifiers for retired components.

Install every shadcn-extended UI file under `@ui/shadcn-extended/`, including Core providers and internal foundations. Keep the registry index flat. The CLI resolves `@ui` against the consumer's UI directory. In this workspace, `@/components/ui/*` resolves stock components and the more specific `@/components/ui/shadcn-extended/*` resolves registry UI. Hook, library and demo destinations stay unchanged. Replace the old UI imports in place for this pre-release.

The stock and extended versions of a control can share a filename and React export when their installed paths are distinct. A registry item still needs an unambiguous dependency name. The `extended-checkbox` item depends on stock `checkbox`. Both export `Checkbox`, from `shadcn-extended/checkbox` and `checkbox` respectively under the UI alias. The registry scanner maps this item to its public entry. The CLI fixtures check that the host control and extension coexist with custom aliases.

## Composition

The [Checkbox](../components/extended-checkbox.mdx) delegates to the host control and replaces the checkmark with a minus for partial selection. The stock control retains its form behavior, root styling and checked indicator. [Faceted Filter](../components/faceted-filter.mdx) owns selection bounds and filtered values. Its Select All control uses the extension. Each list option keeps its noninteractive Combobox indicator so keyboard focus stays on the list interaction.
