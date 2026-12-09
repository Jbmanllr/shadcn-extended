import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Dialog, DialogClose } from "@/components/ui/dialog"

import {
  SysthemeDialog,
  SysthemeDialogBody,
  SysthemeDialogClose,
  SysthemeDialogContent,
  SysthemeDialogDescription,
  SysthemeDialogFooter,
  SysthemeDialogHeader,
  SysthemeDialogTitle,
  SysthemeDialogTrigger,
} from "@/components/ui/systheme-dialog"
import {
  resolveOverlayDismissTriggerElement,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayProvider,
  ResponsiveSheetContentShell,
  useResponsiveOverlayActions,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { registerTrapFocusOutsideDismiss } from "@/lib/responsive-overlay-focus"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { createOverlayChangeEventDetails } from "@/lib/responsive-overlay-helpers"

describe("SysthemeDialog SSR", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> dialog)", () => {
    const html = renderToString(
      <SysthemeDialog>
        <SysthemeDialogTrigger>Open dialog</SysthemeDialogTrigger>
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Edit profile</SysthemeDialogTitle>
            <SysthemeDialogDescription>
              Update your account details.
            </SysthemeDialogDescription>
          </SysthemeDialogHeader>
          <SysthemeDialogBody>Body content</SysthemeDialogBody>
          <SysthemeDialogFooter>
            <SysthemeDialogClose>Cancel</SysthemeDialogClose>
          </SysthemeDialogFooter>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Open dialog")
  })

  it("renders drawer or sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeDialog>
          <SysthemeDialogTrigger>Open mobile</SysthemeDialogTrigger>
          <SysthemeDialogContent>
            <SysthemeDialogTitle>Mobile drawer</SysthemeDialogTitle>
          </SysthemeDialogContent>
        </SysthemeDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <SysthemeDialog responsive={{ base: "drawer", md: "sheet-left" }}>
        <SysthemeDialogTrigger>Open panel</SysthemeDialogTrigger>
        <SysthemeDialogContent>
          <SysthemeDialogTitle>Side sheet</SysthemeDialogTitle>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()

    const html = renderToString(
      <div>
        <SysthemeDialogTrigger handle={handle} id="row-1" payload={{ id: "1" }}>
          Edit row 1
        </SysthemeDialogTrigger>
        <SysthemeDialog handle={handle}>
          {({ payload }) => (
            <SysthemeDialogContent>
              <SysthemeDialogTitle>
                Row {payload?.id ?? "none"}
              </SysthemeDialogTitle>
            </SysthemeDialogContent>
          )}
        </SysthemeDialog>
      </div>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).toContain("Edit row 1")
  })

  it("resolves detached trigger surface from its own handle rather than a nested parent overlay context", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("dialog", null)

    const parentSheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "left" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const html = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <SysthemeDialogTrigger
          handle={handle}
          id="nested-detached-dialog"
          payload={{ id: "42" }}
        >
          Open detached dialog
        </SysthemeDialogTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="left"')

    // Also verifies handle activeSurface/activeEdge propagation when detached handle is a drawer.
    handle.setActiveSurface("drawer", "top")
    const clientSnapshotHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }
    const drawerHtml = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <SysthemeDialogTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-drawer"
        >
          Open detached drawer
        </SysthemeDialogTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="top"')
  })

  it("emits flex-1 and shrink-0 layout classes on dialog Native Surface Header, Body, and Footer during SSR", () => {
    const html = renderToString(
      <SysthemeDialog responsive="base">
        <SysthemeDialogHeader>
          <SysthemeDialogTitle>Scroll contract</SysthemeDialogTitle>
        </SysthemeDialogHeader>
        <SysthemeDialogBody>Scrollable copy</SysthemeDialogBody>
        <SysthemeDialogFooter>Footer actions</SysthemeDialogFooter>
      </SysthemeDialog>,
    )

    expect(html).toContain('data-slot="dialog-header"')
    expect(html).toContain('data-slot="systheme-dialog-body"')
    expect(html).toContain('data-slot="dialog-footer"')
    expect(html).toContain("shrink-0")
    expect(html).toContain("flex-1")
    expect(html).toContain("overflow-y-auto")
  })

  it("renders custom closeIcon on dialog Native Surface through ResponsiveOverlayCloseButton with coarse touch target and data-non-modal", () => {
    let capturedDialogContent: ReactElement<{
      readonly "data-non-modal"?: string
      readonly children?: ReactNode
    }> | null = null

    function CaptureDialogContent() {
      const element = SysthemeDialogContent({
        closeIcon: <span data-custom-x="">X</span>,
        children: <span>Dialog body</span>,
      })
      if (isValidElement(element)) {
        capturedDialogContent = element as ReactElement<{
          readonly "data-non-modal"?: string
          readonly children?: ReactNode
        }>
      }
      return null
    }

    renderToString(
      <SysthemeDialog responsive="base" modal={false}>
        <CaptureDialogContent />
      </SysthemeDialog>,
    )

    expect(capturedDialogContent).not.toBeNull()
    expect(capturedDialogContent!.props["data-non-modal"]).toBe("")
    const children = capturedDialogContent!.props
      .children as readonly ReactNode[]
    const closeNode = children.find(
      (child) => isValidElement(child) && child.type === DialogClose,
    )
    expect(isValidElement(closeNode)).toBe(true)

    const closeHtml = renderToString(<Dialog>{closeNode}</Dialog>)
    expect(closeHtml).toContain('data-slot="dialog-close"')
    expect(closeHtml).toContain("top-2")
    expect(closeHtml).toContain("end-2")
    expect(closeHtml).toContain("any-pointer-coarse:after:content")
    expect(closeHtml).toContain('data-custom-x=""')
  })

  it("applies unstructured overflow-y-auto/overscroll-contain and header pe-12 clearance on dialog Native Surface when showCloseButton is active", () => {
    let capturedDefault: ReactElement<{
      readonly className?: string
      readonly children?: ReactNode
    }> | null = null
    let capturedNoClose: ReactElement<{
      readonly className?: string
      readonly children?: ReactNode
    }> | null = null

    function CaptureDefault() {
      const element = SysthemeDialogContent({
        children: (
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Long dialog title</SysthemeDialogTitle>
          </SysthemeDialogHeader>
        ),
      })
      if (isValidElement(element)) {
        capturedDefault = element as ReactElement<{
          readonly className?: string
          readonly children?: ReactNode
        }>
      }
      return null
    }

    function CaptureNoClose() {
      const element = SysthemeDialogContent({
        showCloseButton: { dialog: false },
        children: (
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>No close dialog</SysthemeDialogTitle>
          </SysthemeDialogHeader>
        ),
      })
      if (isValidElement(element)) {
        capturedNoClose = element as ReactElement<{
          readonly className?: string
          readonly children?: ReactNode
        }>
      }
      return null
    }

    renderToString(
      <SysthemeDialog responsive="base">
        <CaptureDefault />
        <CaptureNoClose />
      </SysthemeDialog>,
    )

    expect(capturedDefault).not.toBeNull()
    expect(capturedDefault!.props.className).toContain(
      "[:where(&:not(:has([data-slot=systheme-dialog-body])))]:overflow-y-auto",
    )
    expect(capturedDefault!.props.className).toContain(
      "[:where(&:not(:has([data-slot=systheme-dialog-body])))]:overscroll-contain",
    )

    const defaultChildren = capturedDefault!.props
      .children as readonly ReactNode[]
    const defaultHeaderHtml = renderToString(
      <SysthemeDialog responsive="base">{defaultChildren[0]}</SysthemeDialog>,
    )
    expect(defaultHeaderHtml).toContain('data-slot="dialog-header"')
    expect(defaultHeaderHtml).toContain('data-has-close=""')
    expect(defaultHeaderHtml).toContain("pe-12")

    const noCloseChildren = capturedNoClose!.props
      .children as readonly ReactNode[]
    const noCloseHeaderHtml = renderToString(
      <SysthemeDialog responsive="base">{noCloseChildren[0]}</SysthemeDialog>,
    )
    expect(noCloseHeaderHtml).toContain('data-slot="dialog-header"')
    expect(noCloseHeaderHtml).not.toContain("data-has-close")
    expect(noCloseHeaderHtml).not.toContain("pe-12")
  })

  it("renders coarse-pointer 44px touch-target classes on SysthemeDialogFooter showCloseButton across all 3 Surfaces", () => {
    const dialogHtml = renderToString(
      <SysthemeDialog responsive="base">
        <SysthemeDialogFooter showCloseButton />
      </SysthemeDialog>,
    )
    expect(dialogHtml).toContain('data-slot="dialog-footer"')
    expect(dialogHtml).toContain("any-pointer-coarse:min-h-11")
    expect(dialogHtml).toContain("any-pointer-coarse:min-w-11")

    const sheetHtml = renderToString(
      <SysthemeDialog responsive={{ base: "sheet" }}>
        <SysthemeDialogFooter showCloseButton />
      </SysthemeDialog>,
    )
    expect(sheetHtml).toContain('data-slot="sheet-footer"')
    expect(sheetHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerHtml = renderToString(
      <SysthemeDialog responsive={{ base: "drawer" }}>
        <SysthemeDialogFooter showCloseButton />
      </SysthemeDialog>,
    )
    expect(drawerHtml).toContain('data-slot="drawer-footer"')
    expect(drawerHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerHtml).toContain("any-pointer-coarse:min-w-11")
  })

  it("stops nested modal='trap-focus' outside presses from dismissing parent dialog when topmost child vetoes or disables pointer dismissal (astra:F1)", () => {
    class FakeNode {
      parentElement: FakeEl | null = null
      ownerDocument: FakeDoc
      isConnected = true
      constructor(doc: FakeDoc) {
        this.ownerDocument = doc
      }
      contains(other: unknown): boolean {
        let cur = other as FakeNode | null
        while (cur !== null && cur !== undefined) {
          if (cur === this) return true
          cur = cur.parentElement ?? null
        }
        return false
      }
    }
    function findClosestAttr(start: FakeEl, attr: string): FakeEl | null {
      let cur: FakeEl | null = start
      while (cur !== null) {
        if (cur.attrs.has(attr)) return cur
        cur = cur.parentElement
      }
      return null
    }
    class FakeEl extends FakeNode {
      readonly attrs = new Map<string, string>()
      appendChild<T extends FakeEl>(child: T): T {
        child.parentElement = this
        return child
      }
      closest(selector: string): FakeEl | null {
        const attr = /^\[([^\]]+)\]$/.exec(selector)?.[1] ?? selector
        return findClosestAttr(this, attr)
      }
      compareDocumentPosition(): number {
        return 0
      }
    }
    class FakeDoc {
      readonly defaultView = { Node: FakeNode, Element: FakeEl }
      readonly body: FakeEl
      private readonly listeners = new Map<string, Set<EventListener>>()
      constructor() {
        this.body = new FakeEl(this)
      }
      createEl(attrs: Record<string, string> = {}): FakeEl {
        const el = new FakeEl(this)
        for (const [k, v] of Object.entries(attrs)) el.attrs.set(k, v)
        return el
      }
      addEventListener(type: string, listener: EventListener): void {
        let set = this.listeners.get(type)
        if (!set) {
          set = new Set()
          this.listeners.set(type, set)
        }
        set.add(listener)
      }
      removeEventListener(type: string, listener: EventListener): void {
        this.listeners.get(type)?.delete(listener)
      }
      dispatch(type: string, event: Record<string, unknown>): void {
        for (const listener of [...(this.listeners.get(type) ?? [])]) {
          listener(event as unknown as Event)
        }
      }
    }

    const parentOnOpenChange = vi.fn()
    const childOnOpenChange = vi.fn(
      (_open: boolean, details: { cancel(): void }) => {
        details.cancel()
      },
    )

    let parentActions: ReturnType<typeof useResponsiveOverlayActions> | null =
      null
    let childActions: ReturnType<typeof useResponsiveOverlayActions> | null =
      null

    function CaptureParent() {
      parentActions = useResponsiveOverlayActions()
      return null
    }
    function CaptureChild() {
      childActions = useResponsiveOverlayActions()
      return null
    }

    renderToString(
      <SysthemeDialog
        responsive="base"
        modal="trap-focus"
        defaultOpen
        onOpenChange={parentOnOpenChange}
      >
        <CaptureParent />
        <SysthemeDialog
          responsive="base"
          modal="trap-focus"
          defaultOpen
          onOpenChange={childOnOpenChange}
        >
          <CaptureChild />
        </SysthemeDialog>
      </SysthemeDialog>,
    )

    const doc = new FakeDoc()
    const outsidePage = doc.body.appendChild(doc.createEl())
    const parentPortal = doc.body.appendChild(
      doc.createEl({ "data-base-ui-portal": "" }),
    )
    const parentPopup = parentPortal.appendChild(doc.createEl())
    const childTriggerEl = parentPopup.appendChild(doc.createEl())
    const childPortal = doc.body.appendChild(
      doc.createEl({ "data-base-ui-portal": "" }),
    )
    const childPopup = childPortal.appendChild(doc.createEl())

    childActions!.actions.setTriggerElement(
      childTriggerEl as unknown as HTMLElement,
    )

    const parentSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: parentPopup as unknown as HTMLElement },
        onOpenChange: parentActions!.actions.onOpenChange,
        getTriggerElement: () =>
          resolveOverlayDismissTriggerElement(parentActions!.meta),
      },
    )
    const childSub = registerTrapFocusOutsideDismiss(
      doc as unknown as Document,
      {
        popupRef: { current: childPopup as unknown as HTMLElement },
        onOpenChange: childActions!.actions.onOpenChange,
        getTriggerElement: () =>
          resolveOverlayDismissTriggerElement(childActions!.meta),
      },
    )

    try {
      // 1. Child vetoes outside-press -> parent must NOT be dismissed
      doc.dispatch("pointerdown", {
        type: "pointerdown",
        target: outsidePage,
        pointerType: "mouse",
        button: 0,
        isPrimary: true,
        pointerId: 1,
        clientX: 0,
        clientY: 0,
      })
      expect(childOnOpenChange).toHaveBeenCalledTimes(1)
      expect(parentOnOpenChange).not.toHaveBeenCalled()

      // 2. Child sets disablePointerDismissal -> neither child nor parent dismisses
      childOnOpenChange.mockClear()
      childSub.update({
        popupRef: { current: childPopup as unknown as HTMLElement },
        disablePointerDismissal: true,
        onOpenChange: childActions!.actions.onOpenChange,
        getTriggerElement: () =>
          resolveOverlayDismissTriggerElement(childActions!.meta),
      })
      doc.dispatch("pointerdown", {
        type: "pointerdown",
        target: outsidePage,
        pointerType: "mouse",
        button: 0,
        isPrimary: true,
        pointerId: 2,
        clientX: 0,
        clientY: 0,
      })
      expect(childOnOpenChange).not.toHaveBeenCalled()
      expect(parentOnOpenChange).not.toHaveBeenCalled()

      // 3. Once child closes, parent receives outside-press dismissal
      childSub.unregister()
      doc.dispatch("pointerdown", {
        type: "pointerdown",
        target: outsidePage,
        pointerType: "mouse",
        button: 0,
        isPrimary: true,
        pointerId: 3,
        clientX: 0,
        clientY: 0,
      })
      expect(parentOnOpenChange).toHaveBeenCalledTimes(1)
      expect(parentOnOpenChange.mock.calls[0]?.[0]).toBe(false)
      expect(parentOnOpenChange.mock.calls[0]?.[1]?.reason).toBe(
        "outside-press",
      )
    } finally {
      childSub.unregister()
      parentSub.unregister()
    }
  })

  it("delivers inline trigger payload when SysthemeDialog has no external handle and receives triggerId (astra:F3)", () => {
    let capturedMeta:
      ReturnType<typeof useResponsiveOverlayActions>["meta"] | null = null
    let capturedOnOpenChange:
      | ReturnType<
          typeof useResponsiveOverlayActions
        >["actions"]["onOpenChange"]
      | null = null

    function Probe() {
      const { actions, meta } = useResponsiveOverlayActions()
      capturedMeta = meta
      capturedOnOpenChange = actions.onOpenChange
      return null
    }

    const html = renderToString(
      <SysthemeDialog responsive="base" defaultOpen defaultTriggerId="row-a">
        <Probe />
        <SysthemeDialogTrigger id="row-a" payload={{ name: "Alpha" }}>
          Open Alpha
        </SysthemeDialogTrigger>
        <SysthemeDialogTrigger id="row-b" payload={{ name: "Beta" }}>
          Open Beta
        </SysthemeDialogTrigger>
      </SysthemeDialog>,
    )

    expect(html).toContain('id="row-a"')
    expect(html).toContain('id="row-b"')
    expect(capturedMeta!.registerInlineTriggerEntry).toBeTypeOf("function")

    const btnA = { id: "row-a", isConnected: true } as unknown as HTMLElement
    const btnB = { id: "row-b", isConnected: true } as unknown as HTMLElement
    const regA = capturedMeta!.registerInlineTriggerEntry!("row-a", {
      element: btnA,
      payload: { name: "Alpha" },
    })
    const regB = capturedMeta!.registerInlineTriggerEntry!("row-b", {
      element: btnB,
      payload: { name: "Beta" },
    })

    capturedOnOpenChange!(
      true,
      createOverlayChangeEventDetails({
        reason: "trigger-press",
        trigger: btnB,
      }),
    )
    expect(capturedMeta!.getTriggerElement?.()).toBe(btnB)

    regA.unregister()
    regB.unregister()
  })

  it("applies Tailwind v4-safe motion-reduce data-open/data-closed animation suppression on dialog, sheet, and drawer shells (neon:F6)", () => {
    const requiredTokens = [
      "motion-reduce:animate-none",
      "motion-reduce:data-open:animate-none",
      "motion-reduce:data-closed:animate-none",
      "motion-reduce:transition-none",
      "motion-reduce:duration-0",
    ] as const

    let dialogClassName: string | undefined
    function CaptureDialogContent({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = SysthemeDialogContent({
        children: <span>Dialog body</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    renderToString(
      <SysthemeDialog responsive="base">
        <CaptureDialogContent
          onCapture={(cls) => {
            dialogClassName = cls
          }}
        />
      </SysthemeDialog>,
    )

    expect(dialogClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(dialogClassName).toContain(token)
    }

    let sheetClassName: string | undefined
    function CaptureSheetShell({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = ResponsiveSheetContentShell({
        edge: "right",
        children: <span>Sheet body</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    renderToString(
      <SysthemeDialog responsive={{ base: "sheet" }}>
        <CaptureSheetShell
          onCapture={(cls) => {
            sheetClassName = cls
          }}
        />
      </SysthemeDialog>,
    )

    expect(sheetClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(sheetClassName).toContain(token)
    }

    let drawerClassName: string | undefined
    function CaptureDrawerShell({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = ResponsiveDrawerContentShell({
        edge: "bottom",
        children: <span>Drawer body</span>,
      }) as ReactElement<{
        readonly children?: ReactElement<{ readonly className?: string }>
      }>
      onCapture(element.props.children?.props.className)
      return null
    }

    renderToString(
      <SysthemeDialog responsive={{ base: "drawer" }}>
        <CaptureDrawerShell
          onCapture={(cls) => {
            drawerClassName = cls
          }}
        />
      </SysthemeDialog>,
    )

    expect(drawerClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(drawerClassName).toContain(token)
    }
    expect(drawerClassName).toContain(
      "motion-reduce:data-ending-style:duration-0",
    )
  })
})
