import childProcess from "node:child_process"
import fs from "node:fs"
import { syncBuiltinESMExports } from "node:module"
import path from "node:path"
import { afterEach, expect, it, vi } from "vitest"
import { withTempDir } from "../../../setup/registry-test-helpers"

import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import { serializeManifestCssTree } from "../../../../scripts/lib/css-syntax.mjs"
import * as registryScan from "../../../../scripts/lib/registry-scan.mjs"
import {
  buildIsolatedCapabilityFixtures,
  planIsolatedFixtures,
  type FixtureConfig,
  type IsolatedCapabilityFixtureSpec,
  validateInstalledConsumerCss,
  verifyInstalledFiles,
} from "../../../../scripts/lib/verify-cli-fixtures.mjs"
import { buildFacetedFilterSmokeSource } from "../../../../scripts/lib/verify-cli-smoke-sources.mjs"
import {
  collectTargetRegistryItems,
  parseVerifyCliArgs,
  runCommandOrThrow,
  verifyConsumerSources,
  verifyIsolatedInstallOutcome,
} from "../../../../scripts/verify-cli-install.mjs"

import { cliCeilings } from "../../../../scripts/quality/limits"

const registryObj = assembleRegistryObject()
const variants = [
  "faceted-filter-base-nova-standard",
  "faceted-filter-base-nova-tilde",
  "faceted-filter-base-vega-standard",
]

function plan(...argv: string[]) {
  const options = parseVerifyCliArgs(argv)
  return buildIsolatedCapabilityFixtures({
    ...options,
    registryObj,
    targets: collectTargetRegistryItems(registryObj, options),
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  syncBuiltinESMExports()
})

function makeComponentsJson(
  style: string,
  aliasMode: "standard" | "tilde",
): FixtureConfig["componentsJson"] {
  return {
    $schema: "https://ui.shadcn.com/schema.json",
    style,
    rsc: false,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/index.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    iconLibrary: "lucide",
    rtl: false,
    aliases:
      aliasMode === "tilde"
        ? {
            components: "~/ui-kit",
            utils: "~/shared/utils",
            ui: "~/ui-kit/primitives",
            lib: "~/shared",
            hooks: "~/composables",
          }
        : {
            components: "@/components",
            utils: "@/lib/utils",
            ui: "@/components/ui",
            lib: "@/lib",
            hooks: "@/hooks",
          },
    menuColor: "default",
    menuAccent: "subtle",
    registries: {},
  }
}

it("rejects calendar dependencies in every standalone temporal install", () => {
  const controls = new Set([
    "date-picker",
    "date-range-picker",
    "date-time-picker",
    "date-field",
    "time-field",
    "time-picker",
    "time-range-picker",
  ])
  const checked = new Set<string>()
  const standardComponentsJson = makeComponentsJson("base-nova", "standard")
  withTempDir("temporal-forbid-calendar-", (fixtureDir) => {
    const srcDir = path.join(fixtureDir, "src")
    const pkgPath = path.join(fixtureDir, "package.json")
    fs.mkdirSync(srcDir, { recursive: true })
    for (const fixture of [...plan(), ...plan("--multi-style")]) {
      const [item] = fixture.installSteps[0]
      if (!controls.has(item)) continue
      checked.add(item)
      expect(fixture.forbidPackageJsonDeps, fixture.name).toEqual(
        expect.arrayContaining(["date-fns", "react-day-picker"]),
      )
      expect(fixture.forbidPackageJsonDeps, fixture.name).not.toContain(
        "@internationalized/date",
      )
      expect(fixture.forbidPackageJsonDeps, fixture.name).not.toContain(
        "react-aria-components",
      )
      for (const forbidden of ["date-fns", "react-day-picker"]) {
        fs.writeFileSync(
          pkgPath,
          JSON.stringify({
            dependencies: {
              "@internationalized/date": "3.0.0",
              "react-aria-components": "1.0.0",
              [forbidden]: "1.0.0",
            },
          }),
          "utf8",
        )
        expect(
          () =>
            verifyIsolatedInstallOutcome({
              fixture,
              fixtureDir,
              componentsJson: standardComponentsJson,
            }),
          `${fixture.name} (${forbidden})`,
        ).toThrow(new RegExp(`forbidden npm package "${forbidden}"`))
      }
    }
  })
  expect(checked).toEqual(controls)
})

function resolvedRoots(
  calls: readonly (readonly [string | Iterable<string>, ...unknown[]])[],
) {
  return calls.flatMap(([root]) =>
    typeof root === "string" ? [root] : [...root],
  )
}

function checkPlanning(roots: string[], selected: Set<string>) {
  for (const root of selected) {
    expect(roots.filter((name) => name === root).length, "CLI1 " + root).toBe(
      cliCeilings.CLI1,
    )
  }
  expect(
    roots.filter((name) => !selected.has(name)),
    "CLI2",
  ).toHaveLength(cliCeilings.CLI2)
}

it("reports a missing Grid Intersections target instead of skipping its installs", () => {
  const targets = collectTargetRegistryItems(registryObj)
  expect(() =>
    buildIsolatedCapabilityFixtures({
      registryObj,
      mode: "t2",
      targets: {
        ...targets,
        overlays: targets.overlays.filter(
          (name) => name !== "grid-intersections",
        ),
      },
    }),
  ).toThrow(
    /Missing isolated CLI capability fixture target.*grid-intersections/,
  )
})

it.each([{ args: [] }, { args: ["--multi-style"] }])(
  "resolves each distinct root once in the unfiltered catalog $args",
  ({ args }) => {
    const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
    const fixtures = plan(...args)
    const roots = new Set(fixtures.flatMap((f) => f.installSteps.flat()))
    checkPlanning(resolvedRoots(resolve.mock.calls), roots)
  },
)

it("validates the entire selection against the mode and tier before resolving any roots", () => {
  const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
  expect(() =>
    plan(
      "--multi-style",
      "--tier=3",
      "--fixture=navbar-nav-list-multi-style-base-vega",
      "--fixture=grid-multi-style-base-vega",
      "--fixture=unknown",
    ),
  ).toThrow(
    "Unknown --fixture name(s): grid-multi-style-base-vega, unknown (available: navbar-nav-list-multi-style-base-nova, navbar-nav-list-multi-style-base-vega)",
  )
  expect(resolve).not.toHaveBeenCalled()
})

it("resolves only the selected roots once for aliases, styles and cross-tier steps (CLI1, CLI2)", () => {
  const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
  for (const names of [variants, [variants[1]]]) {
    const fixtures = plan(
      ...[...names].reverse().map((name) => "--fixture=" + name),
      "--fixture",
      names[0],
    )
    expect(fixtures.map((f) => f.name)).toEqual(names)
    checkPlanning(
      resolvedRoots(resolve.mock.calls),
      new Set(["faceted-filter"]),
    )
    resolve.mockClear()
  }
  const combined = plan("--tier=3", "--fixture=navbar-nav-list-base-nova-tilde")
  expect(combined.map((f) => f.installSteps)).toEqual([
    [["navbar", "nav-list"]],
  ])
  expect(resolve.mock.calls.map(([root]) => root).sort()).toEqual([
    "nav-list",
    "navbar",
  ])
})

it("reads forbidden peer files once across variants with the same basename rules", () => {
  const peer = {
    get files() {
      return [{ path: "peer.ts" }]
    },
  }
  const reads = vi.spyOn(peer, "files", "get")
  const itemsByName = new Map([
    ["use-staged-value", { files: [{ path: "use-staged-value.ts" }] }],
    ["peer", peer],
  ])
  const installSteps = [["use-staged-value"]] as const
  const available = [
    { name: "standard", installSteps },
    { name: "tilde", installSteps, aliasMode: "tilde" },
    { name: "vega", installSteps, style: "base-vega" },
  ] as const
  const fixtures = planIsolatedFixtures({ available, itemsByName })
  expect(reads).toHaveBeenCalledTimes(1)
  for (const fixture of fixtures) {
    expect(fixture.forbiddenBasenames).toContain("peer.ts")
    expect(fixture.forbiddenBasenames).not.toContain("utils.ts")
  }
  itemsByName.set("peer", { files: [{ path: "changed.ts" }] })
  const [ordinary, strict] = planIsolatedFixtures({
    itemsByName,
    available: [
      available[0],
      { name: "strict", installSteps, includeUtilsWhenZeroDep: true },
    ],
  })
  expect(ordinary.forbiddenBasenames).toContain("changed.ts")
  expect(ordinary.forbiddenBasenames).not.toContain("utils.ts")
  expect(strict.forbiddenBasenames).toContain("utils.ts")
})

it("pairs stock dependencies with direct extended targets across all steps in either order, once per root and only within one fixture", () => {
  const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
  const available = [
    { name: "stock-first", installSteps: [["host"], ["extension"], ["host"]] },
    { name: "extension-first", installSteps: [["extension"], ["host"]] },
    { name: "stock-only", installSteps: [["host"]] },
  ] as const
  const itemsByName = new Map([
    ["host", { registryDependencies: ["switch"] }],
    [
      "extension",
      {
        files: [
          {
            path: "controls/switch.tsx",
            target: "@ui/shadcn-extended/switch.tsx",
          },
        ],
      },
    ],
  ])
  const fixtures = planIsolatedFixtures({ available, itemsByName })
  expect(resolve.mock.calls.map(([root]) => root).sort()).toEqual([
    "extension",
    "host",
  ])
  expect(fixtures.map((f) => f.installSteps)).toEqual(
    available.map((f) => f.installSteps),
  )
  expect(fixtures.map((f) => [...f.pairedBasenames])).toEqual([
    ["switch.tsx"],
    ["switch.tsx"],
    [],
  ])
  const stock = "switch.tsx"
  const extended = "shadcn-extended/switch.tsx"
  for (const fixture of fixtures.slice(0, 2)) {
    const pair = installedInventory(fixture, stock, [stock, extended])
    expect(pair.verify().get(stock)).toEqual(pair.paths)
    expect(installedInventory(fixture, stock, [stock]).verify).toThrow(extended)
  }
  expect(
    installedInventory(fixtures[2], stock, [stock, extended]).verify,
  ).toThrow(/duplicate file copies/)
  itemsByName.set("extension", {
    files: [
      {
        path: "controls/switch.tsx",
        target: "@ui/shadcn-extended/nested/switch.tsx",
      },
    ],
  })
  expect(
    planIsolatedFixtures({ available, itemsByName }).every(
      (f) => !f.pairedBasenames.size,
    ),
  ).toBe(true)
})

function installedInventory(
  fixture: IsolatedCapabilityFixtureSpec,
  base: string,
  copies: readonly string[],
) {
  const uiDir = path.resolve(
    "src",
    fixture.aliasMode === "tilde" ? "ui-kit/primitives" : "components/ui",
  )
  const paths = copies.map((copy) => path.join(uiDir, copy))
  const installedFiles = [
    ...fixture.requiredBasenames
      .filter((name) => name !== base)
      .map((name) => path.join(uiDir, name)),
    ...paths,
  ]
  return {
    paths,
    verify: () => verifyInstalledFiles({ fixture, installedFiles, uiDir }),
  }
}

it.each(variants)("requires both exact UI destinations for %s", (name) => {
  const [fixture] = plan("--fixture", name)
  const stock = "checkbox.tsx"
  const extended = "shadcn-extended/checkbox.tsx"
  const inventory = (...copies: string[]) =>
    installedInventory(fixture, stock, copies)
  const valid = inventory(stock, extended)
  expect(valid.verify().get(stock)).toEqual(valid.paths)
  for (const [copies, missing] of [
    [[stock], [extended]],
    [[extended], [stock]],
    [[], [stock, extended]],
    [["elsewhere/checkbox.tsx"], [stock, extended]],
  ]) {
    expect(inventory(...copies).verify).toThrow(
      `Isolated install "${name}" missing UI destinations: ${missing.join(", ")}`,
    )
  }
})

it("reports every conflicting path for undeclared pairs, nested duplicates and third copies", () => {
  const [layout, facets] = plan(
    "--fixture=corner-container-grid-standard",
    "--fixture",
    variants[0],
  )
  expect([...layout.pairedBasenames]).toEqual([])
  expect([...facets.pairedBasenames]).toEqual(["checkbox.tsx"])
  for (const [fixture, base, copies] of [
    [
      layout,
      "corner-marks.tsx",
      [
        "shadcn-extended/corner-marks.tsx",
        "shadcn-extended/layout/corner-marks.tsx",
      ],
    ],
    [
      layout,
      "corner-marks.tsx",
      ["corner-marks.tsx", "shadcn-extended/corner-marks.tsx"],
    ],
    [
      facets,
      "checkbox.tsx",
      ["shadcn-extended/checkbox.tsx", "shadcn-extended/controls/checkbox.tsx"],
    ],
    [
      facets,
      "checkbox.tsx",
      [
        "checkbox.tsx",
        "shadcn-extended/checkbox.tsx",
        "shadcn-extended/controls/checkbox.tsx",
      ],
    ],
  ] as const) {
    const { paths, verify } = installedInventory(fixture, base, copies)
    expect(verify).toThrow(
      `Isolated install "${fixture.name}" created duplicate file copies for "${base}": ${paths.join(paths.length === 2 ? " and " : ", ")}`,
    )
  }
})

it("keeps ordinary Grid-only checks for both Patterns install orders", () => {
  const synthetic = {
    items: registryObj.items.map((item) => {
      // Make Patterns contribute a file outside Grid's transitive dependencies.
      if (item.name === "grid") return { ...item, registryDependencies: [] }
      if (item.name === "patterns")
        return { ...item, files: [{ path: "extra.ts" }] }
      return item
    }),
  }
  const fixtures = buildIsolatedCapabilityFixtures({
    registryObj: synthetic,
    targets: collectTargetRegistryItems(synthetic),
    mode: "t2",
    fixtures: [
      "grid-standard",
      "grid-patterns-then-grid",
      "grid-grid-then-patterns",
    ],
  })
  expect(fixtures.map((f) => f.installSteps)).toEqual([
    [["grid"]],
    [["patterns"], ["grid"]],
    [["grid"], ["patterns"]],
  ])
  const [grid, ...pairs] = fixtures
  for (const fixture of pairs) {
    expect(fixture.requiredBasenames).not.toContain("extra.ts")
    expect(fixture.requiredBasenames).toEqual(grid.requiredBasenames)
    expect(fixture.forbiddenBasenames).toEqual(grid.forbiddenBasenames)
    expect(installedInventory(fixture, "grid.tsx", []).verify).toThrow(
      /missing expected file "grid.tsx"/,
    )
    expect(
      installedInventory(fixture, "drawer.tsx", ["drawer.tsx"]).verify,
    ).toThrow(/forbidden file "drawer.tsx"/)
  }
})

it("detects one extra resolution of a selected or unrelated root (CLI1, CLI2)", () => {
  const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
  const check = () =>
    checkPlanning(
      resolvedRoots(resolve.mock.calls),
      new Set(["faceted-filter"]),
    )
  for (const [extra, id] of [
    ["faceted-filter", "CLI1"],
    ["navbar", "CLI2"],
  ]) {
    resolve.mockClear()
    plan("--fixture", variants[0])
    check()
    registryScan.resolveTransitiveRegistryGraph(extra, new Map())
    expect(check).toThrow(id)
  }
})

it("checks aliases and icons in both copies with one walk and one read per source", () => {
  withTempDir("installed-sources-", (srcDir) => {
    const uiDir = path.join(srcDir, "ui")
    const extended = path.join(uiDir, "shadcn-extended")
    fs.mkdirSync(extended, { recursive: true })
    const stock = path.join(uiDir, "checkbox.tsx")
    const control = path.join(extended, "checkbox.tsx")
    fs.writeFileSync(stock, "export const host = true")
    fs.writeFileSync(control, 'import { Check } from "lucide-react"')
    const [facets] = plan("--fixture", variants[1])
    const fixture = {
      ...facets,
      requiredBasenames: ["checkbox.tsx"],
      forbidIconImportsInBasenames: ["checkbox.tsx"],
    }
    const verify = () =>
      verifyConsumerSources({ srcDir, uiDir, fixture, beforeSrcFiles: [] })
    const walk = vi.spyOn(fs, "readdirSync")
    const read = vi.spyOn(fs, "readFileSync")
    expect(verify).toThrow(/forbidden icon package "lucide-react"/)
    for (const dir of [srcDir, uiDir, extended]) {
      expect(walk.mock.calls.filter(([file]) => file === dir)).toHaveLength(1)
    }
    for (const file of [stock, control]) {
      expect(read.mock.calls.filter(([path]) => path === file)).toHaveLength(1)
    }
    fs.writeFileSync(control, 'import "~/ui/checkbox"')
    verify()
    fs.writeFileSync(stock, 'import "@/bad"')
    expect(verify).toThrow(/unrewritten.*imports/)
    fs.writeFileSync(path.join(srcDir, "index.ts"), "")
    expect(verify).toThrow(/Barrel file emitted/)
  })
})

it("compares the pre-install inventory for styles without parsing unrelated sources", () => {
  withTempDir("style-inventory-", (srcDir) => {
    const [fixture] = plan("--fixture=patterns-standard")
    const verify = () =>
      verifyConsumerSources({
        srcDir,
        uiDir: path.join(srcDir, "ui"),
        fixture,
        beforeSrcFiles: ["host.ts"],
      })
    fs.writeFileSync(path.join(srcDir, "host.ts"), "export const host = true")
    const read = vi.spyOn(fs, "readFileSync")
    verify()
    expect(read).not.toHaveBeenCalled()
    fs.writeFileSync(path.join(srcDir, "added.ts"), "")
    expect(verify).toThrow(/added unexpected files:.*added.ts/)
  })
})

it("uses the supplied inventory for each destination check, including failures (CLI3–CLI5)", async () => {
  const fixtures = plan(...variants.map((name) => "--fixture=" + name))
  const resolve = vi.spyOn(registryScan, "resolveTransitiveRegistryGraph")
  const walk = vi.spyOn(fs, "readdirSync")
  const read = vi.spyOn(fs, "readFileSync")
  const spawn = vi.spyOn(childProcess, "spawn")
  // The runner uses Node's named spawn export for both the CLI and tsc.
  syncBuiltinESMExports()
  const check = () => {
    expect(resolve, "CLI3").toHaveBeenCalledTimes(cliCeilings.CLI3)
    expect(walk, "CLI4 walk").toHaveBeenCalledTimes(cliCeilings.CLI4)
    expect(read, "CLI4 read").toHaveBeenCalledTimes(cliCeilings.CLI4)
    expect(spawn, "CLI5").toHaveBeenCalledTimes(cliCeilings.CLI5)
  }
  for (const fixture of fixtures) {
    const stock = "checkbox.tsx"
    const extended = "shadcn-extended/checkbox.tsx"
    installedInventory(fixture, stock, [stock, extended]).verify()
    check()
    expect(installedInventory(fixture, stock, [extended]).verify).toThrow(
      /missing UI/,
    )
    check()
  }
  registryScan.resolveTransitiveRegistryGraph("faceted-filter", new Map())
  expect(check).toThrow("CLI3")
  resolve.mockClear()
  registryScan.walkFiles("scripts/quality")
  expect(check).toThrow("CLI4 walk")
  walk.mockClear()
  fs.readFileSync("registry.json")
  expect(check).toThrow("CLI4 read")
  read.mockClear()
  await runCommandOrThrow(process.execPath, ["--version"])
  expect(check).toThrow("CLI5")
})

it("derives adaptive overlay and drawer shell CSS rules directly from manifests without drift", () => {
  const [zeroDrawer, drawerShell] = plan(
    "--fixture=adaptive-dialog-sheet-css-standard",
    "--fixture=drawer-keyboard-shell-standard",
  )

  const deferredRule = zeroDrawer.requiredCssRules?.find(
    (rule) => rule.selector === "[data-adaptive-deferred]",
  )
  expect(deferredRule?.declarations).toEqual({
    "max-width": "100dvw",
    "max-height": "100dvh",
    overflow: "auto",
  })

  const coarseDialogCloseRule = zeroDrawer.requiredCssRules?.find(
    (rule) =>
      rule.selector ===
      ':where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after',
  )
  expect(coarseDialogCloseRule?.declarations).toEqual(
    expect.objectContaining({
      top: "50%",
      left: "50%",
      width: "100%",
      height: "100%",
      "min-width": "2.75rem",
      "min-height": "2.75rem",
      transform: "translate(-50%, -50%)",
    }),
  )

  expect(zeroDrawer.forbiddenCssSelectors).toEqual([
    '[data-slot="drawer-popup"][data-ending-style]',
  ])
  expect(drawerShell.requiredCssRules).toEqual([
    ...(zeroDrawer.requiredCssRules ?? []),
    {
      selector: '[data-slot="drawer-popup"][data-ending-style]',
      declarations: { "transition-property": "transform, opacity, filter" },
    },
  ])

  const driftedOverlayCss = [
    '[data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
    '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]) { display: none; }',
    "@media (any-pointer: coarse) {",
    '  :where([data-slot="dialog-content"] > [data-slot="dialog-close"])::after { content: ""; position: absolute; min-width: 2.75rem; min-height: 2.75rem; }',
    '  :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after { content: ""; position: absolute; min-width: 2.75rem; min-height: 2.75rem; }',
    "}",
    "@media (prefers-reduced-motion: reduce) {",
    '  [data-slot="dialog-overlay"] { animation: none; animation-duration: 0s; transition: none; transition-duration: 0s; }',
    "}",
    "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style] { animation: none; animation-duration: 0s; transition-duration: 0s; }",
  ].join("\n")

  const errors = validateInstalledConsumerCss(driftedOverlayCss, {
    requiredCssRules: zeroDrawer.requiredCssRules,
    forbiddenCssSelectors: zeroDrawer.forbiddenCssSelectors,
  })
  expect(errors).toEqual(
    expect.arrayContaining([
      expect.stringMatching(/\[data-adaptive-deferred\]/),
      expect.stringMatching(/declaration "transform"/),
    ]),
  )
})

it("keeps forbidIconImportsInBasenames aligned with requiredBasenames and exports buildFacetedFilterSmokeSource from verify-cli-smoke-sources", () => {
  const fixtures = plan()
  for (const fixture of fixtures) {
    if (fixture.expectZeroNewFiles) continue
    const required = new Set(fixture.requiredBasenames)
    for (const baseName of fixture.forbidIconImportsInBasenames ?? []) {
      expect(
        required.has(baseName),
        `${fixture.name}: stale forbidIconImportsInBasenames entry "${baseName}"`,
      ).toBe(true)
    }
  }

  for (const name of [
    "grid-intersections-standard",
    "grid-intersections-tilde",
    "grid-then-grid-intersections",
  ]) {
    const fixture = fixtures.find((item) => item.name === name)
    expect(fixture?.forbidIconImportsInBasenames).toEqual([
      "grid.tsx",
      "grid-intersections.tsx",
    ])
  }

  const tildeConfig = makeComponentsJson("base-nova", "tilde")
  const smoke = buildFacetedFilterSmokeSource(tildeConfig)
  expect(smoke).toContain(
    `from "${tildeConfig.aliases.ui}/shadcn-extended/faceted-filter"`,
  )
  expect(smoke).not.toContain("@/")
})

it("verifies isolated package, source, and CSS parity outcomes via verifyIsolatedInstallOutcome without extra disk scans", () => {
  const builtItemsByName = registryScan.toRegistryItemsMap(registryObj)
  const [patterns] = plan("--fixture=patterns-standard")
  const componentsJson = makeComponentsJson("base-nova", "standard")
  const basePkg = {
    dependencies: { react: "19.3.1", "react-dom": "19.3.1" },
    devDependencies: { tailwindcss: "4.3.5" },
  }
  const patternsCss = `${patterns.initialCss ?? ""}\n${serializeManifestCssTree(builtItemsByName.get("patterns")?.css)}\n`

  withTempDir("isolated-outcome-patterns-", (fixtureDir) => {
    const srcDir = path.join(fixtureDir, "src")
    fs.mkdirSync(srcDir, { recursive: true })
    const pkgPath = path.join(fixtureDir, "package.json")
    const cssPath = path.join(srcDir, "index.css")
    fs.writeFileSync(pkgPath, JSON.stringify(basePkg), "utf8")
    fs.writeFileSync(cssPath, patternsCss, "utf8")

    const readSpy = vi.spyOn(fs, "readFileSync")
    verifyIsolatedInstallOutcome({
      fixture: patterns,
      fixtureDir,
      componentsJson,
      beforeSrcFiles: ["index.css"],
      beforePkg: basePkg,
      builtItemsByName,
    })
    expect(readSpy.mock.calls.map(([target]) => target)).toEqual([
      pkgPath,
      cssPath,
    ])

    // (a) package.json modification is rejected when expectUnchangedPackages is set
    fs.writeFileSync(
      pkgPath,
      JSON.stringify({
        ...basePkg,
        dependencies: { ...basePkg.dependencies, clsx: "2.1.1" },
      }),
      "utf8",
    )
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: patterns,
        fixtureDir,
        componentsJson,
        beforeSrcFiles: ["index.css"],
        beforePkg: basePkg,
        builtItemsByName,
      }),
    ).toThrow(/modified package\.json dependencies/)
    fs.writeFileSync(pkgPath, JSON.stringify(basePkg), "utf8")

    // (b) unexpected new file is caught through verifyConsumerSources
    const extraFile = path.join(srcDir, "extra.ts")
    fs.writeFileSync(extraFile, "export const leaked = true\n", "utf8")
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: patterns,
        fixtureDir,
        componentsJson,
        beforeSrcFiles: ["index.css"],
        beforePkg: basePkg,
        builtItemsByName,
      }),
    ).toThrow(/added unexpected files:.*extra\.ts/)
    fs.rmSync(extraFile)

    // (c) consumer CSS & manual built-artifact parity failures are caught
    fs.writeFileSync(cssPath, `${patternsCss}\n@theme { --x: 1px; }\n`, "utf8")
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: patterns,
        fixtureDir,
        componentsJson,
        beforeSrcFiles: ["index.css"],
        beforePkg: basePkg,
        builtItemsByName,
      }),
    ).toThrow(/unexpectedly contains an @theme block/)

    fs.writeFileSync(cssPath, patternsCss, "utf8")
    const poisonedBuilt = new Map(builtItemsByName)
    const patternsItem = builtItemsByName.get("patterns")!
    poisonedBuilt.set("patterns", {
      ...patternsItem,
      cssVars: { light: { background: "white" } },
    })
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: patterns,
        fixtureDir,
        componentsJson,
        beforeSrcFiles: ["index.css"],
        beforePkg: basePkg,
        builtItemsByName: poisonedBuilt,
      }),
    ).toThrow(/Built artifact "patterns" unexpectedly declares cssVars/)
  })
})

it("checks required and forbidden package.json deps and tilde UI alias resolution in verifyIsolatedInstallOutcome", () => {
  const [virtualHook] = plan("--fixture=use-virtual-facet-list-tilde")
  const componentsJson = makeComponentsJson("base-nova", "tilde")

  withTempDir("isolated-outcome-packages-", (fixtureDir) => {
    const hooksDir = path.join(fixtureDir, "src", "composables")
    const libDir = path.join(fixtureDir, "src", "shared")
    fs.mkdirSync(hooksDir, { recursive: true })
    fs.mkdirSync(libDir, { recursive: true })
    const hookFile = path.join(hooksDir, "use-virtual-facet-list.ts")
    fs.writeFileSync(hookFile, "export const ok = true\n", "utf8")
    for (const base of virtualHook.requiredBasenames) {
      if (base !== "use-virtual-facet-list.ts") {
        fs.writeFileSync(path.join(libDir, base), "export {}\n", "utf8")
      }
    }
    const pkgPath = path.join(fixtureDir, "package.json")

    // Missing required runtime dep fails
    fs.writeFileSync(
      pkgPath,
      JSON.stringify({ dependencies: { react: "19.3.1" } }),
      "utf8",
    )
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: virtualHook,
        fixtureDir,
        componentsJson,
      }),
    ).toThrow(/Missing runtime dependency "@tanstack\/react-virtual"/)

    // Forbidden npm dep fails even when required dep is present
    fs.writeFileSync(
      pkgPath,
      JSON.stringify({
        dependencies: {
          react: "19.3.1",
          "@tanstack/react-virtual": "3.14.34",
          "lucide-react": "1.0.0",
        },
      }),
      "utf8",
    )
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: virtualHook,
        fixtureDir,
        componentsJson,
      }),
    ).toThrow(/forbidden npm package "lucide-react"/)

    // Valid deps + clean tilde source passes
    fs.writeFileSync(
      pkgPath,
      JSON.stringify({
        dependencies: {
          react: "19.3.1",
          "@tanstack/react-virtual": "3.14.34",
        },
      }),
      "utf8",
    )
    verifyIsolatedInstallOutcome({
      fixture: virtualHook,
      fixtureDir,
      componentsJson,
    })

    // Unrewritten @/ import inside tilde fixture fails via verifyConsumerSources
    fs.writeFileSync(
      hookFile,
      'import { helper } from "@/lib/helper"\nexport const ok = helper\n',
      "utf8",
    )
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: virtualHook,
        fixtureDir,
        componentsJson,
      }),
    ).toThrow(/unrewritten "@\/" imports/)
  })

  // Paired Checkbox destinations resolve through componentsJson.aliases.ui (~/ui-kit/primitives)
  const [facetsTilde] = plan("--fixture=faceted-filter-base-nova-tilde")
  withTempDir("isolated-outcome-tilde-ui-", (fixtureDir) => {
    const uiDir = path.join(fixtureDir, "src", "ui-kit", "primitives")
    const extendedDir = path.join(uiDir, "shadcn-extended")
    fs.mkdirSync(extendedDir, { recursive: true })
    fs.writeFileSync(
      path.join(fixtureDir, "package.json"),
      JSON.stringify({ dependencies: { react: "19.3.1" } }),
      "utf8",
    )
    for (const base of facetsTilde.requiredBasenames) {
      if (base !== "checkbox.tsx") {
        fs.writeFileSync(path.join(uiDir, base), "export {}\n", "utf8")
      }
    }
    fs.writeFileSync(path.join(uiDir, "checkbox.tsx"), "export {}\n", "utf8")
    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: facetsTilde,
        fixtureDir,
        componentsJson,
      }),
    ).toThrow(/missing UI destinations: shadcn-extended\/checkbox\.tsx/)
    fs.writeFileSync(
      path.join(extendedDir, "checkbox.tsx"),
      "export {}\n",
      "utf8",
    )
    verifyIsolatedInstallOutcome({
      fixture: facetsTilde,
      fixtureDir,
      componentsJson,
    })
  })
})

it("fails closed when overlay or drawer-shell CSS items are missing or declare empty css in buildIsolatedCapabilityFixtures", () => {
  const allTargets = collectTargetRegistryItems(registryObj)

  // Missing adaptive-overlay-css item throws when planning drawer-keyboard-shell
  const withoutAdaptiveCssItem = {
    items: registryObj.items.filter(
      (item) => item.name !== "adaptive-overlay-css",
    ),
  }
  expect(() =>
    buildIsolatedCapabilityFixtures({
      registryObj: withoutAdaptiveCssItem,
      targets: {
        overlays: ["drawer-keyboard-shell"],
        hooks: [],
        demos: [],
        styles: [],
        allTargetNames: ["drawer-keyboard-shell"],
      },
      mode: "t2",
      tier: 1,
    }),
  ).toThrow(/adaptive-overlay-css/)

  // Missing drawer-keyboard-shell item throws when planning adaptive-dialog-sheet-css
  const withoutDrawerShellItem = {
    items: registryObj.items.filter(
      (item) => item.name !== "drawer-keyboard-shell",
    ),
  }
  expect(() =>
    buildIsolatedCapabilityFixtures({
      registryObj: withoutDrawerShellItem,
      targets: {
        overlays: ["adaptive"],
        hooks: ["use-adaptive-overlay"],
        demos: [],
        styles: ["adaptive-overlay-css"],
        allTargetNames: [
          "adaptive",
          "use-adaptive-overlay",
          "adaptive-overlay-css",
        ],
      },
      mode: "t2",
      tier: 1,
    }),
  ).toThrow(/drawer-keyboard-shell/)

  // Empty css on adaptive-overlay-css throws instead of silently emitting requiredCssRules: []
  const emptyAdaptiveCss = {
    items: registryObj.items.map((item) =>
      item.name === "adaptive-overlay-css" ? { ...item, css: {} } : item,
    ),
  }
  expect(() =>
    buildIsolatedCapabilityFixtures({
      registryObj: emptyAdaptiveCss,
      targets: allTargets,
      mode: "t2",
      fixtures: ["adaptive-dialog-sheet-css-standard"],
    }),
  ).toThrow(/adaptive-overlay-css.*CSS rule/i)

  // Empty css on drawer-keyboard-shell throws instead of silently emitting forbiddenCssSelectors: []
  const emptyDrawerShellCss = {
    items: registryObj.items.map((item) =>
      item.name === "drawer-keyboard-shell" ? { ...item, css: {} } : item,
    ),
  }
  expect(() =>
    buildIsolatedCapabilityFixtures({
      registryObj: emptyDrawerShellCss,
      targets: allTargets,
      mode: "t2",
      fixtures: ["adaptive-dialog-sheet-css-standard"],
    }),
  ).toThrow(/drawer-keyboard-shell.*CSS rule/i)
})

it("fails closed in verifyIsolatedInstallOutcome when expectManualCssParity is enabled without builtItemsByName", () => {
  const builtItemsByName = registryScan.toRegistryItemsMap(registryObj)
  const [patterns] = plan("--fixture=patterns-standard")
  const componentsJson = makeComponentsJson("base-nova", "standard")
  const basePkg = {
    dependencies: { react: "19.3.1", "react-dom": "19.3.1" },
    devDependencies: { tailwindcss: "4.3.5" },
  }
  const patternsCss = `${patterns.initialCss ?? ""}\n${serializeManifestCssTree(builtItemsByName.get("patterns")?.css)}\n`

  withTempDir("isolated-outcome-missing-built-items-", (fixtureDir) => {
    const srcDir = path.join(fixtureDir, "src")
    fs.mkdirSync(srcDir, { recursive: true })
    fs.writeFileSync(
      path.join(fixtureDir, "package.json"),
      JSON.stringify(basePkg),
      "utf8",
    )
    fs.writeFileSync(path.join(srcDir, "index.css"), patternsCss, "utf8")

    expect(() =>
      verifyIsolatedInstallOutcome({
        fixture: patterns,
        fixtureDir,
        componentsJson,
        beforeSrcFiles: ["index.css"],
        beforePkg: basePkg,
      }),
    ).toThrow(
      `verifyIsolatedInstallOutcome("${patterns.name}") requires builtItemsByName when expectManualCssParity is enabled`,
    )
  })
})
