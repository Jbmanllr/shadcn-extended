import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { formatRegistryTarget } from "../../../../src/lib/cli-command"
import {
  ADAPTIVE_BUILDER_PRESETS,
  BUILDER_CONTAINER_CATALOG,
  BUILDER_CONTENT_BY_ID,
  BUILDER_CONTENT_CATALOG,
  getStudioPreset,
  createDefaultContainer,
  createDefaultContent,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  isAdaptiveBuilderConfig,
  pairNeedsLocalOpen,
  reconcileContainerEdit,
  reconcileContentEdit,
  reconcileOverflowWidth,
  resolveOverlayFooter,
  resolveStudio,
  resolveBuilderCascade,
  STUDIO_SEEDS,
  type AdaptiveBuilderConfig,
} from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import {
  ContainerSettingsPopover,
  ContentSettingsPopover,
} from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-settings-popover"
import { AdaptiveBuilderStage } from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-stage"
import { AdaptiveBuilderPlayground } from "../../../../src/playgrounds/adaptive-builder-playground"
import { recipeCode } from "../../infra/studio-recipe-helpers"

describe("AdaptiveBuilderPlayground SSR, overflow & stage/codegen parity", () => {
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
      const sampleContentId =
        BUILDER_CONTENT_CATALOG.find((contentMeta) =>
          contentMeta.recommendedContainers.includes(containerMeta.id),
        )?.id ?? "form"
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent(sampleContentId),
        surfaces: {
          base: createDefaultContainer(containerMeta.id, sampleContentId),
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
      await import("../../../../src/recipes/navigation/browse-overflow.tsx?raw")
    ).default
    const breadcrumbRaw = (
      await import("../../../../src/recipes/navigation/browse-ancestors.tsx?raw")
    ).default
    const { ImportCollector } =
      await import("../../../../src/playgrounds/adaptive-builder/codegen/import-collector")

    onTestFinished(() => {
      vi.doUnmock("../../../../src/recipes/navigation/browse-overflow.tsx?raw")
      vi.doUnmock("../../../../src/recipes/navigation/browse-ancestors.tsx?raw")
      vi.resetModules()
    })

    // 1. Renamed / missing defaults region must throw instead of silently dropping width & Breakpoint.
    vi.resetModules()
    vi.doMock(
      "../../../../src/recipes/navigation/browse-overflow.tsx?raw",
      () => ({
        default: navRaw.replace("const defaults =", "const initialSettings ="),
      }),
    )
    vi.doMock(
      "../../../../src/recipes/navigation/browse-ancestors.tsx?raw",
      () => ({
        default: breadcrumbRaw.replace(
          "const defaults =",
          "const initialSettings =",
        ),
      }),
    )
    const missingMod =
      await import("../../../../src/playgrounds/adaptive-builder/codegen/overflow")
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
    vi.doMock(
      "../../../../src/recipes/navigation/browse-overflow.tsx?raw",
      () => ({
        default: `${navRaw}\nconst defaults = { maxWidth: 999 } as const\n`,
      }),
    )
    vi.doMock(
      "../../../../src/recipes/navigation/browse-ancestors.tsx?raw",
      () => ({
        default: `${breadcrumbRaw}\nconst defaults = { maxWidth: 999 } as const\n`,
      }),
    )
    const duplicateMod =
      await import("../../../../src/playgrounds/adaptive-builder/codegen/overflow")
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
    vi.doUnmock("../../../../src/recipes/navigation/browse-overflow.tsx?raw")
    vi.doUnmock("../../../../src/recipes/navigation/browse-ancestors.tsx?raw")
    vi.resetModules()
    const validMod =
      await import("../../../../src/playgrounds/adaptive-builder/codegen/overflow")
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
