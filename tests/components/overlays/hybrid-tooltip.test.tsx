import { memo, useState } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import type { HTMLProps } from "@base-ui/react/types"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { HybridTooltipDemo } from "../../../registry/shadcn/examples/overlays/hybrid-tooltip-demo"
import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridActionTooltipTrigger,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { InputCapability } from "@/lib/input-capability-context"
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  dispatchTouchTapAt,
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
  waitMs,
} from "../../setup/browser-helpers"

const activeHydratedRoots: Root[] = []
const activeContainers: HTMLElement[] = []

async function tapElement(element: Element): Promise<void> {
  const rect = element.getBoundingClientRect()
  const frameRect = window.frameElement?.getBoundingClientRect()
  const offsetX = frameRect?.left ?? 0
  const offsetY = frameRect?.top ?? 0
  await dispatchTouchTapAt(
    offsetX + rect.left + rect.width / 2,
    offsetY + rect.top + rect.height / 2,
  )
}

async function moveMouseTo(x: number, y: number): Promise<void> {
  const session = cdp()
  await session.send("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x: Math.round(x),
    y: Math.round(y),
  })
}

afterEach(async () => {
  vi.restoreAllMocks()

  while (activeHydratedRoots.length > 0) {
    activeHydratedRoots.pop()?.unmount()
  }
  while (activeContainers.length > 0) {
    activeContainers.pop()?.remove()
  }

  if (window.location.hash !== "") {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    )
  }

  await resetEmulation()
  await page.viewport(1024, 768)
})

function CapabilitySwapHarness() {
  const [capability, setCapability] = useState<InputCapability>("fine")
  const [vetoClose, setVetoClose] = useState(false)

  return (
    <div className="flex flex-col items-start gap-6 p-24">
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={() =>
            setCapability((prev) => (prev === "fine" ? "coarse" : "fine"))
          }
        >
          Toggle capability ({capability})
        </Button>
        <Button variant="outline" onClick={() => setVetoClose((prev) => !prev)}>
          Veto close ({String(vetoClose)})
        </Button>
      </div>
      <ResponsiveProvider inputCapability={capability}>
        <HybridTooltip
          defaultOpen={false}
          onOpenChange={(nextOpen, details) => {
            if (!nextOpen && vetoClose) {
              details.cancel()
            }
          }}
        >
          <HybridTooltipTrigger delay={0} render={<Button variant="outline" />}>
            Swap infotip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Swappable help copy</HybridTooltipContent>
        </HybridTooltip>
      </ResponsiveProvider>
    </div>
  )
}

describe("HybridTooltip & HybridActionTooltip", () => {
  it("hovers as Tooltip on 'fine' Input Capability with zero dialog focus capture and supports keyboard focus + Escape", async () => {
    const view = await render(
      <main className="flex items-center justify-center gap-4 p-24">
        <HybridTooltip>
          <HybridTooltipTrigger delay={0} render={<Button variant="outline" />}>
            Fine infotip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Fine pointer tooltip</HybridTooltipContent>
        </HybridTooltip>
        <Button variant="outline">Next control</Button>
      </main>,
    )

    const trigger = page.getByRole("button", { name: "Fine infotip" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-slot", "tooltip-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "tooltip")
    expect(trigger.element().getAttribute("aria-haspopup")).toBeNull()

    await trigger.hover()
    const popup = page.getByText("Fine pointer tooltip")
    await expect.element(popup).toBeVisible()
    await expect.element(popup).toHaveAttribute("data-slot", "tooltip-content")
    await expect.element(popup).toHaveAttribute("data-surface", "tooltip")
    await expect.element(popup).toHaveAttribute("data-side", "top")

    // Positioned above the trigger (side="top" default) once enter slide & fade finish.
    const triggerRect = trigger.element().getBoundingClientRect()
    await expect
      .poll(() => popup.element().getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(triggerRect.top + 1)
    await expect
      .poll(() => Number(getComputedStyle(popup.element()).opacity))
      .toBe(1)

    // Axe check while open on Tooltip surface.
    const axeResults = await runPortalAxe()
    expect(axeResults.violations).toEqual([])

    // Escape closes Tooltip.
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="tooltip-content"]'))
      .toBeNull()

    // Keyboard focus opens Tooltip without stealing focus to a dialog.
    await moveMouseTo(5, 5)
    await userEvent.tab()
    expect(document.activeElement).toBe(trigger.element())
    await expect.element(page.getByText("Fine pointer tooltip")).toBeVisible()

    await view.unmount()
  })

  it("taps and outside-taps as a compact stock Popover without forked arrow on 'coarse' Input Capability (CDP touch & ResponsiveProvider override)", async () => {
    // Capture reference stock PopoverContent visual styles so coarse infotips inherit host preset chrome.
    const refView = await render(
      <main className="flex items-center justify-center p-24">
        <Popover defaultOpen>
          <PopoverTrigger render={<Button variant="outline" />}>
            Reference popover
          </PopoverTrigger>
          <PopoverContent>Reference style</PopoverContent>
        </Popover>
      </main>,
    )
    const refPopup = page.getByText("Reference style")
    await expect.element(refPopup).toBeVisible()
    const refStyle = getComputedStyle(refPopup.element())
    const expectedBg = refStyle.backgroundColor
    const expectedColor = refStyle.color
    const expectedFontSize = refStyle.fontSize
    await refView.unmount()

    // Emulate coarse touch device via CDP.
    await emulateCoarseTouch(390, 844, { setViewport: false, settleFrames: 0 })

    const view = await render(
      <main className="flex flex-col items-center gap-6 p-24">
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Coarse infotip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Coarse touch help text</HybridTooltipContent>
        </HybridTooltip>
        <div data-testid="outside-area" className="p-4">
          Outside target
        </div>
      </main>,
    )

    const trigger = page.getByRole("button", { name: "Coarse infotip" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-slot", "popover-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "popover")

    // Touch tap opens stock Popover without forked arrow.
    await tapElement(trigger.element())
    const popup = page.getByText("Coarse touch help text")
    await expect.element(popup).toBeVisible()
    await expect.element(popup).toHaveAttribute("data-slot", "popover-content")
    await expect.element(popup).toHaveAttribute("data-surface", "popover")
    await expect.element(popup).toHaveAttribute("data-side", "top")

    const arrow = popup.element().querySelector('[data-slot="popover-arrow"]')
    expect(arrow).toBeNull()

    // Computed styles inherit host stock PopoverContent (no base-nova Tooltip restyle) and side="top".
    const popoverStyle = getComputedStyle(popup.element())
    expect(popoverStyle.backgroundColor).toBe(expectedBg)
    expect(popoverStyle.color).toBe(expectedColor)
    expect(popoverStyle.fontSize).toBe(expectedFontSize)

    const triggerRect = trigger.element().getBoundingClientRect()
    await expect
      .poll(() => popup.element().getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(triggerRect.top + 1)
    await expect
      .poll(() => Number(getComputedStyle(popup.element()).opacity))
      .toBe(1)

    // Axe check while open on Popover surface (full document.body rules including landmarks & aria-dialog-name).
    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Outside tap dismisses Popover.
    await tapElement(page.getByTestId("outside-area").element())
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    // Re-tap toggles open then closed.
    await tapElement(trigger.element())
    await expect.element(page.getByText("Coarse touch help text")).toBeVisible()
    await tapElement(trigger.element())
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    await view.unmount()
  })

  it("responds to BOTH mouse hover and touch tap under hybrid 'coarse' + any-hover: hover emulation and ResponsiveProvider inputCapability override", async () => {
    const view = await render(
      <div className="flex flex-col items-center gap-6 p-24">
        <ResponsiveProvider inputCapability="coarse">
          <HybridTooltip>
            <HybridTooltipTrigger
              delay={20}
              closeDelay={0}
              render={<Button variant="outline" />}
            >
              Hybrid infotip
            </HybridTooltipTrigger>
            <HybridTooltipContent>Dual modality help</HybridTooltipContent>
          </HybridTooltip>
        </ResponsiveProvider>
        <div data-testid="hybrid-outside" className="p-4">
          Outside
        </div>
      </div>,
    )

    const trigger = page.getByRole("button", { name: "Hybrid infotip" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-slot", "popover-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "popover")

    // 1. Mouse hover opens it on desktop/trackpad (openOnHover={true}).
    await trigger.hover()
    await expect.element(page.getByText("Dual modality help")).toBeVisible()

    // Moving mouse away closes hover-opened Popover.
    await moveMouseTo(5, 5)
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    // 2. Real touch tap opens it and keeps it open until outside tap.
    const session = cdp()
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
    await nextFrames(1)
    await tapElement(trigger.element())
    await expect.element(page.getByText("Dual modality help")).toBeVisible()

    await tapElement(page.getByTestId("hybrid-outside").element())
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    await view.unmount()
  })

  it("preserves lifted uncontrolled open state across capability swaps and honors onOpenChange details.cancel() veto", async () => {
    const view = await render(<CapabilitySwapHarness />)

    const trigger = page.getByRole("button", { name: "Swap infotip" })
    const toggleCap = page.getByRole("button", {
      name: /Toggle capability/,
    })
    const toggleVeto = page.getByRole("button", { name: /Veto close/ })

    // Enable veto before hovering so moving pointer away to toggle capability does not dismiss.
    await toggleVeto.click()
    await expect
      .element(page.getByRole("button", { name: "Veto close (true)" }))
      .toBeVisible()

    // Open via hover on fine -> Tooltip.
    await trigger.hover()
    await expect
      .element(page.getByText("Swappable help copy"))
      .toHaveAttribute("data-surface", "tooltip")

    // Escape is vetoed on Tooltip while vetoClose === true.
    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    await expect
      .element(page.getByText("Swappable help copy"))
      .toHaveAttribute("data-surface", "tooltip")

    // Swap to coarse while open -> lifted uncontrolled state stays open on Popover!
    await toggleCap.click()
    await expect
      .element(page.getByText("Swappable help copy"))
      .toHaveAttribute("data-surface", "popover")

    // Escape is also vetoed on Popover while vetoClose === true.
    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    await expect.element(page.getByText("Swappable help copy")).toBeVisible()

    // Disable veto -> Escape now closes.
    await toggleVeto.click()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    await view.unmount()
  })

  it("opens surface='popover' on both hover and tap across 'fine' and 'coarse' capabilities", async () => {
    const fineView = await render(
      <div className="flex flex-col items-center gap-6 p-24">
        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            delay={20}
            closeDelay={0}
            render={<Button variant="outline" />}
          >
            Essential fine
          </HybridTooltipTrigger>
          <HybridTooltipContent>Always popover content</HybridTooltipContent>
        </HybridTooltip>
        <div data-testid="outside-fine" className="p-4">
          Outside
        </div>
      </div>,
    )

    const fineTrigger = page.getByRole("button", { name: "Essential fine" })
    await expect.element(fineTrigger).toHaveAttribute("data-surface", "popover")

    // Hover opens on fine.
    await fineTrigger.hover()
    await expect.element(page.getByText("Always popover content")).toBeVisible()
    await moveMouseTo(5, 5)
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    // Click/tap also opens on fine.
    await fineTrigger.click()
    await expect.element(page.getByText("Always popover content")).toBeVisible()
    await page.getByTestId("outside-fine").click()
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    await fineView.unmount()

    // Now test under coarse touch emulation.
    await emulateCoarseTouch(390, 844, { setViewport: false, settleFrames: 0 })
    const coarseView = await render(
      <div className="flex flex-col items-center gap-6 p-24">
        <HybridTooltip surface="popover">
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Essential coarse
          </HybridTooltipTrigger>
          <HybridTooltipContent>Always popover coarse</HybridTooltipContent>
        </HybridTooltip>
      </div>,
    )

    const coarseTrigger = page.getByRole("button", {
      name: "Essential coarse",
    })
    await tapElement(coarseTrigger.element())
    await expect
      .element(page.getByText("Always popover coarse"))
      .toHaveAttribute("data-surface", "popover")

    await coarseView.unmount()
  })

  it("fires HybridActionTooltip onClick and link navigation on coarse touch tap with zero interception, dialog ARIA, or matchMedia", async () => {
    await emulateCoarseTouch(390, 844, { setViewport: false, settleFrames: 0 })
    const matchMediaSpy = vi.spyOn(window, "matchMedia")
    const onActionClick = vi.fn()
    const detachedHandle = TooltipPrimitive.createHandle<{
      readonly label: string
    }>()

    const view = await render(
      <div className="flex flex-col items-center gap-6 p-24">
        <HybridActionTooltip>
          <HybridTooltipTrigger
            render={<Button variant="outline" onClick={onActionClick} />}
          >
            Primary action
          </HybridTooltipTrigger>
          <HybridTooltipContent>Run primary action</HybridTooltipContent>
        </HybridActionTooltip>

        <HybridActionTooltip>
          <HybridTooltipTrigger
            nativeButton={false}
            render={<a href="#hybrid-action-target" />}
          >
            Action link
          </HybridTooltipTrigger>
          <HybridTooltipContent>Navigate to target</HybridTooltipContent>
        </HybridActionTooltip>

        <HybridActionTooltipTrigger
          handle={detachedHandle}
          payload={{ label: "Detached payload copy" }}
          delay={0}
          render={<Button variant="outline" />}
        >
          Detached trigger
        </HybridActionTooltipTrigger>
        <HybridActionTooltip handle={detachedHandle}>
          {({ payload }) => (
            <HybridTooltipContent>
              {payload?.label ?? "Fallback"}
            </HybridTooltipContent>
          )}
        </HybridActionTooltip>
      </div>,
    )

    // Zero MediaQueryStore / matchMedia subscriptions allocated by HybridActionTooltip.
    expect(matchMediaSpy).not.toHaveBeenCalled()

    const actionButton = page.getByRole("button", { name: "Primary action" })
    const actionLink = page.getByRole("link", { name: "Action link" })

    await expect
      .element(actionButton)
      .toHaveAttribute("data-slot", "tooltip-trigger")
    await expect
      .element(actionButton)
      .toHaveAttribute("data-surface", "tooltip")
    expect(actionButton.element().getAttribute("aria-haspopup")).toBeNull()
    expect(actionLink.element().getAttribute("aria-haspopup")).toBeNull()

    // First coarse touch tap fires onClick immediately with zero Popover/dialog interception.
    await tapElement(actionButton.element())
    await expect.poll(() => onActionClick.mock.calls.length).toBe(1)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()

    // First coarse touch tap on <a href> navigates immediately with zero interception.
    await tapElement(actionLink.element())
    await expect.poll(() => window.location.hash).toBe("#hybrid-action-target")
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    // Native Tooltip.Handle detached trigger works on fine hover.
    await resetEmulation()
    await page.getByRole("button", { name: "Detached trigger" }).hover()
    await expect
      .element(page.getByText("Detached payload copy"))
      .toHaveAttribute("data-surface", "tooltip")

    await view.unmount()
  })

  it("supports nativeButton={false} render, root disabled, TooltipProvider warmup, HybridTooltipProvider delays, and interactive warning", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. render={<span />} nativeButton={false} on both Tooltip and Popover -> zero warnings.
    const spanView = await render(
      <div className="flex items-center gap-6 p-24">
        <HybridTooltip surface="tooltip">
          <HybridTooltipTrigger
            delay={0}
            nativeButton={false}
            render={<span tabIndex={0} />}
          >
            Span tooltip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Span tooltip text</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            delay={0}
            nativeButton={false}
            render={<span tabIndex={0} />}
          >
            Span popover
          </HybridTooltipTrigger>
          <HybridTooltipContent>Span popover text</HybridTooltipContent>
        </HybridTooltip>
      </div>,
    )

    await page.getByText("Span tooltip").hover()
    await expect.element(page.getByText("Span tooltip text")).toBeVisible()
    await page.getByText("Span popover").click()
    await expect.element(page.getByText("Span popover text")).toBeVisible()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await spanView.unmount()

    // 2. Root disabled suppresses both Tooltip and Popover Surfaces.
    const disabledView = await render(
      <div className="flex items-center gap-6 p-24">
        <HybridTooltip surface="tooltip" disabled>
          <HybridTooltipTrigger delay={0} render={<Button variant="outline" />}>
            Disabled tooltip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Never shown tooltip</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover" disabled>
          <HybridTooltipTrigger delay={0} render={<Button variant="outline" />}>
            Disabled popover
          </HybridTooltipTrigger>
          <HybridTooltipContent>Never shown popover</HybridTooltipContent>
        </HybridTooltip>
      </div>,
    )

    await page.getByRole("button", { name: "Disabled tooltip" }).hover()
    await waitMs(60)
    expect(document.querySelector('[data-slot="tooltip-content"]')).toBeNull()

    const disabledPopoverBtn = page.getByRole("button", {
      name: "Disabled popover",
    })
    const disabledPopoverEl = disabledPopoverBtn.element() as HTMLButtonElement
    expect(disabledPopoverEl.disabled).toBe(false)
    expect(disabledPopoverEl.getAttribute("data-trigger-disabled")).toBe("")
    await disabledPopoverBtn.hover()
    await disabledPopoverBtn.click()
    await waitMs(60)
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    await disabledView.unmount()

    const warmupView = await render(
      <TooltipProvider delay={600} timeout={1000}>
        <div className="flex items-center gap-6 p-24">
          <HybridTooltip>
            <HybridTooltipTrigger render={<Button variant="outline" />}>
              Warmup first
            </HybridTooltipTrigger>
            <HybridTooltipContent>First tip</HybridTooltipContent>
          </HybridTooltip>
          <HybridActionTooltip>
            <HybridTooltipTrigger render={<Button variant="outline" />}>
              Warmup second
            </HybridTooltipTrigger>
            <HybridTooltipContent>Second tip</HybridTooltipContent>
          </HybridActionTooltip>
        </div>
      </TooltipProvider>,
    )

    await page.getByRole("button", { name: "Warmup first" }).hover()
    await expect.element(page.getByText("First tip")).toBeVisible()

    const secondWarmupBtn = page.getByRole("button", { name: "Warmup second" })
    let enteredAt = 0
    secondWarmupBtn.element().addEventListener(
      "pointerenter",
      () => {
        enteredAt = performance.now()
      },
      { once: true },
    )
    await secondWarmupBtn.hover()
    await expect.element(page.getByText("Second tip")).toBeVisible()
    expect(enteredAt).toBeGreaterThan(0)
    const elapsed = performance.now() - enteredAt
    expect(elapsed).toBeLessThan(400)
    await warmupView.unmount()

    const providerDelayView = await render(
      <HybridTooltipProvider delay={20} closeDelay={20}>
        <div className="flex items-center gap-6 p-24">
          <HybridTooltip surface="popover">
            <HybridTooltipTrigger render={<Button variant="outline" />}>
              Inherited delay
            </HybridTooltipTrigger>
            <HybridTooltipContent>Inherited delay content</HybridTooltipContent>
          </HybridTooltip>
          <HybridTooltip surface="popover">
            <HybridTooltipTrigger
              delay={500}
              render={<Button variant="outline" />}
            >
              Overridden delay
            </HybridTooltipTrigger>
            <HybridTooltipContent>
              Overridden delay content
            </HybridTooltipContent>
          </HybridTooltip>
        </div>
      </HybridTooltipProvider>,
    )

    const inheritedBtn = page.getByRole("button", { name: "Inherited delay" })
    let inheritedEnteredAt = 0
    inheritedBtn.element().addEventListener(
      "pointerenter",
      () => {
        inheritedEnteredAt = performance.now()
      },
      { once: true },
    )
    await inheritedBtn.hover()
    await expect
      .element(page.getByText("Inherited delay content"))
      .toBeVisible()
    expect(inheritedEnteredAt).toBeGreaterThan(0)
    expect(performance.now() - inheritedEnteredAt).toBeLessThan(220)

    await moveMouseTo(5, 5)
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    await page.getByRole("button", { name: "Overridden delay" }).hover()
    await waitMs(100)
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    await expect
      .element(page.getByText("Overridden delay content"))
      .toBeVisible()
    await providerDelayView.unmount()

    // 5. Dev warning on <a href> or clickable button inside <HybridTooltip> on popover (one-time; suppressed for aria-disabled="true").
    warnSpy.mockClear()
    const warnView = await render(
      <div className="flex items-center gap-6 p-24">
        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            nativeButton={false}
            render={<a href="#warn-link" />}
          >
            Misused link
          </HybridTooltipTrigger>
          <HybridTooltipContent>Link help</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            render={<Button variant="outline" onClick={() => {}} />}
          >
            Misused button
          </HybridTooltipTrigger>
          <HybridTooltipContent>Button help</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            render={
              <Button
                variant="outline"
                aria-disabled="true"
                onClick={() => {}}
              />
            }
          >
            Disabled explained
          </HybridTooltipTrigger>
          <HybridTooltipContent>Why disabled</HybridTooltipContent>
        </HybridTooltip>
      </div>,
    )

    await nextFrames(3)
    const hybridWarnings = warnSpy.mock.calls
      .map(([msg]) => String(msg))
      .filter((msg) => msg.includes("<HybridActionTooltip>"))

    // Exactly 2 one-time warnings: one for Misused link, one for Misused button, zero for aria-disabled="true".
    expect(hybridWarnings).toHaveLength(2)

    // Re-rendering does not emit duplicate warnings.
    await warnView.rerender(
      <div className="flex items-center gap-6 p-24">
        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            nativeButton={false}
            render={<a href="#warn-link" />}
          >
            Misused link updated
          </HybridTooltipTrigger>
          <HybridTooltipContent>Link help</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            render={<Button variant="outline" onClick={() => {}} />}
          >
            Misused button updated
          </HybridTooltipTrigger>
          <HybridTooltipContent>Button help</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger
            render={
              <Button
                variant="outline"
                aria-disabled="true"
                onClick={() => {}}
              />
            }
          >
            Disabled explained
          </HybridTooltipTrigger>
          <HybridTooltipContent>Why disabled</HybridTooltipContent>
        </HybridTooltip>
      </div>,
    )
    await nextFrames(2)

    const warningsAfterRerender = warnSpy.mock.calls
      .map(([msg]) => String(msg))
      .filter((msg) => msg.includes("<HybridActionTooltip>"))
    expect(warningsAfterRerender).toHaveLength(2)

    await warnView.unmount()
  })

  it("hydrates SSR renderToString markup cleanly with zero warnings on fine and coarse clients and renders HybridTooltipDemo with zero axe-core violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Hydrate into a coarse-pointer client from default SSR ("fine") HTML -> zero React hydration warnings.
    const ssrElement = (
      <div className="p-24">
        <HybridTooltip>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Hydrated infotip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Hydrated help</HybridTooltipContent>
        </HybridTooltip>
      </div>
    )

    const ssrHtml = renderToString(ssrElement)
    expect(ssrHtml).toContain('data-slot="tooltip-trigger"')
    expect(ssrHtml).toContain('data-surface="tooltip"')

    await emulateCoarseTouch(390, 844, { setViewport: false, settleFrames: 0 })

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)
    activeContainers.push(container)

    const root = hydrateRoot(container, ssrElement)
    activeHydratedRoots.push(root)

    // Reconciles cleanly to coarse Popover without hydration warnings.
    const hydratedTrigger = page.getByRole("button", {
      name: "Hydrated infotip",
    })
    await expect
      .element(hydratedTrigger)
      .toHaveAttribute("data-surface", "popover")
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    root.unmount()
    container.remove()
    activeHydratedRoots.pop()
    activeContainers.pop()

    // Reset to fine pointer and verify HybridTooltipDemo end-to-end + axe-core.
    await resetEmulation()
    const demoView = await render(
      <main className="p-24">
        <HybridTooltipDemo />
      </main>,
    )

    await page.getByRole("button", { name: "Billing cycle details" }).hover()
    await expect
      .element(
        page.getByText(
          "Invoices renew on the first day of each billing period.",
        ),
      )
      .toBeVisible()

    const archiveButton = page.getByRole("button", { name: "Archive (0)" })
    await archiveButton.click()
    await expect
      .element(page.getByRole("button", { name: "Archive (1)" }))
      .toBeVisible()

    const docsLink = page.getByRole("link", { name: "Documentation" })
    await expect
      .element(docsLink)
      .toHaveAttribute("href", "#hybrid-tooltip-docs")

    const axeResults = await runPortalAxe()
    expect(axeResults.violations).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await demoView.unmount()
  })

  it("supports typed Tooltip.Handle payloads on HybridActionTooltipTrigger and warns once in dev when nested inside HybridTooltip", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const handle = TooltipPrimitive.createHandle<{
      readonly shortcut: string
    }>()

    const validView = await render(
      <main className="flex items-center gap-6 p-24">
        <HybridActionTooltipTrigger
          handle={handle}
          payload={{ shortcut: "Cmd+S" }}
          delay={0}
          render={<Button variant="outline" />}
        >
          Save action
        </HybridActionTooltipTrigger>
        <HybridActionTooltipTrigger
          handle={handle}
          payload={{ shortcut: "Cmd+K" }}
          delay={0}
          render={<Button variant="outline" />}
        >
          Command action
        </HybridActionTooltipTrigger>
        <HybridActionTooltip handle={handle}>
          {({ payload }) => (
            <HybridTooltipContent>
              {payload?.shortcut ?? "None"}
            </HybridTooltipContent>
          )}
        </HybridActionTooltip>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Save action" }).hover()
      await expect
        .element(page.getByText("Cmd+S"))
        .toHaveAttribute("data-surface", "tooltip")

      await page.getByRole("button", { name: "Command action" }).hover()
      await expect
        .element(page.getByText("Cmd+K"))
        .toHaveAttribute("data-surface", "tooltip")

      expect((await runPortalAxe()).violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await validView.unmount()
    }

    // Misuse: HybridActionTooltipTrigger nested inside HybridTooltip emits a one-time dev warning on both tooltip and popover surfaces without throwing.
    warnSpy.mockClear()
    const nestedView = await render(
      <main className="flex items-center gap-6 p-24">
        <HybridTooltip surface="tooltip">
          <HybridActionTooltipTrigger
            delay={0}
            render={<Button variant="outline" />}
          >
            Nested on tooltip
          </HybridActionTooltipTrigger>
          <HybridTooltipContent>Nested tooltip body</HybridTooltipContent>
        </HybridTooltip>

        <HybridTooltip surface="popover">
          <HybridActionTooltipTrigger
            delay={0}
            render={<Button variant="outline" />}
          >
            Nested on popover
          </HybridActionTooltipTrigger>
          <HybridTooltipContent>Nested popover body</HybridTooltipContent>
        </HybridTooltip>
      </main>,
    )

    try {
      await nextFrames(3)
      const nestingWarnings = warnSpy.mock.calls
        .map(([msg]) => String(msg))
        .filter((msg) => msg.includes("HybridActionTooltipTrigger"))
      expect(nestingWarnings).toHaveLength(2)

      // Re-rendering does not emit duplicate warnings
      await nestedView.rerender(
        <main className="flex items-center gap-6 p-24">
          <HybridTooltip surface="tooltip">
            <HybridActionTooltipTrigger
              delay={0}
              render={<Button variant="outline" />}
            >
              Nested on tooltip updated
            </HybridActionTooltipTrigger>
            <HybridTooltipContent>Nested tooltip body</HybridTooltipContent>
          </HybridTooltip>

          <HybridTooltip surface="popover">
            <HybridActionTooltipTrigger
              delay={0}
              render={<Button variant="outline" />}
            >
              Nested on popover updated
            </HybridActionTooltipTrigger>
            <HybridTooltipContent>Nested popover body</HybridTooltipContent>
          </HybridTooltip>
        </main>,
      )
      await nextFrames(2)
      const warningsAfterRerender = warnSpy.mock.calls
        .map(([msg]) => String(msg))
        .filter((msg) => msg.includes("HybridActionTooltipTrigger"))
      expect(warningsAfterRerender).toHaveLength(2)
      expect(errorSpy).not.toHaveBeenCalled()
    } finally {
      await nestedView.unmount()
    }
  })

  it("renders HybridTooltipDemo with bordered Documentation link, 44px coarse infotip target, and live Surface badges", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const view = await render(
      <main className="p-8">
        <ResponsiveProvider inputCapability="fine">
          <HybridTooltipDemo />
        </ResponsiveProvider>
      </main>,
    )

    try {
      const docsLink = page.getByRole("link", { name: "Documentation" })
      await expect.element(docsLink).toBeVisible()
      const docsStyle = getComputedStyle(docsLink.element())
      expect(
        Number.parseFloat(docsStyle.borderTopWidth),
      ).toBeGreaterThanOrEqual(1)
      expect(docsStyle.borderTopColor).not.toBe("rgba(0, 0, 0, 0)")

      await expect.element(page.getByText(/fine \(hover\)/i)).toBeVisible()
      const infoTrigger = page.getByRole("button", {
        name: "Billing cycle details",
      })
      await expect
        .element(infoTrigger)
        .toHaveAttribute("data-surface", "tooltip")

      // Verify all three live surface badges update when switching to coarse
      const badgesBefore = Array.from(
        document.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
      ).map((el) => el.textContent?.trim())
      expect(badgesBefore).toContain("Tooltip")
      expect(badgesBefore).toContain("Popover")
      expect(badgesBefore).toContain("Tooltip (locked)")

      await view.rerender(
        <main className="p-8">
          <ResponsiveProvider inputCapability="coarse">
            <HybridTooltipDemo />
          </ResponsiveProvider>
        </main>,
      )

      await expect.element(page.getByText(/coarse \(touch\)/i)).toBeVisible()
      await expect
        .element(infoTrigger)
        .toHaveAttribute("data-surface", "popover")

      const badgesAfter = Array.from(
        document.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
      ).map((el) => el.textContent?.trim())
      expect(badgesAfter).not.toContain("Tooltip")
      expect(badgesAfter.filter((text) => text === "Popover")).toHaveLength(2)
      expect(badgesAfter).toContain("Tooltip (locked)")

      const coarseRect = infoTrigger.element().getBoundingClientRect()
      expect(coarseRect.width).toBeGreaterThanOrEqual(44)
      expect(coarseRect.height).toBeGreaterThanOrEqual(44)

      await infoTrigger.click()
      await expect
        .element(
          page.getByText(
            "Invoices renew on the first day of each billing period.",
          ),
        )
        .toHaveAttribute("data-surface", "popover")

      expect((await runPortalAxe()).violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("wires aria-labelledby on coarse popover dialogs for element-form and function-form custom render trigger ids without sticky feedback loops", async () => {
    await emulateCoarseTouch(390, 844, { setViewport: false, settleFrames: 0 })

    type RenderMode =
      "element-id" | "fn-id-a" | "fn-id-b" | "fn-default" | "none"

    function CustomRenderIdHarness({ mode }: { readonly mode: RenderMode }) {
      const renderProp =
        mode === "element-id" ? (
          <Button variant="outline" id="custom-el-trigger" />
        ) : mode === "fn-id-a" ? (
          (props: HTMLProps) => (
            <button type="button" {...props} id="custom-fn-trigger-a" />
          )
        ) : mode === "fn-id-b" ? (
          (props: HTMLProps) => (
            <button type="button" {...props} id="custom-fn-trigger-b" />
          )
        ) : mode === "fn-default" ? (
          (props: HTMLProps) => <button type="button" {...props} />
        ) : undefined

      return (
        <main className="p-24">
          <HybridTooltip defaultOpen>
            <HybridTooltipTrigger render={renderProp}>
              Custom ID infotip
            </HybridTooltipTrigger>
            <HybridTooltipContent>Accessible tooltip copy</HybridTooltipContent>
          </HybridTooltip>
        </main>
      )
    }

    const view = await render(<CustomRenderIdHarness mode="element-id" />)
    try {
      const trigger = page.getByRole("button", { name: "Custom ID infotip" })
      const dialog = page.getByRole("dialog")
      await expect.element(dialog).toBeVisible()

      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .toBe("custom-el-trigger")
      expect(
        document.getElementById(
          dialog.element().getAttribute("aria-labelledby") ?? "",
        ),
      ).toBe(trigger.element())
      expect((await runAxe(document.body)).violations).toEqual([])

      await view.rerender(<CustomRenderIdHarness mode="fn-id-a" />)
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .toBe("custom-fn-trigger-a")
      expect(
        document.getElementById(
          dialog.element().getAttribute("aria-labelledby") ?? "",
        ),
      ).toBe(trigger.element())

      await view.rerender(<CustomRenderIdHarness mode="fn-id-b" />)
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .toBe("custom-fn-trigger-b")
      expect(
        document.getElementById(
          dialog.element().getAttribute("aria-labelledby") ?? "",
        ),
      ).toBe(trigger.element())

      // Removing the id override must NOT keep stale "custom-fn-trigger-b"
      await view.rerender(<CustomRenderIdHarness mode="fn-default" />)
      await expect
        .poll(() => trigger.element().id)
        .not.toBe("custom-fn-trigger-b")
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .toBe(trigger.element().id)
      expect(
        document.getElementById(
          dialog.element().getAttribute("aria-labelledby") ?? "",
        ),
      ).toBe(trigger.element())

      await view.rerender(<CustomRenderIdHarness mode="none" />)
      await expect
        .poll(() => dialog.element().getAttribute("aria-labelledby"))
        .toBe(trigger.element().id)
      expect(
        document.getElementById(
          dialog.element().getAttribute("aria-labelledby") ?? "",
        ),
      ).toBe(trigger.element())
    } finally {
      await view.unmount()
    }
  })

  it("keeps disabled + defaultOpen closed on mount and stays closed deterministically when re-enabled without user interaction", async () => {
    function ReenableHarness({
      surface,
      disabled,
    }: {
      readonly surface: "tooltip" | "popover"
      readonly disabled: boolean
    }) {
      return (
        <main className="p-24">
          <HybridTooltip surface={surface} disabled={disabled} defaultOpen>
            <HybridTooltipTrigger
              delay={0}
              render={<Button variant="outline" />}
            >
              Reenable {surface}
            </HybridTooltipTrigger>
            <HybridTooltipContent>Reenable {surface} copy</HybridTooltipContent>
          </HybridTooltip>
        </main>
      )
    }

    for (const surface of ["popover", "tooltip"] as const) {
      const view = await render(
        <ReenableHarness surface={surface} disabled={true} />,
      )
      try {
        await nextFrames(2)
        const selector =
          surface === "popover"
            ? '[data-slot="popover-content"]'
            : '[data-slot="tooltip-content"]'
        expect(document.querySelector(selector)).toBeNull()

        // Re-enable without any user interaction -> must NOT spontaneously pop open.
        await view.rerender(
          <ReenableHarness surface={surface} disabled={false} />,
        )
        await nextFrames(3)
        expect(document.querySelector(selector)).toBeNull()

        // User interaction after re-enabling opens normally.
        const trigger = page.getByRole("button", {
          name: `Reenable ${surface}`,
        })
        if (surface === "popover") {
          await trigger.click()
        } else {
          await moveMouseTo(5, 5)
          await trigger.hover()
        }
        await expect
          .element(page.getByText(`Reenable ${surface} copy`))
          .toBeVisible()
      } finally {
        await view.unmount()
      }
    }
  })

  it("avoids Pass-2 root commit for explicit static trigger id on Popover Surface while preserving aria-labelledby wiring", async () => {
    let rootChildRenders = 0
    const RootRenderProbe = memo(function RootRenderProbe() {
      rootChildRenders += 1
      return null
    })

    const view = await render(
      <main className="p-24">
        <HybridTooltip surface="popover">
          <RootRenderProbe />
          <HybridTooltipTrigger
            id="static-trigger-id"
            render={<Button variant="outline" />}
          >
            Static info
          </HybridTooltipTrigger>
          <HybridTooltipContent>Static popover details</HybridTooltipContent>
        </HybridTooltip>
      </main>,
    )

    try {
      await nextFrames(3)
      expect(rootChildRenders).toBe(1)
      await page.getByRole("button", { name: "Static info" }).click()
      const popup = page.getByRole("dialog", { name: "Static info" })
      await expect.element(popup).toBeVisible()
      await expect
        .element(popup)
        .toHaveAttribute("aria-labelledby", "static-trigger-id")
    } finally {
      await view.unmount()
    }
  })
})
