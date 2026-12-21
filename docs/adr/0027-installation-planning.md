# ADR-0027: Derive installation instructions from catalog dependencies

> [ADR-0033](0033-adobe-date-and-time.md) retired the time workspace. References below to its package, exports and installation describe the earlier design.

Accepted on 2026-12-13. Applies to recipe pages, exported Markdown and Adaptive Composer Studio.

Recipes used component and hook lists to remove dependencies already installed by another item. Studio repeated that work against the full catalog. Recipe setup also named the two components that installed the overlay style. A new component with the same dependency would need edits in several places.

Use the [catalog installation planner](../../apps/docs/src/lib/catalog/installation.ts) with the requested item names. The generated catalog already contains transitive host, internal and npm dependencies. Retain the first requested order, omit included items, address registry items through the caller's formatter and leave stock names bare. Derive time package and overlay style requirements from the same closure.

The planner does not choose which surfaces to show. Studio decides when multiple tiers need the optional style. Recipes own their links and guidance. The [package manager formatter](../../apps/docs/src/shared/package-manager.ts) owns shell syntax. Recomputing dependencies from source in the browser would require shipping the build scanner and would miss style-only edges.

[Recipe tests](../../apps/docs/tests/unit/app/recipes.test.ts) exercise both addressing modes, package selection, explicit and transitive styles, and confirm the retired time prerequisite is absent (per [ADR-0033](0033-adobe-date-and-time.md)). [Studio tests](../../apps/docs/tests/unit/adaptive-builder.test.ts) cover surface-specific requests and exported commands.
