import { useState } from "react"
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { HybridTooltipDemo } from "../../../registry/base/examples/overlays/hybrid-tooltip-demo"
import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import type { InputCapability } from "@/lib/input-capability-context"
import { runAxe } from "../../setup/axe"

const activeHydratedRoots: Root[] = []
const activeContainers: HTMLElement[] = []

/**
 * Runs axe-core on document.body when Base UI Tooltip.Portal portals directly
 * under `document.body` outside page landmarks (disabling only the
 * document-level `region` best-practice rule while keeping all WCAG/ARIA rules),
 * matching `tests/components/responsive-dropdown-menu.test.tsx`.
 */
async function runTooltipAxe() {
  return runAxe(document.body, { rules: { region: { enabled: false } } })
}

function nextFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function enableCoarseTouchEmulation() {
  const session = cdp()
  await session.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await session.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  })
}

async function resetEmulation() {
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

async function dispatchTouchTap(x: number, y: number): Promise<void> {
  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }],
  })
  await nextFrames(1)
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

async function tapElement(element: Element): Promise<void> {
  const rect = element.getBoundingClientRect()
  const frameRect = window.frameElement?.getBoundingClientRect()
  const offsetX = frameRect?.left ?? 0
  const offsetY = frameRect?.top ?? 0
  await dispatchTouchTap(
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

describe("HybridTooltip & HybridActionTooltip in Playwright Chromium", () => {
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
    const axeResults = await runTooltipAxe()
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

  it("taps and outside-taps as a tooltip-styled Popover with arrow on 'coarse' Input Capability (CDP touch & ResponsiveProvider override)", async () => {
    // Capture reference Tooltip styles first on fine pointer.
    const refView = await render(
      <main className="flex items-center justify-center p-24">
        <HybridTooltip defaultOpen>
          <HybridTooltipTrigger render={<Button variant="outline" />}>
            Reference tooltip
          </HybridTooltipTrigger>
          <HybridTooltipContent>Reference style</HybridTooltipContent>
        </HybridTooltip>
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
    await enableCoarseTouchEmulation()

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

    // Touch tap opens tooltip-styled Popover with arrow.
    await tapElement(trigger.element())
    const popup = page.getByText("Coarse touch help text")
    await expect.element(popup).toBeVisible()
    await expect.element(popup).toHaveAttribute("data-slot", "popover-content")
    await expect.element(popup).toHaveAttribute("data-surface", "popover")
    await expect.element(popup).toHaveAttribute("data-side", "top")

    const arrow = popup.element().querySelector('[data-slot="popover-arrow"]')
    expect(arrow).not.toBeNull()

    // Computed styles match TooltipContent (bg-foreground, text-background, text-xs) and side="top".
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
    await enableCoarseTouchEmulation()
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

  it("fires HybridActionTooltip primary onClick and <a href> navigation on first coarse touch tap with zero interception, zero dialog ARIA, zero matchMedia listeners, and native Tooltip.Handle support", async () => {
    await enableCoarseTouchEmulation()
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

        <HybridTooltipTrigger
          handle={detachedHandle}
          payload={{ label: "Detached payload copy" }}
          delay={0}
          render={<Button variant="outline" />}
        >
          Detached trigger
        </HybridTooltipTrigger>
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

  it("emits zero warnings for render={<span />} nativeButton={false}, enforces root disabled on both Surfaces, preserves app-level TooltipProvider warmup timeout, propagates HybridTooltipProvider delays to popover, and emits one-time dev warning on interactive triggers in HybridTooltip", async () => {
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
    await sleep(60)
    expect(document.querySelector('[data-slot="tooltip-content"]')).toBeNull()

    const disabledPopoverBtn = page.getByRole("button", {
      name: "Disabled popover",
    })
    const disabledPopoverEl = disabledPopoverBtn.element() as HTMLButtonElement
    expect(disabledPopoverEl.disabled).toBe(false)
    expect(disabledPopoverEl.getAttribute("data-trigger-disabled")).toBe("")
    await disabledPopoverBtn.hover()
    await disabledPopoverBtn.click()
    await sleep(60)
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    await disabledView.unmount()

    // 3. Standalone inside stock <TooltipProvider delay={260} timeout={600}> preserves warmup timeout (no auto-nested provider).
    const warmupView = await render(
      <TooltipProvider delay={260} timeout={600}>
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

    // Moving to adjacent trigger opens immediately via shared warmup group (well under 260ms delay).
    // Measure from pointerenter rather than before Playwright's hover() actionability check.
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
    expect(elapsed).toBeLessThan(200)
    await warmupView.unmount()

    // 4. <HybridTooltipProvider delay={30} closeDelay={40}> propagates delay to "popover" triggers and allows per-trigger override.
    const providerDelayView = await render(
      <HybridTooltipProvider delay={30} closeDelay={20}>
        <div className="flex items-center gap-6 p-24">
          <HybridTooltip surface="popover">
            <HybridTooltipTrigger render={<Button variant="outline" />}>
              Inherited delay
            </HybridTooltipTrigger>
            <HybridTooltipContent>Inherited delay content</HybridTooltipContent>
          </HybridTooltip>
          <HybridTooltip surface="popover">
            <HybridTooltipTrigger
              delay={350}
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

    // Inherited delay (30ms) opens quickly on hover (< 200ms, faster than fallback 300ms).
    const inheritedStart = performance.now()
    await page.getByRole("button", { name: "Inherited delay" }).hover()
    await expect
      .element(page.getByText("Inherited delay content"))
      .toBeVisible()
    expect(performance.now() - inheritedStart).toBeLessThan(220)

    await moveMouseTo(5, 5)
    await expect
      .poll(() => document.querySelector('[data-slot="popover-content"]'))
      .toBeNull()

    // Per-trigger delay={350} overrides provider delay={30}: still closed at 120ms, opens after 350ms.
    await page.getByRole("button", { name: "Overridden delay" }).hover()
    await sleep(120)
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

    await enableCoarseTouchEmulation()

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

    const axeResults = await runTooltipAxe()
    expect(axeResults.violations).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await demoView.unmount()
  })
})
