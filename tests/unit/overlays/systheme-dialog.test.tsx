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
  SysthemeDialog,
  SysthemeDialogBody,
  SysthemeDialogClose,
  SysthemeDialogContent,
  SysthemeDialogDescription,
  SysthemeDialogFooter,
  SysthemeDialogHeader,
  SysthemeDialogTitle,
  SysthemeDialogTrigger,
  type SysthemeDialogProps,
} from "@/components/ui/systheme-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("SysthemeDialog SSR & opt-in sheetSurface contract", () => {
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

  it("renders drawer or opt-in sheet trigger deterministically when ssrBreakpoint or responsive map resolves to adapted Surfaces", () => {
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "drawer", md: "sheet-left" }}
      >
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

  it("enforces compile-time SheetSurfaceOptInProps narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidResponsiveProps: SysthemeDialogProps = {
      responsive: { base: "drawer", md: "sheet" },
    }
    // @ts-expect-error sheetProps requires opting into sheetSurface
    const invalidSheetProps: SysthemeDialogProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    const validOptInProps: SysthemeDialogProps = {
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
        <SysthemeDialog>
          <SysthemeDialogTrigger>Open fallback</SysthemeDialogTrigger>
          <SysthemeDialogContent>
            <SysthemeDialogTitle>Fallback</SysthemeDialogTitle>
          </SysthemeDialogContent>
        </SysthemeDialog>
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

  it("resolves detached trigger surface from its own handle rather than a nested parent SysthemeDialog context", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("dialog", null)

    const html = renderToString(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-left", md: "sheet-left" }}
        defaultOpen
      >
        <SysthemeDialogTrigger
          handle={handle}
          id="nested-detached-dialog"
          payload={{ id: "42" }}
        >
          Open detached dialog
        </SysthemeDialogTrigger>
      </SysthemeDialog>,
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-left", md: "sheet-left" }}
        defaultOpen
      >
        <SysthemeDialogTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-drawer"
        >
          Open detached drawer
        </SysthemeDialogTrigger>
      </SysthemeDialog>,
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
      const element = SysthemeDialogContent({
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
      <SysthemeDialog responsive="base" modal={false}>
        <CaptureDialogContent />
      </SysthemeDialog>,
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
      const element = DialogSurfaceContent({
        showCloseButton: false,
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
      "[:where(&:not(:has([data-responsive-overlay-body])))]:overflow-y-auto",
    )
    expect(capturedDefault!.props.className).toContain(
      "[:where(&:not(:has([data-responsive-overlay-body])))]:overscroll-contain",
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet" }}
      >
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
      <SysthemeDialog responsive="base">
        <CaptureDialogSurface />
      </SysthemeDialog>,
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
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet" }}
      >
        <CaptureSheetSurface />
      </SysthemeDialog>,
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
      <SysthemeDialog responsive={{ base: "drawer" }}>
        <CaptureDrawerSurface />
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
      return {
        ...actual,
        DialogSurfaceRoot(props: {
          readonly onOpenChangeComplete?: (open: boolean) => void
          readonly children?: ReactNode
        }) {
          capturedDialogComplete = props.onOpenChangeComplete ?? null
          return props.children ?? null
        },
      }
    })
    vi.doMock("@/components/ui/drawer-surface", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/drawer-surface")>()
      return {
        ...actual,
        DrawerSurfaceRoot(props: {
          readonly onOpenChangeComplete?: (open: boolean) => void
          readonly children?: ReactNode
        }) {
          capturedDrawerComplete = props.onOpenChangeComplete ?? null
          return props.children ?? null
        },
      }
    })

    const container = new FakeEl("div")
    container.ownerDocument = fakeDoc
    const root = createRoot(container as unknown as HTMLElement)
    try {
      const [
        { ResponsiveProvider: ScopedProvider },
        { SysthemeDialog: ScopedDialog },
      ] = await Promise.all([
        import("@/components/ui/responsive-provider"),
        import("@/components/ui/systheme-dialog"),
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
})
