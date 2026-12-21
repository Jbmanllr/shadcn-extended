# ADR-0026: Use one classifier for source dependencies

> [ADR-0033](0033-adobe-date-and-time.md) retired the time workspace. References below to its package, exports and installation describe the earlier design.

Accepted on 2026-12-13. Extends [ADR-0024](0024-workspace-dependencies.md).

An import wrapped in a TypeScript assertion and a type imported through an external module reference both went missing from the workspace graph. The registry scanner, Core purity and time package checks each had a separate traversal for these forms.

[Registry scan](../../scripts/lib/registry-scan.mjs) recognizes each literal reference once per visit and supplies its location and type or dynamic status. The graph and installer checks take names. Core purity and server boundaries consume that classification while inspecting their own syntax trees. A function parameter named `require` is ordinary code. Arbitrary computed calls remain outside this static analysis.

Keep policy at the caller. A type reference counts toward cycles, but can be a valid Base UI subpath in Core. Even a relative reference in the time package must stay within its compiled source root. The package configuration and pre-release distribution contain no other source tree.

Adding the missed forms to each visitor would leave future syntax changes scattered. A full TypeScript program per check would couple syntax-only fixtures to installed packages. The shared classifier operates on an existing node and leaves symbol and path resolution to the checks that need them.

## Authored consumers

An installable UI entry may still be a private foundation. Examples and authored docs use the same [internal item set](../../scripts/lib/registry-scan.mjs) as catalog generation. A filename suffix alone cannot identify entries such as `temporal-picker` or `overflow-list`. Implementation modules can still import a declared foundation. Other items' split UI and Core files remain private (enforced via catalog-derived non-entry alias maps). Public `ResponsiveProvider` ships with a hook.

The [workspace consumer check](../../scripts/check-registry-invariants.mjs) scans authored docs and both test trees. Tests can exercise private UI directly. Only playgrounds have the router and Fumadocs restriction. Preserve the separate generated catalog boundary. Test imports and docs must use the four published time subpaths. Parent traversal through a consumer alias is invalid even when the workspace resolver can find that file. A negative package export test may dynamically import a missing package subpath. That exception never covers workspace shortcuts.

## Registry source lookup

Manifest dependency checks, cross-target validation and capability isolation share one lookup in the registry scanner. Inline content takes precedence, including an empty file. Next use extracted imports (including an empty list), then an available syntax tree, then a checkout file. A built graph without a source root must stay independent of the checkout. The two checkout validators accept an empty directory string for the current working directory.

The main scan passes the import list for each file directly. Its server analysis already retains syntax trees. A second map of the same trees added no information to the lookup. Standalone validators can still accept a parsed fixture. Item-level caching belongs to a single capability traversal batch and never outlives that run.
