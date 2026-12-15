# Architecture work log

## Source audit from 263cd49d

On 2026-12-15 the [workspace and installation queries](../architecture.md#dependency-direction) found no cycles. Before docs preparation the source graph had 602 modules and 2,202 distinct local edges. With the three generated docs modules it had 605 modules and 2,267 edges. An independent strongly connected component check found only singleton components and no self-loops in both graphs.

The 97 items owned 132 source files and had 173 internal, 105 stock and 79 npm dependency edges. All source dependencies were declared. Four additional internal edges install CSS. Drawer Keyboard Shell and the Drilldown demo install the overlay style. Grid and the Container demo install patterns.

### Optimization task pool from 263cd49d

The checks below observe callers through existing interfaces. Each row can proceed independently. Workflow and frontmatter parsing depend on the workspace parser decision.

| Area              | Finding                                                                                                               | Check                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Configuration     | Workspace discovery, lockfile validation, workflow checks and docs tests parse YAML by hand.                          | Exercise real files and fixtures through each validator, preserving independent policies.                              |
| Source graph      | Adding options to an executable recipe glob hides the edge. Two lint overrides still name retired Time Picker files.  | Introduce a cycle in a Git fixture. Check that raw source stays independent and inspect lint on the removed paths.     |
| Publishing        | The audit expects 47 of 48 previews. The five playgrounds repeat across inventories. Some sitemap inputs are missing. | Remove a Studio artifact and verify route, preview and modification date coverage independently of emitted HTML.       |
| Docs data         | Preview and Studio repeat the default Breakpoints. Two metadata readers filter the same frontmatter.                  | Compare threshold behavior, Studio output, fallback names and optional fields.                                         |
| Grid              | The clipping plan normalizes placements a second time.                                                                | Exercise the Resolution Cascade, omitted axes, clipping markup, browser rendering and existing cost checks.            |
| Navigation        | Bar axis types and validators list accepted literals separately.                                                      | Check type equivalence and exercise the engine against valid and invalid values.                                       |
| Outside dismissal | Two lookups independently resolve the same trigger sources.                                                           | Exercise nested popups, connected triggers and handle IDs through document events.                                     |
| Layout checks     | Six suites assemble React Flight probes. Browser suites duplicate image and markup checks.                            | Keep host fixtures, positive controls, assertion coverage and the [registered limits](../testing.md#quality-register). |

### Scope and retained differences

A scan of 536 tracked JS and TS files outside stock, declaration and tooling metadata directories compared whitespace-normalized function bodies over 65 characters and windows of twelve lines. It found 103 repeated body groups including tests and 1,066 overlapping windows. The largest cross-file clusters came from layout tests. Use the [ownership map](../architecture.md#state-and-change-ownership) to decide whether two matches need to change together.

Copyable recipes must remain complete. CSS, bundle and image audits must still detect bad output independently. Small listener loops, environment checks and predicates in separate installable items do not justify adding installation edges. The query and pagination paths in Faceted Filter differ in cache ownership, cancellation and retry. Keep them separate. The static site has no application authentication service or persistent database to migrate.

## Source audit from a4f81f68

On 2026-12-13 the isolated checkout started at `a4f81f68`. The [map](../architecture.md) was derived afresh from the tracked tree, package contracts, manifests, installed TypeScript resolver and ADRs. Earlier measurements below are historical.

Before docs generation the workspace graph had 570 JS/TS files including declarations and tests, 2,159 local edges and zero reported cycles. The installation graph had 78 items, 165 internal and 100 stock references and zero reported cycles. The frozen install, time build, registry invariants and structural checks passed. The baseline includes 18 public UI entries, 10 internal UI items, 13 hooks, 18 libraries, 18 demos and one style. The initial 15 rounds preserved stock output, package versions, installed paths and quality limits. Round 16 updates the time package and its consumers.

### Optimization task pool

| Area                  | Finding and disposition                                                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source contracts      | Closed in rounds 1, 2, 6 and 14. One AST classifier serves workspace, Core, server, time and CLI consumers. Manifest and capability checks share one lookup. Demo and docs rules use the internal UI set.                                                                      |
| Presentation          | Closed in rounds 5, 7, 8 and 15. Shared picker and cancellation lifetimes, CSS parsing and fixture inputs. The server-compatible overlay item keeps a separate event factory to preserve its installation closure.                                                             |
| Docs output           | Closed in round 3. Studio, recipe pages and Markdown share the catalog planner. The static audit derives expected routes independently so it can catch omissions by the emitter.                                                                                               |
| Time                  | Closed in round 4 for range transitions, wall formatting, cache size and child fixtures. Approved and implemented in round 16 for host cache invalidation through the [DST subpath](../adr/0028-time-rules.md#host-time-zone-cache-key). Public release remains owner-managed. |
| Verification          | Closed in rounds 8–13. Shared CSS and ESLint policy, child process cleanup, docs temporary directories, calendar queries and facet data. Kept platform, timing and parent-directory differences where a live caller requires them.                                             |
| Preferences and state | Bookmarks retain snapshots on failed reads. Package manager snapshots read storage directly. Boot runs before React. The shortcut store delegates editable detection with its own roles. Preserve these separate failure and lifetime rules.                                   |
| Operations            | Source fetch failures are evicted. Facet retries belong to query and pagination controllers. No separate application logging, database, account or permission stack to migrate. Deployment authority and quality ceilings are unchanged.                                       |

### Residual duplication review

The closing scan compared named functions, normalized bodies, repeated source blocks, direct callers and installation closures. Short common expressions alone do not justify an installation dependency.

- **Installation boundaries.** Window listener availability, array equality and safe listener iteration recur across scroll, keyboard, navigation and command items. They are small local operations on independent stores. A shared module would couple standalone installations. The time package cannot import registry development warnings. The host timezone probe now lives only in the time package.
- **Copyable sources.** The two browse recipes each need their own subscription. Shared imports and Drawer markup keep examples complete when copied. Studio's inline and staged facet presentations share input markup but differ in their owning root and actions.
- **Similar names.** Search defaults to a Command label without platform data. Keyboard dispatch defaults to non-Apple behavior. Preview labels humanize unknown names while the cascade explains a native Surface. The image cache treats a permission error as evidence of a live process. The heavy lock checks for a process owned by its user.
- **Local probes.** Three small Date Time unit components capture each test's hook state and actions. Moving those variables out of the tests would introduce shared state or an extra fixture API. Keep the render probes local.

### Verification and decisions

The agreed checks use public APIs, components, registry and workspace validators and output artifacts. Each round runs focused checks. Cumulative root and docs T1 cover the final tree. Full browser, CLI and static deployment checks belong to the ready gate.

#### 1. Source contracts · closed

[ADR-0026](../adr/0026-module-references.md) records the shared classifier. The baseline passed 37 focused cases, then missed four literal references and admitted both out-of-tree relative imports. The server check missed both a React alias and a wrapped client import. Removed separate syntax recognition from time, Core and server validators. The TypeScript wrapper helper moved down to the shared scanner with every caller. The graph, manifest and CLI paths already use that scanner.

The registry and time contract selection passed 217 tests during migration. The expanded Core and governance files passed 9 and 19 cases respectively. Root TypeScript, targeted lint and the 78-item registry check passed. Standards and spec review caught utility-looking module strings, missing static checker and server coverage and omitted diagram edges. Fixed them and verified the literal, ESLint, shadowing and graph cases. No runtime or measurement path changed.

#### 2. Public consumers · closed

[ADR-0026](../adr/0026-module-references.md#authored-consumers) extends the same rule to the entire authored docs tree. Before the change the demo checker accepted an internal picker foundation, the docs checker missed all four initial package violations and the playground checker missed a Fumadocs re-export. Replaced the playground-specific scan and temporary map with a single docs walk. Replaced both docs regex assertions with AST validation of every discovered import, preserving the file-count guard. The two checkers share parsed references.

Both reviewers identified a prefilter that skipped relative imports in tests. A runner probe initially returned zero errors and then flagged both root and docs test fixtures. Vite also resolved both parent traversal probes that the checker now rejects. The focused registry selection passed 59 tests before review, the revised boundary files passed 26 tests, and 29 playground cases passed. Root and docs type checks passed. No shipped component or host primitive changed.

#### 3. Catalog installation · closed

[ADR-0027](../adr/0027-installation-planning.md) records the generated catalog's role. Replaced the two command planners and a list of style consumers with one dependency calculation. Both recipe outputs use the same result. Studio keeps its own policy for requesting styles.

The new recipe seam failed on the old source. The migrated docs selection passed 68 tests and docs TypeScript passed. A before/after comparison found byte-identical commands and setup for 16 recipes, four package managers and both address forms (128 combinations). Independent review identified missing coverage of style dependencies. The extended recipe file passed 11 tests including direct, transitive, absent and redundant targets.

#### 4. Time engines and calendar · closed

[ADR-0028](../adr/0028-time-rules.md) places ordering in the duration validator. Removed parallel completion and restart branches, a second wall formatter constructor and the local calendar cache limit. Both DST test suites use one child runner against the actual package export. Registry sync refreshed the public ADR index for rounds 1–4.

The range baseline passed 34 cases including a new overnight restart, rejection and completion test. All 62,424 generated before/after transitions and disabled callback traces matched. Six focused files passed 97 tests. Package build, root TypeScript, lint and registry checks passed. Independent standards and spec review found no issues. The second comparison covered 198,288 transitions and 125 host and named zone cases. The decision to share the host probe across installed versions followed in round 16.

#### 5. Picker transitions · closed

[ADR-0029](../adr/0029-picker-lifecycle.md) covers controlled closes and mounted controls. Time, Date Time and Time Range now register their lifecycle with the existing overlay hook. Removed two pairs of bind callbacks, range forwarding and a duplicate scheduling and cleanup branch. Explicit closes still skip ordinary settlement. Replaced repeated cancelable detail fixtures with one per-test factory.

Before and after the migration, 153 focused unit tests passed. The four targeted Chromium files passed 31 interactions across selection and all three picker families. Registry invariants, TypeScript, lint and structural checks passed. Independent review identified a gap in reentrant request coverage. The updated 27 selection tests include distinct frame IDs and verify that both a thrown error and an outer veto preserve the nested request.

#### 6. Registry file lookup · closed

[ADR-0026](../adr/0026-module-references.md#registry-source-lookup) describes the single file lookup and its typed options. Replaced three fallback chains, removed the redundant parsed-source map in the main runner and shortened the capability graph arguments. Preserved standalone parsed fixtures and pathless built items.

The same 53 validator cases passed before and after the migration. Independent review reproduced a regression for an explicitly empty root. Added a failing working-directory fixture, restored the two checkout validators' previous behavior and left the built graph offline. The revised 46 cases passed including the one-read-per-source and one-parse-per-manifest guards. TypeScript passed. A separate comparison against 67878abd confirmed parity for both checkout validators and capability isolation.

#### 7. Event details · closed

[ADR-0029](../adr/0029-picker-lifecycle.md#cancelable-notifications) covers the common client contract and the independent overlay installation. Six consumers now attach live cancellation and propagation flags through their existing React utility dependency. Deleted one-use factories. The adaptive and menu adapters still own repeated payload construction.

Before and after the change, 76 focused unit tests passed, including a new isolation test through programmatic selection. Five matching Chromium journeys passed for Menu List, Picker Shell, Action Bar and Command Panel. Registry sync, invariants, structural checks, lint and TypeScript passed. Review found that the generic return type let callers claim a literal flag that the helper overwrote. An independent type probe confirmed the mismatch and the corrected return type. No package or installation edges changed.

#### 8. CSS verification · closed

[ADR-0030](../adr/0030-workspace-verification.md) records the CSS boundary. Removed the docs selector splitter, standalone comment regex, repeated declaration splitter and duplicate overlay loaders. Moved the registry and CLI text routines out of the TypeScript AST module. All four fixture suites and the production runner use the same three manifest paths. The previous docs audit flagged two tokens from quoted examples and missed the actual missing token.

The registry baseline comprised 57 cases. Independent review reproduced two more errors for escaped quotes and adjacent selectors. After the new failing fixtures, the corrected checks passed 58 registry and 17 docs tests, both type checks and registry invariants. All 63 rule blocks extracted from tracked stylesheets produced identical selector, declaration and at-rule results before and after the migration. No shipped styles changed.

#### 9. Lint ownership · closed

[ADR-0030](../adr/0030-workspace-verification.md#eslint) keeps scope local and plugins in the root. Both configs consume the existing policy module. Removed four redundant docs development declarations and their importer records. No installed versions changed. A first test assumed root working directory forced root ESLint configuration. A live resolver probe showed the nested config was selected, so the exclusion check now pins its target. Both workspaces must emit the same errors for invalid hooks, locals, native button composition and cleanup.

Before and after the migration, the effective ESLint configurations matched for all 573 tracked source and declaration files. Frozen offline install, 24 targeted lint and Core tests and root TypeScript passed. Independent review confirmed the dependency and policy migration without findings.

#### 10. Process cleanup · closed

[ADR-0030](../adr/0030-workspace-verification.md#process-cleanup) unifies process group signaling across the heavy lock, CLI and docs E2E runners. Kept each deadline and escalation policy with the runner. Added a real attached-child case for the docs fallback.

Five process tests passed before and after the extraction. Independent review identified a CI path omission. The actual workflow returned false for a change confined to the new helper. The classifier, its fixtures and the local fallback instructions now cover both paths. All seven CI and pre-push integration cases and both workspace type checks passed.

#### 11. Docs test resources · closed

[ADR-0030](../adr/0030-workspace-verification.md#test-resources) replaces per-suite directory arrays, cleanup loops and the static fixture forwarding function. Each fixture registers its own teardown. Review found a seventh suite using asynchronous allocations. The pipeline cases now share the same lifetime while keeping the compiler fixture in the docs cache.

The 68 initial cases, 17 static audit cases and 16 pipeline cases passed before migration. All 101 passed together after migration. A dedicated temporary root contained only the Node compile cache afterward. No compiler fixtures remained in the docs cache. Docs TypeScript passed.

#### 12. Picker browser fixtures · closed

[ADR-0030](../adr/0030-workspace-verification.md#browser-fixtures) covers shared current-month button lookup and flat facet options. All four picker suites now use the same lookup, including the scoped UTC form and WebKit case. Both large-list suites use the existing facet fixture module. Other queries distinguish dates in different months.

Before and after, five Chromium cases and one WebKit case passed. The filters intentionally excluded 26 Chromium and seven WebKit cases. Root TypeScript passed. Independent review confirmed the selectors, scope and fixture values. No runtime, style or test assertion changed.

#### 13. Cumulative gate corrections · closed

The first root T1 run rejected an empty catch copied from the old teardown implementations. The first docs T1 run caught the stale latest-ADR link in the README. Updated the index. [Process cleanup](../adr/0030-workspace-verification.md#process-cleanup) now reports an exception through Node's opt-in debug channel while preserving the original failure. A child process probe failed before this change and then proved that default stderr stays quiet, debug output includes the signal and cause, and execution continues.

All five selected process tests and the failing README parity case passed after the fixes. The docs format, lint, structural, preparation, type and registry checks passed in the first run. The remaining docs unit stage passed 225 tests across 21 files.

#### 14. Test import boundaries · closed

Cumulative review reproduced a Vite alias reaching private time source in both test trees. The first regression fixture expected two errors and saw none. [ADR-0026](../adr/0026-module-references.md#authored-consumers) now covers one consumer scan for both test trees and docs, sharing the alias and time rules. Removed the test-only traversal. Tests can still use internal UI and negative dynamic package checks.

The four registry files passed 54 cases. A runner probe returned the two expected diagnostics. Review prompted checking each path and forbidden target together. Type checking caught a direct call to Vite's optional resolver hook in the test. The reproduction uses the real resolver separately so the regression test does not require Vite to keep permitting the shortcut. All 13 workspace cases and TypeScript then passed.

#### 15. CSS scope boundaries · closed

Cumulative review reproduced a false pass when a selector contained an escaped opening brace. Replacing escapes with underscores fixed that input but merged distinct custom properties. Independent reviewers reproduced the collision. Both failures are now covered. A separate failing fixture showed that a nested selector was included in the parent declaration text.

[ADR-0030](../adr/0030-workspace-verification.md#css) now uses one block scanner for docs, the registry and CLI fixtures. It skips escapes while tracking depth and leaves spellings intact. Deleted both previous block walks. The same 63 rules from checked-in stylesheets produced identical selectors, declaration maps and at-rules. Both type checks passed. The affected graph covered 206 root tests across 18 files and 56 docs tests across three files. Both review axes found no outstanding issues in the final parser.

### Closing verification at b929a1e3

The [reproducible graph queries](../architecture.md#dependency-direction) found 576 tracked JS/TS modules and 2,194 direct local edges. Including the three generated docs modules gives 579 modules and 2,248 edges. Neither graph reported a cycle. The 20 other local references were seven raw-text imports, nine router types, two stylesheets and two JSON files. Computed module names are outside the static scan.

The installation graph still has 78 items, 165 internal edges, 100 stock references and zero cycles. A comparison of every normalized dependency list against `a4f81f68` matched. The registry catalog and upstream output are unchanged. Across registry, packages, scripts and docs application source and scripts, 932 lines were added and 1,432 removed. This count excludes tests and documentation.

- **Root T1.** After correcting the empty catch, `pnpm check:t1` passed the quality floor, formatting, lint, structural checks, time build, types, schema, registry invariants and all 1,015 tests in 111 files.
- **Docs T1.** Reused the successful stages of `pnpm docs:check:t1` and the 20 passing parity cases. The README correction passed its failing case, both parity files passed in root T1 and all 225 docs tests in 21 files passed. The frozen install required no dependency upgrades.
- **Final two validator changes.** Reran both type checks and both workspaces' lint and structural checks. Schema and registry checks passed. The reverse dependency selection passed all 206 root and 56 docs tests, including two new root and two new docs cases. These counts overlap the earlier suites. The new rules leave the shipped catalog unchanged.
- **Browser scope.** The focused runs in rounds 5, 7 and 12 cover picker, event and fixture behavior. Full T2, T3, docs T2, installed-project matrices, deployment, hardware and assistive technology remain outside this local implementer pass. No branch was pushed.

The closing source review distinguished caller-owned controlled values from picker-owned uncontrolled values in the [state map](../architecture.md#state-and-change-ownership). The README, map, log and decision links were checked locally.

All planned safe migrations are committed independently on `codex/system-audit`. At this checkpoint the package decision was still open. Round 16 records the approved change.

### 16. Host time zone cache key · closed

[ADR-0028](../adr/0028-time-rules.md#host-time-zone-cache-key) records the approved public export. Removed the calendar probe, process environment reader and cached host state. The DST module owns the key used by both caches. The four subpaths, independent locale cache and explicit zone handling remain intact.

The baseline passed 24 cases. A native ESM test first failed on the missing export. A calendar test then reproduced one redundant zone lookup after the DST engine warmed up. A simulated unavailable zone name caught a lost calendar fallback. All three are covered. The new offline package test failed when all eight registry manifests still required the old version. Updated the manifests, regenerated registry, package documentation, installation guide and picker prerequisites for 0.2.0. The focused set passed 46 cases.

Independent review found a key collision when `TZ` changed from absent to empty with identical offsets and no zone name. The failing isolated case passed after encoding the three fields as a tuple on a cache miss. The revised four-file selection passed 27 tests. Both the API and package documentation warn against logging or persisting the key.

The local tarball was extracted into a consumer and its real declaration and JS exports used with the calendar and runtime sources from the generated registry. TypeScript compiled the consumer. Calendar formatting, warm reuse, wall parts and DST gaps matched explicit zones for UTC, New York, Lord Howe, Tokyo, Buenos Aires and São Paulo. The registry diff contains only the eight version changes. Docs T1 passed 21 parity tests and 227 docs unit tests. The workspace scan counted 579 modules, 2,249 local edges and zero cycles.

Implementation commit `2f3a4943` passed root T1 with 1,020 tests in 111 files, including all package and registry checks. After the final key correction, docs type generation and type checking passed and all 59 affected docs tests passed again. The eight generated consumer artifacts require `^0.2.0`. No DOM or layout change needed a browser run. Full release gates and remote publication were outside this pass.

The package publication step recorded here became obsolete when [ADR-0033](../adr/0033-adobe-date-and-time.md) replaced the workspace with Adobe date values.

## Earlier audit

This log records the audit through [ae8c2a65](https://github.com/Jbmanllr/shadcn-extended/commit/ae8c2a65). Counts and test results describe that revision. For current ownership and dependency checks, use the [architecture map](../architecture.md) and [quality register](../testing.md#quality-register).

## Baseline

Started from `a5262cfe`, the merge of [green CI 49058999146](https://github.com/Jbmanllr/shadcn-extended/actions/runs/49058999146). The tested and merged trees matched. A frozen offline installation, time package build, registry preparation and router type generation succeeded in the isolated checkout.

The first import inventory covered 598 authored, stock, test, configuration and declaration files plus three generated catalog modules. It found 2,388 local references including type and raw-source dependencies, one cyclic group in Studio, and 78 installer items. The [architecture map](../architecture.md) distinguishes ownership from import direction. These numbers describe the starting revision and are not budgets.

## Optimization task pool

| Status               | Finding                            | Decision and evidence                                                                                                        |
| -------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Complete             | Source and installation boundaries | Removed the Studio cycle and enforced source direction, installation closure and Core import restrictions.                   |
| Complete             | Registry tooling and configuration | Shared addressing, compiler paths and lint policy. Combined the clearance syntax walks.                                      |
| Complete             | Component and domain state         | Centralized keyboard navigation, trigger labels, drawer directions, draft policy, input lifetimes and clock scheduling.      |
| Complete             | Docs and manual installation       | Unified source display, commands, guarded storage, dependency order, loading and development request handling.               |
| Complete             | Client test fixtures               | Migrated all 16 direct unit mounts. Preserved Node and browser responsibilities. Lint protects the shared fixture.           |
| Complete             | Cross-workspace verification       | Both T1 gates passed. The closing audit records later checks, reuse and exclusions.                                          |
| Pending confirmation | Timezone offset probe              | Keep the standalone package interface stable unless its owner opts into a new supported export and minimum consumer version. |

## Deliberate differences and open decisions

- Keep direct stock compositions in demos and copyable recipes. A shared private wrapper would force consumers to install an extra implementation. Keep the independent static audit's expected routes separate from the renderer.
- The standalone time package and calendar integration probe the same host timezone offsets. A shared exported cache key would add a public package capability and a consumer version requirement. Defer that contract decision. Keep the distinct formatter caches and their invalidation tests.
- Keep the zero-dependency hooks and separate installation closures documented in [ADR-0019](../adr/0019-composable-adaptive-unification-and-wrapper-retirement.md). Sharing small array or environment helpers across them can introduce runtime or installation dependencies. The editable responsive config owns its standalone Edge Direction union. A type test checks it against the runtime mapping.
- No account service, database migration or production logging system is needed by the static app. Retain the current deployment and credential boundaries.

## Completed rounds

### Source dependencies and Studio

[ADR-0024](../adr/0024-workspace-dependencies.md) records why the graph checks files separately from registry items. Removed the generator re-export and migrated the playground and test caller. The graph initially found two cycles through the same re-export. Both disappeared. The docs guard initially found six of eight invalid imports. It now covers the entire authored source tree.

Standards and spec reviews identified nested aliases, relative imports, generated demos and recipe globs. Negative fixtures reproduced those gaps. The guard now catches all ten invalid imports and ignores unrelated local names. A cycle through a configured alias, lazy recipe and generated module fails the command. Git-visible source outside root dot directories is scanned. Generated inputs are included when present.

Passed the two registry invariant suites, 23 Studio tests, 19 docs parity and link tests, root and docs type checks. The expanded workspace suite passed all nine cases. No browser interaction, public component export or installed file changed.

### Compiler resolution and lint policy

Docs now inherit the root TypeScript configuration and keep their own router types, roots and includes. Removed the private docs `~/*` alias after checking authored and generated callers. Consumer alias fixtures own their independent configuration. A separate generated config would have added a synchronization step. The two ESLint configs keep their own file scopes, exceptions and plugins. The shared policy owns the Button selectors, semantic style rules, unused variable rules and cleanup restriction.

Compared the effective ESLint rules, plugins, settings and globals for 599 files and resolved all 160 stock and registry modules in each TypeScript project. The before and after results matched byte for byte. The 21 root invariant and four docs stock tests passed, including Vite client and SSR resolution. The docs type check passed.

### Registry addresses

Kept site defaults and CLI origin selection in docs. Replaced three prefix validators with a dependency-free grammar in `scripts/lib/registry-addressing.mjs`. Build paths remain local to the build contract. The rewriter captures the validated destination before processing files. Validation inside each dependency rewrite had parsed a single URL seven times for three items. The new assertion checks one parse across three files.

Both reviews prompted migration of the private, test-only `rewriteDependency` export to the production factory and expansion of the parse check to the multi-file fixture. A comparison of 328 outputs and error messages caught and corrected the hosted slash-only diagnostic. All matched afterwards. Passed 20 build tests, 33 docs tests, both type checks and generation of 78 registry items. The package exports, CLI, hosted formats and existing defaults are unchanged.

### Registry syntax and overflow clearance

One walk now collects class sites and standalone strings. Both axes use the same traversal, lexical resolver and reporting machinery. Removed the second validator, declaration and duplicated parser and string predicates. Left type-only imports distinct from value bindings. An empty named import can execute a module without binding any value.

The initial shared branch signature matched 882 cases. Independent review identified two more cases where it changed the results. Reproduced duplicate diagnostics for sibling arguments and a conditional on one axis changing the other. The fixed version projects branches independently and uses each original argument's axis for standalone strings. All 882 original and 2,352 additional comparisons matched, including diagnostic order, locations and documented exceptions. Added permanent mixed-axis, sibling and conditional examples. Passed 73 focused tests, root type checking and registry invariant checks for all 78 items. The runtime overflow measurement path and limits are unchanged.

### Keyboard navigation

Kept the picker to roving core dependency and the two public matcher factories. A shared buffer alone would still require each caller to coordinate clock reads, expiry and query updates. The core matcher now handles those and index bounds. The text, numeric and localized period policies decide what to consume. A failed text space clears the query. An ignored digit or period key leaves the expiry unchanged. Numeric fallback saves the query it actually matched.

Before migration, 38 unit cases established the baseline, including new ignored-key and boundary cases. Compared 43,776 keyboard results, clock reads, expiry probes and buffers. All matched. Both reviews found a second copy of horizontal grid movement. Routed the public and event paths through the geometry-free resolver. All 1,600 grid comparisons matched. Passed 102 unit tests including isolation and menu tree shaking, registry sync and checks, root type checking and 16 Chromium time-picker tests. After the grid change, reran the 29 picker cases and the affected Chromium grid journey. No install or manifest change.

### Demo and file source controls

The preview, MDX component source and manual install panels now share one highlighted or escaped source renderer and one pair of copy and expansion controls. Command copy uses the same feedback content. A full panel merger would couple layout, labels and lifetimes. Kept expansion and feedback with the demo across view switches and with each file independently. Removed unused expansion options and the compact preview's no-op toggle.

The baseline and migrated Chromium journey passed. The reviews identified a weak oracle for a wrong file copied verbatim. Tightened the test to compare the displayed and copied text for both files to their own registry payloads including final newlines. The stronger browser journey, 34 unit cases including the unhighlighted fallback, and docs type checking passed.

### Installation commands and preferences

Moved the package manager list, inferred type, default and install syntax out of the stock catalog into a pure family module. Studio, recipe commands, manual host installation, cards and MDX now share command construction. The sample Bash document remains literal content. The registry formatter chooses targets and the React store owns cross-tab listeners and persistence. Bookmarks need in-memory fallback and reattachment reconciliation, so they keep their separate lifecycle.

The graph test initially failed on the formatter's React dependency. Review also caught a proposed reverse import from families into lib. Kept the shared command grammar below both consumers and the default namespace in registry addressing. Removed the client snapshot forwarding function. The expanded graph check follows indirect React and store edges. Compared 804 command and diagnostic outputs for four managers with hosted, namespace and stock targets. All matched. Four tests initially referenced old imports. After migration, 111 docs cases, nine workspace cases, both type checks and focused docs lint passed. Storage tests cover SSR, subscription cleanup and denied access.

### Guarded preference storage

The cumulative quality check flagged an empty catch copied into the extracted store. Reused the existing preference reader and writer instead of adding another adapter. Bookmark writes now use that same writer. Bookmark reads distinguish inaccessible storage from a missing key to preserve in-memory edits. The synchronous boot script runs before the app and cannot call its modules.

Both reviews confirmed the distinction. The new denied-read and failed-write test preserves local notifications. Passed 45 docs cases, docs type checking and the cumulative quality check after staging the replacement. No storage keys, serialized formats or failure defaults changed.

### Manual installation sources

Chromium reproduced a failing disclosure on Drawer Keyboard Shell. The published `adaptive-overlay-css` response succeeds with no `files` field. The UI had assumed a file array and the test for source strings missed the failure. A new browser case opens the published dependency, compares and copies its CSS and reopens it without a second request. That case now passes.

The loader in `lib/catalog/dependency-source.ts` validates name and file fields, handles CSS-only items and shares pending and successful reads. It evicts rejected requests for explicit retry. The panel owns only interaction state and uses one layout for dependency files, dependency CSS and manual global CSS. Review found that an empty success with neither CSS nor files could block retry. Reproduced that case and added it to the recovery test. All 78 published sources match the generated catalog. The 29 affected tests passed. After narrowing the optional target and handling empty responses, loader tests, docs type checking and focused lint passed.

### Installation metadata

The catalog generator owns the precomputed dependency lists. InstallTabs reads its name index directly. Moved traversal out of the browser and CLI formatting and into the docs build. Both registry preparation and source-only MDX inputs share the postorder walk. Manifest preparation uses the repository normalizer, host names and English sorting. Published inputs recognize registry URLs and skip unknown external references. The compiler and UI share dependency-first CSS formatting and payload types.

Compared 312 Markdown and source-attribute results over full, catalog-only, source-only and mixed inputs. All matched. All three generated module hashes matched after preparation. Passed 51 tests, docs type checking and both Chromium source journeys. Both reviews called for a distinct source fixture and exact CSS order. Added a source-only prerequisite, a CSS override and the ordered style, shell and root assertions. Reran all 12 affected tests and type checking.

### Development requests

Consolidated the two Vite handlers' URL and method filtering and error delivery. The renderers still own routing, caching, HEAD and status semantics. An end-to-end router abstraction would tie unrelated Markdown and SEO responses together. A test first reproduced a rejected sitemap request that never reached Vite's error handler. It now reaches `next(error)`. Three suites use a single HTTP fixture.

Passed 42 tests and the docs type check. Both reviews found the fixture's default 200 could hide a missing index or a full-text request returning the index. Added body and HEAD assertions and compared the full text and individual Markdown responses byte for byte with their emitted files. The 27 tests in the two edited suites and docs type check passed.

### Picker trigger ownership and accessible labels

All three time picker families now use one internal store for per-root scalar state, one resolver for Trigger and Panel attributes and one Panel subscription. Paired range validity, element maps and focus ordering remain family responsibilities. The shell's count-based slot registry cannot express trigger ID replacement. Time and Time Range keep fixed recipients during a notification. Date Time keeps its live listener set. Subscriptions are unnecessary when the Panel has its own label. The public component and hook contracts are unchanged.

The baseline passed 48 tests, including a new three-family handover test. Passed 100 cases, the root type check, registry sync and checks, and 10 focused Chromium journeys covering focus, axe, hydration, validity and Now. Independent review identified missing labels in the fixture and a nullish label regression for untyped range users. Reproduced the latter with a JavaScript-style fixture in all three families. All three now treat null as omitted. Matching visible text and real ID targets make the typed fixture unambiguous. Reused the existing no-op subscription and cleanup primitives in both time pickers. After review, the same 100 cases, focused lint, root type checking, registry checks and six relevant browser journeys passed. Existing fake DOM button warnings were present before the migration.

### Drawer direction and overlay boundaries

[ADR-0001](../adr/0001-responsive-resolution-engine-and-api.md) specifies the four anchor and swipe pairs. Routing the standalone controls through the overlay engine would install an unnecessary responsive configuration. The runtime leaf already reaches all of them. A single map now supplies both directions and the validator. The engine parses and resolves against one frozen table of eight variants. The hook uses the contract's existing event and focus types and keeps its exported names.

Migrated the alert, demos, preview messages, Studio stage and exporter, and time playground. The new isolation test initially found the engine and config in the overlay contract's closure. Tightened the rule to the runtime leaf. Compared all 78 items to the baseline. Only the standalone overlay contract lost those two dependencies. All targets, third-party packages and CSS matched.

Baseline checks passed 53 root tests, 38 docs tests and the four-edge Chromium case. Passed 74 root cases including bundle isolation, 47 docs cases, both type checks and registry checks. The three drawer cases passed in each of Chromium and WebKit, including explicit edge precedence. Added reverse mapping and config type parity tests and checked rejected prototype keys. Review found horizontal-only Studio coverage could miss a raw vertical anchor. The added bottom-to-down assertion, 26 playground tests, seven runtime tests, 12 preview tests and affected type checks passed.

### Pending input ownership

Moved the pending input registry out of the Selection Commit React hook into its existing Core library. Each mounted root owns one registry with lazily allocated sets. The root keeps the public guard and method names. It uses the runtime leaf's existing no-op subscription when there is no guard. Independent hooks and navbar helpers without this direct dependency keep local no-ops to preserve their install boundaries.

A count-only store cannot flush edits in registration order. A set of callbacks cannot distinguish subscriptions that use the same callback. The new hook-level test establishes the difference between a flush, which includes inputs present at its start even after removal, and a notification, which skips removed subscriptions. Both reviews confirmed that distinction. The baseline passed 27 tests plus the new case. The migrated code passed 78 unit tests, targeted lint, registry sync and checks, root type checking and three Chromium journeys. Registration produced zero root renders, zero guard identity changes and zero Apply subscriptions.

### Selection Commit decisions

Moved the derivation of the current draft, validity, Clear, Reset and latched mode into the framework-independent Selection Commit Core library. The React adapter supplies the same configuration to rendering and event handling. Updating the committed object in place preserves access to the latest callbacks during reentrant transitions. Replacing the ref wholesale could leave an action with an earlier callback. Keep controlled close scheduling and cancellation order in the hook.

A new Chromium case passed before and after the migration. It changes the reset target, validity predicate and callback while the picker remains mounted and checks the rendered availability and the value actually emitted. The 78 affected unit cases, nine Chromium Selection Commit cases, root type checking, focused lint, registry sync and checks passed.

Review found that a policy change before an action would miss a stale configuration during the action. Added a tenth browser case exercising an owner disabling close synchronously inside the value change callback. The edit commits and the overlay stays open. That case and type checking passed.

### Registration lifetime

A failing regression reproduced a stale cleanup removing a newer registration for the same controller. A subsequent flush returned success even though the active input rejected the edit. The registry now keeps one release function per active controller and checks its identity before removing the entry. A local released flag would not distinguish two old handles for a deduplicated controller. The replacement continues to block the edit and only its own release notifies the guard.

Both reviews confirmed registration order and independent subscription lifetimes. Passed 79 focused unit cases, root type checking, registry sync and checks, and both affected Chromium input journeys.

### Installation metadata and React compilation

Docs T1 caught a React Compiler lint error when the CSS memo depended on a catalog object passed to other helpers. Compute the lookup and CSS together from the item name and the two optional CSS inputs. This avoids an extra memo for a single lookup. Explicit blocks still take precedence over JSON, then catalog CSS.

Both reviews found no regressions. Reused the successful time build and docs format check, checked the edited file with Prettier, then passed all docs T1 steps from lint onward, including the 21 registry documentation tests and 257 docs tests. The CSS-only installation journey passed again in Chromium.

### Date Time clock lifecycle

The duplicate block scan found two copies of focus, visibility, timeout and cleanup code. The Date Time Picker controls now own one scheduler per subscription. Sharing a single timer would tie civil midnight to a custom Now clock. The root still uses system time for the unpinned civil day, and the active constrained Now button reads its own clock once per refresh. Pinned dates, absent controls and disabled controls keep their guards.

The new baseline initially compared two equivalent UTC spellings. Using the existing UTC projection fixed the fixture. The case passed before and after the migration, including a stalled clock across midnight, hidden and visible transitions, and focus after a time jump. Review found that an inactive callback could mask leaked focus listeners. Added direct removal checks for both and reran the case and type check. Passed 76 unit cases, six Chromium cases, registry sync and checks, focused lint and root type checking.

### Hook test environments

The first scan excluded tests from the runtime duplicate inventory. A separate test scan found locally implemented DOMs in multiple client suites. Reusing the installed jsdom project environment removes the fake documents, manual global overrides and per-suite cleanup arrays. The React fixture registers cleanup before the first render, including failed renders. Moved the Staged Value server case to a Node file with the same suite name. Drilldown and Adaptive Selection call the hook fixture directly. Staged Value also tests an options factory on every render.

Collected all 996 unit case names with expanded parameters before changing the harness. All 26 affected cases passed and matched the original suite names and assertions. Type checking caught unconstrained Drilldown calls after removing the wrappers. Supplied their original string type at those call sites. Type checking and focused lint passed. Both reviews checked cleanup order and server coverage. The mounted container is used in the subsequent client fixture migration.

### Responsive client and bundle fixtures

Migrated the three responsive client suites to the same React fixture. Made the store's controllable media lists the shared source for width, pointer and listener controls. Connected triggers are real buttons. Kept Adaptive SSR and compile-time guards in Node. Moved the handle opt-in and 0 B opt-out case to the existing surface suite with its production Rolldown helper. It uses the same minification, target and alias resolution and accounts for every reachable chunk. The extra external development JSX runtime has no role in the production fixture.

All 23 existing cases passed with identical suite and test names. Type checking caught a cleanup callback returning the Vitest API. Review caught a temporary mixed viewport when two breakpoints change together. Reproduced that read in the first listener on a resize from 1,100 to 400 pixels. All lists now read the same viewport before callbacks. Preserved width notifications even on unchanged branches to test spurious swaps. Passed all 18 affected client and store cases including the new one, root type checking and focused lint. Reused the Node server and bundle cases after the media-only edit.

### Faceted Filter test environment

Removed the filter's private DOM. Kept two Trigger render cases in the existing Node suite. The seven client cases use the shared root. Load More now receives keyboard and click events on an enabled button instead of reaching into private React props. The Intersection Observer fixture still supplies the visibility signal unavailable in jsdom.

The pagination case caught an early assertion before the queued load check. Returning React's act result lets callers await effects while synchronous hook tests keep their current behavior. All 36 tests across the two files passed with the same suite and test names. Root type checking, focused lint and both reviews passed.

### Date Time root test environment

Deleted the custom element tree and private React property inspection. Calendar navigation uses button clicks. Native reset and focus now drive the form and surviving trigger tests. The clock case dispatches window and document events and checks the actual focus listener removals. The mixed Calendar case now has a separate Node render case for the westward projection. The original interaction case retains eastward selection and month navigation.

All 17 original test names and the new server projection passed. Review prompted deletion of an obsolete click comment and migration of the pure inverted-window case to the existing Node engine suite per ADR-0004. Its documentation and grid checks remain intact. Passed all 26 affected cases after the move, root type checking and focused lint. The jsdom root suite emitted no fake button warnings.

### Time picker DOM and server contracts

Removed the 1,017-line time picker DOM implementation and all four callers' dependencies on it. Picker client input now uses text editing, focus, keyboard and mouse events on jsdom controls. The label cases use the shared root directly. Tests observe actual listener registration and removal. Moved the Date Time interactions to its client suite. Kept all engine and server rendering assertions in Node, separating three mixed slot tests into server markup and client interaction cases.

All 92 affected cases passed. Review found redundant teardown in the Node engine tests, a disabled check that could match a CSS class and a formatter baseline that would miss a common cost increase. Removed the teardown. Check the native disabled attribute and all 59 valid quarter-hour durations exactly once in each renderer. All 53 affected Node cases passed. The external End keyboard case now checks actual opening and uses quarter-hour steps for its whole-hour edits to avoid mounting 1,440 unrelated options. That case, type checking and focused lint passed. The existing external-input warnings are separate from Base UI's fake button warning, which disappeared.

### Shared picker lifecycles

Moved the three remaining picker client probes out of the server and pure suites. Real form ownership, Shadow DOM, tab focus and bubbling PageDown events replace the last picker DOM implementations. The tab suite advances the two animation frames individually. Two connected forms with the same ID ensure reset uses the current form object.

Matched all 21 cases by name and result. The standards review found an overly strict test of the removal options object that could also miss a leaking registration. The second check confirmed the gap. A shared observer now matches event, listener, normalized capture and call order. Migrated mouse, pointer, focus and visibility assertions to it. Passed all 27 affected client cases after the correction, root type checking and focused lint. The external Input warning in the intentionally incomplete overlay fixture is expected.

### Scroll fixtures

The three scroll state suites each implemented a window and animation queue. One fixture now owns those controls, listener counts, intersection delivery and style observation. The separate iframe still has its own document, observer constructor and resize lifecycle. A real span in the shared React fixture replaces the Scroll Progress DOM simulation. The other cases stay in Node. Grouped these tests with their controls under `navigation/scroll` to make room in a directory with 14 of 15 slots occupied.

All 41 cases passed with the original suite and test names. Both reviews confirmed the iframe semantics, cleanup and live counters. Root type checking and focused lint passed.

### Navigation lifecycles and stock overlay slots

Mounted the Nav Indicator hook on real links with controlled rectangles and font readiness. Bar hiding uses one hook fixture, computed CSS on an element, simulated animation completion, and separate native transition event and timeout cases. The stock slot check now explicitly verifies that the open element is outside the React container. The specialized Nav Indicator controller geometry and observer simulations remain in Node. The browser overflow measurement harness retains its own mount instrumentation.

Both reviews found no missing coverage. All 31 original cases matched by name and passed, including repeated controller swaps, finite transitions beyond the old cap and four portal slots. Root type checking and focused lint passed. The root unit suites now share one React mount and teardown implementation.

### Unit mount guard

[ADR-0025](../adr/0025-unit-test-mounts.md) records the split between server, simulated client and browser tests. Added a narrow static import rule to the existing lint gate. A ban on the whole module would also block hydration and type imports. The guard avoids brittle checks for fake class names.

The live config initially accepted all 16 former root imports. It now flags all 16, and seven additional probes match the intended behavior for aliases, types, hydration, setup and browser files. Review caught a deprecated TypeScript wrapper for the new rule. Verified the replacement against the installed ESLint and repeated the probes. Passed lint, structural checks, four live config cases, registry sync and 17 catalog tests. Review of the existing Core rule exposed a separate discrepancy in type-only stylesheet imports.

### Core import rules

The registry rejected stylesheet imports through Base UI subpaths. The lint extension stopped checking a type-only statement as soon as any matching pattern allowed type imports. The regression showed 12 violations where the two new stylesheet cases required 14. A second exclusion on the Base UI pattern would duplicate the stylesheet policy. Moved lint to the installed ESLint rule and referenced the registry checker's expression and case sensitivity directly. Both gates now use the same allowed example and the same 20 forbidden static imports and re-exports. The registry checker also rejects the dynamic example.

Both reviews confirmed the rule change and the narrower exception. A 224-statement comparison with the original lint configuration retained all 167 prior diagnostics and added five type-only stylesheet diagnostics. The React mount probes still passed. Passed eight Core Purity cases and 95 related catalog, documentation and architecture cases, type checking, lint, structural checks and registry invariants. [ADR-0024](../adr/0024-workspace-dependencies.md) documents the implementation change to C1.

## Closing audit

Independent reviews checked the map and this record against the project standards, agreed scope, saved graph and verification output. No further high-value refactor with a known caller and a safe migration remains in the task pool. The open package decision does not block the other changes.

### Graph and installation

- The final source graph contains 622 files including three generated docs modules and 2,471 direct local edges. The starting Studio cycle is gone. Neither the source graph nor the installer reports a cycle. The [graph command and scope](../architecture.md#dependency-direction) cover literal imports and the lazy recipe glob. Generated router declarations, JSON and CSS remain inputs outside this set of files.
- The separate baseline scan counted 2,464 local references at the end, up from 2,388. That scan follows raw source references and omits the Vite recipe glob. Server and client test files are now separate. Counts measure reach and do not assess coupling on their own.
- The assembled registry and [domain inventory](domain.md) agree on 78 items. These are 18 public UI items including Adaptive and ByInput, ten internal UI items, 18 demos, 13 hooks, 18 libraries and one style. Item order, targets, package dependencies and CSS matched the merged base. Of the 78 transitive installation sets, only the standalone overlay contract changed. It now installs only the runtime primitives.
- Against the merged base, the JavaScript and TypeScript diff removes a net 936 lines outside test directories and 4,080 inside them. The changes added no package dependency, storage key, public command syntax or data migration.

### Remaining duplicate candidates

The review compared top-level function bodies longer than 65 characters after collapsing whitespace. It excluded tests, stock source, declarations and generated modules. Eleven groups matched at the start and seven at the end. This is a candidate search. Different code can implement the same behavior.

| Remaining matches                                                                                                             | Decision                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two groups of object guards across the static audit, Date Time Picker, installation metadata, preview protocol and bar engine | Keep small predicates beside independent input contracts. The audit must validate the published result independently. A shared package would couple unrelated installations to the docs build. |
| Hash change subscriptions in the Browse Site and Browse Overflow recipes                                                      | Each recipe must work when copied alone.                                                                                                                                                       |
| Host timezone signature in the time package and calendar helpers                                                              | Pending the package decision above. Keep both implementations private for now.                                                                                                                 |
| Development mode in the time package and runtime primitives                                                                   | The standalone package has no registry dependency. Preserve the environment check in each distribution.                                                                                        |
| Window availability in the scroll runtime and keyboard shortcuts                                                              | Separate installable features test for the browser APIs they use.                                                                                                                              |
| Shallow array comparison in the scroll runtime and React utilities                                                            | Sharing a short comparison would change the dependency boundary for standalone consumers.                                                                                                      |

Also compared repeated blocks of twelve lines. The remaining candidates include public prop declarations, imports, recipe composition and layout classes. The list and column keyboard policies have different paging and horizontal movement. The CLI installer and heavy lock have separate child lifetimes. The Core string scanner exempts dynamic import arguments while the styling scanner checks them. Combining those paths would change behavior or require extra policy options.

### Verification record

- On the completed runtime and test migration, `pnpm check:t1` passed 1,001 cases in 111 files. All 996 case names from before the fixture migration remain, including expanded rows. Four server checks now run separately and one new case covers two breakpoints changing together. Two intentionally incomplete picker fixtures still emit their expected missing-overlay warnings.
- `pnpm docs:check:t1` passed 257 docs cases in 26 files and 21 registry documentation cases. The latter also run in the root suite. The gate rebuilt the time package and prepared all 78 registry items. Earlier compiler and quality failures are recorded with their fixes above.
- After the final lint and Core changes, reran the affected formatting, lint, structural, TypeScript, registry and quality checks, Core tests and dependent suites. Reused the other T1 results. The cumulative quality check initially required restoring the server coverage reference in the Time Picker commit trailer. The corrected trailer passed. No enforced limit or exception changed.
- Targeted Chromium cases covered keyboard and picker interactions, selection, registration, clocks, accessibility and two docs installation and source journeys. The drawer checks also passed in WebKit. Reused these results after test-only and lint changes.
- The full T2 and T3 gates, complete browser matrices, production static build and audit, CLI installations and device checklist remain outside this local implementer pass. See [testing policy](../testing.md). The baseline CI result applies to the starting tree.
