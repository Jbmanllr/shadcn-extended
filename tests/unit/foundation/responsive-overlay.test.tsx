import fs from "node:fs"
import path from "node:path"
import {
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"
import { renderToString } from "react-dom/server"
import { registryItemCssSchema } from "shadcn/schema"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import { Dialog, DialogClose, DialogTitle } from "@/components/ui/dialog"
import { Drawer } from "@/components/ui/drawer"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { Sheet } from "@/components/ui/sheet"
import type { ResponsiveInspectorContentProps } from "@/components/ui/responsive-inspector"
import type { ResponsiveAlertDialogContentProps } from "@/components/ui/responsive-alert-dialog"
import type { ResponsiveCommandDialogContentProps } from "@/components/ui/responsive-command-dialog"
import type { ResponsiveDialogContentProps } from "@/components/ui/responsive-dialog"
import type { ResponsiveFacetedFilterContentProps } from "@/components/ui/responsive-faceted-filter"
import type { ResponsiveFiltersContentProps } from "@/components/ui/responsive-filters"
import type { ResponsiveHoverCardContentProps } from "@/components/ui/responsive-hover-card"
import type { ResponsivePickerShellContentProps } from "@/components/ui/responsive-picker-shell"
import type { ResponsivePopoverContentProps } from "@/components/ui/responsive-popover"
import type { ResponsiveSheetContentProps } from "@/components/ui/responsive-sheet"
import * as ResponsiveOverlayModule from "@/components/ui/responsive-overlay"
import {
  OverlaySlotsProvider,
  ResponsiveAdaptedOverlayContent,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayRoot,
  ResponsiveAdaptedOverlayTrigger,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveOverlayCloseButton,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  ResponsiveSyncedOverlayText,
  createOverlayChangeEventDetails,
  getOverlayPrimitiveHandle,
  hasVerticalDrawerInTable,
  resolveAdaptedPointerDismissal,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveOverlayChildren,
  resolveOverlayShowCloseButton,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
  useNonModalFocusRestoration,
  useOptionalResponsiveOverlayOpen,
  useOverlayPrimitiveHandleBridge,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useOverlaySurfaceHandles,
  useResolvedAdaptedEdge,
  useResolvedOverlayTrigger,
  useResponsiveOverlay,
  useResponsiveOverlayActions,
  useResponsiveOverlayController,
  useResponsiveOverlayOpen,
  useResponsiveOverlaySurface,
  useTitleRegistry,
  useUnanchoredOverlayController,
  type OverlaySlotActionsContextValue,
  type OverlaySlotElementsContextValue,
  type ResponsiveDrawerContentShellProps,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import {
  mergeRefs,
  useIsomorphicLayoutEffect as reactUtilsUseIsomorphicLayoutEffect,
  useMergedRefs as reactUtilsUseMergedRefs,
} from "@/lib/react-utils"
import { compileResponsiveTable } from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import {
  hasAccessibleDialogName,
  resolveAnchoredTriggerId,
  resolveOverlayShowCloseButton as helpersResolveOverlayShowCloseButton,
  type ResponsiveShowCloseButton as HelpersResponsiveShowCloseButton,
} from "@/lib/responsive-overlay-helpers"

describe("resolveSurfaceModal", () => {
  const popoverDefaults = {
    popover: false,
    drawer: true,
    sheet: true,
  } as const

  it("returns surface defaults when modal prop is undefined", () => {
    expect(resolveSurfaceModal(undefined, "popover", popoverDefaults)).toBe(
      false,
    )
    expect(resolveSurfaceModal(undefined, "drawer", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal(undefined, "sheet", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal(undefined, "dialog", true)).toBe(true)
  })

  it("applies scalar boolean and trap-focus overrides across all Surfaces", () => {
    expect(resolveSurfaceModal(false, "drawer", popoverDefaults)).toBe(false)
    expect(resolveSurfaceModal(true, "popover", popoverDefaults)).toBe(true)
    expect(resolveSurfaceModal("trap-focus", "sheet", popoverDefaults)).toBe(
      "trap-focus",
    )
  })

  it("applies per-Surface map entries and falls back to defaults for omitted Surfaces", () => {
    const map = { popover: "trap-focus", drawer: false } as const
    expect(resolveSurfaceModal(map, "popover", popoverDefaults)).toBe(
      "trap-focus",
    )
    expect(resolveSurfaceModal(map, "drawer", popoverDefaults)).toBe(false)
    expect(resolveSurfaceModal(map, "sheet", popoverDefaults)).toBe(true)
  })
})

describe("resolveDrawerSnapPoints vertical-only guard", () => {
  const onSnapPointChange = vi.fn()
  const snapConfig = {
    snapPoints: [0.4, 1],
    snapPoint: 0.4,
    defaultSnapPoint: 0.4,
    onSnapPointChange,
    snapToSequentialPoints: true,
  }

  it("forwards snapPoints* when resolved Surface is a vertical Drawer (bottom or top)", () => {
    const compiled = compileResponsiveTable<"dialog" | "drawer" | "sheet">(
      {
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "drawer", edge: "top" },
        md: "dialog",
      },
      "dialog",
    )

    expect(hasVerticalDrawerInTable(compiled)).toBe(true)

    const bottomResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.base,
      compiled,
    )
    expect(bottomResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(bottomResult.snapPointsProps).toEqual(snapConfig)

    const topResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.sm,
      compiled,
    )
    expect(topResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(topResult.snapPointsProps).toEqual(snapConfig)
  })

  it("strips snapPoints* to undefined on horizontal Drawer edges without warning when another Breakpoint is vertical", () => {
    const compiled = compileResponsiveTable<"sheet" | "drawer">(
      {
        base: { surface: "drawer", edge: "bottom" },
        md: { surface: "drawer", edge: "right" },
      },
      "sheet",
    )

    const rightResult = resolveDrawerSnapPoints(
      snapConfig,
      compiled.table.md,
      compiled,
    )
    expect(rightResult.hasVerticalDrawerBreakpoint).toBe(true)
    expect(rightResult.shouldWarnNoVerticalDrawer).toBe(false)
    expect(rightResult.snapPointsProps).toEqual({
      snapPoints: undefined,
      snapPoint: undefined,
      defaultSnapPoint: undefined,
      onSnapPointChange: undefined,
      snapToSequentialPoints: undefined,
    })

    // Uncontrolled snap points preserve `defaultSnapPoint` across vertical <-> horizontal morphs
    // so Base UI's `useControlled` does not warn when resizing.
    const uncontrolledRightResult = resolveDrawerSnapPoints(
      {
        snapPoints: [0.4, 1],
        defaultSnapPoint: 0.4,
        onSnapPointChange,
        snapToSequentialPoints: true,
      },
      compiled.table.md,
      compiled,
    )
    expect(uncontrolledRightResult.snapPointsProps).toEqual({
      snapPoints: undefined,
      snapPoint: undefined,
      defaultSnapPoint: 0.4,
      onSnapPointChange: undefined,
      snapToSequentialPoints: undefined,
    })
  })

  it("strips snapPoints* and flags a warning strictly when NO configured Breakpoint resolves to a vertical Drawer edge", () => {
    const horizontalOnly = compileResponsiveTable<"sheet" | "drawer">(
      {
        base: { surface: "drawer", edge: "left" },
        md: { surface: "drawer", edge: "right" },
      },
      "sheet",
    )

    const result = resolveDrawerSnapPoints(
      snapConfig,
      horizontalOnly.table.base,
      horizontalOnly,
    )
    expect(result.hasVerticalDrawerBreakpoint).toBe(false)
    expect(result.shouldWarnNoVerticalDrawer).toBe(true)
    expect(result.snapPointsProps.snapPoints).toBeUndefined()
    expect(result.snapPointsProps.defaultSnapPoint).toBeUndefined()
    expect(result.snapPointsProps.onSnapPointChange).toBeUndefined()
    expect(result.snapPointsProps.snapToSequentialPoints).toBeUndefined()

    // Non-drawer-only config (responsive="base" -> dialog everywhere) also warns when snapPoints passed
    const dialogOnly = compileResponsiveTable("base", "dialog")
    const dialogResult = resolveDrawerSnapPoints(
      snapConfig,
      dialogOnly.table.base,
      dialogOnly,
    )
    expect(dialogResult.hasVerticalDrawerBreakpoint).toBe(false)
    expect(dialogResult.shouldWarnNoVerticalDrawer).toBe(true)

    // Empty or omitted snapPoints never warns even on horizontal-only drawers
    const noSnapResult = resolveDrawerSnapPoints(
      undefined,
      horizontalOnly.table.base,
      horizontalOnly,
    )
    expect(noSnapResult.shouldWarnNoVerticalDrawer).toBe(false)
  })
})

describe("hasAccessibleDialogName", () => {
  it("accepts non-empty aria-label or aria-labelledby and rejects empty or missing attributes", () => {
    const createStubElement = (attrs: Record<string, string | null>) =>
      ({
        getAttribute: (name: string) => attrs[name] ?? null,
      }) as unknown as Element

    expect(
      hasAccessibleDialogName(createStubElement({ "aria-label": "Settings" })),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createStubElement({ "aria-labelledby": "dialog-title-1" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(createStubElement({ "aria-label": "   " })),
    ).toBe(false)
    expect(
      hasAccessibleDialogName(createStubElement({ "aria-labelledby": "" })),
    ).toBe(false)
    expect(hasAccessibleDialogName(createStubElement({}))).toBe(false)
  })
})

function SsrConsumerProbe() {
  const { state } = useResponsiveOverlay<"dialog" | "drawer" | "sheet">()
  return (
    <div
      data-surface={state.surface}
      data-open={String(state.open)}
      data-modal={String(state.modal)}
    />
  )
}

function SsrOverlayProbe({ useHandle }: { readonly useHandle?: boolean }) {
  const handle = useHandle
    ? createResponsiveOverlayHandle<{ readonly label: string }>()
    : undefined
  const controller = useResponsiveOverlayController({
    responsive: "md",
    nativeSurface: "dialog",
    defaultModal: true,
    handle,
  })

  return (
    <ResponsiveOverlayProvider value={controller.contextValue}>
      <SsrConsumerProbe />
    </ResponsiveOverlayProvider>
  )
}

describe("useResponsiveOverlayController SSR", () => {
  it("renders deterministically on the server with and without a handle", () => {
    const withoutHandle = renderToString(<SsrOverlayProbe />)
    expect(withoutHandle).toContain('data-surface="dialog"')
    expect(withoutHandle).toContain('data-open="false"')
    expect(withoutHandle).toContain('data-modal="true"')

    const withHandle = renderToString(<SsrOverlayProbe useHandle />)
    expect(withHandle).toContain('data-surface="dialog"')
    expect(withHandle).toContain('data-open="false"')
  })

  it("supports transformResolved cleanly on SSR", () => {
    function TransformProbe() {
      const controller = useResponsiveOverlayController<
        "hover-card" | "drawer" | "sheet",
        Parameters<
          typeof useResponsiveOverlayController
        >[0]["onOpenChange"] extends
          ((open: boolean, details: infer D) => void) | undefined
          ? D
          : never,
        unknown,
        "base" | "sm" | "md" | "lg" | "xl" | "2xl",
        "hover-card" | "popover" | "drawer" | "sheet"
      >({
        responsive: "md",
        nativeSurface: "hover-card",
        transformResolved: (stage1) =>
          stage1.surface === "hover-card" ? { surface: "popover" } : stage1,
        defaultModal: {
          "hover-card": false,
          popover: false,
          drawer: true,
          sheet: true,
        },
      })
      return (
        <output
          data-surface={controller.resolved.surface}
          data-modal={String(controller.modal)}
        />
      )
    }

    const transformedHtml = renderToString(<TransformProbe />)
    expect(transformedHtml).toContain('data-surface="popover"')
    expect(transformedHtml).toContain('data-modal="false"')
  })
})

describe("mergeRefs React 19 cleanup support", () => {
  it("preserves ResponsiveOverlay re-exports of useMergedRefs and useIsomorphicLayoutEffect from react-utils", () => {
    expect(useMergedRefs).toBe(reactUtilsUseMergedRefs)
    expect(useIsomorphicLayoutEffect).toBe(reactUtilsUseIsomorphicLayoutEffect)
  })

  it("invokes React 19 cleanup functions directly without calling ref(null), and falls back to ref(null) for void refs", () => {
    const cleanupSpy = vi.fn()
    const react19CallbackRef = vi.fn(() => cleanupSpy)
    const legacyCallbackRef = vi.fn()
    const objectRef: { current: string | null } = { current: null }

    const merged = mergeRefs<string>(
      react19CallbackRef,
      legacyCallbackRef,
      objectRef,
      undefined,
    )

    const cleanup = merged("node-1")
    expect(react19CallbackRef).toHaveBeenCalledTimes(1)
    expect(react19CallbackRef).toHaveBeenCalledWith("node-1")
    expect(legacyCallbackRef).toHaveBeenCalledTimes(1)
    expect(legacyCallbackRef).toHaveBeenCalledWith("node-1")
    expect(objectRef.current).toBe("node-1")

    cleanup()
    expect(cleanupSpy).toHaveBeenCalledTimes(1)
    // React 19 ref returned a cleanup -> must NOT be called with null
    expect(react19CallbackRef).toHaveBeenCalledTimes(1)
    // Legacy void callback ref -> must fall back to ref(null)
    expect(legacyCallbackRef).toHaveBeenCalledTimes(2)
    expect(legacyCallbackRef).toHaveBeenLastCalledWith(null)
    expect(objectRef.current).toBeNull()
  })
})

describe("resolveAnchoredTriggerId", () => {
  it("returns requestedTriggerId only when mounted as detached or inline trigger", () => {
    expect(resolveAnchoredTriggerId("row-1", ["row-1", "row-2"], [])).toBe(
      "row-1",
    )
    expect(resolveAnchoredTriggerId("inline-1", [], ["inline-1"])).toBe(
      "inline-1",
    )
    expect(resolveAnchoredTriggerId("missing", ["row-1"], [])).toBeNull()
  })

  it("falls back to a lone mounted inline or detached trigger when unanchored", () => {
    expect(resolveAnchoredTriggerId(null, [], ["inline-only"])).toBe(
      "inline-only",
    )
    expect(resolveAnchoredTriggerId(undefined, ["row-only"], [])).toBe(
      "row-only",
    )
    expect(
      resolveAnchoredTriggerId(null, ["row-1", "row-2"], ["inline-only"]),
    ).toBe("inline-only")
  })

  it("returns null when unanchored with zero or ambiguous triggers", () => {
    expect(resolveAnchoredTriggerId(null, [], [])).toBeNull()
    expect(resolveAnchoredTriggerId(null, ["row-1", "row-2"], [])).toBeNull()
    expect(
      resolveAnchoredTriggerId(null, [], ["inline-1", "inline-2"]),
    ).toBeNull()
  })
})

describe("toBooleanModal and createOverlayChangeEventDetails", () => {
  it("maps OverlayModalMode to strict boolean", () => {
    expect(toBooleanModal(true)).toBe(true)
    expect(toBooleanModal("trap-focus")).toBe(true)
    expect(toBooleanModal(false)).toBe(false)
  })

  it("creates canonical synthetic change event details with cancel and propagation tracking", () => {
    const customEvent = new Event("shortcut")
    const details = createOverlayChangeEventDetails({
      reason: "imperative-action",
      event: customEvent,
    })

    expect(details.reason).toBe("imperative-action")
    expect(details.event).toBe(customEvent)
    expect(details.isCanceled).toBe(false)
    expect(details.isPropagationAllowed).toBe(false)

    details.cancel()
    details.allowPropagation()
    details.preventUnmountOnClose()

    expect(details.isCanceled).toBe(true)
    expect(details.isPropagationAllowed).toBe(true)

    const defaultDetails = createOverlayChangeEventDetails()
    expect(defaultDetails.reason).toBe("none")
    expect(defaultDetails.event).toBeInstanceOf(Event)
  })
})

describe("resolveOverlayTriggerSurface", () => {
  type DialogSurface = "dialog" | "drawer" | "sheet"
  const isDialogSurface = (
    value: string | null | undefined,
  ): value is DialogSurface =>
    value === "dialog" || value === "drawer" || value === "sheet"

  function createParentSheetContext(): ResponsiveOverlayContextValue {
    const resolved: { readonly surface: "sheet"; readonly edge: "right" } = {
      surface: "sheet",
      edge: "right",
    }
    return {
      state: {
        resolved,
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: vi.fn(),
        close: vi.fn(),
        onOpenChange: vi.fn(),
        setTriggerElement: vi.fn(),
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => undefined,
      },
    }
  }

  it("ignores parent overlayContext when isDetached is true and reads handleSnapshot activeSurface/activeEdge", () => {
    const parentSheetContext = createParentSheetContext()
    const handle = createResponsiveOverlayHandle<string>()
    handle.setActiveSurface("drawer", "bottom")

    // Detached trigger inside a nested ResponsiveSheet must read its OWN handle, never the parent Sheet.
    expect(
      resolveOverlayTriggerSurface({
        isDetached: true,
        overlayContext: parentSheetContext,
        handleSnapshot: handle.getSnapshot(),
        isSurface: isDialogSurface,
        fallbackSurface: "dialog",
      }),
    ).toEqual({ surface: "drawer", edge: "bottom" })

    // Inline trigger (isDetached: false) reads overlayContext surface and edge.
    expect(
      resolveOverlayTriggerSurface({
        isDetached: false,
        overlayContext: parentSheetContext,
        handleSnapshot: handle.getSnapshot(),
        isSurface: isDialogSurface,
        fallbackSurface: "dialog",
      }),
    ).toEqual({ surface: "sheet", edge: "right" })

    // Detached trigger before root mounts falls back cleanly.
    const unmountedHandle = createResponsiveOverlayHandle<string>()
    expect(
      resolveOverlayTriggerSurface({
        isDetached: true,
        overlayContext: parentSheetContext,
        handleSnapshot: unmountedHandle.getSnapshot(),
        isSurface: isDialogSurface,
        fallbackSurface: "dialog",
      }),
    ).toEqual({ surface: "dialog", edge: undefined })
  })
})

describe("useTitleRegistry, useOverlayPrimitiveHandleBridge, and manifest hygiene", () => {
  it("initializes useTitleRegistry and useOverlayPrimitiveHandleBridge cleanly during SSR", () => {
    function HelpersSsrProbe() {
      const registry = useTitleRegistry()
      const handle = createResponsiveOverlayHandle<string>()
      const bridge = useOverlayPrimitiveHandleBridge(handle)
      useOverlaySurfaceHandles({
        handle,
        bridge,
        surface: "dialog",
      })
      return (
        <output
          data-has-title={String(registry.hasMountedTitle)}
          data-title-id={registry.titleId ?? "none"}
          data-has-adapter={String(bridge.adapter !== undefined)}
        />
      )
    }

    const html = renderToString(<HelpersSsrProbe />)
    expect(html).toContain('data-has-title="false"')
    expect(html).toContain('data-title-id="none"')
    expect(html).toContain('data-has-adapter="true"')
  })
})

describe("resolveFinalFocusTarget and resolveAndFocusTarget", () => {
  function createStubHtmlElement(isConnected: boolean) {
    const focus = vi.fn()
    const element = {
      isConnected,
      focus,
    } as unknown as HTMLElement
    return { element, focus }
  }

  it("handles boolean and undefined finalFocus preserving explicit false vs true semantics", () => {
    const connectedFallback = createStubHtmlElement(true)
    const disconnectedFallback = createStubHtmlElement(false)

    expect(resolveFinalFocusTarget(false, connectedFallback.element)).toBe(
      false,
    )
    expect(resolveFinalFocusTarget(false, null)).toBe(false)

    expect(resolveFinalFocusTarget(true, connectedFallback.element)).toBe(
      connectedFallback.element,
    )
    expect(resolveFinalFocusTarget(true, disconnectedFallback.element)).toBe(
      true,
    )
    expect(resolveFinalFocusTarget(true, null)).toBe(true)

    expect(resolveFinalFocusTarget(undefined, connectedFallback.element)).toBe(
      connectedFallback.element,
    )
    expect(
      resolveFinalFocusTarget(undefined, disconnectedFallback.element),
    ).toBe(true)
    expect(resolveFinalFocusTarget(undefined, null)).toBe(true)
  })

  it("resolves RefObject targets strictly when connected and suppresses disconnected or empty refs", () => {
    const connectedTarget = createStubHtmlElement(true)
    const disconnectedTarget = createStubHtmlElement(false)
    const fallback = createStubHtmlElement(true)

    expect(
      resolveFinalFocusTarget(
        { current: connectedTarget.element },
        fallback.element,
      ),
    ).toBe(connectedTarget.element)
    expect(
      resolveFinalFocusTarget(
        { current: disconnectedTarget.element },
        fallback.element,
      ),
    ).toBe(false)
    expect(resolveFinalFocusTarget({ current: null }, fallback.element)).toBe(
      false,
    )
  })

  it("invokes callback finalFocus with interactionType and honors Base UI false/undefined/true/null/element semantics", () => {
    const connectedTarget = createStubHtmlElement(true)
    const disconnectedTarget = createStubHtmlElement(false)
    const connectedFallback = createStubHtmlElement(true)
    const disconnectedFallback = createStubHtmlElement(false)

    const spy = vi.fn(() => connectedTarget.element)
    expect(
      resolveFinalFocusTarget(spy, connectedFallback.element, "keyboard"),
    ).toBe(connectedTarget.element)
    expect(spy).toHaveBeenCalledWith("keyboard")

    expect(
      resolveFinalFocusTarget(() => false, connectedFallback.element, "mouse"),
    ).toBe(false)
    expect(
      resolveFinalFocusTarget(
        () => undefined,
        connectedFallback.element,
        "mouse",
      ),
    ).toBe(false)
    expect(
      resolveFinalFocusTarget(() => true, connectedFallback.element, "touch"),
    ).toBe(connectedFallback.element)
    expect(
      resolveFinalFocusTarget(() => true, disconnectedFallback.element),
    ).toBe(true)
    expect(resolveFinalFocusTarget(() => null, connectedFallback.element)).toBe(
      connectedFallback.element,
    )
    expect(resolveFinalFocusTarget(() => null, null)).toBe(true)
    expect(
      resolveFinalFocusTarget(
        () => disconnectedTarget.element,
        connectedFallback.element,
      ),
    ).toBe(false)
  })

  it("focuses connected resolved targets with optional preventScroll and skips disconnected or boolean outcomes", () => {
    const connectedTarget = createStubHtmlElement(true)
    const disconnectedTarget = createStubHtmlElement(false)
    const fallback = createStubHtmlElement(true)

    // Default focus call without preventScroll passes no arguments
    expect(
      resolveAndFocusTarget(
        { current: connectedTarget.element },
        fallback.element,
      ),
    ).toBe(connectedTarget.element)
    expect(connectedTarget.focus).toHaveBeenCalledTimes(1)
    expect(connectedTarget.focus).toHaveBeenLastCalledWith()

    // Explicit preventScroll: true
    expect(
      resolveAndFocusTarget(true, fallback.element, { preventScroll: true }),
    ).toBe(fallback.element)
    expect(fallback.focus).toHaveBeenCalledTimes(1)
    expect(fallback.focus).toHaveBeenLastCalledWith({ preventScroll: true })

    // Explicit preventScroll: false with interactionType forwarding
    const cb = vi.fn(() => connectedTarget.element)
    expect(
      resolveAndFocusTarget(cb, null, {
        interactionType: "keyboard",
        preventScroll: false,
      }),
    ).toBe(connectedTarget.element)
    expect(cb).toHaveBeenCalledWith("keyboard")
    expect(connectedTarget.focus).toHaveBeenLastCalledWith({
      preventScroll: false,
    })

    // Disconnected node -> does not call .focus()
    expect(
      resolveAndFocusTarget(
        { current: disconnectedTarget.element },
        fallback.element,
      ),
    ).toBeNull()
    expect(disconnectedTarget.focus).not.toHaveBeenCalled()

    // Explicit false -> does not call .focus()
    expect(resolveAndFocusTarget(false, fallback.element)).toBeNull()
    expect(fallback.focus).toHaveBeenCalledTimes(1)

    // Boolean true with null fallback -> does not throw, returns null
    expect(resolveAndFocusTarget(true, null)).toBeNull()
  })
})

describe("resolveOverlayShowCloseButton and harmonized overlay chrome contracts", () => {
  it("resolves omitted, scalar boolean, and per-Surface map showCloseButton defaults consistently", () => {
    // Omitted (undefined): true on Native Surface ("dialog", "panel") and "sheet", false on "drawer".
    expect(resolveOverlayShowCloseButton(undefined, "dialog")).toBe(true)
    expect(resolveOverlayShowCloseButton(undefined, "panel")).toBe(true)
    expect(resolveOverlayShowCloseButton(undefined, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(undefined, "drawer")).toBe(false)

    // Scalar boolean applies uniformly across all Surfaces (true opts Drawer in, false hides everywhere).
    expect(resolveOverlayShowCloseButton(true, "dialog")).toBe(true)
    expect(resolveOverlayShowCloseButton(true, "panel")).toBe(true)
    expect(resolveOverlayShowCloseButton(true, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(true, "drawer")).toBe(true)

    expect(resolveOverlayShowCloseButton(false, "dialog")).toBe(false)
    expect(resolveOverlayShowCloseButton(false, "panel")).toBe(false)
    expect(resolveOverlayShowCloseButton(false, "sheet")).toBe(false)
    expect(resolveOverlayShowCloseButton(false, "drawer")).toBe(false)

    // Per-Surface map overrides named keys and falls back to that Surface's default for omitted keys.
    const optInDrawerMap: ResponsiveShowCloseButton<
      "dialog" | "drawer" | "sheet"
    > = { drawer: true }
    expect(resolveOverlayShowCloseButton(optInDrawerMap, "drawer")).toBe(true)
    expect(resolveOverlayShowCloseButton(optInDrawerMap, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(optInDrawerMap, "dialog")).toBe(true)

    const hideSheetMap: ResponsiveShowCloseButton<"drawer" | "sheet"> = {
      sheet: false,
    }
    expect(resolveOverlayShowCloseButton(hideSheetMap, "sheet")).toBe(false)
    expect(resolveOverlayShowCloseButton(hideSheetMap, "drawer")).toBe(false)
    expect(resolveOverlayShowCloseButton({ dialog: false }, "dialog")).toBe(
      false,
    )
    expect(resolveOverlayShowCloseButton({ panel: false }, "panel")).toBe(false)

    const undefinedEntriesMap: ResponsiveShowCloseButton<"drawer" | "sheet"> = {
      drawer: undefined,
      sheet: undefined,
    }
    expect(resolveOverlayShowCloseButton(undefinedEntriesMap, "drawer")).toBe(
      false,
    )
    expect(resolveOverlayShowCloseButton(undefinedEntriesMap, "sheet")).toBe(
      true,
    )
  })

  it("narrows showCloseButton map keys per overlay and enforces closeIcon/innerClassName contracts", () => {
    expectTypeOf<
      ResponsiveDialogContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsiveCommandDialogContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsiveSheetContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"sheet" | "drawer"> | undefined
    >()
    expectTypeOf<
      ResponsiveInspectorContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"panel" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsivePopoverContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsivePickerShellContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsiveHoverCardContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsiveFiltersContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsiveFacetedFilterContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()

    // Invalid surface keys are rejected at compile time.
    const invalidDialogMap: ResponsiveDialogContentProps = {
      // @ts-expect-error "popover" is not a ResponsiveDialog surface
      showCloseButton: { popover: true },
    }
    const invalidPopoverMap: ResponsivePopoverContentProps = {
      // @ts-expect-error "popover" does not own a built-in close button
      showCloseButton: { popover: true },
    }
    const invalidHoverCardMap: ResponsiveHoverCardContentProps = {
      // @ts-expect-error "hover-card" does not own a built-in close button
      showCloseButton: { "hover-card": true },
    }
    const invalidInspectorMap: ResponsiveInspectorContentProps = {
      // @ts-expect-error "dialog" is not a ResponsiveInspector surface
      showCloseButton: { dialog: true },
    }
    const invalidFiltersMap: ResponsiveFiltersContentProps = {
      // @ts-expect-error "bar" does not own a built-in close button
      showCloseButton: { bar: true },
    }
    const invalidFacetedMap: ResponsiveFacetedFilterContentProps = {
      // @ts-expect-error "popover" is not valid on ResponsiveFacetedFilterContent
      showCloseButton: { popover: true },
    }
    expect([
      invalidDialogMap,
      invalidPopoverMap,
      invalidHoverCardMap,
      invalidInspectorMap,
      invalidFiltersMap,
      invalidFacetedMap,
    ]).toHaveLength(6)

    // Drawer shell, harmonized Content closeIcon, and innerClassName contracts.
    const drawerShellProps: ResponsiveDrawerContentShellProps = {
      edge: "bottom",
      showCloseButton: true,
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const dialogWithIcon: ResponsiveDialogContentProps = {
      showCloseButton: { dialog: true, drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const commandWithIcon: ResponsiveCommandDialogContentProps = {
      showCloseButton: { drawer: true },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const popoverWithIcon: ResponsivePopoverContentProps = {
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const hoverCardWithIcon: ResponsiveHoverCardContentProps = {
      showCloseButton: { drawer: true },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const inspectorWithIcon: ResponsiveInspectorContentProps = {
      showCloseButton: { panel: true, drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const filtersWithChrome: ResponsiveFiltersContentProps = {
      showCloseButton: { drawer: true, sheet: true },
      closeIcon: <span aria-hidden="true">×</span>,
      innerClassName: "gap-2",
    }
    const alertWithInnerClass: ResponsiveAlertDialogContentProps = {
      innerClassName: "gap-2",
    }
    expect([
      drawerShellProps,
      dialogWithIcon,
      commandWithIcon,
      popoverWithIcon,
      hoverCardWithIcon,
      inspectorWithIcon,
      filtersWithChrome,
      alertWithInnerClass,
    ]).toHaveLength(8)

    // ResponsiveAlertDialogContent keeps showCloseButton and closeIcon omitted.
    type AlertContentKeys = keyof ResponsiveAlertDialogContentProps
    expectTypeOf<"showCloseButton">().not.toExtend<AlertContentKeys>()
    expectTypeOf<"closeIcon">().not.toExtend<AlertContentKeys>()
  })

  it("exports resolveOverlayShowCloseButton and ResponsiveShowCloseButton from responsive-overlay-helpers and re-exports them identically from responsive-overlay", () => {
    expect(typeof helpersResolveOverlayShowCloseButton).toBe("function")
    expect(resolveOverlayShowCloseButton).toBe(
      helpersResolveOverlayShowCloseButton,
    )
    expectTypeOf<ResponsiveShowCloseButton<"drawer" | "sheet">>().toEqualTypeOf<
      HelpersResponsiveShowCloseButton<"drawer" | "sheet">
    >()
  })
})

describe("useOverlayPrimitiveHandleBridge openAnchored DOM connection guard", () => {
  it("skips activeHandle.open when the resolved trigger element is disconnected or absent from document, and opens when connected", () => {
    const handle = createResponsiveOverlayHandle<string>()
    const bridgeBox: {
      current: ReturnType<typeof useOverlayPrimitiveHandleBridge<string>> | null
    } = { current: null }

    function BridgeProbe({
      onCapture,
    }: {
      readonly onCapture: (
        bridge: ReturnType<typeof useOverlayPrimitiveHandleBridge<string>>,
      ) => void
    }) {
      onCapture(useOverlayPrimitiveHandleBridge(handle))
      return null
    }

    renderToString(
      <BridgeProbe
        onCapture={(bridge) => {
          bridgeBox.current = bridge
        }}
      />,
    )
    const capturedBridge = bridgeBox.current
    expect(capturedBridge?.adapter).toBeDefined()

    const openSpy = vi.fn()
    const closeSpy = vi.fn()
    const activeHandle = {
      open: openSpy,
      close: closeSpy,
    }

    capturedBridge!.syncState({
      anchored: true,
      activeHandle,
      inlineTriggerIds: ["inline-1"],
    })

    // 1. Disconnected detached trigger element -> returns false WITHOUT calling activeHandle.open
    const disconnectedEl = { isConnected: false } as unknown as HTMLElement
    const cleanupDisconnected = handle.registerTrigger("detached-1", {
      payload: "p1",
      element: disconnectedEl,
    })
    expect(capturedBridge!.adapter!.open("detached-1")).toBe(false)
    expect(openSpy).not.toHaveBeenCalled()
    cleanupDisconnected()

    // 2. Connected detached trigger element -> calls activeHandle.open("detached-2") and returns true
    const connectedEl = { isConnected: true } as unknown as HTMLElement
    const cleanupConnected = handle.registerTrigger("detached-2", {
      payload: "p2",
      element: connectedEl,
    })
    expect(capturedBridge!.adapter!.open("detached-2")).toBe(true)
    expect(openSpy).toHaveBeenCalledTimes(1)
    expect(openSpy).toHaveBeenLastCalledWith("detached-2")
    cleanupConnected()

    // 3. Inline trigger when document is present: missing element returns false, connected element opens
    const originalDocument = globalThis.document
    try {
      const inlineEl = { isConnected: true } as unknown as HTMLElement
      let lookupTarget: HTMLElement | null = null
      vi.stubGlobal("document", {
        getElementById: vi.fn((id: string) =>
          id === "inline-1" ? lookupTarget : null,
        ),
      })

      expect(capturedBridge!.adapter!.open(null)).toBe(false)
      expect(openSpy).toHaveBeenCalledTimes(1)

      lookupTarget = inlineEl
      expect(capturedBridge!.adapter!.open(null)).toBe(true)
      expect(openSpy).toHaveBeenCalledTimes(2)
      expect(openSpy).toHaveBeenLastCalledWith("inline-1")

      // 4. Non-Base-UI error from activeHandle.open is rethrown (not swallowed)
      openSpy.mockImplementationOnce(() => {
        throw new Error("Unexpected consumer error")
      })
      expect(() => capturedBridge!.adapter!.open(null)).toThrow(
        "Unexpected consumer error",
      )
    } finally {
      if (originalDocument === undefined) {
        vi.unstubAllGlobals()
      } else {
        vi.stubGlobal("document", originalDocument)
      }
    }
  })
})

describe("resolveAdaptedPointerDismissal, useNativeOverlayLifecycle onClose, and useNonModalFocusRestoration", () => {
  it("resolves per-surface > root > non-modal fallback precedence for Drawer and Sheet pointer dismissal", () => {
    expect(
      resolveAdaptedPointerDismissal({
        modal: false,
      }),
    ).toEqual({
      drawerDisablePointerDismissal: true,
      sheetDisablePointerDismissal: true,
    })

    expect(
      resolveAdaptedPointerDismissal({
        modal: true,
      }),
    ).toEqual({
      drawerDisablePointerDismissal: false,
      sheetDisablePointerDismissal: false,
    })

    expect(
      resolveAdaptedPointerDismissal({
        modal: "trap-focus",
      }),
    ).toEqual({
      drawerDisablePointerDismissal: false,
      sheetDisablePointerDismissal: false,
    })

    // Root override beats non-modal default; per-surface override beats root override
    expect(
      resolveAdaptedPointerDismissal({
        drawerDisablePointerDismissal: true,
        sheetDisablePointerDismissal: undefined,
        disablePointerDismissal: false,
        modal: false,
      }),
    ).toEqual({
      drawerDisablePointerDismissal: true,
      sheetDisablePointerDismissal: false,
    })

    // Without modal, falls back to disablePointerDismissal or undefined
    expect(
      resolveAdaptedPointerDismissal({
        drawerDisablePointerDismissal: undefined,
        sheetDisablePointerDismissal: true,
        disablePointerDismissal: undefined,
      }),
    ).toEqual({
      drawerDisablePointerDismissal: undefined,
      sheetDisablePointerDismissal: true,
    })
  })

  it("wires useNativeOverlayLifecycle with onClose cleanly on SSR", () => {
    const actionsRef: { current: ResponsiveOverlayPrimitiveActions | null } = {
      current: null,
    }
    const onClose = vi.fn()

    function LifecycleProbe() {
      useNativeOverlayLifecycle({
        isNativeSurface: true,
        open: true,
        actionsRef,
        onClose,
      })
      return <span data-lifecycle="ok" />
    }

    expect(renderToString(<LifecycleProbe />)).toContain('data-lifecycle="ok"')
  })

  it("restores non-modal focus only when focus was inside content or dropped to document, never stealing focus from external controls", () => {
    const bodyEl = {} as unknown as HTMLElement
    const docEl = {} as unknown as HTMLElement
    const externalEl = { isConnected: true } as unknown as HTMLElement
    const triggerEl = { isConnected: true } as unknown as HTMLElement
    const innerEl = { isConnected: true } as unknown as HTMLElement

    let activeElement: Element | null = externalEl
    const stubDoc = {
      get activeElement() {
        return activeElement
      },
      body: bodyEl,
      documentElement: docEl,
    } as unknown as Document

    const contentEl = {
      ownerDocument: stubDoc,
      contains: (node: Node | null) => node === innerEl || node === contentEl,
    } as unknown as HTMLElement

    const contentRef = { current: contentEl }
    const focusBox: {
      current: ReturnType<typeof useNonModalFocusRestoration> | null
    } = { current: null }

    function FocusProbe({
      fallback,
      adaptedFallback = true,
      onCapture,
    }: {
      readonly fallback: HTMLElement
      readonly adaptedFallback?: boolean
      readonly onCapture: (
        result: ReturnType<typeof useNonModalFocusRestoration>,
      ) => void
    }) {
      onCapture(
        useNonModalFocusRestoration({
          open: true,
          isNativeSurface: false,
          contentRef,
          getFallbackElement: () => fallback,
          resolveAdaptedFallback: () => adaptedFallback,
        }),
      )
      return null
    }

    renderToString(
      <FocusProbe
        fallback={triggerEl}
        onCapture={(result) => {
          focusBox.current = result
        }}
      />,
    )
    const captured = focusBox.current
    expect(captured).not.toBeNull()

    // 1. Focus moved to an external control -> returns false (must NOT steal focus)
    activeElement = externalEl
    expect(captured!.nonModalFinalFocus("keyboard")).toBe(false)

    // 2. Focus is currently inside contentEl -> restores to triggerEl
    activeElement = innerEl
    expect(captured!.nonModalFinalFocus("keyboard")).toBe(triggerEl)

    // 3. After restoration consumes state, focus dropped to document.body / documentElement / null -> returns false
    activeElement = bodyEl
    expect(captured!.nonModalFinalFocus("mouse")).toBe(false)
    activeElement = docEl
    expect(captured!.nonModalFinalFocus("mouse")).toBe(false)
    activeElement = null
    expect(captured!.nonModalFinalFocus("mouse")).toBe(false)

    // 4. Explicit resolveAdaptedFallback returning false suppresses restoration even when focus is inside contentEl
    const suppressedBox: {
      current: ReturnType<typeof useNonModalFocusRestoration> | null
    } = { current: null }
    renderToString(
      <FocusProbe
        fallback={triggerEl}
        adaptedFallback={false}
        onCapture={(result) => {
          suppressedBox.current = result
        }}
      />,
    )
    activeElement = innerEl
    expect(suppressedBox.current!.nonModalFinalFocus("keyboard")).toBe(false)

    // 5. Disconnected fallback with resolveAdaptedFallback returning true -> defers to Base UI (true)
    const disconnectedTrigger = { isConnected: false } as unknown as HTMLElement
    const disconnectedBox: {
      current: ReturnType<typeof useNonModalFocusRestoration> | null
    } = { current: null }

    renderToString(
      <FocusProbe
        fallback={disconnectedTrigger}
        onCapture={(result) => {
          disconnectedBox.current = result
        }}
      />,
    )
    activeElement = innerEl
    expect(disconnectedBox.current!.nonModalFinalFocus("keyboard")).toBe(true)
  })
})

describe("ResponsiveOverlayProvider split contexts, controller options, OverlaySlotsProvider, and adapted edge/chrome", () => {
  it("preserves exact actions/meta/resolved identities in ResponsiveOverlayProvider and exposes split open-state hooks", () => {
    const results = {
      outsideOpen: true as boolean | null,
      insideOpen: null as boolean | null,
      requiredOpen: false,
      actionsIdentityMatches: false,
      metaIdentityMatches: false,
      resolvedIdentityMatches: false,
    }

    function OutsideProbe({
      onRead,
    }: {
      readonly onRead: (value: boolean | null) => void
    }) {
      onRead(useOptionalResponsiveOverlayOpen())
      return null
    }

    function InsideProbe({
      expected,
      onRead,
    }: {
      readonly expected: ResponsiveOverlayContextValue<
        "dialog" | "drawer" | "sheet"
      >
      readonly onRead: (snapshot: {
        readonly insideOpen: boolean | null
        readonly requiredOpen: boolean
        readonly actionsIdentityMatches: boolean
        readonly metaIdentityMatches: boolean
        readonly resolvedIdentityMatches: boolean
      }) => void
    }) {
      const actionsCtx = useResponsiveOverlayActions()
      const surfaceCtx = useResponsiveOverlaySurface()
      onRead({
        insideOpen: useOptionalResponsiveOverlayOpen(),
        requiredOpen: useResponsiveOverlayOpen(),
        actionsIdentityMatches: actionsCtx.actions === expected.actions,
        metaIdentityMatches: actionsCtx.meta === expected.meta,
        resolvedIdentityMatches:
          surfaceCtx.resolved === expected.state.resolved,
      })
      return null
    }

    function ProviderProbe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet"
      >({
        responsive: "md",
        nativeSurface: "dialog",
        defaultOpen: true,
        defaultModal: true,
      })
      return (
        <>
          <OutsideProbe
            onRead={(value) => {
              results.outsideOpen = value
            }}
          />
          <ResponsiveOverlayProvider value={controller.contextValue}>
            <InsideProbe
              expected={controller.contextValue}
              onRead={(snapshot) => {
                Object.assign(results, snapshot)
              }}
            />
          </ResponsiveOverlayProvider>
        </>
      )
    }

    renderToString(<ProviderProbe />)
    expect(results.outsideOpen).toBeNull()
    expect(results.insideOpen).toBe(true)
    expect(results.requiredOpen).toBe(true)
    expect(results.actionsIdentityMatches).toBe(true)
    expect(results.metaIdentityMatches).toBe(true)
    expect(results.resolvedIdentityMatches).toBe(true)
  })

  it("supports disabled and resetUncontrolledOpenOnNative options in useResponsiveOverlayController", () => {
    const onOpenChange = vi.fn()
    type MenubarController = ReturnType<
      typeof useResponsiveOverlayController<"menubar" | "drawer" | "sheet">
    >
    const controllerBox: { current: MenubarController | null } = {
      current: null,
    }

    function DisabledProbe({
      onCapture,
    }: {
      readonly onCapture: (controller: MenubarController) => void
    }) {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet"
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        defaultOpen: true,
        disabled: true,
        onOpenChange,
        defaultModal: true,
      })
      onCapture(controller)
      return <output data-open={String(controller.open)} />
    }

    const disabledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <DisabledProbe
          onCapture={(controller) => {
            controllerBox.current = controller
          }}
        />
      </ResponsiveProvider>,
    )
    const disabledController = controllerBox.current
    expect(disabledHtml).toContain('data-open="false"')
    expect(disabledController!.open).toBe(false)

    // Opening while disabled cancels details and skips consumer onOpenChange
    const details = createOverlayChangeEventDetails({ reason: "trigger-press" })
    disabledController!.onOpenChange(true, details)
    expect(details.isCanceled).toBe(true)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(disabledController!.contextValue.actions.setOpen(true)).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()

    function NativeResetProbe({ open }: { readonly open?: boolean }) {
      const controller = useResponsiveOverlayController<
        "menubar" | "drawer" | "sheet"
      >({
        responsive: { base: "drawer", md: "menubar" },
        nativeSurface: "menubar",
        open,
        defaultOpen: open === undefined ? true : undefined,
        resetUncontrolledOpenOnNative: true,
        defaultModal: true,
      })
      return (
        <output
          data-surface={controller.resolved.surface}
          data-open={String(controller.open)}
        />
      )
    }

    const mobileHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <NativeResetProbe />
      </ResponsiveProvider>,
    )
    expect(mobileHtml).toContain('data-surface="drawer"')
    expect(mobileHtml).toContain('data-open="true"')

    const desktopUncontrolledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NativeResetProbe />
      </ResponsiveProvider>,
    )
    expect(desktopUncontrolledHtml).toContain('data-surface="menubar"')
    expect(desktopUncontrolledHtml).toContain('data-open="false"')

    // Controlled open={true} on Native Surface is preserved even with resetUncontrolledOpenOnNative
    const desktopControlledHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <NativeResetProbe open={true} />
      </ResponsiveProvider>,
    )
    expect(desktopControlledHtml).toContain('data-surface="menubar"')
    expect(desktopControlledHtml).toContain('data-open="true"')
  })

  it("provides OverlaySlotsProvider split contexts and drives shared Sheet header close-clearance with consumer cn() precedence", () => {
    interface SlotsReading {
      readonly elements: OverlaySlotElementsContextValue | null
      readonly showCloseButton: boolean | null
      readonly actions: OverlaySlotActionsContextValue | null
    }
    const slotSnapshots: {
      outside: SlotsReading | null
      shown: SlotsReading | null
      hidden: SlotsReading | null
    } = {
      outside: null,
      shown: null,
      hidden: null,
    }
    const registerLeading = vi.fn(() => () => {})

    function SlotsProbe({
      onRead,
    }: {
      readonly onRead: (slots: SlotsReading) => void
    }) {
      onRead({
        elements: useOverlaySlotElements(),
        showCloseButton: useOverlayShowCloseButton(),
        actions: useOverlaySlotActions(),
      })
      return null
    }

    const html = renderToString(
      <>
        <SlotsProbe
          onRead={(slots) => {
            slotSnapshots.outside = slots
          }}
        />
        <OverlaySlotsProvider
          showCloseButton={true}
          registerLeading={registerLeading}
        >
          <SlotsProbe
            onRead={(slots) => {
              slotSnapshots.shown = slots
            }}
          />
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            data-testid="sheet-header-default-clear"
          >
            Title
          </ResponsiveAdaptedOverlayHeader>
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            className="pe-4"
            data-testid="sheet-header-consumer-override"
          >
            Override
          </ResponsiveAdaptedOverlayHeader>
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            clearCloseButton={false}
            data-testid="sheet-header-opt-out"
          >
            No close
          </ResponsiveAdaptedOverlayHeader>
        </OverlaySlotsProvider>
        <OverlaySlotsProvider
          showCloseButton={false}
          registerLeading={registerLeading}
        >
          <SlotsProbe
            onRead={(slots) => {
              slotSnapshots.hidden = slots
            }}
          />
          <ResponsiveAdaptedOverlayHeader
            surface="sheet"
            edge="right"
            data-testid="sheet-header-provider-false"
          >
            Hidden close
          </ResponsiveAdaptedOverlayHeader>
        </OverlaySlotsProvider>
      </>,
    )

    expect(slotSnapshots.outside).toEqual({
      elements: null,
      showCloseButton: null,
      actions: null,
    })
    expect(slotSnapshots.shown).toEqual({
      elements: { leadingSlot: null, trailingSlot: null },
      showCloseButton: true,
      actions: {
        registerTitle: undefined,
        registerLeading,
        registerTrailing: undefined,
      },
    })
    expect(slotSnapshots.hidden).toEqual({
      elements: { leadingSlot: null, trailingSlot: null },
      showCloseButton: false,
      actions: {
        registerTitle: undefined,
        registerLeading,
        registerTrailing: undefined,
      },
    })

    const defaultHeader =
      /<div[^>]*data-testid="sheet-header-default-clear"[^>]*>/.exec(html)?.[0]
    expect(defaultHeader).toContain('data-has-close=""')
    expect(defaultHeader).toContain("pe-12")

    const overrideHeader =
      /<div[^>]*data-testid="sheet-header-consumer-override"[^>]*>/.exec(
        html,
      )?.[0]
    expect(overrideHeader).toContain('data-has-close=""')
    expect(overrideHeader).toContain("pe-4")
    expect(overrideHeader).not.toContain("pe-12")

    const optOutHeader =
      /<div[^>]*data-testid="sheet-header-opt-out"[^>]*>/.exec(html)?.[0]
    expect(optOutHeader).not.toContain("data-has-close")
    expect(optOutHeader).not.toContain("pe-12")

    const providerFalseHeader =
      /<div[^>]*data-testid="sheet-header-provider-false"[^>]*>/.exec(html)?.[0]
    expect(providerFalseHeader).not.toContain("data-has-close")
    expect(providerFalseHeader).not.toContain("pe-12")
  })

  it("resolves defaultEdge consistently via useResolvedAdaptedEdge including ResponsiveAdaptedOverlayTrigger and generalizes ResponsiveOverlayCloseButton", () => {
    const edges = {
      drawerDefault: "",
      drawerExplicit: "",
      sheetDefault: "",
    }

    function EdgeProbe({
      onRead,
    }: {
      readonly onRead: (next: {
        readonly drawerDefault: string
        readonly drawerExplicit: string
        readonly sheetDefault: string
      }) => void
    }) {
      onRead({
        drawerDefault: useResolvedAdaptedEdge("drawer", undefined),
        drawerExplicit: useResolvedAdaptedEdge("drawer", "top"),
        sheetDefault: useResolvedAdaptedEdge("sheet", undefined),
      })
      return null
    }

    const html = renderToString(
      <ResponsiveProvider defaultEdge={{ drawer: "left", sheet: "left" }}>
        <EdgeProbe
          onRead={(next) => {
            Object.assign(edges, next)
          }}
        />
        <Drawer>
          <ResponsiveAdaptedOverlayTrigger
            surface="drawer"
            edge={undefined}
            data-testid="adapted-drawer-trigger"
          >
            Open Drawer
          </ResponsiveAdaptedOverlayTrigger>
        </Drawer>
        <Sheet>
          <ResponsiveAdaptedOverlayTrigger
            surface="sheet"
            edge={undefined}
            data-testid="adapted-sheet-trigger"
          >
            Open Sheet
          </ResponsiveAdaptedOverlayTrigger>
        </Sheet>
        <ResponsiveOverlayCloseButton
          surface="panel"
          data-testid="panel-close-btn"
          closeIcon={<span data-custom-icon="">X</span>}
        />
      </ResponsiveProvider>,
    )

    expect(edges.drawerDefault).toBe("left")
    expect(edges.drawerExplicit).toBe("top")
    expect(edges.sheetDefault).toBe("left")

    const drawerTrigger =
      /<button[^>]*data-testid="adapted-drawer-trigger"[^>]*>/.exec(html)?.[0]
    expect(drawerTrigger).toContain('data-surface="drawer"')
    expect(drawerTrigger).toContain('data-edge="left"')

    const sheetTrigger =
      /<button[^>]*data-testid="adapted-sheet-trigger"[^>]*>/.exec(html)?.[0]
    expect(sheetTrigger).toContain('data-surface="sheet"')
    expect(sheetTrigger).toContain('data-edge="left"')

    const panelClose = /<button[^>]*data-testid="panel-close-btn"[^>]*>/.exec(
      html,
    )?.[0]
    expect(panelClose).toContain("any-pointer-coarse:after:content")
    expect(html).toContain('data-custom-icon=""')

    // Prune retired OVERLAY_SHEET_CLOSE_BUTTON_RENDER and dead zero-caller barrel re-exports
    expect("OVERLAY_SHEET_CLOSE_BUTTON_RENDER" in ResponsiveOverlayModule).toBe(
      false,
    )
    expect("getRenderElementId" in ResponsiveOverlayModule).toBe(false)
    expect("useAnchoredNativeTriggerGuard" in ResponsiveOverlayModule).toBe(
      false,
    )
  })
})

describe("Wave 2A shared overlay DRY helpers", () => {
  it("getOverlayPrimitiveHandle lazily creates/caches handles only when defined and active", () => {
    const createSpy = vi.fn(() => ({ id: "dialog-handle" }))

    expect(
      getOverlayPrimitiveHandle(undefined, "dialog", createSpy),
    ).toBeUndefined()
    expect(createSpy).not.toHaveBeenCalled()

    const handle = createResponsiveOverlayHandle<string>()
    expect(
      getOverlayPrimitiveHandle(handle, "dialog", createSpy, false),
    ).toBeUndefined()
    expect(createSpy).not.toHaveBeenCalled()

    const first = getOverlayPrimitiveHandle(handle, "dialog", createSpy)
    const second = getOverlayPrimitiveHandle(handle, "dialog", createSpy, true)
    expect(first).toEqual({ id: "dialog-handle" })
    expect(second).toBe(first)
    expect(createSpy).toHaveBeenCalledTimes(1)
  })

  it("resolveOverlayChildren returns static nodes verbatim and evaluates payload render functions", () => {
    const staticNode = <span data-static="">Hello</span>
    expect(resolveOverlayChildren(staticNode, { id: 1 })).toBe(staticNode)

    const renderFn = vi.fn(
      ({
        payload,
      }: {
        readonly payload: { readonly id: number } | undefined
      }) => (payload ? `row-${payload.id}` : "empty"),
    )
    expect(resolveOverlayChildren(renderFn, { id: 42 })).toBe("row-42")
    expect(resolveOverlayChildren(renderFn, undefined)).toBe("empty")
    expect(renderFn).toHaveBeenCalledTimes(2)
  })

  it("useUnanchoredOverlayController wires native, drawer, and sheet handles strictly on their active Surface", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const nativeStub = {
      open: vi.fn(),
      openWithPayload: vi.fn(),
      close: vi.fn(),
    }
    const getNativeHandle = vi.fn(() => nativeStub)

    type Captured = {
      readonly surface: string
      readonly hasNative: boolean
      readonly hasDrawer: boolean
      readonly hasSheet: boolean
    }
    const observedBox: { current: Captured | null } = { current: null }

    function Probe({
      ssrBreakpoint,
      withNativeFactory = true,
      onCapture,
    }: {
      readonly ssrBreakpoint: "base" | "sm" | "md"
      readonly withNativeFactory?: boolean
      readonly onCapture: (next: Captured) => void
    }) {
      return (
        <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
          <InnerProbe
            withNativeFactory={withNativeFactory}
            onCapture={onCapture}
          />
        </ResponsiveProvider>
      )
    }

    function InnerProbe({
      withNativeFactory,
      onCapture,
    }: {
      readonly withNativeFactory: boolean
      readonly onCapture: (next: Captured) => void
    }) {
      const result = useUnanchoredOverlayController({
        responsive: { base: "drawer", sm: "sheet", md: "dialog" },
        nativeSurface: "dialog",
        defaultModal: true,
        handle,
        getNativeHandle: withNativeFactory ? getNativeHandle : undefined,
      })
      onCapture({
        surface: result.controller.resolved.surface,
        hasNative: result.nativeHandle === nativeStub,
        hasDrawer: result.drawerHandle !== undefined,
        hasSheet: result.sheetHandle !== undefined,
      })
      return null
    }

    const capture = (next: Captured) => {
      observedBox.current = next
    }

    renderToString(<Probe ssrBreakpoint="md" onCapture={capture} />)
    expect(observedBox.current).toEqual({
      surface: "dialog",
      hasNative: true,
      hasDrawer: false,
      hasSheet: false,
    })
    expect(getNativeHandle).toHaveBeenCalledTimes(1)

    renderToString(<Probe ssrBreakpoint="base" onCapture={capture} />)
    expect(observedBox.current).toEqual({
      surface: "drawer",
      hasNative: false,
      hasDrawer: true,
      hasSheet: false,
    })
    expect(getNativeHandle).toHaveBeenCalledTimes(1)

    renderToString(
      <Probe
        ssrBreakpoint="sm"
        withNativeFactory={false}
        onCapture={capture}
      />,
    )
    expect(observedBox.current).toEqual({
      surface: "sheet",
      hasNative: false,
      hasDrawer: false,
      hasSheet: true,
    })
  })

  it("useResolvedOverlayTrigger throws outside root without handle, honors hasRootContext, and isolates detached handle surface", () => {
    type DialogSurface = "dialog" | "drawer" | "sheet"
    const isDialogSurface = (
      value: string | null | undefined,
    ): value is DialogSurface =>
      value === "dialog" || value === "drawer" || value === "sheet"

    function TriggerProbe({
      handle,
      id,
      hasRootContext,
    }: {
      readonly handle?: ReturnType<typeof createResponsiveOverlayHandle<string>>
      readonly id?: string
      readonly hasRootContext?: boolean
    }) {
      const resolved = useResolvedOverlayTrigger<DialogSurface, string>({
        handle,
        id,
        payload: "row-1",
        ref: undefined,
        isSurface: isDialogSurface,
        fallbackSurface: "dialog",
        missingRootMessage: "Missing dialog root.",
        hasRootContext,
      })
      return (
        <output
          data-surface={resolved.surface}
          data-edge={resolved.edge ?? "none"}
          data-id={resolved.triggerId ?? "none"}
          data-detached={String(resolved.isDetached)}
        />
      )
    }

    expect(() => renderToString(<TriggerProbe />)).toThrow(
      "Missing dialog root.",
    )

    function ParentSheet({ children }: { readonly children: ReactNode }) {
      const controller = useResponsiveOverlayController<DialogSurface>({
        responsive: { base: { surface: "sheet", edge: "left" } },
        nativeSurface: "dialog",
        defaultModal: true,
      })
      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          {children}
        </ResponsiveOverlayProvider>
      )
    }

    // Inline trigger inside sheet provider reads parent surface & edge
    const inlineHtml = renderToString(
      <ParentSheet>
        <TriggerProbe id="inline-btn" />
      </ParentSheet>,
    )
    expect(inlineHtml).toContain('data-surface="sheet"')
    expect(inlineHtml).toContain('data-edge="left"')
    expect(inlineHtml).toContain('data-id="inline-btn"')
    expect(inlineHtml).toContain('data-detached="false"')

    // Explicit hasRootContext={false} rejects foreign overlay provider without handle
    expect(() =>
      renderToString(
        <ParentSheet>
          <TriggerProbe hasRootContext={false} />
        </ParentSheet>,
      ),
    ).toThrow("Missing dialog root.")

    // Detached handle trigger ignores parent sheet provider and reads its own handle
    const handle = createResponsiveOverlayHandle<string>()
    handle.setActiveSurface("drawer", "top")
    const ssrHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }
    const detachedHtml = renderToString(
      <ParentSheet>
        <TriggerProbe handle={ssrHandle} id="detached-btn" />
      </ParentSheet>,
    )
    expect(detachedHtml).toContain('data-surface="drawer"')
    expect(detachedHtml).toContain('data-edge="top"')
    expect(detachedHtml).toContain('data-id="detached-btn"')
    expect(detachedHtml).toContain('data-detached="true"')
  })

  it("ResponsiveAdaptedOverlayContent dispatches to Drawer/Sheet shells with resolved showCloseButton and preserves modal", () => {
    const customIcon = <span data-icon="">×</span>
    const drawerEl = ResponsiveAdaptedOverlayContent({
      surface: "drawer",
      edge: "bottom",
      modal: false,
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: customIcon,
      innerDataSlot: "test-inner",
      padUnstructured: true,
      componentName: "TestOverlay",
      children: "Drawer body",
    })
    expect(isValidElement(drawerEl)).toBe(true)
    const typedDrawerEl = drawerEl as ReactElement<Record<string, unknown>>
    expect(typedDrawerEl.type).toBe(ResponsiveDrawerContentShell)
    expect(typedDrawerEl.props.edge).toBe("bottom")
    expect(typedDrawerEl.props.showCloseButton).toBe(true)
    expect(typedDrawerEl.props.closeIcon).toBe(customIcon)
    expect(typedDrawerEl.props.innerDataSlot).toBe("test-inner")
    expect(typedDrawerEl.props.padUnstructured).toBe(true)

    const sheetEl = ResponsiveAdaptedOverlayContent({
      surface: "sheet",
      edge: "left",
      modal: "trap-focus",
      showCloseButton: undefined,
      innerDataSlot: "test-inner",
      componentName: "TestOverlay",
      children: "Sheet body",
    })
    expect(isValidElement(sheetEl)).toBe(true)
    const typedSheetEl = sheetEl as ReactElement<Record<string, unknown>>
    expect(typedSheetEl.type).toBe(ResponsiveSheetContentShell)
    expect(typedSheetEl.props.edge).toBe("left")
    expect(typedSheetEl.props.modal).toBe("trap-focus")
    expect(typedSheetEl.props.showCloseButton).toBe(true)

    // Omitted showCloseButton defaults to false on Drawer
    const defaultDrawerEl = ResponsiveAdaptedOverlayContent({
      surface: "drawer",
      edge: "bottom",
      children: "Default drawer",
    }) as ReactElement<Record<string, unknown>>
    expect(defaultDrawerEl.props.showCloseButton).toBe(false)

    // Renders cleanly under SSR inside real Drawer and Sheet roots
    const ssrHtml = renderToString(
      <>
        <Drawer>
          <ResponsiveAdaptedOverlayContent surface="drawer" edge="bottom">
            Drawer SSR
          </ResponsiveAdaptedOverlayContent>
        </Drawer>
        <Sheet>
          <ResponsiveAdaptedOverlayContent
            surface="sheet"
            edge="right"
            modal={false}
          >
            Sheet SSR
          </ResponsiveAdaptedOverlayContent>
        </Sheet>
      </>,
    )
    expect(typeof ssrHtml).toBe("string")
  })

  it("supports surface='dialog' on ResponsiveOverlayCloseButton, controller bundle on ResponsiveAdaptedOverlayRoot, surface-aware ResponsiveOverlayBody, and ResponsiveSyncedOverlayText", () => {
    function AdaptedControllerRootProbe() {
      const { controller, drawerHandle, sheetHandle } =
        useUnanchoredOverlayController<"sheet" | "drawer">({
          responsive: { base: { surface: "drawer", edge: "left" } },
          nativeSurface: "sheet",
          defaultModal: true,
        })
      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <ResponsiveAdaptedOverlayRoot
            surface={controller.resolved.surface}
            controller={controller}
            drawerHandle={drawerHandle}
            sheetHandle={sheetHandle}
          >
            <ResponsiveAdaptedOverlayTrigger
              surface={controller.resolved.surface}
              edge={controller.resolved.edge}
              data-testid="bundled-trigger"
            >
              Open bundled
            </ResponsiveAdaptedOverlayTrigger>
          </ResponsiveAdaptedOverlayRoot>
        </ResponsiveOverlayProvider>
      )
    }

    const renderSyncedTitle = (props: ComponentProps<typeof DialogTitle>) => (
      <ResponsiveSyncedOverlayText
        as={DialogTitle}
        surface="dialog"
        {...props}
      />
    )
    const syncedTitleElement = renderSyncedTitle({
      className: () => "text-lg",
      render: <h3 id="custom-synced-title" />,
      children: "Synced heading",
    })
    const html = renderToString(
      <>
        <Dialog>
          <DialogClose
            render={
              <ResponsiveOverlayCloseButton
                surface="dialog"
                data-testid="dialog-custom-close"
                closeIcon={<span data-custom-dialog-x="">X</span>}
              />
            }
          />
          {syncedTitleElement}
        </Dialog>
        <AdaptedControllerRootProbe />
        <ResponsiveOverlayBody
          dataSlot="test-body"
          surface="drawer"
          edge="bottom"
          data-testid="drawer-body"
        >
          Drawer
        </ResponsiveOverlayBody>
        <ResponsiveOverlayBody
          dataSlot="test-body"
          surface="sheet"
          edge="right"
          data-testid="sheet-body"
        >
          Sheet
        </ResponsiveOverlayBody>
      </>,
    )

    const dialogCloseBtn =
      /<button[^>]*data-testid="dialog-custom-close"[^>]*>/.exec(html)?.[0]
    expect(dialogCloseBtn).toContain('data-slot="dialog-close"')
    expect(dialogCloseBtn).toContain("top-2")
    expect(dialogCloseBtn).toContain("end-2")
    expect(dialogCloseBtn).toContain("any-pointer-coarse:after:content")
    expect(html).toContain('data-custom-dialog-x=""')
    expect(html).toContain("sr-only")

    const syncedTitle = /<h3[^>]*id="custom-synced-title"[^>]*>/.exec(html)?.[0]
    expect(syncedTitle).toContain('data-surface="dialog"')
    expect(syncedTitle).toContain("text-lg")

    const bundledTrigger =
      /<button[^>]*data-testid="bundled-trigger"[^>]*>/.exec(html)?.[0]
    expect(bundledTrigger).toContain('data-slot="drawer-trigger"')
    expect(bundledTrigger).toContain('data-edge="left"')

    const drawerBody = /<div[^>]*data-testid="drawer-body"[^>]*>/.exec(
      html,
    )?.[0]
    expect(drawerBody).toContain('data-surface="drawer"')
    expect(drawerBody).toContain('data-edge="bottom"')
    expect(drawerBody).toContain("px-4")
    expect(drawerBody).toContain("py-4")

    const sheetBody = /<div[^>]*data-testid="sheet-body"[^>]*>/.exec(html)?.[0]
    expect(sheetBody).toContain('data-surface="sheet"')
    expect(sheetBody).toContain('data-edge="right"')
    expect(sheetBody).toContain("-my-1")
    expect(sheetBody).toContain("first:pt-4")
    expect(sheetBody).toContain("last:pb-4")
  })

  it("declares and mirrors coarse-pointer 44x44px Sheet close ::after CSS without altering existing overlay rules", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/ui/foundation/responsive-overlay.manifest.json",
    )
    const indexCssPath = path.resolve(process.cwd(), "src/index.css")
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly css?: Record<string, unknown>
    }

    const parsed = registryItemCssSchema.safeParse(manifest.css)
    expect(parsed.success).toBe(true)

    expect(
      manifest.css?.[
        '[data-slot="sheet-overlay"]:has(~ [data-slot="sheet-content"][data-non-modal]), [data-slot="dialog-overlay"]:has(~ [data-slot="dialog-content"][data-non-modal])'
      ],
    ).toEqual({ display: "none" })
    expect(
      manifest.css?.['[data-slot="drawer-popup"][data-ending-style]'],
    ).toEqual({
      "transition-property": "transform, opacity, filter",
    })

    const coarseBlock = manifest.css?.["@media (any-pointer: coarse)"] as
      Record<string, Record<string, string>> | undefined
    const sheetCloseAfter =
      coarseBlock?.[
        ':where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after'
      ]
    expect(sheetCloseAfter).toEqual({
      content: '""',
      position: "absolute",
      top: "50%",
      left: "50%",
      width: "100%",
      height: "100%",
      "min-width": "2.75rem",
      "min-height": "2.75rem",
      transform: "translate(-50%, -50%)",
    })

    const normalizedIndexCss = fs
      .readFileSync(indexCssPath, "utf8")
      .replace(/\s+/g, " ")
    expect(normalizedIndexCss).toContain(
      '@media (any-pointer: coarse) { :where([data-slot="sheet-content"] > [data-slot="sheet-close"])::after {',
    )
    expect(normalizedIndexCss).toContain('content: "";')
    expect(normalizedIndexCss).toContain("min-width: 2.75rem;")
    expect(normalizedIndexCss).toContain("min-height: 2.75rem;")
    expect(normalizedIndexCss).toContain("transform: translate(-50%, -50%);")
  })
})
