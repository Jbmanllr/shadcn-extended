import ts from "typescript"
import { describe, expect, it } from "vitest"

import {
  collectDestructuredPaths,
  collectFileImports,
  collectJsxProps,
  getMemberKey,
  isStringChunkNode,
  resolveLexicalReference,
  resolveStaticKeyExpr,
  stringChunkContext,
  unwrapEnclosingTypeWrappers,
} from "../../../../scripts/lib/invariants/ast-inspector.mjs"
import {
  parseWithParents,
  unwrapTypeExpressions,
} from "../../../../scripts/lib/registry-scan.mjs"

function findLastCallCallee(sourceFile: ts.SourceFile): ts.Expression {
  let found: ts.Expression | undefined
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      found = node.expression
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  if (!found) {
    throw new Error("Expected CallExpression in fixture")
  }
  return found
}

function findJsxElements(
  sourceFile: ts.SourceFile,
): (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] {
  const elements: (ts.JsxOpeningElement | ts.JsxSelfClosingElement)[] = []
  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      elements.push(node)
    }
    ts.forEachChild(node, visit)
  }
  visit(sourceFile)
  return elements
}

describe("ast-inspector — lexical reference-origin resolver", () => {
  it("collects value imports across default, namespace, named, aliased, and import-equals while ignoring type-only imports", () => {
    const sf = parseWithParents(
      [
        'import React, { useState, useRef as refHook, type ReactNode } from "react"',
        'import * as ReactDOM from "react-dom"',
        'import MP = require("@base-ui/react/merge-props")',
        'import type { Dialog } from "@base-ui/react/dialog"',
        'import type Erased = require("@/lib/client")',
      ].join("\n"),
      "registry/core/lib/imports.ts",
    )

    const imports = collectFileImports(sf)
    expect(imports.get("React")).toMatchObject({
      kind: "import-default",
      module: "react",
      localName: "React",
    })
    expect(imports.get("useState")).toMatchObject({
      kind: "import-named",
      module: "react",
      importedName: "useState",
      localName: "useState",
    })
    expect(imports.get("refHook")).toMatchObject({
      kind: "import-named",
      module: "react",
      importedName: "useRef",
      localName: "refHook",
    })
    expect(imports.get("ReactDOM")).toMatchObject({
      kind: "import-namespace",
      module: "react-dom",
      localName: "ReactDOM",
    })
    expect(imports.get("MP")).toMatchObject({
      kind: "import-equals",
      module: "@base-ui/react/merge-props",
      localName: "MP",
    })
    expect(imports.has("ReactNode")).toBe(false)
    expect(imports.has("Dialog")).toBe(false)
    expect(imports.has("Erased")).toBe(false)
  })

  it("traces member access, computed const keys, type wrappers, destructuring, and lexical aliases back to canonical origins with declaration steps", () => {
    const sf = parseWithParents(
      [
        'import * as R from "react"',
        'const CH_KEY = ("Children" as const) satisfies string',
        'const MAP_KEY = "map" as const',
        "export function run(xs: unknown) {",
        "  const alias = (R as typeof R)",
        "  const { [CH_KEY]: { [MAP_KEY]: mapChildren } } = alias",
        "  const fn = mapChildren!",
        "  return fn(xs)",
        "}",
      ].join("\n"),
      "registry/shadcn/ui/sample.ts",
    )

    const imports = collectFileImports(sf)
    const ref = resolveLexicalReference(findLastCallCallee(sf), imports)
    expect(ref).not.toBeNull()
    expect(ref?.root).toMatchObject({
      kind: "import-namespace",
      module: "react",
      localName: "R",
    })
    expect(ref?.path).toEqual(["Children", "map"])
    expect(ref?.steps.map((step) => step.propertyPath)).toEqual([
      [],
      ["Children", "map"],
      [],
    ])
  })

  it("distinguishes globals from shadowed locals, reassigned lets, unrelated imports, and arbitrary expressions", () => {
    const globalSf = parseWithParents(
      [
        'const KEY = "matchMedia" as const',
        "const w = (globalThis as typeof globalThis).window",
        "const { [KEY]: mm } = w",
        "mm('(min-width: 768px)')",
      ].join("\n"),
      "registry/core/lib/global.ts",
    )
    const globalRef = resolveLexicalReference(
      findLastCallCallee(globalSf),
      collectFileImports(globalSf),
    )
    expect(globalRef?.root).toMatchObject({
      kind: "global",
      name: "globalThis",
    })
    expect(globalRef?.path).toEqual(["window", "matchMedia"])

    const shadowedSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(React: { useState: () => void }) {",
        "  const { useState } = React",
        "  return useState()",
        "}",
      ].join("\n"),
      "registry/core/lib/shadowed.ts",
    )
    const shadowedRef = resolveLexicalReference(
      findLastCallCallee(shadowedSf),
      collectFileImports(shadowedSf),
    )
    expect(shadowedRef?.root).toMatchObject({
      kind: "local",
      name: "React",
    })
    expect(shadowedRef?.path).toEqual(["useState"])

    const reassignedSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(mock: { useState: () => void }) {",
        "  let R: { useState: () => void } = React",
        "  R = mock",
        "  return R.useState()",
        "}",
      ].join("\n"),
      "registry/core/lib/reassigned.ts",
    )
    const reassignedRef = resolveLexicalReference(
      findLastCallCallee(reassignedSf),
      collectFileImports(reassignedSf),
    )
    expect(reassignedRef?.root).toMatchObject({
      kind: "local",
      name: "R",
    })
    expect(reassignedRef?.path).toEqual(["useState"])

    const exprSf = parseWithParents(
      [
        "export function f(getEl: () => HTMLElement) {",
        "  const { dataset } = getEl()",
        "  return dataset.testid()",
        "}",
      ].join("\n"),
      "registry/shadcn/ui/expr.ts",
    )
    const exprRef = resolveLexicalReference(
      findLastCallCallee(exprSf),
      collectFileImports(exprSf),
    )
    expect(exprRef?.root.kind).toBe("expression")
    expect(exprRef?.path).toEqual(["dataset", "testid"])

    // Self-referential lexical cycle terminates cleanly without throwing
    const cycleSf = parseWithParents(
      [
        "export function f() {",
        "  const a: any = b",
        "  const b: any = a",
        "  return a.matchMedia()",
        "}",
      ].join("\n"),
      "registry/core/lib/cycle.ts",
    )
    const cycleRef = resolveLexicalReference(
      findLastCallCallee(cycleSf),
      collectFileImports(cycleSf),
    )
    expect(cycleRef?.root.kind).toBe("expression")
    expect(cycleRef?.path).toEqual(["matchMedia"])
  })

  it("treats imported identifiers as non-global even when imports map is omitted", () => {
    const sf = parseWithParents(
      [
        'import matchMedia = require("./mock-mm")',
        'matchMedia("(min-width: 1px)")',
      ].join("\n"),
      "registry/core/lib/import-eq-shadow.ts",
    )
    const refWithoutImports = resolveLexicalReference(findLastCallCallee(sf))
    expect(refWithoutImports?.root.kind).toBe("local")

    const refWithImports = resolveLexicalReference(
      findLastCallCallee(sf),
      collectFileImports(sf),
    )
    expect(refWithImports?.root).toMatchObject({
      kind: "import-equals",
      module: "./mock-mm",
      localName: "matchMedia",
    })
  })

  it("isolates hoisted var declarations inside class static blocks and namespaces while checking var reassignments and redeclarations across the enclosing hoisting boundary", () => {
    // static { var window } does not leak to outer scope
    const staticLeakSf = parseWithParents(
      [
        "class C {",
        "  static {",
        "    var window = { matchMedia: () => null }",
        "    void window",
        "  }",
        "}",
        'window.matchMedia("(min-width: 768px)")',
      ].join("\n"),
      "registry/core/lib/static-var.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(staticLeakSf),
        collectFileImports(staticLeakSf),
      )?.root,
    ).toMatchObject({ kind: "global", name: "window" })

    // var hoisted inside a nested if within static {} shadows window inside that static block
    const staticInnerSf = parseWithParents(
      [
        "class C {",
        "  static {",
        "    if (Math.random() > 0.5) {",
        "      var window = { matchMedia: () => null }",
        "    }",
        '    window.matchMedia("(min-width: 768px)")',
        "  }",
        "}",
      ].join("\n"),
      "registry/core/lib/static-inner-var.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(staticInnerSf),
        collectFileImports(staticInnerSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "window" })

    // namespace Foo { var window } does not leak to outer scope
    const nsLeakSf = parseWithParents(
      [
        "namespace Foo {",
        "  var window = { matchMedia: () => null }",
        "  void window",
        "}",
        'window.matchMedia("(min-width: 768px)")',
      ].join("\n"),
      "registry/core/lib/ns-var.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(nsLeakSf),
        collectFileImports(nsLeakSf),
      )?.root,
    ).toMatchObject({ kind: "global", name: "window" })

    // Block-nested var reassigned outside if block -> local
    const reassignedOutsideSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(cond: boolean, mock: { useState: (n: number) => number }) {",
        "  if (cond) {",
        "    var R: { useState: (n: number) => number } = React",
        "    return R.useState(0)",
        "  }",
        "  R = mock",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/var-reassigned-outside.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(reassignedOutsideSf),
        collectFileImports(reassignedOutsideSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    // Block-nested var reassigned inside same if block -> local
    const reassignedInsideSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(cond: boolean, mock: { useState: (n: number) => number }) {",
        "  if (cond) {",
        "    var R: { useState: (n: number) => number } = React",
        "    R = mock",
        "    return R.useState(0)",
        "  }",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/var-reassigned-inside.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(reassignedInsideSf),
        collectFileImports(reassignedInsideSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    // Block-nested var redeclared in sibling if block -> local
    const redeclaredSiblingSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(cond: boolean, mock: { useState: (n: number) => number }) {",
        "  if (cond) {",
        "    var R: { useState: (n: number) => number } = React",
        "    return R.useState(0)",
        "  }",
        "  if (!cond) {",
        "    var R = mock",
        "    void R",
        "  }",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/var-redeclared-sibling.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(redeclaredSiblingSf),
        collectFileImports(redeclaredSiblingSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    // for (var R = React; ...) reassigned outside loop -> local
    const forVarReassignedSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(cond: boolean, mock: { useState: (n: number) => number }) {",
        "  for (var R: { useState: (n: number) => number } = React; cond; ) {",
        "    return R.useState(0)",
        "  }",
        "  R = mock",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/for-var-reassigned.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(forVarReassignedSf),
        collectFileImports(forVarReassignedSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    // Single unreassigned block-nested var still resolves to React
    const singleUnreassignedSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(cond: boolean) {",
        "  if (cond) {",
        "    var R = React",
        "    return R.useState(0)",
        "  }",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/var-single.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(singleUnreassignedSf),
        collectFileImports(singleUnreassignedSf),
      )?.root,
    ).toMatchObject({
      kind: "import-namespace",
      module: "react",
      localName: "React",
    })
  })

  it("shadows top-level file imports with local ModuleBlock import declarations and non-external import-equals aliases", () => {
    const nsImportEqualsSf = parseWithParents(
      [
        'import * as React from "react"',
        "namespace Other {",
        "  export const Fake = { useState: (n: number) => n }",
        "}",
        "namespace Local {",
        "  import React = Other.Fake",
        "  export const x = React.useState(0)",
        "}",
      ].join("\n"),
      "registry/core/lib/module-block-import-equals.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(nsImportEqualsSf),
        collectFileImports(nsImportEqualsSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "React" })

    const ambientModuleSf = parseWithParents(
      [
        'import * as React from "react"',
        'declare module "custom-local" {',
        '  import * as React from "fake-react"',
        "  export const x = React.useState(0)",
        "}",
      ].join("\n"),
      "registry/core/lib/module-block-import-decl.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(ambientModuleSf),
        collectFileImports(ambientModuleSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "React" })

    const topLevelEntityAliasSf = parseWithParents(
      [
        "namespace Other {",
        "  export const Fake = { useState: (n: number) => n }",
        "}",
        "import React = Other.Fake",
        "export const x = React.useState(0)",
      ].join("\n"),
      "registry/core/lib/top-level-entity-alias.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(topLevelEntityAliasSf),
        collectFileImports(topLevelEntityAliasSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "React" })
  })

  it("detects for-of/for-in target reassignments and shares lexical scope across switch CaseBlock clauses", () => {
    const forOfSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(mocks: { useState: (n: number) => number }[]) {",
        "  let R: { useState: (n: number) => number } = React",
        "  for (R of mocks) {}",
        "  return R.useState(0)",
        "}",
      ].join("\n"),
      "registry/core/lib/for-of-reassign.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(forOfSf),
        collectFileImports(forOfSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    const forOfDestructureSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(entries: { r: { useState: (n: number) => number } }[]) {",
        "  let R: { useState: (n: number) => number } = React",
        "  for ({ r: R } of entries) {}",
        "  return R.useState(0)",
        "}",
      ].join("\n"),
      "registry/core/lib/for-of-destructure.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(forOfDestructureSf),
        collectFileImports(forOfDestructureSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "R" })

    const forInSf = parseWithParents(
      [
        'const DEFAULT_KEY = "matchMedia" as const',
        "export function f(obj: Record<string, unknown>) {",
        "  let k: string = DEFAULT_KEY",
        "  for (k in obj) {}",
        "  return window[k]()",
        "}",
      ].join("\n"),
      "registry/core/lib/for-in-reassign.ts",
    )
    const forInCall = findLastCallCallee(forInSf)
    expect(getMemberKey(forInCall)).toBeNull()

    const switchCaseBlockSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(kind: number, mock: { useState: (n: number) => number }) {",
        "  switch (kind) {",
        "    case 1:",
        "      const React = mock",
        "      break",
        "    case 2:",
        "      return React.useState(0)",
        "  }",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/switch-case-block.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(switchCaseBlockSf),
        collectFileImports(switchCaseBlockSf),
      )?.root,
    ).toMatchObject({ kind: "local", name: "mock" })

    // Block-scoped const inside case 1 does NOT leak to case 2
    const switchBlockedCaseSf = parseWithParents(
      [
        'import * as React from "react"',
        "export function f(kind: number, mock: { useState: (n: number) => number }) {",
        "  switch (kind) {",
        "    case 1: {",
        "      const React = mock",
        "      void React",
        "      break",
        "    }",
        "    case 2:",
        "      return React.useState(0)",
        "  }",
        "  return 0",
        "}",
      ].join("\n"),
      "registry/core/lib/switch-blocked-case.ts",
    )
    expect(
      resolveLexicalReference(
        findLastCallCallee(switchBlockedCaseSf),
        collectFileImports(switchBlockedCaseSf),
      )?.root,
    ).toMatchObject({
      kind: "import-namespace",
      module: "react",
      localName: "React",
    })
  })
})

describe("ast-inspector — JSX prop extractor & structural helpers", () => {
  it("extracts direct attributes, boolean shorthands, nested spreads in source order, computed keys, conditionals, destructured objects, and type wrappers while respecting shadowing", () => {
    const sf = parseWithParents(
      [
        'const K_SLOT = "data-slot" as const',
        'const BASE = { orientation: "vertical", [K_SLOT]: "base" } as const',
        'const OVERRIDE = { ...BASE, orientation: "horizontal" } satisfies Record<string, unknown>',
        'const CFG = { nested: { className: "px-2" } }',
        "const { nested } = CFG",
        "export function A(cond: boolean, cls: string) {",
        "  return (",
        "    <Comp",
        "      flag",
        '      title="hi"',
        "      {...(OVERRIDE as Record<string, unknown>)}",
        "      {...(cond ? nested : { className: cls })}",
        "      {...(cond && { style: {} })}",
        "    />",
        "  )",
        "}",
        "export function Shadowed(OVERRIDE: Record<string, unknown>) {",
        "  return <Comp {...OVERRIDE} />",
        "}",
      ].join("\n"),
      "registry/shadcn/ui/jsx.tsx",
    )

    const [elA, elShadowed] = findJsxElements(sf)
    if (!elA || !elShadowed) {
      throw new Error("Expected two JSX elements")
    }

    const propsA = collectJsxProps(elA, sf).map((prop) => {
      const unwrapped = prop.value
        ? unwrapTypeExpressions(prop.value)
        : undefined
      return {
        name: prop.name,
        isSpread: prop.isSpread,
        valueText:
          unwrapped && ts.isStringLiteral(unwrapped)
            ? unwrapped.text
            : (unwrapped?.getText(sf) ?? null),
      }
    })

    expect(propsA).toEqual([
      { name: "flag", isSpread: false, valueText: null },
      { name: "title", isSpread: false, valueText: "hi" },
      { name: "orientation", isSpread: true, valueText: "vertical" },
      { name: "data-slot", isSpread: true, valueText: "base" },
      { name: "orientation", isSpread: true, valueText: "horizontal" },
      { name: "className", isSpread: true, valueText: "px-2" },
      { name: "className", isSpread: true, valueText: "cls" },
      { name: "style", isSpread: true, valueText: "{}" },
    ])

    // Parameter shadowing blocks outer OVERRIDE spread resolution
    expect(collectJsxProps(elShadowed, sf)).toEqual([])
  })

  it("extracts nested destructured paths, static member keys, and enclosing type wrappers", () => {
    const sf = parseWithParents(
      [
        'const K = "inner" as const',
        "const { a: { [K]: target }, ...rest } = source",
        "const x = (((source[K] as unknown) satisfies unknown)!)",
        "void [target, rest, x]",
      ].join("\n"),
      "registry/shadcn/ui/helpers.ts",
    )

    const declStmt = sf.statements[1]
    if (!declStmt || !ts.isVariableStatement(declStmt)) {
      throw new Error("Expected variable statement")
    }
    const destructDecl = declStmt.declarationList.declarations[0]
    if (!destructDecl) {
      throw new Error("Expected declaration")
    }
    expect(
      collectDestructuredPaths(destructDecl.name).map((entry) => entry.path),
    ).toEqual([["a", "inner"]])

    const wrapStmt = sf.statements[2]
    if (!wrapStmt || !ts.isVariableStatement(wrapStmt)) {
      throw new Error("Expected wrapped variable statement")
    }
    const init = wrapStmt.declarationList.declarations[0]?.initializer
    const inner = unwrapTypeExpressions(init)
    expect(inner && getMemberKey(inner)).toBe("inner")
    expect(inner && unwrapEnclosingTypeWrappers(inner)).toBe(init)
  })

  it("resolves 2+-level member chains across static keys, JSX spreads, destructuring, and self-referential cycles", () => {
    const sf = parseWithParents(
      [
        'const KEYS = { nested: { attr: "data-testid", deep: { key: "matchMedia" } } } as const',
        'const CFG = { nested: { props: { "data-slot": "bad", className: "px-2" } } } as const',
        "const { props } = CFG.nested",
        "const k2 = KEYS.nested.attr",
        'const k3 = KEYS["nested"].deep["key"]',
        "const cycle: Record<string, unknown> = { nested: {} }",
        "const selfRef = cycle.nested.self",
        "export function Multi() {",
        "  return (",
        "    <>",
        "      <DrawerContent {...CFG.nested.props} />",
        "      <SheetContent {...props} />",
        "    </>",
        "  )",
        "}",
        "void [k2, k3, selfRef]",
      ].join("\n"),
      "registry/shadcn/ui/multi-member.tsx",
    )

    const k2Init = (sf.statements[3] as ts.VariableStatement).declarationList
      .declarations[0]?.initializer
    const k3Init = (sf.statements[4] as ts.VariableStatement).declarationList
      .declarations[0]?.initializer
    const selfInit = (sf.statements[6] as ts.VariableStatement).declarationList
      .declarations[0]?.initializer
    expect(resolveStaticKeyExpr(k2Init)).toBe("data-testid")
    expect(resolveStaticKeyExpr(k3Init)).toBe("matchMedia")
    expect(resolveStaticKeyExpr(selfInit)).toBeNull()

    const [drawerEl, sheetEl] = findJsxElements(sf)
    if (!drawerEl || !sheetEl) {
      throw new Error("Expected two JSX elements")
    }
    expect(collectJsxProps(drawerEl, sf).map((prop) => prop.name)).toEqual([
      "data-slot",
      "className",
    ])
    expect(collectJsxProps(sheetEl, sf).map((prop) => prop.name)).toEqual([
      "data-slot",
      "className",
    ])

    // Self-referential member chain cycle terminates cleanly
    const cycleSf = parseWithParents(
      [
        "const A: any = { nested: { get next() { return A } } }",
        "const B: any = { nested: B }",
        "const x = B.nested.attr",
        "void [A, x]",
      ].join("\n"),
      "registry/shadcn/ui/member-cycle.ts",
    )
    const xInit = (cycleSf.statements[2] as ts.VariableStatement)
      .declarationList.declarations[0]?.initializer
    expect(resolveStaticKeyExpr(xInit)).toBeNull()
  })

  it("propagates isConditional metadata across direct attributes, unconditional spreads, ternaries, and logical spreads", () => {
    const sf = parseWithParents(
      [
        'const BASE = { orientation: "vertical" } as const',
        'const OPT = { className: "h-4" } as const',
        "export function S(cond: boolean, fallback: Record<string, unknown>) {",
        "  return (",
        "    <Separator",
        '      orientation="vertical"',
        "      {...BASE}",
        '      {...(cond && { orientation: "horizontal" })}',
        '      {...(cond ? OPT : { className: "h-4 my-auto" })}',
        '      {...(fallback || { className: "h-6" })}',
        '      {...(fallback ?? { orientation: "vertical" })}',
        "    />",
        "  )",
        "}",
      ].join("\n"),
      "registry/shadcn/ui/conditional-spreads.tsx",
    )

    const [el] = findJsxElements(sf)
    if (!el) {
      throw new Error("Expected JSX element")
    }
    expect(
      collectJsxProps(el, sf).map((prop) => ({
        name: prop.name,
        isSpread: prop.isSpread,
        isConditional: prop.isConditional,
      })),
    ).toEqual([
      { name: "orientation", isSpread: false, isConditional: false },
      { name: "orientation", isSpread: true, isConditional: false },
      { name: "orientation", isSpread: true, isConditional: true },
      { name: "className", isSpread: true, isConditional: true },
      { name: "className", isSpread: true, isConditional: true },
      { name: "className", isSpread: true, isConditional: true },
      { name: "orientation", isSpread: true, isConditional: true },
    ])
  })

  it("classifies import-equals require specifiers as declaration and unwraps TS type wrappers around dynamic import templates", () => {
    const sf = parseWithParents(
      [
        'import spinner = require("animate-spin")',
        "const a = (id: string) => import(`bg-red-500 ${id}` as const)",
        "const b = (id: string) => import(`bg-blue-500 ${id}` satisfies string)",
        "const c = (id: string) => import((<string>`bg-green-500 ${id}`)!)",
        "const d = (id: string) => `bg-yellow-500 ${id}` as const",
        "void [spinner, a, b, c, d]",
      ].join("\n"),
      "registry/core/lib/chunk-ctx.ts",
    )

    const chunks: (
      | ts.StringLiteral
      | ts.NoSubstitutionTemplateLiteral
      | ts.TemplateHead
      | ts.TemplateMiddle
      | ts.TemplateTail
    )[] = []
    const walkChunks = (node: ts.Node) => {
      if (isStringChunkNode(node)) {
        chunks.push(node)
      }
      ts.forEachChild(node, walkChunks)
    }
    walkChunks(sf)
    const contextsByText = new Map(
      chunks
        .filter((chunk) => chunk.text.length > 0)
        .map((chunk) => [chunk.text, stringChunkContext(chunk)]),
    )
    expect(contextsByText.get("animate-spin")).toBe("declaration")
    expect(contextsByText.get("bg-red-500 ")).toBe("dynamic-import")
    expect(contextsByText.get("bg-blue-500 ")).toBe("dynamic-import")
    expect(contextsByText.get("bg-green-500 ")).toBe("dynamic-import")
    expect(contextsByText.get("bg-yellow-500 ")).toBe("value")
  })
})
