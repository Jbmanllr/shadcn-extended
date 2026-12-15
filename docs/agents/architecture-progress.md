# Architecture review · 15 December 2026

The [map](../architecture.md) describes where changes belong. This log tracks work from `263cd49d`. Earlier investigations remain in Git history. Public APIs, installed paths, storage formats, stock primitives and quality limits are fixed for this review.

## Starting evidence

| Inventory      | Result                                                                                                                                                                                  | Interpretation                                                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source imports | 602 modules and 2,202 local edges before docs generation. 605 and 2,267 afterwards.                                                                                                     | The three generated modules add demo and catalog edges. Both scans were acyclic.                                                                                                                               |
| Registry       | 97 items, 132 owned files, 173 internal edges, 105 stock edges and 79 npm edges.                                                                                                        | No cycles or missing declared dependencies. Four internal edges install CSS without a source import.                                                                                                           |
| Public site    | 65 public routes, 28 registry demos, 18 recipes and two standalone previews.                                                                                                            | The static audit expected only 47 previews. The Studio iframe was missing.                                                                                                                                     |
| Duplication    | 536 tracked JS and TS files excluding declarations, hidden metadata and stock output. 103 repeated function bodies longer than 65 characters and 1,066 overlapping twelve-line windows. | The scan collapsed whitespace in function bodies and trimmed individual lines for window comparisons. The largest cross-file clusters were layout tests. Repetition alone does not establish common ownership. |

The independent graph audit checked strongly connected components and self-loops. TypeScript resolution agreed with the source inventory. Drawer Keyboard Shell and the Drilldown demo install the overlay style. Grid and the Container demo install patterns. These four edges explain why deriving all installation dependencies from imports would lose functionality.

## Optimization task pool · closed

| Area          | Work                                                                                                  | Evidence required                                                                        |
| ------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Runtime       | Grid placement, Bar axes and connected triggers                                                       | Rendered clipping, public types and nested overlay interactions                          |
| Publication   | Preview inventory, MDX discovery, playground source dates, default Breakpoints and component metadata | Missing artifact fixtures, route parity, sitemap history, Studio and preview contracts   |
| Configuration | Workspace membership, lockfile keys, workflow conditions and MDX frontmatter                          | Real files plus quoted, malformed and nested inputs                                      |
| Dependencies  | Rebuild graph generation and cycle coverage. Remove obsolete time picker exemptions.                  | Executable and raw imports, installation ownership and real lint diagnostics             |
| Layout checks | Consolidate production React Flight and browser measurement setup                                     | Same host scenarios, positive controls and [cost limits](../testing.md#quality-register) |
| Social cards  | Replace duplicate PNG and checksum implementations                                                    | Cached image acceptance, corrupt image rejection and independent size policy             |

## Batch results

### Configuration

- `f648e12b` replaced the workspace parser and indentation-based lockfile scanner with the already locked YAML package. Quoted workspace keys hid members and the old lockfile scan missed three disallowed resolutions. Using maps preserves iteration order. Four additional workspace and lockfile cases passed alongside the real inventory.
- `a542b5ee` reads job and step conditions from the YAML document. The previous line scan missed two conditions and reported an allowed environment entry. Source positions still point to the expression. All seven workflow and hook tests passed.
- `7d06ec07` removed the custom test parser for component frontmatter. The docs parity check now accepts folded descriptions and rejects malformed sequences. Its editorial checks remain independent of the site. All 19 parity tests passed.

### Registry

- `20aeab7c` removed the second placement parser from Guide Clipping. A prototype’s base value could create a cut where placement had none. The planner consumes the resolved cell and columns. A single cascade step avoids four arrays per eligible cell. All 84 layout unit cases and seven clipping cases in each of Chromium and WebKit passed.
- `2515761e` defined each Bar axis once for types and validation. TypeScript confirmed all 13 affected unions matched the base. The 73 Navbar cases included preset and invalid value coverage.
- `af993c95` unified connected trigger discovery. An ancestor containing a trigger and a trigger containing an event target still answer different questions. All 48 overlay unit cases and the mixed Dialog and Drawer WebKit case passed.

### Publication

- `de74ea91` made the two standalone preview names available to page hosts, routing and the audit. Two missing Studio checks failed on the base. All 22 focused tests passed after the change.
- `165a08a5` derived playground slugs from their entries and shared sorted MDX discovery. `e9677221` restored the original directory symlink boundary after a follow-up probe showed recursive enumeration could cross it. The initial 69 checks and the affected 34 after correction passed.
- `6eb3e771` included Studio search, reading sources and shared controls in sitemap dates. Four synthetic histories failed before the change. All 31 focused cases passed afterwards.
- `5a98f4bf` replaced repeated tier lists, width branches and identity tables in Studio, the preview protocol, Resolution Cascade and temporal examples. All 83 affected cases passed. `040ddf52` checks the local source links behind sitemap dates. The previous lists missed eight.
- `136f3a70`, `21be06ea` and `22f8f6df` separated component frontmatter, category order and search. Lint caught a dependency from shared data into application code. Moving the order next to the labels fixed the direction. Generated catalog bytes matched. Studio width, six-surface composition and direct Navbar navigation passed in Chromium.

### Graphs and lint

- `f34beeae` replaced the workspace scan. Three probes exposed missed edges from eager globs, patterns relative to a base and a query whose name began with “raw”. Raw and URL views stay outside the executable graph. All 17 focused cases passed.
- `eb12b646` replaced the private installation classifier. The [graph command](../architecture.md#trace-an-installation) and manifest checker consume the same direct dependencies. Synthetic projects catch missing prefixes, cycles, duplicate names and unknown targets. All 131 focused cases passed. All 97 installation records matched the independent inventory.
- `7401e7cb` deleted both time picker overrides. ESLint’s resolved configuration matched on the four live files. The two retired paths would receive ordinary rules. All 17 policy tests passed.

### Layout verification

- `46dcbb06` removed six independent production harnesses. The 83 layout tests retained their names and outcomes. All 14 Flight measurements matched in bytes and client references. The measured CSS stayed at 656 bytes, Container at 6 extra bytes and CornerMarks at 96 extra bytes with Node 26.13.1. The register’s earlier observation was 93 bytes for CornerMarks. The 256-byte limit is unchanged.
- The previous GridMark comparison measured two 46-byte bundles with both exports removed. Retaining both exports produced 129 and 221 bytes. Positive and oversized controls exercise the 92-byte difference and the limit.
- `04a3c7f4` consolidated browser capture, markup validation and cleanup. All 21 selected cases in each of Chromium and WebKit retained their names and outcomes.

### Social cards

- `b9138b40` reproduced a malformed PNG terminator that passed the audit even with a distinct byte sequence. `7aafe695` removed the cache’s second parser and three checksum implementations. The first dependency direction created a cycle between the script and application directories. `7fa1bd1c` put the validator in SEO and removed the separate type declaration. All 61 cases and 617 comparisons against the corrected parser passed. Cache and publication size policies remain separate.

## Second scan

At `7fe219f9` the scan found 615 modules and 2,312 local edges after generation. TypeScript resolution agreed on all sites checked. Both graphs remained acyclic and all 28 demo imports were present. The duplicate inventory fell to 86 repeated bodies and 712 overlapping twelve-line windows across 545 files. Of those bodies, 58 occurred only in tests.

### Follow-up work

- `b3104dd9` resolved Guide endpoints once per track interval. On a segmented 100 × 100 grid, inset property reads fell from 39,604 to 400 for the same 10,201 points. The counter measures property reads during arithmetic. Browser tests measure DOM reads separately. All 32,826 snapshot comparisons matched, including a second pass in reverse axis order. The 14 unit tests and 28 cases per engine in Chromium and WebKit passed, including GI1–GI19.
- `83e76adf` put the native pixel ratio and the four 18-pixel samples next to the frame capture. The two suites retained 234 assertions and passed all ten scenarios in each engine.
- `4de8ba8d` reused pointer cleanup for keyboard capture, deferred pointer release and unmount. All 77 focused units and four live scenarios per engine passed.
- `469a388b` unified three section-link handlers, installation labels and type table filtering. All 97 installation tabs matched in static and hydratable HTML. Both engines preserved modified clicks and plain scrolling for all four navigation choices.

### Independent review

- **Standards.** Asserted glob arguments could both hide a cycle and add an edge for a raw view. Vite’s case sensitivity and key-only expansion also differed from the scanner. `628bceba` aligned 24 cases with Vite 8.4.0, using its already locked matcher. An independent CLI fixture confirmed the cycle and excluded the raw view. A further check found that qualified and nested key-only calls could still add a false edge. `97a94690` fixed both false cycles while preserving executable fallback imports. All 43 comparisons with Vite passed. A fresh reviewer confirmed both corrections.
- **Objective.** Three Studio generators handled the numeric Breakpoint name separately. Adding Core’s documented `3xl` example in memory broke five of 34 snippets. `eac8590f` shared the Resolution Cascade property formatter. All 34 generated outputs stayed byte-identical with the shipped tiers and all 34 parsed with the extension. The extension remained in the test setup.
- A fresh review compared another 3,000 complete Grid intersection snapshots against the prior implementation. All matched. The review found no other issues in pointer handling, paint samples or the local docs changes.

## Boundaries retained after review

- A recipe must work when copied. Do not trade repeated example markup for an import the reader cannot install.
- Small environment predicates and listener loops can be local to separately installed items. A shared module would add dependencies without owning the stores’ different lifetimes.
- Facet query retries replace a result set. Pagination retries extend one. Bookmarks retain a snapshot on a failed read while package manager preferences reread storage. A uniform retry or storage abstraction would erase these policies.
- The static site publishes files without a database, account service or application authorization layer. CI owns credentials. Runtime diagnostics, build failures and preview messages have separate audiences.

## Final inventory

| Check               | Result at `97a94690`                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Source dependencies | A clean archive contained 613 modules and 2,251 local edges. Preparing docs produced 616 modules and 2,316 edges, including all 28 demo imports. Both scans were acyclic. TypeScript resolution agreed with all the literal sites checked. |
| Installation        | 97 unchanged item records, 132 owned files, 173 internal, 105 stock and 79 npm edges. No cycles, unowned registry files or missing declarations. The four CSS-only dependencies are unchanged.                                             |
| Public interfaces   | Compared 695 exports of 42 public UI, provider and hook entry points. TypeScript printed three Bar aliases as literal unions. All values matched. A separate comparison matched 384 supported Grid server renders byte for byte.           |
| Repetition          | The starting method found 80 repeated function bodies and 681 overlapping windows across 546 files. Of the 80 bodies, 57 were confined to tests, ten to the registry and seven to the site. Six crossed those groups or involved tools.    |
| Dependency changes  | Declared the existing locked versions of `yaml` and `picomatch` as root development dependencies. Frozen installation and the supply-chain check passed. No new package resolutions or consumer dependencies.                              |

The duplicate scan counts matching text. The remaining cross-file groups include render fixtures, complete copyable examples, isolated stores, environment checks and independently computed test expectations. Keeping expected values separate lets a test detect mistakes in the production calculation. Removing the remaining small component-local expressions would pass their state and handlers through additional helpers.

The [graph command](../architecture.md#trace-a-dependency) covers statically discoverable module references and supported literal glob forms. Its workspace inventory excludes arbitrary plugin behavior and dynamically selected modules. Two examples of dynamic loading are the quality floor from the trusted base and production fixtures from temporary directories. Their respective tests exercise those paths.

## Verification and disposition

Both integrated T1 commands passed at `97a94690`. Root passed 872 tests. Docs passed 20 shared parity checks and 247 site tests. The quality floor ran against `263cd49d`. Registry synchronization left the index unchanged. The only lint warning was the existing React Compiler warning for `useVirtualizer` in [the virtual facet hook](../../registry/core/hooks/use-virtual-facet-list.ts). Its upstream integration and behavior were outside the changes.

The browser results above are targeted runs on macOS, reused for unchanged paths. The full T2 and T3 gates, full static site build, consumer CLI matrix, hosted CI and physical device checks remain outside this local implementer pass. The extended Breakpoint check covered snippet syntax. It did not install a modified consumer registry.

All six work areas above and the second scan’s follow-ups are closed. The reviews found no unresolved regressions. No product decision, migration, contract change or increase to an enforced limit awaits approval. Release and remote publication remain with the owner.
