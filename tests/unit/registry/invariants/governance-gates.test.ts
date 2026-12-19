import ts from "typescript"
import { describe, expect, it } from "vitest"

import { resolveLexicalBindings } from "../../../../scripts/lib/invariants/ast-inspector.mjs"
import { validateRscBoundaryPurity } from "../../../../scripts/lib/invariants/governance-invariants.mjs"
import {
  inspectPlaygroundSourceFile,
  inspectRegistrySourceFile,
} from "../../../../scripts/lib/invariants/source-inspection.mjs"
import {
  parseWithParents,
  unwrapTypeExpressions,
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
    const errors = inspectRegistrySourceFile(
      badSource,
      "registry/core/hooks/use-probe.ts",
    ).errors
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
      inspectRegistrySourceFile(safeSource, "registry/core/hooks/use-safe.ts")
        .errors,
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
    const errors = inspectRegistrySourceFile(
      badSource,
      "registry/shadcn/ui/bad.tsx",
    ).errors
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
    expect(
      inspectRegistrySourceFile(safeSource, "registry/shadcn/ui/safe.tsx")
        .errors,
    ).toEqual([])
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
    const errors = inspectRegistrySourceFile(
      badSource,
      "registry/shadcn/ui/overlays/bad-children.tsx",
    ).errors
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
      inspectRegistrySourceFile(
        safeSource,
        "registry/shadcn/ui/overlays/safe-children.tsx",
      ).errors,
    ).toEqual([])

    const letAliasBad = `
      import * as React from "react"
      export function BadLet(props: { children: unknown }) {
        let R = React
        return R.Children.toArray(props.children)
      }
    `
    const letAliasErrors = inspectRegistrySourceFile(
      letAliasBad,
      "registry/shadcn/ui/overlays/bad-let-children.tsx",
    ).errors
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
      inspectRegistrySourceFile(
        reassignedLetSafe,
        "registry/shadcn/ui/overlays/safe-reassigned-let.tsx",
      ).errors,
    ).toEqual([])
  })

  it("scans registry/shadcn/examples/ and registry/core/hooks/ in [no-base-ui-data-selected-variant]", () => {
    const bad = `export const CLS = "data-selected:bg-primary"`
    expect(
      inspectRegistrySourceFile(
        bad,
        "registry/shadcn/examples/pickers/demo.tsx",
      ).errors,
    ).toHaveLength(1)
    expect(
      inspectRegistrySourceFile(bad, "registry/core/hooks/use-demo.ts").errors,
    ).toHaveLength(1)
    expect(
      inspectRegistrySourceFile(bad, "src/components/ui/item.tsx").errors,
    ).toEqual([])
  })

  it("rejects angle-bracket <never> assertions in .ts files while ignoring generic <never> type arguments", () => {
    const badTs = `export const a = <never>value\nexport const b = value as never`
    const errors = inspectRegistrySourceFile(
      badTs,
      "registry/core/lib/bad.ts",
    ).errors
    expect(errors).toHaveLength(2)
    expect(errors.every((e) => e.includes("[no-as-never]"))).toBe(true)

    const safeTs = `export const empty = new Set<never>()\nexport type None = Promise<never>`
    expect(
      inspectRegistrySourceFile(safeTs, "registry/core/lib/safe.ts").errors,
    ).toEqual([])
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
    const errors = inspectRegistrySourceFile(
      badSource,
      "registry/shadcn/ui/overlays/bad-overflow-y.tsx",
    ).errors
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
      inspectRegistrySourceFile(
        goodSource,
        "registry/shadcn/ui/overlays/good-overflow-y.tsx",
      ).errors,
    ).toEqual([])
  })

  it("catches 2+-level member chains in [no-testid] and [no-direct-match-media] while respecting shadowing", () => {
    const nestedTestId = `
      const KEYS = { nested: { attr: "data-testid", dataKey: "testid" } } as const
      export function Bad(el: HTMLElement) {
        const obj = { [KEYS.nested.attr]: "1" }
        el.setAttribute(KEYS.nested.attr, "2")
        el.dataset[KEYS.nested.dataKey] = "3"
        return obj
      }
      export function Shadowed(KEYS: Record<string, any>, el: HTMLElement) {
        el.setAttribute(KEYS.nested.attr, "ok")
        el.dataset[KEYS.nested.dataKey] = "ok"
        return { [KEYS.nested.attr]: "ok" }
      }
    `
    expect(
      inspectRegistrySourceFile(
        nestedTestId,
        "registry/shadcn/ui/nested-testid.tsx",
      ).errors,
    ).toHaveLength(3)

    const nestedMatchMedia = `
      const KEYS = { nested: { mm: "matchMedia" } } as const
      export function Bad() {
        const { [KEYS.nested.mm]: mm } = window
        window[KEYS.nested.mm]("(min-width: 768px)")
        mm("(hover: hover)")
      }
      export function Shadowed(KEYS: Record<string, any>) {
        window[KEYS.nested.mm]("(min-width: 768px)")
      }
    `
    expect(
      inspectRegistrySourceFile(
        nestedMatchMedia,
        "registry/core/hooks/use-nested-mm.ts",
      ).errors,
    ).toHaveLength(2)
  })

  it("prevents static-block and namespace hoisted var leakage in [no-direct-match-media]", () => {
    const leakySource = `
      class Probe {
        static {
          var window = { matchMedia: () => null }
          void window
        }
      }
      namespace Foo {
        var self = { matchMedia: () => null }
        void self
      }
      export function leak() {
        window.matchMedia("(min-width: 768px)")
        self.matchMedia("(hover: hover)")
        return Probe
      }
    `
    expect(
      inspectRegistrySourceFile(
        leakySource,
        "registry/core/hooks/use-var-boundary.ts",
      ).errors,
    ).toHaveLength(2)

    const safeScopedSource = `
      class Probe {
        static {
          if (Math.random() > 0.5) {
            var window = { matchMedia: () => null }
          }
          window.matchMedia("(min-width: 768px)")
        }
      }
      namespace Foo {
        if (Math.random() > 0.5) {
          var window = { matchMedia: () => null }
        }
        window.matchMedia("(min-width: 768px)")
      }
      export { Probe }
    `
    expect(
      inspectRegistrySourceFile(
        safeScopedSource,
        "registry/core/hooks/use-var-boundary-safe.ts",
      ).errors,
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

  it("distinguishes client references from erased aliases at a server boundary", () => {
    const errors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/importer.ts",
        source: [
          'import R = require("react")',
          "R.useState(0)",
          'import(("@/lib/client" as const))',
          'import type Client = require("@/lib/client")',
          "function local(R: { useState(): void }) { R.useState() }",
        ].join("\n"),
      },
      { relPath: "registry/core/lib/client.ts", source: '"use client"' },
    ])
    expect(errors).toEqual([
      expect.stringContaining("importer.ts:2"),
      expect.stringContaining("importer.ts:3"),
    ])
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

  it("forbids 'use client', React, Base UI, and date-fns imports in the date-time resolver", () => {
    const bad = `
      "use client"
      import type { ReactNode } from "react"
      import { createPortal } from "react-dom"
      import { Dialog } from "@base-ui/react/dialog"
      import { addDays } from "date-fns/addDays"
      export type X = ReactNode
      export const refs = [createPortal, Dialog, addDays]
    `
    const allErrors = inspectRegistrySourceFile(
      bad,
      "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts",
    ).errors
    const errors = allErrors.filter((e) => e.includes("[rsc-boundary-purity]"))
    expect(errors).toHaveLength(5)
    expect(errors.every((e) => e.includes("[rsc-boundary-purity]"))).toBe(true)

    expect(
      inspectRegistrySourceFile(
        `// "use client" in comment\nimport { toZoned } from "@internationalized/date"\nexport { toZoned }`,
        "registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts",
      ).errors,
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

  it("handles hoisting-boundary var reassignments and sibling redeclarations in [rsc-boundary-purity]", () => {
    const safeVarEntries = [
      {
        relPath: "registry/core/lib/var-reassigned-outside-if.ts",
        source: `
          import * as React from "react"
          export function f(cond: boolean, mock: { useState: (n: number) => number }) {
            if (cond) {
              var R: { useState: (n: number) => number } = React
              return R.useState(0)
            }
            R = mock
            return 0
          }
        `,
      },
      {
        relPath: "registry/core/lib/var-redeclared-sibling-if.ts",
        source: `
          import * as React from "react"
          export function f(cond: boolean, mock: { useState: (n: number) => number }) {
            if (cond) {
              var R: { useState: (n: number) => number } = React
              return R.useState(0)
            }
            if (!cond) {
              var R = mock
              void R
            }
            return 0
          }
        `,
      },
      {
        relPath: "registry/core/lib/var-try-reassigned.ts",
        source: `
          import * as React from "react"
          export function f(mock: { useState: (n: number) => number }) {
            try {
              var R: { useState: (n: number) => number } = React
              return R.useState(0)
            } catch {
              R = mock
              return 0
            }
          }
        `,
      },
    ]
    expect(validateRscBoundaryPurity(safeVarEntries)).toEqual([])

    // Positive control: single unreassigned block-nested var pointing to React IS caught
    const badVarErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/var-single-if.ts",
        source: `
          import * as React from "react"
          export function f(cond: boolean) {
            if (cond) {
              var R = React
              return R.useState(0)
            }
            return 0
          }
        `,
      },
    ])
    expect(badVarErrors).toHaveLength(1)
  })

  it("does not false-positive when a namespace ModuleBlock shadows a React import via import-equals", () => {
    const errors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/namespace-shadowed-react.ts",
        source: `
          import * as React from "react"
          namespace Other {
            export const Fake = { useState: (n: number) => n }
          }
          namespace Local {
            import React = Other.Fake
            export const x = React.useState(0)
          }
          export const Frag = React.Fragment
          export { Local }
        `,
      },
    ])
    expect(errors).toEqual([])
  })

  it("handles for-of/for-in reassignment targets and switch CaseBlock shared lexical shadowing in [rsc-boundary-purity]", () => {
    const safeErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/for-of-reassigned.ts",
        source: `
          import * as React from "react"
          export function f(mocks: { useState: (n: number) => number }[]) {
            let R: { useState: (n: number) => number } = React
            for (R of mocks) {}
            return R.useState(0)
          }
        `,
      },
      {
        relPath: "registry/core/lib/for-in-reassigned.ts",
        source: `
          import * as React from "react"
          export function f(keys: Record<string, unknown>) {
            let R: unknown = React
            for (R in keys) {}
            return (R as { useState: (n: number) => number }).useState(0)
          }
        `,
      },
      {
        relPath: "registry/core/lib/switch-shared-case-block.ts",
        source: `
          import * as React from "react"
          export function f(kind: number, mock: { useState: (n: number) => number }) {
            switch (kind) {
              case 1:
                const React = mock
                return React.useState(0)
              case 2:
                return React.useState(0)
            }
            return 0
          }
        `,
      },
    ])
    expect(safeErrors).toEqual([])

    // Positive controls: loop-scoped const does not reassign outer R, and block-scoped case 1 does not shadow case 2
    const badErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/for-of-shadowed-loop-var.ts",
        source: `
          import * as React from "react"
          export function f(mocks: { useState: (n: number) => number }[]) {
            let R = React
            for (const R of mocks) {
              void R
            }
            return R.useState(0)
          }
        `,
      },
      {
        relPath: "registry/core/lib/switch-block-isolated.ts",
        source: `
          import * as React from "react"
          export function f(kind: number, mock: { useState: (n: number) => number }) {
            switch (kind) {
              case 1: {
                const React = mock
                return React.useState(0)
              }
              case 2:
                return React.useState(0)
            }
            return 0
          }
        `,
      },
    ])
    expect(badErrors).toHaveLength(2)
  })
})

describe("Gate 3 — [stock-first-zero-restyle]", () => {
  it("distinguishes dynamic import templates from type and value templates in Core and UI", () => {
    const source = [
      "type T = `prefix${string} text-sm animate-spin`",
      "const lazy = () => import(`prefix${name} text-sm animate-spin`)",
      "const value = `prefix${name} text-sm animate-spin`",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(source, "registry/core/lib/sample.ts").errors,
    ).toEqual([expect.stringContaining("sample.ts:3")])
    expect(
      inspectRegistrySourceFile(
        source,
        "registry/shadcn/ui/controls/sample.tsx",
      ).errors,
    ).toEqual([
      expect.stringContaining("sample.tsx:2"),
      expect.stringContaining("sample.tsx:3"),
    ])
  })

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
    const uiErrors = inspectRegistrySourceFile(
      badUi,
      "registry/shadcn/ui/pickers/bad.tsx",
    ).errors
    // 4 raw JSX tags (button, label, hr, hr) + animate-spin + bg-input/30 + border-input/30 + rounded-[min(...)] + **:data-[slot=button]:px-2 + 3 dark: color tokens = 12
    expect(uiErrors).toHaveLength(12)
    expect(
      uiErrors.every((e) => e.includes("[stock-first-zero-restyle]")),
    ).toBe(true)

    const badExample = `export function Demo() { return <label>Time</label> }`
    expect(
      inspectRegistrySourceFile(
        badExample,
        "registry/shadcn/examples/pickers/time/demo.tsx",
      ).errors,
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
      inspectRegistrySourceFile(
        safeSource,
        "registry/shadcn/ui/overlays/safe.tsx",
      ).errors,
    ).toEqual([])
    expect(
      inspectRegistrySourceFile(
        `export function H() { return <button /> }`,
        "registry/core/lib/helper.tsx",
      ).errors.filter((e) => e.includes("[stock-first-zero-restyle]")),
    ).toEqual([])
    expect(
      inspectPlaygroundSourceFile(
        `export function D() { return <button /> }`,
        "apps/docs/src/playgrounds/navbar-playground.tsx",
      ).errors,
    ).toEqual([])
  })

  it("treats import-equals require specifiers as declaration context in [stock-first-zero-restyle]", () => {
    const safeImportEquals = [
      'import spinner = require("animate-spin")',
      "export { spinner }",
    ].join("\n")
    expect(
      inspectRegistrySourceFile(
        safeImportEquals,
        "registry/shadcn/ui/controls/import-eq.ts",
      ).errors,
    ).toEqual([])

    const badValueAsConst = ['export const cls = "animate-spin" as const'].join(
      "\n",
    )
    expect(
      inspectRegistrySourceFile(
        badValueAsConst,
        "registry/shadcn/ui/controls/value-as-const.ts",
      ).errors,
    ).toHaveLength(1)
  })
})

describe("Unified lexical API usage tracking", () => {
  it("tracks destructured-vs-invoked bindings per property path across RSC, static JSX, and matchMedia without suppressing uninvoked siblings", () => {
    // 1. Static JSX: calling one destructured sibling must NOT suppress an uninvoked sibling in the same declaration,
    // computed-key helper calls are caught, and chained destructuring through as/satisfies emits call errors without duplicates.
    const jsxSiblingAndComputed = `
      import * as R from "react"
      const HELPER_KEY = "containsElementOfType" as const
      export function BadSiblings(props: { children: unknown; helpers: Record<string, (c: unknown) => unknown> }) {
        const { map, forEach } = React.Children
        const { Children: C } = R as typeof R
        const { toArray: ta } = C satisfies typeof R.Children
        void forEach
        return [
          map(props.children, (x: unknown) => x),
          ta(props.children),
          ta(props.children),
          props.helpers[HELPER_KEY](props.children),
        ]
      }
      export function SafeShadowed(
        HELPER_KEY: string,
        React: { Children: { map: (c: unknown, fn: (x: unknown) => unknown) => unknown; forEach: (c: unknown, fn: (x: unknown) => unknown) => unknown } },
        helpers: Record<string, (c: unknown) => unknown>,
      ) {
        const { map, forEach } = React.Children
        void forEach
        return [map(null, (x) => x), helpers[HELPER_KEY](null)]
      }
    `
    const jsxErrors = inspectRegistrySourceFile(
      jsxSiblingAndComputed,
      "registry/shadcn/ui/overlays/sibling-children.tsx",
    ).errors
    // Expect 5 errors: map() call, uninvoked forEach destructuring, 2× ta() calls (no duplicate C/ta destructuring errors), helpers[HELPER_KEY]() call
    expect(jsxErrors).toHaveLength(5)
    expect(
      jsxErrors.filter((e) => e.includes('destructured "Children.forEach"')),
    ).toHaveLength(1)
    expect(
      jsxErrors.filter((e) => e.includes('call "Children.toArray()"')),
    ).toHaveLength(2)
    expect(
      jsxErrors.filter((e) => e.includes('call "containsElementOfType()"')),
    ).toHaveLength(1)

    // 2. Direct matchMedia: calling one destructured matchMedia must NOT suppress a nested uninvoked sibling in the same declaration.
    const mmSibling = `
      export function BadMm() {
        const { matchMedia: mm1, self: { matchMedia: mm2 } } = window as typeof window
        void mm2
        mm1("(min-width: 768px)")
        mm1("(hover: hover)")
      }
      export function SafeMm(window: { matchMedia: (q: string) => unknown; self: { matchMedia: (q: string) => unknown } }) {
        const { matchMedia: mm1, self: { matchMedia: mm2 } } = window
        void mm2
        mm1("(min-width: 768px)")
      }
    `
    const mmErrors = inspectRegistrySourceFile(
      mmSibling,
      "registry/core/hooks/use-sibling-mm.ts",
    ).errors
    // Expect 3 errors: 2× mm1() calls + 1 uninvoked mm2 destructuring
    expect(mmErrors).toHaveLength(3)
    expect(mmErrors.filter((e) => e.includes("Destructuring"))).toHaveLength(1)
    expect(mmErrors.filter((e) => e.includes('Direct "mm1()"'))).toHaveLength(2)

    // 3. RSC boundary purity: same per-path behavior for destructured client hooks.
    const rscSibling = `
      import * as React from "react"
      export function useBad() {
        const { useState, useEffect } = React as typeof React
        void useEffect
        return [useState(0), useState(1)]
      }
      export function safeShadow(React: { useState: (n: number) => number; useEffect: () => void }) {
        const { useState, useEffect } = React
        void useEffect
        return useState(0)
      }
    `
    const rscErrors = validateRscBoundaryPurity([
      {
        relPath: "registry/core/lib/sibling-rsc.ts",
        source: rscSibling,
      },
    ])
    // Expect 3 errors: 2× useState() calls + 1 uninvoked React.useEffect destructuring
    expect(rscErrors).toHaveLength(3)
    expect(
      rscErrors.filter((e) =>
        e.includes('destructures client React API "React.useEffect"'),
      ),
    ).toHaveLength(1)
    expect(
      rscErrors.filter((e) =>
        e.includes('calls client React API "useState()"'),
      ),
    ).toHaveLength(2)
  })
})

describe("Shared per-file inspectRegistrySourceFile pipeline", () => {
  it("runs all per-file validators with a single full-AST walk, cached imports, and identical diagnostics to standalone calls", () => {
    const relPath = "registry/shadcn/ui/navigation/navbar/sample-bar.tsx"
    const source = `
      import * as React from "react"
      import { mergeProps } from "@base-ui/react/merge-props"
      export function Sample({ style }: { style?: React.CSSProperties }) {
        const [count] = React.useState(0)
        const mm = window.matchMedia("(min-width: 768px)")
        const kids = React.Children.toArray(null)
        const merged = mergeProps({ style })
        const badCast = count as never
        return (
          <div className="overflow-y-auto data-selected:bg-primary transition-all scaleX(1.2)" data-testid="bad">
            <button type="button">{String(badCast)}{String(mm)}{String(kids)}{String(merged)}</button>
            <DialogContent data-slot="custom" />
            <Separator orientation="vertical" className="h-4" />
            <TemporalPickerFooter className="pb-[env(safe-area-inset-bottom)]" />
          </div>
        )
      }
    `
    const barIndicatorFiles = new Set([relPath])

    function countRootAstWalks(sourceFile: ts.SourceFile) {
      const originalEof = sourceFile.endOfFileToken
      let count = 0
      Object.defineProperty(sourceFile, "endOfFileToken", {
        configurable: true,
        get() {
          count += 1
          return originalEof
        },
      })
      return () => count
    }

    const parsedSourceFile = parseWithParents(source, relPath)
    const getRootWalkCount = countRootAstWalks(parsedSourceFile)
    const inspected = inspectRegistrySourceFile(source, relPath, {
      barIndicatorFiles,
      parsedSourceFile,
    })
    const rscErrors = validateRscBoundaryPurity([inspected])

    // All 16 per-file validators (15 in inspectRegistrySourceFile + validateRscBoundaryPurity) share exactly 1 full-AST traversal
    expect(getRootWalkCount()).toBe(1)
    // Negative control: one extra ts.forEachChild(sourceFile) increments the counter by 1
    ts.forEachChild(parsedSourceFile, () => undefined)
    expect(getRootWalkCount()).toBe(2)

    expect(inspected.specifiers).toEqual([
      "react",
      "@base-ui/react/merge-props",
    ])
    expect(inspected.errors).toEqual(
      inspectRegistrySourceFile(source, relPath, { barIndicatorFiles }).errors,
    )
    expect(rscErrors).toEqual(validateRscBoundaryPurity([{ relPath, source }]))

    const byTag = (tag: string) =>
      inspected.errors.filter((error) => error.includes(tag))

    // Ensure the fixture actually exercised violations across rules (non-vacuous)
    expect(byTag("[stock-first-zero-restyle]").length).toBeGreaterThan(0)
    expect(byTag("[no-base-ui-data-selected-variant]").length).toBeGreaterThan(
      0,
    )
    expect(
      byTag("[no-overlay-shell-data-slot-override]").length,
    ).toBeGreaterThan(0)
    expect(byTag("[vertical-separator-alignment]").length).toBeGreaterThan(0)
    expect(
      byTag("[overflow-y-auto-horizontal-clearance]").length,
    ).toBeGreaterThan(0)
    expect(byTag("[adr-0012-bar-css]")).toHaveLength(2)
    expect(byTag("[no-static-jsx-inspection]").length).toBeGreaterThan(0)
    expect(byTag("[picker-zone-no-inset-override]").length).toBeGreaterThan(0)
    expect(byTag("[no-direct-match-media]").length).toBeGreaterThan(0)
    expect(byTag("[no-as-never]").length).toBeGreaterThan(0)
    expect(byTag("[no-testid]").length).toBeGreaterThan(0)
    expect(byTag("[no-merge-props-undefined-keys]").length).toBeGreaterThan(0)
    expect(rscErrors.length).toBeGreaterThan(0)

    // Core file also runs through inspectRegistrySourceFile with 1 root AST walk and parity with standalone call
    const coreRel = "registry/core/lib/sample-core.ts"
    const coreSource = `
      import { Button } from "@/components/ui/button"
      export const BAD = "bg-primary text-sm"
      export function run(el: HTMLElement) {
        el.style.setProperty("--color-brand", "red")
        return Button
      }
    `
    const coreParsed = parseWithParents(coreSource, coreRel)
    const getCoreWalkCount = countRootAstWalks(coreParsed)
    const coreInspected = inspectRegistrySourceFile(coreSource, coreRel, {
      parsedSourceFile: coreParsed,
    })
    expect(getCoreWalkCount()).toBe(1)
    expect(coreInspected.errors).toEqual(
      inspectRegistrySourceFile(coreSource, coreRel).errors,
    )
    expect(coreInspected.errors).toHaveLength(3)
  })

  it("bans direct useLayoutEffect calls across registry/** while allowing SSR-safe shims and parameter shadowing", () => {
    const relPath = "registry/shadcn/ui/navigation/sample.tsx"
    const violations = [
      'import * as React from "react"',
      'import { useLayoutEffect, useLayoutEffect as useLE } from "react"',
      "const le = useLayoutEffect",
      'const key = "useLayoutEffect" as const',
      "export function Bad() {",
      "  const { useLayoutEffect: destructured } = React",
      "  useLayoutEffect(() => {}, [])",
      "  useLE(() => {}, [])",
      "  React.useLayoutEffect(() => {}, [])",
      "  React[key](() => {}, [])",
      "  destructured(() => {}, [])",
      "  le(() => {}, [])",
      "  ;(useLayoutEffect as typeof React.useEffect)(() => {}, [])",
      "  return null",
      "}",
    ].join("\n")

    const errors = inspectRegistrySourceFile(violations, relPath).errors.filter(
      (e) => e.includes("[no-raw-use-layout-effect]"),
    )
    expect(errors).toHaveLength(7)

    const allowed = [
      'import { useEffect, useLayoutEffect } from "react"',
      'import { useIsomorphicLayoutEffect } from "@/lib/react-utils"',
      'const useSafeLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect',
      "export function Good(useLayoutEffect: (cb: () => void) => void) {",
      "  useLayoutEffect(() => {})",
      "  useSafeLayoutEffect(() => {}, [])",
      "  useIsomorphicLayoutEffect(() => {}, [])",
      "  return null",
      "}",
    ].join("\n")

    expect(
      inspectRegistrySourceFile(allowed, relPath).errors.filter((e) =>
        e.includes("[no-raw-use-layout-effect]"),
      ),
    ).toEqual([])
  })
})
