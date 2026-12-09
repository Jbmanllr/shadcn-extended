import { renderToString } from "react-dom/server"
import { describe, expect, expectTypeOf, it, vi } from "vitest"

import type { SysthemeInspectorContentProps } from "@/components/ui/systheme-inspector"
import type { SysthemeAlertDialogContentProps } from "@/components/ui/systheme-alert-dialog"
import type { SysthemeCommandDialogContentProps } from "@/components/ui/systheme-command-dialog"
import type { SysthemeDialogContentProps } from "@/components/ui/systheme-dialog"
import type { SysthemeFacetedFilterContentProps } from "@/components/ui/systheme-faceted-filter"
import type { SysthemeFiltersContentProps } from "@/components/ui/systheme-filters"
import type { SysthemeHoverCardContentProps } from "@/components/ui/systheme-hover-card"
import type { ResponsivePickerShellContentProps } from "@/components/ui/responsive-picker-shell"
import type { SysthemePopoverContentProps } from "@/components/ui/systheme-popover"
import type { SysthemeSheetContentProps } from "@/components/ui/systheme-sheet"
import {
  ResponsiveOverlayProvider,
  createOverlayChangeEventDetails,
  hasVerticalDrawerInTable,
  resolveAdaptedPointerDismissal,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveOverlayShowCloseButton,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  toBooleanModal,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useNativeOverlayLifecycle,
  useNonModalFocusRestoration,
  useOverlayPrimitiveHandleBridge,
  useOverlaySurfaceHandles,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useTitleRegistry,
  type ResponsiveDrawerContentShellProps,
  type ResponsiveOverlayContextValue,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveShowCloseButton,
} from "@/components/ui/responsive-overlay"
import {
  createSlotRegistrationStore,
  mergeRefs,
  useIsomorphicLayoutEffect as reactUtilsUseIsomorphicLayoutEffect,
  useMergedRefs as reactUtilsUseMergedRefs,
  type SlotRegistrationStore,
} from "@/lib/react-utils"
import { compileResponsiveTable } from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import {
  formatModalPopoverCloseWarning,
  hasAccessibleDialogName,
  hasRegisteredModalPopoverClose,
  resolveAnchoredTriggerId,
  resolveOverlayShowCloseButton as helpersResolveOverlayShowCloseButton,
  useOverlayCloseRegistry,
  useRegisterOverlayClose,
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
        base: "drawer-bottom",
        sm: "drawer-top",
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
        base: "drawer-bottom",
        md: "drawer-right",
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
        base: "drawer-left",
        md: "drawer-right",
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

  it("rejects dangling or empty aria-labelledby IDREFs on connected elements and resolves Document/ShadowRoot targets with text, aria-label, or img alt", () => {
    const createTarget = (opts: {
      readonly textContent?: string | null
      readonly ariaLabel?: string | null
      readonly alt?: string | null
      readonly descendants?: readonly Element[]
    }) =>
      ({
        textContent: opts.textContent ?? null,
        getAttribute: (name: string) => {
          if (name === "aria-label") return opts.ariaLabel ?? null
          if (name === "alt") return opts.alt ?? null
          return null
        },
        querySelectorAll: () => opts.descendants ?? [],
      }) as unknown as Element

    const targets = new Map<string, Element>([
      ["valid-text", createTarget({ textContent: "  Account Settings  " })],
      ["empty-text", createTarget({ textContent: "   \n  " })],
      ["aria-only", createTarget({ ariaLabel: "Profile dialog" })],
      ["img-target", createTarget({ alt: "Brand emblem" })],
      [
        "wrapped-img",
        createTarget({
          textContent: "",
          descendants: [createTarget({ alt: "Nested icon title" })],
        }),
      ],
    ])

    const fakeRoot = {
      getElementById: (id: string) => targets.get(id) ?? null,
    } as unknown as Document

    const createConnectedDialog = (
      attrs: Record<string, string | null>,
      useShadowRoot = false,
    ) =>
      ({
        isConnected: true,
        ownerDocument: useShadowRoot
          ? ({ getElementById: () => null } as unknown as Document)
          : fakeRoot,
        getRootNode: () => fakeRoot,
        getAttribute: (name: string) => attrs[name] ?? null,
      }) as unknown as Element

    // Dangling IDREF or empty target must return false
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "gone" }),
      ),
    ).toBe(false)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "empty-text" }),
      ),
    ).toBe(false)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "gone empty-text" }),
      ),
    ).toBe(false)

    // Resolving at least one non-empty target (text, aria-label, alt, descendant alt, or ShadowRoot) returns true
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "gone valid-text" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "aria-only" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "img-target" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "wrapped-img" }),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        createConnectedDialog({ "aria-labelledby": "valid-text" }, true),
      ),
    ).toBe(true)
  })
})

describe("headless modal popover close registration and styling-agnostic warning", () => {
  it("uses headless closeRegistry without DOM data-slot queries, supports custom hasCloseControl predicates, rejects legacy DOM slot fallback, and keeps core warning styling-agnostic", () => {
    const querySpy = vi.fn(() => null)
    const popupWithoutSlot = {
      querySelector: querySpy,
    } as unknown as HTMLElement

    const closeRegistry = createSlotRegistrationStore()

    // Unregistered headless store -> false without touching DOM querySelector
    expect(
      hasRegisteredModalPopoverClose(popupWithoutSlot, { closeRegistry }),
    ).toBe(false)
    expect(querySpy).not.toHaveBeenCalled()

    // Registered headless store -> true even when custom data-slot overrides omit popover-close
    const unregister = closeRegistry.register()
    expect(
      hasRegisteredModalPopoverClose(popupWithoutSlot, { closeRegistry }),
    ).toBe(true)
    expect(querySpy).not.toHaveBeenCalled()

    // Unregistering returns to false
    unregister()
    expect(
      hasRegisteredModalPopoverClose(popupWithoutSlot, { closeRegistry }),
    ).toBe(false)

    // Custom Style Target predicate works without touching data-slot
    expect(
      hasRegisteredModalPopoverClose(popupWithoutSlot, {
        hasCloseControl: () => true,
      }),
    ).toBe(true)
    expect(querySpy).not.toHaveBeenCalled()

    // No legacy DOM [data-slot="popover-close"] fallback when neither closeRegistry nor hasCloseControl is passed
    const fallbackQuerySpy = vi.fn((selector: string) =>
      selector === '[data-slot="popover-close"]' ? ({} as Element) : null,
    )
    const popupWithFallbackSlot = {
      querySelector: fallbackQuerySpy,
    } as unknown as HTMLElement
    expect(hasRegisteredModalPopoverClose(popupWithFallbackSlot)).toBe(false)
    expect(fallbackQuerySpy).not.toHaveBeenCalled()
    expect(hasRegisteredModalPopoverClose(popupWithoutSlot)).toBe(false)

    // Core warning guidance is styling-agnostic (zero Tailwind className="sr-only" leakage)
    const warning = formatModalPopoverCloseWarning(
      "SysthemePopover",
      "SysthemePopoverClose",
      "SysthemePopoverContent",
    )
    expect(warning).toContain("SysthemePopover")
    expect(warning).toContain("<SysthemePopoverClose>")
    expect(warning).toContain("<SysthemePopoverContent>")
    expect(warning).not.toContain("sr-only")
    expect(warning).not.toContain("className=")

    // Hooks initialize cleanly during SSR
    const captured: { store: SlotRegistrationStore | null } = { store: null }
    function CloseRegistrySsrProbe({
      onCapture,
    }: {
      readonly onCapture: (store: SlotRegistrationStore) => void
    }) {
      const store = useOverlayCloseRegistry()
      onCapture(store)
      useRegisterOverlayClose(store, true)
      return <span data-close-registry="ok" />
    }
    expect(
      renderToString(
        <CloseRegistrySsrProbe
          onCapture={(store) => {
            captured.store = store
          }}
        />,
      ),
    ).toContain('data-close-registry="ok"')
    expect(captured.store).not.toBeNull()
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

    // Detached trigger inside a nested SysthemeSheet must read its OWN handle, never the parent Sheet.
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
    expectTypeOf<SysthemeDialogContentProps["showCloseButton"]>().toEqualTypeOf<
      ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      SysthemeCommandDialogContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<SysthemeSheetContentProps["showCloseButton"]>().toEqualTypeOf<
      ResponsiveShowCloseButton<"sheet" | "drawer"> | undefined
    >()
    expectTypeOf<
      SysthemeInspectorContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"panel" | "drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      SysthemePopoverContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      ResponsivePickerShellContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      SysthemeHoverCardContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      SysthemeFiltersContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()
    expectTypeOf<
      SysthemeFacetedFilterContentProps["showCloseButton"]
    >().toEqualTypeOf<
      ResponsiveShowCloseButton<"drawer" | "sheet"> | undefined
    >()

    // Invalid surface keys are rejected at compile time.
    const invalidDialogMap: SysthemeDialogContentProps = {
      // @ts-expect-error "popover" is not a SysthemeDialog surface
      showCloseButton: { popover: true },
    }
    const invalidPopoverMap: SysthemePopoverContentProps = {
      // @ts-expect-error "popover" does not own a built-in close button
      showCloseButton: { popover: true },
    }
    const invalidHoverCardMap: SysthemeHoverCardContentProps = {
      // @ts-expect-error "hover-card" does not own a built-in close button
      showCloseButton: { "hover-card": true },
    }
    const invalidInspectorMap: SysthemeInspectorContentProps = {
      // @ts-expect-error "dialog" is not a SysthemeInspector surface
      showCloseButton: { dialog: true },
    }
    const invalidFiltersMap: SysthemeFiltersContentProps = {
      // @ts-expect-error "bar" does not own a built-in close button
      showCloseButton: { bar: true },
    }
    const invalidFacetedMap: SysthemeFacetedFilterContentProps = {
      // @ts-expect-error "popover" is not valid on SysthemeFacetedFilterContent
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
    const dialogWithIcon: SysthemeDialogContentProps = {
      showCloseButton: { dialog: true, drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const commandWithIcon: SysthemeCommandDialogContentProps = {
      showCloseButton: { drawer: true },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const popoverWithIcon: SysthemePopoverContentProps = {
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const hoverCardWithIcon: SysthemeHoverCardContentProps = {
      showCloseButton: { drawer: true },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const inspectorWithIcon: SysthemeInspectorContentProps = {
      showCloseButton: { panel: true, drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
    }
    const filtersWithChrome: SysthemeFiltersContentProps = {
      showCloseButton: { drawer: true, sheet: true },
      closeIcon: <span aria-hidden="true">×</span>,
      innerClassName: "gap-2",
    }
    const alertWithInnerClass: SysthemeAlertDialogContentProps = {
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

    // SysthemeAlertDialogContent keeps showCloseButton and closeIcon omitted.
    type AlertContentKeys = keyof SysthemeAlertDialogContentProps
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
