import { CalendarDate, parseAbsolute, Time } from "@internationalized/date"
import { describe, expect, it, vi } from "vitest"

import type { AdaptiveOverlayRootProps } from "@/hooks/use-adaptive-overlay"
import {
  createDefaultContainer,
  createDefaultContent,
  getStudioPreset,
  resolveStudio,
  type AdaptiveBuilderConfig,
  type StudioPairPlan,
} from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import {
  applyStudioDomainPatch,
  bindStagedValue,
  createStagedActionHandlers,
  formatDateRangeShort,
  formatDateShort,
  formatDateTimeShort,
  formatPickerDates,
  formatTimeRangeShort,
  formatTimeShort,
  INITIAL_STUDIO_DOMAIN_STATE,
  isStagedActive,
  menuStatusLabel,
  resolveBooleanModalRootProps,
  resolveLocalPickerOpenChange,
  resolveNoModalOverlayRootProps,
  resolveOpeningMode,
  resolveOverlayRootProps,
  resolveSummaryKey,
  shouldShowDraft,
  type StudioOverlayRootSources,
  type StudioStagedControllerLike,
} from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-session"
import { extractExportedFunctionBlock } from "../../../../src/playgrounds/adaptive-builder/codegen/declarations"

function makeOverlayRoot(
  label: string,
  modal: AdaptiveOverlayRootProps["modal"] = true,
): AdaptiveOverlayRootProps {
  return {
    open: true,
    modal,
    actionsRef: { current: null },
    onOpenChange: vi.fn(),
    onOpenChangeComplete: Object.assign(vi.fn(), {
      // Tag the handler cleanly via standard function name in test helper.
      toString: () => label,
    }),
  }
}

function makeSources(
  overrides: Partial<StudioOverlayRootSources> = {},
): StudioOverlayRootSources {
  const overlayRoot = makeOverlayRoot("overlay", "trap-focus")
  const navRoot = makeOverlayRoot("nav", true)
  const menuRoot = makeOverlayRoot("menu", true)
  const localPicker = {
    open: false,
    onOpenChange: vi.fn(),
  }
  return {
    syncOverlay: true,
    overlayRoot,
    navRoot,
    menuRoot,
    localPicker,
    bindDrilldown: (props) => ({
      ...props,
      onOpenChangeComplete: vi.fn(),
    }),
    ...overrides,
  }
}

function requirePlan(plan: StudioPairPlan | null | undefined): StudioPairPlan {
  if (!plan) throw new Error("Expected resolved StudioPairPlan")
  return plan
}

describe("Adaptive Composer Studio pure session policies", () => {
  describe("staged eligibility and ADR-0020 opening Selection Commit preservation", () => {
    it("uses the tier pair's staged flag when unsynced or before a live Surface Swap", () => {
      const studio = resolveStudio(getStudioPreset("date-picker").config)
      const drawerPlan = requirePlan(studio.plansByBreakpoint.base)
      const popoverPlan = requirePlan(studio.plansByBreakpoint.md)

      expect(drawerPlan.pair.staged).toBe(true)
      expect(popoverPlan.pair.staged).toBe(false)

      // Unsynced or idle swap follows each breakpoint's own staged flag.
      expect(
        isStagedActive(drawerPlan, {
          syncOverlay: false,
          isSwapActive: false,
          commitMode: "immediate",
        }),
      ).toBe(true)
      expect(
        isStagedActive(popoverPlan, {
          syncOverlay: true,
          isSwapActive: false,
          commitMode: "staged",
        }),
      ).toBe(false)
    })

    it("preserves the opening Selection Commit policy across a live Surface Swap for staged-capable pairs", () => {
      const studio = resolveStudio(getStudioPreset("date-picker").config)
      const drawerPlan = requirePlan(studio.plansByBreakpoint.base)
      const popoverPlan = requirePlan(studio.plansByBreakpoint.md)

      // Opened in staged Drawer -> swapped to immediate Popover: stays staged.
      expect(
        isStagedActive(popoverPlan, {
          syncOverlay: true,
          isSwapActive: true,
          commitMode: "staged",
        }),
      ).toBe(true)

      // Opened in immediate Popover -> swapped to staged Drawer: stays immediate.
      expect(
        isStagedActive(drawerPlan, {
          syncOverlay: true,
          isSwapActive: true,
          commitMode: "immediate",
        }),
      ).toBe(false)
    })

    it("never promotes an inline or non-staged content pair during a live Surface Swap", () => {
      const config: AdaptiveBuilderConfig = {
        content: createDefaultContent("date-picker"),
        surfaces: {
          base: { id: "drawer", staged: true },
          md: createDefaultContainer("inline"),
        },
        includeOverlaySync: true,
      }
      const studio = resolveStudio(config)
      const inlinePlan = requirePlan(studio.plansByBreakpoint.md)

      expect(
        isStagedActive(inlinePlan, {
          syncOverlay: true,
          isSwapActive: true,
          commitMode: "staged",
        }),
      ).toBe(false)
    })

    it("reports openingMode only when an open synced staged-capable pair diverges from the current tier default", () => {
      const studio = resolveStudio(getStudioPreset("time-picker").config)
      const drawerPair = studio.plansByBreakpoint.base!.pair
      const popoverPair = studio.plansByBreakpoint.md!.pair

      // Opened staged in Drawer, currently at immediate Popover -> reports "staged".
      expect(
        resolveOpeningMode({
          syncOverlay: true,
          overlayOpen: true,
          activePair: popoverPair,
          commitMode: "staged",
        }),
      ).toBe("staged")

      // Opened immediate in Popover, currently at staged Drawer -> reports "immediate".
      expect(
        resolveOpeningMode({
          syncOverlay: true,
          overlayOpen: true,
          activePair: drawerPair,
          commitMode: "immediate",
        }),
      ).toBe("immediate")

      // Matches tier default, closed, unsynced, or hidden -> undefined.
      expect(
        resolveOpeningMode({
          syncOverlay: true,
          overlayOpen: true,
          activePair: drawerPair,
          commitMode: "staged",
        }),
      ).toBeUndefined()
      expect(
        resolveOpeningMode({
          syncOverlay: true,
          overlayOpen: false,
          activePair: popoverPair,
          commitMode: "staged",
        }),
      ).toBeUndefined()
      expect(
        resolveOpeningMode({
          syncOverlay: false,
          overlayOpen: true,
          activePair: popoverPair,
          commitMode: "staged",
        }),
      ).toBeUndefined()
      expect(
        resolveOpeningMode({
          syncOverlay: true,
          overlayOpen: true,
          activePair: null,
          commitMode: "staged",
        }),
      ).toBeUndefined()
    })

    it("resolves summaryKey for shared/staged time-range-picker and hook-staged pickers", () => {
      const sharedTimeRange = resolveStudio(
        getStudioPreset("time-range-picker").config,
      )
      expect(sharedTimeRange.sharedRange).toBe(true)
      expect(sharedTimeRange.stagedStateKey).toBeUndefined()
      expect(
        resolveSummaryKey({
          activePair: sharedTimeRange.plansByBreakpoint.md!.pair,
          sharedRange: sharedTimeRange.sharedRange,
          stagedStateKey: sharedTimeRange.stagedStateKey,
        }),
      ).toBe("time-range-picker")

      const standaloneStagedTimeRange = resolveStudio({
        content: createDefaultContent("time-range-picker"),
        surfaces: { base: { id: "drawer", staged: true } },
        includeOverlaySync: false,
      })
      expect(
        resolveSummaryKey({
          activePair: standaloneStagedTimeRange.plansByBreakpoint.base!.pair,
          sharedRange: standaloneStagedTimeRange.sharedRange,
          stagedStateKey: standaloneStagedTimeRange.stagedStateKey,
        }),
      ).toBe("time-range-picker")

      const immediateTimeRange = resolveStudio({
        content: createDefaultContent("time-range-picker"),
        surfaces: { base: { id: "popover", staged: false } },
        includeOverlaySync: false,
      })
      expect(
        resolveSummaryKey({
          activePair: immediateTimeRange.plansByBreakpoint.base!.pair,
          sharedRange: immediateTimeRange.sharedRange,
          stagedStateKey: immediateTimeRange.stagedStateKey,
        }),
      ).toBeUndefined()

      const stagedDate = resolveStudio(getStudioPreset("date-field").config)
      expect(
        resolveSummaryKey({
          activePair: stagedDate.plansByBreakpoint.base!.pair,
          sharedRange: stagedDate.sharedRange,
          stagedStateKey: stagedDate.stagedStateKey,
        }),
      ).toBe("date-picker")
    })
  })

  describe("unified Staged Draft binding and local picker transitions", () => {
    it("routes reads to draft only when hookStaged and showDraft are both true, and writes to setDraft vs commit", () => {
      const setDraft = vi.fn()
      const commit = vi.fn()
      const discard = vi.fn()
      const ctrl: StudioStagedControllerLike<string | null> = {
        committed: "React Router",
        draft: "Astro",
        isDirty: true,
        setDraft,
        commit,
        discard,
      }

      expect(shouldShowDraft(true, false)).toBe(true)
      expect(shouldShowDraft(false, true)).toBe(true)
      expect(shouldShowDraft(false, false)).toBe(false)

      // Open / synced hook-staged overlay exposes draft and routes edits to setDraft.
      const stagedOpen = bindStagedValue(ctrl, {
        hookStaged: true,
        showDraft: true,
      })
      expect(stagedOpen.value).toBe("Astro")
      stagedOpen.onChange("Next.js")
      expect(setDraft).toHaveBeenCalledWith("Next.js")
      expect(commit).not.toHaveBeenCalled()

      // Closed unsynced hook-staged overlay hides uncommitted draft on trigger/exiting body.
      const stagedClosed = bindStagedValue(ctrl, {
        hookStaged: true,
        showDraft: false,
      })
      expect(stagedClosed.value).toBe("React Router")

      // Immediate mode always reads committed and writes directly via commit.
      setDraft.mockClear()
      const immediate = bindStagedValue(ctrl, {
        hookStaged: false,
        showDraft: true,
      })
      expect(immediate.value).toBe("React Router")
      immediate.onChange("Remix")
      expect(commit).toHaveBeenCalledWith("Remix")
      expect(setDraft).not.toHaveBeenCalled()
    })

    it("cancels item-press dismissal on unsynced staged pickers and discards stale drafts on reopen", () => {
      expect(
        resolveLocalPickerOpenChange({
          nextOpen: false,
          reason: "item-press",
          activePairStaged: true,
          openingBreakpoint: "base",
        }),
      ).toEqual({
        canceled: true,
        discardStaged: false,
        nextOpenedAt: "base",
      })

      expect(
        resolveLocalPickerOpenChange({
          nextOpen: false,
          reason: "escape-key",
          activePairStaged: true,
          openingBreakpoint: "base",
        }),
      ).toEqual({
        canceled: false,
        discardStaged: false,
        nextOpenedAt: null,
      })

      expect(
        resolveLocalPickerOpenChange({
          nextOpen: false,
          reason: "item-press",
          activePairStaged: false,
          openingBreakpoint: "md",
        }),
      ).toEqual({
        canceled: false,
        discardStaged: false,
        nextOpenedAt: null,
      })

      expect(
        resolveLocalPickerOpenChange({
          nextOpen: true,
          reason: "trigger-press",
          activePairStaged: true,
          openingBreakpoint: "md",
        }),
      ).toEqual({
        canceled: false,
        discardStaged: true,
        nextOpenedAt: "md",
      })
    })

    it("commits or discards staged state and closes the overlay via createStagedActionHandlers", () => {
      const commit = vi.fn()
      const discard = vi.fn()
      const closeOverlay = vi.fn()
      const staged = {
        framework: { commit, discard },
      }

      const { applyStaged, cancelStaged } = createStagedActionHandlers(
        "select",
        staged,
        closeOverlay,
      )
      applyStaged()
      expect(commit).toHaveBeenCalledTimes(1)
      expect(closeOverlay).toHaveBeenCalledTimes(1)

      cancelStaged()
      expect(discard).toHaveBeenCalledTimes(1)
      expect(closeOverlay).toHaveBeenCalledTimes(2)
    })
  })

  describe("Overlay Session root-prop routing", () => {
    it("routes synced overlays to nav, menu, or base overlay roots by sessionChannel", () => {
      const sources = makeSources()

      const navStudio = resolveStudio(
        getStudioPreset("nav-list-navigation").config,
      )
      expect(
        resolveOverlayRootProps(
          requirePlan(navStudio.plansByBreakpoint.base),
          sources,
        ),
      ).toBe(sources.navRoot)

      const menuStudio = resolveStudio(
        getStudioPreset("menu-list-dropdown").config,
      )
      expect(
        resolveOverlayRootProps(
          requirePlan(menuStudio.plansByBreakpoint.base),
          sources,
        ),
      ).toBe(sources.menuRoot)

      const formStudio = resolveStudio(getStudioPreset("drawer-dialog").config)
      expect(
        resolveOverlayRootProps(
          requirePlan(formStudio.plansByBreakpoint.base),
          sources,
        ),
      ).toBe(sources.overlayRoot)
    })

    it("routes unsynced overlays to localPicker when needsLocalOpen is true and {} otherwise", () => {
      const sources = makeSources({ syncOverlay: false })

      const unsyncedMenu = resolveStudio({
        content: createDefaultContent("menu-list"),
        surfaces: {
          base: createDefaultContainer("drawer"),
          md: createDefaultContainer("dropdown-menu"),
        },
        includeOverlaySync: false,
      })
      expect(
        resolveOverlayRootProps(
          requirePlan(unsyncedMenu.plansByBreakpoint.base),
          sources,
        ),
      ).toBe(sources.localPicker)
      expect(
        resolveOverlayRootProps(
          requirePlan(unsyncedMenu.plansByBreakpoint.md),
          sources,
        ),
      ).toEqual({})

      const unsyncedForm = resolveStudio({
        content: createDefaultContent("form"),
        surfaces: { base: createDefaultContainer("dialog") },
        includeOverlaySync: false,
      })
      expect(
        resolveOverlayRootProps(
          requirePlan(unsyncedForm.plansByBreakpoint.base),
          sources,
        ),
      ).toEqual({})
    })

    it("binds Drilldown onto Dialog/Drawer/Sheet/Popover but skips bindDrilldown and strips modal on HoverCard and Alert surfaces", () => {
      const bindDrilldown = vi.fn(
        (
          props: Partial<AdaptiveOverlayRootProps>,
        ): Partial<AdaptiveOverlayRootProps> => ({
          ...props,
          onOpenChangeComplete: vi.fn(),
        }),
      )
      const sources = makeSources({ syncOverlay: true, bindDrilldown })

      const drilldownStudio = resolveStudio({
        content: createDefaultContent("drilldown"),
        surfaces: {
          base: createDefaultContainer("dialog"),
          md: createDefaultContainer("hover-card"),
        },
        includeOverlaySync: true,
      })

      const dialogProps = resolveOverlayRootProps(
        requirePlan(drilldownStudio.plansByBreakpoint.base),
        sources,
      )
      expect(bindDrilldown).toHaveBeenCalledTimes(1)
      expect(bindDrilldown).toHaveBeenCalledWith(sources.overlayRoot)
      expect(dialogProps.modal).toBe("trap-focus")

      bindDrilldown.mockClear()
      const hoverProps = resolveOverlayRootProps(
        requirePlan(drilldownStudio.plansByBreakpoint.md),
        sources,
      )
      expect(bindDrilldown).not.toHaveBeenCalled()
      expect("modal" in hoverProps).toBe(false)
      expect(hoverProps.open).toBe(true)

      // Unsynced Drilldown in Dialog still binds drilldown onto empty base {}.
      const unsyncedDrilldown = resolveStudio({
        content: createDefaultContent("drilldown"),
        surfaces: {
          base: createDefaultContainer("dialog"),
          md: createDefaultContainer("hover-card"),
        },
        includeOverlaySync: false,
      })
      const unsyncedSources = makeSources({
        syncOverlay: false,
        bindDrilldown,
      })
      bindDrilldown.mockClear()
      resolveOverlayRootProps(
        requirePlan(unsyncedDrilldown.plansByBreakpoint.base),
        unsyncedSources,
      )
      expect(bindDrilldown).toHaveBeenCalledWith({})

      bindDrilldown.mockClear()
      expect(
        resolveOverlayRootProps(
          requirePlan(unsyncedDrilldown.plansByBreakpoint.md),
          unsyncedSources,
        ),
      ).toEqual({})
      expect(bindDrilldown).not.toHaveBeenCalled()

      // Alert surfaces strip modal via resolveNoModalOverlayRootProps.
      const alertStudio = resolveStudio(
        getStudioPreset("alert-drawer-dialog").config,
      )
      const alertProps = resolveNoModalOverlayRootProps(
        requirePlan(alertStudio.plansByBreakpoint.md),
        sources,
      )
      expect("modal" in alertProps).toBe(false)
      expect(alertProps.open).toBe(true)
    })

    it("coerces boolean modal and vetoes item-press when hookStaged via resolveBooleanModalRootProps", () => {
      const cancel = vi.fn()
      const onOpenChange = vi.fn()
      const overlayRoot: AdaptiveOverlayRootProps = {
        open: true,
        modal: "trap-focus",
        actionsRef: { current: null },
        onOpenChange,
        onOpenChangeComplete: vi.fn(),
      }
      const syncedSources = makeSources({ syncOverlay: true, overlayRoot })
      const comboboxStudio = resolveStudio(
        getStudioPreset("combobox-inline-popup").config,
      )
      const popoverPlan = requirePlan(comboboxStudio.plansByBreakpoint.md)

      const syncedStagedProps = resolveBooleanModalRootProps(
        popoverPlan,
        syncedSources,
        { modal: false, vetoItemPress: true, forceModalWhenUnsynced: false },
      )
      expect(syncedStagedProps.modal).toBe(false)
      syncedStagedProps.onOpenChange?.(false, {
        reason: "item-press",
        event: new Event("click"),
        cancel,
        allowPropagation: vi.fn(),
        isCanceled: false,
        isPropagationAllowed: false,
      })
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(onOpenChange).not.toHaveBeenCalled()

      syncedStagedProps.onOpenChange?.(false, {
        reason: "escape-key",
        event: new Event("keydown"),
        cancel,
        allowPropagation: vi.fn(),
        isCanceled: false,
        isPropagationAllowed: false,
      })
      expect(onOpenChange).toHaveBeenCalledTimes(1)

      // Unsynced Combobox keeps localPicker and forces modal: false.
      const unsyncedCombobox = resolveStudio({
        content: createDefaultContent("combobox"),
        surfaces: { base: { id: "popover", staged: true } },
        includeOverlaySync: false,
      })
      const unsyncedSources = makeSources({ syncOverlay: false })
      const unsyncedProps = resolveBooleanModalRootProps(
        requirePlan(unsyncedCombobox.plansByBreakpoint.base),
        unsyncedSources,
        { modal: false, vetoItemPress: true, forceModalWhenUnsynced: false },
      )
      expect(unsyncedProps).toEqual({
        ...unsyncedSources.localPicker,
        modal: false,
      })

      expect(
        "modal" in
          resolveNoModalOverlayRootProps(
            requirePlan(unsyncedCombobox.plansByBreakpoint.base),
            makeSources({ syncOverlay: true }),
          ),
      ).toBe(false)
      expect(
        resolveBooleanModalRootProps(
          requirePlan(unsyncedCombobox.plansByBreakpoint.base),
          makeSources({ syncOverlay: true }),
          { modal: true, vetoItemPress: false, forceModalWhenUnsynced: false },
        ).modal,
      ).toBe(true)
    })
  })

  describe("formatters, domain patches, and readout labels", () => {
    it("formats Studio date, date-range, time, time-range, picker-date-range, and date-time values deterministically without date-fns", () => {
      expect(formatDateShort(undefined)).toBe("None")
      expect(formatDateShort(new Date(2026, 4, 14))).toBe("May 14, 2026")

      expect(formatDateRangeShort(undefined)).toBe("None")
      expect(
        formatDateRangeShort({ from: new Date(2026, 4, 14), to: undefined }),
      ).toBe("May 14")
      expect(
        formatDateRangeShort({
          from: new Date(2026, 4, 14),
          to: new Date(2026, 4, 18),
        }),
      ).toBe("May 14 – May 18")

      expect(formatTimeShort(null)).toBe("None")
      expect(formatTimeShort(new Time(9, 30))).toBe("09:30")

      expect(formatTimeRangeShort(null)).toBe("None")
      expect(
        formatTimeRangeShort({
          start: new Time(9, 0),
          end: new Time(11, 30),
        }),
      ).toBe("09:00 – 11:30")

      expect(formatPickerDates(null)).toBe("None")
      expect(
        formatPickerDates({
          start: new CalendarDate(2026, 5, 14),
          end: new CalendarDate(2026, 5, 18),
        }),
      ).toBe("2026-05-14 – 2026-05-18")

      expect(formatDateTimeShort(null)).toBe("None")
      // The Studio picker displays New York wall time across both DST offsets.
      expect(
        formatDateTimeShort(
          parseAbsolute("2026-05-14T13:05:00Z", "America/New_York"),
        ),
      ).toBe("May 14, 09:05")
      expect(
        formatDateTimeShort(
          parseAbsolute("2026-05-14T04:15:00Z", "America/New_York"),
        ),
      ).toBe("May 14, 00:15")
      expect(
        formatDateTimeShort(
          parseAbsolute("2026-01-15T04:30:00Z", "America/New_York"),
        ),
      ).toBe("Jan 14, 23:30")
    })

    it("formats menuStatusLabel and applies immutable domain state patches", () => {
      expect(menuStatusLabel(INITIAL_STUDIO_DOMAIN_STATE)).toBe(
        "Last: None · comfortable · grid",
      )
      const next = applyStudioDomainPatch(INITIAL_STUDIO_DOMAIN_STATE, {
        lastMenuAction: "Rename",
        density: "compact",
        showGrid: false,
      })
      expect(menuStatusLabel(next)).toBe("Last: Rename · compact")

      const incremented = applyStudioDomainPatch(next, (prev) => ({
        savedCount: prev.savedCount + 1,
      }))
      expect(incremented.savedCount).toBe(1)
      expect(next.savedCount).toBe(0)
    })
  })

  describe("codegen helper declaration extraction", () => {
    it("extracts an explicit exported function with its private helpers regardless of export order and fails closed on missing or duplicated symbols", () => {
      const reorderedSource = [
        "export function ChooseDate() { return null }",
        "",
        "export function calendarProps(inPanel: boolean) {",
        "  return { inPanel, helper: helperFn() }",
        "}",
        "",
        "function helperFn() { return true }",
        "",
        "export function trailingExport() { return 1 }",
      ].join("\n")

      expect(
        extractExportedFunctionBlock(reorderedSource, "calendarProps"),
      ).toBe(
        [
          "function calendarProps(inPanel: boolean) {",
          "  return { inPanel, helper: helperFn() }",
          "}",
          "",
          "function helperFn() { return true }",
        ].join("\n"),
      )

      expect(() =>
        extractExportedFunctionBlock(reorderedSource, "missingHelper"),
      ).toThrow(
        /Missing exported helper declaration "export function missingHelper"/,
      )

      const duplicatedSource = [
        "export function targetHelper() { return 1 }",
        "export function targetHelper() { return 2 }",
      ].join("\n")
      expect(() =>
        extractExportedFunctionBlock(duplicatedSource, "targetHelper"),
      ).toThrow(
        /Expected 1 exported helper declaration "export function targetHelper", found 2/,
      )
    })
  })
})
