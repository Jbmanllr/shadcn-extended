import { isValidElement, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { AdaptiveSheetDemo } from "../../../registry/shadcn/examples/overlays/adaptive-sheet-demo"
import {
  AdaptiveSheet,
  AdaptiveSheetBody,
  AdaptiveSheetClose,
  AdaptiveSheetContent,
  AdaptiveSheetDescription,
  AdaptiveSheetFooter,
  AdaptiveSheetHeader,
  AdaptiveSheetTitle,
  AdaptiveSheetTrigger,
  type AdaptiveSheetContentProps,
  type AdaptiveSheetFooterProps,
  type AdaptiveSheetProps,
} from "@/components/ui/adaptive-sheet"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("AdaptiveSheet SSR and type contracts", () => {
  it("exports all 9 composable parts and resolves default responsive='md' deterministically to right Sheet on SSR", () => {
    const tree = (
      <AdaptiveSheet>
        <AdaptiveSheetTrigger>Open sheet</AdaptiveSheetTrigger>
        <AdaptiveSheetContent>
          <AdaptiveSheetHeader>
            <AdaptiveSheetTitle>Filters</AdaptiveSheetTitle>
            <AdaptiveSheetDescription>Refine results.</AdaptiveSheetDescription>
          </AdaptiveSheetHeader>
          <AdaptiveSheetBody>Body content</AdaptiveSheetBody>
          <AdaptiveSheetFooter>
            <AdaptiveSheetClose>Done</AdaptiveSheetClose>
          </AdaptiveSheetFooter>
        </AdaptiveSheetContent>
      </AdaptiveSheet>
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
      <AdaptiveSheet
        responsive={{
          base: "drawer-bottom",
          md: "drawer-right",
        }}
      >
        <AdaptiveSheetTrigger>Open drawer</AdaptiveSheetTrigger>
        <AdaptiveSheetContent>
          <AdaptiveSheetHeader>
            <AdaptiveSheetTitle>Drawer title</AdaptiveSheetTitle>
          </AdaptiveSheetHeader>
        </AdaptiveSheetContent>
      </AdaptiveSheet>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="right"')
    expect(html).toContain("Open drawer")
    expect(html).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders deterministically on SSR with a detached createAdaptiveOverlayHandle", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()

    const html = renderToString(
      <div>
        <AdaptiveSheetTrigger
          handle={handle}
          id="detached-1"
          payload={{ label: "Row 1" }}
        >
          Inspect Row 1
        </AdaptiveSheetTrigger>
        <AdaptiveSheet handle={handle}>
          {({ payload }) => (
            <AdaptiveSheetContent>
              <AdaptiveSheetHeader>
                <AdaptiveSheetTitle>
                  {payload?.label ?? "Details"}
                </AdaptiveSheetTitle>
              </AdaptiveSheetHeader>
            </AdaptiveSheetContent>
          )}
        </AdaptiveSheet>
      </div>,
    )

    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('id="detached-1"')
    expect(html).toContain("Inspect Row 1")
  })

  it("renders the runnable AdaptiveSheetDemo deterministically on SSR", () => {
    const first = renderToString(<AdaptiveSheetDemo />)
    const second = renderToString(<AdaptiveSheetDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-slot="sheet-trigger"')
    expect(first).toContain("Edit Profile")
  })

  it("forwards padUnstructured on AdaptiveSheetContent and supports coarse 44px showCloseButton on AdaptiveSheetFooter across Sheet and Drawer", () => {
    let capturedSheetContent: ReactElement<{
      readonly padUnstructured?: boolean
      readonly innerClassName?: string
    }> | null = null

    function CaptureSheetContent() {
      const element = AdaptiveSheetContent({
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
      <AdaptiveSheet responsive={{ base: "drawer" }}>
        <CaptureSheetContent />
      </AdaptiveSheet>,
    )

    expect(capturedSheetContent).not.toBeNull()
    expect(capturedSheetContent!.props.padUnstructured).toBe(true)
    expect(capturedSheetContent!.props.innerClassName).toBe("custom-inner")

    const sheetFooterHtml = renderToString(
      <AdaptiveSheet responsive={{ base: "sheet" }}>
        <AdaptiveSheetFooter showCloseButton />
      </AdaptiveSheet>,
    )
    expect(sheetFooterHtml).toContain('data-slot="sheet-footer"')
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerFooterHtml = renderToString(
      <AdaptiveSheet responsive={{ base: "drawer" }}>
        <AdaptiveSheetFooter showCloseButton />
      </AdaptiveSheet>,
    )
    expect(drawerFooterHtml).toContain('data-slot="drawer-footer"')
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const footerProps: AdaptiveSheetFooterProps = { showCloseButton: true }
    expect(footerProps.showCloseButton).toBe(true)
  })

  it("enforces 2-way surface union, omits side from Content, and narrows harmonized showCloseButton to sheet | drawer", () => {
    const validResponsive: AdaptiveSheetProps["responsive"] = {
      base: "drawer-bottom",
      md: "sheet-left",
    }
    expect(validResponsive).toBeDefined()

    const invalidSurface: AdaptiveSheetProps["responsive"] = {
      // @ts-expect-error "dialog" is not in the 2-way AdaptiveSheetSurface union
      md: "dialog",
    }
    expect(invalidSurface).toBeDefined()

    const invalidContentProps: AdaptiveSheetContentProps = {
      // @ts-expect-error side is intentionally omitted from AdaptiveSheetContent
      side: "left",
    }
    expect(invalidContentProps).toBeDefined()

    const validShowCloseButtonMap: AdaptiveSheetContentProps = {
      showCloseButton: { sheet: true, drawer: false },
      innerClassName: "gap-2",
    }
    expect(validShowCloseButtonMap.showCloseButton).toEqual({
      sheet: true,
      drawer: false,
    })

    const invalidShowCloseButton: AdaptiveSheetContentProps = {
      // @ts-expect-error "dialog" is not in the 2-way AdaptiveSheetSurface union
      showCloseButton: { dialog: true },
    }
    expect(invalidShowCloseButton).toBeDefined()

    const rootSymmetryProps: AdaptiveSheetProps = {
      actionsRef: { current: null },
      defaultTriggerId: "trigger-1",
      drawerProps: { showSwipeHandle: true, disablePointerDismissal: true },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(rootSymmetryProps.defaultTriggerId).toBe("trigger-1")

    const contentWithCustomCloseIcon: AdaptiveSheetContentProps = {
      showCloseButton: true,
      closeIcon: <span aria-hidden="true">×</span>,
    }
    expect(contentWithCustomCloseIcon.closeIcon).toBeDefined()

    const invalidDrawerProp: AdaptiveSheetProps["drawerProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on AdaptiveSheet root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidDrawerProp).toBeDefined()

    const invalidSheetProp: AdaptiveSheetProps["sheetProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on AdaptiveSheet root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidSheetProp).toBeDefined()
  })
})
