import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"
import { assert, describe, expect, it } from "vitest"

import { formatRegistryTarget } from "../../src/lib/cli-command"
import {
  createDefaultContainer,
  createDefaultContent,
  getStudioPreset,
  resolveStudio,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { generateStudioRecipe } from "../../src/playgrounds/adaptive-builder/codegen/recipe"

function transpileRecipe(config: AdaptiveBuilderConfig): string {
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
  return outputText
}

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

describe("Studio canonical pair runtime plan & Stage/Codegen parity", () => {
  it("computes bindDrilldown and sessionChannel once in resolveStudio and keeps Stage and Codegen in lockstep", () => {
    const unsyncedDrilldown: AdaptiveBuilderConfig = {
      content: createDefaultContent("drilldown"),
      surfaces: {
        base: createDefaultContainer("dialog"),
        md: createDefaultContainer("hover-card"),
        lg: createDefaultContainer("inline"),
      },
      includeOverlaySync: false,
    }
    const unsyncedStudio = resolveStudio(unsyncedDrilldown)
    expect(unsyncedStudio.plansByBreakpoint.base).toMatchObject({
      sessionChannel: "overlay",
      bindDrilldown: true,
      stagedBinding: "none",
      needsLocalOpen: false,
    })
    expect(unsyncedStudio.plansByBreakpoint.md).toMatchObject({
      sessionChannel: "overlay",
      bindDrilldown: false,
      stagedBinding: "none",
      needsLocalOpen: false,
    })
    expect(unsyncedStudio.plansByBreakpoint.lg).toMatchObject({
      sessionChannel: "overlay",
      bindDrilldown: false,
      stagedBinding: "none",
      needsLocalOpen: false,
    })

    const unsyncedCode = transpileRecipe(unsyncedDrilldown)
    const drilldownVar = recipeBinding(unsyncedCode, "useDrilldown")
    expect(unsyncedCode).toContain(
      `<Dialog {...${drilldownVar}.bindOverlay({})}`,
    )
    expect(unsyncedCode).toContain("<HoverCard>")
    expect(unsyncedCode).not.toContain(
      `<HoverCard {...${drilldownVar}.bindOverlay`,
    )

    const syncedDrilldown: AdaptiveBuilderConfig = {
      ...unsyncedDrilldown,
      includeOverlaySync: true,
    }
    const syncedStudio = resolveStudio(syncedDrilldown)
    expect(syncedStudio.plansByBreakpoint.base?.bindDrilldown).toBe(true)
    expect(syncedStudio.plansByBreakpoint.md?.bindDrilldown).toBe(false)
    const syncedCode = transpileRecipe(syncedDrilldown)
    const syncedDrill = recipeBinding(syncedCode, "useDrilldown")
    const syncedOverlay = recipeBinding(syncedCode, "useAdaptiveOverlay")
    expect(syncedCode).toContain(
      `<Dialog {...${syncedDrill}.bindOverlay(${syncedOverlay}.root)}`,
    )
    expect(syncedCode).toContain(`<HoverCard {...${syncedOverlay}.root}>`)

    // Both unsynced and synced Drilldown configs render cleanly on Stage at every tier.
    for (const bp of ["base", "md", "lg"] as const) {
      expect(
        renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            studio: unsyncedStudio,
            simulatedBreakpoint: bp,
          }),
        ),
      ).toContain('data-testid="adaptive-builder-live-output"')
      expect(
        renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            studio: syncedStudio,
            simulatedBreakpoint: bp,
          }),
        ),
      ).toContain('data-testid="adaptive-builder-live-output"')
    }
  })

  it("resolves nav, menu, and overlay session channels and needsLocalOpen consistently across synced and unsynced configs", () => {
    const navSynced = resolveStudio(
      getStudioPreset("nav-list-navigation").config,
    )
    expect(navSynced.plansByBreakpoint.base).toMatchObject({
      sessionChannel: "nav",
      bindDrilldown: false,
      needsLocalOpen: false,
    })
    const navCode = transpileRecipe(navSynced.config)
    expect(navCode).toContain("{...nav.root}")
    expect(navCode).toContain("{...nav.content}")

    const menuUnsyncedConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("menu-list"),
      surfaces: {
        base: createDefaultContainer("drawer"),
        md: createDefaultContainer("dropdown-menu"),
      },
      includeOverlaySync: false,
    }
    const menuUnsynced = resolveStudio(menuUnsyncedConfig)
    expect(menuUnsynced.plansByBreakpoint.base).toMatchObject({
      sessionChannel: "menu",
      needsLocalOpen: true,
    })
    expect(menuUnsynced.plansByBreakpoint.md).toMatchObject({
      sessionChannel: "menu",
      needsLocalOpen: false,
    })
    expect(menuUnsynced.usesLocalPicker).toBe(true)
    const menuUnsyncedCode = transpileRecipe(menuUnsyncedConfig)
    expect(menuUnsyncedCode).toContain("<Drawer {...localPicker}")
    expect(menuUnsyncedCode).toContain("<DropdownMenu>")
  })

  it("classifies Staged Draft binding policy (none | hook | native) uniformly across pickers and sync modes", () => {
    // 1. Synced Drawer (staged) -> Popover (immediate): both overlays share hook staging.
    const syncedDatePicker = resolveStudio(
      getStudioPreset("date-picker").config,
    )
    expect(syncedDatePicker.plansByBreakpoint.base?.stagedBinding).toBe("hook")
    expect(syncedDatePicker.plansByBreakpoint.md?.stagedBinding).toBe("hook")
    const syncedDateCode = transpileRecipe(syncedDatePicker.config)
    expect(syncedDateCode).toContain("useStagedValue(")
    expect(syncedDateCode).toContain("closeOnSelect={!isStaged}")

    // 2. Standalone staged native temporal popup uses native staging (no useStagedValue).
    const nativeOnlyConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("date-picker"),
      surfaces: {
        base: { id: "popover", staged: true },
        md: createDefaultContainer("inline"),
      },
      includeOverlaySync: true,
    }
    const nativeOnly = resolveStudio(nativeOnlyConfig)
    expect(nativeOnly.plansByBreakpoint.base?.stagedBinding).toBe("native")
    expect(nativeOnly.plansByBreakpoint.md?.stagedBinding).toBe("none")
    const nativeOnlyCode = transpileRecipe(nativeOnlyConfig)
    expect(nativeOnlyCode).not.toContain("useStagedValue(")
    expect(nativeOnlyCode).toContain('commitMode="staged"')
    expect(nativeOnlyCode).toContain("<DatePickerApply />")

    // 3. Unsynced Drawer (staged) + Popover (staged) shares hook staging with localPicker guard.
    const unsyncedMixedConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("time-picker"),
      surfaces: {
        base: { id: "popover", staged: true },
        md: { id: "drawer", staged: true },
      },
      includeOverlaySync: false,
    }
    const unsyncedMixed = resolveStudio(unsyncedMixedConfig)
    expect(unsyncedMixed.plansByBreakpoint.base).toMatchObject({
      stagedBinding: "hook",
      needsLocalOpen: true,
    })
    expect(unsyncedMixed.plansByBreakpoint.md).toMatchObject({
      stagedBinding: "hook",
      needsLocalOpen: true,
    })
    const unsyncedMixedCode = transpileRecipe(unsyncedMixedConfig)
    expect(unsyncedMixedCode).toContain(
      "localPicker.open ? staged.draft : staged.committed",
    )

    // 4. Synced TimeRangePicker uses native staging (sharedRange hoisted picker).
    const syncedTimeRange = resolveStudio(
      getStudioPreset("time-range-picker").config,
    )
    expect(syncedTimeRange.sharedRange).toBe(true)
    expect(syncedTimeRange.plansByBreakpoint.base?.stagedBinding).toBe("native")
    expect(syncedTimeRange.plansByBreakpoint.md?.stagedBinding).toBe("native")
    expect(syncedTimeRange.plansByBreakpoint.base?.footer.kind).toBe(
      "native-range",
    )

    // 5. All five temporal native popups render cleanly through Stage in immediate, native-staged, and hook-staged modes.
    for (const id of [
      "date-picker",
      "date-range-picker",
      "time-picker",
      "time-range-picker",
      "date-time-picker",
    ] as const) {
      const presetStudio = resolveStudio(getStudioPreset(id).config)
      const presetHtml = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          studio: presetStudio,
          simulatedBreakpoint: "md",
        }),
      )
      expect(presetHtml).toContain(`data-slot="${id}-value"`)

      const standaloneNativeStudio = resolveStudio({
        content: createDefaultContent(id),
        surfaces: { base: { id: "popover", staged: true } },
        includeOverlaySync: false,
      })
      expect(standaloneNativeStudio.plansByBreakpoint.base?.stagedBinding).toBe(
        "native",
      )
      const standaloneHtml = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          studio: standaloneNativeStudio,
          simulatedBreakpoint: "base",
        }),
      )
      expect(standaloneHtml).toContain(`data-surface="${id}"`)
      expect(standaloneHtml).toContain(`data-slot="${id}-value"`)
    }
  })

  it("precomputes active-branch resolution across presentation-only surface groups in resolveStudio", () => {
    const studio = resolveStudio(getStudioPreset("drawer-right-dialog").config)

    // base (bottom Drawer) and md (right Drawer) share the "base" mounted branch; lg switches to Dialog.
    expect(studio.transitionBranches.map((b) => b.breakpoint)).toEqual([
      "base",
      "lg",
    ])
    expect(studio.activeBranchByBreakpoint.base.openingBreakpoint).toBe("base")
    expect(studio.activeBranchByBreakpoint.base.plan?.pair.container.edge).toBe(
      "bottom",
    )
    expect(studio.activeBranchByBreakpoint.md.openingBreakpoint).toBe("base")
    expect(studio.activeBranchByBreakpoint.md.plan?.pair.container.edge).toBe(
      "right",
    )
    expect(studio.activeBranchByBreakpoint.lg.openingBreakpoint).toBe("lg")
    expect(studio.activeBranchByBreakpoint.lg.plan?.pair.container.id).toBe(
      "dialog",
    )

    // branchesByBreakpoint resolves the base mounted branch's live edge at md without remounting.
    expect(studio.branchesByBreakpoint.base[0]?.plan?.pair.container.edge).toBe(
      "bottom",
    )
    expect(studio.branchesByBreakpoint.md[0]?.plan?.pair.container.edge).toBe(
      "right",
    )
    expect(studio.branchesByBreakpoint.md[0]?.breakpoint).toBe("base")
  })
})
