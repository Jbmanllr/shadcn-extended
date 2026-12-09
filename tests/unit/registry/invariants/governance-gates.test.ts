import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import ts from "typescript"
import { describe, expect, it, vi } from "vitest"

import {
  assembleRegistryObject,
  discoverManifestPaths,
} from "../../../../scripts/build-registry.mjs"
import {
  collectFoundationUiNames,
  discoverWorkspacePackageJsonPaths,
  runRegistryInvariants,
  validateLayerImport,
  validateManifestDependencySync,
  validateManifestFilesCoverage,
} from "../../../../scripts/check-registry-invariants.mjs"
import {
  TIME_WORKSPACE_PACKAGE,
  runDeslopPlease,
  stageWorkspaceFreeRootTree,
} from "../../../../scripts/deslop-please.mjs"
import { validateCapabilityIsolation } from "../../../../scripts/lib/capability-isolation.mjs"

import {
  parseWithParents,
  resolveLexicalBindings,
  unwrapTypeExpressions,
} from "../../../../scripts/lib/css-invariants-ast.mjs"
import {
  validateNoBaseUiDataSelectedVariant,
  validateOverflowYAutoHorizontalClearance,
  validateSingleInsetPaddingOwner,
  validateSplitSurfaceCssGovernance,
} from "../../../../scripts/lib/css-invariants.mjs"
import {
  validateManifestCssMirrorSync,
  validateManifestDepSpecifierConsistency,
  validateNoAsNever,
  validateNoDirectMatchMedia,
  validateNoStaticJsxInspection,
  validateNoTestId,
  validateRscBoundaryPurity,
  validateStockFirstZeroRestyle,
  validateTimePackagePurity,
  validateTimePackageSubpathIsolation,
} from "../../../../scripts/lib/governance-invariants.mjs"
import {
  ROOT_DIR,
  SOURCE_EXTENSIONS_RE,
  toPosixPath,
  walkFiles,
} from "../../../../scripts/lib/registry-scan.mjs"

function findLastIdentifier(sourceFile: ts.SourceFile, name: string) {
  let found: ts.Identifier | undefined
  function visit(node: ts.Node) {
    if (ts.isIdentifier(node) && node.text === name) {
      found = node
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  if (!found) {
    throw new Error(`Identifier "${name}" not found`)
  }
  return found
}

function resolveStaticText(
  source: string,
  targetName: string,
  options?: {
    readonly constOnly?: boolean
    readonly includeDestructured?: boolean
  },
  fileName = "registry/shadcn/ui/sample.ts",
) {
  const sf = parseWithParents(source, fileName)
  const ident = findLastIdentifier(sf, targetName)
  return resolveLexicalBindings(targetName, ident, options).map((binding) => {
    const unwrapped = unwrapTypeExpressions(binding.initializer)
    return {
      bindingKind: binding.bindingKind,
      propertyPath: binding.propertyPath,
      text:
        unwrapped && ts.isStringLiteral(unwrapped)
          ? unwrapped.text
          : unwrapped?.getText(sf),
    }
  })
}

describe("resolveLexicalBindings & unwrapTypeExpressions", () => {
  it("unwraps parentheses, as, satisfies, angle-bracket assertions, and non-null assertions", () => {
    const sf = parseWithParents(
      `const x = (((<unknown>"hello") as string) satisfies string)!`,
      "registry/core/lib/sample.ts",
    )
    const stmt = sf.statements[0]
    if (!stmt || !ts.isVariableStatement(stmt)) {
      throw new Error("Expected variable statement")
    }
    const init = stmt.declarationList.declarations[0]?.initializer
    const unwrapped = unwrapTypeExpressions(init)
    expect(unwrapped && ts.isStringLiteral(unwrapped)).toBe(true)
    expect(unwrapped && ts.isStringLiteral(unwrapped) && unwrapped.text).toBe(
      "hello",
    )
  })

  it("resolves outer const bindings and respects function, arrow, method, and catch shadowing", () => {
    expect(
      resolveStaticText(
        `const KEY = "outer" as const\nfunction f() { return KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([{ bindingKind: "const", propertyPath: [], text: "outer" }])

    // Function parameter shadowing
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfunction f(KEY: string) { return KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // Arrow destructured parameter shadowing
    expect(
      resolveStaticText(
        `const KEY = "outer"\nconst f = ({ KEY }: { KEY: string }) => KEY`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // Method parameter shadowing
    expect(
      resolveStaticText(
        `const KEY = "outer"\nconst obj = { m(KEY: string) { return KEY } }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // Catch clause shadowing
    expect(
      resolveStaticText(
        `const KEY = "outer"\ntry {} catch (KEY) { void KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])
  })

  it("handles for, for-in, for-of loop variable shadowing and block scoping", () => {
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfor (let KEY = "inner"; false; ) { void KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    expect(
      resolveStaticText(
        `const KEY = "outer"\nfor (const KEY in obj) { void KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    expect(
      resolveStaticText(
        `const KEY = "outer"\nfor (const KEY of list) { void KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    expect(
      resolveStaticText(
        `const KEY = "outer"\n{ const KEY = "block"; void KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([{ bindingKind: "const", propertyPath: [], text: "block" }])

    // Sibling block does not interfere with subsequent outer reference
    expect(
      resolveStaticText(
        `const KEY = "outer"\n{ const KEY = "block" }\nvoid KEY`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([{ bindingKind: "const", propertyPath: [], text: "outer" }])
  })

  it("drops shadowed or rebound let/var bindings and reports destructured property paths when requested", () => {
    // let shadows outer const when constOnly is true
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfunction f() { let KEY = "inner"; return KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // Reassigned let binding is dropped even when constOnly is false
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfunction f() { let KEY = "inner"; KEY = "other"; return KEY }`,
        "KEY",
        { constOnly: false },
      ),
    ).toEqual([])

    // Unreassigned let resolves when constOnly is false, even if an inner function mutates its own param
    expect(
      resolveStaticText(
        `function f() { let KEY = "inner"; const g = (KEY: string) => { KEY = "x" }; return KEY }`,
        "KEY",
        { constOnly: false },
      ),
    ).toEqual([{ bindingKind: "let", propertyPath: [], text: "inner" }])

    // Hoisted var inside child block shadows outer const inside the same function
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfunction f(c: boolean) { if (c) { var KEY = "inner" } return KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // Destructured binding shadows outer const by default
    expect(
      resolveStaticText(
        `const KEY = "outer"\nfunction f(obj: { KEY: string }) { const { KEY } = obj; return KEY }`,
        "KEY",
        { constOnly: true },
      ),
    ).toEqual([])

    // With includeDestructured, captures nested object binding propertyPath
    expect(
      resolveStaticText(
        `const { a: { b: target } } = root\nvoid target`,
        "target",
        { constOnly: true, includeDestructured: true },
      ),
    ).toEqual([
      { bindingKind: "const", propertyPath: ["a", "b"], text: "root" },
    ])
  })
})

describe("Gate 1 — hardened AST validators", () => {
  it("hardens [no-direct-match-media] for bare, self, bracket, type-asserted, aliased, and destructured forms while respecting shadowing", () => {
    const badSource = `
      const MM_KEY = "matchMedia" as const
      const win = (window as Window)
      const { matchMedia: globalMm } = globalThis
      const { matchMedia: selfMm } = self
      export function leak() {
        const { matchMedia: uncalled } = window
        void uncalled
        matchMedia("(min-width: 768px)")
        self.matchMedia("(hover: hover)")
        globalThis.matchMedia("(pointer: coarse)")
        window["matchMedia"]("(prefers-reduced-motion: reduce)")
        window[MM_KEY]("(min-width: 640px)")
        ;(window as Window).matchMedia("(min-width: 1024px)")
        win.matchMedia("(min-width: 1280px)")
        globalMm("(hover: none)")
        selfMm("(any-pointer: coarse)")
        matchMedia("(min-width: 768px)")
      }
    `
    const errors = validateNoDirectMatchMedia(
      badSource,
      "registry/core/hooks/use-probe.ts",
    )
    expect(errors).toHaveLength(11)
    expect(errors.every((e) => e.includes("[no-direct-match-media]"))).toBe(
      true,
    )

    const safeSource = `
      export function paramShadow(
        matchMedia: (q: string) => unknown,
        window: { matchMedia: (q: string) => unknown },
        self: { matchMedia: (q: string) => unknown },
      ) {
        const { matchMedia: localMm } = window
        matchMedia("(min-width: 768px)")
        window.matchMedia("(min-width: 768px)")
        self.matchMedia("(min-width: 768px)")
        localMm("(min-width: 768px)")
      }
      export function customReceiver(env: { matchMedia: (q: string) => unknown }) {
        env.matchMedia("(min-width: 768px)")
      }
      export function unrelatedA() {
        const ref = window.matchMedia
        return typeof ref
      }
      export function unrelatedB() {
        const ref = (q: string) => q
        return ref("(min-width: 768px)")
      }
    `
    expect(
      validateNoDirectMatchMedia(safeSource, "registry/core/hooks/use-safe.ts"),
    ).toEqual([])
  })

  it("hardens [no-testid] for computed const keys, type-asserted keys, setAttribute, and dataset.testid while respecting shadowing", () => {
    const badSource = `
      const TEST_ID_KEY = "data-testid" as const
      const DATA_KEY = "testid" satisfies string
      export function stamp(el: HTMLElement) {
        const a = { [TEST_ID_KEY]: "1" }
        const b = { ["data-testid" as const]: "2" }
        const c = { ["data-testid" satisfies string]: "3" }
        el.setAttribute("data-testid", "4")
        el.setAttribute(TEST_ID_KEY, "5")
        el["setAttribute"]("data-testid" as const, "6")
        el.dataset.testid = "7"
        el.dataset["testid"] = "8"
        el.dataset[DATA_KEY] = "9"
        const { dataset } = el
        dataset.testid = "10"
        return [a, b, c]
      }
    `
    const errors = validateNoTestId(badSource, "registry/shadcn/ui/bad.tsx")
    expect(errors).toHaveLength(10)
    expect(errors.every((e) => e.includes("[no-testid]"))).toBe(true)

    const safeSource = `
      const TEST_ID_KEY = "data-testid"
      export function shadowed(TEST_ID_KEY: string, el: HTMLElement) {
        const a = { [TEST_ID_KEY]: "ok" }
        el.setAttribute(TEST_ID_KEY, "ok")
        for (const TEST_ID_KEY of ["data-slot"]) {
          el.setAttribute(TEST_ID_KEY, "ok")
        }
        try {} catch (TEST_ID_KEY) {
          void TEST_ID_KEY
        }
        let localKey = "data-testid"
        localKey = "data-slot"
        const b = { [localKey]: "ok" }
        const fake = { testid: "" }
        fake.testid = "ok"
        return [a, b, el.dataset.testid]
      }
    `
    expect(validateNoTestId(safeSource, "registry/shadcn/ui/safe.tsx")).toEqual(
      [],
    )
  })

  it("hardens [no-static-jsx-inspection] for destructured React.Children, destructured methods, and bracket access while respecting shadowing", () => {
    const badSource = `
      import * as R from "react"
      const CHILDREN_KEY = "Children" as const
      const TO_ARRAY = "toArray" as const
      export function Bad(props: { children: unknown }) {
        const { Children } = React
        const { Children: UnusedChildren } = R
        void UnusedChildren
        const { toArray } = React.Children
        const { Children: { map: mapChildren } } = R
        const a = Children.count(props.children)
        const b = toArray(props.children)
        const c = mapChildren(props.children, (x: unknown) => x)
        const d = React["Children"].toArray(props.children)
        const e = (R as typeof R)[CHILDREN_KEY][TO_ARRAY](props.children)
        const f = toArray(props.children)
        return [a, b, c, d, e, f]
      }
    `
    const errors = validateNoStaticJsxInspection(
      badSource,
      "registry/shadcn/ui/overlays/bad-children.tsx",
    )
    expect(errors).toHaveLength(7)
    expect(errors.every((e) => e.includes("[no-static-jsx-inspection]"))).toBe(
      true,
    )

    const safeSource = `
      import type { Children as ChildrenType } from "react"
      export function ParamShadow(
        React: { Children: { toArray: (x: unknown) => unknown[] } },
        other: { Children: { toArray: (x: unknown) => unknown[] } },
      ) {
        const { Children } = other
        const { toArray } = React.Children
        return [Children.toArray(null), toArray(null)] as unknown as ChildrenType
      }
    `
    expect(
      validateNoStaticJsxInspection(
        safeSource,
        "registry/shadcn/ui/overlays/safe-children.tsx",
      ),
    ).toEqual([])

    const letAliasBad = `
      import * as React from "react"
      export function BadLet(props: { children: unknown }) {
        let R = React
        return R.Children.toArray(props.children)
      }
    `
    const letAliasErrors = validateNoStaticJsxInspection(
      letAliasBad,
      "registry/shadcn/ui/overlays/bad-let-children.tsx",
    )
    expect(letAliasErrors).toHaveLength(1)
    expect(letAliasErrors[0]).toContain("[no-static-jsx-inspection]")

    const reassignedLetSafe = `
      import * as React from "react"
      export function SafeReassignedLet(
        props: { children: unknown },
        mock: { Children: { toArray: (x: unknown) => unknown[] } },
      ) {
        let R: typeof mock = React
        R = mock
        return R.Children.toArray(props.children)
      }
    `
    expect(
      validateNoStaticJsxInspection(
        reassignedLetSafe,
        "registry/shadcn/ui/overlays/safe-reassigned-let.tsx",
      ),
    ).toEqual([])
  })

  it("scans registry/shadcn/examples/ and registry/core/hooks/ in [no-base-ui-data-selected-variant]", () => {
    const bad = `export const CLS = "data-selected:bg-primary"`
    expect(
      validateNoBaseUiDataSelectedVariant(
        bad,
        "registry/shadcn/examples/pickers/demo.tsx",
      ),
    ).toHaveLength(1)
    expect(
      validateNoBaseUiDataSelectedVariant(
        bad,
        "registry/core/hooks/use-demo.ts",
      ),
    ).toHaveLength(1)
    expect(
      validateNoBaseUiDataSelectedVariant(bad, "src/components/ui/item.tsx"),
    ).toEqual([])
  })

  it("rejects angle-bracket <never> assertions in .ts files while ignoring generic <never> type arguments", () => {
    const badTs = `export const a = <never>value\nexport const b = value as never`
    const errors = validateNoAsNever(badTs, "registry/core/lib/bad.ts")
    expect(errors).toHaveLength(2)
    expect(errors.every((e) => e.includes("[no-as-never]"))).toBe(true)

    const safeTs = `export const empty = new Set<never>()\nexport type None = Promise<never>`
    expect(validateNoAsNever(safeTs, "registry/core/lib/safe.ts")).toEqual([])
  })

  it("catches lexical const and spread innerClassName pb-0 in [single-inset-padding-owner]", () => {
    const bad = `
      const BAD_CLS = "pb-0" as const
      const shellProps = { innerClassName: "data-[edge=bottom]:pb-0" } as const
      export function Picker() {
        const frame = <ResponsivePickerFrame surface="drawer" />
        return (
          <>
            <ResponsiveDrawerContentShell innerClassName={BAD_CLS}>
              {frame}
            </ResponsiveDrawerContentShell>
            <ResponsiveSheetContentShell {...shellProps}>
              <ResponsivePickerFrame surface="sheet" />
            </ResponsiveSheetContentShell>
          </>
        )
      }
      export function Shadowed(BAD_CLS: string) {
        return (
          <ResponsiveDrawerContentShell innerClassName={BAD_CLS}>
            <ResponsivePickerFrame surface="drawer" />
          </ResponsiveDrawerContentShell>
        )
      }
    `
    const errors = validateSingleInsetPaddingOwner(
      bad,
      "registry/shadcn/ui/pickers/bad-inset.tsx",
    )
    expect(errors).toHaveLength(2)
    expect(
      errors.every((e) => e.includes("[single-inset-padding-owner]")),
    ).toBe(true)
  })

  it("evaluates conditional branches and lexical bindings in [overflow-y-auto-horizontal-clearance]", () => {
    const badSource = `
      const BARE_SCROLL = "min-h-0 overflow-y-auto" as const
      const SHARED_PAD = "px-4" satisfies string
      const hoisted = <div className={cn("overflow-y-auto", cond ? "px-3" : "")} />

      export function BadBranches({
        cond,
        condA,
        condB,
      }: {
        cond: boolean
        condA: boolean
        condB: boolean
      }) {
        const computed = { ["className"]: cn("overflow-auto", cond ? "px-2" : undefined) }
        return (
          <>
            {hoisted}
            <div className={cn("overflow-y-auto", cond ? "px-4" : "")} />
            <div className={cn("overflow-y-auto", cond && "px-4")} />
            <div className={cn(condA && "overflow-y-auto", condB && "px-4")} />
            <div className={cn(BARE_SCROLL, cond ? "px-4" : "")} />
            <div className={BARE_SCROLL} />
            <div {...computed} />
          </>
        )
      }

      export function ShadowedPad(SHARED_PAD: string) {
        return <div className={cn(BARE_SCROLL, SHARED_PAD)} />
      }
    `
    const errors = validateOverflowYAutoHorizontalClearance(
      badSource,
      "registry/shadcn/ui/overlays/bad-overflow-y.tsx",
    )
    expect(errors).toHaveLength(8)
    expect(
      errors.every((e) => e.includes("[overflow-y-auto-horizontal-clearance]")),
    ).toBe(true)

    const goodSource = `
      const SHARED_SCROLL = "min-h-0 overflow-y-auto" as const
      const SHARED_PAD = "px-4" satisfies string
      // overflow-y-auto: inner list supplies horizontal padding
      const DOCUMENTED_SCROLL = "min-h-0 overflow-y-auto"

      export function GoodBranches({
        cond,
        active,
      }: {
        cond: boolean
        active: boolean
      }) {
        return (
          <>
            <div className={cn("overflow-y-auto", cond ? "px-4" : "p-2", active && "bg-muted")} />
            <div className={cn(SHARED_SCROLL, SHARED_PAD)} />
            <div className={cn("px-4", cond && "overflow-y-auto")} />
            <div className={cn("flex", cond ? "overflow-y-auto px-2" : "p-0")} />
            <div className={DOCUMENTED_SCROLL} />
          </>
        )
      }
    `
    expect(
      validateOverflowYAutoHorizontalClearance(
        goodSource,
        "registry/shadcn/ui/overlays/good-overflow-y.tsx",
      ),
    ).toEqual([])
  })
})

describe("Gate 2 — [rsc-boundary-purity]", () => {
  it("requires top-of-file 'use client' for React client hooks, createContext, createPortal, and @base-ui/react/* value imports", () => {
    const errors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/hooks/missing-directive.ts",
        source: `import { useState } from "react"\nexport function useCounter() { return useState(0) }`,
      },
      {
        relPath: "registry/core/lib/misplaced-directive.ts",
        source: `import { createContext } from "react"\n"use client"\nexport const Ctx = createContext(null)`,
      },
      {
        relPath: "registry/shadcn/ui/overlays/ns-hook.tsx",
        source: `import * as React from "react"\nexport function Box() { const ref = React.useRef(null); return <div ref={ref} /> }`,
      },
      {
        relPath: "registry/shadcn/ui/overlays/portal-no-directive.tsx",
        source: `import { createPortal } from "react-dom"\nexport function P(el: Element) { return createPortal(null, el) }`,
      },
      {
        relPath: "registry/shadcn/ui/overlays/base-ui-value.tsx",
        source: `import { Dialog } from "@base-ui/react/dialog"\nexport const Root = Dialog.Root`,
      },
      {
        relPath: "registry/core/lib/base-ui-reexport.ts",
        source: `export { mergeProps } from "@base-ui/react/merge-props"`,
      },
      {
        relPath: "registry/core/lib/destructured-react-hook.ts",
        source: `import React from "react"\nconst { useEffectEvent: onEvt } = React\nexport function useSafe(fn: () => void) { return onEvt(fn) }`,
      },
    ])
    expect(errors.length).toBeGreaterThanOrEqual(7)
    expect(errors.every((e) => e.includes("[rsc-boundary-purity]"))).toBe(true)
    expect(errors.some((e) => e.includes("missing-directive.ts"))).toBe(true)
    expect(errors.some((e) => e.includes("misplaced-directive.ts"))).toBe(true)
    expect(errors.some((e) => e.includes("ns-hook.tsx"))).toBe(true)
    expect(errors.some((e) => e.includes("portal-no-directive.tsx"))).toBe(true)
    expect(errors.some((e) => e.includes("base-ui-value.tsx"))).toBe(true)
    expect(errors.some((e) => e.includes("base-ui-reexport.ts"))).toBe(true)
    expect(errors.some((e) => e.includes("destructured-react-hook.ts"))).toBe(
      true,
    )
  })

  it("allows type-only React and Base UI imports, comments, property names, and valid 'use client' boundaries", () => {
    const errors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/pure-types.ts",
        source: `
          // useState and createContext in comments are harmless
          import type { ReactNode } from "react"
          import { type DialogRootProps } from "@base-ui/react/dialog"
          export type { ReactNode, DialogRootProps }
          export interface Config { useState: boolean; use: string }
          export function usePureFormatter(v: string) { return v.trim() }
          export function helper(obj: { use: (x: number) => number }) { return obj.use(1) }
        `,
      },
      {
        relPath: "registry/core/lib/client-store.ts",
        source: `/* leading comment */\n"use client"\nimport { createContext, useContext } from "react"\nexport const Ctx = createContext(0)\nexport function useVal() { return useContext(Ctx) }`,
      },
    ])
    expect(errors).toEqual([])
  })

  it("forbids non-'use client' registry files from value-importing or value-re-exporting 'use client' modules while allowing type-only imports", () => {
    const errors = validateRscBoundaryPurity(
      [
        {
          relPath: "registry/core/lib/runtime/client-ctx.ts",
          source: `"use client"\nimport { createContext } from "react"\nexport type CtxVal = { ok: boolean }\nexport const Ctx = createContext<CtxVal>({ ok: true })`,
        },
        {
          relPath: "registry/core/lib/bad-importer.ts",
          source: `import { Ctx } from "@/lib/client-ctx"\nexport const ref = Ctx`,
        },
        {
          relPath: "registry/core/lib/bad-reexporter.ts",
          source: `export { Ctx } from "@/lib/client-ctx"`,
        },
        {
          relPath: "registry/core/lib/bad-stock-importer.ts",
          source: `import { Sheet } from "@/components/ui/sheet"\nexport const S = Sheet`,
        },
        {
          relPath: "registry/core/lib/good-type-importer.ts",
          source: `import type { CtxVal } from "@/lib/client-ctx"\nimport { type CtxVal as V2 } from "@/lib/client-ctx"\nexport type Combined = CtxVal & V2`,
        },
        {
          relPath: "registry/core/hooks/good-client-importer.ts",
          source: `"use client"\nimport { Ctx } from "@/lib/client-ctx"\nexport const ref = Ctx`,
        },
      ],
      { stockClientAliases: new Set(["@/components/ui/sheet"]) },
    )
    expect(errors).toHaveLength(3)
    expect(errors.every((e) => e.includes("[rsc-boundary-purity]"))).toBe(true)
    expect(errors.some((e) => e.includes("bad-importer.ts"))).toBe(true)
    expect(errors.some((e) => e.includes("bad-reexporter.ts"))).toBe(true)
    expect(errors.some((e) => e.includes("bad-stock-importer.ts"))).toBe(true)
  })

  it("forbids 'use client', React, Base UI, and date-fns imports in packages/time/src/**/*.ts", () => {
    const bad = `
      "use client"
      import type { ReactNode } from "react"
      import { createPortal } from "react-dom"
      import { Dialog } from "@base-ui/react/dialog"
      import { addDays } from "date-fns/addDays"
      export type X = ReactNode
      export const refs = [createPortal, Dialog, addDays]
    `
    const errors = validateTimePackagePurity(bad, "packages/time/src/dst.ts")
    expect(errors).toHaveLength(5)
    expect(errors.every((e) => e.includes("[rsc-boundary-purity]"))).toBe(true)

    expect(
      validateTimePackagePurity(
        `// "use client" in comment\nimport { lru } from "./_internal/cache.js"\nexport { lru }`,
        "packages/time/src/dst.ts",
      ),
    ).toEqual([])
  })

  it("closes W3-S2 bypasses: non-call member access, destructured extraction, wildcard/namespace re-exports, let namespace aliases, and React 19 client APIs", () => {
    const bypassEntries = [
      {
        relPath: "registry/core/lib/non-call-member.ts",
        source: `import * as React from "react"\nexport const hook = React.useState`,
      },
      {
        relPath: "registry/core/lib/non-call-bracket-dom.ts",
        source: `import * as ReactDOM from "react-dom"\nexport const portal = ReactDOM["createPortal"]`,
      },
      {
        relPath: "registry/core/lib/non-call-return.ts",
        source: `import * as React from "react"\nexport function getRef() { return React.useRef }`,
      },
      {
        relPath: "registry/core/lib/destructured-export.ts",
        source: `import React from "react"\nconst { createContext } = React\nexport { createContext }`,
      },
      {
        relPath: "registry/core/lib/wildcard-reexport-react.ts",
        source: `export * from "react"`,
      },
      {
        relPath: "registry/core/lib/namespace-reexport-react.ts",
        source: `export * as R from "react"`,
      },
      {
        relPath: "registry/core/lib/wildcard-reexport-dom.ts",
        source: `export * from "react-dom"`,
      },
      {
        relPath: "registry/core/lib/let-alias-hook.ts",
        source: `import * as React from "react"\nexport function useAlias() { let R = React; return R.useState(0) }`,
      },
      {
        relPath: "registry/core/lib/react19-action-state.ts",
        source: `import { useActionState } from "react"\nexport const ref = useActionState`,
      },
      {
        relPath: "registry/core/lib/react19-optimistic.ts",
        source: `import * as React from "react"\nexport function f() { return React.useOptimistic(0, (s: number) => s) }`,
      },
      {
        relPath: "registry/core/lib/react19-insertion-effect.ts",
        source: `import { useInsertionEffect } from "react"\nexport function f() { useInsertionEffect(() => {}) }`,
      },
      {
        relPath: "registry/core/lib/react19-debug-value.ts",
        source: `import { useDebugValue } from "react"\nexport function f() { useDebugValue("x") }`,
      },
      {
        relPath: "registry/core/lib/react19-form-status.ts",
        source: `import { useFormStatus } from "react-dom"\nexport function f() { return useFormStatus() }`,
      },
      {
        relPath: "registry/core/lib/react19-flush-sync.ts",
        source: `import * as ReactDOM from "react-dom"\nexport function f(fn: () => void) { ReactDOM.flushSync(fn) }`,
      },
    ]

    const errors = validateRscBoundaryPurity(bypassEntries)
    expect(errors).toHaveLength(bypassEntries.length)
    expect(errors.every((e) => e.includes("[rsc-boundary-purity]"))).toBe(true)
    for (const entry of bypassEntries) {
      expect(
        errors.some((e) => e.includes(entry.relPath)),
        entry.relPath,
      ).toBe(true)
    }

    // Calling a const/destructured alias still emits exactly one error (no duplicate declaration + call errors).
    const calledAliasErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/called-alias.ts",
        source: `import * as React from "react"\nconst hook = React.useState\nexport function useA() { return hook(0) }`,
      },
    ])
    expect(calledAliasErrors).toHaveLength(1)

    // Safe patterns: non-client members, type-only wildcard/namespace re-exports, shadowed params, reassigned let aliases.
    const safeErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/safe-react-members.ts",
        source: `
          import * as React from "react"
          export type StateFn = typeof React.useState
          export const Frag = React.Fragment
          const { Fragment } = React
          export { Fragment }
          export function shadowed(React: { useState: (n: number) => number }) {
            const { useState } = React
            return [React.useState, useState(0)]
          }
          export function reassigned(mock: { useState: (n: number) => number }) {
            let R: { useState: (n: number) => number } = React
            R = mock
            return R.useState(0)
          }
        `,
      },
      {
        relPath: "registry/core/lib/safe-type-reexports.ts",
        source: `
          export type * from "react"
          export type * as ReactTypes from "react"
          export { Fragment } from "react"
        `,
      },
    ])
    expect(safeErrors).toEqual([])
  })
})

describe("Gate 3 — [stock-first-zero-restyle]", () => {
  it("rejects raw <button>, <label>, <hr> elements, animate-spin, manual dark: colors, hardcoded base-nova tokens, and **:data-[slot=button] across ui/ and examples/", () => {
    const badUi = `
      const hoistedBtn = <button type="button">Raw</button>
      const SPIN_CLS = "size-4 animate-spin" as const
      export function Bad({ active }: { active: boolean }) {
        return (
          <div
            className={\`bg-input/30 border-input/30 rounded-[min(var(--radius-md),10px)] **:data-[slot=button]:px-2 \${active ? "dark:bg-muted dark:hover:text-foreground" : "hover:dark:border-border"}\`}
          >
            {hoistedBtn}
            <label htmlFor="x">Name</label>
            <hr />
            <hr />
            <span className={SPIN_CLS} />
          </div>
        )
      }
    `
    const uiErrors = validateStockFirstZeroRestyle(
      badUi,
      "registry/shadcn/ui/pickers/bad.tsx",
    )
    // 4 raw JSX tags (button, label, hr, hr) + animate-spin + bg-input/30 + border-input/30 + rounded-[min(...)] + **:data-[slot=button]:px-2 + 3 dark: color tokens = 12
    expect(uiErrors).toHaveLength(12)
    expect(
      uiErrors.every((e) => e.includes("[stock-first-zero-restyle]")),
    ).toBe(true)

    const badExample = `export function Demo() { return <label>Time</label> }`
    expect(
      validateStockFirstZeroRestyle(
        badExample,
        "registry/shadcn/examples/pickers/time/demo.tsx",
      ),
    ).toHaveLength(1)
  })

  it("ignores comments, JSDoc, stock components, non-color dark: utilities, type literals, and files outside ui/ and examples/", () => {
    const safeSource = `
      /**
       * Prefer <Button>, <Label>, <Separator> over raw <button>, <label>, <hr>.
       * Never use animate-spin, dark:bg-muted, bg-input/30, or **:data-[slot=button].
       */
      // <button> dark:text-white rounded-[min(var(--radius-md),10px)]
      export type TokenDoc = "dark:bg-muted" | "animate-spin"
      export function Safe() {
        return (
          <div className="dark:hidden dark:opacity-80 min-h-11 bg-background text-foreground">
            <Label htmlFor="id">Label</Label>
            <Button type="button">Action</Button>
            <Separator />
          </div>
        )
      }
    `
    expect(
      validateStockFirstZeroRestyle(
        safeSource,
        "registry/shadcn/ui/overlays/safe.tsx",
      ),
    ).toEqual([])
    expect(
      validateStockFirstZeroRestyle(
        `export function H() { return <button /> }`,
        "registry/core/lib/helper.tsx",
      ),
    ).toEqual([])
    expect(
      validateStockFirstZeroRestyle(
        `export function D() { return <button /> }`,
        "apps/docs/src/playgrounds/navbar-playground.tsx",
      ),
    ).toEqual([])
  })
})

function loadSplitSurfaceManifests() {
  const read = (relPath: string) =>
    JSON.parse(fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8")) as Record<
      string,
      unknown
    >
  return {
    drawerManifest: read(
      "registry/shadcn/ui/foundation/surfaces/drawer-surface.manifest.json",
    ),
    sheetManifest: read(
      "registry/shadcn/ui/foundation/surfaces/sheet-surface.manifest.json",
    ),
    dialogManifest: read(
      "registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
    ),
    popoverManifest: read(
      "registry/shadcn/ui/foundation/surfaces/popover-surface.manifest.json",
    ),
    alertDrawerManifest: read(
      "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
    ),
    drawerKeyboardShellManifest: read(
      "registry/shadcn/ui/overlays/drawer-keyboard-shell.manifest.json",
    ),
    alertDrawerOverlayManifest: read(
      "registry/shadcn/ui/overlays/alert-drawer.manifest.json",
    ),
  }
}

describe("Gate 4 — [non-modal-has-css-sync] & manifest CSS mirror", () => {
  it("verifies real split surface manifests and navbar.manifest.json css entries are mirrored in src/index.css", () => {
    const splitSurfacePaths = [
      "registry/shadcn/ui/foundation/surfaces/drawer-surface.manifest.json",
      "registry/shadcn/ui/foundation/surfaces/sheet-surface.manifest.json",
      "registry/shadcn/ui/foundation/surfaces/dialog-surface.manifest.json",
      "registry/shadcn/ui/foundation/surfaces/alert-drawer-surface.manifest.json",
      "registry/shadcn/ui/navigation/navbar/navbar.manifest.json",
    ] as const
    const manifestEntries = splitSurfacePaths.map((relPath) => ({
      relPath,
      item: JSON.parse(
        fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"),
      ) as Record<string, unknown>,
    }))
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )

    expect(validateManifestCssMirrorSync(manifestEntries, indexCss)).toEqual([])
  })

  it("rejects missing, commented-out, at-rule-mismatched, or declaration-drifted manifest css rules in src/index.css", () => {
    const overlayManifest = {
      name: "responsive-overlay",
      css: {
        '[data-slot="drawer-popup"][data-ending-style]': {
          "transition-property": "transform, opacity, filter",
        },
        "@media (any-pointer: coarse)": {
          ':where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after':
            {
              content: '""',
              "min-width": "2.75rem",
            },
        },
      },
    }
    const entries = [
      {
        relPath:
          "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
        item: overlayManifest,
      },
    ]

    // Commented out drawer ending-style rule
    const commentedOut = `
      /* [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; } */
      @media (any-pointer: coarse) {
        :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
          content: "";
          min-width: 2.75rem;
        }
      }
    `
    const commentedErrors = validateManifestCssMirrorSync(entries, commentedOut)
    expect(commentedErrors).toHaveLength(1)
    expect(commentedErrors[0]).toContain("[non-modal-has-css-sync]")
    expect(commentedErrors[0]).toContain("drawer-popup")

    // Wrong at-rule wrapper (missing @media (any-pointer: coarse))
    const missingMedia = `
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform, opacity, filter; }
      :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
        content: "";
        min-width: 2.75rem;
      }
    `
    const mediaErrors = validateManifestCssMirrorSync(entries, missingMedia)
    expect(mediaErrors).toHaveLength(1)
    expect(mediaErrors[0]).toContain("any-pointer: coarse")

    // Drifted declaration value
    const driftedDecl = `
      [data-slot="drawer-popup"][data-ending-style] { transition-property: transform; }
      @media (any-pointer: coarse) {
        :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {
          content: "";
          min-width: 2.75rem;
        }
      }
    `
    const declErrors = validateManifestCssMirrorSync(entries, driftedDecl)
    expect(declErrors).toHaveLength(1)
    expect(declErrors[0]).toContain("transition-property")
  })

  it("preserves @layer context so wrapping unlayered manifest rules in @layer base fails both sync gates while matching explicit @layer rules pass", () => {
    const unlayeredManifest = {
      name: "responsive-overlay",
      css: {
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])':
          { display: "none" },
      },
    }
    const layeredIndexCss = `
      @layer base {
        [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),
        [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) {
          display: none;
        }
      }
    `
    const syncErrors = validateSplitSurfaceCssGovernance({
      ...loadSplitSurfaceManifests(),
      sheetSource: `export function A() { return null }`,
      dialogSource: `export function B() { return null }`,
      indexCssSource: layeredIndexCss,
    })
    expect(syncErrors).toHaveLength(1)
    expect(syncErrors[0]).toContain("[non-modal-has-css-sync]")

    const mirrorErrors = validateManifestCssMirrorSync(
      [
        {
          relPath:
            "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
          item: unlayeredManifest,
        },
      ],
      layeredIndexCss,
    )
    expect(mirrorErrors).toHaveLength(2)
    expect(
      mirrorErrors.every((e) => e.includes("[non-modal-has-css-sync]")),
    ).toBe(true)

    const explicitLayerManifest = {
      name: "sample-layered",
      css: {
        "@layer utilities": {
          "[data-sample-layer]": { display: "none" },
        },
      },
    }
    const explicitEntries = [
      {
        relPath: "registry/shadcn/ui/foundation/sample-layered.manifest.json",
        item: explicitLayerManifest,
      },
    ]
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `@layer utilities { [data-sample-layer] { display: none; } }`,
      ),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `[data-sample-layer] { display: none; }`,
      ),
    ).toHaveLength(1)
    expect(
      validateManifestCssMirrorSync(
        explicitEntries,
        `@layer base { [data-sample-layer] { display: none; } }`,
      ),
    ).toHaveLength(1)
  })

  it("rejects :root, .dark, and compound .dark theme selectors solely in validateManifestCssMirrorSync while allowing .dark-mode, .dark_theme, and --my:root", () => {
    const manifestWithThemeSelectors = {
      name: "responsive-overlay",
      css: {
        ":root": { "--custom": "1" },
        "@media (prefers-color-scheme: dark)": {
          ".dark": { "--custom": "2" },
        },
        "html.dark": { "--custom": "3" },
        "body.dark": { "--custom": "4" },
        "div.dark[data-x]": { "--custom": "5" },
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])':
          { display: "none" },
      },
    }
    const mirrorErrors = validateManifestCssMirrorSync(
      [
        {
          relPath:
            "registry/shadcn/ui/foundation/responsive-overlay.manifest.json",
          item: manifestWithThemeSelectors,
        },
      ],
      `
        :root { --custom: 1; }
        @media (prefers-color-scheme: dark) { .dark { --custom: 2; } }
        html.dark { --custom: 3; }
        body.dark { --custom: 4; }
        div.dark[data-x] { --custom: 5; }
        [data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]),
        [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }
      `,
    )
    expect(mirrorErrors).toHaveLength(5)
    expect(
      mirrorErrors.every((e) => e.includes("[non-modal-has-css-sync]")),
    ).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('":root"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"html.dark"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"body.dark"'))).toBe(true)
    expect(mirrorErrors.some((e) => e.includes('"div.dark[data-x]"'))).toBe(
      true,
    )

    // Non-theme lookalikes (.dark-mode, .dark_theme, --my:root) must remain allowed.
    const allowedManifest = {
      name: "lookalike-selectors",
      css: {
        ".dark-mode": { display: "block" },
        ".dark_theme": { display: "block" },
        "[data-token='--my:root']": { display: "block" },
        "--my:root": { display: "block" },
      },
    }
    expect(
      validateManifestCssMirrorSync(
        [
          {
            relPath: "registry/shadcn/ui/foundation/lookalike.manifest.json",
            item: allowedManifest,
          },
        ],
        `
          .dark-mode { display: block; }
          .dark_theme { display: block; }
          [data-token='--my:root'] { display: block; }
          --my:root { display: block; }
        `,
      ),
    ).toEqual([])

    // validateSplitSurfaceCssGovernance owns non-modal :has(~) sync and raw Dialog checks only (no duplicate :root/.dark errors).
    const splitManifests = loadSplitSurfaceManifests()
    expect(
      validateSplitSurfaceCssGovernance({
        ...splitManifests,
        sheetManifest: {
          ...splitManifests.sheetManifest,
          css: {
            ":root": { "--custom": "1" },
            ...(splitManifests.sheetManifest.css as Record<string, unknown>),
          },
        },
        sheetSource: `export function A() { return null }`,
        dialogSource: `export function B() { return null }`,
        indexCssSource: `[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }`,
      }),
    ).toEqual([])
  })
})

describe("Gate 5 — [time-package-subpath-isolation] & [manifest-dep-specifier-consistency]", () => {
  it("bans bare root and unknown @systheme/time imports across registry/, apps/docs/src/playgrounds/, and tests/ while exempting ERR_PACKAGE_PATH_NOT_EXPORTED dynamic test checks", () => {
    const badAll = `
      import { x } from "@systheme/time"
      import type { Y } from "@systheme/time"
      export { z } from "@systheme/time/_internal/cache"
      export type T = import("@systheme/time").Foo
      export const load = () => import("@systheme/time")
    `
    for (const relPath of [
      "registry/shadcn/ui/pickers/time/time-picker.tsx",
      "apps/docs/src/playgrounds/time-playground.tsx",
      "tests/unit/pickers/time/bad.test.ts",
    ]) {
      const errors = validateTimePackageSubpathIsolation(badAll, relPath)
      expect(errors, relPath).toHaveLength(5)
      expect(
        errors.every((e) => e.includes("[time-package-subpath-isolation]")),
      ).toBe(true)
    }
    expect(
      validateTimePackageSubpathIsolation(badAll, "dev/time-playground.tsx"),
    ).toEqual([])

    // Dynamic import inside an ERR_PACKAGE_PATH_NOT_EXPORTED contract test is allowed; static import is still banned
    const contractTestOk = `
      export async function verify() {
        await import("@systheme/time")
        await import("@systheme/time/_internal/cache")
        return "ERR_PACKAGE_PATH_NOT_EXPORTED"
      }
    `
    expect(
      validateTimePackageSubpathIsolation(
        contractTestOk,
        "tests/unit/pickers/time/time-package-contract.test.ts",
      ),
    ).toEqual([])

    const contractTestStaticBad = `
      import { x } from "@systheme/time"
      export const code = "ERR_PACKAGE_PATH_NOT_EXPORTED"
      void x
    `
    expect(
      validateTimePackageSubpathIsolation(
        contractTestStaticBad,
        "tests/unit/pickers/time/time-package-contract.test.ts",
      ),
    ).toHaveLength(1)

    // Plain string/comment mentions are ignored
    expect(
      validateTimePackageSubpathIsolation(
        `// import "@systheme/time"\nexport const snippet = 'import("@systheme/time")'`,
        "registry/shadcn/ui/pickers/time/time-picker.tsx",
      ),
    ).toEqual([])
  })

  it("restricts @systheme/time/range inside registry/ exclusively to time-range-picker* modules and their two demos", () => {
    const rangeImport = `import { formatDuration } from "@systheme/time/range"\nexport { formatDuration }`
    const gridImport = `import { isOvernightWindow } from "@systheme/time/grid"\nexport { isOvernightWindow }`

    for (const allowedPath of [
      "registry/shadcn/ui/pickers/time/time-range-picker.tsx",
      "registry/shadcn/ui/pickers/time/time-range-picker-base.tsx",
      "registry/shadcn/ui/pickers/time/time-range-picker-base-core.tsx",
      "registry/shadcn/ui/pickers/time/adaptive-time-range-picker.tsx",
      "registry/shadcn/examples/pickers/time/time-range-picker-demo.tsx",
      "registry/shadcn/examples/pickers/time/adaptive-time-range-picker-demo.tsx",
      "apps/docs/src/playgrounds/time-pickers-playground-time.tsx",
      "tests/unit/pickers/time/time-range-picker.test.tsx",
    ]) {
      expect(
        validateTimePackageSubpathIsolation(rangeImport, allowedPath),
        allowedPath,
      ).toEqual([])
    }

    for (const forbiddenPath of [
      "registry/shadcn/ui/pickers/time/time-picker.tsx",
      "registry/shadcn/ui/pickers/datetime/date-time-picker.tsx",
      "registry/core/lib/date-picker-helpers.ts",
      "registry/shadcn/examples/pickers/time/time-picker-demo.tsx",
      "registry/shadcn/examples/other/time-range-picker-demo.tsx",
    ]) {
      const errors = validateTimePackageSubpathIsolation(
        rangeImport,
        forbiddenPath,
      )
      expect(errors, forbiddenPath).toHaveLength(1)
      expect(errors[0]).toContain("[time-package-subpath-isolation]")
      expect(
        validateTimePackageSubpathIsolation(gridImport, forbiddenPath),
      ).toEqual([])
    }
  })

  it("detects inconsistent npm dependency specifiers across manifests including scoped packages", () => {
    const driftErrors = validateManifestDepSpecifierConsistency([
      {
        relPath: "registry/shadcn/examples/a.manifest.json",
        item: {
          name: "a",
          dependencies: ["date-fns", "@systheme/time@^0.1.0", "@base-ui/react"],
        },
      },
      {
        relPath: "registry/shadcn/examples/b.manifest.json",
        item: {
          name: "b",
          dependencies: ["date-fns@^4.0.0", "@base-ui/react"],
          devDependencies: ["@systheme/time@^0.2.0"],
        },
      },
    ])
    expect(driftErrors).toHaveLength(2)
    expect(
      driftErrors.every((e) =>
        e.includes("[manifest-dep-specifier-consistency]"),
      ),
    ).toBe(true)
    expect(driftErrors.some((e) => e.includes("@systheme/time"))).toBe(true)
    expect(driftErrors.some((e) => e.includes("date-fns"))).toBe(true)

    expect(
      validateManifestDepSpecifierConsistency([
        {
          relPath: "registry/shadcn/ui/a.manifest.json",
          item: {
            name: "a",
            dependencies: [
              "@systheme/time@^0.1.0",
              "date-fns",
              "@base-ui/react",
            ],
          },
        },
        {
          relPath: "registry/shadcn/ui/b.manifest.json",
          item: {
            name: "b",
            dependencies: ["@systheme/time@^0.1.0", "date-fns"],
          },
        },
      ]),
    ).toEqual([])
  })
})

describe("scripts/deslop-please.mjs — workspace-free staging and cleanup", () => {
  it("stages a non-symlink workspace-free copy excluding pnpm-workspace.yaml, apps/*, and packages/* and strips package.json workspaces", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-stage-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const stageDir = path.join(tmpRoot, "stage")

    try {
      fs.mkdirSync(path.join(rootDir, "registry/shadcn/ui"), {
        recursive: true,
      })
      fs.mkdirSync(path.join(rootDir, "tests/unit"), { recursive: true })
      fs.mkdirSync(path.join(rootDir, "apps/docs/src"), { recursive: true })
      fs.mkdirSync(path.join(rootDir, "packages/time/src"), {
        recursive: true,
      })

      fs.writeFileSync(
        path.join(rootDir, "pnpm-workspace.yaml"),
        "packages:\n  - packages/*\n  - apps/*\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "package.json"),
        JSON.stringify({
          name: "systheme",
          private: true,
          workspaces: ["packages/*", "apps/*"],
        }),
      )
      fs.writeFileSync(
        path.join(rootDir, "tsconfig.json"),
        JSON.stringify({ compilerOptions: {} }),
      )
      fs.writeFileSync(
        path.join(rootDir, ".deslop-please.allow"),
        "wide-directory src/components/ui/\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "registry/shadcn/ui/sample.ts"),
        "export const sample = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "tests/unit/sample.test.ts"),
        "export const testSample = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "apps/docs/src/huge.ts"),
        "export const huge = 1\n",
      )
      fs.writeFileSync(
        path.join(rootDir, "packages/time/src/index.ts"),
        "export const timePkg = 1\n",
      )
      fs.symlinkSync(
        path.join(rootDir, "registry/shadcn/ui/sample.ts"),
        path.join(rootDir, "tests/unit/symlinked.ts"),
      )

      stageWorkspaceFreeRootTree(rootDir, stageDir)

      expect(fs.existsSync(path.join(stageDir, "pnpm-workspace.yaml"))).toBe(
        false,
      )
      expect(fs.existsSync(path.join(stageDir, "apps"))).toBe(false)
      expect(fs.existsSync(path.join(stageDir, "packages"))).toBe(false)
      expect(
        fs.existsSync(path.join(stageDir, "tests/unit/symlinked.ts")),
      ).toBe(false)

      const stagedSample = path.join(stageDir, "registry/shadcn/ui/sample.ts")
      expect(fs.existsSync(stagedSample)).toBe(true)
      expect(fs.lstatSync(stagedSample).isSymbolicLink()).toBe(false)

      const stagedPkg = JSON.parse(
        fs.readFileSync(path.join(stageDir, "package.json"), "utf8"),
      ) as Record<string, unknown>
      expect(stagedPkg).not.toHaveProperty("workspaces")
      expect(stagedPkg.name).toBe("systheme")
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it("scans @systheme/time plus staged root tree and cleans up temp staging dir on success, failure, and thrown errors", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-run-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const tmpStageBase = path.join(tmpRoot, "tmp")
    fs.mkdirSync(path.join(rootDir, "registry/core"), { recursive: true })
    fs.mkdirSync(path.join(rootDir, "registry/shadcn"), { recursive: true })
    fs.mkdirSync(tmpStageBase, { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, ".deslop-please.allow"),
      "wide-directory src/components/ui/\n",
    )
    fs.writeFileSync(
      path.join(rootDir, "package.json"),
      JSON.stringify({ name: "systheme" }),
    )

    try {
      // 1. Success path cleans up temp dir and scans @systheme/time + staged root
      const calls: Array<{
        readonly args: readonly string[]
        readonly cwd: string
      }> = []
      const okStatus = runDeslopPlease({
        rootDir,
        tmpDir: tmpStageBase,
        extraArgs: ["--lang", "ts"],
        spawn: (_cmd, args, opts) => {
          calls.push({ args, cwd: opts.cwd })
          return { status: 0 }
        },
      })
      expect(okStatus).toBe(0)
      expect(calls).toHaveLength(2)
      expect(calls[0]?.args).toEqual([
        TIME_WORKSPACE_PACKAGE,
        "--lang",
        "ts",
        "--lang",
        "js",
        "--lang",
        "ts",
      ])
      expect(calls[0]?.cwd).toBe(rootDir)
      expect(calls[1]?.cwd).not.toBe(rootDir)
      expect(calls[1]?.args).toContain("--allow")
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 2. Non-zero staged exit cleans up temp dir
      const failStatus = runDeslopPlease({
        rootDir,
        tmpDir: tmpStageBase,
        spawn: (_cmd, args) => ({
          status: args[0] === TIME_WORKSPACE_PACKAGE ? 0 : 1,
        }),
      })
      expect(failStatus).toBe(1)
      expect(fs.readdirSync(tmpStageBase)).toEqual([])

      // 3. Thrown spawn error inside try still removes temp dir in finally
      const spawnSpy = vi.fn((_cmd: string, args: readonly string[]) => {
        if (args[0] === TIME_WORKSPACE_PACKAGE) {
          return { status: 0 }
        }
        return { error: new Error("boom") }
      })
      expect(() =>
        runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          spawn: spawnSpy,
        }),
      ).toThrow("boom")
      expect(fs.readdirSync(tmpStageBase)).toEqual([])
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it("merges --json and --sarif outputs from both scans into a single valid stdout document and preserves non-zero exit status", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "deslop-merge-unit-"))
    const rootDir = path.join(tmpRoot, "repo")
    const tmpStageBase = path.join(tmpRoot, "tmp")
    fs.mkdirSync(path.join(rootDir, "registry/core"), { recursive: true })
    fs.mkdirSync(tmpStageBase, { recursive: true })
    fs.writeFileSync(
      path.join(rootDir, "package.json"),
      JSON.stringify({ name: "systheme" }),
    )

    try {
      // 1. --json merges diagnostics from both invocations even when the first exits non-zero
      let jsonOut = ""
      const writeJsonSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          jsonOut += String(chunk)
          return true
        })
      let jsonStatus: number
      try {
        jsonStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--json"],
          spawn: (_cmd, args, opts) => {
            expect(opts.stdio).toEqual(["inherit", "pipe", "inherit"])
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 1,
                stdout: JSON.stringify({
                  ok: false,
                  count: 1,
                  fixed_allowed: 0,
                  diagnostics: [
                    { rule: "long-file", path: "packages/time/src/a.ts" },
                  ],
                }),
              }
            }
            return {
              status: 0,
              stdout: JSON.stringify({
                ok: true,
                count: 0,
                fixed_allowed: 2,
                diagnostics: [],
              }),
            }
          },
        })
      } finally {
        writeJsonSpy.mockRestore()
      }

      expect(jsonStatus).toBe(1)
      const parsedJson = JSON.parse(jsonOut) as {
        readonly ok: boolean
        readonly count: number
        readonly fixed_allowed: number
        readonly diagnostics: readonly unknown[]
      }
      expect(parsedJson).toEqual({
        ok: false,
        count: 1,
        fixed_allowed: 2,
        diagnostics: [{ rule: "long-file", path: "packages/time/src/a.ts" }],
      })

      // 2. --sarif merges runs/results into one valid SARIF 2.1.0 document
      let sarifOut = ""
      const writeSarifSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          sarifOut += String(chunk)
          return true
        })
      let sarifStatus: number
      try {
        sarifStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--sarif"],
          spawn: (_cmd, args, opts) => {
            expect(opts.stdio).toEqual(["inherit", "pipe", "inherit"])
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 0,
                stdout: JSON.stringify({
                  $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                  version: "2.1.0",
                  runs: [
                    {
                      tool: {
                        driver: {
                          name: "deslop-please",
                          rules: [{ id: "long-file" }],
                        },
                      },
                      results: [],
                    },
                  ],
                }),
              }
            }
            return {
              status: 1,
              stdout: JSON.stringify({
                $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                version: "2.1.0",
                runs: [
                  {
                    tool: {
                      driver: {
                        name: "deslop-please",
                        rules: [{ id: "long-file" }, { id: "wide-directory" }],
                      },
                    },
                    results: [{ ruleId: "wide-directory" }],
                  },
                ],
              }),
            }
          },
        })
      } finally {
        writeSarifSpy.mockRestore()
      }

      expect(sarifStatus).toBe(1)
      const parsedSarif = JSON.parse(sarifOut) as {
        readonly version: string
        readonly runs: ReadonlyArray<{
          readonly tool: {
            readonly driver: { readonly rules: readonly { id: string }[] }
          }
          readonly results: readonly unknown[]
        }>
      }
      expect(parsedSarif.version).toBe("2.1.0")
      expect(parsedSarif.runs).toHaveLength(1)
      expect(parsedSarif.runs[0]?.results).toEqual([
        { ruleId: "wide-directory" },
      ])
      expect(parsedSarif.runs[0]?.tool.driver.rules.map((r) => r.id)).toEqual([
        "long-file",
        "wide-directory",
      ])

      // 3. --sarif remaps result.ruleIndex against the merged rule catalog (SARIF 2.1.0 §3.27.6)
      let remappedSarifOut = ""
      const writeRemappedSpy = vi
        .spyOn(process.stdout, "write")
        .mockImplementation((chunk) => {
          remappedSarifOut += String(chunk)
          return true
        })
      let remappedStatus: number
      try {
        remappedStatus = runDeslopPlease({
          rootDir,
          tmpDir: tmpStageBase,
          extraArgs: ["--sarif"],
          spawn: (_cmd, args) => {
            if (args[0] === TIME_WORKSPACE_PACKAGE) {
              return {
                status: 1,
                stdout: JSON.stringify({
                  $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                  version: "2.1.0",
                  runs: [
                    {
                      tool: {
                        driver: {
                          name: "deslop-please",
                          rules: [{ id: "long-file" }, { id: "module-cycle" }],
                        },
                      },
                      results: [
                        {
                          ruleId: "module-cycle",
                          ruleIndex: 1,
                          message: { text: "cycle" },
                        },
                      ],
                    },
                  ],
                }),
              }
            }
            return {
              status: 1,
              stdout: JSON.stringify({
                $schema: "https://json.schemastore.org/sarif-2.1.0.json",
                version: "2.1.0",
                runs: [
                  {
                    tool: {
                      driver: {
                        name: "deslop-please",
                        rules: [{ id: "wide-directory" }, { id: "long-file" }],
                      },
                    },
                    results: [
                      {
                        ruleId: "wide-directory",
                        ruleIndex: 0,
                        message: { text: "wide" },
                      },
                      {
                        ruleId: "long-file",
                        ruleIndex: 1,
                        message: { text: "long" },
                      },
                    ],
                  },
                ],
              }),
            }
          },
        })
      } finally {
        writeRemappedSpy.mockRestore()
      }

      expect(remappedStatus).toBe(1)
      const remappedSarif = JSON.parse(remappedSarifOut) as {
        readonly runs: ReadonlyArray<{
          readonly tool: {
            readonly driver: {
              readonly rules: readonly { readonly id: string }[]
            }
          }
          readonly results: ReadonlyArray<{
            readonly ruleId: string
            readonly ruleIndex: number
          }>
        }>
      }
      const mergedRules = remappedSarif.runs[0]!.tool.driver.rules
      expect(mergedRules.map((r) => r.id)).toEqual([
        "long-file",
        "module-cycle",
        "wide-directory",
      ])
      expect(
        remappedSarif.runs[0]!.results.map((r) => ({
          ruleId: r.ruleId,
          ruleIndex: r.ruleIndex,
          resolvedId: mergedRules[r.ruleIndex]?.id,
        })),
      ).toEqual([
        { ruleId: "module-cycle", ruleIndex: 1, resolvedId: "module-cycle" },
        {
          ruleId: "wide-directory",
          ruleIndex: 2,
          resolvedId: "wide-directory",
        },
        { ruleId: "long-file", ruleIndex: 0, resolvedId: "long-file" },
      ])
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })
})

describe("Gate 9 — Recursive foundation discovery & single-pass invariant scan caches", () => {
  it("discovers nested foundation UI sub-family files recursively for layer validation", () => {
    const tmpRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-foundation-walk-"),
    )
    try {
      const foundationDir = path.join(tmpRoot, "ui", "foundation")
      const nestedDir = path.join(foundationDir, "overlay")
      fs.mkdirSync(nestedDir, { recursive: true })
      fs.writeFileSync(
        path.join(foundationDir, "responsive-overlay.tsx"),
        "export const A = 1\n",
      )
      fs.writeFileSync(
        path.join(foundationDir, "responsive-overlay.manifest.json"),
        "{}\n",
      )
      fs.writeFileSync(
        path.join(nestedDir, "overlay-shell.tsx"),
        "export const B = 2\n",
      )
      fs.writeFileSync(path.join(nestedDir, "README.md"), "# docs\n")

      const names = collectFoundationUiNames(foundationDir)
      expect([...names].sort()).toEqual(["overlay-shell", "responsive-overlay"])
      expect(
        validateLayerImport(
          "registry/shadcn/ui/foundation/responsive-overlay.tsx",
          "@/components/ui/overlay-shell",
          { foundationUiNames: names },
        ),
      ).toBeNull()
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true })
    }
  })

  it(
    "reads and JSON-parses each manifest once and reads each registry source file once across runRegistryInvariants",
    { timeout: 30_000 },
    () => {
      const manifestEntries = discoverManifestPaths()
      const workspacePkgPaths = discoverWorkspacePackageJsonPaths(ROOT_DIR)
      const registrySourcePaths = walkFiles(
        path.join(ROOT_DIR, "registry"),
      ).filter((p) => SOURCE_EXTENSIONS_RE.test(path.basename(p)))

      const readSpy = vi.spyOn(fs, "readFileSync")
      const jsonParseSpy = vi.spyOn(JSON, "parse")
      try {
        const result = runRegistryInvariants()
        expect(result.errors).toEqual([])
        expect(result.manifestCount).toBe(manifestEntries.length)

        const manifestReadCounts = new Map<string, number>()
        const sourceReadCounts = new Map<string, number>()
        for (const [rawPath] of readSpy.mock.calls) {
          const rel = toPosixPath(path.relative(ROOT_DIR, String(rawPath)))
          if (!rel.startsWith("registry/")) {
            continue
          }
          if (rel.endsWith(".manifest.json")) {
            manifestReadCounts.set(rel, (manifestReadCounts.get(rel) ?? 0) + 1)
          } else if (SOURCE_EXTENSIONS_RE.test(path.basename(rel))) {
            sourceReadCounts.set(rel, (sourceReadCounts.get(rel) ?? 0) + 1)
          }
        }

        expect(manifestReadCounts.size).toBe(manifestEntries.length)
        expect(
          [...manifestReadCounts.entries()].filter(([, count]) => count !== 1),
        ).toEqual([])

        expect(sourceReadCounts.size).toBe(registrySourcePaths.length)
        expect(
          [...sourceReadCounts.entries()].filter(([, count]) => count !== 1),
        ).toEqual([])

        // Single JSON.parse per workspace package.json + single JSON.parse per manifest
        expect(jsonParseSpy).toHaveBeenCalledTimes(
          workspacePkgPaths.length + manifestEntries.length,
        )
      } finally {
        readSpy.mockRestore()
        jsonParseSpy.mockRestore()
      }
    },
  )

  it("reuses preloaded manifests, pre-parsed ASTs, and extracted specifiers with zero disk reads in helper validators", () => {
    const syntheticPath =
      "registry/shadcn/ui/navigation/virtual-cached-module.ts"
    const manifestEntry = {
      category: "ui",
      fullPath: path.join(
        ROOT_DIR,
        "registry/shadcn/ui/navigation/virtual-cached-module.manifest.json",
      ),
      item: {
        name: "virtual-cached-module",
        type: "registry:ui",
        dependencies: [],
        registryDependencies: [],
        files: [
          {
            path: syntheticPath,
            type: "registry:ui",
            target: "@ui/virtual-cached-module.ts",
          },
        ],
      },
    }
    const parsedWithIconImport = parseWithParents(
      'import { Star } from "lucide-react"\nexport { Star }\n',
      syntheticPath,
    )
    const parsedSourceByRelPath = new Map([
      [syntheticPath, parsedWithIconImport],
    ])
    const specifiersByRelPath = new Map<string, readonly string[]>([
      [syntheticPath, []],
    ])

    const readSpy = vi.spyOn(fs, "readFileSync")
    const jsonParseSpy = vi.spyOn(JSON, "parse")
    try {
      const assembled = assembleRegistryObject({
        manifestEntries: [manifestEntry],
      })
      expect(assembled.items).toHaveLength(1)
      expect(
        validateManifestFilesCoverage(
          [manifestEntry],
          [manifestEntry.fullPath, path.join(ROOT_DIR, syntheticPath)],
          ROOT_DIR,
        ),
      ).toEqual([])

      // Pre-parsed AST cache is actively consulted without touching disk
      const astOnlyErrors = validateManifestDependencySync(assembled.items, {
        rootDir: ROOT_DIR,
        parsedSourceByRelPath,
      })
      expect(
        astOnlyErrors.some(
          (err) =>
            err.includes("lucide-react") &&
            err.includes("virtual-cached-module"),
        ),
      ).toBe(true)

      // Pre-extracted specifiers cache is reused without touching disk
      expect(
        validateManifestDependencySync(assembled.items, {
          rootDir: ROOT_DIR,
          parsedSourceByRelPath,
          specifiersByRelPath,
        }),
      ).toEqual([])

      // Capability isolation consults parsedSourceByRelPath without touching disk
      const capErrors = validateCapabilityIsolation(assembled.items, {
        rootDir: ROOT_DIR,
        rules: {
          "virtual-cached-module": {
            forbidAllNonReactPackages: true,
          },
        },
        parsedSourceByRelPath,
      })
      expect(capErrors.some((err) => err.includes("lucide-react"))).toBe(true)

      // validateSplitSurfaceCssGovernance reuses pre-parsed ASTs directly
      const preParsedBadDialog = parseWithParents(
        'import { Dialog } from "@base-ui/react/dialog"\nexport const X = () => <Dialog.Portal />\n',
        "registry/shadcn/ui/foundation/surfaces/dialog-surface.tsx",
      )
      const nonModalErrors = validateSplitSurfaceCssGovernance({
        drawerManifest: assembled.items.find(
          (item) => item.name === "drawer-surface",
        ) as Record<string, unknown> | undefined,
        sheetManifest: assembled.items.find(
          (item) => item.name === "sheet-surface",
        ) as Record<string, unknown> | undefined,
        dialogManifest: assembled.items.find(
          (item) => item.name === "dialog-surface",
        ) as Record<string, unknown> | undefined,
        popoverManifest: assembled.items.find(
          (item) => item.name === "popover-surface",
        ) as Record<string, unknown> | undefined,
        alertDrawerManifest: assembled.items.find(
          (item) => item.name === "alert-drawer-surface",
        ) as Record<string, unknown> | undefined,
        drawerKeyboardShellManifest: assembled.items.find(
          (item) => item.name === "drawer-keyboard-shell",
        ) as Record<string, unknown> | undefined,
        alertDrawerOverlayManifest: assembled.items.find(
          (item) => item.name === "alert-drawer",
        ) as Record<string, unknown> | undefined,
        sheetSource: "",
        dialogSource: "",
        indexCssSource:
          '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal]) { display: none; }',
        parsedSheetSource: parseWithParents(
          "export const ok = 1\n",
          "registry/shadcn/ui/foundation/surfaces/sheet-surface.tsx",
        ),
        parsedDialogSource: preParsedBadDialog,
      })
      expect(nonModalErrors.some((err) => err.includes("Dialog.Portal"))).toBe(
        true,
      )

      expect(readSpy).not.toHaveBeenCalled()
      expect(jsonParseSpy).not.toHaveBeenCalled()
    } finally {
      readSpy.mockRestore()
      jsonParseSpy.mockRestore()
    }
  })
})
