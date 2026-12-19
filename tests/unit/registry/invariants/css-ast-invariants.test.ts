import fs from "node:fs"
import path from "node:path"
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

import { loadOverlayManifests } from "../../../setup/registry-test-helpers"

import { collectAdr0012BarIndicatorFiles } from "../../../../scripts/lib/invariants/css-invariants.mjs"
import { extractCssRuleBlocks } from "../../../../scripts/lib/css-syntax.mjs"
import { validateRscBoundaryPurity } from "../../../../scripts/lib/invariants/governance-invariants.mjs"
import {
  validateManifestCssMirrorSync,
  validateSplitSurfaceCssGovernance,
} from "../../../../scripts/lib/invariants/manifest-css-governance.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "../../../../scripts/lib/invariants/source-inspection.mjs"
import {
  parseSourceFile,
  ROOT_DIR,
} from "../../../../scripts/lib/registry-scan.mjs"

describe("CSS AST invariants, padding matcher, mergeProps guards, CSS block parser, and RSC boundaries", () => {
  it("reports both axes while keeping clearance requirements and documented reasons independent", () => {
    const file = "registry/shadcn/ui/navigation/sample.tsx"
    const panel = '<section className="overflow-x-auto overflow-y-scroll" />'
    expect(inspectRegistrySourceFile(panel, file).errors).toEqual([
      expect.stringContaining(
        '[overflow-y-auto-horizontal-clearance] "overflow-y-scroll"',
      ),
      expect.stringContaining('[overflow-x-auto-clearance] "overflow-x-auto"'),
    ])
    expect(
      inspectRegistrySourceFile(
        `// overflow-y-auto: parent padding\n${panel}`,
        file,
      ).errors,
    ).toEqual([expect.stringContaining("[overflow-x-auto-clearance]")])
    expect(
      inspectRegistrySourceFile(
        `// overflow-x-auto: parent padding\n${panel}`,
        file,
      ).errors,
    ).toEqual([
      expect.stringContaining("[overflow-y-auto-horizontal-clearance]"),
    ])
    expect(
      inspectRegistrySourceFile(
        '<div className="overflow-y-scroll overflow-x-auto px-2" />',
        file,
      ).errors,
    ).toEqual([
      expect.stringContaining('"overflow-x-auto" without vertical padding'),
    ])
  })

  it("checks each standalone cn argument against its own documented axes and shared padding", () => {
    const file = "registry/shadcn/ui/navigation/sample.tsx"
    const classes = `export const strip = cn(
      "overflow-x-auto",
      "overflow-y-scroll",
      "py-2",
    )`
    expect(inspectRegistrySourceFile(classes, file).errors).toEqual([
      expect.stringContaining(
        `"overflow-y-scroll" without horizontal padding (px-* / p-*) in ${file}:3`,
      ),
      expect.stringContaining(
        `"overflow-x-auto" without horizontal padding (px-* / p-*) in ${file}:2`,
      ),
    ])
    expect(
      inspectRegistrySourceFile(
        `export const strip = cn(
      // overflow-x-auto: parent padding
      "overflow-x-auto",
      // overflow-y-auto: parent padding
      "overflow-y-scroll",
    )`,
        file,
      ).errors,
    ).toEqual([])
  })

  it("keeps an unconditional axis independent of conditionals on the other axis", () => {
    const classes = `<div className={cn(
      b && "md:overflow-x-scroll",
      a ? "overflow-x-auto overflow-y-auto" : "overflow-x-auto",
    )} />`
    expect(
      inspectRegistrySourceFile(
        classes,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toEqual([
      expect.stringContaining(
        '[overflow-y-auto-horizontal-clearance] "overflow-y-auto"',
      ),
      expect.stringContaining('[overflow-x-auto-clearance] "overflow-x-auto"'),
    ])
  })

  it("evaluates canonical class branches across overflow-x, overflow-y, and vertical-separator without empty-arm drops, Cartesian misses, or 256-branch truncation", () => {
    // 1. overflow-x: empty ternary arm drops padding -> must be caught
    expect(
      inspectRegistrySourceFile(
        `export const A = ({ b }: { b: boolean }) => <div className={cn("overflow-x-auto", b ? "p-2" : undefined)} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toHaveLength(1)

    // 2. overflow-x: Cartesian product across two conditional groups where every combination has padding -> must pass
    expect(
      inspectRegistrySourceFile(
        `export const A = ({ a, b }: { a: boolean; b: boolean }) => <div className={cn(a ? "overflow-x-auto" : "overflow-hidden", b ? "p-1" : "p-2")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toEqual([])

    // 3. overflow-x: computed lexical property key for className in spread/object -> must be caught
    expect(
      inspectRegistrySourceFile(
        `
          const CLS_KEY = "className" as const
          const props = { [CLS_KEY]: "overflow-x-auto" }
          export const A = () => <div {...props} />
        `,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toHaveLength(1)

    // 4. vertical-separator: falsy && branch lacks my-auto -> must be caught
    expect(
      inspectRegistrySourceFile(
        `export const A = ({ ok }: { ok: boolean }) => <Separator orientation="vertical" className={cn("h-4", ok && "my-auto")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toHaveLength(1)

    // 5. vertical-separator: empty ternary arm lacks my-auto -> must be caught
    expect(
      inspectRegistrySourceFile(
        `export const A = ({ ok }: { ok: boolean }) => <Separator orientation="vertical" className={cn("h-4", ok ? "my-auto" : undefined)} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toHaveLength(1)

    // 6. vertical-separator: Cartesian product where every arm is centered -> must pass
    expect(
      inspectRegistrySourceFile(
        `export const A = ({ a, b }: { a: boolean; b: boolean }) => <Separator orientation="vertical" className={cn(a ? "h-4" : "h-5", b ? "my-auto" : "data-vertical:self-center")} />`,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toEqual([])

    // 7. vertical-separator: lexical const orientation and JSX spread props
    expect(
      inspectRegistrySourceFile(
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
      ).errors,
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
      inspectRegistrySourceFile(
        largeBranchSource,
        "registry/shadcn/ui/navigation/sample.tsx",
      ).errors,
    ).toHaveLength(1)
  })

  it("evaluates padding tokens accurately for zero arbitrary values and 1px Tailwind px keywords", () => {
    const file = "registry/shadcn/ui/navigation/sample.tsx"
    const hasHoriz = (token: string) =>
      inspectRegistrySourceFile(
        `<div className="overflow-y-auto ${token}" />`,
        file,
      ).errors.length === 0
    const hasVert = (token: string) =>
      inspectRegistrySourceFile(
        `<div className="overflow-x-auto px-2 ${token}" />`,
        file,
      ).errors.length === 0

    expect(hasHoriz("p-[0px]")).toBe(false)
    expect(hasVert("p-[0px]")).toBe(false)
    expect(hasHoriz("px-[0]")).toBe(false)
    expect(hasVert("py-[0rem]")).toBe(false)
    expect(hasHoriz("p-[0.0em]")).toBe(false)
    expect(hasVert("p-[0%]")).toBe(false)
    expect(hasHoriz("p-[length:0px]")).toBe(false)

    expect(hasHoriz("p-px")).toBe(true)
    expect(hasVert("p-px")).toBe(true)
    expect(hasHoriz("px-px")).toBe(true)
    expect(hasVert("py-px")).toBe(true)
    expect(hasHoriz("pl-px pr-px")).toBe(true)
    expect(hasVert("pt-px pb-px")).toBe(true)
    expect(hasHoriz("p-[2px]")).toBe(true)
    expect(hasVert("py-[0.25rem]")).toBe(true)
    expect(hasHoriz("px-[var(--pad-x)]")).toBe(true)
    expect(hasVert("py-[calc(1rem+2px)]")).toBe(true)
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
      inspectRegistrySourceFile(
        slotSource,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors,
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
      inspectRegistrySourceFile(
        pickerSource,
        "registry/shadcn/ui/pickers/shared/sample.tsx",
      ).errors,
    ).toHaveLength(1)

    const dataSelectedSource = `
      const CK = "className" as const
      const p = { [CK]: "data-selected:bg-accent" }
      export const Bad = () => <div {...p} />
    `
    expect(
      inspectRegistrySourceFile(
        dataSelectedSource,
        "registry/shadcn/ui/pickers/shared/sample.tsx",
      ).errors,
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
      inspectRegistrySourceFile(
        badAlias,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors,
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
      inspectRegistrySourceFile(
        badSpreadAndBranches,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors,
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
      inspectRegistrySourceFile(
        safeGuarded,
        "registry/shadcn/ui/overlays/sample.tsx",
      ).errors,
    ).toEqual([])
  })

  it("keeps nested selector text and declarations out of the parent rule", () => {
    expect(
      extractCssRuleBlocks(
        String.raw`.host{color:red;& .x\{ {color:blue}display:block}`,
      ),
    ).toEqual([
      { prelude: ".host", directDecls: "color:red;display:block", atRules: [] },
    ])
  })

  it("keeps direction selectors intact when checking scoped manifest rules", () => {
    expect(
      extractCssRuleBlocks(
        "@layer components{@scope (.mark:dir(rtl)){:where(:scope){color:red}}}",
      ),
    ).toEqual([
      {
        prelude: ":where(:scope)",
        directDecls: "color:red",
        atRules: ["@layer components", "@scope (.mark:dir(rtl))"],
      },
    ])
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

  it("applies the same hook, TypeScript, button and script checks in each workspace", async () => {
    const docsDir = path.join(ROOT_DIR, "apps", "docs")
    // Pin the root config here. Normal per-file lookup finds the nearer docs config.
    const root = new ESLint({
      cwd: ROOT_DIR,
      overrideConfigFile: path.join(ROOT_DIR, "eslint.config.js"),
    })
    const docs = new ESLint({ cwd: docsDir })
    const playground = path.join(docsDir, "src/playgrounds/example.tsx")
    expect(await root.isPathIgnored(playground)).toBe(true)
    expect(await docs.isPathIgnored(playground)).toBe(false)

    for (const [eslint, filePath] of [
      [root, "registry/shadcn/examples/example.tsx"],
      [docs, playground],
    ] as const) {
      const [component] = await eslint.lintText(
        "export function Example({ active }: Props) { const extra = 1; if (active) useState(0); return <Button render={<a />} /> }",
        { filePath },
      )
      const errors = component.messages.filter(
        (message) => message.severity === 2,
      )
      expect(errors.map((message) => message.ruleId)).toEqual(
        expect.arrayContaining([
          "@typescript-eslint/no-unused-vars",
          "react-hooks/rules-of-hooks",
          "no-restricted-syntax",
        ]),
      )
      const [script] = await eslint.lintText(
        "try { process.exit(1) } finally { cleanup() }",
        { filePath: "scripts/example.mjs" },
      )
      expect(script.messages).toContainEqual(
        expect.objectContaining({
          severity: 2,
          ruleId: "no-restricted-syntax",
        }),
      )
      const [tsScript] = await eslint.lintText(
        "export function run(cleanup: () => void) { try { process.exit(1) } finally { cleanup() } }",
        { filePath: "scripts/quality/sample.ts" },
      )
      expect(tsScript.messages).toContainEqual(
        expect.objectContaining({
          severity: 2,
          ruleId: "no-restricted-syntax",
        }),
      )
    }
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
        "time-pickers",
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

  it("keeps overlay manifest CSS in sync with both stylesheets", () => {
    const readText = (relPath: string) =>
      fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")

    const {
      adaptiveOverlayCssManifest,
      drawerKeyboardShellManifest,
      alertDrawerOverlayManifest,
      entries: overlayManifestEntries,
    } = loadOverlayManifests()
    const indexCssSource = readText("src/index.css")
    const docsAppCssSource = readText("apps/docs/src/app.css")

    const allGovernanceInputs = {
      adaptiveOverlayCssManifest,
      drawerKeyboardShellManifest,
      alertDrawerOverlayManifest,
      indexCssSource,
    }

    // Positive control: live overlay manifests pass full governance + stylesheet mirror sync
    expect(validateSplitSurfaceCssGovernance(allGovernanceInputs)).toEqual([])

    expect(
      validateManifestCssMirrorSync(overlayManifestEntries, indexCssSource),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(overlayManifestEntries, docsAppCssSource, {
        indexCssPath: "apps/docs/src/app.css",
      }),
    ).toEqual([])

    // Negative control 1: drawer-keyboard-shell missing Chromium #12665 and adaptive-overlay-css missing shared overlay rules
    const keyboardShellErrors = validateSplitSurfaceCssGovernance({
      ...allGovernanceInputs,
      adaptiveOverlayCssManifest: {
        ...adaptiveOverlayCssManifest,
        css: {},
      },
      drawerKeyboardShellManifest: {
        ...drawerKeyboardShellManifest,
        css: {},
      },
    })
    expect(keyboardShellErrors.some((e) => e.includes("#12665"))).toBe(true)
    expect(keyboardShellErrors.some((e) => e.includes("dialog-overlay"))).toBe(
      true,
    )
    expect(keyboardShellErrors.some((e) => e.includes("sheet-overlay"))).toBe(
      true,
    )
    expect(keyboardShellErrors.some((e) => e.includes("dialog-close"))).toBe(
      true,
    )
    expect(keyboardShellErrors.some((e) => e.includes("sheet-close"))).toBe(
      true,
    )
    expect(
      keyboardShellErrors.some((e) =>
        e.includes("prefers-reduced-motion: reduce"),
      ),
    ).toBe(true)

    // Negative control 2: adaptive-overlay-css using adjacent '+' combinator fails loudly
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        adaptiveOverlayCssManifest: {
          ...adaptiveOverlayCssManifest,
          css: {
            '[data-slot="dialog-overlay"]:has(+ [data-slot="dialog-content"][data-non-modal])':
              { display: "none" },
          },
        },
      }).some((e) => e.includes("adjacent sibling '+'")),
    ).toBe(true)

    // Negative control 3: alert-drawer missing reduced-motion alert-dialog-overlay
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        alertDrawerOverlayManifest: { ...alertDrawerOverlayManifest, css: {} },
      }).some((e) => e.includes("alert-dialog-overlay")),
    ).toBe(true)

    // Negative control 4: root src/index.css missing non-modal :has(~) rules or undefined
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        indexCssSource: "/* empty */",
      }).some((e) => e.includes("must mirror both non-modal Sheet and Dialog")),
    ).toBe(true)
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        indexCssSource: undefined,
      }).some((e) => e.includes("Missing required stylesheet")),
    ).toBe(true)

    // Negative control 5: removing [data-adaptive-swapped] from adaptive-overlay-css, or duplicating it / dropping drawer-keyboard-shell in alert-drawer, fails loudly
    const stripAdaptiveSwapped = (manifest: Record<string, unknown>) => {
      const css = (manifest.css ?? {}) as Record<string, unknown>
      const filtered = Object.fromEntries(
        Object.entries(css).filter(
          ([selector]) => !selector.includes("data-adaptive-swapped"),
        ),
      )
      return { ...manifest, css: filtered }
    }
    const adaptiveSwapErrors = validateSplitSurfaceCssGovernance({
      ...allGovernanceInputs,
      adaptiveOverlayCssManifest: stripAdaptiveSwapped(
        adaptiveOverlayCssManifest,
      ),
    })
    expect(
      adaptiveSwapErrors.some((e) => e.includes("[data-adaptive-swapped]")),
      "Expected adaptiveOverlayCssManifest missing [data-adaptive-swapped] to fail",
    ).toBe(true)

    const alertDuplicateSwapErrors = validateSplitSurfaceCssGovernance({
      ...allGovernanceInputs,
      alertDrawerOverlayManifest: {
        ...alertDrawerOverlayManifest,
        css: {
          ...(alertDrawerOverlayManifest.css as Record<string, unknown>),
          "[data-adaptive-swapped][data-open], [data-adaptive-swapped][data-starting-style]":
            {
              animation: "none",
              "animation-duration": "0s",
              "transition-duration": "0s",
            },
        },
      },
    })
    expect(
      alertDuplicateSwapErrors.some(
        (e) => /duplicate/i.test(e) && e.includes("[data-adaptive-swapped]"),
      ),
      "Expected alertDrawerOverlayManifest duplicating [data-adaptive-swapped] to fail",
    ).toBe(true)

    const alertMissingShellErrors = validateSplitSurfaceCssGovernance({
      ...allGovernanceInputs,
      alertDrawerOverlayManifest: {
        ...alertDrawerOverlayManifest,
        registryDependencies: ["button", "drawer"],
      },
    })
    expect(
      alertMissingShellErrors.some((e) => e.includes("drawer-keyboard-shell")),
      "Expected alertDrawerOverlayManifest omitting drawer-keyboard-shell to fail",
    ).toBe(true)

    // Negative control 6: missing adaptive-overlay-css, drawer-keyboard-shell, or alert-drawer manifest fails loudly
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        adaptiveOverlayCssManifest: undefined,
      }).some((e) => e.includes("adaptive-overlay-css.manifest.json")),
    ).toBe(true)
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        drawerKeyboardShellManifest: undefined,
      }).some((e) => e.includes("drawer-keyboard-shell.manifest.json")),
    ).toBe(true)
    expect(
      validateSplitSurfaceCssGovernance({
        ...allGovernanceInputs,
        alertDrawerOverlayManifest: undefined,
      }).some((e) => e.includes("alert-drawer.manifest.json")),
    ).toBe(true)
  })

  it("recognizes kept overlay & picker shell tags while excluding NavbarContent and retired Adaptive*/Responsive*/Systheme* tags", () => {
    const file = "registry/shadcn/ui/overlays/sample.tsx"
    for (const tag of [
      "DrawerKeyboardShell",
      "AlertDrawerContent",
      "FacetedFilterContent",
      "TimePickerContent",
      "TimeRangePickerContent",
      "DateTimePickerContent",
      "TemporalPickerContent",
      "DatePickerContent",
      "DateRangePickerContent",
    ]) {
      expect(
        inspectRegistrySourceFile(
          `export const S = <${tag} data-slot="custom" />`,
          file,
        ).errors,
        `Expected ${tag} to match`,
      ).toEqual([
        expect.stringContaining("[no-overlay-shell-data-slot-override]"),
      ])
    }
    for (const excluded of [
      "NavbarContent",
      "PickerShell",
      "PickerShellContent",
      "AdaptiveFiltersContent",
      "AdaptiveComboboxContent",
      "ResponsiveDrawerContentShell",
      "ResponsiveSheetContentShell",
      "SysthemeFiltersContent",
      "SysthemeComboboxContent",
    ]) {
      expect(
        inspectRegistrySourceFile(
          `export const S = <${excluded} data-slot="custom" />`,
          file,
        ).errors,
        `Expected ${excluded} to be excluded`,
      ).toEqual([])
    }
  })

  it("enforces overlay shell data-slot override bans and picker-zone inset override bans loudly on kept overlay, CommandPanel, and picker shell tags", () => {
    const dataSlotSource = `
      const SLOT_KEY = "data-slot" as const
      const BAD_SPREAD = { [SLOT_KEY]: ("custom-override" satisfies string) }
      const HOISTED_SHELL = <TemporalPickerContent {...BAD_SPREAD} />

      export function Violations() {
        return (
          <>
            {HOISTED_SHELL}
            <DatePickerContent data-slot="bad-date-picker" />
            <FacetedFilterContent {...(BAD_SPREAD as Record<string, unknown>)} />
            <TimePickerContent data-slot="bad-time-picker" />
            <DateTimePickerContent {...BAD_SPREAD} />
            <DrawerKeyboardShell data-slot="bad-keyboard-shell" />
            <AlertDrawerContent data-slot="bad-alert-drawer" />
            <TimeRangePickerContent data-slot="bad-duplicate" />
          </>
        )
      }

      export function ShadowedAndExcluded(BAD_SPREAD: Record<string, unknown>) {
        return (
          <>
            <TemporalPickerContent {...BAD_SPREAD} />
            <NavbarContent data-slot="navbar-content" />
          </>
        )
      }

      export function IsolatedClean() {
        const localProps = { "data-adaptive-part": "content" }
        return <DatePickerContent {...localProps} />
      }
    `
    const slotErrors = inspectRegistrySourceFile(
      dataSlotSource,
      "registry/shadcn/ui/overlays/sample.tsx",
    ).errors
    expect(slotErrors).toHaveLength(8)
    expect(
      slotErrors.every((e) =>
        e.includes("[no-overlay-shell-data-slot-override]"),
      ),
    ).toBe(true)

    const pickerZoneSource = `
      const INSET_CLS = "pb-[env(safe-area-inset-bottom,0px)]" as const
      const KEY_CLS = "className" satisfies string
      const SPREAD_INSET = { [KEY_CLS]: ("pb-[var(--drawer-keyboard-inset,0px)]" as string) }
      const HOISTED_ZONE = <DatePickerFooter className={INSET_CLS} />

      export function Violations() {
        return (
          <>
            {HOISTED_ZONE}
            <TemporalPickerFooter {...SPREAD_INSET} />
            <FacetedFilterFooter className="pb-[var(--picker-bottom-inset,0px)]" />
            <TimePickerFooter className={INSET_CLS} />
            <DateTimePickerFooter className={INSET_CLS} />
            <TimeRangePickerFooter {...SPREAD_INSET} />
            <CommandPanelFooter className={INSET_CLS} />
            <CommandPanelList className="pb-[var(--drawer-keyboard-inset,0px)]" />
            <CommandPanelFooter className={INSET_CLS} />
          </>
        )
      }

      export function ShadowedParam(INSET_CLS: string, SPREAD_INSET: Record<string, unknown>) {
        return (
          <>
            <DatePickerFooter className={INSET_CLS} />
            <CommandPanelFooter {...SPREAD_INSET} />
          </>
        )
      }

      export function CleanZones() {
        const localCls = "px-3 py-2"
        return (
          <>
            <DateRangePickerFooter className={localCls} />
            <CommandPanelFooter className="px-3 py-2" />
          </>
        )
      }
    `
    const pickerZoneErrors = inspectRegistrySourceFile(
      pickerZoneSource,
      "registry/shadcn/ui/pickers/sample.tsx",
    ).errors
    expect(pickerZoneErrors).toHaveLength(9)
    expect(
      pickerZoneErrors.every((e) =>
        e.includes("[picker-zone-no-inset-override]"),
      ),
    ).toBe(true)
  })

  it(
    "enforces scoped ESLint overrides on scroll-progress.tsx while rejecting bypasses on sibling files",
    { timeout: 15_000 },
    async () => {
      const eslint = new ESLint({ cwd: ROOT_DIR })
      const scrollProgressFilePath = path.join(
        ROOT_DIR,
        "registry/shadcn/ui/navigation/scroll-progress.tsx",
      )
      const siblingFilePath = path.join(
        ROOT_DIR,
        "registry/shadcn/ui/navigation/nav-list.tsx",
      )

      const [allowedResult] = await eslint.lintText(
        `export function Ok() { return <div className="bg-[Highlight]" /> }\n`,
        { filePath: scrollProgressFilePath },
      )
      expect(
        allowedResult?.messages.filter(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toEqual([])

      const [rejectedSiblingResult] = await eslint.lintText(
        `export function BadSibling() { return <div className="bg-[Highlight]" /> }\n`,
        { filePath: siblingFilePath },
      )
      expect(
        rejectedSiblingResult?.messages.some(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toBe(true)

      const [rejectedArbitraryResult] = await eslint.lintText(
        `export function BadArbitrary() { return <div className="gap-[13px]" /> }\n`,
        { filePath: scrollProgressFilePath },
      )
      expect(
        rejectedArbitraryResult?.messages.some(
          (m) => m.ruleId === "shadcn/no-arbitrary-values",
        ),
      ).toBe(true)
    },
  )

  it("resolves 2+-level member chains in overlay data-slot overrides and mergeProps guards while respecting shadowing", () => {
    const slotSource = `
      const KEYS = { nested: { slot: "data-slot" } } as const
      const CFG = { nested: { props: { [KEYS.nested.slot]: "bad" } } } as const
      const { props } = CFG.nested
      const HOISTED = <DrawerContent {...CFG.nested.props} />
      export function Bad() {
        return (
          <>
            {HOISTED}
            <SheetContent {...props} />
            <DialogContent {...CFG.nested.props} />
          </>
        )
      }
      export function Shadowed(CFG: Record<string, any>, props: Record<string, unknown>) {
        return (
          <>
            <DrawerContent {...CFG.nested.props} />
            <SheetContent {...props} />
          </>
        )
      }
    `
    expect(
      inspectRegistrySourceFile(
        slotSource,
        "registry/shadcn/ui/overlays/nested-slot.tsx",
      ).errors,
    ).toHaveLength(3)

    const mergePropsSource = `
      import * as MP from "@base-ui/react/merge-props"
      const KEYS = { nested: { fn: "mergeProps", key: "href", styleKey: "style" } } as const
      export function Bad(href?: string, style?: React.CSSProperties) {
        return [
          MP[KEYS.nested.fn]({}, { [KEYS.nested.key]: href }),
          MP.mergeProps({}, { [KEYS.nested.styleKey]: style }),
        ]
      }
      export function Shadowed(KEYS: Record<string, any>, href?: string) {
        return MP.mergeProps({}, { [KEYS.nested.key]: href })
      }
    `
    expect(
      inspectRegistrySourceFile(
        mergePropsSource,
        "registry/shadcn/ui/overlays/nested-merge-props.tsx",
      ).errors,
    ).toHaveLength(2)
  })

  it("flags all four conditional <Separator> spread patterns without false positives on unconditional overrides", () => {
    const file = "registry/shadcn/ui/navigation/conditional-separator.tsx"

    // Pattern 1: vertical orientation followed by conditional horizontal override
    expect(
      inspectRegistrySourceFile(
        `export const P1 = ({ cond }: { cond: boolean }) => (
          <Separator orientation="vertical" {...(cond && { orientation: "horizontal" })} className="h-4" />
        )`,
        file,
      ).errors,
    ).toHaveLength(1)

    // Pattern 2: ternary spread with vertical arm followed by horizontal arm
    expect(
      inspectRegistrySourceFile(
        `export const P2 = ({ cond }: { cond: boolean }) => (
          <Separator {...(cond ? { orientation: "vertical" } : { orientation: "horizontal" })} className="h-4" />
        )`,
        file,
      ).errors,
    ).toHaveLength(1)

    // Pattern 3: unaligned fixed-height className followed by conditional aligned override
    expect(
      inspectRegistrySourceFile(
        `export const P3 = ({ cond }: { cond: boolean }) => (
          <Separator orientation="vertical" className="h-4" {...(cond && { className: "h-4 my-auto" })} />
        )`,
        file,
      ).errors,
    ).toHaveLength(1)

    // Pattern 4: ternary spread with unaligned first arm and aligned second arm (+ || / ?? fallback)
    expect(
      inspectRegistrySourceFile(
        `export const P4 = ({ cond, fallback }: { cond: boolean; fallback?: Record<string, unknown> }) => (
          <>
            <Separator orientation="vertical" {...(cond ? { className: "h-4" } : { className: "h-4 my-auto" })} />
            <Separator orientation="vertical" {...({ className: "h-4" } || fallback)} />
            <Separator {...({ orientation: "vertical" } ?? fallback)} className="h-4" />
          </>
        )`,
        file,
      ).errors,
    ).toHaveLength(3)

    // Safe controls: later unconditional horizontal orientation or aligned className replaces prior conditional candidates
    const safeSource = `
      export const Safe = ({ cond }: { cond: boolean }) => (
        <>
          <Separator {...(cond && { orientation: "vertical" })} orientation="horizontal" className="h-4" />
          <Separator orientation="vertical" {...(cond && { className: "h-4" })} className="h-4 my-auto" />
          <Separator {...(cond ? { orientation: "horizontal" } : { orientation: "horizontal" })} className="h-4" />
          <Separator orientation="vertical" {...(cond ? { className: "h-4 my-auto" } : { className: "h-5 data-vertical:self-center" })} />
          <Separator className="h-4" />
        </>
      )
    `
    expect(inspectRegistrySourceFile(safeSource, file).errors).toEqual([])
  })

  it("keeps scripts/lib/invariants/css-invariants.mjs free of disk I/O and accepts synthetic barIndicatorFiles explicitly", () => {
    const cssInvariantsSource = fs.readFileSync(
      path.join(ROOT_DIR, "scripts/lib/invariants/css-invariants.mjs"),
      "utf8",
    )
    expect(cssInvariantsSource).not.toMatch(/from\s+["']node:(?:fs|path)["']/)
    expect(cssInvariantsSource).not.toMatch(/\breadFileSync\b/)

    const syntheticManifests = new Map<string, Record<string, unknown>>([
      [
        "registry/shadcn/ui/navigation/navbar/navbar.manifest.json",
        {
          files: [
            { path: "registry/shadcn/ui/custom/synthetic-bar.tsx" },
            { path: "registry/core/lib/navigation/synthetic-engine.ts" },
          ],
        },
      ],
      [
        "registry/core/hooks/navigation/use-nav-indicator.manifest.json",
        {
          files: [
            { path: "registry/core/hooks/custom/synthetic-indicator.ts" },
          ],
        },
      ],
      [
        "registry/shadcn/ui/navigation/nav-indicator-classes.manifest.json",
        {
          files: [{ path: "registry/shadcn/ui/custom/retired-indicator.ts" }],
        },
      ],
    ])

    const barIndicatorFiles =
      collectAdr0012BarIndicatorFiles(syntheticManifests)
    expect(barIndicatorFiles).toEqual(
      new Set([
        "registry/shadcn/ui/custom/synthetic-bar.tsx",
        "registry/core/lib/navigation/synthetic-engine.ts",
        "registry/core/hooks/custom/synthetic-indicator.ts",
      ]),
    )
    expect(
      barIndicatorFiles.has("registry/shadcn/ui/custom/retired-indicator.ts"),
    ).toBe(false)

    // Synthetic non-navigation path in barIndicatorFiles enforces transition-all and scaleX/scaleY
    expect(
      inspectRegistrySourceFile(
        'export const BAD = "transition-all scaleX(1.2) scaleY(0.8)"',
        "registry/shadcn/ui/custom/synthetic-bar.tsx",
        { barIndicatorFiles },
      ).errors,
    ).toHaveLength(3)

    // Explicit empty or omitted barIndicatorFiles ignores non-navigation paths (zero hidden disk fallback)
    expect(
      inspectRegistrySourceFile(
        'export const OK = "transition-all scaleX(1.2)"',
        "registry/shadcn/ui/custom/synthetic-bar.tsx",
        { barIndicatorFiles: new Set() },
      ).errors,
    ).toEqual([])
    expect(
      inspectRegistrySourceFile(
        'export const OK = "transition-all scaleX(1.2)"',
        "registry/shadcn/ui/custom/synthetic-bar.tsx",
      ).errors,
    ).toEqual([])

    // Invalid options or accidental legacy 3rd-arg SourceFile fail closed with TypeError
    const legacySource = 'export const BAD = "transition-all scaleX(1.2)"'
    const legacyPath = "registry/shadcn/ui/custom/synthetic-bar.tsx"
    const legacyParsed = parseSourceFile(legacySource, legacyPath)

    expect(() =>
      inspectRegistrySourceFile(
        legacySource,
        legacyPath,
        // @ts-expect-error legacy ts.SourceFile as 3rd argument is rejected
        legacyParsed,
      ),
    ).toThrow(TypeError)
    expect(() =>
      inspectRegistrySourceFile(
        legacySource,
        legacyPath,
        // @ts-expect-error null options object is rejected
        null,
      ),
    ).toThrow(TypeError)
    expect(() =>
      inspectRegistrySourceFile(
        legacySource,
        legacyPath,
        // @ts-expect-error array options object is rejected
        [],
      ),
    ).toThrow(TypeError)
    expect(() =>
      inspectRegistrySourceFile(legacySource, legacyPath, {
        // @ts-expect-error barIndicatorFiles must expose a Set-like has() predicate
        barIndicatorFiles: {},
      }),
    ).toThrow(TypeError)

    // Navigation file outside barIndicatorFiles still bans transition-all while allowing scaleX/scaleY
    expect(
      inspectRegistrySourceFile(
        'export const PARTIAL = "transition-all scaleX(0.5)"',
        "registry/shadcn/ui/navigation/scroll-progress.tsx",
        { barIndicatorFiles },
      ).errors,
    ).toHaveLength(1)
  })

  it("enforces playground CSS and overlay slot invariants inside apps/docs/src/recipes/", () => {
    const recipePath = "apps/docs/src/recipes/sample.tsx"
    const cleanRecipe = [
      "export function CleanRecipe() {",
      "  return (",
      "    <div>",
      '      <Separator orientation="vertical" className="h-4 data-vertical:self-center" />',
      '      <DialogContent className="data-[selected]:bg-accent" />',
      "    </div>",
      "  )",
      "}",
    ].join("\n")
    expect(inspectPlaygroundSourceFile(cleanRecipe, recipePath).errors).toEqual(
      [],
    )

    const violatingRecipe = [
      "export function BadRecipe() {",
      "  return (",
      "    <div>",
      '      <Separator orientation="vertical" className="h-4" />',
      '      <DialogContent data-slot="custom-dialog" className="data-selected:bg-accent" />',
      "    </div>",
      "  )",
      "}",
    ].join("\n")
    const errors = inspectPlaygroundSourceFile(
      violatingRecipe,
      recipePath,
    ).errors
    expect(
      errors.some((e) => e.includes("[vertical-separator-alignment]")),
    ).toBe(true)
    expect(
      errors.some((e) => e.includes("[no-overlay-shell-data-slot-override]")),
    ).toBe(true)
    expect(
      errors.some((e) => e.includes("[no-base-ui-data-selected-variant]")),
    ).toBe(true)
  })
})
