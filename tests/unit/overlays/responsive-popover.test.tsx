import { isValidElement, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import {
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverFooter,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverContentProps,
  type ResponsivePopoverFooterProps,
  type ResponsivePopoverProps,
} from "@/components/ui/responsive-popover"
import { useResponsiveOverlay } from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsivePopover default modal contract", () => {
  it("defaults popover to non-modal and Drawer/Sheet to modal", () => {
    function readDefaultModal(ssrBreakpoint: "base" | "sm" | "md") {
      let observed: unknown
      function ModalProbe() {
        observed = useResponsiveOverlay().state.modal
        return null
      }
      renderToString(
        <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
          <ResponsivePopover
            responsive={{ base: "drawer", sm: "sheet", md: "popover" }}
          >
            <ModalProbe />
          </ResponsivePopover>
        </ResponsiveProvider>,
      )
      return observed
    }

    expect(readDefaultModal("md")).toBe(false)
    expect(readDefaultModal("base")).toBe(true)
    expect(readDefaultModal("sm")).toBe(true)
  })
})

describe("ResponsivePopover SSR", () => {
  it("renders deterministically on the server as popover at default ssrBreakpoint (md)", () => {
    const html = renderToString(
      <ResponsivePopover>
        <ResponsivePopoverTrigger render={<Button variant="outline" />}>
          Open filters
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent side="bottom" align="start">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>Filters</ResponsivePopoverTitle>
            <ResponsivePopoverDescription>
              Refine visible items.
            </ResponsivePopoverDescription>
          </ResponsivePopoverHeader>
          <ResponsivePopoverBody>
            <p>Filter controls</p>
          </ResponsivePopoverBody>
          <ResponsivePopoverFooter>
            <ResponsivePopoverClose render={<Button variant="outline" />}>
              Close
            </ResponsivePopoverClose>
          </ResponsivePopoverFooter>
        </ResponsivePopoverContent>
      </ResponsivePopover>,
    )

    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain('data-surface="popover"')
    expect(html).toContain("Open filters")
  })

  it("renders drawer, sheet, and popover deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "popover",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open mobile
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Mobile filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open tablet
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Tablet filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const popoverHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open desktop
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Desktop filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(popoverHtml).toContain('data-slot="popover-trigger"')
    expect(popoverHtml).toContain('data-surface="popover"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const html = renderToString(
      <div>
        <ResponsivePopoverTrigger
          handle={handle}
          id="row-1"
          payload={{ label: "Row 1" }}
          render={<Button variant="outline" />}
        >
          Inspect row
        </ResponsivePopoverTrigger>
        <ResponsivePopover handle={handle}>
          {({ payload }) => (
            <ResponsivePopoverContent aria-label="Row details">
              <p>{payload?.label ?? "None"}</p>
            </ResponsivePopoverContent>
          )}
        </ResponsivePopover>
      </div>,
    )

    expect(html).toContain('id="row-1"')
    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain("Inspect row")
  })

  it("applies default max-h-(--available-height) on popover Content and shrink-0 plus coarse 44px showCloseButton on Footer across all 3 Surfaces", () => {
    let capturedContent: ReactElement<{
      readonly className?: string
    }> | null = null

    function CapturePopoverContent() {
      const element = ResponsivePopoverContent({
        children: <span>Popover body</span>,
      })
      if (isValidElement(element)) {
        capturedContent = element as ReactElement<{
          readonly className?: string
        }>
      }
      return null
    }

    renderToString(
      <ResponsivePopover responsive="base">
        <CapturePopoverContent />
      </ResponsivePopover>,
    )

    expect(capturedContent).not.toBeNull()
    expect(capturedContent!.props.className).toContain(
      "max-h-(--available-height)",
    )

    const popoverFooterHtml = renderToString(
      <ResponsivePopover responsive="base">
        <ResponsivePopoverFooter showCloseButton />
      </ResponsivePopover>,
    )
    expect(popoverFooterHtml).toContain('data-slot="responsive-popover-footer"')
    expect(popoverFooterHtml).toContain("shrink-0")
    expect(popoverFooterHtml).toContain('data-slot="popover-close"')
    expect(popoverFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(popoverFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const sheetFooterHtml = renderToString(
      <ResponsivePopover responsive={{ base: "sheet" }}>
        <ResponsivePopoverFooter showCloseButton />
      </ResponsivePopover>,
    )
    expect(sheetFooterHtml).toContain('data-slot="sheet-footer"')
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerFooterHtml = renderToString(
      <ResponsivePopover responsive={{ base: "drawer" }}>
        <ResponsivePopoverFooter showCloseButton />
      </ResponsivePopover>,
    )
    expect(drawerFooterHtml).toContain('data-slot="drawer-footer"')
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-w-11")
  })

  it("enforces ResponsivePopover API prop contracts (defaultOpen, modal, showCloseButton, closeIcon, focus, handle/payload)", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    const rootProps: ResponsivePopoverProps<{ readonly id: string }> = {
      defaultOpen: true,
      modal: { popover: true, drawer: true, sheet: "trap-focus" },
      handle,
      defaultTriggerId: "row-1",
    }
    const contentProps: ResponsivePopoverContentProps = {
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
      innerClassName: "gap-2",
      initialFocus: false,
      finalFocus: false,
    }
    const footerProps: ResponsivePopoverFooterProps = {
      showCloseButton: true,
    }
    expect(rootProps.defaultOpen).toBe(true)
    expect(contentProps.showCloseButton).toEqual({ drawer: true, sheet: false })
    expect(footerProps.showCloseButton).toBe(true)
  })
})
