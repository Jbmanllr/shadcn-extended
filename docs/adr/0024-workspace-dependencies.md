# ADR-0024: Check source imports separately from registry installation

**Accepted on 2026-12-13.** Extends [ADR-0009](0009-architectural-governance-and-layer-enforcement.md) and [ADR-0017](0017-systheme-modular-architecture-and-rebrand.md).

## Decision

The registry installer follows item dependencies. A file can re-export its own caller without adding an item dependency. For example, Adaptive Composer Studio's model re-exported its code generator, which imported the model. This made a consumer of the model depend on recipe source text and code generation.

Keep the generator downstream of the model. The playground and export tests import it directly. Check the workspace source graph in T1 using the same cycle detection as the installer graph. Include re-exports, literal dynamic imports and type references so erasure during bundling cannot hide ownership cycles. A Vite raw import reads text and does not execute the imported module.

Discover docs consumers under the whole authored source root. An added recipe directory or root entry must follow the same public UI import rule as an existing component. Exclude generated files from this authorship rule.

For Core Purity Rule C1, keep the stylesheet pattern with the registry checker. ESLint uses that same pattern in its built-in `no-restricted-imports` rule. This replaces the TypeScript extension named in ADR-0017. Its type-only exception could bypass a second restriction on the same path. A type import from a Base UI subpath remains valid only if the path also satisfies the other rules. Exercise both checkers with the same static import and re-export cases. The registry check also covers dynamic imports.

## Alternatives and consequences

Removing the re-export alone fixes the immediate cycle but leaves the same failure possible in a different family. Combining model and generator would couple every model consumer to rendering source. A source scan adds work to T1 and gives maintainers a [queryable dependency graph](../architecture.md#dependency-direction). Type checking, package purity and install verification remain responsible for their own contracts.
