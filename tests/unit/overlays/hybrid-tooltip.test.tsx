import { isValidElement, type ReactElement, type ReactNode } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import { PopoverContent } from "@/components/ui/popover"
import {
  HybridActionTooltip,
  HybridActionTooltipTrigger,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import { InputCapabilityContext } from "@/lib/input-capability-context"

import { HybridTooltipDemo } from "../../../registry/shadcn/examples/overlays/hybrid-tooltip-demo"

describe("HybridTooltip and HybridActionTooltip SSR", () => {
  it("renders HybridTooltip deterministically on the server as tooltip under default ssrInputCapability ('fine')", () => {
    const html = renderToString(
      <HybridTooltipProvider delay={200} closeDelay={50}>
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Info
          </HybridTooltipTrigger>
          <HybridTooltipContent>Helpful explanation</HybridTooltipContent>
        </HybridTooltip>
      </HybridTooltipProvider>,
    )

    expect(html).toContain('data-slot="tooltip-trigger"')
    expect(html).toContain('data-surface="tooltip"')
    expect(html).toContain("Info")
  })

  it("switches HybridTooltip to popover under coarse InputCapabilityContext or explicit surface='popover'", () => {
    const coarseHtml = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Touch info
          </HybridTooltipTrigger>
          <HybridTooltipContent>Touch explanation</HybridTooltipContent>
        </HybridTooltip>
      </InputCapabilityContext>,
    )

    expect(coarseHtml).toContain('data-slot="popover-trigger"')
    expect(coarseHtml).toContain('data-surface="popover"')

    const forcedPopoverHtml = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Always popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Essential help</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(forcedPopoverHtml).toContain('data-slot="popover-trigger"')
    expect(forcedPopoverHtml).toContain('data-surface="popover"')

    const forcedTooltipHtml = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridTooltip surface="tooltip">
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Always tooltip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Desktop only</HybridTooltipContent>
        </HybridTooltip>
      </InputCapabilityContext>,
    )

    expect(forcedTooltipHtml).toContain('data-slot="tooltip-trigger"')
    expect(forcedTooltipHtml).toContain('data-surface="tooltip"')
  })

  it("keeps HybridActionTooltip statically locked to tooltip even under coarse InputCapabilityContext", () => {
    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <HybridActionTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Archive
          </HybridTooltipTrigger>
          <HybridTooltipContent>Archive item</HybridTooltipContent>
        </HybridActionTooltip>
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-slot="tooltip-trigger"')
    expect(html).toContain('data-surface="tooltip"')
    expect(html).not.toContain('aria-haspopup="dialog"')
  })

  it("renders HybridTooltipDemo cleanly on the server", () => {
    const html = renderToString(<HybridTooltipDemo />)

    expect(html).toContain("Billing cycle")
    expect(html).toContain("Essential info")
    expect(html).toContain("Archive (0)")
    expect(html).toContain("Documentation")
    expect(html).toContain('href="#hybrid-tooltip-docs"')
    expect(html).toContain("Desktop-only hint")
    expect(html).toContain("Disabled tooltip")
    expect(html).toContain("Copy link")
  })

  it("keeps disabled semantics identical across tooltip and popover without applying native HTML disabled to the trigger", () => {
    const tooltipRootDisabledHtml = renderToString(
      <HybridTooltip surface="tooltip" disabled>
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Root disabled tooltip
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    const popoverRootDisabledHtml = renderToString(
      <HybridTooltip surface="popover" disabled>
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Root disabled popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(tooltipRootDisabledHtml).toContain('data-trigger-disabled=""')
    expect(popoverRootDisabledHtml).toContain('data-trigger-disabled=""')
    expect(tooltipRootDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )
    expect(popoverRootDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )

    const popoverTriggerDisabledHtml = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger disabled render={<Button variant="outline" />}>
          Trigger disabled popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(popoverTriggerDisabledHtml).toContain('data-trigger-disabled=""')
    expect(popoverTriggerDisabledHtml).not.toMatch(
      /<button[^>]*\sdisabled(?:=|\s|>)/,
    )

    // disabled={false} on trigger overrides root disabled attribute consistently on both surfaces.
    const tooltipOverrideFalseHtml = renderToString(
      <HybridTooltip surface="tooltip" disabled>
        <HybridTooltipTrigger
          disabled={false}
          render={<Button variant="outline" />}
        >
          Override tooltip
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    const popoverOverrideFalseHtml = renderToString(
      <HybridTooltip surface="popover" disabled>
        <HybridTooltipTrigger
          disabled={false}
          render={<Button variant="outline" />}
        >
          Override popover
        </HybridTooltipTrigger>
        <HybridTooltipContent>Hidden tip</HybridTooltipContent>
      </HybridTooltip>,
    )

    expect(tooltipOverrideFalseHtml).not.toContain("data-trigger-disabled")
    expect(popoverOverrideFalseHtml).not.toContain("data-trigger-disabled")
  })

  it("isolates detached Tooltip.Handle and payload strictly to HybridActionTooltipTrigger at compile time and SSR", () => {
    const typedHandle = TooltipPrimitive.createHandle<{
      readonly label: string
    }>()

    const detachedHtml = renderToString(
      <div>
        <HybridActionTooltipTrigger
          handle={typedHandle}
          payload={{ label: "Archive shortcut" }}
          render={<Button variant="outline" />}
        >
          Detached action
        </HybridActionTooltipTrigger>
        <HybridActionTooltip handle={typedHandle}>
          {({ payload }) => (
            <HybridTooltipContent>
              {payload?.label ?? "Fallback"}
            </HybridTooltipContent>
          )}
        </HybridActionTooltip>
      </div>,
    )

    expect(detachedHtml).toContain('data-slot="tooltip-trigger"')
    expect(detachedHtml).toContain('data-surface="tooltip"')
    expect(detachedHtml).toContain("Detached action")

    const inlineActionHtml = renderToString(
      <HybridActionTooltip disabled>
        <HybridActionTooltipTrigger render={<Button variant="outline" />}>
          Inline action
        </HybridActionTooltipTrigger>
        <HybridTooltipContent>Inline tip</HybridTooltipContent>
      </HybridActionTooltip>,
    )

    expect(inlineActionHtml).toContain('data-slot="tooltip-trigger"')
    expect(inlineActionHtml).toContain('data-surface="tooltip"')
    expect(inlineActionHtml).toContain('data-trigger-disabled=""')

    // Compile-time contract: HybridTooltipTrigger must reject handle and payload props.
    const verifyRejectedHandleProp = () => (
      <HybridTooltip>
        <HybridTooltipTrigger
          // @ts-expect-error handle is restricted to HybridActionTooltipTrigger
          handle={typedHandle}
        >
          Invalid handle trigger
        </HybridTooltipTrigger>
      </HybridTooltip>
    )
    const verifyRejectedPayloadProp = () => (
      <HybridTooltip>
        <HybridTooltipTrigger
          // @ts-expect-error payload is restricted to HybridActionTooltipTrigger
          payload={{ label: "Invalid" }}
        >
          Invalid payload trigger
        </HybridTooltipTrigger>
      </HybridTooltip>
    )
    expect(typeof verifyRejectedHandleProp).toBe("function")
    expect(typeof verifyRejectedPayloadProp).toBe("function")

    expect(() =>
      renderToString(
        <HybridTooltipTrigger>Orphan hybrid trigger</HybridTooltipTrigger>,
      ),
    ).toThrow(/HybridTooltipTrigger must be used within/)

    expect(() =>
      renderToString(
        <HybridActionTooltipTrigger>
          Orphan action trigger
        </HybridActionTooltipTrigger>,
      ),
    ).toThrow(/HybridActionTooltipTrigger must be used within/)
  })

  it("renders element-form custom render trigger id on popover Surface and keeps disabled + defaultOpen closed during SSR", () => {
    const customIdHtml = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger
          render={<Button variant="outline" id="ssr-custom-trigger-id" />}
        >
          Custom SSR trigger
        </HybridTooltipTrigger>
        <HybridTooltipContent>Custom SSR help</HybridTooltipContent>
      </HybridTooltip>,
    )
    expect(customIdHtml).toContain('id="ssr-custom-trigger-id"')

    const disabledDefaultOpenHtml = renderToString(
      <HybridTooltip surface="popover" disabled defaultOpen>
        <HybridTooltipTrigger render={<Button variant="outline" />}>
          Disabled defaultOpen
        </HybridTooltipTrigger>
        <HybridTooltipContent>Should stay closed</HybridTooltipContent>
      </HybridTooltip>,
    )
    expect(disabledDefaultOpenHtml).toContain('data-trigger-disabled=""')
    expect(disabledDefaultOpenHtml).not.toContain("data-popup-open")
  })

  it("renders HybridTooltipContent on popover Surface as clean stock PopoverContent with layout-only width and no forked arrow", () => {
    const childNode = <span>Concise help</span>
    let captured: ReactElement<{
      readonly className?: string
      readonly children?: ReactNode
      readonly "data-surface"?: string
      readonly "aria-labelledby"?: string
    }> | null = null

    function CapturePopoverContent() {
      const element = HybridTooltipContent({
        className: "custom-help",
        children: childNode,
      })
      if (isValidElement(element)) {
        captured = element as ReactElement<{
          readonly className?: string
          readonly children?: ReactNode
          readonly "data-surface"?: string
          readonly "aria-labelledby"?: string
        }>
      }
      return null
    }

    renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger>Info</HybridTooltipTrigger>
        <CapturePopoverContent />
      </HybridTooltip>,
    )

    expect(captured).not.toBeNull()
    expect(captured!.type).toBe(PopoverContent)
    expect(captured!.props["data-surface"]).toBe("popover")
    expect(captured!.props["aria-labelledby"]).toBeTruthy()
    expect(captured!.props.className).toBe("w-fit max-w-xs custom-help")
    expect(captured!.props.className).not.toMatch(
      /bg-foreground|text-background|shadow-none|ring-0|px-3|py-1\.5|gap-1\.5/,
    )
    expect(captured!.props.children).toBe(childNode)
  })

  it("renders explicit static trigger id on Popover Surface trigger element cleanly in SSR without React.Children inspection", () => {
    const html = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger id="static-popover-trigger">
          Static trigger
        </HybridTooltipTrigger>
        <HybridTooltipContent>Static help</HybridTooltipContent>
      </HybridTooltip>,
    )
    expect(html).toContain('id="static-popover-trigger"')
    expect(html).toContain('data-surface="popover"')
  })
})
