import { isValidElement, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveSheetDemo } from "../../../registry/base/examples/overlays/responsive-sheet-demo"
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
  type ResponsiveSheetContentProps,
  type ResponsiveSheetFooterProps,
  type ResponsiveSheetProps,
} from "@/components/ui/responsive-sheet"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveSheet SSR and type contracts", () => {
  it("exports all 9 composable parts and resolves default responsive='md' deterministically to right Sheet on SSR", () => {
    const tree = (
      <ResponsiveSheet>
        <ResponsiveSheetTrigger>Open sheet</ResponsiveSheetTrigger>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Filters</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Refine results.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody>Body content</ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <ResponsiveSheetClose>Done</ResponsiveSheetClose>
          </ResponsiveSheetFooter>
        </ResponsiveSheetContent>
      </ResponsiveSheet>
    )

    const firstPass = renderToString(tree)
    const secondPass = renderToString(tree)

    expect(firstPass).toBe(secondPass)
    expect(firstPass).toContain('data-slot="sheet-trigger"')
    expect(firstPass).toContain('data-surface="sheet"')
    expect(firstPass).toContain('data-edge="right"')
    expect(firstPass).toContain("Open sheet")
    expect(firstPass).not.toContain('data-slot="drawer-trigger"')
  })

  it("renders Drawer trigger on SSR when responsive resolves to Drawer at ssrBreakpoint", () => {
    const html = renderToString(
      <ResponsiveSheet
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "right" },
        }}
      >
        <ResponsiveSheetTrigger>Open drawer</ResponsiveSheetTrigger>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Drawer title</ResponsiveSheetTitle>
          </ResponsiveSheetHeader>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open drawer")
    expect(html).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders deterministically on SSR with a detached createResponsiveOverlayHandle", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()

    const html = renderToString(
      <div>
        <ResponsiveSheetTrigger
          handle={handle}
          id="detached-1"
          payload={{ label: "Row 1" }}
        >
          Inspect Row 1
        </ResponsiveSheetTrigger>
        <ResponsiveSheet handle={handle}>
          {({ payload }) => (
            <ResponsiveSheetContent>
              <ResponsiveSheetHeader>
                <ResponsiveSheetTitle>
                  {payload?.label ?? "Details"}
                </ResponsiveSheetTitle>
              </ResponsiveSheetHeader>
            </ResponsiveSheetContent>
          )}
        </ResponsiveSheet>
      </div>,
    )

    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('id="detached-1"')
    expect(html).toContain("Inspect Row 1")
  })

  it("renders the runnable ResponsiveSheetDemo deterministically on SSR", () => {
    const first = renderToString(<ResponsiveSheetDemo />)
    const second = renderToString(<ResponsiveSheetDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-slot="sheet-trigger"')
    expect(first).toContain("Edit Profile")
  })

  it("forwards padUnstructured on ResponsiveSheetContent and supports coarse 44px showCloseButton on ResponsiveSheetFooter across Sheet and Drawer", () => {
    let capturedSheetContent: ReactElement<{
      readonly padUnstructured?: boolean
      readonly innerClassName?: string
    }> | null = null

    function CaptureSheetContent() {
      const element = ResponsiveSheetContent({
        innerClassName: "custom-inner",
        children: <div>Drop-in content</div>,
      })
      if (isValidElement(element)) {
        capturedSheetContent = element as ReactElement<{
          readonly padUnstructured?: boolean
          readonly innerClassName?: string
        }>
      }
      return null
    }

    renderToString(
      <ResponsiveSheet responsive={{ base: "drawer" }}>
        <CaptureSheetContent />
      </ResponsiveSheet>,
    )

    expect(capturedSheetContent).not.toBeNull()
    expect(capturedSheetContent!.props.padUnstructured).toBe(true)
    expect(capturedSheetContent!.props.innerClassName).toBe("custom-inner")

    const sheetFooterHtml = renderToString(
      <ResponsiveSheet responsive={{ base: "sheet" }}>
        <ResponsiveSheetFooter showCloseButton />
      </ResponsiveSheet>,
    )
    expect(sheetFooterHtml).toContain('data-slot="sheet-footer"')
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerFooterHtml = renderToString(
      <ResponsiveSheet responsive={{ base: "drawer" }}>
        <ResponsiveSheetFooter showCloseButton />
      </ResponsiveSheet>,
    )
    expect(drawerFooterHtml).toContain('data-slot="drawer-footer"')
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const footerProps: ResponsiveSheetFooterProps = { showCloseButton: true }
    expect(footerProps.showCloseButton).toBe(true)
  })

  it("enforces 2-way surface union, omits side from Content, and narrows harmonized showCloseButton to sheet | drawer", () => {
    const validResponsive: ResponsiveSheetProps["responsive"] = {
      base: { surface: "drawer", edge: "bottom" },
      md: { surface: "sheet", edge: "left" },
    }
    expect(validResponsive).toBeDefined()

    const invalidSurface: ResponsiveSheetProps["responsive"] = {
      // @ts-expect-error "dialog" is not in the 2-way ResponsiveSheetSurface union
      md: "dialog",
    }
    expect(invalidSurface).toBeDefined()

    const invalidContentProps: ResponsiveSheetContentProps = {
      // @ts-expect-error side is intentionally omitted from ResponsiveSheetContent
      side: "left",
    }
    expect(invalidContentProps).toBeDefined()

    const validShowCloseButtonMap: ResponsiveSheetContentProps = {
      showCloseButton: { sheet: true, drawer: false },
      innerClassName: "gap-2",
    }
    expect(validShowCloseButtonMap.showCloseButton).toEqual({
      sheet: true,
      drawer: false,
    })

    const invalidShowCloseButton: ResponsiveSheetContentProps = {
      // @ts-expect-error "dialog" is not in the 2-way ResponsiveSheetSurface union
      showCloseButton: { dialog: true },
    }
    expect(invalidShowCloseButton).toBeDefined()

    const rootSymmetryProps: ResponsiveSheetProps = {
      actionsRef: { current: null },
      defaultTriggerId: "trigger-1",
      drawerProps: { showSwipeHandle: true, disablePointerDismissal: true },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(rootSymmetryProps.defaultTriggerId).toBe("trigger-1")

    const contentWithCustomCloseIcon: ResponsiveSheetContentProps = {
      showCloseButton: true,
      closeIcon: <span aria-hidden="true">×</span>,
    }
    expect(contentWithCustomCloseIcon.closeIcon).toBeDefined()

    const invalidDrawerProp: ResponsiveSheetProps["drawerProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveSheet root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidDrawerProp).toBeDefined()

    const invalidSheetProp: ResponsiveSheetProps["sheetProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveSheet root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidSheetProp).toBeDefined()
  })
})
