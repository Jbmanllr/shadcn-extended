# Architecture work log

## Baseline

Started from `a5262cfe`, the merge of [green CI 49058999146](https://github.com/Jbmanllr/shadcn-extended/actions/runs/49058999146). The tested and merged trees matched. A frozen offline installation, time package build, registry preparation and router type generation succeeded in the isolated checkout.

The first import inventory covered 598 authored, stock, test, configuration and declaration files plus three generated catalog modules. It found 2,388 local references including type and raw-source dependencies, one cyclic group in Studio, and 78 installer items. The [architecture map](../architecture.md) distinguishes ownership from import direction. These numbers describe the starting revision and are not budgets.

## Optimization task pool

| Priority | Finding                                                                                           | Decision and evidence needed                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1        | Studio model re-exports its consumer, pulling the generator and raw examples into the model graph | Import the generator only at its two callers. Check actual dependencies and generated recipes.                                 |
| 1        | Docs import guard enumerates directories, missing recipes and root files                          | Discover authored sources. Exercise new directories and generated exclusions through registry validation.                      |
| 1        | Root and docs repeat TypeScript resolution paths and compiler settings                            | Inherit the root settings if all stock, registry and generated imports still resolve.                                          |
| 1        | Build, site config and preparation each validate dependency prefixes                              | Use one grammar, preserve hosted defaults and build paths. Check custom namespaces, diagnostics, staging and published output. |
| 1        | Two CSS clearance rules walk the same syntax independently                                        | Share lexical traversal. Preserve axis-specific padding, reasons, source locations and diagnostics.                            |
| 2        | Text and picker typeahead repeat buffer, expiry and index state                                   | Keep matching policies distinct. Exercise timeouts, resets, repeated characters, numeric input and periods.                    |
| 2        | Registry validators repeat import and string handling                                             | Share only semantically identical checks. Check type-only imports and lexical scope.                                           |
| 2        | Docs and build scripts repeat conventions                                                         | Check real callers before removing path discovery, command formatting or storage logic.                                        |

## Deliberate differences and open decisions

- Keep direct stock compositions in demos and copyable recipes. A shared private wrapper would force consumers to install an extra implementation. Keep the independent static audit's expected routes separate from the renderer.
- The standalone time package and calendar integration probe the same host timezone offsets. A shared exported cache key would add a public package capability and a consumer version requirement. Defer that contract decision. Keep the distinct formatter caches and their invalidation tests.
- Keep the zero-dependency hooks and separate installation closures documented in [ADR-0019](../adr/0019-composable-adaptive-unification-and-wrapper-retirement.md). Sharing small array, environment and edge helpers across them can introduce runtime or installation dependencies.
- No account service, database migration or production logging system is needed by the static app. Retain the current deployment and credential boundaries.
