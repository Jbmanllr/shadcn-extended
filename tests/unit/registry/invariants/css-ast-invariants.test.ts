import fs from "node:fs"
import path from "node:path"
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import {
  isOverlayShellTagName,
  validateNoBaseUiDataSelectedVariant,
  validateNoMergePropsUndefinedKeys,
  validateNoOverlayShellDataSlotOverride,
  validateOverflowXAutoClearance,
  validateOverflowYAutoHorizontalClearance,
  validatePickerZoneNoInsetOverride,
  validateSingleInsetPaddingOwner,
  validateSplitSurfaceCssGovernance,
  validateVerticalSeparatorAlignment,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  extractCssRuleBlocks,
  hasHorizontalPadding,
  hasVerticalPadding,
} from "../../../../scripts/lib/css-invariants-ast.mjs"
import {
  validateManifestCssMirrorSync,
  validateRscBoundaryPurity,
} from "../../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

describe("CSS AST invariants, padding matcher, mergeProps guards, CSS block parser, and RSC boundaries", () => {
  it("evaluates canonical class branches across overflow-x, overflow-y, and vertical-separator without empty-arm drops, Cartesian misses, or 256-branch truncation", () => {
    // 1. overflow-x: empty ternary arm drops padding -> must be caught
    expect(
      validateOverflowXAutoClearance(
        `export const A = ({ b }: { b: boolean }) => <div className={cn("overflow-x-auto", b ? "p-2" : undefined)} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)

    // 2. overflow-x: Cartesian product across two conditional groups where every combination has padding -> must pass
    expect(
      validateOverflowXAutoClearance(
        `export const A = ({ a, b }: { a: boolean; b: boolean }) => <div className={cn(a ? "overflow-x-auto" : "overflow-hidden", b ? "p-1" : "p-2")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toEqual([])

    // 3. overflow-x: computed lexical property key for className in spread/object -> must be caught
    expect(
      validateOverflowXAutoClearance(
        `
          const CLS_KEY = "className" as const
          const props = { [CLS_KEY]: "overflow-x-auto" }
          export const A = () => <div {...props} />
        `,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)

    // 4. vertical-separator: falsy && branch lacks my-auto -> must be caught
    expect(
      validateVerticalSeparatorAlignment(
        `export const A = ({ ok }: { ok: boolean }) => <Separator orientation="vertical" className={cn("h-4", ok && "my-auto")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)

    // 5. vertical-separator: empty ternary arm lacks my-auto -> must be caught
    expect(
      validateVerticalSeparatorAlignment(
        `export const A = ({ ok }: { ok: boolean }) => <Separator orientation="vertical" className={cn("h-4", ok ? "my-auto" : undefined)} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)

    // 6. vertical-separator: Cartesian product where every arm is centered -> must pass
    expect(
      validateVerticalSeparatorAlignment(
        `export const A = ({ a, b }: { a: boolean; b: boolean }) => <Separator orientation="vertical" className={cn(a ? "h-4" : "h-5", b ? "my-auto" : "data-vertical:self-center")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toEqual([])

    // 7. vertical-separator: lexical const orientation and JSX spread props
    expect(
      validateVerticalSeparatorAlignment(
        `
          const ORI_H = "horizontal" as const
          const ORI_V = "vertical" as const
          const K_ORI = "orientation" as const
          const K_CLS = "className" as const
          const badSpread = { [K_ORI]: ORI_V, [K_CLS]: "h-4" }
          export const Safe = () => <Separator orientation={ORI_H} className="h-4" />
          export const Bad = () => <Separator {...badSpread} />
          export function Shadowed(badSpread: Record<string, unknown>) {
            return <Separator {...badSpread} />
          }
        `,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)

    // 8. >256 conditional branches (2^10 = 1024): deduplication by relevant signature prevents truncation from missing the bad late branch
    const manyFlags = Array.from(
      { length: 9 },
      (_, i) => `(f${i} ? "text-xs" : "text-sm")`,
    ).join(", ")
    const largeBranchSource = `
      export const Big = () => (
        <div className={cn(${manyFlags}, cond ? "overflow-y-auto" : "overflow-hidden")} />
      )
    `
    expect(
      validateOverflowYAutoHorizontalClearance(
        largeBranchSource,
        "registry/shadcn/ui/navigation/sample.tsx",
      ),
    ).toHaveLength(1)
  })

  it("evaluates padding tokens accurately for zero arbitrary values and 1px Tailwind px keywords", () => {
    expect(hasHorizontalPadding("p-[0px]")).toBe(false)
    expect(hasVerticalPadding("p-[0px]")).toBe(false)
    expect(hasHorizontalPadding("px-[0]")).toBe(false)
    expect(hasVerticalPadding("py-[0rem]")).toBe(false)
    expect(hasHorizontalPadding("p-[0.0em]")).toBe(false)
    expect(hasVerticalPadding("p-[0%]")).toBe(false)
    expect(hasHorizontalPadding("p-[length:0px]")).toBe(false)

    expect(hasHorizontalPadding("p-px")).toBe(true)
    expect(hasVerticalPadding("p-px")).toBe(true)
    expect(hasHorizontalPadding("px-px")).toBe(true)
    expect(hasVerticalPadding("py-px")).toBe(true)
    expect(hasHorizontalPadding("pl-px pr-px")).toBe(true)
    expect(hasVerticalPadding("pt-px pb-px")).toBe(true)
    expect(hasHorizontalPadding("p-[2px]")).toBe(true)
    expect(hasVerticalPadding("py-[0.25rem]")).toBe(true)
    expect(hasHorizontalPadding("px-[var(--pad-x)]")).toBe(true)
    expect(hasVerticalPadding("py-[calc(1rem+2px)]")).toBe(true)
  })

  it("resolves lexical computed property keys in spread objects across data-slot, data-selected, and picker-zone validators with shadowing and cross-function isolation", () => {
    const slotSource = `
      const K = "data-slot" as const
      const p = { [K]: "bad" }
      const HOISTED = <DrawerContent {...p} />
      export function Bad() {
        return <>{HOISTED}<SheetContent {...p} /></>
      }
      export function Shadowed(p: Record<string, unknown>) {
        return <DrawerContent {...p} />
      }
      export function Isolated() {
        const local = { id: "ok" }
        return <DrawerContent {...local} />
      }
    `
    expect(
      validateNoOverlayShellDataSlotOverride(
        slotSource,
        "registry/shadcn/ui/overlays/sample.tsx",
      ),
    ).toHaveLength(2)

    const pickerSource = `
      const ZK = "data-picker-zone" as const
      const CK = "className" as const
      const p = { [ZK]: "footer", [CK]: "pb-[env(safe-area-inset-bottom)]" }
      export function Bad() {
        return <div {...p} />
      }
      export function Shadowed(p: Record<string, unknown>) {
        return <div {...p} />
      }
      export function Isolated() {
        const local = { id: "ok" }
        return <div {...local} />
      }
    `
    expect(
      validatePickerZoneNoInsetOverride(
        pickerSource,
        "registry/shadcn/ui/pickers/shared/sample.tsx",
      ),
    ).toHaveLength(1)

    const dataSelectedSource = `
      const CK = "className" as const
      const p = { [CK]: "data-selected:bg-accent" }
      export const Bad = () => <div {...p} />
    `
    expect(
      validateNoBaseUiDataSelectedVariant(
        dataSelectedSource,
        "registry/shadcn/ui/pickers/shared/sample.tsx",
      ),
    ).toHaveLength(1)
  })

  it("catches aliased mergeProps imports, unconditional spread assignments, and unguarded conditional/logical branches while allowing guarded branches", () => {
    const badAlias = `
      import { mergeProps as mp, mergePropsN as mpn } from "@base-ui/react/merge-props"
      export function A(href?: string, style?: React.CSSProperties) {
        return [mp({}, { href }), mpn([{}, { style }])]
      }
    `
    expect(
      validateNoMergePropsUndefinedKeys(
        badAlias,
        "registry/shadcn/ui/overlays/sample.tsx",
      ),
    ).toHaveLength(2)

    const badSpreadAndBranches = `
      import { mergeProps } from "@base-ui/react/merge-props"
      export function A(
        open: boolean,
        href?: string,
        style?: React.CSSProperties,
        fallback?: Record<string, unknown>,
      ) {
        const extra = { style }
        return [
          mergeProps({}, { ...extra }),
          mergeProps({}, open ? { href } : {}),
          mergeProps({}, open && { style }),
          mergeProps({}, fallback || { href }),
          mergeProps({}, fallback ?? { style }),
        ]
      }
    `
    expect(
      validateNoMergePropsUndefinedKeys(
        badSpreadAndBranches,
        "registry/shadcn/ui/overlays/sample.tsx",
      ),
    ).toHaveLength(5)

    const safeGuarded = `
      import { mergeProps as mp } from "@base-ui/react/merge-props"
      export function A(href?: string, style?: React.CSSProperties) {
        return [
          mp({}, { ...(href !== undefined ? { href } : {}) }),
          mp({}, style !== undefined ? { style } : {}),
          mp({}, href != null && { href }),
          mp({}, style === undefined ? {} : { style }),
          mp({}, style ? { style } : {}),
        ]
      }
    `
    expect(
      validateNoMergePropsUndefinedKeys(
        safeGuarded,
        "registry/shadcn/ui/overlays/sample.tsx",
      ),
    ).toEqual([])
  })

  it("preserves immediately adjacent CSS rule preludes and at-rules in extractCssRuleBlocks", () => {
    expect(extractCssRuleBlocks(".a{color:red}.b{color:blue}")).toEqual([
      { prelude: ".a", directDecls: "color:red", atRules: [] },
      { prelude: ".b", directDecls: "color:blue", atRules: [] },
    ])

    expect(extractCssRuleBlocks(".a{}.b{}")).toEqual([
      { prelude: ".a", directDecls: "", atRules: [] },
      { prelude: ".b", directDecls: "", atRules: [] },
    ])

    expect(
      extractCssRuleBlocks(
        "@media (min-width:1px){.a{color:red}}.b{color:blue}",
      ),
    ).toEqual([
      {
        prelude: ".a",
        directDecls: "color:red",
        atRules: ["@media (min-width: 1px)"],
      },
      { prelude: ".b", directDecls: "color:blue", atRules: [] },
    ])
  })

  it("rejects client-only react-dom useFormState without 'use client' (named and aliased imports)", () => {
    const namedErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/bad-rsc.ts",
        source: `import { useFormState } from "react-dom"\nexport const x = useFormState\n`,
      },
    ])
    expect(namedErrors).toHaveLength(1)
    expect(namedErrors[0]).toContain("[rsc-boundary-purity]")
    expect(namedErrors[0]).toContain("useFormState")

    const aliasedErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/bad-rsc-alias.ts",
        source: `import { useFormState as useAction } from "react-dom"\nexport const x = useAction\n`,
      },
    ])
    expect(aliasedErrors).toHaveLength(1)
    expect(aliasedErrors[0]).toContain("useFormState")

    expect(
      validateRscBoundaryPurity([
        {
          relPath: "registry/core/hooks/use-ok-rsc.ts",
          source: `"use client"\nimport { useFormState } from "react-dom"\nexport const x = useFormState\n`,
        },
      ]),
    ).toEqual([])
  })

  it("removes the ineffective !apps/docs/src/playgrounds/** negation from root eslint.config.js", () => {
    const rootEslintConfig = fs.readFileSync(
      path.join(ROOT_DIR, "eslint.config.js"),
      "utf8",
    )
    expect(rootEslintConfig).not.toContain("!apps/docs/src/playgrounds/**")
    expect(rootEslintConfig).not.toContain(
      "apps/docs/src/playgrounds/**/*.{ts,tsx}",
    )
  })

  it(
    "applies active @shadcn/lint rules to apps/docs/src/playgrounds/*.tsx via apps/docs/eslint.config.js",
    { timeout: 15_000 },
    async () => {
      const docsDir = path.join(ROOT_DIR, "apps", "docs")
      const playgroundFile = path.join(
        docsDir,
        "src",
        "playgrounds",
        "time-pickers-playground.tsx",
      )
      const eslint = new ESLint({ cwd: docsDir })
      const config = (await eslint.calculateConfigForFile(playgroundFile)) as {
        readonly rules?: Readonly<Record<string, unknown>>
      }
      expect(config.rules).toBeDefined()
      for (const ruleName of [
        "shadcn/no-raw-colors",
        "shadcn/no-unknown-classes",
        "shadcn/no-arbitrary-values",
        "shadcn/no-inline-styles",
        "shadcn/require-static-classes",
        "shadcn/no-restyle",
      ]) {
        expect(
          config.rules?.[ruleName],
          `Missing active ${ruleName} rule on ${playgroundFile}`,
        ).toBeDefined()
      }

      const [lintResult] = await eslint.lintFiles([playgroundFile])
      expect(
        lintResult?.errorCount ?? 0,
        JSON.stringify(lintResult?.messages ?? []),
      ).toBe(0)
    },
  )

  it("enforces distributed split-surface manifest CSS sync across all 5 base-* styles with fail-fast negative controls", () => {
    const readJson = (relPath: string) =>
      JSON.parse(
        fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"),
      ) as Record<string, unknown>
    const readText = (relPath: string) =>
      fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")

    const drawerManifest = readJson(
      "registry/shadcn/ui/foundation/surfaces/drawer-surface.manifest.json",
    )
    const sheetManifest = readJson(
      "registry/shadcn/ui/foundation/surfaces/sheet-surface.manifest.json",
    )
    const dialogManifest = readJson(
      "registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
    )
    const alertDrawerManifest = readJson(
      "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
    )
    const popoverManifest = readJson(
      "registry/shadcn/ui/foundation/surfaces/popover-surface.manifest.json",
    )
    const sheetSource = readText(
      "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
    )
    const dialogSource = readText(
      "registry/shadcn/ui/foundation/surfaces/dialog-surface.tsx",
    )
    const indexCssSource = readText("src/index.css")
    const docsAppCssSource = readText("apps/docs/src/app.css")

    // Positive control: live split surface manifests pass full governance + stylesheet mirror sync
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource,
        dialogSource,
        indexCssSource,
      }),
    ).toEqual([])

    const surfaceManifestEntries = [
      {
        relPath:
          "registry/shadcn/ui/foundation/surfaces/drawer-surface.manifest.json",
        item: drawerManifest,
      },
      {
        relPath:
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.manifest.json",
        item: sheetManifest,
      },
      {
        relPath:
          "registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
        item: dialogManifest,
      },
      {
        relPath:
          "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
        item: alertDrawerManifest,
      },
      {
        relPath:
          "registry/shadcn/ui/foundation/surfaces/popover-surface.manifest.json",
        item: popoverManifest,
      },
    ]
    expect(
      validateManifestCssMirrorSync(surfaceManifestEntries, indexCssSource),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(surfaceManifestEntries, docsAppCssSource, {
        indexCssPath: "apps/docs/src/app.css",
      }),
    ).toEqual([])

    // Verify all 5 base-* style files exist and carry stock overlay slots paired with our functional CSS
    for (const styleName of ["nova", "vega", "maia", "lyra", "mira"]) {
      const styleCss = readText(`apps/docs/src/styles/style-${styleName}.css`)
      expect(styleCss).toContain(".cn-drawer-popup")
      expect(styleCss).toContain(".cn-sheet-overlay")
      expect(styleCss).toContain(".cn-dialog-overlay")
      expect(styleCss).toContain(".cn-alert-dialog-overlay")
    }

    // Negative control 1: missing manifest fails loudly (fail-fast, never vacuous)
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest: undefined,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource,
        dialogSource,
        indexCssSource,
      }).some((e) => e.includes("Missing required surface manifest")),
    ).toBe(true)

    // Negative control 2: drawer-surface missing Chromium #12665 transition-property fix
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest: { ...drawerManifest, css: {} },
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource,
        dialogSource,
        indexCssSource,
      }).some((e) => e.includes("#12665")),
    ).toBe(true)

    // Negative control 3: sheet-surface using adjacent '+' combinator & missing coarse close target
    const badSheetManifest = {
      ...sheetManifest,
      css: {
        '[data-slot="sheet-overlay"]:has(+ [data-slot="sheet-content"][data-non-modal])':
          { display: "none" },
      },
    }
    const sheetErrors = validateSplitSurfaceCssGovernance({
      drawerManifest,
      sheetManifest: badSheetManifest,
      dialogManifest,
      alertDrawerManifest,
      sheetSource,
      dialogSource,
      indexCssSource,
    })
    expect(sheetErrors.some((e) => e.includes("adjacent sibling '+'"))).toBe(
      true,
    )
    expect(sheetErrors.some((e) => e.includes("any-pointer: coarse"))).toBe(
      true,
    )

    // Negative control 4: dialog-surface missing reduced-motion dialog-overlay + missing :has(~)
    const dialogErrors = validateSplitSurfaceCssGovernance({
      drawerManifest,
      sheetManifest,
      dialogManifest: { ...dialogManifest, css: {} },
      alertDrawerManifest,
      sheetSource,
      dialogSource,
      indexCssSource,
    })
    expect(dialogErrors.some((e) => e.includes("dialog-overlay"))).toBe(true)
    expect(
      dialogErrors.some((e) => e.includes("prefers-reduced-motion: reduce")),
    ).toBe(true)

    // Negative control 5: alert-drawer-surface missing reduced-motion alert-dialog-overlay
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest: { ...alertDrawerManifest, css: {} },
        sheetSource,
        dialogSource,
        indexCssSource,
      }).some((e) => e.includes("alert-dialog-overlay")),
    ).toBe(true)

    // Negative control 6: raw @base-ui/react/dialog Popup in sheet-surface.tsx or dialog-surface.tsx
    const rawDialogFork = `
      import { Dialog } from "@base-ui/react/dialog"
      export const Bad = () => <Dialog.Popup />
    `
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource: rawDialogFork,
        dialogSource: rawDialogFork,
        indexCssSource,
      }).filter((e) => e.includes("must not render raw @base-ui/react/dialog")),
    ).toHaveLength(2)

    // Negative control 7: root src/index.css missing non-modal :has(~) rules or undefined
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource,
        dialogSource,
        indexCssSource: "/* empty */",
      }).some((e) => e.includes("must mirror both non-modal Sheet and Dialog")),
    ).toBe(true)
    expect(
      validateSplitSurfaceCssGovernance({
        drawerManifest,
        sheetManifest,
        dialogManifest,
        alertDrawerManifest,
        sheetSource,
        dialogSource,
        indexCssSource: undefined,
      }).some((e) => e.includes("Missing required stylesheet")),
    ).toBe(true)
  })

  it("enforces validateSingleInsetPaddingOwner across split surface shells with anti-vacuous negative controls", () => {
    // Tag matcher recognizes split surface shells
    expect(isOverlayShellTagName("DrawerSurfaceContent")).toBe(true)
    expect(isOverlayShellTagName("SheetSurfaceContent")).toBe(true)
    expect(isOverlayShellTagName("DialogSurfaceContent")).toBe(true)
    expect(isOverlayShellTagName("AlertDrawerSurfaceContent")).toBe(true)

    // Negative controls: removing the picker inset CSS token from each split surface fails loudly
    expect(
      validateSingleInsetPaddingOwner(
        `export function DrawerSurfaceContent() { return <div className="pb-4" /> }`,
        "registry/shadcn/ui/foundation/surfaces/drawer-surface.tsx",
      ),
    ).toHaveLength(1)
    expect(
      validateSingleInsetPaddingOwner(
        `export function SheetSurfaceContent() { return <div className="pb-4" /> }`,
        "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
      ),
    ).toHaveLength(1)
    expect(
      validateSingleInsetPaddingOwner(
        `export function AlertDrawerSurfaceContent() { return <div className="pb-4" /> }`,
        "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.tsx",
      ),
    ).toHaveLength(1)

    // Negative control: forbidden pb-0 in innerClassName on split surface wrapping ResponsivePickerFrame
    expect(
      validateSingleInsetPaddingOwner(
        `export const Bad = () => <DrawerSurfaceContent innerClassName="pb-0"><ResponsivePickerFrame /></DrawerSurfaceContent>`,
        "registry/shadcn/ui/pickers/sample.tsx",
      ),
    ).toHaveLength(1)
  })

  it(
    "enforces scoped ESLint gap-[inherit] allowlist on sheet-surface.tsx and rejects it on sibling surfaces and unallowed arbitrary values",
    { timeout: 15_000 },
    async () => {
      const eslint = new ESLint({ cwd: ROOT_DIR })
      const sheetFilePath = path.join(
        ROOT_DIR,
        "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
      )
      const drawerFilePath = path.join(
        ROOT_DIR,
        "registry/shadcn/ui/foundation/surfaces/drawer-surface.tsx",
      )

      const [allowedResult] = await eslint.lintText(
        `export function Ok() { return <div className="[:where(&)]:gap-[inherit]" /> }\n`,
        { filePath: sheetFilePath },
      )
      expect(
        allowedResult?.messages.filter(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toEqual([])

      const [rejectedSiblingResult] = await eslint.lintText(
        `export function BadSibling() { return <div className="[:where(&)]:gap-[inherit]" /> }\n`,
        { filePath: drawerFilePath },
      )
      expect(
        rejectedSiblingResult?.messages.some(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toBe(true)

      const [rejectedArbitraryResult] = await eslint.lintText(
        `export function BadArbitrary() { return <div className="gap-[13px]" /> }\n`,
        { filePath: sheetFilePath },
      )
      expect(
        rejectedArbitraryResult?.messages.some(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toBe(true)
    },
  )
})
