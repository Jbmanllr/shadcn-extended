# ADR-0034: Virtualize facet lists with TanStack Virtual

Accepted on 2026-12-13. This changes the dependency rule for `use-virtual-facet-list` in [ADR-0004](0004-registry-architecture-and-verification.md) and [ADR-0011](0011-facet-filter-and-header-architectural-normalization.md).

## Decision

Install `@tanstack/react-virtual` with the optional [facet list hook](../../registry/core/hooks/use-virtual-facet-list.ts). TanStack owns the visible window, offsets, overscan and scrolling. Keep the facet model and the mapping between option and row indices in the adapter. Group headings occupy space without counting as selectable options.

The adapter uses a shared option height and a separate heading height. When an explicit option height is absent, measure a mounted option and pass that height to keyboard paging. Use the same initial viewport for server rendering and hydration. For wrapping labels, the [variable-height recipe](../components/faceted-filter.mdx) delegates each row to TanStack's `measureElement`.

## Consequences

The optional hook adds a runtime dependency in exchange for retiring the local scrolling and windowing algorithms. Existing consumers of the hook should reinstall it to pick up the package. The standalone filter, facet model and async hook remain independent. Check the registry graph and clean CLI installations for both alias conventions. Exercise scrolling, keyboard selection and pagination on real scroll containers.
