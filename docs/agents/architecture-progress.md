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

## Optimization task pool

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

## Boundaries retained after review

- A recipe must work when copied. Do not trade repeated example markup for an import the reader cannot install.
- Small environment predicates and listener loops can be local to separately installed items. A shared module would add dependencies without owning the stores’ different lifetimes.
- Facet query retries replace a result set. Pagination retries extend one. Bookmarks retain a snapshot on a failed read while package manager preferences reread storage. A uniform retry or storage abstraction would erase these policies.
- The static site publishes files without a database, account service or application authorization layer. CI owns credentials. Runtime diagnostics, build failures and preview messages have separate audiences.
