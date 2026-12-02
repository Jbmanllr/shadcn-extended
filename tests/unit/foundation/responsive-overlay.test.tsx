import { Fragment, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveOverlayProvider,
  containsElementOfType,
  createOverlayChangeEventDetails,
  hasAccessibleDialogName,
  hasVerticalDrawerInTable,
  mergeRefs,
  partitionElementChildren,
  resolveAnchoredTriggerId,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  toBooleanModal,
  useInlineTriggerRegistry,
  useOverlayPrimitiveHandleBridge,
  useResponsiveOverlay,
  useResponsiveOverlayController,
  useSyncOverlayPrimitiveHandle,
  useTitleRegistry,
  type InlineTriggerRegistry,
  type ResponsiveAdaptedOverlayRootProps,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { compileResponsiveTable } from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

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

describe("partitionElementChildren and containsElementOfType", () => {
  function MockHeader({ children }: { readonly children?: ReactNode }) {
    return <div>{children}</div>
  }
  function MockTitle({ children }: { readonly children?: ReactNode }) {
    return <h2>{children}</h2>
  }
  function MockFooter({ children }: { readonly children?: ReactNode }) {
    return <div>{children}</div>
  }
  function MockItem({ children }: { readonly children?: ReactNode }) {
    return <div>{children}</div>
  }

  it("flattens nested Fragments and arrays into leading, body, and trailing slots", () => {
    const tree = (
      <Fragment>
        <MockHeader>
          <MockTitle>Title</MockTitle>
        </MockHeader>
        <Fragment>
          <MockItem>One</MockItem>
          {[<MockItem key="2">Two</MockItem>, false, null]}
        </Fragment>
        <MockFooter>Done</MockFooter>
      </Fragment>
    )

    const partitioned = partitionElementChildren(tree, {
      leadingTypes: [MockHeader, MockTitle],
      trailingTypes: [MockFooter],
    })

    expect(partitioned.leading).toHaveLength(1)
    expect(partitioned.body).toHaveLength(2)
    expect(partitioned.trailing).toHaveLength(1)
  })

  it("detects nested element types across Fragments and descendIntoTypes wrappers", () => {
    const withTitleInHeader = (
      <Fragment>
        <MockHeader>
          <MockTitle>Heading</MockTitle>
        </MockHeader>
        <MockItem>Body</MockItem>
      </Fragment>
    )

    expect(
      containsElementOfType(withTitleInHeader, MockTitle, [MockHeader]),
    ).toBe(true)
    expect(containsElementOfType(withTitleInHeader, MockTitle)).toBe(false)
    expect(containsElementOfType(<MockItem>Body</MockItem>, MockTitle)).toBe(
      false,
    )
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
        edge: "right",
        swipeDirection: undefined,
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
      useSyncOverlayPrimitiveHandle(bridge, null)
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

  it("omits dead inlineTriggerIdsRef from InlineTriggerRegistry and drawerRestProps/sheetRestProps from ResponsiveAdaptedOverlayRootProps", () => {
    function InlineRegistryProbe() {
      const registry = useInlineTriggerRegistry()
      const keys = Object.keys(registry).sort().join(",")
      return (
        <output
          data-count={String(registry.inlineTriggerIds.length)}
          data-keys={keys}
        />
      )
    }

    const html = renderToString(<InlineRegistryProbe />)
    expect(html).toContain('data-count="0"')
    expect(html).toContain('data-keys="inlineTriggerIds,registerInlineTrigger"')
    expect(html).not.toContain("inlineTriggerIdsRef")

    // Compile-time assertions that dead keys are removed from public interfaces
    type HasInlineRef =
      "inlineTriggerIdsRef" extends keyof InlineTriggerRegistry ? true : false
    type HasDrawerRest =
      "drawerRestProps" extends keyof ResponsiveAdaptedOverlayRootProps
        ? true
        : false
    type HasSheetRest =
      "sheetRestProps" extends keyof ResponsiveAdaptedOverlayRootProps
        ? true
        : false
    const assertions: readonly [HasInlineRef, HasDrawerRest, HasSheetRest] = [
      false,
      false,
      false,
    ]
    expect(assertions).toEqual([false, false, false])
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
