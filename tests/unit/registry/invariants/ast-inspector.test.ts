import ts from "typescript"
import { describe, expect, it } from "vitest"

import {
  collectDestructuredPaths,
  collectFileImports,
  collectJsxProps,
  getMemberKey,
  resolveLexicalReference,
  unwrapEnclosingTypeWrappers,
} from "../../../../scripts/lib/ast-inspector.mjs"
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
})
