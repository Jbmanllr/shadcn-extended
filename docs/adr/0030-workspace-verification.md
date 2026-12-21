# ADR-0030: Share syntax and keep verification policy with each consumer

Accepted on 2026-12-13.

## CSS

The registry mirror, CLI fixtures and docs asset audit need to recognize the same escapes, quoted strings, comments and selector lists. [CSS syntax](../../scripts/lib/css-syntax.mjs) owns those operations without loading TypeScript. The JSX checker still resolves bindings and classes. Pulling that checker into the built asset audit would bring the TypeScript parser into a CSS-only operation.

A mirror compares actual declaration values and retains quoted strings. The [theme audit](../../apps/docs/scripts/lib/css-token-audit.mjs) masks literal content so documentation examples cannot define variables or hide references. The shared block parser skips escaped punctuation when counting braces and preserves property names. The audit keeps compound selectors adjacent and walks nested scopes to track where variables are visible. Flattening the nested scopes into a single declaration map would let private definitions satisfy unrelated rules.

[Surface governance](../../scripts/lib/invariants/manifest-css-governance.mjs) selects the style and two shell manifests. The runner reads the already loaded manifests. Each mutation fixture reads fresh objects from the same paths. Fixture assertions still name the expected style, selectors, dependencies and independent stylesheet locations.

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

Both large-list suites use [the same numbered option generator](../../tests/components/pickers/facets/faceted-filter-test-helpers.ts) for flat data. Grouped and typeahead cases have their own labels and structure.

The shared [`WEBKIT_TEST_INCLUDES`](../../scripts/lib/webkit-test-includes.mjs) browser test list drives both [workflow checks](../../tests/unit/registry/tooling/ci-workflows.test.ts) and the [registry graph guard](../../tests/unit/registry/tooling/registry-graph.test.ts), which enforces that `.github/workflows/ci.yml` `webkit_parity` CI triggers cover the full transitive dependency graph of `WEBKIT_TEST_INCLUDES` (`9f815fe2`).

## YAML syntax · 2026-12-15

The [pnpm checks](../../scripts/check-registry-invariants.mjs), [workflow checks](../../tests/unit/registry/tooling/ci-workflows.test.ts) and [component document checks](../../tests/unit/registry/docs/registry-docs-helpers.ts) use the same YAML dependency. The lockfile already included this version. Declaring it directly makes the root tools independent of other packages’ dependency choices.

Use mappings for workspace members and resolved package keys. Only the packages and snapshots sections describe lockfile resolutions. Workflow conditions need the syntax tree to distinguish an actual condition from a command or environment value and to report its location. The MDX check needs decoded values and retains its own editorial rules. A shared document schema would conflate those three different contracts.

## Layout measurements · 2026-12-15

[Production builds](../../tests/setup/layout/production.ts) keep the fixture exports. Otherwise tree shaking can remove both sides of a comparison and make an empty bundle look inexpensive. The GridMark test checks for a positive difference and also measures an oversized control. Direct client entry measurements include `cn`. The GridMark comparison counts every chunk and treats `cn` as external. Both use gzip level 9.

The [Flight runner](../../tests/setup/layout/flight.mjs) loads native CommonJS output under the React server condition. This removes six sets of substitutions that depended on the spelling of emitted imports. Each host still defines its own trees, client control and expected measurements.

[Browser fixtures](../../tests/setup/layout/page-edges.ts) own hydration cleanup and structural HTML checks. [Screenshot helpers](../../tests/setup/layout/paint.ts) retain native pixel sizes. A frame capture accounts for its offset in the outer viewport. Grid’s CSS-sized sampling remains separate because rescaling changes the pixels being counted.

## Social cards · 2026-12-15

The [PNG validator](../../apps/docs/src/lib/seo/png-validator.ts) checks structure, dimensions and checksums for both the image cache and the static audit. Preserve all eight bits when comparing chunk names. Node’s CRC32 function also computes the test fixtures’ checksums. A fixed malformed terminator with a valid checksum exercises the distinction between an intact chunk and the correct chunk.

Keep the parser with SEO. The audit already imports site code, so importing a script back into SEO would introduce a cycle between the two directories. The cache rejects files over 100 KiB before parsing. The published site must stay below 100 KiB per image and below 3 MiB in total. Both callers require 1200 × 630 pixels.
