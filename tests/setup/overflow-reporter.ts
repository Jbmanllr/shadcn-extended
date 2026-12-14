import { createHash } from "node:crypto"
import { appendFileSync, globSync, readFileSync } from "node:fs"
import type { Reporter, TestModule } from "vitest/node"

import type { OverflowSample } from "./overflow-budget"
import {
  installedHosts,
  installedLayoutHosts,
  publicHosts,
} from "../../scripts/quality/hosts.ts"
import { counters } from "../../scripts/quality/register.ts"

interface Case {
  file: string
  name: string
}

function observations(
  samples: OverflowSample[],
  widthChecks: string[],
  maxima: Map<string, number>,
  host?: string,
) {
  const observed = new Set<string>()
  const sequence = new Set<string>()
  for (const { list, operations, phase, widthOnly, update } of samples) {
    if (host && list !== host) continue
    for (const [operation, count] of Object.entries(operations)) {
      observed.add(operation)
      const id = operation.split(" ")[0]
      maxima.set(id, Math.max(maxima.get(id) ?? 0, count))
    }
    if (phase && Object.hasOwn(operations, "OV2 boxes")) observed.add(phase)
    if (
      widthOnly &&
      widthChecks.every((operation) => Object.hasOwn(operations, operation))
    )
      sequence.add(update)
    else sequence.clear()
    if (sequence.size >= 3) observed.add("three width-only updates")
  }
  return observed
}

// A matching browser digest cannot detect a case omitted from both collections.
const requiredMeasurements = new Map<string, string[]>([
  [
    "tests/components/navigation/header-overflow-measurement",
    [
      "Header overflow measurement recovers when column gaps change between zero and a percentage",
      ...["standalone", "adaptive"].map(
        (kind) =>
          `Header overflow measurement keeps ${kind} allocations, focus and sessions independent`,
      ),
    ],
  ],
  [
    "tests/unit/navigation/breadcrumb-overflow-measurement",
    [
      "Breadcrumb overflow measurement keeps the current page with progressively fewer ancestors and no responsive work per entry",
      "Breadcrumb overflow measurement reuses the adaptive Surface policy as ancestors move",
    ],
  ],
  [
    "tests/unit/navigation/navigation-menu-overflow-measurement",
    [
      "NavigationMenu overflow measurement keeps a prefix without rebuilding configuration or subscribing per link",
      "NavigationMenu overflow measurement treats each section as one entry regardless of depth",
      "NavigationMenu overflow measurement keeps adaptive configuration and subscriptions independent of section count",
    ],
  ],
  [
    "tests/components/navigation/breadcrumb-overflow-measurement",
    [
      ...["element", "function"].map(
        (kind) =>
          `Breadcrumb overflow measurement follows sizing on ${kind} router render without mounting a second link`,
      ),
      "Breadcrumb overflow measurement keeps the retained router ref stable across allocations",
      "Breadcrumb overflow measurement includes live separator padding when the content stays fixed",
      "Breadcrumb overflow measurement > counts both gaps per separator, fits fractional allocations and recovers from a scrollable minimum",
      "Breadcrumb overflow measurement > remeasures only the changed label or live separator and refreshes all text after a font change",
      "Breadcrumb overflow measurement with Adaptive > keeps the recipe's trail, named destinations and focus across a Surface Swap in each direction",
      "Breadcrumb overflow measurement with Adaptive > uses the same cache and preserves the focused link over consecutive width changes",
      "Breadcrumb overflow measurement with Adaptive > remeasures only resized labels in the adaptive recipe before a global font change",
    ],
  ],
  [
    "tests/components/navigation/navigation-menu-overflow-measurement",
    [
      "NavigationMenu overflow measurement sizes a wrapped trigger without duplicating its ref or ID",
      "NavigationMenu overflow measurement scrolls for an opaque intrinsic trigger until given a width",
      "NavigationMenu overflow measurement reserves the intrinsic width of the labelled trigger",
      ...[
        ["Home", false],
        ["Plans", false],
        ["Home", true],
        ["Plans", true],
        [null, true],
      ].map(
        ([link, outside]) =>
          `NavigationMenu overflow measurement transfers ${link} with outside focus ${outside} without reads`,
      ),
      ...[false, true].map(
        (outside) =>
          `NavigationMenu overflow measurement transfers a section without reads (outside ${outside})`,
      ),
      "NavigationMenu overflow measurement > measures the exact leading fit once and keeps the remaining destinations in order",
      "NavigationMenu overflow measurement refreshes visible, hidden and font sizing independently",
      "NavigationMenu overflow measurement measures only the section title and keeps the submenu in source order",
      "NavigationMenu overflow measurement refreshes one visible or hidden section independently",
      "NavigationMenu overflow measurement with Adaptive > keeps SDK focused in both directions while the recipe width stays fixed",
      "NavigationMenu overflow measurement with Adaptive > measures adaptive entries once and uses cached labels across allocations and invalidations",
    ],
  ],
])

export function verifyOverflowCases(
  required: ReadonlyMap<string, string>,
  collected: Case[],
  executed: (Case & { state: string; samples?: OverflowSample[] })[],
  operations = new Map<string, string[]>(),
  run?: { engine: string; register: string },
) {
  const key = ({ file, name }: Case) => `${file} > ${name}`
  const ids = collected.map(key).sort()
  const inventory = new Set(ids)
  for (const [file, prefix] of required) {
    const suite = file.replace(/\.test\.tsx?$/, "")
    const missing = requiredMeasurements
      .get(suite)
      ?.filter((name) => !inventory.has(key({ file, name })))
    if (missing?.length)
      throw new Error(`${file} missing from collection: ${missing.join(", ")}`)
    if (
      !collected.some(
        (test) => test.file === file && test.name.startsWith(prefix),
      )
    ) {
      throw new Error(`${file} missing from collection: ${prefix}`)
    }
  }
  const passed = executed.filter((test) => test.state === "passed")
  const matched = new Map<string, OverflowSample[][]>()
  for (const id of ids) {
    const index = passed.findIndex((test) => key(test) === id)
    if (index < 0) throw new Error(`${id} did not pass`)
    const [test] = passed.splice(index, 1)
    if (test.name.startsWith(required.get(test.file) ?? "")) {
      const cases = matched.get(test.file) ?? []
      cases.push(test.samples ?? [])
      matched.set(test.file, cases)
    }
  }
  const rows = counters(run?.register ?? "")
  for (const [file, expected] of operations) {
    const host = [...publicHosts.values()].find(
      (name) => required.get(file) === name + " overflow measurement",
    )
    const widthChecks = expected.filter((operation) =>
      /^OV[45] /.test(operation),
    )
    const maxima = new Map<string, number>()
    const observed = new Set(
      (matched.get(file) ?? []).flatMap((samples) => [
        ...observations(samples, widthChecks, maxima, host),
      ]),
    )
    const checks = [...expected]
    if (host && expected.includes("OV4 geometry"))
      checks.push("initial", "visible", "hidden", "global")
    if (host && widthChecks.length) checks.push("three width-only updates")
    const missing = checks.filter((operation) => !observed.has(operation))
    if (missing.length)
      throw new Error(
        `${file} ${host ?? "Core"} missing measurements: ${missing.join(", ")}`,
      )
    if (host && run) {
      for (const [id, measured] of maxima) {
        const row = rows.find((row) => row.id === id)
        const result =
          run.engine + " " + host + " " + id + " measured " + measured
        const recorded = row?.recorded?.get(host)
        if (!row || (row.enforced && recorded !== measured))
          throw new Error(result + ", recorded " + (recorded ?? "missing"))
        console.info(result + ", recorded " + (recorded ?? "pending"))
      }
    }
  }
  return ids
}

function toPosixPath(file: string): string {
  return file.replaceAll("\\", "/")
}

function requiredCases(unit: boolean) {
  const dir = unit ? "tests/unit" : "tests/components"
  const files = globSync(`${dir}/**/*overflow-measurement*.test.{ts,tsx}`).map(
    toPosixPath,
  )
  const required = new Map(files.map((file) => [file, ""]))
  if (unit)
    required.set(
      "tests/unit/quality/overflow-measurement.test.ts",
      "detects an extra operation",
    )
  else
    required.set(
      "tests/components/navigation/controlled-overflow-measurement.test.tsx",
      "controlled overflow measurement",
    )
  const operations = new Map<string, string[]>()
  function requireCounters(file: string, name: string) {
    required.set(file, name + " overflow measurement")
    operations.set(
      file,
      unit
        ? [
            "OV5 parses",
            "OV5 compilations",
            "OV6 subscriptions",
            "OV6 listeners",
          ]
        : [
            "OV1 observers",
            "OV1 remaining",
            "OV2 boxes",
            "OV2 spacing",
            "OV3 styles",
            "OV4 geometry",
            "OV4 spacing",
            "OV4 style",
          ],
    )
  }
  requireCounters(
    `${dir}/navigation/overflow-measurement.test.${unit ? "ts" : "tsx"}`,
    "Core",
  )
  const hosts = installedHosts()
  if (!unit && hosts.size === publicHosts.size)
    required.set(
      `${dir}/navigation/header-overflow-measurement.test.tsx`,
      "Header overflow measurement",
    )
  for (const [slug, name] of hosts) {
    const path = `${dir}/navigation/${slug}-overflow-measurement.test.`
    requireCounters(
      files.find((file) => file.startsWith(path)) ?? path + "tsx",
      name,
    )
  }
  return { required, operations }
}

const requiredLayoutMeasurements = new Map<string, string[]>([
  [
    "tests/unit/layout/container.test.tsx",
    [
      "Container SSR markup, polymorphism, reserved attributes, and budgets > counts zero edge wrappers, zero excluded-side elements, and ADR-0035 corner element counts across three Container hosts (with negative controls)",
      "Container SSR markup, polymorphism, reserved attributes, and budgets > emits zero React Flight client references and zero client bytes for server-only Container compositions against a positive client control",
      "Container SSR markup, polymorphism, reserved attributes, and budgets > ships zero edge-only client JS bytes and stays within ADR-0035 gzip-9 CSS, direct client JS delta, and raw HTML budgets (with negative controls)",
      "Container SSR markup, polymorphism, reserved attributes, and budgets > keeps container.manifest.json CSS mirrored once in root and docs stylesheets and enforces corner-marks-only capability isolation (with negative controls)",
    ],
  ],
  [
    "tests/components/layout/container.test.tsx",
    [
      "Container browser runtime > centers up to --container-7xl with zero padding, honors inherited --layout-max-width, uncapped siblings, inline-start alignment in LTR and RTL, and fixed rails around narrowed articles",
      "Container browser runtime > compares neutral div vs named nav host, verifies all nine hosts, form refs/events, spread protection, separate HTML validation, and axe",
      "Container browser runtime > resolves Frame Rails, RTL start/end side swaps, inherited and local tokens, dotted/dashed styles, opacity fading, logical side visibility, and light/dark themes",
      "Container browser runtime > matches standalone CornerMarks geometry, edge widths, logical RTL suppression, opaque joins, fractional bounds, clipping, 320px clearance, and 1x/2x paint",
      "Container browser runtime > composes article alone and with Section + dotted patterns across hydration, resize, padding transfer, 448px query width, 0/1/4px rails, focused editing, and edge links",
      "Container browser runtime > counts zero edge wrappers, excluded-side elements, geometry reads, observers, subscriptions, and color-only layouts across three Containers (with negative controls)",
    ],
  ],
  [
    "tests/unit/layout/corner-marks.test.tsx",
    [
      "CornerMarks markup and budgets > counts zero elements when omitted and one span when enabled across three boxes",
      "CornerMarks markup and budgets > emits zero React Flight client references against a positive client control",
      "CornerMarks markup and budgets > stays within gzip-9 CSS, direct client JS, and raw HTML byte budgets",
    ],
  ],
  [
    "tests/components/layout/corner-marks.test.tsx",
    [
      "CornerMarks runtime and parity > renders all five finishes and matches plain control interaction",
      "CornerMarks runtime and parity > supports logical RTL suppression, opaque joins, fractional positions and 320px clearance",
      "CornerMarks runtime and parity > paints all five finishes, opaque joins, borderless hosts and logical RTL suppression with scripts disabled",
      "CornerMarks runtime and parity > counts zero runtime reads, observers, subscriptions and color-only layouts",
    ],
  ],
  [
    "tests/unit/layout/section.test.tsx",
    [
      "Section SSR markup, polymorphism, reserved attributes, and edge budgets > counts zero edge wrappers and zero excluded-side elements across three Section hosts (with negative control)",
      "Section SSR markup, polymorphism, reserved attributes, and edge budgets > ships zero edge-only client JavaScript bytes and pulls zero other layout or UI dependencies in production Rolldown bundles",
      "Section SSR markup, polymorphism, reserved attributes, and edge budgets > keeps section.manifest.json CSS mirrored once in both src/index.css and apps/docs/src/app.css with negative controls",
    ],
  ],
  [
    "tests/components/layout/section.test.tsx",
    [
      "Section browser runtime > fills parent width, grows with content, and starts transparent with zero spacing or rules",
      "Section browser runtime > resolves rules, inherited and local CSS tokens, dotted/dashed styles, opacity fading, logical side visibility, and light/dark themes",
      "Section browser runtime > preserves bounds, 448px query width, input identity, focus, and edge link clicks across hydration and themes",
      "Section browser runtime > distinguishes a single shared translucent join from gaps, adjacent lines, and dark overlaps at fractional widths and densities",
      "Section browser runtime > counts zero edge wrappers, excluded-side elements, geometry reads, observers, and subscriptions across three Section hosts (with negative controls)",
    ],
  ],
  [
    "tests/unit/layout/grid.test.tsx",
    [
      "Grid render, page-edge, and CornerMarks budgets (GR, PE, CM) > keeps 10x10=18, 30x30=58, 100x100=198 boundaries across empty, full, and first-cell-pinned grids, and 20x10 100x2-col spans=28",
      "Grid render, page-edge, and CornerMarks budgets (GR, PE, CM) > enforces GR1 row evaluation ceiling, GR7 excluded-axis counts on 12x3 (13/11/2/0), GR11/GR13, PE1/PE2, and CM1-CM3 across three Grids with +1 negative controls",
      "Grid render, page-edge, and CornerMarks budgets (GR, PE, CM) > emits zero React Flight client references against a positive client control",
      "Grid render, page-edge, and CornerMarks budgets (GR, PE, CM) > ships zero detector, Section, Container, Sheet, or Base UI bytes in production Rolldown bundles",
    ],
  ],
  [
    "tests/components/layout/grid.test.tsx",
    [
      "Grid browser runtime > starts transparent and unpadded, flows 6 cards into 3x2, extends rows={2} to 4 and restores, and clamps/releases placement in LTR and RTL with centered fractional unequal gaps",
      "Grid browser runtime > renders independent frame and guides, stroke styles, inherited/local tokens, logical side visibility, nested geometry reset, 3:1 guide contrast, patterns, and CornerMarks",
      "Grid browser runtime > preserves HTML validity, axe accessibility, paired list roles, interactive links/buttons, form defaults, reading order, and focus clearance",
      "Grid browser runtime > matches scripts-disabled first paint, preserves focused input identity/edits/selection across hydration and updates, and counts zero runtime reads, observers, and subscriptions",
    ],
  ],
  [
    "tests/unit/layout/grid-intersections.test.tsx",
    [
      "GridIntersections SSR markup, decoration seam, and 28-guide stability > marks GridIntersections with GRID_DECORATION_MARKER and keeps 28 guides on 20x10 with 100 two-column spans for 0, 1, or 2 detectors",
      "GridIntersections capability isolation, CSS mirrors, Flight control, and Rolldown bundle budgets > serves as the positive React Flight client control while base Grid emits zero client references",
      "GridIntersections capability isolation, CSS mirrors, Flight control, and Rolldown bundle budgets > compares empty, base Grid, and detector production Rolldown builds and proves bundle isolation with detector as positive control",
      "GridIntersections ADR-0036 counter controls (GI1-GI19) > passes at exact GI1-GI19 ceilings and rejects every +1 excess operation across all 19 counters",
    ],
  ],
  [
    "tests/components/layout/grid-intersections.test.tsx",
    [
      "GridIntersections browser runtime > detects 12/6/4/2 frame and 12/8/6/4 guide counts, ignores Section rules, honors visibility, opacity-zero, and stroke gaps",
      "GridIntersections browser runtime > renders all six finishes with 14 outward strokes at 10 points, six tokens, cached switches, and resize during crop",
      "GridIntersections browser runtime > honors asymmetric segmented insets on frameless 2x2 in LTR and RTL, unequal gutters, and whole vs segmented insets",
      "GridIntersections browser runtime > enforces GridMark > cornerMarks > automatic priority with CSS-hidden winners, suppressed corners, and zero reads",
      "GridIntersections browser runtime > keeps first detector active with dev warning, transfers ownership, isolates nested Grids, and skips scripts-disabled marks",
      "GridIntersections browser runtime > follows cell layout changes, preserves focused input/selection across keyed fragments and patterns, links, focus, and axe",
      "GridIntersections browser runtime > enforces ADR-0036 GI1-GI19 limits across mount, resizes, paint/opacity/token controls, teardown, and +1 negative controls",
    ],
  ],
  [
    "tests/unit/layout/grid-clipping.test.tsx",
    [
      "Grid clipping & segmentedGuides contracts > resolves segmentedGuides only on enabled guide axes and emits 3, 3, 5, 5, and 7 runs on 3x2 including empty tracks",
      "Grid clipping & segmentedGuides contracts > enforces solid start requirements in types, warns in dev only for untyped missing starts, accepts explicit auto silently, and rejects forged cut props",
      "Grid clipping & segmentedGuides contracts > clips only enabled axes on a positioned 2x2 span, enforces V1 clipping, out-of-range release, and tall-to-wide flips",
      "Grid clipping & segmentedGuides contracts > resolves responsive Resolution Cascade tiers, inherited starts, tall-to-wide flips, and widest-only eligibility in planGridClipping",
      "Grid clipping & segmentedGuides contracts > supports direct declarations, arrays, .map(), nested fragments with repeated local keys, async children inside cell, and conceals custom wrapper components",
      "Grid clipping & segmentedGuides contracts > keeps overlapping cuts combined cleanly, preserves ADR-0013 purity, and keeps manifest CSS mirrored with zero polygons",
      "Grid clipping & inset budgets (GR9, GR14, 20x10 census) > enforces zero scopes, zero ineligible cut geometry/elements/inline styles, and zero asymmetric-inset extra elements with +1 negative controls",
      "Grid clipping & inset budgets (GR9, GR14, 20x10 census) > separates content, guide, cut, shared CSS, and inline costs across 0, 2, 10, 50, and 100 positioned cuts on 20x10",
    ],
  ],
  [
    "tests/components/layout/grid-clipping.test.tsx",
    [
      "Grid clipping & inset browser runtime > applies length, percentage, exhausted, and asymmetric LTR/RTL guide insets before clipping and measures from gutter centers",
      "Grid clipping & inset browser runtime > clips positioned 2x2 spans per axis, transitions 4->2->1->4 columns and tall-to-wide cards, and matches V1 clipping over transparent backgrounds",
      "Grid clipping & inset browser runtime > handles CSS cut suspend/restore, overlaps, hiding modes, scripts-disabled first paint, and input focus across toggles",
      "Grid clipping & inset browser runtime > benchmarks 0, 2, 10, 50, and 100 positioned cuts on 20x10 and counts zero client geometry reads, observers, and subscriptions with +1 negative controls",
    ],
  ],
  [
    "tests/unit/layout/grid-responsive.test.tsx",
    [
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > exposes one typed GRID_BREAKPOINTS table with 13 container keys (3xs..7xl) and 5 viewport keys (sm..2xl)",
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > enforces type contracts for scalars, required base, mode keys, explicit GridCell narrowing, and rejected unknown/inline keys",
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > warns in development on invalid numeric entries at responsive tiers, falls back cleanly, and recovers at the next tier while keeping positive out-of-range values valid",
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > enforces scope wrapper budgets (0 static/viewport, 1 container including responsive child in fixed Grid), styles grid-scope via scopeClassName, and releases out-of-range colStart per tier without flattening keyed fragments",
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > enforces responsive Grid render budgets (single guide set, unchanged-geometry reuse, 0 corner/square extras, 0 subscriptions, 0 Flight client refs) with +1 negative controls",
      "Grid responsive breakpoints, Resolution Cascade, and type contracts > compiles Tailwind v4 default, overridden (29rem/51rem), removed-variant, and custom container keys (card 22rem / wide 40rem) and verifies @theme static publication against useBreakpointValue",
    ],
  ],
  [
    "tests/components/layout/grid-responsive.test.tsx",
    [
      "Grid responsive runtime and square tracks > reflows 1x6, 2x3, and 3x2 across container and viewport thresholds, nested grids, RTL, and scopeClassName",
      "Grid responsive runtime and square tracks > clamps 4->2->4 spans, releases out-of-range colStart, and separates implicit columns from rowStart stacking",
      "Grid responsive runtime and square tracks > renders grid-square native 1x1 references, empty 5x2 slot release, and fixed --grid-gap 84px tracks",
      "Grid responsive runtime and square tracks > matches scripts-disabled paint, preserves input focus and 448px frame invariance, and counts zero reads",
    ],
  ],
  [
    "tests/unit/layout/grid-marks.test.tsx",
    [
      "GridMark SSR contract, types, validation, and priority wiring > renders aria-hidden grid-mark span with default crosshair, dots, custom children, and spread protection",
      "GridMark SSR contract, types, validation, and priority wiring > enforces responsive coordinate types, base requirement, registered keys, and explicit mode narrowing",
      "GridMark SSR contract, types, validation, and priority wiring > warns only in development on invalid scalar/tier coordinates, hides mark, reserves nothing, and recovers at valid tiers",
      "GridMark SSR contract, types, validation, and priority wiring > supports direct, array, map, and nested fragment declarations, orders probes ahead of marks, and gates CornerMarks cleanly",
      "GridMark SSR contract, types, validation, and priority wiring > enforces zero scope wrappers for marks, zero unused gutter refs, ADR-0035 3-host corner budgets, and 3-host page-edge budgets (with negative controls)",
      "GridMark SSR contract, types, validation, and priority wiring > emits zero React Flight client references for Grid + GridMark + Section + Container against a positive client control, and keeps base grid detector-free",
      "GridMark SSR contract, types, validation, and priority wiring > compares empty vs manually marked production hosts and Geist/Cove layouts across installed source, compressed HTML, shared/inline CSS, client JS, and live elements",
    ],
  ],
  [
    "tests/components/layout/grid-marks.test.tsx",
    [
      "GridMark browser runtime > places crosshair, dots, and custom symbols on real CSS lines including (4, 3) on 3x2, fractional unequal gutters, dashed guides, padding, nesting, collapsed tracks, and RTL",
      "GridMark browser runtime > resolves implicit-track corner priority in LTR and RTL when pinning and releasing a second card on row 1",
      "GridMark browser runtime > resolves arbitrary JSX-order ties, CSS-hidden reservation, removal release, suppressed corners, and scripts-disabled first paint",
      "GridMark browser runtime > moves responsive x/y in both modes, keeps keyed-fragment input identity on mark removal, and counts zero runtime reads/observers",
    ],
  ],
  [
    "tests/components/layout/page-composition.test.tsx",
    [
      "Page composition and Cove browser runtime > composes optional Section, Container, and Grid edges, keeps 448px query width at 0/1/4px strokes, and clears outward marks",
      "Page composition and Cove browser runtime > compares 6-column single grid (2/3/1 spans of 3/2/6) against independent frameless bands under ordinary parent sides and bottom with a text-only band",
      "Page composition and Cove browser runtime > renders Cove 7/5, 4/4/4, and 2/8/2 bands with collapsing patterned sides, 3 interior + 2 rail marks, rail modes, and 74rem caps",
      "Page composition and Cove browser runtime > enforces 3-host page edge and ADR-0035 corner runtime budgets (zero reads, observers, subscriptions) with scripts-disabled parity",
    ],
  ],
])

export function verifyLayoutCases(
  required: ReadonlyMap<string, string[]>,
  collected: Case[],
  executed: (Case & { state: string })[],
) {
  const key = ({ file, name }: Case) => `${file} > ${name}`
  const ids = collected.map(key).sort()
  const inventory = new Set(ids)
  for (const [file, requiredNames] of required) {
    if (!collected.some((test) => test.file === file)) {
      throw new Error(`${file} missing from collection`)
    }
    const missing = requiredNames.filter(
      (name) => !inventory.has(key({ file, name })),
    )
    if (missing.length) {
      throw new Error(`${file} missing from collection: ${missing.join(", ")}`)
    }
  }
  const passed = executed.filter((test) => test.state === "passed")
  for (const id of ids) {
    const index = passed.findIndex((test) => key(test) === id)
    if (index < 0) throw new Error(`${id} did not pass`)
    passed.splice(index, 1)
  }
  return ids
}

function requiredLayoutCases(unit: boolean) {
  const dir = unit ? "tests/unit" : "tests/components"
  const files = globSync(`${dir}/layout/**/*.test.{ts,tsx}`).map(toPosixPath)
  const required = new Map<string, string[]>(
    files.map((file) => [file, requiredLayoutMeasurements.get(file) ?? []]),
  )
  const layoutHosts = installedLayoutHosts()
  for (const slug of [
    "container",
    "corner-marks",
    "grid",
    "grid-intersections",
    "section",
  ] as const) {
    if (layoutHosts.has(slug)) {
      const file = `${dir}/layout/${slug}.test.tsx`
      required.set(file, requiredLayoutMeasurements.get(file) ?? [])
    }
  }
  return required
}

// Apply the full inventory to gate and focused register commands. Leave individual-file runs alone.
export function overflowReporter(): Reporter {
  const [command, flag, project, ...filters] = process.argv.slice(2)
  const checkOverflow =
    filters.length === 0 || filters.includes("overflow-measurement")
  const checkLayout = filters.length === 0 || filters.includes("layout")
  if (
    command !== "run" ||
    flag !== "--project" ||
    filters.some(
      (filter) => filter !== "overflow-measurement" && filter !== "layout",
    )
  )
    return {}
  const engine =
    project === "unit" ? "unit" : project === "browser" ? "chromium" : "webkit"
  const { required, operations } = checkOverflow
    ? requiredCases(engine === "unit")
    : {
        required: new Map<string, string>(),
        operations: new Map<string, string[]>(),
      }
  const layoutRequired = checkLayout
    ? requiredLayoutCases(engine === "unit")
    : new Map<string, string[]>()
  const collected: Case[] = []
  const collectedLayout: Case[] = []
  function cases(module: TestModule, targets: ReadonlyMap<string, unknown>) {
    const file = toPosixPath(module.relativeModuleId)
    if (!targets.has(file)) return []
    if (engine !== "unit" && module.project.config.browser.name !== engine)
      throw new Error(`Expected ${engine} for ${file}`)
    return Array.from(module.children.allTests(), (test) => ({
      file,
      name: test.fullName,
      state: test.result().state,
      samples: (test.meta() as { overflow?: OverflowSample[] }).overflow,
    }))
  }
  return {
    onTestModuleCollected(module) {
      if (checkOverflow) collected.push(...cases(module, required))
      if (checkLayout) collectedLayout.push(...cases(module, layoutRequired))
    },
    onTestRunEnd(modules, _errors, reason) {
      if (reason !== "passed") {
        process.exitCode = 1
        return
      }
      const ids: string[] = []
      if (checkOverflow) {
        ids.push(
          ...verifyOverflowCases(
            required,
            collected,
            modules.flatMap((module) => cases(module, required)),
            operations,
            { engine, register: readFileSync("docs/testing.md", "utf8") },
          ),
        )
      }
      if (checkLayout && layoutRequired.size > 0) {
        ids.push(
          ...verifyLayoutCases(
            layoutRequired,
            collectedLayout,
            modules.flatMap((module) => cases(module, layoutRequired)),
          ),
        )
      }
      ids.sort()
      for (const id of ids)
        console.info(`[${engine}] collected and passed ${id}`)
      if (process.env.GITHUB_OUTPUT) {
        const digest = createHash("sha256")
          .update(JSON.stringify(ids))
          .digest("hex")
        appendFileSync(process.env.GITHUB_OUTPUT, `${engine}=${digest}\n`)
      }
    },
  }
}
