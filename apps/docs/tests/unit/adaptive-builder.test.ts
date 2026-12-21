import path from "node:path"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import { formatRegistryTarget } from "../../src/lib/cli-command"
import {
  ADAPTIVE_BUILDER_PRESETS,
  BUILDER_CONTAINER_CATALOG,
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
  isContentCustomized,
  pairSupportsStaged,
  patchContainerSettings,
  reconcileContainerEdit,
  reconcileContentEdit,
  resolveStudio,
  resolveBuilderCascade,
  type AdaptiveBuilderConfig,
} from "../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { generateStudioRecipe } from "../../src/playgrounds/adaptive-builder/codegen/recipe"
import { AdaptiveBuilderStage } from "../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { studioPresetNames } from "../../src/lib/studio-presets"
import { BREAKPOINTS } from "../../src/shared/breakpoints"
import { recipeBinding, recipeCode } from "./infra/studio-recipe-helpers"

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

  it("emits const isStaged only when referenced so synced time-range-picker popover configs compile under strict noUnusedLocals", () => {
    const rootDir = path.resolve(import.meta.dirname, "../../../..")
    const configPath = path.join(rootDir, "tsconfig.json")
    const configFile = ts.readConfigFile(configPath, ts.sys.readFile)
    const parsed = ts.parseJsonConfigFileContent(
      configFile.config,
      ts.sys,
      rootDir,
    )
    const compilerOptions: ts.CompilerOptions = {
      ...parsed.options,
      noEmit: true,
      skipLibCheck: true,
      strict: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      types: ["vite/client", "node"],
    }

    const cases: readonly {
      readonly id: string
      readonly config: AdaptiveBuilderConfig
      readonly expectIsStaged: boolean
    }[] = [
      {
        id: "same_popover_staged_toggle__time-range-picker__sync_true",
        config: {
          content: { id: "time-range-picker" },
          surfaces: {
            base: { id: "popover", staged: true },
            md: { id: "popover", staged: false },
          },
          includeOverlaySync: true,
        },
        expectIsStaged: false,
      },
      {
        id: "popover_staged_to_inline__time-range-picker__sync_true",
        config: {
          content: { id: "time-range-picker" },
          surfaces: {
            base: { id: "popover", staged: true },
            md: { id: "inline" },
          },
          includeOverlaySync: true,
        },
        expectIsStaged: false,
      },
      {
        id: "drawer_staged_to_popover_imm__time-range-picker__sync_true",
        config: {
          content: { id: "time-range-picker" },
          surfaces: {
            base: { id: "drawer", staged: true },
            md: { id: "popover", staged: false },
          },
          includeOverlaySync: true,
        },
        expectIsStaged: true,
      },
      {
        id: "persistent_select_drawer_staged_to_popover_imm__sync_true",
        config: {
          content: { id: "select" },
          surfaces: {
            base: { id: "drawer", staged: true },
            md: { id: "popover", staged: false },
          },
          includeOverlaySync: true,
        },
        expectIsStaged: true,
      },
      {
        id: "faceted_filter_drawer_staged_to_popover_imm__sync_true",
        config: {
          content: { id: "faceted-filter" },
          surfaces: {
            base: { id: "drawer", staged: true },
            md: { id: "popover", staged: false },
          },
          includeOverlaySync: true,
        },
        expectIsStaged: true,
      },
    ]

    const virtualFiles = new Map<string, string>()
    for (const tc of cases) {
      const { code } = generateStudioRecipe(
        resolveStudio(tc.config),
        formatRegistryTarget,
      )
      if (tc.expectIsStaged) {
        expect(code, tc.id).toContain(
          'const isStaged = overlay.commitMode === "staged"',
        )
      } else {
        expect(code, tc.id).not.toContain("const isStaged")
      }
      virtualFiles.set(path.join(rootDir, `__virtual_${tc.id}.tsx`), code)
    }

    const baseHost = ts.createCompilerHost(compilerOptions)
    const host: ts.CompilerHost = {
      ...baseHost,
      fileExists: (fileName) =>
        virtualFiles.has(fileName) || baseHost.fileExists(fileName),
      readFile: (fileName) =>
        virtualFiles.get(fileName) ?? baseHost.readFile(fileName),
      getSourceFile: (fileName, languageVersion, onError, shouldCreate) => {
        const virtual = virtualFiles.get(fileName)
        if (virtual !== undefined) {
          return ts.createSourceFile(fileName, virtual, languageVersion)
        }
        return baseHost.getSourceFile(
          fileName,
          languageVersion,
          onError,
          shouldCreate,
        )
      },
    }

    const program = ts.createProgram(
      [...virtualFiles.keys()],
      compilerOptions,
      host,
    )
    const diagnostics = [...virtualFiles.keys()].flatMap((fileName) => {
      const sf = program.getSourceFile(fileName)
      return ts
        .getPreEmitDiagnostics(program, sf)
        .map(
          (diag) =>
            `${path.basename(fileName)}: TS${diag.code}: ${ts.flattenDiagnosticMessageText(diag.messageText, " ")}`,
        )
    })
    expect(diagnostics).toEqual([])
  })
})
