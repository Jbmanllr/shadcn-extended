import { isValidElement, type ReactElement, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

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
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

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
})
