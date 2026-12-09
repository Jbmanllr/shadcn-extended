import { isValidElement, type ReactElement, type ReactNode } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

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
    expect(captured!.props["aria-labelledby"]).toBeUndefined()
    expect(captured!.props.className).toBe(
      "w-fit max-w-xs motion-reduce:animate-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none motion-reduce:transition-none motion-reduce:duration-0 custom-help",
    )
    expect(captured!.props.className).not.toMatch(
      /bg-foreground|text-background|shadow-none|ring-0|px-3|py-1\.5|gap-1\.5/,
    )
    expect(captured!.props.children).toBe(childNode)
  })

  it("applies Tailwind v4-safe motion-reduce suppression on Tooltip Surface including delayed-open state (neon:F6)", () => {
    const requiredTokens = [
      "motion-reduce:animate-none",
      "motion-reduce:data-open:animate-none",
      "motion-reduce:data-closed:animate-none",
      "motion-reduce:data-[state=delayed-open]:animate-none",
      "motion-reduce:transition-none",
      "motion-reduce:duration-0",
    ] as const

    let tooltipClassName: string | undefined
    function CaptureTooltipContent({
      onCapture,
    }: {
      readonly onCapture: (className: string | undefined) => void
    }) {
      const element = HybridTooltipContent({
        className: "custom-tip",
        children: <span>Tooltip help</span>,
      }) as ReactElement<{ readonly className?: string }>
      onCapture(element.props.className)
      return null
    }

    renderToString(
      <HybridTooltip surface="tooltip">
        <HybridTooltipTrigger>Info</HybridTooltipTrigger>
        <CaptureTooltipContent
          onCapture={(cls) => {
            tooltipClassName = cls
          }}
        />
      </HybridTooltip>,
    )

    expect(tooltipClassName).toBeDefined()
    for (const token of requiredTokens) {
      expect(tooltipClassName).toContain(token)
    }
    expect(tooltipClassName).toContain("custom-tip")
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

  it("assigns distinct fallback IDs per HybridTooltipTrigger on Popover Surface, labels Popover from active opener rather than last-registered trigger, and preserves explicit naming (astra:F9)", () => {
    const html = renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger>First trigger</HybridTooltipTrigger>
        <HybridTooltipTrigger>Second trigger</HybridTooltipTrigger>
        <HybridTooltipContent>Shared help</HybridTooltipContent>
      </HybridTooltip>,
    )

    const ids = [...html.matchAll(/<button[^>]*\sid="([^"]+)"/g)].map(
      (match) => match[1],
    )
    expect(ids).toHaveLength(2)
    expect(ids[0]).toBeTruthy()
    expect(ids[1]).toBeTruthy()
    expect(ids[0]).not.toBe(ids[1])

    // Verify active opener tracking vs multi-trigger registration order
    type CapturedStore = {
      readonly getSnapshot: () => string | null
      readonly register: (id: string) => () => void
    }
    type CapturedHandler = (
      open: boolean,
      details: {
        readonly trigger?: Element | undefined
        readonly isCanceled: boolean
        cancel(): void
      },
    ) => void

    let store: CapturedStore | null = null
    let onOpenChange: CapturedHandler | null = null

    function CaptureRoot({
      onCapture,
    }: {
      readonly onCapture: (
        nextStore: CapturedStore | null,
        nextHandler: CapturedHandler | null,
      ) => void
    }) {
      const tree = HybridTooltip({
        surface: "popover",
        children: null,
      }) as {
        readonly props?: {
          readonly value?: { readonly triggerIdStore?: CapturedStore }
          readonly children?: {
            readonly props?: {
              readonly children?: {
                readonly props?: { readonly onOpenChange?: CapturedHandler }
              }
            }
          }
        }
      }
      onCapture(
        tree.props?.value?.triggerIdStore ?? null,
        tree.props?.children?.props?.children?.props?.onOpenChange ?? null,
      )
      return null
    }

    renderToString(
      <CaptureRoot
        onCapture={(nextStore, nextHandler) => {
          store = nextStore
          onOpenChange = nextHandler
        }}
      />,
    )

    expect(store).not.toBeNull()
    expect(onOpenChange).toBeTypeOf("function")

    // 1. Sole registered trigger serves as programmatic fallback
    const unregFirst = store!.register("trigger-first")
    expect(store!.getSnapshot()).toBe("trigger-first")

    // 2. Registering a second trigger must NOT blindly switch fallback to the last-mounted trigger
    const unregSecond = store!.register("trigger-second")
    expect(store!.getSnapshot()).toBeNull()

    // 3. Opening via the first trigger labels the Popover from the first trigger, not the second
    let canceled = false
    onOpenChange!(true, {
      trigger: { id: "trigger-first" } as unknown as Element,
      get isCanceled() {
        return canceled
      },
      cancel() {
        canceled = true
      },
    })
    expect(store!.getSnapshot()).toBe("trigger-first")

    // 4. Opening via the second trigger updates the active label to the second trigger
    onOpenChange!(true, {
      trigger: { id: "trigger-second" } as unknown as Element,
      get isCanceled() {
        return canceled
      },
      cancel() {
        canceled = true
      },
    })
    expect(store!.getSnapshot()).toBe("trigger-second")

    // 5. Unregistering triggers cleans up active trigger id
    unregSecond()
    expect(store!.getSnapshot()).toBe("trigger-first")
    unregFirst()
    expect(store!.getSnapshot()).toBeNull()

    // 6. Explicit aria-label and aria-labelledby on HybridTooltipContent are preserved
    type CapturedContentEl = ReactElement<{
      readonly "aria-label"?: string
      readonly "aria-labelledby"?: string
    }> | null
    const explicitCapture: {
      byLabel: CapturedContentEl
      byId: CapturedContentEl
    } = { byLabel: null, byId: null }

    function CaptureExplicit({
      onCapture,
    }: {
      readonly onCapture: (
        byLabel: CapturedContentEl,
        byId: CapturedContentEl,
      ) => void
    }) {
      const a = HybridTooltipContent({
        "aria-label": "Explicit name",
        children: "Help A",
      })
      const b = HybridTooltipContent({
        "aria-labelledby": "custom-heading-id",
        children: "Help B",
      })
      onCapture(
        isValidElement(a) ? (a as CapturedContentEl) : null,
        isValidElement(b) ? (b as CapturedContentEl) : null,
      )
      return null
    }

    renderToString(
      <HybridTooltip surface="popover">
        <HybridTooltipTrigger id="t1">Info</HybridTooltipTrigger>
        <CaptureExplicit
          onCapture={(byLabel, byId) => {
            explicitCapture.byLabel = byLabel
            explicitCapture.byId = byId
          }}
        />
      </HybridTooltip>,
    )
    expect(explicitCapture.byLabel?.props["aria-label"]).toBe("Explicit name")
    expect(explicitCapture.byLabel?.props["aria-labelledby"]).toBeUndefined()
    expect(explicitCapture.byId?.props["aria-labelledby"]).toBe(
      "custom-heading-id",
    )

    // 7. Controlled open={false} ignores open request without mutating active trigger id
    const rafQueue: FrameRequestCallback[] = []
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        rafQueue.push(cb)
        return rafQueue.length
      }),
    )
    vi.stubGlobal("cancelAnimationFrame", vi.fn())
    try {
      let ctrlStore: CapturedStore | null = null
      let ctrlHandler: CapturedHandler | null = null

      function CaptureControlled({
        onCapture,
      }: {
        readonly onCapture: (
          nextStore: CapturedStore | null,
          nextHandler: CapturedHandler | null,
        ) => void
      }) {
        const tree = HybridTooltip({
          surface: "popover",
          open: false,
          children: null,
        }) as {
          readonly props?: {
            readonly value?: { readonly triggerIdStore?: CapturedStore }
            readonly children?: {
              readonly props?: {
                readonly children?: {
                  readonly props?: { readonly onOpenChange?: CapturedHandler }
                }
              }
            }
          }
        }
        onCapture(
          tree.props?.value?.triggerIdStore ?? null,
          tree.props?.children?.props?.children?.props?.onOpenChange ?? null,
        )
        return null
      }

      renderToString(
        <CaptureControlled
          onCapture={(s, h) => {
            ctrlStore = s
            ctrlHandler = h
          }}
        />,
      )
      const u1 = ctrlStore!.register("c1")
      const u2 = ctrlStore!.register("c2")
      ctrlHandler!(true, {
        trigger: { id: "c1" } as unknown as Element,
        isCanceled: false,
        cancel() {},
      })
      // Controlled open stayed false -> must NOT mutate activeTriggerId yet
      expect(ctrlStore!.getSnapshot()).toBeNull()
      u1()
      u2()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
