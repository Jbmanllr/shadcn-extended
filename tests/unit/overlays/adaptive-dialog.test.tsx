import { act, isValidElement, type ReactElement, type ReactNode } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  DialogSurfaceContent,
  DialogSurfaceRoot,
} from "@/components/ui/dialog-surface"
import { DrawerSurfaceContent } from "@/components/ui/drawer-surface"
import {
  SheetSurfaceContent,
  sheetSurface,
} from "@/components/ui/sheet-surface"
import {
  AdaptiveDialog,
  AdaptiveDialogBody,
  AdaptiveDialogClose,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
  type AdaptiveDialogProps,
} from "@/components/ui/adaptive-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("AdaptiveDialog SSR & opt-in sheetSurface contract", () => {
  it("renders deterministically on the server at default ssrBreakpoint (md -> dialog)", () => {
    const html = renderToString(
      <AdaptiveDialog>
        <AdaptiveDialogTrigger>Open dialog</AdaptiveDialogTrigger>
        <AdaptiveDialogContent>
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>Edit profile</AdaptiveDialogTitle>
            <AdaptiveDialogDescription>
              Update your account details.
            </AdaptiveDialogDescription>
          </AdaptiveDialogHeader>
          <AdaptiveDialogBody>Body content</AdaptiveDialogBody>
          <AdaptiveDialogFooter>
            <AdaptiveDialogClose>Cancel</AdaptiveDialogClose>
          </AdaptiveDialogFooter>
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).not.toContain("data-edge=")
    expect(html).toContain("Open dialog")
  })

  it("renders drawer or opt-in sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveDialog>
          <AdaptiveDialogTrigger>Open mobile</AdaptiveDialogTrigger>
          <AdaptiveDialogContent>
            <AdaptiveDialogTitle>Mobile drawer</AdaptiveDialogTitle>
          </AdaptiveDialogContent>
        </AdaptiveDialog>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "drawer", md: "sheet-left" }}
      >
        <AdaptiveDialogTrigger>Open panel</AdaptiveDialogTrigger>
        <AdaptiveDialogContent>
          <AdaptiveDialogTitle>Side sheet</AdaptiveDialogTitle>
        </AdaptiveDialogContent>
      </AdaptiveDialog>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
  })

  it("enforces compile-time SheetSurfaceOptInProps narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidResponsiveProps: AdaptiveDialogProps = {
      responsive: { base: "drawer", md: "sheet" },
    }
    // @ts-expect-error sheetProps requires opting into sheetSurface
    const invalidSheetProps: AdaptiveDialogProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    const validOptInProps: AdaptiveDialogProps = {
      sheetSurface,
      responsive: { base: "drawer", md: "sheet-left", lg: "dialog" },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(invalidResponsiveProps).toBeDefined()
    expect(invalidSheetProps).toBeDefined()
    expect(validOptInProps.sheetSurface).toBe(sheetSurface)

    // Runtime fallback guard via ResponsiveProvider defaultResponsive resolving "sheet" without sheetSurface
    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-left" }}
      >
        <AdaptiveDialog>
          <AdaptiveDialogTrigger>Open fallback</AdaptiveDialogTrigger>
          <AdaptiveDialogContent>
            <AdaptiveDialogTitle>Fallback</AdaptiveDialogTitle>
          </AdaptiveDialogContent>
        </AdaptiveDialog>
      </ResponsiveProvider>,
    )

    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).toContain('data-edge="bottom"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders detached handle triggers deterministically on the server without throwing", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()

    const html = renderToString(
      <div>
        <AdaptiveDialogTrigger handle={handle} id="row-1" payload={{ id: "1" }}>
          Edit row 1
        </AdaptiveDialogTrigger>
        <AdaptiveDialog handle={handle}>
          {({ payload }) => (
            <AdaptiveDialogContent>
              <AdaptiveDialogTitle>
                Row {payload?.id ?? "none"}
              </AdaptiveDialogTitle>
            </AdaptiveDialogContent>
          )}
        </AdaptiveDialog>
      </div>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).toContain("Edit row 1")
  })

  it("resolves detached trigger surface from its own handle rather than a nested parent AdaptiveDialog context", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("dialog", null)

    const html = renderToString(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-left", md: "sheet-left" }}
        defaultOpen
      >
        <AdaptiveDialogTrigger
          handle={handle}
          id="nested-detached-dialog"
          payload={{ id: "42" }}
        >
          Open detached dialog
        </AdaptiveDialogTrigger>
      </AdaptiveDialog>,
    )

    expect(html).toContain('data-slot="dialog-trigger"')
    expect(html).toContain('data-surface="dialog"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="left"')

    handle.setActiveSurface("drawer", "top")
    const clientSnapshotHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
      getServerSurfaceSnapshot: () => handle.getSurfaceSnapshot(),
    }
    const drawerHtml = renderToString(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-left", md: "sheet-left" }}
        defaultOpen
      >
        <AdaptiveDialogTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-drawer"
        >
          Open detached drawer
        </AdaptiveDialogTrigger>
      </AdaptiveDialog>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="top"')
  })

  it("emits flex-1 and shrink-0 layout classes on dialog Native Surface Header, Body, and Footer during SSR", () => {
    const html = renderToString(
      <AdaptiveDialog responsive="base">
        <AdaptiveDialogHeader>
          <AdaptiveDialogTitle>Scroll contract</AdaptiveDialogTitle>
        </AdaptiveDialogHeader>
        <AdaptiveDialogBody>Scrollable copy</AdaptiveDialogBody>
        <AdaptiveDialogFooter>Footer actions</AdaptiveDialogFooter>
      </AdaptiveDialog>,
    )

    expect(html).toContain('data-slot="dialog-header"')
    expect(html).toContain('data-slot="adaptive-dialog-body"')
    expect(html).toContain('data-responsive-overlay-body=""')
    expect(html).toContain('data-slot="dialog-footer"')
    expect(html).toContain("shrink-0")
    expect(html).toContain("flex-1")
    expect(html).toContain("overflow-y-auto")
  })

  it("renders custom closeIcon on dialog Native Surface via DialogSurfaceContent with coarse touch target and data-non-modal", () => {
    let capturedDialogContent: ReactElement<{
      readonly modal?: boolean | "trap-focus"
      readonly closeIcon?: ReactNode
      readonly showCloseButton?: boolean
    }> | null = null

    function CaptureDialogContent() {
      const element = AdaptiveDialogContent({
        closeIcon: <span data-custom-x="">X</span>,
        children: <span>Dialog body</span>,
      })
      if (isValidElement(element)) {
        capturedDialogContent = element as ReactElement<{
          readonly modal?: boolean | "trap-focus"
          readonly closeIcon?: ReactNode
          readonly showCloseButton?: boolean
        }>
      }
      return null
    }

    renderToString(
      <AdaptiveDialog responsive="base" modal={false}>
        <CaptureDialogContent />
      </AdaptiveDialog>,
    )

    expect(capturedDialogContent).not.toBeNull()
    expect(capturedDialogContent!.type).toBe(DialogSurfaceContent)
    expect(capturedDialogContent!.props.modal).toBe(false)
    expect(capturedDialogContent!.props.showCloseButton).toBe(true)
    expect(isValidElement(capturedDialogContent!.props.closeIcon)).toBe(true)

    let capturedInnerDialogContent: ReactElement<{
      readonly "data-non-modal"?: string
      readonly children?: ReactNode
    }> | null = null

    function CaptureSurfaceContent() {
      const element = DialogSurfaceContent({
        modal: false,
        showCloseButton: true,
        closeIcon: <span data-custom-x="">X</span>,
        children: <span>Dialog body</span>,
      })
      if (isValidElement(element)) {
        capturedInnerDialogContent = element as ReactElement<{
          readonly "data-non-modal"?: string
          readonly children?: ReactNode
        }>
      }
      return null
    }

    renderToString(
      <DialogSurfaceRoot open modal={false}>
        <CaptureSurfaceContent />
      </DialogSurfaceRoot>,
    )

    expect(capturedInnerDialogContent).not.toBeNull()
    expect(capturedInnerDialogContent!.props["data-non-modal"]).toBe("")
    const closeHtml = renderToString(
      <DialogSurfaceRoot open>
        {
          (
            capturedInnerDialogContent!.props.children as readonly ReactNode[]
          )[1]
        }
      </DialogSurfaceRoot>,
    )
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
      const element = DialogSurfaceContent({
        showCloseButton: true,
        children: (
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>Long dialog title</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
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
      const element = DialogSurfaceContent({
        showCloseButton: false,
        children: (
          <AdaptiveDialogHeader>
            <AdaptiveDialogTitle>No close dialog</AdaptiveDialogTitle>
          </AdaptiveDialogHeader>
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
      <AdaptiveDialog responsive="base">
        <CaptureDefault />
        <CaptureNoClose />
      </AdaptiveDialog>,
    )

    expect(capturedDefault).not.toBeNull()
    expect(capturedDefault!.props.className).toContain(
      "[:where(&:not(:has([data-responsive-overlay-body])))]:overflow-y-auto",
    )
    expect(capturedDefault!.props.className).toContain(
      "[:where(&:not(:has([data-responsive-overlay-body])))]:overscroll-contain",
    )

    const defaultChildren = capturedDefault!.props
      .children as readonly ReactNode[]
    const defaultHeaderHtml = renderToString(
      <AdaptiveDialog responsive="base">{defaultChildren[0]}</AdaptiveDialog>,
    )
    expect(defaultHeaderHtml).toContain('data-slot="dialog-header"')
    expect(defaultHeaderHtml).toContain('data-has-close=""')
    expect(defaultHeaderHtml).toContain("pe-12")

    const noCloseChildren = capturedNoClose!.props
      .children as readonly ReactNode[]
    const noCloseHeaderHtml = renderToString(
      <AdaptiveDialog responsive="base">{noCloseChildren[0]}</AdaptiveDialog>,
    )
    expect(noCloseHeaderHtml).toContain('data-slot="dialog-header"')
    expect(noCloseHeaderHtml).not.toContain("data-has-close")
    expect(noCloseHeaderHtml).not.toContain("pe-12")
  })

  it("renders coarse-pointer 44px touch-target classes on AdaptiveDialogFooter showCloseButton across all 3 Surfaces", () => {
    const dialogHtml = renderToString(
      <AdaptiveDialog responsive="base">
        <AdaptiveDialogFooter showCloseButton />
      </AdaptiveDialog>,
    )
    expect(dialogHtml).toContain('data-slot="dialog-footer"')
    expect(dialogHtml).toContain("any-pointer-coarse:min-h-11")
    expect(dialogHtml).toContain("any-pointer-coarse:min-w-11")

    const sheetHtml = renderToString(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet" }}
      >
        <AdaptiveDialogFooter showCloseButton />
      </AdaptiveDialog>,
    )
    expect(sheetHtml).toContain('data-slot="sheet-footer"')
    expect(sheetHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerHtml = renderToString(
      <AdaptiveDialog responsive={{ base: "drawer" }}>
        <AdaptiveDialogFooter showCloseButton />
      </AdaptiveDialog>,
    )
    expect(drawerHtml).toContain('data-slot="drawer-footer"')
    expect(drawerHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerHtml).toContain("any-pointer-coarse:min-w-11")
  })

  it("applies Tailwind v4-safe motion-reduce data-open/data-closed animation suppression on dialog, sheet, and drawer surfaces (neon:F6)", () => {
    const requiredTokens = [
      "motion-reduce:animate-none",
      "motion-reduce:data-open:animate-none",
      "motion-reduce:data-closed:animate-none",
      "motion-reduce:transition-none",
      "motion-reduce:duration-0",
    ] as const

    let dialogClassName: string | undefined
    function CaptureDialogSurface() {
      const element = DialogSurfaceContent({
        children: <span>Dialog body</span>,
      }) as ReactElement<{ readonly className?: string }>
      dialogClassName = element.props.className
      return null
    }
    renderToString(
      <AdaptiveDialog responsive="base">
        <CaptureDialogSurface />
      </AdaptiveDialog>,
    )
    expect(dialogClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(dialogClassName).toContain(token)
    }

    let sheetClassName: string | undefined
    function CaptureSheetSurface() {
      const element = SheetSurfaceContent({
        edge: "right",
        children: <span>Sheet body</span>,
      }) as ReactElement<{ readonly className?: string }>
      sheetClassName = element.props.className
      return null
    }
    renderToString(
      <AdaptiveDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet" }}
      >
        <CaptureSheetSurface />
      </AdaptiveDialog>,
    )
    expect(sheetClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(sheetClassName).toContain(token)
    }

    let drawerClassName: string | undefined
    function CaptureDrawerSurface() {
      const element = DrawerSurfaceContent({
        edge: "bottom",
        children: <span>Drawer body</span>,
      }) as ReactElement<{
        readonly children?: ReactElement<{ readonly className?: string }>
      }>
      drawerClassName = element.props.children?.props.className
      return null
    }
    renderToString(
      <AdaptiveDialog responsive={{ base: "drawer" }}>
        <CaptureDrawerSurface />
      </AdaptiveDialog>,
    )
    expect(drawerClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(drawerClassName).toContain(token)
    }
    expect(drawerClassName).toContain(
      "motion-reduce:data-ending-style:duration-0",
    )
  })

  it("routes native Dialog onOpenChangeComplete through generation-guarded completion tracking with zero duplicate open callbacks and single exit completion across mid-exit Surface Swaps", async () => {
    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    let capturedDialogComplete: ((open: boolean) => void) | null = null
    let capturedDrawerComplete: ((open: boolean) => void) | null = null

    class FakeEl {
      readonly nodeType: number
      readonly tagName: string
      readonly childNodes: FakeEl[] = []
      parentNode: FakeEl | null = null
      nodeValue: string | null = null
      constructor(tag: string, nodeType = 1) {
        this.tagName = tag.toUpperCase()
        this.nodeType = nodeType
      }
      appendChild(child: FakeEl) {
        child.parentNode = this
        this.childNodes.push(child)
        return child
      }
      insertBefore(child: FakeEl, refNode: FakeEl | null) {
        child.parentNode = this
        const idx = refNode ? this.childNodes.indexOf(refNode) : -1
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child)
        } else {
          this.childNodes.push(child)
        }
        return child
      }
      removeChild(child: FakeEl) {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) this.childNodes.splice(idx, 1)
        child.parentNode = null
        return child
      }
      setAttribute() {}
      removeAttribute() {}
      addEventListener() {}
      removeEventListener() {}
      get firstChild() {
        return this.childNodes[0] ?? null
      }
      ownerDocument: unknown = null
    }

    const fakeDoc = {
      nodeType: 9,
      createElement: (tag: string) => {
        const el = new FakeEl(tag, 1)
        el.ownerDocument = fakeDoc
        return el
      },
      createElementNS: (_ns: string, tag: string) => {
        const el = new FakeEl(tag, 1)
        el.ownerDocument = fakeDoc
        return el
      },
      createTextNode: (text: string) => {
        const node = new FakeEl("#text", 3)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeEl("#comment", 8)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }

    let matchesMd = true
    const mqlListeners = new Set<
      (event: { readonly matches: boolean }) => void
    >()
    const fakeWin = {
      document: fakeDoc,
      Node: FakeEl,
      Element: FakeEl,
      HTMLElement: FakeEl,
      HTMLIFrameElement: class {},
      matchMedia: (query: string) => ({
        get matches() {
          return matchesMd
        },
        media: query,
        addEventListener: (
          _type: string,
          listener: (event: { readonly matches: boolean }) => void,
        ) => {
          mqlListeners.add(listener)
        },
        removeEventListener: (
          _type: string,
          listener: (event: { readonly matches: boolean }) => void,
        ) => {
          mqlListeners.delete(listener)
        },
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    const setViewportMd = (next: boolean) => {
      matchesMd = next
      for (const listener of [...mqlListeners]) {
        listener({ matches: next })
      }
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("Node", FakeEl)
    vi.stubGlobal("Element", FakeEl)
    vi.stubGlobal("HTMLElement", FakeEl)
    vi.resetModules()
    vi.doMock("@/components/ui/dialog-surface", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/dialog-surface")>()
      function MockDialogSurfaceRoot(props: {
        readonly onOpenChangeComplete?: (open: boolean) => void
        readonly children?: ReactNode
      }) {
        capturedDialogComplete = props.onOpenChangeComplete ?? null
        return props.children ?? null
      }
      return {
        ...actual,
        DialogSurfaceRoot: MockDialogSurfaceRoot,
        dialogSurface: {
          ...actual.dialogSurface,
          Root: MockDialogSurfaceRoot,
        },
      }
    })
    vi.doMock("@/components/ui/drawer-surface", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/drawer-surface")>()
      function MockDrawerSurfaceRoot(props: {
        readonly onOpenChangeComplete?: (open: boolean) => void
        readonly children?: ReactNode
      }) {
        capturedDrawerComplete = props.onOpenChangeComplete ?? null
        return props.children ?? null
      }
      return {
        ...actual,
        DrawerSurfaceRoot: MockDrawerSurfaceRoot,
        drawerSurface: {
          ...actual.drawerSurface,
          Root: MockDrawerSurfaceRoot,
        },
      }
    })

    const container = new FakeEl("div")
    container.ownerDocument = fakeDoc
    const root = createRoot(container as unknown as HTMLElement)
    try {
      const [
        { ResponsiveProvider: ScopedProvider },
        { AdaptiveDialog: ScopedDialog },
      ] = await Promise.all([
        import("@/components/ui/responsive-provider"),
        import("@/components/ui/adaptive-dialog"),
      ])

      const onComplete = vi.fn()

      // 1. Open on native Dialog and complete open
      await act(async () => {
        root.render(
          <ScopedProvider ssrBreakpoint="md">
            <ScopedDialog
              open
              responsive={{ base: "drawer", md: "dialog" }}
              onOpenChangeComplete={onComplete}
            >
              <span>Body</span>
            </ScopedDialog>
          </ScopedProvider>,
        )
      })
      expect(capturedDialogComplete).toBeTypeOf("function")
      await act(async () => {
        capturedDialogComplete!(true)
      })
      expect(onComplete).toHaveBeenCalledTimes(1)
      expect(onComplete).toHaveBeenLastCalledWith(true)

      // 2. Live swap Dialog -> Drawer while open: arriving Drawer open-complete must NOT duplicate `true`
      await act(async () => {
        setViewportMd(false)
      })
      expect(capturedDrawerComplete).toBeTypeOf("function")
      await act(async () => {
        capturedDrawerComplete!(true)
      })
      expect(onComplete).toHaveBeenCalledTimes(1)

      // 3. Begin closing on Drawer, then swap back to Dialog mid-exit before close completes
      await act(async () => {
        root.render(
          <ScopedProvider ssrBreakpoint="md">
            <ScopedDialog
              open={false}
              responsive={{ base: "drawer", md: "dialog" }}
              onOpenChangeComplete={onComplete}
            >
              <span>Body</span>
            </ScopedDialog>
          </ScopedProvider>,
        )
      })
      const staleDrawerComplete = capturedDrawerComplete!
      await act(async () => {
        setViewportMd(true)
      })
      // Mid-exit swap synthesizes exactly one `false` completion; stale callback is ignored
      await act(async () => {
        staleDrawerComplete(false)
        capturedDialogComplete!(false)
      })
      expect(onComplete).toHaveBeenCalledTimes(2)
      expect(onComplete).toHaveBeenNthCalledWith(2, false)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.doUnmock("@/components/ui/dialog-surface")
      vi.doUnmock("@/components/ui/drawer-surface")
      vi.resetModules()
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })

  it("picks up sheetSurface reactively when a detached AdaptiveDialogTrigger renders before AdaptiveDialog", async () => {
    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    let triggerRenderedAsSheet = false
    let rootRenderedAsSheet = false
    let capturedRootHandle: unknown = null
    let capturedTriggerHandle: unknown = null
    let capturedTriggerEdge: string | undefined
    let capturedRootOpen = false

    class FakeEl {
      readonly nodeType: number
      readonly tagName: string
      readonly nodeName: string
      readonly attributes = new Map<string, string>()
      readonly children: FakeEl[] = []
      parentNode: FakeEl | null = null
      ownerDocument: unknown = null
      nodeValue: string | null = null
      constructor(tag: string, nodeType = 1) {
        this.nodeType = nodeType
        this.tagName = tag.toUpperCase()
        this.nodeName = this.tagName
      }
      get firstChild() {
        return this.children[0] ?? null
      }
      get lastChild() {
        return this.children[this.children.length - 1] ?? null
      }
      get nextSibling(): FakeEl | null {
        if (!this.parentNode) return null
        const idx = this.parentNode.children.indexOf(this)
        return idx >= 0 ? (this.parentNode.children[idx + 1] ?? null) : null
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      appendChild(child: FakeEl) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        this.children.push(child)
        return child
      }
      insertBefore(child: FakeEl, refNode: FakeEl | null) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        const idx = refNode ? this.children.indexOf(refNode) : -1
        if (idx === -1) this.children.push(child)
        else this.children.splice(idx, 0, child)
        return child
      }
      removeChild(child: FakeEl) {
        const idx = this.children.indexOf(child)
        if (idx !== -1) {
          this.children.splice(idx, 1)
          child.parentNode = null
        }
        return child
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const fakeDoc = {
      nodeType: 9,
      documentElement: new FakeEl("html"),
      body: new FakeEl("body"),
      createElement: (tag: string) => {
        const el = new FakeEl(tag, 1)
        el.ownerDocument = fakeDoc
        return el
      },
      createTextNode: (text: string) => {
        const node = new FakeEl("#text", 3)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeEl("#comment", 8)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeEl,
      Element: FakeEl,
      HTMLElement: FakeEl,
      HTMLIFrameElement: class {},
      matchMedia: (query: string) => ({
        matches: true,
        media: query,
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("Node", FakeEl)
    vi.stubGlobal("Element", FakeEl)
    vi.stubGlobal("HTMLElement", FakeEl)

    const fakeSheetSurface = {
      ...sheetSurface,
      Root(props: {
        readonly open?: boolean
        readonly handle?: unknown
        readonly children?: ReactNode
      }) {
        rootRenderedAsSheet = true
        capturedRootHandle = props.handle ?? null
        capturedRootOpen = Boolean(props.open)
        return (
          <div data-mock-sheet-root="" data-open={String(Boolean(props.open))}>
            {props.children}
          </div>
        )
      },
      Trigger(props: {
        readonly edge?: string
        readonly handle?: unknown
        readonly children?: ReactNode
      }) {
        triggerRenderedAsSheet = true
        capturedTriggerHandle = props.handle ?? null
        capturedTriggerEdge = props.edge
        return (
          <button
            type="button"
            data-slot="sheet-trigger"
            data-surface="sheet"
            data-edge={props.edge}
          >
            {props.children}
          </button>
        )
      },
    }

    const container = new FakeEl("div")
    container.ownerDocument = fakeDoc
    const root = createRoot(container as unknown as HTMLElement)
    const handle = createAdaptiveOverlayHandle<{ readonly item: string }>()

    try {
      await act(async () => {
        root.render(
          <ResponsiveProvider ssrBreakpoint="md">
            <AdaptiveDialogTrigger
              handle={handle}
              id="detached-sheet-trigger"
              payload={{ item: "Alpha" }}
            >
              Open Sheet
            </AdaptiveDialogTrigger>
            <AdaptiveDialog
              handle={handle}
              sheetSurface={fakeSheetSurface}
              responsive={{ base: "drawer", md: "sheet-right" }}
            >
              <span>Sheet Content</span>
            </AdaptiveDialog>
          </ResponsiveProvider>,
        )
      })

      expect(rootRenderedAsSheet).toBe(true)
      expect(triggerRenderedAsSheet).toBe(true)
      expect(capturedTriggerEdge).toBe("right")
      expect(capturedRootHandle).not.toBeNull()
      expect(capturedTriggerHandle).toBe(capturedRootHandle)
      expect(capturedRootOpen).toBe(false)

      await act(async () => {
        handle.open("detached-sheet-trigger")
      })
      expect(capturedRootOpen).toBe(true)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })

  it("keeps onOutsideDismissOpenChange referentially stable across parent re-renders", async () => {
    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const observedOutsideHandlers: Array<unknown> = []

    class FakeEl {
      readonly nodeType: number
      readonly tagName: string
      readonly nodeName: string
      readonly attributes = new Map<string, string>()
      readonly children: FakeEl[] = []
      parentNode: FakeEl | null = null
      ownerDocument: unknown = null
      nodeValue: string | null = null
      constructor(tag: string, nodeType = 1) {
        this.nodeType = nodeType
        this.tagName = tag.toUpperCase()
        this.nodeName = this.tagName
      }
      get firstChild() {
        return this.children[0] ?? null
      }
      get lastChild() {
        return this.children[this.children.length - 1] ?? null
      }
      get nextSibling(): FakeEl | null {
        if (!this.parentNode) return null
        const idx = this.parentNode.children.indexOf(this)
        return idx >= 0 ? (this.parentNode.children[idx + 1] ?? null) : null
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      appendChild(child: FakeEl) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        this.children.push(child)
        return child
      }
      insertBefore(child: FakeEl, refNode: FakeEl | null) {
        if (child.parentNode) child.parentNode.removeChild(child)
        child.parentNode = this
        const idx = refNode ? this.children.indexOf(refNode) : -1
        if (idx === -1) this.children.push(child)
        else this.children.splice(idx, 0, child)
        return child
      }
      removeChild(child: FakeEl) {
        const idx = this.children.indexOf(child)
        if (idx !== -1) {
          this.children.splice(idx, 1)
          child.parentNode = null
        }
        return child
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const fakeDoc = {
      nodeType: 9,
      documentElement: new FakeEl("html"),
      body: new FakeEl("body"),
      createElement: (tag: string) => {
        const el = new FakeEl(tag, 1)
        el.ownerDocument = fakeDoc
        return el
      },
      createTextNode: (text: string) => {
        const node = new FakeEl("#text", 3)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeEl("#comment", 8)
        node.ownerDocument = fakeDoc
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeEl,
      Element: FakeEl,
      HTMLElement: FakeEl,
      HTMLIFrameElement: class {},
      matchMedia: (query: string) => ({
        matches: true,
        media: query,
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("Node", FakeEl)
    vi.stubGlobal("Element", FakeEl)
    vi.stubGlobal("HTMLElement", FakeEl)

    vi.resetModules()
    vi.doMock("@/components/ui/dialog-surface", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/dialog-surface")>()
      const MockDialogSurfaceRoot = (props: {
        readonly children?: ReactNode
      }) => <div>{props.children}</div>
      function MockDialogSurfaceContent(props: {
        readonly onOutsideDismissOpenChange?: unknown
        readonly children?: ReactNode
      }) {
        observedOutsideHandlers.push(props.onOutsideDismissOpenChange)
        return <div>{props.children}</div>
      }
      return {
        ...actual,
        DialogSurfaceRoot: MockDialogSurfaceRoot,
        DialogSurfaceContent: MockDialogSurfaceContent,
        dialogSurface: {
          ...actual.dialogSurface,
          Root: MockDialogSurfaceRoot,
          Content: MockDialogSurfaceContent,
        },
      }
    })

    const container = new FakeEl("div")
    container.ownerDocument = fakeDoc
    const root = createRoot(container as unknown as HTMLElement)
    try {
      const [
        { ResponsiveProvider: ScopedProvider },
        { AdaptiveDialog: ScopedDialog, AdaptiveDialogContent: ScopedContent },
      ] = await Promise.all([
        import("@/components/ui/responsive-provider"),
        import("@/components/ui/adaptive-dialog"),
      ])

      const responsive = { base: "drawer", md: "dialog" } as const
      await act(async () => {
        root.render(
          <ScopedProvider ssrBreakpoint="md">
            <ScopedDialog open modal="trap-focus" responsive={responsive}>
              <ScopedContent>Render 1</ScopedContent>
            </ScopedDialog>
          </ScopedProvider>,
        )
      })
      await act(async () => {
        root.render(
          <ScopedProvider ssrBreakpoint="md">
            <ScopedDialog open modal="trap-focus" responsive={responsive}>
              <ScopedContent>Render 2</ScopedContent>
            </ScopedDialog>
          </ScopedProvider>,
        )
      })

      expect(observedOutsideHandlers).toHaveLength(2)
      expect(observedOutsideHandlers[0]).toBeTypeOf("function")
      expect(observedOutsideHandlers[1]).toBe(observedOutsideHandlers[0])
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.doUnmock("@/components/ui/dialog-surface")
      vi.resetModules()
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })
})
