import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"
import { assert, describe, expect, it, vi } from "vitest"

import { formatRegistryTarget } from "../../src/lib/cli-command"
import {
  ADAPTIVE_BUILDER_PRESETS,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  BUILDER_CONTENT_CATALOG,
  getStudioPreset,
  buildSimulatedBreakpoints,
  containerHasSettings,
  containerSupportsFooterClose,
  contentHasSettings,
  createDefaultContainer,
  createDefaultContent,
  getGroupedContainersForContent,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  isAdaptiveBuilderConfig,
  isContentCustomized,
  pairNeedsLocalOpen,
  pairSupportsStaged,
  patchContainerSettings,
  reconcileContainerEdit,
  reconcileContentEdit,
  reconcileOverflowWidth,
  resolveOverlayFooter,
  resolveStudio,
  resolveBuilderCascade,
  STUDIO_SEEDS,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { generateStudioRecipe } from "../../src/playgrounds/adaptive-builder/codegen/recipe"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-settings-popover"
import { AdaptiveBuilderStage } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { studioPresetNames } from "../../src/lib/studio-presets"
import { BREAKPOINTS } from "../../src/shared/breakpoints"
import { AdaptiveBuilderPlayground } from "../../src/playgrounds/adaptive-builder-playground"
function recipeCode(config: AdaptiveBuilderConfig) {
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
  expect(
    diagnostics?.map((error) => error.messageText),
    config.content.id,
  ).toEqual([])
  return outputText
}

// Follow the local returned by a specific hook or constructor. Its name is
// editable, while invoking the right controller is part of the copied recipe.
function recipeBinding(code: string, factory: string) {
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
      )
        return node.name.text
    }
    return ts.forEachChild(node, find)
  }
  const name = find(source)
  assert.isDefined(name, `Missing result of ${factory}`)
  return name
}

describe("AdaptiveBuilderPlayground model, codegen & SSR", () => {
  it("exports a single editable Drawer when only its direction changes before a Dialog", () => {
    const config = INITIAL_ADAPTIVE_BUILDER_CONFIG
    expect(config.content.id).toBe("form")
    expect(resolveBuilderCascade(config)).toMatchObject({
      base: { container: { value: { id: "drawer", edge: "bottom" } } },
      sm: { container: { sourceBreakpoint: "base" } },
      md: { container: { value: { id: "drawer", edge: "right" } } },
      lg: { container: { value: { id: "dialog" } } },
      xl: { container: { sourceBreakpoint: "lg" } },
      "2xl": { container: { sourceBreakpoint: "lg" } },
    })
    const code = recipeCode(config)
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code.match(/<Dialog\b/g)).toHaveLength(1)
    expect(code).not.toContain("showCloseButton")
    expect(code).toContain("showSwipeHandle")
  })

  it("keeps equal explicit Surface Assignments independent without generating a transition", () => {
    const defaults = {
      id: "drawer",
      edge: "bottom",
      showSwipeHandle: true,
      showCloseButton: false,
      showFooterClose: true,
    } as const
    const config: AdaptiveBuilderConfig = {
      content: { id: "form" },
      surfaces: { base: { id: "drawer" }, md: defaults, xl: { id: "drawer" } },
      includeOverlaySync: false,
    }
    const original = resolveBuilderCascade(config)
    expect(original.base.effectivePair?.container).toMatchObject(defaults)
    expect(original.base.container.value).toStrictEqual({ id: "drawer" })
    expect(original.md.container.isExplicit).toBe(true)
    expect(original.md.isTransition).toBe(false)
    expect(original.md.effectivePair?.customized).toBe(false)
    expect(original.lg.container.sourceBreakpoint).toBe("md")
    expect(original.xl.isTransition).toBe(false)
    expect(recipeCode(config)).not.toContain("useBreakpointValue")

    const overrides = {
      id: "drawer",
      edge: "left",
      showSwipeHandle: false,
      showCloseButton: true,
      showFooterClose: false,
    } as const
    const edited = resolveBuilderCascade({
      ...config,
      surfaces: { ...config.surfaces, base: overrides },
    })
    expect(edited.sm.effectivePair?.container).toMatchObject(overrides)
    expect(edited.md.isTransition).toBe(true)
    const handleOff = recipeCode({
      ...config,
      surfaces: { base: { id: "drawer", showSwipeHandle: false } },
    })
    expect(handleOff).not.toContain("showSwipeHandle")
    expect(edited.lg.effectivePair?.container).toMatchObject(defaults)
    const fresh = resolveBuilderCascade({
      ...config,
      surfaces: { ...config.surfaces, md: overrides },
    })
    expect(fresh.xl.isTransition).toBe(true)
    expect(fresh["2xl"].effectivePair?.container).toMatchObject(defaults)
  })

  it("edits inherited settings locally, preserves dormant choices and clears them on reset", () => {
    const form: AdaptiveBuilderConfig = {
      content: { id: "form" },
      surfaces: { base: { id: "popover", showFooterClose: false } },
      includeOverlaySync: true,
    }
    const picker = resolveStudio(
      reconcileContentEdit(form, "time-picker").config,
    )
    expect(picker.cascade.base.effectivePair?.customized).toBe(false)
    expect(
      picker.cascade.base.effectivePair?.container.showFooterClose,
    ).toBeUndefined()
    const edited = patchContainerSettings(picker, "sm", { align: "end" })
    expect(edited.surfaces).toStrictEqual({
      base: { id: "popover", showFooterClose: false },
      sm: { id: "popover", showFooterClose: false, align: "end" },
    })
    const restored = resolveBuilderCascade(
      reconcileContentEdit(edited, "form").config,
    )
    expect(restored.md.effectivePair?.container).toMatchObject({
      align: "end",
      showFooterClose: false,
    })
    const reset = patchContainerSettings(resolveStudio(edited), "sm")
    const defaults = resolveStudio(reconcileContentEdit(reset, "form").config)
    expect(defaults.cascade.sm.container.isExplicit).toBe(true)
    expect(defaults.cascade.sm.effectivePair?.container).toMatchObject({
      id: "popover",
      align: "start",
      showFooterClose: true,
    })
    const inherited = resolveBuilderCascade(
      reconcileContainerEdit(defaults, "sm", null),
    )
    expect(inherited.sm.container.sourceBreakpoint).toBe("base")
    expect(inherited.sm.effectivePair?.container.showFooterClose).toBe(false)
  })

  it("reads a Drawer assignment once across inheritance, preview renders and export", () => {
    let edgeReads = 0
    const studio = resolveStudio({
      content: { id: "form" },
      surfaces: {
        base: {
          id: "drawer",
          get edge() {
            edgeReads++
            return undefined
          },
        },
      },
      includeOverlaySync: true,
    })
    expect(edgeReads).toBe(1)
    for (const simulatedBreakpoint of ["base", "sm", "lg"] as const) {
      renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, { studio, simulatedBreakpoint }),
      )
    }
    const { code } = generateStudioRecipe(studio, formatRegistryTarget)
    expect(code).toMatch(/<Drawer\b[^>]* showSwipeHandle[ >]/)
    expect(edgeReads).toBe(1)
  })

  it("keeps presentation settings on one surface across adjacent breakpoints", () => {
    const code = recipeCode({
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer-keyboard-shell", showSwipeHandle: false },
        sm: { id: "drawer-keyboard-shell", edge: "top" },
        md: { id: "sheet" },
        lg: { id: "sheet", edge: "left", showCloseButton: false },
        xl: { id: "popover" },
        "2xl": { id: "popover", edge: "right", align: "end" },
      },
      includeOverlaySync: true,
    })
    expect(code.match(/<DrawerKeyboardShell\b/g)).toHaveLength(1)
    expect(code.match(/<Sheet\b/g)).toHaveLength(1)
    expect(code.match(/<Popover\b/g)).toHaveLength(1)
  })

  it("can move the close action from the footer to the corner without repeating the form", () => {
    const code = recipeCode({
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer" },
        sm: { id: "drawer", showCloseButton: true, showFooterClose: false },
        md: { id: "dialog" },
        lg: { id: "dialog", showFooterClose: false },
      },
      includeOverlaySync: true,
    })
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code.match(/<Dialog\b/g)).toHaveLength(1)
  })

  it("groups only surfaces compatible with the selected content", () => {
    expect(BUILDER_CONTAINER_CATALOG).toHaveLength(15)
    expect(BUILDER_CONTENT_CATALOG).toHaveLength(28)
    expect(ADAPTIVE_BUILDER_PRESETS).toHaveLength(29)
    expect(ADAPTIVE_BUILDER_PRESETS.map((preset) => preset.id).sort()).toEqual(
      Object.keys(studioPresetNames).sort(),
    )
    const time = ADAPTIVE_BUILDER_PRESETS.find(
      (preset) => preset.id === "time-picker",
    )!
    expect(resolveBuilderCascade(time.config).base.effectivePair).toMatchObject(
      {
        container: { id: "drawer" },
        staged: true,
        content: { id: "time-picker" },
      },
    )
    expect(resolveBuilderCascade(time.config).md.effectivePair).toMatchObject({
      container: { id: "popover" },
      staged: false,
      content: { id: "time-picker" },
    })

    const grouped = getGroupedContainersForContent("faceted-filter")
    expect(grouped.recommended.map((item) => item.id)).toEqual(
      expect.arrayContaining(["drawer", "popover"]),
    )
    expect(
      [...grouped.recommended, ...grouped.compatible].map((item) => item.id),
    ).not.toContain("dropdown-menu")
    expect(
      getGroupedContainersForContent("cards-table-split").compatible.map(
        (item) => item.id,
      ),
    ).toEqual(["dialog", "none"])

    expect(containerHasSettings("drawer", "form")).toBe(true)
    expect(containerHasSettings("inline", "form")).toBe(false)
    expect(containerHasSettings("none", "form")).toBe(false)
    expect(containerHasSettings("dropdown-menu", "menu-list")).toBe(false)
    expect(containerSupportsFooterClose("popover", "form")).toBe(true)
    expect(containerSupportsFooterClose("popover", "faceted-filter")).toBe(
      false,
    )
    expect(pairSupportsStaged("drawer", "faceted-filter")).toBe(true)
    expect(pairSupportsStaged("inline", "faceted-filter")).toBe(false)

    expect(contentHasSettings("tabs", "inline")).toBe(true)
    expect(contentHasSettings("scroll-progress", "inline")).toBe(true)
    expect(contentHasSettings("breadcrumb", "drawer")).toBe(true)
    expect(contentHasSettings("menu-list", "drawer")).toBe(true)
    expect(contentHasSettings("menu-list", "dropdown-menu")).toBe(false)
    expect(contentHasSettings("nav-list", "drawer")).toBe(true)
    expect(contentHasSettings("nav-list", "navigation-menu")).toBe(false)
    expect(contentHasSettings("tabs", "none")).toBe(false)
    expect(contentHasSettings("form", "drawer")).toBe(false)

    const facets = getStudioPreset("faceted-filter-staged").config
    expect(resolveBuilderCascade(facets).base.effectivePair?.customized).toBe(
      true,
    )
    expect(
      resolveBuilderCascade({
        ...facets,
        surfaces: { base: createDefaultContainer("drawer") },
      }).base.effectivePair?.customized,
    ).toBe(false)
    expect(isContentCustomized({ id: "tabs", orientation: "vertical" })).toBe(
      true,
    )
    expect(isContentCustomized({ id: "tabs", orientation: "horizontal" })).toBe(
      false,
    )
  })

  it("shares the chosen content across every surface and never changes it on a surface edit", () => {
    const { config } = reconcileContentEdit(
      getStudioPreset("drawer-sheet-dialog").config,
      "time-picker",
    )
    const updated = reconcileContainerEdit(
      resolveStudio(config),
      "md",
      "popover",
    )
    const tiers = resolveBuilderCascade(updated)
    expect(
      Object.values(tiers).map((t) => t.effectivePair?.content.id),
    ).toEqual(Array(6).fill("time-picker"))
    expect(
      Object.values(tiers).map((t) => t.effectivePair?.container.id),
    ).toEqual(["drawer", "sheet", "popover", "dialog", "dialog", "dialog"])
    expect(
      reconcileContainerEdit(resolveStudio(updated), "md", "dropdown-menu"),
    ).toBe(updated)
    expect(
      resolveBuilderCascade(
        reconcileContainerEdit(resolveStudio(updated), "md", null),
      ).md.container.sourceBreakpoint,
    ).toBe("sm")
  })

  it("inherits surfaces mobile-first and retains the content when hidden", () => {
    const form = getStudioPreset("drawer-sheet-dialog").config
    const resolved = resolveBuilderCascade(form)
    expect(resolved.base.container.value.id).toBe("drawer")
    expect(resolved.base.container.isExplicit).toBe(true)
    expect(resolved.base.effectivePair?.content.id).toBe("form")
    expect(resolved.base.isTransition).toBe(true)

    expect(resolved.sm.container.value.id).toBe("sheet")
    expect(resolved.sm.container.isExplicit).toBe(true)
    expect(resolved.sm.effectivePair?.content.id).toBe("form")
    expect(resolved.sm.isTransition).toBe(true)

    expect(resolved.md.container.value.id).toBe("sheet")
    expect(resolved.md.container.isExplicit).toBe(false)
    expect(resolved.md.container.sourceBreakpoint).toBe("sm")
    expect(resolved.md.isTransition).toBe(false)

    expect(resolved.lg.container.value.id).toBe("dialog")
    expect(resolved.lg.container.isExplicit).toBe(true)
    expect(resolved.lg.isTransition).toBe(true)
    expect(resolved["2xl"].container.sourceBreakpoint).toBe("lg")

    const containerSwapConfig = getStudioPreset("faceted-filter-staged").config
    const containerSwap = resolveBuilderCascade(containerSwapConfig)
    expect(containerSwap.base.effectivePair?.staged).toBe(true)
    expect(containerSwap.base.effectivePair?.usesNativePopup).toBe(false)
    expect(containerSwap.sm.isTransition).toBe(false)
    expect(containerSwap.md.container.value.id).toBe("popover")
    expect(containerSwap.md.container.isExplicit).toBe(true)
    expect(containerSwap.md.effectivePair?.content.id).toBe("faceted-filter")
    expect(containerSwap.md.effectivePair?.staged).toBe(false)
    expect(containerSwap.md.effectivePair?.usesNativePopup).toBe(true)
    expect(containerSwap.md.isTransition).toBe(true)

    const projects = getStudioPreset("cards-table-split").config
    const layout = resolveBuilderCascade(projects)
    expect(resolveStudio(projects).hasOverlay).toBe(false)
    expect(layout.base.effectivePair?.content.id).toBe("card-list")
    expect(layout.sm.isTransition).toBe(false)
    expect(layout.md.container.isExplicit).toBe(false)
    expect(layout.md.effectivePair?.content.id).toBe("data-table")
    expect(layout.md.isTransition).toBe(true)
    expect(layout.lg.isTransition).toBe(false)
    expect(layout.xl.effectivePair?.content.id).toBe("split-workbench")
    expect(layout.xl.isTransition).toBe(true)

    const hiddenTierConfig = reconcileContainerEdit(
      resolveStudio(form),
      "md",
      "none",
    )
    const hiddenResolved = resolveBuilderCascade(hiddenTierConfig)
    expect(hiddenResolved.md.effectivePair).toBeNull()
    expect(hiddenResolved.lg.effectivePair?.container.id).toBe("dialog")
    expect(hiddenResolved.lg.effectivePair?.content.id).toBe("form")

    expect(Object.values(buildSimulatedBreakpoints("base"))).toEqual([
      "99991px",
      "99992px",
      "99993px",
      "99994px",
      "99995px",
    ])
    expect(Object.values(buildSimulatedBreakpoints("2xl"))).toEqual([
      "1px",
      "2px",
      "3px",
      "4px",
      "5px",
    ])
    expect(buildSimulatedBreakpoints("md")).toEqual({
      sm: "1px",
      md: "2px",
      lg: "99993px",
      xl: "99994px",
      "2xl": "99995px",
    })
  })

  it("adjusts only incompatible surfaces on content change and keeps hidden and inherited widths", () => {
    const menu = getStudioPreset("menu-list-dropdown").config
    const custom = reconcileContainerEdit(resolveStudio(menu), "xl", "none")
    const { config, notice } = reconcileContentEdit(custom, "time-picker")
    expect(notice).toContain("md")
    expect(config.surfaces).toEqual({
      base: menu.surfaces.base,
      md: createDefaultContainer("popover", "time-picker"),
      xl: { id: "none" },
    })
    expect(resolveBuilderCascade(config).lg.effectivePair?.content.id).toBe(
      "time-picker",
    )
    expect(reconcileContainerEdit(resolveStudio(config), "base", null)).toBe(
      config,
    )
    expect(reconcileContentEdit(config, "time-picker").config).toBe(config)
    expect(menu.surfaces.md?.id).toBe("dropdown-menu")
  })

  it("applies explicit content settings globally while Auto follows the available width", () => {
    const config = getStudioPreset("breadcrumb-collapse").config
    expect(resolveStudio(config).breadcrumbCollapseMap).toEqual({
      base: 2,
      sm: 3,
      md: 4,
      lg: Infinity,
    })
    const custom = {
      ...config,
      content: { ...config.content, breadcrumbMaxItems: 3 },
    }
    expect(resolveStudio(custom).breadcrumbCollapseMap).toEqual({ base: 3 })
  })

  it("addresses only registry targets and includes adaptive styles once", () => {
    const config = INITIAL_ADAPTIVE_BUILDER_CONFIG
    const url = generateStudioRecipe(resolveStudio(config), (name) =>
      formatRegistryTarget(name, {
        addressing: "url",
        registryOrigin: "https://studio.example",
      }),
    ).installCommand
    const namespace = generateStudioRecipe(resolveStudio(config), (name) =>
      formatRegistryTarget(name, {
        addressing: "namespace",
        namespacePrefix: "@local",
      }),
    ).installCommand
    const targets = url.split(" ").slice(4)
    expect(targets).toContain("drawer")
    expect(targets).toContain("input")
    expect(targets).toContain("field")
    expect(targets).not.toContain("label")
    expect(targets).toContain("https://studio.example/r/adaptive.json")
    expect(
      targets.filter(
        (target) =>
          target === "https://studio.example/r/adaptive-overlay-css.json",
      ),
    ).toHaveLength(1)
    expect(namespace.split(" ").slice(4)).toEqual(
      targets.map((target) =>
        target.replace(
          /^https:\/\/studio\.example\/r\/(.+)\.json$/,
          "@local/$1",
        ),
      ),
    )
  })

  const namespaceCommand = (config: AdaptiveBuilderConfig) =>
    generateStudioRecipe(resolveStudio(config), (name) =>
      formatRegistryTarget(name, {
        addressing: "namespace",
        namespacePrefix: "@shadcn-extended",
      }),
    ).installCommand

  it("only installs the breakpoint hook for a standalone Drawer with four directions and sync off", () => {
    const config: AdaptiveBuilderConfig = {
      content: { id: "form" },
      surfaces: {
        base: { id: "drawer" },
        sm: { id: "drawer", edge: "right" },
        md: { id: "drawer", edge: "left" },
        lg: { id: "drawer", edge: "top" },
      },
      includeOverlaySync: false,
    }
    expect(
      namespaceCommand(config)
        .split(" ")
        .filter((target) => target.startsWith("@shadcn-extended/")),
    ).toEqual(["@shadcn-extended/use-responsive-surface"])
    const code = recipeCode(config)
    expect(code.match(/<Drawer\b/g)).toHaveLength(1)
    expect(code).not.toMatch(/<Adaptive\b/)
  })

  it.each([
    ["navigation-menu-overflow", "navigation-menu-overflow-list", "Pricing"],
    ["breadcrumb-overflow", "breadcrumb-overflow-list", "Settings"],
  ] as const)(
    "renders %s and installs adaptive panels only when selected",
    (id, host, destination) => {
      const { config } = ADAPTIVE_BUILDER_PRESETS.find(
        (preset) => preset.id === id,
      )!
      const standalone: AdaptiveBuilderConfig = {
        ...config,
        surfaces: { ...config.surfaces, base: { id: "dropdown-menu" } },
      }
      const targets = (value: AdaptiveBuilderConfig) =>
        namespaceCommand(value).split(" ").slice(4).sort()
      expect(targets(config)).toEqual(
        [host, "nav-list", "use-adaptive-overlay"]
          .map((item) => "@shadcn-extended/" + item)
          .sort(),
      )
      expect(targets(standalone)).toEqual(["@shadcn-extended/" + host])
      expect(resolveStudio(config).hasOverlay).toBe(true)
      expect(resolveStudio(standalone).hasOverlay).toBe(false)
      expect(resolveStudio(config).useDrilldownFlow).toBe(false)
      expect(resolveStudio(config).usesBreadcrumbCollapse).toBe(false)
      for (const value of [config, standalone]) {
        const html = renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            studio: resolveStudio(value),
            simulatedBreakpoint: "md",
          }),
        )
        expect(html).toContain(destination)
      }
    },
  )

  it.each([
    "date-field",
    "time-field",
    "date-picker",
    "date-range-picker",
    "date-time-picker",
    "time-picker",
    "time-range-picker",
  ])("installs and renders %s with Adobe values", (id) => {
    const { config } = ADAPTIVE_BUILDER_PRESETS.find(
      (preset) => preset.id === id,
    )!
    expect(namespaceCommand(config)).toContain("@shadcn-extended/" + id)
    expect(recipeCode(config)).toContain('from "@internationalized/date"')
    expect(
      renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          studio: resolveStudio(config),
          simulatedBreakpoint: "md",
        }),
      ),
    ).toContain("<button")
  })

  it("installs the UI used for each effective presentation", () => {
    const targets = (config: AdaptiveBuilderConfig) =>
      namespaceCommand(config).split(" ").slice(4)
    for (const id of [
      "navbar-scroll-progress",
      "by-input-capability",
      "breadcrumb-collapse",
    ]) {
      const { config } = ADAPTIVE_BUILDER_PRESETS.find(
        (preset) => preset.id === id,
      )!
      const installed = targets(config)
      expect(installed).not.toContain("badge")
      if (id !== "by-input-capability")
        expect(installed).not.toContain("button")
    }
    const select: AdaptiveBuilderConfig = {
      content: createDefaultContent("select"),
      surfaces: {
        base: createDefaultContainer("drawer"),
      },
      includeOverlaySync: true,
    }
    expect(targets(select)).toContain("radio-group")
    expect(targets(select)).not.toContain("select")
    const popover = reconcileContainerEdit(
      resolveStudio(select),
      "md",
      "popover",
    )
    expect(targets(popover)).toContain("select")
    expect(targets(popover)).not.toContain("popover")
  })

  it.each(BREAKPOINTS.filter((tier) => /^\d/.test(tier)))(
    "copies valid TSX for a persistent Select switching at %s",
    (tier) => {
      const code = recipeCode({
        content: createDefaultContent("select"),
        surfaces: {
          base: createDefaultContainer("drawer", "select"),
          [tier]: createDefaultContainer("popover", "select"),
        },
        includeOverlaySync: true,
      })
      expect(code).toContain(tier)
    },
  )

  it("generates accurate runtime TSX and CLI install commands across presets, staged pairs, menus, combobox, breadcrumb, pure layouts, and 2xl spreads", () => {
    const layoutPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "cards-table-split",
    )!
    const layoutCode = recipeCode(layoutPreset.config)
    expect(layoutCode).toContain(
      'import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"',
    )
    expect(layoutCode).not.toContain("useAdaptiveOverlay")
    expect(layoutCode).not.toContain("useAdaptiveSelection")
    expect(layoutCode).not.toContain("useStagedValue")
    const layoutCommand = namespaceCommand(layoutPreset.config).split(" ")
    expect(layoutCommand.slice(0, 4)).toEqual([
      "pnpm",
      "dlx",
      "shadcn@latest",
      "add",
    ])
    expect(layoutCommand.slice(4).sort()).toEqual([
      "@shadcn-extended/adaptive",
      "badge",
      "button",
      "card",
      "table",
    ])

    const selectionPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "accordion-tabs",
    )!
    const selectionCode = recipeCode(selectionPreset.config)
    expect(selectionCode).toContain("useAdaptiveSelection")
    expect(selectionCode).toContain("<Accordion")
    expect(selectionCode).toContain("<Tabs")
    expect(selectionCode).not.toContain("useAdaptiveOverlay")
    expect(namespaceCommand(selectionPreset.config)).toContain(
      "@shadcn-extended/use-adaptive-selection",
    )

    const stagedDatePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "date-picker-staged",
    )!
    const stagedDateCode = recipeCode(stagedDatePreset.config)
    expect(stagedDateCode).toContain(
      'import { useStagedValue } from "@/hooks/use-staged-value"',
    )
    expect(stagedDateCode).toContain("useStagedValue(")
    const staged = recipeBinding(stagedDateCode, "useStagedValue")
    expect(stagedDateCode).toContain(`${staged}.bindOverlay(`)
    expect(stagedDateCode).toContain(`${staged}.draft`)
    expect(stagedDateCode).toContain(`${staged}.committed`)
    expect(stagedDateCode).toContain("new Intl.DateTimeFormat(")
    expect(stagedDateCode).not.toContain("date-fns")
    expect(namespaceCommand(stagedDatePreset.config)).toContain(
      "@shadcn-extended/use-staged-value",
    )

    const calendarRangeCode = recipeCode({
      content: createDefaultContent("calendar-range"),
      surfaces: {
        base: createDefaultContainer("drawer", "calendar-range"),
        md: createDefaultContainer("popover", "calendar-range"),
      },
      includeOverlaySync: true,
    })
    expect(calendarRangeCode).toContain("new Intl.DateTimeFormat(")
    const formatter = recipeBinding(calendarRangeCode, "Intl.DateTimeFormat")
    expect(calendarRangeCode).toContain(`${formatter}.format(`)
    expect(calendarRangeCode).not.toContain("date-fns")

    const facetedPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "faceted-filter-staged",
    )!
    const facetedCode = recipeCode(facetedPreset.config)
    expect(facetedCode).toContain("<FacetedFilterInline")
    expect(facetedCode).toContain("<FacetedFilter")
    expect(facetedCode).toContain("useStagedValue")
    expect(namespaceCommand(facetedPreset.config)).toContain(
      "@shadcn-extended/faceted-filter",
    )

    const menuDropdownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-dropdown",
    )!
    const menuDropdownCode = recipeCode(menuDropdownPreset.config)
    expect(menuDropdownCode).toContain("<MenuList")
    expect(menuDropdownCode).toContain("<DropdownMenu")
    const menuDropdownOverlay = recipeBinding(
      menuDropdownCode,
      "useAdaptiveOverlay",
    )
    expect(menuDropdownCode).toContain(
      `modal={${menuDropdownOverlay}.modal === true}`,
    )
    expect(menuDropdownCode).toContain(
      'from "@/components/ui/shadcn-extended/menu-list"',
    )
    expect(menuDropdownCode).toContain("useMenuListSession(")
    expect(namespaceCommand(menuDropdownPreset.config)).toContain(
      "@shadcn-extended/menu-list",
    )

    const menuContextPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-context",
    )!
    const menuContextCode = recipeCode(menuContextPreset.config)
    expect(menuContextCode).toContain("<ContextMenu")
    const menuContextBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(menuContextPreset.config),
        simulatedBreakpoint: "base",
      }),
    )
    expect(menuContextBaseHtml).toContain('data-slot="context-menu-trigger"')
    expect(menuContextBaseHtml).toContain("Right-click or long-press here")

    const menuMenubarPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "menu-list-menubar",
    )!
    const menuMenubarCode = recipeCode(menuMenubarPreset.config)
    expect(menuMenubarCode).toContain("<Menubar")
    const menuMenubarBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(menuMenubarPreset.config),
        simulatedBreakpoint: "base",
      }),
    )
    expect(menuMenubarBaseHtml).toContain('data-slot="menubar"')
    expect(menuMenubarBaseHtml).toContain(">File<")
    expect(menuMenubarBaseHtml).toContain(">Edit<")
    expect(menuMenubarBaseHtml).toContain(">View<")

    const persistentSelectConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("select"),
      surfaces: {
        base: createDefaultContainer("drawer", "select"),
        md: createDefaultContainer("popover", "select"),
      },
      includeOverlaySync: true,
    }
    const persistentSelectCode = recipeCode(persistentSelectConfig)
    expect(persistentSelectCode).toContain("<Select")
    expect(namespaceCommand(persistentSelectConfig).split(" ")).toContain(
      "radio-group",
    )
    const persistentSelectBaseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(persistentSelectConfig),
        simulatedBreakpoint: "base",
      }),
    )
    expect(persistentSelectBaseHtml).toContain('data-slot="select-trigger"')

    const navPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "nav-list-navigation",
    )!
    const navCode = recipeCode(navPreset.config)
    expect(navCode).toContain("<NavList")
    expect(navCode).toContain("<NavigationMenu")
    expect(namespaceCommand(navPreset.config)).toContain(
      "@shadcn-extended/nav-list",
    )

    const comboboxPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "combobox-inline-popup",
    )!
    const comboboxCode = recipeCode(comboboxPreset.config)
    expect(comboboxCode).toContain("<Combobox")
    expect(comboboxCode).toContain("modal={false}")
    expect(comboboxCode).toContain("<ComboboxContent")
    expect(namespaceCommand(comboboxPreset.config)).toContain("combobox")

    const breadcrumbPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "breadcrumb-collapse",
    )!
    expect(breadcrumbPreset.surface).toBe("Breadcrumb")
    const breadcrumbCode = recipeCode(breadcrumbPreset.config)
    expect(breadcrumbCode).toContain(
      'import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"',
    )
    expect(breadcrumbCode).toContain('from "@/components/ui/breadcrumb"')
    expect(breadcrumbCode).toContain("<BreadcrumbEllipsis")
    expect(breadcrumbCode).toContain("useAdaptiveOverlay()")
    const breadcrumbOverlay = recipeBinding(
      breadcrumbCode,
      "useAdaptiveOverlay",
    )
    expect(breadcrumbCode).toContain(
      `modal={${breadcrumbOverlay}.modal === true}`,
    )
    const breadcrumbCli = namespaceCommand(breadcrumbPreset.config)
    expect(breadcrumbCli).toContain("@shadcn-extended/use-breadcrumb-collapse")
    expect(breadcrumbCli).toContain("breadcrumb")
    expect(breadcrumbCli).toContain("@shadcn-extended/menu-list")

    const actionBarPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "action-bar-drawer",
    )!
    expect(recipeCode(actionBarPreset.config)).toContain("<ActionBar")
    expect(namespaceCommand(actionBarPreset.config)).toContain(
      "@shadcn-extended/action-bar",
    )

    const commandPalettePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "command-palette",
    )!
    expect(recipeCode(commandPalettePreset.config)).toContain(
      "<DrawerKeyboardShell",
    )
    expect(namespaceCommand(commandPalettePreset.config)).toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )

    const alertPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "alert-drawer-dialog",
    )!
    const alertCode = recipeCode(alertPreset.config)
    expect(alertCode).toContain("<AlertDrawer")
    expect(alertCode).toContain("<AlertDialog")

    const drilldownPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drilldown-drawer-sheet-dialog",
    )!
    const drilldownCode = recipeCode(drilldownPreset.config)
    expect(drilldownCode).toContain("useDrilldown(")
    const drilldown = recipeBinding(drilldownCode, "useDrilldown")
    expect(drilldownCode).toContain(`${drilldown}.bindOverlay(`)
    expect(drilldownCode).toContain("<Drilldown")

    const dateTimeCode = recipeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "date-time-picker")!.config,
    )
    expect(dateTimeCode).toContain("<DateTimePickerPanel")
    expect(dateTimeCode).toContain("<DateTimePickerTrigger")
    expect(dateTimeCode).toContain("new Intl.DateTimeFormat(")
    expect(dateTimeCode).not.toContain("date-fns")

    const timeRangeCode = recipeCode(
      ADAPTIVE_BUILDER_PRESETS.find((p) => p.id === "time-range-picker")!
        .config,
    )
    expect(timeRangeCode).toContain("<TimeRangePickerPanel")
    expect(timeRangeCode).toContain("<TimeRangePickerApply")

    const byInputPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "by-input-capability",
    )!
    expect(recipeCode(byInputPreset.config)).toContain("<ByInput")
    expect(namespaceCommand(byInputPreset.config)).toContain(
      "@shadcn-extended/by-input",
    )

    const navbarProgressPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "navbar-scroll-progress",
    )!
    const navbarProgressCode = recipeCode(navbarProgressPreset.config)
    expect(navbarProgressCode).toContain("<NavbarProvider")
    expect(navbarProgressCode).toContain("<ScrollProgress")

    const custom2xlConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: { id: "drawer", edge: "left", showSwipeHandle: false },
        md: { id: "popover", edge: "top", align: "end" },
        "2xl": createDefaultContainer("none"),
      },
      includeOverlaySync: true,
    }
    const customCode = recipeCode(custom2xlConfig)
    expect(customCode).toContain("useAdaptiveOverlay()")
    expect(customCode).toContain('swipeDirection="left"')
    expect(customCode).toContain('side="top"')
    expect(customCode).toContain('align="end"')
    const controller = recipeBinding(customCode, "useAdaptiveOverlay")
    expect(customCode).toContain(`overlay={${controller}}`)
    expect(customCode).toMatch(/\{\.\.\.\{\s*["']2xl["']:\s*null\s*\}\}/)

    const hoverCardConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("drawer"),
        md: { id: "hover-card", edge: "top", align: "center" },
      },
      includeOverlaySync: true,
    }
    const hoverCardCode = recipeCode(hoverCardConfig)
    expect(hoverCardCode).toContain("<HoverCard")
    expect(hoverCardCode).toContain('swipeDirection="down"')
    const hoverOverlay = recipeBinding(hoverCardCode, "useAdaptiveOverlay")
    expect(hoverCardCode).toContain(`${hoverOverlay}.hoverCardContent`)

    const unsyncedConfig: AdaptiveBuilderConfig = {
      ...custom2xlConfig,
      includeOverlaySync: false,
    }
    const unsyncedCode = recipeCode(unsyncedConfig)
    expect(unsyncedCode).not.toContain("useAdaptiveOverlay")
    expect(unsyncedCode).not.toMatch(/\boverlay=\{[\w$]+\}/)
    expect(unsyncedCode).not.toMatch(/\{\.\.\.[\w$]+\.root\}/)
    expect(namespaceCommand(unsyncedConfig)).not.toContain(
      "@shadcn-extended/use-adaptive-overlay",
    )

    const standaloneBreadcrumbConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("breadcrumb"),
      surfaces: {
        base: createDefaultContainer("inline"),
      },
      includeOverlaySync: false,
    }
    const standaloneBreadcrumbCode = recipeCode(standaloneBreadcrumbConfig)
    expect(standaloneBreadcrumbCode).toContain("useBreadcrumbCollapse(")
    expect(standaloneBreadcrumbCode).not.toContain("useAdaptiveOverlay")
    expect(namespaceCommand(standaloneBreadcrumbConfig)).toContain(
      "@shadcn-extended/use-breadcrumb-collapse",
    )
  })

  it("emits @shadcn-extended/adaptive-overlay-css for multi-tier Dialog/Sheet compositions without DrawerKeyboardShell and omits duplicates", () => {
    const sheetDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
        md: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    const sheetDialogCli = namespaceCommand(sheetDialogConfig)
    expect(sheetDialogCli).toContain("@shadcn-extended/adaptive-overlay-css")
    expect(sheetDialogCli).toContain("@shadcn-extended/use-adaptive-overlay")
    expect(sheetDialogCli).not.toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )

    const drawerDialogPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drawer-dialog",
    )!
    expect(namespaceCommand(drawerDialogPreset.config)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )
    const drawerSheetDialogPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "drawer-sheet-dialog",
    )!
    expect(namespaceCommand(drawerSheetDialogPreset.config)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    const sheetInlineConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
        md: createDefaultContainer("inline"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(sheetInlineConfig)).toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // Command Palette preset includes drawer-keyboard-shell (which pulls adaptive-overlay-css transitively) -> no duplicate
    const commandPalettePreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "command-palette",
    )!
    const commandPaletteCli = namespaceCommand(commandPalettePreset.config)
    expect(commandPaletteCli).toContain(
      "@shadcn-extended/drawer-keyboard-shell",
    )
    expect(commandPaletteCli).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    // AlertDrawer -> Dialog pulls drawer-keyboard-shell -> adaptive-overlay-css transitively -> no duplicate
    const alertDrawerDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("alert-confirm"),
      surfaces: {
        base: createDefaultContainer("alert-drawer"),
        md: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    const alertDrawerDialogCli = namespaceCommand(alertDrawerDialogConfig)
    expect(alertDrawerDialogCli).toContain("@shadcn-extended/alert-drawer")
    expect(alertDrawerDialogCli).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    const singleDialogConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("dialog"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(singleDialogConfig)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    const singleSheetConfig: AdaptiveBuilderConfig = {
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("sheet"),
      },
      includeOverlaySync: true,
    }
    expect(namespaceCommand(singleSheetConfig)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )

    const layoutPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "cards-table-split",
    )!
    expect(namespaceCommand(layoutPreset.config)).not.toContain(
      "@shadcn-extended/adaptive-overlay-css",
    )
  })

  it("renders AdaptiveBuilderPlayground cleanly via SSR without extra landmarks", () => {
    const html = renderToStaticMarkup(
      createElement(AdaptiveBuilderPlayground, {
        formatRegistryTarget,
        onBackToShowcase: () => {},
        backLabel: "Back to Playgrounds",
        asMain: false,
      }),
    )

    expect(html).toContain("Adaptive Composer Studio")
    expect(html).toContain("Edit composition")
    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).not.toContain('id="studio-sync-overlay"')
    expect(html).toContain("View code")
    expect(html).not.toContain('data-testid="adaptive-builder-code-output"')
    expect(html).toContain('data-testid="adaptive-builder-live-output"')
    expect(html).not.toContain("<main")
    expect(html).not.toContain("<header")
    expect(html).not.toContain("Overlay Content")
  })

  it("renders ContainerSettingsPopover and ContentSettingsPopover cleanly via SSR with zero dead buttons", () => {
    expect(
      renderToStaticMarkup(
        createElement(ContainerSettingsPopover, {
          breakpoint: "base",
          pair: resolveBuilderCascade({
            content: { id: "form" },
            surfaces: { base: { id: "inline" } },
            includeOverlaySync: true,
          }).base.effectivePair!,
          isExplicit: true,
          sourceBreakpoint: "base",
          includeOverlaySync: true,
          onPatch: () => {},
          onResetDefaults: () => {},
        }),
      ),
    ).toBe("")

    expect(
      renderToStaticMarkup(
        createElement(ContentSettingsPopover, {
          content: createDefaultContent("form"),
          onPatch: () => {},
          onResetDefaults: () => {},
        }),
      ),
    ).toBe("")

    const customizedTriggerHtml = renderToStaticMarkup(
      createElement(ContainerSettingsPopover, {
        breakpoint: "base",
        pair: resolveBuilderCascade(
          getStudioPreset("faceted-filter-staged").config,
        ).base.effectivePair!,
        isExplicit: true,
        sourceBreakpoint: "base",
        includeOverlaySync: true,
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(customizedTriggerHtml).toContain(
      "Drawer settings at base (customized)",
    )
    expect(customizedTriggerHtml).toContain("bg-primary")
    expect(customizedTriggerHtml).not.toContain("data-inherited")

    const inheritedTriggerHtml = renderToStaticMarkup(
      createElement(ContainerSettingsPopover, {
        breakpoint: "md",
        pair: resolveBuilderCascade(
          getStudioPreset("faceted-filter-staged").config,
        ).base.effectivePair!,
        isExplicit: false,
        sourceBreakpoint: "base",
        includeOverlaySync: true,
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(inheritedTriggerHtml).toContain(
      "Drawer settings at md, inherited from base",
    )
    expect(inheritedTriggerHtml).toContain("data-inherited")
    expect(inheritedTriggerHtml).not.toContain("bg-primary")

    const tabsTriggerHtml = renderToStaticMarkup(
      createElement(ContentSettingsPopover, {
        content: { id: "tabs", orientation: "vertical" },
        onPatch: () => {},
        onResetDefaults: () => {},
      }),
    )
    expect(tabsTriggerHtml).toContain("Tabs settings (customized)")
    expect(tabsTriggerHtml).toContain("bg-primary")
  })

  it("server-renders every preset, container and content type", () => {
    for (const preset of ADAPTIVE_BUILDER_PRESETS) {
      for (const bp of ["base", "md", "lg"] as const) {
        const html = renderToStaticMarkup(
          createElement(AdaptiveBuilderStage, {
            studio: resolveStudio(preset.config),
            simulatedBreakpoint: bp,
          }),
        )
        expect(
          html,
          `Preset ${preset.id} at ${bp} should render live output`,
        ).toContain('data-testid="adaptive-builder-live-output"')
      }
      const presetTsx = recipeCode(preset.config)
      expect(presetTsx).toContain("export function AdaptiveExample()")
      expect(presetTsx).not.toContain("date-fns")
    }

    for (const containerMeta of BUILDER_CONTAINER_CATALOG) {
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent(containerMeta.canonicalContent),
        surfaces: {
          base: createDefaultContainer(
            containerMeta.id,
            containerMeta.canonicalContent,
          ),
        },
        includeOverlaySync: true,
      }
      const html = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          studio: resolveStudio(config),
          simulatedBreakpoint: "base",
        }),
      )
      expect(
        html,
        `Container ${containerMeta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
      expect(recipeCode(config)).toContain("export function AdaptiveExample()")
    }

    for (const contentMeta of BUILDER_CONTENT_CATALOG) {
      const containerId = contentMeta.recommendedContainers[0]
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent(contentMeta.id),
        surfaces: {
          base: createDefaultContainer(containerId, contentMeta.id),
        },
        includeOverlaySync: true,
      }
      const html = renderToStaticMarkup(
        createElement(AdaptiveBuilderStage, {
          studio: resolveStudio(config),
          simulatedBreakpoint: "base",
        }),
      )
      expect(
        html,
        `Content ${contentMeta.id} should render cleanly via SSR`,
      ).toContain('data-testid="adaptive-builder-live-output"')
      const contentTsx = recipeCode(config)
      expect(contentTsx).toContain("export function AdaptiveExample()")
      expect(contentTsx).not.toContain("date-fns")
    }
  })

  it("renders live Breadcrumb Collapse preset across base, sm, md, and lg breakpoints with real useBreadcrumbCollapse slicing", () => {
    const breadcrumbPreset = ADAPTIVE_BUILDER_PRESETS.find(
      (p) => p.id === "breadcrumb-collapse",
    )!

    const baseHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(breadcrumbPreset.config),
        simulatedBreakpoint: "base",
      }),
    )
    expect(baseHtml).toContain('data-testid="studio-breadcrumb-trail"')
    expect(baseHtml).toContain('data-collapsed="true"')
    expect(baseHtml).toContain('data-collapsed-count="3"')
    expect(baseHtml).toContain('data-slot="breadcrumb-ellipsis"')

    const smHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(breadcrumbPreset.config),
        simulatedBreakpoint: "sm",
      }),
    )
    expect(smHtml).toContain('data-collapsed="true"')
    expect(smHtml).toContain('data-collapsed-count="2"')

    const mdHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(breadcrumbPreset.config),
        simulatedBreakpoint: "md",
      }),
    )
    expect(mdHtml).toContain('data-collapsed="true"')
    expect(mdHtml).toContain('data-collapsed-count="1"')
    expect(mdHtml).toContain('data-slot="breadcrumb-ellipsis"')

    const lgHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio(breadcrumbPreset.config),
        simulatedBreakpoint: "lg",
      }),
    )
    expect(lgHtml).toContain('data-collapsed="false"')
    expect(lgHtml).toContain('data-collapsed-count="0"')
    expect(lgHtml).not.toContain('data-slot="breadcrumb-ellipsis"')
    for (const label of [
      "Home",
      "Workspace",
      "Design System",
      "Components",
      "Breadcrumb",
    ]) {
      expect(lgHtml).toContain(label)
    }
  })

  it("resolves typed overflow policy and edits overflow surfaces and widths through model reconcilers", () => {
    const navOverflow = getStudioPreset("navigation-menu-overflow").config
    const resolved = resolveStudio(navOverflow)
    expect(resolved.overflow).toEqual({
      kind: "navigation",
      navigation: true,
      width: 144,
      minWidth: 64,
      maxWidth: 560,
      adaptive: true,
      responsive: { base: "drawer", md: "dropdown" },
    })
    expect(resolved.usesLocalPicker).toBe(false)
    expect(resolved.persistentHost).toBeNull()
    expect(resolved.breadcrumbCollapseMap).toEqual({})

    // reconcileContainerEdit accepts overflow surfaces ("drawer" | "dropdown-menu")
    // even for nav-list (which does not accept dropdown-menu in composition mode)
    // and rejects unsupported surfaces.
    expect(reconcileContainerEdit(resolved, "sm", "dialog")).toBe(navOverflow)
    const smDropdown = reconcileContainerEdit(resolved, "sm", "dropdown-menu")
    const afterSm = resolveStudio(smDropdown)
    expect(afterSm.overflow?.responsive).toEqual({
      base: "drawer",
      sm: "dropdown",
      md: "dropdown",
    })
    const mdInherited = reconcileContainerEdit(afterSm, "md", null)
    const afterInherit = resolveStudio(mdInherited)
    expect(afterInherit.overflow?.responsive).toEqual({
      base: "drawer",
      sm: "dropdown",
    })
    const standalone = resolveStudio(
      reconcileContainerEdit(afterInherit, "base", "dropdown-menu"),
    )
    expect(standalone.overflow?.adaptive).toBe(false)
    expect(standalone.hasOverlay).toBe(false)

    // reconcileOverflowWidth clamps integers to [minWidth, maxWidth] and no-ops outside overflow mode.
    expect(reconcileOverflowWidth(resolved, 10).overflowWidth).toBe(64)
    expect(reconcileOverflowWidth(resolved, 999).overflowWidth).toBe(560)
    expect(reconcileOverflowWidth(resolved, 200.4).overflowWidth).toBe(200)
    expect(reconcileOverflowWidth(resolved, 144)).toBe(navOverflow)
    const formStudio = resolveStudio(INITIAL_ADAPTIVE_BUILDER_CONFIG)
    expect(formStudio.overflow).toBeNull()
    expect(reconcileOverflowWidth(formStudio, 200)).toBe(formStudio.config)
  })

  it("shares canonical seeds, overlay copy, footer precedence, staged state keys, and local-open rules between Studio model and codegen", () => {
    // 1. Canonical calendar-range seed (2026-06-19) matches live preview and exported TSX.
    expect(STUDIO_SEEDS["calendar-range"].to).toBe("2026-06-19T12:00:00.000Z")
    const rangeCode = recipeCode({
      content: createDefaultContent("calendar-range"),
      surfaces: {
        base: createDefaultContainer("drawer", "calendar-range"),
        md: createDefaultContainer("popover", "calendar-range"),
      },
      includeOverlaySync: true,
    })
    expect(rangeCode).toContain("2026-06-19T12:00:00.000Z")
    expect(rangeCode).not.toContain("2026-06-18")

    // 2. Canonical overlay copy aligns time-range-picker ("Focus block") and other overlays.
    expect(BUILDER_CONTENT_BY_ID["time-range-picker"].overlay.title).toBe(
      "Focus block",
    )
    expect(BUILDER_CONTENT_BY_ID["faceted-filter"].overlay.title).toBe(
      "Filter status",
    )
    expect(BUILDER_CONTENT_BY_ID["bulk-actions"].overlay.triggerLabel).toBe(
      "Bulk actions",
    )
    expect(BUILDER_CONTENT_BY_ID["bulk-actions"].overlay.title).toBe(
      "Bulk actions",
    )
    expect(BUILDER_CONTENT_BY_ID["command-panel"].overlay.title).toBe(
      "Command palette",
    )
    expect(BUILDER_CONTENT_BY_ID["alert-confirm"].overlay).toEqual({
      triggerLabel: "Delete project",
      title: "Delete project?",
      description: "This action cannot be undone.",
    })

    // 3. Staged state key resolved directly on ResolvedStudio.
    const stagedCalendar = resolveStudio(
      getStudioPreset("date-picker-staged").config,
    )
    expect(stagedCalendar.stagedContentId).toBe("calendar")
    expect(stagedCalendar.stagedStateKey).toBe("calendar")
    const stagedField = resolveStudio(getStudioPreset("date-field").config)
    expect(stagedField.stagedContentId).toBe("date-field")
    expect(stagedField.stagedStateKey).toBe("date-picker")

    // 4. Footer precedence: breadcrumb omits footer, form has save, drilldown is close-only,
    // alert-confirm forces Cancel+Delete even on unsynced Popover, calendar Popover suppresses close.
    const breadcrumbStudio = resolveStudio(
      getStudioPreset("breadcrumb-collapse").config,
    )
    expect(
      resolveOverlayFooter(
        breadcrumbStudio.cascade.base.effectivePair!,
        breadcrumbStudio,
      ).kind,
    ).toBe("none")

    const drilldownStudio = resolveStudio(
      getStudioPreset("drilldown-drawer-sheet-dialog").config,
    )
    expect(
      resolveOverlayFooter(
        drilldownStudio.cascade.base.effectivePair!,
        drilldownStudio,
      ),
    ).toMatchObject({ kind: "close", allowsClose: true, showClose: true })

    const unsyncedAlertPopover = resolveStudio({
      content: createDefaultContent("alert-confirm"),
      surfaces: {
        base: { id: "popover", showFooterClose: false },
      },
      includeOverlaySync: false,
    })
    expect(
      resolveOverlayFooter(
        unsyncedAlertPopover.cascade.base.effectivePair!,
        unsyncedAlertPopover,
      ),
    ).toMatchObject({ kind: "confirm", allowsClose: true, showClose: true })

    const calendarPopoverInStagedSession = resolveOverlayFooter(
      stagedCalendar.cascade.md.effectivePair!,
      stagedCalendar,
    )
    expect(calendarPopoverInStagedSession).toEqual({
      kind: "staged",
      allowsClose: false,
      showClose: false,
      dynamicStaged: true,
      immediateFallback: "none",
    })
    const stagedCalendarCode = recipeCode(stagedCalendar.config)
    expect(stagedCalendarCode).toMatch(
      /\{isStaged && \(\s*<div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3">/,
    )

    // 5. Local-open predicate covers alert-confirm in generic shells when syncOverlay is off.
    expect(unsyncedAlertPopover.usesLocalPicker).toBe(true)
    expect(
      pairNeedsLocalOpen(unsyncedAlertPopover.cascade.base.effectivePair!),
    ).toBe(true)
    const unsyncedAlertDialog = resolveStudio({
      content: createDefaultContent("alert-confirm"),
      surfaces: { base: createDefaultContainer("dialog") },
      includeOverlaySync: false,
    })
    const unsyncedAlertCode = recipeCode(unsyncedAlertDialog.config)
    expect(unsyncedAlertCode).toContain("<Dialog {...localPicker}>")
    expect(unsyncedAlertCode).toContain("setOpenedAt(null)")

    const unsyncedForm = resolveStudio({
      content: createDefaultContent("form"),
      surfaces: { base: createDefaultContainer("drawer") },
      includeOverlaySync: false,
    })
    expect(unsyncedForm.usesLocalPicker).toBe(false)
    expect(pairNeedsLocalOpen(unsyncedForm.cascade.base.effectivePair!)).toBe(
      false,
    )
  })

  it("guards staged panel footers when showFooterClose is false or breakpoint-varying", () => {
    const noClose = recipeCode({
      content: createDefaultContent("calendar"),
      surfaces: {
        base: { id: "drawer", staged: true, showFooterClose: false },
        md: { id: "sheet", staged: false, showFooterClose: false },
        lg: { id: "dialog", staged: false, showFooterClose: false },
      },
      includeOverlaySync: true,
    })
    for (const tag of ["DrawerFooter", "SheetFooter", "DialogFooter"]) {
      expect(noClose).toMatch(new RegExp(`\\{isStaged && \\(\\s*<${tag}\\b`))
    }
    expect(noClose).not.toContain("setOpenedAt")
    expect(noClose).toContain("overlay.close()")

    const varying = recipeCode({
      content: createDefaultContent("calendar"),
      surfaces: {
        base: { id: "drawer", staged: true, showFooterClose: true },
        sm: { id: "drawer", staged: true, showFooterClose: false },
        md: { id: "dialog", staged: false, showFooterClose: true },
        lg: { id: "dialog", staged: false, showFooterClose: false },
      },
      includeOverlaySync: true,
    })
    for (const tag of ["DrawerFooter", "DialogFooter"]) {
      expect(varying).toMatch(
        new RegExp(`\\{\\(isStaged \\|\\| [\\w$]+\\) && \\(\\s*<${tag}\\b`),
      )
    }
    expect(varying).not.toContain("setOpenedAt")
    expect(
      recipeCode(getStudioPreset("date-picker-staged").config),
    ).not.toContain("setOpenedAt")
  })

  it("strips overflowWidth when reconcileContentEdit leaves an overflow preset", () => {
    for (const [presetId, nextId] of [
      ["navigation-menu-overflow", "form"],
      ["navigation-menu-overflow", "breadcrumb"],
      ["breadcrumb-overflow", "form"],
      ["breadcrumb-overflow", "nav-list"],
    ] as const) {
      const overflowConfig = getStudioPreset(presetId).config
      const { config } = reconcileContentEdit(overflowConfig, nextId)
      expect(config.overflowWidth).toBeUndefined()
      expect(isAdaptiveBuilderConfig(config)).toBe(true)
      expect(resolveStudio(config).overflow).toBeNull()
    }
  })

  it("fails closed when an overflow recipe source is missing or duplicates its editable defaults region", async ({
    onTestFinished,
  }) => {
    const navOverflow = resolveStudio(
      reconcileOverflowWidth(
        resolveStudio(getStudioPreset("navigation-menu-overflow").config),
        280,
      ),
    ).overflow!
    const breadcrumbOverflow = resolveStudio(
      reconcileOverflowWidth(
        resolveStudio(getStudioPreset("breadcrumb-overflow").config),
        320,
      ),
    ).overflow!

    const navRaw = (
      await import("../../src/recipes/navigation/browse-overflow.tsx?raw")
    ).default
    const breadcrumbRaw = (
      await import("../../src/recipes/navigation/browse-ancestors.tsx?raw")
    ).default
    const { ImportCollector } =
      await import("../../src/playgrounds/adaptive-builder/codegen/recipe")

    onTestFinished(() => {
      vi.doUnmock("../../src/recipes/navigation/browse-overflow.tsx?raw")
      vi.doUnmock("../../src/recipes/navigation/browse-ancestors.tsx?raw")
      vi.resetModules()
    })

    // 1. Renamed / missing defaults region must throw instead of silently dropping width & Breakpoint.
    vi.resetModules()
    vi.doMock("../../src/recipes/navigation/browse-overflow.tsx?raw", () => ({
      default: navRaw.replace("const defaults =", "const initialSettings ="),
    }))
    vi.doMock("../../src/recipes/navigation/browse-ancestors.tsx?raw", () => ({
      default: breadcrumbRaw.replace(
        "const defaults =",
        "const initialSettings =",
      ),
    }))
    const missingMod =
      await import("../../src/playgrounds/adaptive-builder/menus-nav/overflow/codegen")
    expect(() =>
      missingMod.generateOverflowRecipe(
        navOverflow,
        new ImportCollector(),
        formatRegistryTarget,
      ),
    ).toThrow(/defaults/i)
    expect(() =>
      missingMod.generateOverflowRecipe(
        breadcrumbOverflow,
        new ImportCollector(),
        formatRegistryTarget,
      ),
    ).toThrow(/defaults/i)

    // 2. Ambiguous duplicate defaults regions must also throw.
    vi.resetModules()
    vi.doMock("../../src/recipes/navigation/browse-overflow.tsx?raw", () => ({
      default: `${navRaw}\nconst defaults = { maxWidth: 999 } as const\n`,
    }))
    vi.doMock("../../src/recipes/navigation/browse-ancestors.tsx?raw", () => ({
      default: `${breadcrumbRaw}\nconst defaults = { maxWidth: 999 } as const\n`,
    }))
    const duplicateMod =
      await import("../../src/playgrounds/adaptive-builder/menus-nav/overflow/codegen")
    expect(() =>
      duplicateMod.generateOverflowRecipe(
        navOverflow,
        new ImportCollector(),
        formatRegistryTarget,
      ),
    ).toThrow(/defaults/i)
    expect(() =>
      duplicateMod.generateOverflowRecipe(
        breadcrumbOverflow,
        new ImportCollector(),
        formatRegistryTarget,
      ),
    ).toThrow(/defaults/i)

    // 3. Valid adaptive overflow export computes installation directly without synthetic fake imports
    //    and embeds the user's chosen maxWidth & responsive Breakpoint map.
    vi.doUnmock("../../src/recipes/navigation/browse-overflow.tsx?raw")
    vi.doUnmock("../../src/recipes/navigation/browse-ancestors.tsx?raw")
    vi.resetModules()
    const validMod =
      await import("../../src/playgrounds/adaptive-builder/menus-nav/overflow/codegen")
    const collector = new ImportCollector()
    const result = validMod.generateOverflowRecipe(
      navOverflow,
      collector,
      (name) => `@shadcn-extended/${name}`,
    )
    expect(result.code).toContain('"maxWidth": 280')
    expect(result.code).toContain('"md": "dropdown"')
    expect(collector.format()).toEqual([])
    expect(result.installCommand.split(" ").slice(4).sort()).toEqual([
      "@shadcn-extended/nav-list",
      "@shadcn-extended/navigation-menu-overflow-list",
      "@shadcn-extended/use-adaptive-overlay",
    ])
  })

  it("aligns live Studio stage and emitted recipes on Drawer corner close, Popover footer, Combobox empty copy, and FacetedFilter placeholder", () => {
    // Drift 1: Drawer corner close uses logical end-3 positioning in emitted TSX (matching live stage).
    const drawerCloseCode = recipeCode({
      content: createDefaultContent("form"),
      surfaces: {
        base: { id: "drawer", showCloseButton: true },
      },
      includeOverlaySync: false,
    })
    expect(drawerCloseCode).toContain('className="absolute top-3 end-3"')
    expect(drawerCloseCode).not.toContain("right-3")

    // Drift 2: Popover footer wrapper classes match live stage across both regular and staged footers.
    const regularPopoverCode = recipeCode({
      content: createDefaultContent("form"),
      surfaces: {
        base: createDefaultContainer("popover"),
      },
      includeOverlaySync: false,
    })
    const expectedPopoverFooter =
      'className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3"'
    expect(regularPopoverCode).toContain(expectedPopoverFooter)
    expect(regularPopoverCode).not.toContain("border-t pt-2")

    const stagedPopoverCode = recipeCode(
      getStudioPreset("date-picker-staged").config,
    )
    expect(stagedPopoverCode).toContain(expectedPopoverFooter)
    expect(stagedPopoverCode).not.toContain("border-t pt-2")

    // Drift 3: Combobox empty copy matches live stage across both inline and native popup branches.
    const comboboxCode = recipeCode(
      getStudioPreset("combobox-inline-popup").config,
    )
    expect(comboboxCode).toContain(
      "<ComboboxEmpty>No frameworks found.</ComboboxEmpty>",
    )
    expect(comboboxCode).not.toContain("No framework found.")
    const inlineComboboxHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio({
          content: createDefaultContent("combobox"),
          surfaces: { base: createDefaultContainer("inline") },
          includeOverlaySync: false,
        }),
        simulatedBreakpoint: "base",
      }),
    )
    expect(inlineComboboxHtml).toContain("Search frameworks…")

    // Drift 4: FacetedFilter search placeholder uses typographic ellipsis in both live stage and codegen.
    const facetedCode = recipeCode(
      getStudioPreset("faceted-filter-staged").config,
    )
    expect(facetedCode).toContain('placeholder="Filter status…"')
    expect(facetedCode).not.toContain("Filter status...")
    const inlineFacetedHtml = renderToStaticMarkup(
      createElement(AdaptiveBuilderStage, {
        studio: resolveStudio({
          content: createDefaultContent("faceted-filter"),
          surfaces: { base: createDefaultContainer("inline") },
          includeOverlaySync: false,
        }),
        simulatedBreakpoint: "base",
      }),
    )
    expect(inlineFacetedHtml).toContain('placeholder="Filter status…"')
  })
})
