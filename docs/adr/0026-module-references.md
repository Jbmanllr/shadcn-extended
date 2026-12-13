# ADR-0026: Use one classifier for source dependencies

Accepted on 2026-12-13. Extends [ADR-0024](0024-workspace-dependencies.md).

An import wrapped in a TypeScript assertion and a type imported through an external module reference both went missing from the workspace graph. The registry scanner, Core purity and time package checks each had a separate traversal for these forms.

[Registry scan](../../scripts/lib/registry-scan.mjs) recognizes each literal reference once per visit and supplies its location and type or dynamic status. The graph and installer checks take names. Core purity and server boundaries consume that classification while inspecting their own syntax trees. A function parameter named `require` is ordinary code. Arbitrary computed calls remain outside this static analysis.

Keep policy at the caller. A type reference counts toward cycles, but can be a valid Base UI subpath in Core. Even a relative reference in the time package must stay within its compiled source root. The [package configuration](../../packages/time/tsconfig.json) and pre-release distribution contain no other source tree.

Adding the missed forms to each visitor would leave future syntax changes scattered. A full TypeScript program per check would couple syntax-only fixtures to installed packages. The shared classifier operates on an existing node and leaves symbol and path resolution to the checks that need them.

## Authored consumers

An installable UI entry may still be a private foundation. Examples and authored docs use the same [internal item set](../../scripts/lib/registry-scan.mjs) as catalog generation. A filename suffix alone cannot identify entries such as `picker-shell`. Implementation modules can still import a declared foundation. Other items' split files remain private. Public `ResponsiveProvider` ships with a hook.

Check all authored docs in one walk. Only playgrounds have the router and Fumadocs restriction. Preserve the separate generated catalog boundary. Test imports and docs must use the four published time subpaths. Traversing above an alias root is invalid even when the workspace resolver can find that file.
