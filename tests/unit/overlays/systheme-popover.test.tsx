import { isValidElement, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import { PopoverSurfaceContent } from "@/components/ui/popover-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemePopover,
  SysthemePopoverBody,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverFooter,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
  useSysthemePopoverSurface,
  type SysthemePopoverContentProps,
  type SysthemePopoverFooterProps,
  type SysthemePopoverProps,
} from "@/components/ui/systheme-popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("SysthemePopover default modal contract", () => {
  it("defaults popover to non-modal and Drawer/Sheet to modal", () => {
    function readDefaultModal(ssrBreakpoint: "base" | "sm" | "md") {
      let observed: unknown
      function ModalProbe() {
        observed = useSysthemePopoverSurface().modal
        return null
      }
      renderToString(
        <ResponsiveProvider ssrBreakpoint={ssrBreakpoint}>
          <SysthemePopover
            sheetSurface={sheetSurface}
            responsive={{ base: "drawer", sm: "sheet", md: "popover" }}
          >
            <ModalProbe />
          </SysthemePopover>
        </ResponsiveProvider>,
      )
      return observed
    }

    expect(readDefaultModal("md")).toBe(false)
    expect(readDefaultModal("base")).toBe(true)
    expect(readDefaultModal("sm")).toBe(true)
  })
})

describe("SysthemePopover SSR & opt-in sheetSurface contract", () => {
  it("renders deterministically on the server as popover at default ssrBreakpoint (md)", () => {
    const html = renderToString(
      <SysthemePopover>
        <SysthemePopoverTrigger render={<Button variant="outline" />}>
          Open filters
        </SysthemePopoverTrigger>
        <SysthemePopoverContent side="bottom" align="start">
          <SysthemePopoverHeader>
            <SysthemePopoverTitle>Filters</SysthemePopoverTitle>
            <SysthemePopoverDescription>
              Refine visible items.
            </SysthemePopoverDescription>
          </SysthemePopoverHeader>
          <SysthemePopoverBody>
            <p>Filter controls</p>
          </SysthemePopoverBody>
          <SysthemePopoverFooter>
            <SysthemePopoverClose render={<Button variant="outline" />}>
              Close
            </SysthemePopoverClose>
          </SysthemePopoverFooter>
        </SysthemePopoverContent>
      </SysthemePopover>,
    )

    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain('data-surface="popover"')
    expect(html).toContain("Open filters")
  })

  it("renders drawer, opt-in sheet, and popover deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      lg: "popover",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemePopover sheetSurface={sheetSurface} responsive={responsive}>
          <SysthemePopoverTrigger render={<Button variant="outline" />}>
            Open mobile
          </SysthemePopoverTrigger>
          <SysthemePopoverContent aria-label="Mobile filters">
            <p>Controls</p>
          </SysthemePopoverContent>
        </SysthemePopover>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <SysthemePopover sheetSurface={sheetSurface} responsive={responsive}>
          <SysthemePopoverTrigger render={<Button variant="outline" />}>
            Open tablet
          </SysthemePopoverTrigger>
          <SysthemePopoverContent aria-label="Tablet filters">
            <p>Controls</p>
          </SysthemePopoverContent>
        </SysthemePopover>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const popoverHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemePopover sheetSurface={sheetSurface} responsive={responsive}>
          <SysthemePopoverTrigger render={<Button variant="outline" />}>
            Open desktop
          </SysthemePopoverTrigger>
          <SysthemePopoverContent aria-label="Desktop filters">
            <p>Controls</p>
          </SysthemePopoverContent>
        </SysthemePopover>
      </ResponsiveProvider>,
    )

    expect(popoverHtml).toContain('data-slot="popover-trigger"')
    expect(popoverHtml).toContain('data-surface="popover"')
  })

  it("enforces compile-time SheetSurfaceOptInProps narrowing and runtime fallback to drawer when sheetSurface is omitted", () => {
    // @ts-expect-error "sheet" requires opting into sheetSurface
    const invalidResponsiveProps: SysthemePopoverProps = {
      responsive: { base: "drawer", sm: "sheet", md: "popover" },
    }
    // @ts-expect-error sheetProps requires opting into sheetSurface
    const invalidSheetProps: SysthemePopoverProps = {
      sheetProps: { disablePointerDismissal: true },
    }
    expect(invalidResponsiveProps).toBeDefined()
    expect(invalidSheetProps).toBeDefined()

    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="md"
        defaultResponsive={{ base: "drawer", md: "sheet-right" }}
      >
        <SysthemePopover>
          <SysthemePopoverTrigger>Fallback</SysthemePopoverTrigger>
          <SysthemePopoverContent aria-label="Fallback">
            Body
          </SysthemePopoverContent>
        </SysthemePopover>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-slot="sheet-trigger"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const html = renderToString(
      <div>
        <SysthemePopoverTrigger
          handle={handle}
          id="row-1"
          payload={{ label: "Row 1" }}
          render={<Button variant="outline" />}
        >
          Inspect row
        </SysthemePopoverTrigger>
        <SysthemePopover handle={handle}>
          {({ payload }) => (
            <SysthemePopoverContent aria-label="Row details">
              <p>{payload?.label ?? "None"}</p>
            </SysthemePopoverContent>
          )}
        </SysthemePopover>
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
      const element = PopoverSurfaceContent({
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
      <SysthemePopover responsive="base">
        <CapturePopoverContent />
      </SysthemePopover>,
    )

    expect(capturedContent).not.toBeNull()
    expect(capturedContent!.props.className).toContain(
      "max-h-(--available-height)",
    )
    expect(capturedContent!.props.className).toContain(
      "motion-reduce:animate-none",
    )
    expect(capturedContent!.props.className).toContain(
      "motion-reduce:data-open:animate-none",
    )
    expect(capturedContent!.props.className).toContain(
      "motion-reduce:data-closed:animate-none",
    )
    expect(capturedContent!.props.className).toContain(
      "motion-reduce:transition-none",
    )
    expect(capturedContent!.props.className).toContain(
      "motion-reduce:duration-0",
    )

    const popoverFooterHtml = renderToString(
      <SysthemePopover responsive="base">
        <SysthemePopoverFooter showCloseButton />
      </SysthemePopover>,
    )
    expect(popoverFooterHtml).toContain('data-slot="systheme-popover-footer"')
    expect(popoverFooterHtml).toContain("shrink-0")
    expect(popoverFooterHtml).toContain('data-slot="popover-close"')
    expect(popoverFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(popoverFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const sheetFooterHtml = renderToString(
      <SysthemePopover
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet" }}
      >
        <SysthemePopoverFooter showCloseButton />
      </SysthemePopover>,
    )
    expect(sheetFooterHtml).toContain('data-slot="sheet-footer"')
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(sheetFooterHtml).toContain("any-pointer-coarse:min-w-11")

    const drawerFooterHtml = renderToString(
      <SysthemePopover responsive={{ base: "drawer" }}>
        <SysthemePopoverFooter showCloseButton />
      </SysthemePopover>,
    )
    expect(drawerFooterHtml).toContain('data-slot="drawer-footer"')
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-h-11")
    expect(drawerFooterHtml).toContain("any-pointer-coarse:min-w-11")
  })

  it("enforces SysthemePopover API prop contracts (defaultOpen, modal, showCloseButton, closeIcon, focus, handle/payload)", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: string }>()
    const rootProps: SysthemePopoverProps<{ readonly id: string }> = {
      defaultOpen: true,
      modal: { popover: true, drawer: true, sheet: "trap-focus" },
      handle,
      defaultTriggerId: "row-1",
    }
    const contentProps: SysthemePopoverContentProps = {
      showCloseButton: { drawer: true, sheet: false },
      closeIcon: <span aria-hidden="true">×</span>,
      innerClassName: "gap-2",
      initialFocus: false,
      finalFocus: false,
    }
    const footerProps: SysthemePopoverFooterProps = {
      showCloseButton: true,
    }
    expect(rootProps.defaultOpen).toBe(true)
    expect(contentProps.showCloseButton).toEqual({ drawer: true, sheet: false })
    expect(footerProps.showCloseButton).toBe(true)
  })
})
