import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"
import { assert, describe, expect, it } from "vitest"

import type { AdaptiveOverlayRootProps } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { formatRegistryTarget } from "../../src/lib/cli-command"
import {
  createDefaultContainer,
  createDefaultContent,
  resolveBuilderCascade,
  resolveStudio,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { resolveDrilldownRootProps } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage-surfaces"
import { generateStudioRecipe } from "../../src/playgrounds/adaptive-builder/codegen/recipe"

function recipeBinding(code: string, factory: string): string {
  const source = ts.createSourceFile(
    "AdaptiveExample.tsx",
    code,
    ts.ScriptTarget.Latest,
  )
  function find(node: ts.Node): string | undefined {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      const init = node.initializer
      if (
        init &&
        (ts.isCallExpression(init) || ts.isNewExpression(init)) &&
        init.expression.getText(source) === factory
      ) {
        return node.name.text
      }
    }
    return ts.forEachChild(node, find)
  }
  const name = find(source)
  assert.isDefined(name, `Missing result of ${factory}`)
  return name
}

describe("AdaptiveBuilderStage surface root props parity", () => {
  it("binds Drilldown overlay handlers when syncOverlay is off except on hover-card", () => {
    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("drilldown"),
      surfaces: { base: createDefaultContainer("dialog") },
      includeOverlaySync: false,
    }
    const dialogPair = resolveBuilderCascade(config).base.effectivePair!
    const hoverCardPair = {
      ...dialogPair,
      container: resolveBuilderCascade({
        content: createDefaultContent("form"),
        surfaces: { base: createDefaultContainer("hover-card") },
        includeOverlaySync: false,
      }).base.effectivePair!.container,
    }
    const activeRoot: AdaptiveOverlayRootProps = {
      open: false,
      onOpenChange: () => {},
      onOpenChangeComplete: () => {},
      modal: true,
      actionsRef: { current: null },
    }
    let unsyncedDialog: Partial<AdaptiveOverlayRootProps> | undefined
    let unsyncedHoverCard: Partial<AdaptiveOverlayRootProps> | undefined
    let syncedDialog: Partial<AdaptiveOverlayRootProps> | undefined
    let syncedHoverCard: Partial<AdaptiveOverlayRootProps> | undefined
    function Probe() {
      const drilldown = useDrilldown({ defaultView: "root" })
      const baseCtx = {
        localPicker: { open: false, onOpenChange: () => {} },
        nav: { root: activeRoot },
        menu: { root: activeRoot },
        activeOverlay: { root: activeRoot },
        contentCtx: { drilldown },
      }
      unsyncedDialog = resolveDrilldownRootProps(dialogPair, {
        ...baseCtx,
        syncOverlay: false,
      })
      unsyncedHoverCard = resolveDrilldownRootProps(hoverCardPair, {
        ...baseCtx,
        syncOverlay: false,
      })
      syncedDialog = resolveDrilldownRootProps(dialogPair, {
        ...baseCtx,
        syncOverlay: true,
      })
      syncedHoverCard = resolveDrilldownRootProps(hoverCardPair, {
        ...baseCtx,
        syncOverlay: true,
      })
      return null
    }
    renderToStaticMarkup(createElement(Probe))

    expect(unsyncedDialog?.onOpenChange).toEqual(expect.any(Function))
    expect(unsyncedDialog?.onOpenChangeComplete).toEqual(expect.any(Function))
    expect(unsyncedHoverCard).toEqual({})
    expect(syncedDialog).not.toBe(activeRoot)
    expect(syncedDialog?.onOpenChange).toEqual(expect.any(Function))
    expect(syncedDialog?.onOpenChangeComplete).toEqual(expect.any(Function))
    expect(syncedHoverCard).toBe(activeRoot)

    const { code } = generateStudioRecipe(
      resolveStudio(config),
      formatRegistryTarget,
    )
    const { diagnostics, outputText } = ts.transpileModule(code, {
      fileName: "AdaptiveExample.tsx",
      compilerOptions: {
        jsx: ts.JsxEmit.Preserve,
        target: ts.ScriptTarget.ESNext,
        removeComments: true,
      },
      reportDiagnostics: true,
    })
    expect(diagnostics).toEqual([])
    const drilldown = recipeBinding(outputText, "useDrilldown")
    expect(outputText).toContain(`${drilldown}.bindOverlay({})`)
  })
})
