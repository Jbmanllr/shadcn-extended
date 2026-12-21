import fs from "node:fs"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import { assembleRegistryObject } from "../../../scripts/build-registry.mjs"
import {
  ROOT_DIR,
  type RegistryItemLike,
} from "../../../scripts/lib/registry-scan.mjs"
import {
  CONSUMER_LIB_EXPORTS,
  PLUMBING_EXPORT_ALLOWLIST,
  validateReferenceCoverage,
  type CreateTsProgramFn,
} from "./docs/mdx-reference-coverage"

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")
}

function isPlainRecord(
  value: unknown,
): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

describe("Compiler-backed bidirectional Reference coverage check", () => {
  let cachedBaseProgram: ts.Program | undefined
  const reuseBaseProgram: CreateTsProgramFn = (rootNames, options, host) => {
    cachedBaseProgram ??= ts.createProgram(rootNames, options, host)
    return cachedBaseProgram
  }
  const reuseWithOldProgram: CreateTsProgramFn = (rootNames, options, host) =>
    ts.createProgram(rootNames, options, host, cachedBaseProgram)

  it("verifies 100% bidirectional Reference coverage across all public entry files, consumer libs, plumbing exports, type tables, styles, CSS tokens, and data-* contracts in a single ts.Program", () => {
    let createProgramCalls = 0
    const countingCreateProgram: CreateTsProgramFn = (
      rootNames,
      options,
      host,
    ) => {
      createProgramCalls += 1
      return reuseBaseProgram(rootNames, options, host)
    }

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: countingCreateProgram,
    })

    expect(createProgramCalls).toBe(1)
    expect(
      result.formattedErrors,
      `Reference coverage check failed:\n${result.formattedErrors.join("\n")}`,
    ).toEqual([])

    // Exact catalog and coverage counts
    expect(result.publicEntryFilesChecked).toBe(42)
    expect(result.publicUiCount).toBe(28)
    expect(result.publicHookCount).toBe(13)
    expect(result.consumerLibExportsChecked).toBe(4)
    expect(result.plumbingExportsVerified.length).toBe(10)
    expect(
      result.plumbingExportsVerified.every(
        (entry) => entry.importers.length > 0,
      ),
    ).toBe(true)
    expect(result.publicValueExportsDocumented).toBe(282)
    expect(result.autoTypeTablesChecked).toBe(181)
    expect(result.styleManifestsChecked).toEqual([
      "adaptive-overlay-css",
      "patterns",
    ])
    expect(result.publicCssTokensChecked).toBeGreaterThanOrEqual(50)
    expect(result.publicDataAttributesChecked).toBeGreaterThanOrEqual(50)
    expect(result.hooksDocPath).toBe("docs/reference/hooks.mdx")
    expect(result.stylesDocPath).toBe("docs/reference/styles.mdx")

    // Sanity check allowlist & consumer lib constants match counts
    const allowlistSize = [...PLUMBING_EXPORT_ALLOWLIST.values()].reduce(
      (sum, set) => sum + set.size,
      0,
    )
    expect(allowlistSize).toBe(10)
    const consumerLibCount = [...CONSUMER_LIB_EXPORTS.values()].reduce(
      (sum, list) => sum + list.length,
      0,
    )
    expect(consumerLibCount).toBe(4)
  }, 30_000)

  it("rejects undocumented public value exports (including same-file duplicates) while ignoring new type-only exports", () => {
    const originalCheckbox = readRepoFile(
      "registry/shadcn/ui/controls/checkbox.tsx",
    )
    const mutatedCheckbox = [
      originalCheckbox,
      "",
      "export type ExtraCheckboxHelperType = { readonly ok: boolean }",
      "export const UNDOCUMENTED_CHECKBOX_ONE = 1",
      "export function undocumentedCheckboxTwo() { return 2 }",
      "",
    ].join("\n")

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseWithOldProgram,
      sourceOverrides: new Map([
        ["registry/shadcn/ui/controls/checkbox.tsx", mutatedCheckbox],
      ]),
    })

    const missingInCheckbox = result.diagnostics.filter(
      (diag) =>
        diag.kind === "missing-heading" &&
        diag.docPath === "docs/components/extended-checkbox.mdx",
    )
    expect(missingInCheckbox.map((diag) => diag.symbol).sort()).toEqual([
      "UNDOCUMENTED_CHECKBOX_ONE",
      "undocumentedCheckboxTwo",
    ])
    expect(
      result.diagnostics.some(
        (diag) => diag.symbol === "ExtraCheckboxHelperType",
      ),
    ).toBe(false)
  }, 30_000)

  it("rejects stale Reference headings for deleted/renamed exports and headings missing a typechecked signature block", () => {
    const checkboxDoc = readRepoFile("docs/components/extended-checkbox.mdx")
    const staleAndMissingSigDoc = checkboxDoc
      .replace(
        "```ts\n// #fold Type check",
        "```ts not-code\n// skipped fence does not satisfy signature requirement",
      )
      .replace(
        "## Source",
        [
          "### `DeletedCheckboxHelper`",
          "",
          "```ts",
          "export const signature: () => void = () => {}",
          "```",
          "",
          "### `RenamedCheckboxPart`",
          "",
          "```ts",
          "export const signature: () => void = () => {}",
          "```",
          "",
          "## Source",
        ].join("\n"),
      )

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseBaseProgram,
      mdxOverrides: new Map([
        ["docs/components/extended-checkbox.mdx", staleAndMissingSigDoc],
      ]),
    })

    const staleInCheckbox = result.diagnostics.filter(
      (diag) =>
        diag.kind === "stale-export-heading" &&
        diag.docPath === "docs/components/extended-checkbox.mdx",
    )
    expect(staleInCheckbox.map((diag) => diag.symbol).sort()).toEqual([
      "DeletedCheckboxHelper",
      "RenamedCheckboxPart",
    ])
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-signature" &&
          diag.symbol === "Checkbox" &&
          diag.docPath === "docs/components/extended-checkbox.mdx",
      ),
    ).toBe(true)
  }, 30_000)

  it("rejects duplicate Reference entry homes across two pages and missing canonical re-export cross-links", () => {
    const navListDoc = readRepoFile("docs/components/nav-list.mdx")
    const drilldownDoc = readRepoFile("docs/components/drilldown.mdx")

    const duplicateNavLinkDoc = navListDoc
      .replace(
        "/docs/components/nav-entries#navsection",
        "/docs/components/nav-entries",
      )
      .replace(
        "### `NavList`",
        [
          "### `NavLink`",
          "",
          "```ts",
          'import { NavLink } from "@/components/ui/shadcn-extended/nav-list"',
          "export const signature = NavLink",
          "```",
          "",
          "### `NavList`",
        ].join("\n"),
      )

    const duplicateUseDrilldownDoc = drilldownDoc.replace(
      "### `Drilldown`",
      [
        "### `useDrilldown`",
        "",
        "```ts",
        'import { useDrilldown } from "@/hooks/use-drilldown"',
        "export const signature = useDrilldown",
        "```",
        "",
        "### `Drilldown`",
      ].join("\n"),
    )

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseBaseProgram,
      mdxOverrides: new Map([
        ["docs/components/nav-list.mdx", duplicateNavLinkDoc],
        ["docs/components/drilldown.mdx", duplicateUseDrilldownDoc],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) => diag.kind === "duplicate-home" && diag.symbol === "NavLink",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "duplicate-home" && diag.symbol === "useDrilldown",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-reexport-link" &&
          diag.symbol === "NavSection" &&
          diag.docPath === "docs/components/nav-list.mdx",
      ),
    ).toBe(true)
  }, 30_000)

  it("rejects <auto-type-table> tags pointing to internal split files, another component's entry file, disallowed hook paths, or nonexistent type names", () => {
    const navListDoc = readRepoFile("docs/components/nav-list.mdx")
    const gridDoc = readRepoFile("docs/components/grid.mdx")
    const hooksDoc = readRepoFile("docs/reference/hooks.mdx")

    const badNavListDoc = navListDoc.replace(
      'path="registry/shadcn/ui/navigation/nav-list.tsx"\n  name="NavListProps"',
      'path="registry/shadcn/ui/navigation/nav-entries.tsx"\n  name="NavLinkProps"',
    )
    const badGridDoc = gridDoc
      .replace(
        'path="registry/shadcn/ui/layout/grid/grid.tsx"\n  name="GridCellProps"',
        'path="registry/shadcn/ui/layout/grid/grid-parts.tsx"\n  name="GridCellProps"',
      )
      .replace('name="GridMarkProps"', 'name="NonExistentGridMarkProps"')
    const badHooksDoc = hooksDoc.replace(
      'path="registry/core/hooks/use-drilldown.ts"\n  name="UseDrilldownOptions"',
      'path="registry/shadcn/ui/overlays/drilldown.tsx"\n  name="DrilldownProps"',
    )

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseBaseProgram,
      mdxOverrides: new Map([
        ["docs/components/nav-list.mdx", badNavListDoc],
        ["docs/components/grid.mdx", badGridDoc],
        ["docs/reference/hooks.mdx", badHooksDoc],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "invalid-type-table-path" &&
          diag.docPath === "docs/components/nav-list.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "invalid-type-table-path" &&
          diag.docPath === "docs/components/grid.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "missing-type-table-symbol" &&
          diag.docPath === "docs/components/grid.mdx" &&
          diag.symbol === "NonExistentGridMarkProps",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "invalid-type-table-path" &&
          diag.docPath === "docs/reference/hooks.mdx",
      ),
    ).toBe(true)
  }, 30_000)

  it("rejects an allowlisted plumbing export when it loses all external-file registry importers (including when a namespace import is shadowed by a function parameter)", () => {
    const gridIntersectionsSrc = readRepoFile(
      "registry/shadcn/ui/layout/grid-intersections/grid-intersections.tsx",
    )
    const gridDeclarationsSrc = readRepoFile(
      "registry/shadcn/ui/layout/grid/grid-declarations.ts",
    )
    const navListSrc = readRepoFile(
      "registry/shadcn/ui/navigation/nav-list.tsx",
    )

    const stripImport = (src: string, name: string) =>
      src.replace(new RegExp(`\\b${name}\\b,?`, "g"), "")

    // Add a shadowed namespace parameter referencing GRID_DECORATION_MARKER — must NOT count as a real import.
    const shadowedGridIntersections = [
      'import * as gridNs from "@/components/ui/shadcn-extended/grid"',
      stripImport(gridIntersectionsSrc, "GRID_DECORATION_MARKER"),
      "function shadowedReader(gridNs: { GRID_DECORATION_MARKER: unknown }) { return gridNs.GRID_DECORATION_MARKER }",
      "void shadowedReader({ GRID_DECORATION_MARKER: null }); void gridNs;",
    ].join("\n")

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseWithOldProgram,
      sourceOverrides: new Map([
        [
          "registry/shadcn/ui/layout/grid-intersections/grid-intersections.tsx",
          shadowedGridIntersections,
        ],
        [
          "registry/shadcn/ui/layout/grid/grid-declarations.ts",
          stripImport(gridDeclarationsSrc, "GRID_DECORATION_MARKER"),
        ],
        [
          "registry/shadcn/ui/navigation/nav-list.tsx",
          stripImport(navListSrc, "NavPathContext"),
        ],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "unused-plumbing-export" &&
          diag.symbol === "GRID_DECORATION_MARKER",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "unused-plumbing-export" &&
          diag.symbol === "NavPathContext",
      ),
    ).toBe(true)
  }, 30_000)

  it("rejects style manifest CSS drift, undocumented public CSS tokens and data-* attributes (across const bindings, computed keys, satisfies/as, and hoisted JSX without parameter-shadow interference), and stale contract table entries", () => {
    const assembled = assembleRegistryObject()
    const adaptiveOverlayItem = assembled.items.find(
      (item) => item.name === "adaptive-overlay-css",
    )
    const patternsItem = assembled.items.find(
      (item) => item.name === "patterns",
    )
    expect(adaptiveOverlayItem).toBeDefined()
    expect(patternsItem).toBeDefined()

    const overlayCss = isPlainRecord(adaptiveOverlayItem?.css)
      ? adaptiveOverlayItem.css
      : {}
    const patternsCss = isPlainRecord(patternsItem?.css) ? patternsItem.css : {}
    const patternsLayer = isPlainRecord(patternsCss["@layer components"])
      ? patternsCss["@layer components"]
      : {}

    const driftedOverlayItem = {
      ...adaptiveOverlayItem!,
      css: {
        ...overlayCss,
        "[data-adaptive-deferred]": {
          "max-width": "90dvw",
          "max-height": "100dvh",
          overflow: "auto",
        },
      },
    }

    const driftedPatternsItem = {
      ...patternsItem!,
      css: {
        "@layer components": {
          ...patternsLayer,
          ":where(.pattern-grid-extra)": {
            "background-size": "var(--pattern-extra-size, 12px)",
          },
        },
      },
    }

    const sectionSrc = readRepoFile("registry/shadcn/ui/layout/section.tsx")
    const mutatedSectionSrc =
      sectionSrc.replace(
        '"data-slot": "section",',
        [
          '"data-slot": "section",',
          '["data-undocumented-computed" as const]: "on",',
          '[CONST_STATE_ATTR]: "active",',
        ].join("\n    "),
      ) +
      [
        "",
        'const CONST_STATE_ATTR = "data-undocumented-const" satisfies string',
        'const SHADOWED_ATTR = "data-never-used-shadowed"',
        "function helperWithShadow(SHADOWED_ATTR: string, el: HTMLElement) { el.setAttribute(SHADOWED_ATTR, '1') }",
        "void helperWithShadow",
        "void SHADOWED_ATTR",
        "",
      ].join("\n")

    const alertDrawerSrc = readRepoFile(
      "registry/shadcn/ui/overlays/alert-drawer.tsx",
    )
    const mutatedAlertDrawerSrc = `${alertDrawerSrc}\nconst hoistedNode = <div data-undocumented-hoisted="true" />\nvoid hoistedNode\n`

    const sectionDoc = readRepoFile("docs/components/section.mdx")
      .replace(
        "| `--section-rule-color`",
        "| `--section-ghost-token` | `none` | Stale token |\n| `--section-rule-color`",
      )
      .replace(
        "| `data-slot`",
        "| `data-section-ghost` | `Section` | Stale attribute |\n| `data-slot`",
      )

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseWithOldProgram,
      manifestOverrides: new Map<string, RegistryItemLike>([
        ["adaptive-overlay-css", driftedOverlayItem],
        ["patterns", driftedPatternsItem],
      ]),
      sourceOverrides: new Map([
        ["registry/shadcn/ui/layout/section.tsx", mutatedSectionSrc],
        ["registry/shadcn/ui/overlays/alert-drawer.tsx", mutatedAlertDrawerSrc],
      ]),
      mdxOverrides: new Map([["docs/components/section.mdx", sectionDoc]]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "style-css-drift" &&
          diag.message.includes("adaptive-overlay-css"),
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "style-css-drift" && diag.message.includes("patterns"),
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "undocumented-css-token" &&
          diag.symbol === "--pattern-extra-size",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "undocumented-data-attribute" &&
          diag.symbol === "data-undocumented-computed" &&
          diag.docPath === "docs/components/section.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "undocumented-data-attribute" &&
          diag.symbol === "data-undocumented-const" &&
          diag.docPath === "docs/components/section.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) => diag.symbol === "data-never-used-shadowed",
      ),
    ).toBe(false)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "undocumented-data-attribute" &&
          diag.symbol === "data-undocumented-hoisted" &&
          diag.docPath === "docs/components/alert-drawer.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "stale-css-token" &&
          diag.symbol === "--section-ghost-token" &&
          diag.docPath === "docs/components/section.mdx",
      ),
    ).toBe(true)
    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "stale-data-attribute" &&
          diag.symbol === "data-section-ghost" &&
          diag.docPath === "docs/components/section.mdx",
      ),
    ).toBe(true)
  }, 30_000)

  it("rejects undocumented style utility classes in prose even when the fenced Manual CSS mirror still contains them", () => {
    const stylesDoc = readRepoFile("docs/reference/styles.mdx")
    const missingProseClassDoc = stylesDoc.replace(
      "`.pattern-hatched`",
      "`.pattern-omitted`",
    )
    expect(missingProseClassDoc).not.toBe(stylesDoc)
    expect(missingProseClassDoc).toContain(":where(.pattern-hatched,")

    const result = validateReferenceCoverage({
      rootDir: ROOT_DIR,
      createProgram: reuseBaseProgram,
      mdxOverrides: new Map([
        ["docs/reference/styles.mdx", missingProseClassDoc],
      ]),
    })

    expect(
      result.diagnostics.some(
        (diag) =>
          diag.kind === "style-css-drift" &&
          diag.docPath === "docs/reference/styles.mdx" &&
          diag.symbol === ".pattern-hatched",
      ),
    ).toBe(true)
  }, 30_000)
})
