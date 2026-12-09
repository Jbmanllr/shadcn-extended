import { isValidElement, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SysthemeSheetDemo } from "../../../registry/shadcn/examples/overlays/systheme-sheet-demo"
import {
  SysthemeSheet,
  SysthemeSheetBody,
  SysthemeSheetClose,
  SysthemeSheetContent,
  SysthemeSheetDescription,
  SysthemeSheetFooter,
  SysthemeSheetHeader,
  SysthemeSheetTitle,
  SysthemeSheetTrigger,
  type SysthemeSheetContentProps,
  type SysthemeSheetFooterProps,
  type SysthemeSheetProps,
} from "@/components/ui/systheme-sheet"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("SysthemeSheet SSR and type contracts", () => {
  it("exports all 9 composable parts and resolves default responsive='md' deterministically to right Sheet on SSR", () => {
    const tree = (
      <SysthemeSheet>
        <SysthemeSheetTrigger>Open sheet</SysthemeSheetTrigger>
        <SysthemeSheetContent>
          <SysthemeSheetHeader>
            <SysthemeSheetTitle>Filters</SysthemeSheetTitle>
            <SysthemeSheetDescription>Refine results.</SysthemeSheetDescription>
          </SysthemeSheetHeader>
          <SysthemeSheetBody>Body content</SysthemeSheetBody>
          <SysthemeSheetFooter>
            <SysthemeSheetClose>Done</SysthemeSheetClose>
          </SysthemeSheetFooter>
        </SysthemeSheetContent>
      </SysthemeSheet>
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
      <SysthemeSheet
        responsive={{
          base: "drawer-bottom",
          md: "drawer-right",
        }}
      >
        <SysthemeSheetTrigger>Open drawer</SysthemeSheetTrigger>
        <SysthemeSheetContent>
          <SysthemeSheetHeader>
            <SysthemeSheetTitle>Drawer title</SysthemeSheetTitle>
          </SysthemeSheetHeader>
        </SysthemeSheetContent>
      </SysthemeSheet>,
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
        <SysthemeSheetTrigger
          handle={handle}
          id="detached-1"
          payload={{ label: "Row 1" }}
        >
          Inspect Row 1
        </SysthemeSheetTrigger>
        <SysthemeSheet handle={handle}>
          {({ payload }) => (
            <SysthemeSheetContent>
              <SysthemeSheetHeader>
                <SysthemeSheetTitle>
                  {payload?.label ?? "Details"}
                </SysthemeSheetTitle>
              </SysthemeSheetHeader>
            </SysthemeSheetContent>
          )}
        </SysthemeSheet>
      </div>,
    )

    expect(html).toContain('data-slot="sheet-trigger"')
    expect(html).toContain('id="detached-1"')
    expect(html).toContain("Inspect Row 1")
  })

  it("renders the runnable SysthemeSheetDemo deterministically on SSR", () => {
    const first = renderToString(<SysthemeSheetDemo />)
    const second = renderToString(<SysthemeSheetDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-slot="sheet-trigger"')
    expect(first).toContain("Edit Profile")
  })

  it("forwards padUnstructured on SysthemeSheetContent and supports coarse 44px showCloseButton on SysthemeSheetFooter across Sheet and Drawer", () => {
    let capturedSheetContent: ReactElement<{
      readonly padUnstructured?: boolean
      readonly innerClassName?: string
    }> | null = null

    function CaptureSheetContent() {
      const element = SysthemeSheetContent({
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
      <SysthemeSheet responsive={{ base: "drawer" }}>
        <CaptureSheetContent />
      </SysthemeSheet>,
    )

    expect(capturedSheetContent).not.toBeNull()
    expect(capturedSheetContent!.props.padUnstructured).toBe(true)
    expect(capturedSheetContent!.props.innerClassName).toBe("custom-inner")

    const sheetFooterHtml = renderToString(
      <SysthemeSheet responsive={{ base: "sheet" }}>
        <SysthemeSheetFooter showCloseButton />
      </SysthemeSheet>,
    )
    expect(sheetFooterHtml).toContain('data-slot="sheet-footer"')
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerFooterHtml = renderToString(
      <SysthemeSheet responsive={{ base: "drawer" }}>
        <SysthemeSheetFooter showCloseButton />
      </SysthemeSheet>,
    )
    expect(drawerFooterHtml).toContain('data-slot="drawer-footer"')
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const footerProps: SysthemeSheetFooterProps = { showCloseButton: true }
    expect(footerProps.showCloseButton).toBe(true)
  })

  it("enforces 2-way surface union, omits side from Content, and narrows harmonized showCloseButton to sheet | drawer", () => {
    const validResponsive: SysthemeSheetProps["responsive"] = {
      base: "drawer-bottom",
      md: "sheet-left",
    }
    expect(validResponsive).toBeDefined()

    const invalidSurface: SysthemeSheetProps["responsive"] = {
      // @ts-expect-error "dialog" is not in the 2-way SysthemeSheetSurface union
      md: "dialog",
    }
    expect(invalidSurface).toBeDefined()

    const invalidContentProps: SysthemeSheetContentProps = {
      // @ts-expect-error side is intentionally omitted from SysthemeSheetContent
      side: "left",
    }
    expect(invalidContentProps).toBeDefined()

    const validShowCloseButtonMap: SysthemeSheetContentProps = {
      showCloseButton: { sheet: true, drawer: false },
      innerClassName: "gap-2",
    }
    expect(validShowCloseButtonMap.showCloseButton).toEqual({
      sheet: true,
      drawer: false,
    })

    const invalidShowCloseButton: SysthemeSheetContentProps = {
      // @ts-expect-error "dialog" is not in the 2-way SysthemeSheetSurface union
      showCloseButton: { dialog: true },
    }
    expect(invalidShowCloseButton).toBeDefined()

    const rootSymmetryProps: SysthemeSheetProps = {
      actionsRef: { current: null },
      defaultTriggerId: "trigger-1",
      drawerProps: { showSwipeHandle: true, disablePointerDismissal: true },
      sheetProps: { disablePointerDismissal: true },
    }
    expect(rootSymmetryProps.defaultTriggerId).toBe("trigger-1")

    const contentWithCustomCloseIcon: SysthemeSheetContentProps = {
      showCloseButton: true,
      closeIcon: <span aria-hidden="true">×</span>,
    }
    expect(contentWithCustomCloseIcon.closeIcon).toBeDefined()

    const invalidDrawerProp: SysthemeSheetProps["drawerProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on SysthemeSheet root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidDrawerProp).toBeDefined()

    const invalidSheetProp: SysthemeSheetProps["sheetProps"] = {
      // @ts-expect-error onOpenChangeComplete belongs on SysthemeSheet root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    expect(invalidSheetProp).toBeDefined()
  })
})
