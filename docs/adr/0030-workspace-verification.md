# ADR-0030: Share syntax and keep verification policy with each consumer

Accepted on 2026-12-13.

## CSS

The registry mirror, CLI fixtures and docs asset audit need to recognize the same escapes, quoted strings, comments and selector lists. [CSS syntax](../../scripts/lib/css-syntax.mjs) owns those operations without loading TypeScript. The JSX checker still resolves bindings and classes. Pulling that checker into the built asset audit would bring the TypeScript parser into a CSS-only operation.

A mirror compares actual declaration values and retains quoted strings. The [theme audit](../../apps/docs/scripts/lib/css-token-audit.mjs) masks literal content so documentation examples cannot define variables or hide references. The shared block parser skips escaped punctuation when counting braces and preserves property names. The audit keeps compound selectors adjacent and walks nested scopes to track where variables are visible. Flattening the nested scopes into a single declaration map would let private definitions satisfy unrelated rules.

[Surface governance](../../scripts/lib/css-invariants-surfaces.mjs) selects the style and two shell manifests. The runner reads the already loaded manifests. Each mutation fixture reads fresh objects from the same paths. Fixture assertions still name the expected style, selectors, dependencies and independent stylesheet locations.

## ESLint

[Workspace policy](../../scripts/lib/eslint-policy.mjs) owns plugin dependencies, JS, TypeScript, React Hooks, script cleanup and the shadcn rules. Each ESLint entry supplies its own TypeScript root, file scopes, ignores and local restrictions. A single root glob would change the docs working directory and include generated files. Keeping two copies of the recommended rules would let plugin versions and script checks drift.

The [workspace lint test](../../tests/unit/registry/invariants/css-ast-invariants.test.ts) checks real diagnostics on synthetic components and scripts. It pins the root config to check its docs exclusion because default per-file lookup would select the nested docs config.

## Process cleanup

The heavy runner, CLI installer and docs E2E runner share [process group signaling](../../scripts/lib/process-group.mjs). Each runner owns when to escalate and how to report a timeout. The CLI and lock wrapper start detached POSIX groups. If the group is gone, their cleanup is complete. Docs also accepts attached children and must fall back to the child when no group exists. All three target the child directly on Windows. Set `NODE_DEBUG=shadcn-extended` to see exceptions from the final child signal without masking the original command failure.

The workflow classifier and fallback instructions include both the heavy runner and the shared signal helper. The classifier test exercises each path in isolation.

## Test resources

[Docs fixtures](../../apps/docs/tests/unit/infra/temp-directory.ts) register cleanup with the current Vitest test when a directory is created. The Fumadocs compiler needs a parent inside the workspace to resolve packages. Other fixtures use the operating system temporary directory. Tests restore their own mocks. This removes suite-level lists and lets each test own every directory it creates.

The root registry harness still supports cleanup at the end of a callback, including asynchronous work. Lock fixtures additionally isolate process and Git state. Neither lifetime should be extended to test completion.

## Browser fixtures

Four picker suites share [current-month day lookup](../../tests/components/pickers/datetime/calendar-day.ts). A caller with multiple mounted calendars supplies its own panel. Tests that distinguish the same date across grids still use the full accessible name. Both large-list suites use [the same numbered option generator](../../tests/components/pickers/facets/faceted-filter-test-helpers.ts) for flat data. Grouped and typeahead cases have their own labels and structure.
