import { memo, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { AdaptiveHoverCardDemo } from "../../../registry/shadcn/examples/overlays/adaptive-hover-card-demo"
import { sheetSurface } from "@/components/ui/sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptiveHoverCard,
  AdaptiveHoverCardBody,
  AdaptiveHoverCardClose,
  AdaptiveHoverCardContent,
  AdaptiveHoverCardDescription,
  AdaptiveHoverCardFooter,
  AdaptiveHoverCardHeader,
  AdaptiveHoverCardTitle,
  AdaptiveHoverCardTrigger,
  AdaptiveLinkHoverCard,
  type AdaptiveHoverCardCoarseSurface,
} from "@/components/ui/adaptive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import type { InputCapability } from "@/lib/input-capability-context"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  nextFrames,
  waitMs,
  withHydratedRoot,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await page.viewport(1024, 768)
})

describe("AdaptiveHoverCard in Playwright Chromium", () => {
  it("hydrates SSR markup with zero warnings on fine, coarse, and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Desktop fine -> hover-card
    await page.viewport(1200, 800)
    const desktopElement = (
      <ResponsiveProvider inputCapability="fine">
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger delay={10} closeDelay={10}>
            Hydrate fine
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardHeader>
              <AdaptiveHoverCardTitle>Fine preview</AdaptiveHoverCardTitle>
            </AdaptiveHoverCardHeader>
            <p>Hydrated fine body</p>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>
    )

    await withHydratedRoot(desktopElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      // Ensure the pointer starts outside the top-left trigger before hovering so
      // a prior file's final click near (0, 0) cannot suppress pointerenter.
      await userEvent.hover(document.body, { position: { x: 400, y: 400 } })
      await userEvent.hover(page.getByRole("button", { name: "Hydrate fine" }))
      await expect.element(page.getByText("Hydrated fine body")).toBeVisible()
      expect(
        document
          .querySelector('[data-slot="hover-card-content"]')
          ?.getAttribute("data-surface"),
      ).toBe("hover-card")
    })

    // 2. Desktop coarse -> popover
    const coarseElement = (
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="coarse">
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger>Hydrate coarse</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Coarse preview</AdaptiveHoverCardTitle>
            <p>Hydrated coarse body</p>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>
    )

    await withHydratedRoot(coarseElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrate coarse" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Coarse preview" }))
        .toHaveAttribute("data-surface", "popover")
    })

    // 3. Mobile -> drawer
    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base" inputCapability="fine">
        <AdaptiveHoverCard>
          <AdaptiveHoverCardTrigger>Hydrate mobile</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>Mobile preview</AdaptiveHoverCardTitle>
            <p>Hydrated mobile body</p>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>
    )

    await withHydratedRoot(mobileElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrate mobile" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Mobile preview" }))
        .toHaveAttribute("data-surface", "drawer")
    })
  })

  it("verifies 2-axis matrix: 600ms/300ms + safePolygon, dual-modality Popover, coarseSurface escalation, and Stage 1 Drawer lock", async () => {
    await page.viewport(1200, 800)

    // 1. md+ fine: default 600ms open delay, 300ms close delay, safePolygon keeps popup open while moving cursor onto card
    const fineView = await render(
      <div className="flex min-h-80 items-start justify-center gap-8 pt-10">
        <ResponsiveProvider inputCapability="fine">
          <AdaptiveHoverCard>
            <AdaptiveHoverCardTrigger>@ada_timing</AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardHeader>
                <AdaptiveHoverCardTitle>Ada Timing</AdaptiveHoverCardTitle>
              </AdaptiveHoverCardHeader>
              <AdaptiveHoverCardBody>
                <p>Default 600ms hover card</p>
              </AdaptiveHoverCardBody>
            </AdaptiveHoverCardContent>
          </AdaptiveHoverCard>
        </ResponsiveProvider>
        <Button type="button">Away target</Button>
      </div>,
    )

    const fineTrigger = page.getByRole("button", { name: "@ada_timing" })
    expect(fineTrigger.element().tagName).toBe("BUTTON")
    expect(fineTrigger.element().getAttribute("type")).toBe("button")
    await expect
      .element(fineTrigger)
      .toHaveAttribute("data-slot", "hover-card-trigger")
    await expect
      .element(fineTrigger)
      .toHaveAttribute("data-surface", "hover-card")

    await userEvent.hover(fineTrigger)
    // After 150ms (< 600ms), PreviewCard must still be closed
    await waitMs(150)
    expect(
      document.querySelector('[data-slot="hover-card-content"]'),
    ).toBeNull()

    // After default 600ms delay completes, PreviewCard opens
    await expect
      .element(page.getByText("Default 600ms hover card"))
      .toBeVisible()
    const hoverCardPopup = document.querySelector(
      '[data-slot="hover-card-content"]',
    ) as HTMLElement
    expect(hoverCardPopup).not.toBeNull()
    expect(hoverCardPopup.getAttribute("data-surface")).toBe("hover-card")
    const hoverCardWidth = parseFloat(getComputedStyle(hoverCardPopup).width)
    expect(hoverCardWidth).toBeGreaterThan(0)

    // Moving pointer from trigger into popup (safePolygon) keeps it open
    await userEvent.hover(page.getByText("Default 600ms hover card"))
    await waitMs(380)
    await expect
      .element(page.getByText("Default 600ms hover card"))
      .toBeVisible()

    await userEvent.hover(page.getByRole("button", { name: "Away target" }))
    await waitMs(50)
    expect(
      document.querySelector('[data-slot="hover-card-content"]'),
    ).not.toBeNull()
    await expect
      .element(page.getByText("Default 600ms hover card"))
      .not.toBeInTheDocument()
    await fineView.unmount()

    // 2. md+ coarse: dual-modality Popover (w-64, responds to BOTH click/tap and mouse hover)
    const coarseView = await render(
      <div className="flex min-h-80 items-start justify-center gap-8 pt-10">
        <ResponsiveProvider inputCapability="coarse">
          <AdaptiveHoverCard>
            <AdaptiveHoverCardTrigger delay={30} closeDelay={30}>
              @ada_coarse
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardHeader>
                <AdaptiveHoverCardTitle>Ada Coarse</AdaptiveHoverCardTitle>
              </AdaptiveHoverCardHeader>
              <AdaptiveHoverCardBody>
                <p>Dual modality popover</p>
              </AdaptiveHoverCardBody>
              <AdaptiveHoverCardFooter>
                <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                  Dismiss coarse
                </AdaptiveHoverCardClose>
              </AdaptiveHoverCardFooter>
            </AdaptiveHoverCardContent>
          </AdaptiveHoverCard>
        </ResponsiveProvider>
        <Button type="button">Outside coarse</Button>
      </div>,
    )

    const coarseTrigger = page.getByRole("button", { name: "@ada_coarse" })
    await expect
      .element(coarseTrigger)
      .toHaveAttribute("data-slot", "popover-trigger")
    await expect
      .element(coarseTrigger)
      .toHaveAttribute("data-surface", "popover")

    // Hover opens dual-modality Popover (iPad + trackpad)
    await userEvent.hover(coarseTrigger)
    const coarsePopover = page.getByRole("dialog", { name: "Ada Coarse" })
    await expect.element(coarsePopover).toBeVisible()
    await expect
      .element(coarsePopover)
      .toHaveAttribute("data-surface", "popover")
    expect(
      Math.abs(
        parseFloat(getComputedStyle(coarsePopover.element()).width) -
          hoverCardWidth,
      ),
    ).toBeLessThanOrEqual(1)

    // Move away -> closes on hover leave
    await userEvent.hover(page.getByRole("button", { name: "Outside coarse" }))
    await expect.element(coarsePopover).not.toBeInTheDocument()

    // Click/tap also opens Popover
    await coarseTrigger.click()
    await expect.element(coarsePopover).toBeVisible()
    await page.getByRole("button", { name: "Dismiss coarse" }).click()
    await expect.element(coarsePopover).not.toBeInTheDocument()
    await coarseView.unmount()

    // 3. coarseSurface escalation to Drawer and Sheet, and Stage 1 Drawer never downgraded
    let setCapabilityControl: ((next: InputCapability) => void) | null = null
    let setCoarseSurfaceControl:
      ((next: AdaptiveHoverCardCoarseSurface) => void) | null = null

    function MatrixHarness() {
      const [capability, setCapability] = useState<InputCapability>("coarse")
      const [coarseSurface, setCoarseSurface] =
        useState<AdaptiveHoverCardCoarseSurface>("sheet-left")

      setCapabilityControl = setCapability
      setCoarseSurfaceControl = setCoarseSurface

      return (
        <ResponsiveProvider inputCapability={capability}>
          <AdaptiveHoverCard
            sheetSurface={sheetSurface}
            responsive="md"
            coarseSurface={coarseSurface}
            defaultOpen
          >
            <AdaptiveHoverCardTrigger>Matrix trigger</AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardTitle>Matrix card</AdaptiveHoverCardTitle>
              <p>Matrix body</p>
            </AdaptiveHoverCardContent>
          </AdaptiveHoverCard>
        </ResponsiveProvider>
      )
    }

    const matrixView = await render(<MatrixHarness />)

    // md+ coarse + coarseSurface="sheet-left" -> Sheet left
    const matrixDialog = page.getByRole("dialog", { name: "Matrix card" })
    await expect.element(matrixDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(matrixDialog).toHaveAttribute("data-edge", "left")

    // Switch coarseSurface -> drawer bottom
    setCoarseSurfaceControl!("drawer-bottom")
    await expect.element(matrixDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(matrixDialog).toHaveAttribute("data-edge", "bottom")

    // Switch coarseSurface -> popover, then resize < md -> Stage 1 Drawer MUST NOT downgrade regardless of Input Capability
    setCoarseSurfaceControl!("popover")
    await expect
      .element(matrixDialog)
      .toHaveAttribute("data-surface", "popover")

    await page.viewport(390, 844)
    await expect.element(matrixDialog).toHaveAttribute("data-surface", "drawer")

    // Toggle capability to fine while < md -> Stage 1 Drawer stays Drawer
    setCapabilityControl!("fine")
    await nextFrames(2)
    await expect.element(matrixDialog).toHaveAttribute("data-surface", "drawer")

    await matrixView.unmount()
  })

  it("keeps AdaptiveLinkHoverCard native on coarse touch and intercepts only unmodified primary clicks when opted in", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const matchMediaQueries: string[] = []
    const originalMatchMedia = window.matchMedia.bind(window)
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
      matchMediaQueries.push(query)
      return originalMatchMedia(query)
    })

    // 1. Default AdaptiveLinkHoverCard on coarse touch: native <a href>, zero aria-haspopup="dialog", zero viewport (min-width) queries, no click interception
    let defaultClickWasPrevented: boolean | null = null
    const defaultLinkView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <div
          onClick={(event) => {
            defaultClickWasPrevented = event.defaultPrevented
            event.preventDefault()
          }}
        >
          <AdaptiveLinkHoverCard>
            <AdaptiveHoverCardTrigger href="https://example.com/native">
              Native link trigger
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardTitle>Native preview</AdaptiveHoverCardTitle>
              <p>Should not intercept coarse tap</p>
            </AdaptiveHoverCardContent>
          </AdaptiveLinkHoverCard>
        </div>
      </ResponsiveProvider>,
    )

    const nativeLink = page.getByRole("link", { name: "Native link trigger" })
    expect(nativeLink.element().tagName).toBe("A")
    expect(nativeLink.element().getAttribute("href")).toBe(
      "https://example.com/native",
    )
    expect(nativeLink.element().getAttribute("aria-haspopup")).toBeNull()
    expect(matchMediaQueries.filter((q) => q.includes("min-width"))).toEqual([])

    await nativeLink.click()
    expect(defaultClickWasPrevented).toBe(false)
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    expect(
      document.querySelector('[data-slot="hover-card-content"]'),
    ).toBeNull()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await defaultLinkView.unmount()

    // 2. Opted-in AdaptiveLinkHoverCard on coarse Popover: plain click calls preventDefault() and opens, Cmd/Ctrl/Shift/middle-click pass through without opening
    const clickPreventedLog: Array<{
      readonly label: string
      readonly prevented: boolean
    }> = []
    let currentClickLabel = ""

    const optedInView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <div
          onClick={(event) => {
            clickPreventedLog.push({
              label: currentClickLabel,
              prevented: event.defaultPrevented,
            })
            event.preventDefault()
          }}
        >
          <AdaptiveLinkHoverCard responsive="md" coarseSurface="popover">
            <AdaptiveHoverCardTrigger href="https://example.com/opted-in">
              Opted-in link trigger
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>
              <AdaptiveHoverCardTitle>Opted-in preview</AdaptiveHoverCardTitle>
              <a href="https://example.com/opted-in">Visit destination</a>
              <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                Close link card
              </AdaptiveHoverCardClose>
            </AdaptiveHoverCardContent>
          </AdaptiveLinkHoverCard>
        </div>
      </ResponsiveProvider>,
    )

    const optedTriggerEl = document.querySelector(
      '[data-slot="popover-trigger"]',
    ) as HTMLAnchorElement
    expect(optedTriggerEl).not.toBeNull()
    expect(optedTriggerEl.tagName).toBe("A")
    expect(optedTriggerEl.getAttribute("href")).toBe(
      "https://example.com/opted-in",
    )

    const modifiedEvents: Array<{
      readonly label: string
      readonly init: MouseEventInit
    }> = [
      {
        label: "meta",
        init: { bubbles: true, cancelable: true, button: 0, metaKey: true },
      },
      {
        label: "ctrl",
        init: { bubbles: true, cancelable: true, button: 0, ctrlKey: true },
      },
      {
        label: "shift",
        init: { bubbles: true, cancelable: true, button: 0, shiftKey: true },
      },
      {
        label: "middle",
        init: { bubbles: true, cancelable: true, button: 1 },
      },
    ]

    for (const { label, init } of modifiedEvents) {
      currentClickLabel = label
      optedTriggerEl.dispatchEvent(new MouseEvent("click", init))
      await nextFrames(2)
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    }

    expect(clickPreventedLog).toEqual([
      { label: "meta", prevented: false },
      { label: "ctrl", prevented: false },
      { label: "shift", prevented: false },
      { label: "middle", prevented: false },
    ])

    currentClickLabel = "plain"
    optedTriggerEl.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
    )
    const optedDialog = page.getByRole("dialog", { name: "Opted-in preview" })
    await expect.element(optedDialog).toBeVisible()
    await expect.element(optedDialog).toHaveAttribute("data-surface", "popover")
    expect(clickPreventedLog.at(-1)).toEqual({
      label: "plain",
      prevented: true,
    })
    await expect
      .element(page.getByRole("link", { name: "Visit destination" }))
      .toBeVisible()

    await nextFrames(3)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await optedInView.unmount()

    // 3. Opted-in AdaptiveLinkHoverCard WITHOUT a reachable <a href> / [role="link"] emits dev warning
    const missingLinkView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <AdaptiveLinkHoverCard
          responsive="md"
          coarseSurface="popover"
          defaultOpen
        >
          <AdaptiveHoverCardTrigger href="https://example.com/missing">
            Missing inner link
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardTitle>No inner link</AdaptiveHoverCardTitle>
            <p>No way to navigate</p>
          </AdaptiveHoverCardContent>
        </AdaptiveLinkHoverCard>
      </ResponsiveProvider>,
    )

    await expect
      .element(page.getByRole("dialog", { name: "No inner link" }))
      .toBeVisible()
    await nextFrames(3)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveLinkHoverCard")
    expect(warnSpy.mock.calls[0]?.[0]).toContain("<a href>")
    await missingLinkView.unmount()
  })

  it("enforces 4-Surface hygiene, div Title, Close, finalFocus, dev warnings, and zero axe violations", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(1200, 800)

    let setCapabilityControl: ((next: InputCapability) => void) | null = null

    function FourSurfaceHarness() {
      const [capability, setCapability] = useState<InputCapability>("fine")
      setCapabilityControl = setCapability

      return (
        <main className="flex flex-col items-center gap-4 p-8">
          <ResponsiveProvider inputCapability={capability}>
            <AdaptiveHoverCard
              sheetSurface={sheetSurface}
              responsive={{
                base: "drawer-bottom",
                sm: "sheet-right",
                lg: "hover-card",
              }}
              coarseSurface="popover"
            >
              <AdaptiveHoverCardTrigger
                delay={10}
                closeDelay={10}
                nativeButton={true}
              >
                Four-surface author
              </AdaptiveHoverCardTrigger>
              <AdaptiveHoverCardContent
                side="left"
                align="start"
                sideOffset={8}
                alignOffset={2}
                showCloseButton={false}
              >
                <AdaptiveHoverCardHeader>
                  <AdaptiveHoverCardTitle>Grace Hopper</AdaptiveHoverCardTitle>
                  <AdaptiveHoverCardDescription>
                    Compiler pioneer
                  </AdaptiveHoverCardDescription>
                </AdaptiveHoverCardHeader>
                <AdaptiveHoverCardBody>
                  <p>Built the first linker and COBOL.</p>
                </AdaptiveHoverCardBody>
                <AdaptiveHoverCardFooter>
                  <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                    Close profile
                  </AdaptiveHoverCardClose>
                </AdaptiveHoverCardFooter>
              </AdaptiveHoverCardContent>
            </AdaptiveHoverCard>
          </ResponsiveProvider>
        </main>
      )
    }

    const view = await render(<FourSurfaceHarness />)
    const trigger = page.getByRole("button", { name: "Four-surface author" })

    // Verify nativeButton is stripped on hover-card
    expect(trigger.element().hasAttribute("nativebutton")).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()

    // Open on hover-card (>= lg, fine)
    await userEvent.hover(trigger)
    await expect
      .element(page.getByText("Built the first linker and COBOL."))
      .toBeVisible()
    const hoverCardPopup = document.querySelector(
      '[data-slot="hover-card-content"]',
    ) as HTMLElement
    expect(hoverCardPopup).not.toBeNull()
    expect(hoverCardPopup.getAttribute("data-surface")).toBe("hover-card")
    // Title renders as <div> (zero stray heading inside hover-card)
    const hoverCardTitle = document.querySelector(
      '[data-slot="adaptive-hover-card-title"]',
    ) as HTMLElement
    expect(hoverCardTitle).not.toBeNull()
    expect(hoverCardTitle.tagName).toBe("DIV")
    expect(hoverCardPopup.querySelector("h1, h2, h3, h4, h5, h6")).toBeNull()
    expect((await runPortalAxe()).violations).toEqual([])

    // Close via AdaptiveHoverCardClose on hover-card (actionsRef.current?.close())
    await page.getByRole("button", { name: "Close profile" }).click()
    await expect
      .element(page.getByText("Built the first linker and COBOL."))
      .not.toBeInTheDocument()

    // Re-open on hover-card and swap live across all 4 Surfaces: hover-card -> popover -> sheet -> drawer
    await userEvent.hover(trigger)
    await expect
      .element(page.getByText("Built the first linker and COBOL."))
      .toBeVisible()

    // Swap to Popover (lg + coarse) while open (no outside click dismissal)
    setCapabilityControl!("coarse")
    const popoverDialog = page.getByRole("dialog", { name: "Grace Hopper" })
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-surface", "popover")
    expect(
      parseFloat(getComputedStyle(popoverDialog.element()).width),
    ).toBeGreaterThan(0)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Swap to Sheet (sm..lg) while open -> side="left" from Content MUST NOT override Sheet edge="right"
    await page.viewport(720, 800)
    const sheetDialog = page.getByRole("dialog", { name: "Grace Hopper" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "right")
    await expect.element(sheetDialog).toHaveAttribute("data-side", "right")
    // showCloseButton={false} hides Sheet's built-in corner "Close" button while keeping our explicit "Close profile" button
    expect(
      sheetDialog.element().querySelectorAll('[data-slot="sheet-close"]')
        .length,
    ).toBe(1)
    await expect
      .element(page.getByRole("button", { name: "Close", exact: true }))
      .not.toBeInTheDocument()
    const sheetTriggerEl = document.querySelector('[data-slot="sheet-trigger"]')
    expect(sheetTriggerEl?.hasAttribute("openonhover")).toBe(false)
    expect(sheetTriggerEl?.hasAttribute("closedelay")).toBe(false)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Swap to Drawer (< sm) while open -> positioning props stripped
    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", { name: "Grace Hopper" })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("data-edge", "bottom")
    expect(drawerDialog.element().hasAttribute("side")).toBe(false)
    expect(drawerDialog.element().hasAttribute("align")).toBe(false)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Dismiss via Close on Drawer -> restores finalFocus back to trigger
    await page.getByRole("button", { name: "Close profile" }).click()
    await expect.element(drawerDialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
    await view.unmount()

    // 2. Dev warning when <AdaptiveHoverCard> receives href or <a> render
    await page.viewport(1200, 800)
    warnSpy.mockClear()
    const entityHrefView = await render(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger href="https://example.com/bad">
          Accidental href
        </AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <p>Body</p>
        </AdaptiveHoverCardContent>
      </AdaptiveHoverCard>,
    )
    await nextFrames(2)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveHoverCard")
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveLinkHoverCard")
    await entityHrefView.unmount()

    warnSpy.mockClear()
    const entityAnchorRenderView = await render(
      <AdaptiveHoverCard>
        <AdaptiveHoverCardTrigger
          render={<a href="https://example.com/bad-render" />}
        >
          Accidental anchor render
        </AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <p>Body</p>
        </AdaptiveHoverCardContent>
      </AdaptiveHoverCard>,
    )
    await nextFrames(2)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveLinkHoverCard")
    await entityAnchorRenderView.unmount()

    // 3. Inherited modal accessible-name dev warning on unlabeled Drawer
    await page.viewport(390, 844)
    warnSpy.mockClear()
    const unlabeledDrawerView = await render(
      <AdaptiveHoverCard responsive="md" defaultOpen>
        <AdaptiveHoverCardTrigger>Unlabeled trigger</AdaptiveHoverCardTrigger>
        <AdaptiveHoverCardContent>
          <p>Missing accessible title</p>
        </AdaptiveHoverCardContent>
      </AdaptiveHoverCard>,
    )
    await nextFrames(3)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("accessible name")
    await unlabeledDrawerView.unmount()
  })

  it("supports detached handle across live 4-Surface swaps with anchored-trigger guard", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const multiHandle = createAdaptiveOverlayHandle<{
      readonly name: string
    }>()
    let setCapabilityControl: ((next: InputCapability) => void) | null = null

    function DetachedHarness() {
      const [capability, setCapability] = useState<InputCapability>("fine")
      setCapabilityControl = setCapability

      return (
        <div className="flex flex-wrap gap-3 p-8">
          <AdaptiveHoverCardTrigger
            handle={multiHandle}
            id="author-alpha"
            payload={{ name: "Alpha Author" }}
            delay={10}
            closeDelay={10}
          >
            @alpha
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardTrigger
            handle={multiHandle}
            id="author-beta"
            payload={{ name: "Beta Author" }}
            delay={10}
            closeDelay={10}
          >
            @beta
          </AdaptiveHoverCardTrigger>
          <Button type="button" onClick={() => multiHandle.open("author-beta")}>
            Open Beta
          </Button>
          <Button
            type="button"
            onClick={() =>
              multiHandle.openWithPayload({ name: "Unanchored Author" })
            }
          >
            Open Unanchored
          </Button>
          <ResponsiveProvider inputCapability={capability}>
            <AdaptiveHoverCard
              sheetSurface={sheetSurface}
              handle={multiHandle}
              responsive={{ base: "drawer", sm: "sheet", lg: "hover-card" }}
              coarseSurface="popover"
            >
              {({ payload }) => (
                <AdaptiveHoverCardContent aria-label="Detached author">
                  <p data-testid="detached-author-name">
                    {payload?.name ?? "Empty"}
                  </p>
                  <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                    Close detached
                  </AdaptiveHoverCardClose>
                </AdaptiveHoverCardContent>
              )}
            </AdaptiveHoverCard>
          </ResponsiveProvider>
        </div>
      )
    }

    const multiView = await render(<DetachedHarness />)

    // Imperative open("author-beta") works on hover-card
    await page.getByRole("button", { name: "Open Beta" }).click()
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Beta Author")
    expect(
      document
        .querySelector('[data-slot="hover-card-content"]')
        ?.getAttribute("data-surface"),
    ).toBe("hover-card")

    // Swap live: hover-card -> popover -> sheet -> drawer -> hover-card preserving payload
    setCapabilityControl!("coarse")
    const detachedDialog = page.getByRole("dialog", { name: "Detached author" })
    await expect
      .element(detachedDialog)
      .toHaveAttribute("data-surface", "popover")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Beta Author")

    await page.viewport(720, 800)
    await expect
      .element(detachedDialog)
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Beta Author")

    await page.viewport(390, 844)
    await expect
      .element(detachedDialog)
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Beta Author")

    await page.viewport(1200, 800)
    setCapabilityControl!("fine")
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="hover-card-content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("hover-card")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Beta Author")

    // Close via Escape -> closes and restores focus to @beta
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "@beta" }))
      .toHaveFocus()

    // Unanchored openWithPayload on Drawer -> resizing to hover-card with 2 triggers closes gracefully with dev warning
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "Open Unanchored" }).click()
    await expect
      .element(detachedDialog)
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("detached-author-name"))
      .toHaveTextContent("Unanchored Author")

    warnSpy.mockClear()
    await page.viewport(1200, 800)
    await nextFrames(3)
    expect(multiHandle.isOpen).toBe(false)
    expect(
      document.querySelector('[data-slot="hover-card-content"]'),
    ).toBeNull()
    expect(warnSpy).toHaveBeenCalled()

    // Missing trigger id on hover-card closes gracefully with dev warning (zero throw)
    warnSpy.mockClear()
    expect(() => multiHandle.open("non-existent-id")).not.toThrow()
    await nextFrames(2)
    expect(multiHandle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()
    await multiView.unmount()

    // Lone inline trigger fallback across Drawer -> hover-card with zero warnings
    warnSpy.mockClear()
    await page.viewport(390, 844)
    const loneHandle = createAdaptiveOverlayHandle<{
      readonly summary: string
    }>()

    const loneView = await render(
      <div className="p-8">
        <Button
          type="button"
          onClick={() =>
            loneHandle.openWithPayload({ summary: "Lone summary" })
          }
        >
          Open Lone Card
        </Button>
        <ResponsiveProvider inputCapability="fine">
          <AdaptiveHoverCard handle={loneHandle} responsive="md">
            {({ payload }) => (
              <>
                <AdaptiveHoverCardTrigger>
                  Lone inline author
                </AdaptiveHoverCardTrigger>
                <AdaptiveHoverCardContent aria-label="Lone author card">
                  <p data-testid="lone-author-summary">
                    {payload?.summary ?? "None"}
                  </p>
                </AdaptiveHoverCardContent>
              </>
            )}
          </AdaptiveHoverCard>
        </ResponsiveProvider>
      </div>,
    )

    await page.getByRole("button", { name: "Open Lone Card" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Lone author card" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("lone-author-summary"))
      .toHaveTextContent("Lone summary")

    await page.viewport(1200, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="hover-card-content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("hover-card")
    await expect
      .element(page.getByTestId("lone-author-summary"))
      .toHaveTextContent("Lone summary")
    expect(warnSpy).not.toHaveBeenCalled()
    await loneView.unmount()
  })

  it("renders runnable AdaptiveHoverCardDemo cleanly across desktop, tablet, and phone", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Desktop fine (1440x900)
    await page.viewport(1440, 900)
    const desktopDemo = await render(
      <main className="p-8">
        <ResponsiveProvider inputCapability="fine">
          <AdaptiveHoverCardDemo />
        </ResponsiveProvider>
      </main>,
    )

    await userEvent.hover(page.getByRole("button", { name: "@ada_lovelace" }))
    await expect
      .element(page.getByText("Analytical Engine researcher"))
      .toBeVisible()
    expect((await runPortalAxe()).violations).toEqual([])
    await page.getByRole("button", { name: "Close" }).click()
    await desktopDemo.unmount()

    // Coarse tablet (1024x768)
    await page.viewport(1024, 768)
    const coarseDemo = await render(
      <main className="p-8">
        <ResponsiveProvider inputCapability="coarse">
          <AdaptiveHoverCardDemo />
        </ResponsiveProvider>
      </main>,
    )

    await page.getByRole("button", { name: "@ada_lovelace" }).click()
    const adaPopover = page.getByRole("dialog", { name: "Ada Lovelace" })
    await expect.element(adaPopover).toHaveAttribute("data-surface", "popover")
    expect((await runAxe(document.body)).violations).toEqual([])
    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(adaPopover).not.toBeInTheDocument()

    // Opted-in touch link preview opens Popover with reachable link
    const optedLinkEl = page
      .getByText("shadcn/ui Docs (touch preview)")
      .element()
      .closest("a") as HTMLAnchorElement
    optedLinkEl.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }),
    )
    const shadcnPopover = page.getByRole("dialog", { name: "shadcn/ui" })
    await expect
      .element(shadcnPopover)
      .toHaveAttribute("data-surface", "popover")
    await expect
      .element(page.getByRole("link", { name: "Open ui.shadcn.com" }))
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])
    await page.getByRole("button", { name: "Close" }).click()
    await coarseDemo.unmount()

    // Mobile phone (390x844)
    await page.viewport(390, 844)
    const mobileDemo = await render(
      <main className="p-8">
        <ResponsiveProvider inputCapability="coarse">
          <AdaptiveHoverCardDemo />
        </ResponsiveProvider>
      </main>,
    )

    await page.getByRole("button", { name: "@ada_lovelace" }).click()
    const adaDrawer = page.getByRole("dialog", { name: "Ada Lovelace" })
    await expect.element(adaDrawer).toHaveAttribute("data-surface", "drawer")
    expect((await runAxe(document.body)).violations).toEqual([])
    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(adaDrawer).not.toBeInTheDocument()
    await mobileDemo.unmount()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("routes imperative handle calls directly through the single controller when initially mounted on drawer, sheet, or popover", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    interface CardPayload {
      readonly name: string
    }

    // 1. Initial mount on "drawer" with controlled open + details.cancel() veto
    await page.viewport(390, 844)
    const drawerHandle = createAdaptiveOverlayHandle<CardPayload>()
    const drawerEvents: Array<{
      readonly open: boolean
      readonly canceled: boolean
    }> = []
    let vetoDrawer = true

    function ControlledDrawerFixture() {
      const [open, setOpen] = useState(false)
      return (
        <main className="p-4">
          <output data-testid="drawer-open-state">{String(open)}</output>
          <AdaptiveHoverCardTrigger
            handle={drawerHandle}
            id="drawer-t1"
            payload={{ name: "Ada" }}
          >
            Ada trigger
          </AdaptiveHoverCardTrigger>
          <ResponsiveProvider inputCapability="fine">
            <AdaptiveHoverCard
              handle={drawerHandle}
              responsive="md"
              open={open}
              onOpenChange={(nextOpen, details) => {
                if (vetoDrawer) {
                  details.cancel()
                  drawerEvents.push({ open: nextOpen, canceled: true })
                  return
                }
                drawerEvents.push({ open: nextOpen, canceled: false })
                setOpen(nextOpen)
              }}
            >
              {({ payload }) => (
                <AdaptiveHoverCardContent aria-label="Controlled drawer card">
                  <p data-testid="drawer-payload">{payload?.name ?? "Empty"}</p>
                </AdaptiveHoverCardContent>
              )}
            </AdaptiveHoverCard>
          </ResponsiveProvider>
        </main>
      )
    }

    const drawerView = await render(<ControlledDrawerFixture />)
    try {
      drawerHandle.openWithPayload({ name: "Ada" })
      await nextFrames(3)
      expect(drawerEvents).toEqual([{ open: true, canceled: true }])
      await expect
        .element(page.getByTestId("drawer-open-state"))
        .toHaveTextContent("false")
      expect(
        document.querySelector(
          '[role="dialog"][aria-label="Controlled drawer card"]',
        ),
      ).toBeNull()

      vetoDrawer = false
      drawerHandle.openWithPayload({ name: "Ada" })
      await expect
        .element(page.getByRole("dialog", { name: "Controlled drawer card" }))
        .toHaveAttribute("data-surface", "drawer")
      await expect
        .element(page.getByTestId("drawer-open-state"))
        .toHaveTextContent("true")
      await expect
        .element(page.getByTestId("drawer-payload"))
        .toHaveTextContent("Ada")

      vetoDrawer = true
      drawerHandle.close()
      await nextFrames(3)
      expect(drawerEvents.at(-1)).toEqual({ open: false, canceled: true })
      await expect
        .element(page.getByRole("dialog", { name: "Controlled drawer card" }))
        .toBeVisible()

      vetoDrawer = false
      drawerHandle.close()
      await expect
        .element(page.getByRole("dialog", { name: "Controlled drawer card" }))
        .not.toBeInTheDocument()
      await expect
        .element(page.getByTestId("drawer-open-state"))
        .toHaveTextContent("false")
    } finally {
      await drawerView.unmount()
    }

    // 2. Initial mount on "sheet" with controlled open + handle.open(id) / handle.close()
    await page.viewport(700, 800)
    const sheetHandle = createAdaptiveOverlayHandle<CardPayload>()
    const sheetNotifications: boolean[] = []

    function ControlledSheetFixture() {
      const [open, setOpen] = useState(false)
      return (
        <main className="p-4">
          <AdaptiveHoverCardTrigger
            handle={sheetHandle}
            id="sheet-t1"
            payload={{ name: "Grace" }}
          >
            Grace trigger
          </AdaptiveHoverCardTrigger>
          <ResponsiveProvider inputCapability="fine">
            <AdaptiveHoverCard
              sheetSurface={sheetSurface}
              handle={sheetHandle}
              responsive={{ base: "drawer", sm: "sheet", lg: "hover-card" }}
              open={open}
              onOpenChange={(nextOpen) => {
                sheetNotifications.push(nextOpen)
                setOpen(nextOpen)
              }}
            >
              {({ payload }) => (
                <AdaptiveHoverCardContent aria-label="Controlled sheet card">
                  <p data-testid="sheet-payload">{payload?.name ?? "Empty"}</p>
                </AdaptiveHoverCardContent>
              )}
            </AdaptiveHoverCard>
          </ResponsiveProvider>
        </main>
      )
    }

    const sheetView = await render(<ControlledSheetFixture />)
    try {
      sheetHandle.open("sheet-t1")
      await expect
        .element(page.getByRole("dialog", { name: "Controlled sheet card" }))
        .toHaveAttribute("data-surface", "sheet")
      await expect
        .element(page.getByTestId("sheet-payload"))
        .toHaveTextContent("Grace")
      expect(sheetNotifications).toEqual([true])

      sheetHandle.close()
      await expect
        .element(page.getByRole("dialog", { name: "Controlled sheet card" }))
        .not.toBeInTheDocument()
      expect(sheetNotifications).toEqual([true, false])
    } finally {
      await sheetView.unmount()
    }

    // 3. Initial mount on coarse "popover" with lone-trigger anchor resolution + onOpenChange
    await page.viewport(1200, 800)
    const popoverHandle = createAdaptiveOverlayHandle<CardPayload>()
    const popoverNotifications: boolean[] = []

    const popoverView = await render(
      <main className="p-8">
        <ResponsiveProvider inputCapability="coarse">
          <AdaptiveHoverCard
            handle={popoverHandle}
            responsive="md"
            onOpenChange={(nextOpen) => {
              popoverNotifications.push(nextOpen)
            }}
          >
            {({ payload }) => (
              <>
                <AdaptiveHoverCardTrigger>
                  Lone popover trigger
                </AdaptiveHoverCardTrigger>
                <AdaptiveHoverCardContent aria-label="Coarse popover card">
                  <p data-testid="popover-payload">
                    {payload?.name ?? "Empty"}
                  </p>
                </AdaptiveHoverCardContent>
              </>
            )}
          </AdaptiveHoverCard>
        </ResponsiveProvider>
      </main>,
    )
    try {
      popoverHandle.openWithPayload({ name: "Linus" })
      await expect
        .element(page.getByRole("dialog", { name: "Coarse popover card" }))
        .toHaveAttribute("data-surface", "popover")
      await expect
        .element(page.getByTestId("popover-payload"))
        .toHaveTextContent("Linus")
      expect(popoverNotifications).toEqual([true])

      popoverHandle.close()
      await expect
        .element(page.getByRole("dialog", { name: "Coarse popover card" }))
        .not.toBeInTheDocument()
      expect(popoverNotifications).toEqual([true, false])
    } finally {
      await popoverView.unmount()
    }

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("destructures innerClassName on AdaptiveHoverCardContent so it never leaks onto host HoverCardContent while applying to adapted Drawer/Sheet shells", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const view = await render(
      <ResponsiveProvider inputCapability="fine">
        <AdaptiveHoverCard defaultOpen responsive="md">
          <AdaptiveHoverCardTrigger>@ada</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent
            aria-label="Hover inner class card"
            innerClassName="px-6"
          >
            <AdaptiveHoverCardBody>
              <p>Ada details</p>
            </AdaptiveHoverCardBody>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    try {
      await expect
        .poll(() => document.querySelector('[data-slot="hover-card-content"]'))
        .not.toBeNull()
      const hoverEl = document.querySelector(
        '[data-slot="hover-card-content"]',
      ) as HTMLElement
      expect(hoverEl.hasAttribute("innerclassname")).toBe(false)
      expect(hoverEl.classList.contains("px-6")).toBe(false)
      expect(errorSpy).not.toHaveBeenCalled()

      // Adapted Drawer Surface applies innerClassName to inner shell
      await page.viewport(390, 844)
      await expect
        .element(page.getByRole("dialog", { name: "Hover inner class card" }))
        .toHaveAttribute("data-surface", "drawer")
      const drawerInner = document.querySelector(
        '[data-slot="adaptive-hover-card-inner"]',
      ) as HTMLElement
      expect(drawerInner).not.toBeNull()
      expect(drawerInner.classList.contains("px-6")).toBe(true)
      expect(errorSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("maintains single-controller handle ownership, single onOpenChange dispatch, and details.cancel() vetoes across live 4-Surface round-trip swaps", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()
    const events: Array<{
      readonly open: boolean
      readonly canceled: boolean
    }> = []
    let vetoNext = false
    let setCapabilityControl: ((next: InputCapability) => void) | null = null

    function SingleControllerRoundTripHarness() {
      const [capability, setCapability] = useState<InputCapability>("fine")
      const [open, setOpen] = useState(false)
      setCapabilityControl = setCapability

      return (
        <main className="flex flex-wrap gap-3 p-8">
          <AdaptiveHoverCardTrigger
            handle={handle}
            id="rt-alpha"
            payload={{ name: "Alpha" }}
            delay={10}
            closeDelay={10}
          >
            @rt_alpha
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardTrigger
            handle={handle}
            id="rt-beta"
            payload={{ name: "Beta" }}
            delay={10}
            closeDelay={10}
          >
            @rt_beta
          </AdaptiveHoverCardTrigger>
          <ResponsiveProvider inputCapability={capability}>
            <AdaptiveHoverCard
              sheetSurface={sheetSurface}
              handle={handle}
              responsive={{ base: "drawer", sm: "sheet", lg: "hover-card" }}
              coarseSurface="popover"
              open={open}
              onOpenChange={(nextOpen, details) => {
                if (vetoNext) {
                  details.cancel()
                  events.push({ open: nextOpen, canceled: true })
                  return
                }
                events.push({ open: nextOpen, canceled: false })
                setOpen(nextOpen)
              }}
            >
              {({ payload }) => (
                <AdaptiveHoverCardContent aria-label="Round trip card">
                  <p data-testid="rt-payload">{payload?.name ?? "Empty"}</p>
                  <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                    Close RT
                  </AdaptiveHoverCardClose>
                </AdaptiveHoverCardContent>
              )}
            </AdaptiveHoverCard>
          </ResponsiveProvider>
        </main>
      )
    }

    const view = await render(<SingleControllerRoundTripHarness />)
    try {
      // 1. Open on hover-card -> single onOpenChange(true)
      handle.open("rt-alpha")
      await expect
        .poll(() =>
          document
            .querySelector('[data-slot="hover-card-content"]')
            ?.getAttribute("data-surface"),
        )
        .toBe("hover-card")
      await expect
        .element(page.getByTestId("rt-payload"))
        .toHaveTextContent("Alpha")
      expect(events).toEqual([{ open: true, canceled: false }])

      // 2. Swap hover-card -> popover -> sheet -> drawer -> back to hover-card while open
      setCapabilityControl!("coarse")
      await expect
        .element(page.getByRole("dialog", { name: "Round trip card" }))
        .toHaveAttribute("data-surface", "popover")

      await page.viewport(720, 800)
      await expect
        .element(page.getByRole("dialog", { name: "Round trip card" }))
        .toHaveAttribute("data-surface", "sheet")

      await page.viewport(390, 844)
      await expect
        .element(page.getByRole("dialog", { name: "Round trip card" }))
        .toHaveAttribute("data-surface", "drawer")

      // Veto close on Drawer -> single notification, remains open
      vetoNext = true
      handle.close()
      await nextFrames(3)
      expect(events).toEqual([
        { open: true, canceled: false },
        { open: false, canceled: true },
      ])
      await expect
        .element(page.getByRole("dialog", { name: "Round trip card" }))
        .toBeVisible()

      // Swap back to hover-card -> previously double-controller unmount detached handle.attachRoot!
      await page.viewport(1200, 800)
      setCapabilityControl!("fine")
      await expect
        .poll(() =>
          document
            .querySelector('[data-slot="hover-card-content"]')
            ?.getAttribute("data-surface"),
        )
        .toBe("hover-card")

      // Veto close on hover-card AFTER returning from adapted Surface -> proves handle.attachRoot was NOT detached!
      vetoNext = true
      handle.close()
      await nextFrames(3)
      expect(events).toEqual([
        { open: true, canceled: false },
        { open: false, canceled: true },
        { open: false, canceled: true },
      ])
      expect(
        document.querySelector('[data-slot="hover-card-content"]'),
      ).not.toBeNull()

      // Close on hover-card via handle.close() -> MUST still work and dispatch exactly once
      vetoNext = false
      handle.close()
      await expect
        .poll(() => document.querySelector('[data-slot="hover-card-content"]'))
        .toBeNull()
      expect(events).toEqual([
        { open: true, canceled: false },
        { open: false, canceled: true },
        { open: false, canceled: true },
        { open: false, canceled: false },
      ])

      // Re-open on hover-card with different trigger via handle.open("rt-beta") after round-trip
      handle.open("rt-beta")
      await expect
        .poll(() =>
          document
            .querySelector('[data-slot="hover-card-content"]')
            ?.getAttribute("data-surface"),
        )
        .toBe("hover-card")
      await expect
        .element(page.getByTestId("rt-payload"))
        .toHaveTextContent("Beta")
      expect(events).toEqual([
        { open: true, canceled: false },
        { open: false, canceled: true },
        { open: false, canceled: true },
        { open: false, canceled: false },
        { open: true, canceled: false },
      ])

      // Swap to popover while closed, then open via handle.open("rt-alpha") -> single dispatch
      handle.close()
      await expect
        .poll(() => document.querySelector('[data-slot="hover-card-content"]'))
        .toBeNull()
      setCapabilityControl!("coarse")
      await nextFrames(2)
      handle.open("rt-alpha")
      await expect
        .element(page.getByRole("dialog", { name: "Round trip card" }))
        .toHaveAttribute("data-surface", "popover")
      await expect
        .element(page.getByTestId("rt-payload"))
        .toHaveTextContent("Alpha")
      expect(events).toEqual([
        { open: true, canceled: false },
        { open: false, canceled: true },
        { open: false, canceled: true },
        { open: false, canceled: false },
        { open: true, canceled: false },
        { open: false, canceled: false },
        { open: true, canceled: false },
      ])

      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("warns in dev when modal popover Surface mounts without AdaptiveHoverCardClose and stays silent when Close is present", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const withoutCloseView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <AdaptiveHoverCard modal={{ popover: true }} defaultOpen>
          <AdaptiveHoverCardTrigger>Modal popover</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent aria-label="Modal popover missing close">
            <p>Missing close control</p>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    try {
      await expect
        .element(
          page.getByRole("dialog", { name: "Modal popover missing close" }),
        )
        .toHaveAttribute("data-surface", "popover")
      await nextFrames(3)
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveHoverCardClose")
    } finally {
      await withoutCloseView.unmount()
    }

    warnSpy.mockClear()
    const withCloseView = await render(
      <ResponsiveProvider inputCapability="coarse">
        <AdaptiveHoverCard modal={{ popover: true }} defaultOpen>
          <AdaptiveHoverCardTrigger>
            Modal popover with close
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent aria-label="Modal popover with close">
            <p>Has close control</p>
            <AdaptiveHoverCardClose
              data-slot="custom"
              render={<Button variant="outline" />}
            >
              Dismiss
            </AdaptiveHoverCardClose>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
      </ResponsiveProvider>,
    )

    try {
      await expect
        .element(page.getByRole("dialog", { name: "Modal popover with close" }))
        .toHaveAttribute("data-surface", "popover")
      await nextFrames(3)
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await withCloseView.unmount()
    }
  })

  it("preserves all anchor attributes for both element and function render props on adapted AdaptiveLinkHoverCard triggers across popover, drawer, and sheet", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const surfaceConfigs = [
      {
        surface: "popover" as const,
        width: 1200,
        height: 800,
        slot: "popover-trigger",
      },
      {
        surface: "sheet" as const,
        width: 720,
        height: 800,
        slot: "sheet-trigger",
      },
      {
        surface: "drawer" as const,
        width: 390,
        height: 844,
        slot: "drawer-trigger",
      },
    ]

    for (const cfg of surfaceConfigs) {
      await page.viewport(cfg.width, cfg.height)
      const view = await render(
        <main className="flex flex-wrap gap-4 p-8">
          <ResponsiveProvider inputCapability="coarse">
            <AdaptiveLinkHoverCard
              sheetSurface={sheetSurface}
              responsive={{ base: "drawer", sm: "sheet", lg: "hover-card" }}
              coarseSurface="popover"
            >
              <AdaptiveHoverCardTrigger
                href="https://example.com/fn-doc"
                target="_blank"
                rel="noopener noreferrer"
                download="fn-doc.pdf"
                hrefLang="en"
                ping="https://example.com/ping-fn"
                referrerPolicy="no-referrer"
                render={(props, state) => (
                  <a
                    {...props}
                    data-testid={`fn-link-${cfg.surface}`}
                    data-open-state={String(state.open)}
                  />
                )}
              >
                Function link ({cfg.surface})
              </AdaptiveHoverCardTrigger>
              <AdaptiveHoverCardContent
                aria-label={`Fn preview ${cfg.surface}`}
              >
                <a href="https://example.com/fn-doc">Visit fn doc</a>
                <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                  Close fn
                </AdaptiveHoverCardClose>
              </AdaptiveHoverCardContent>
            </AdaptiveLinkHoverCard>

            <AdaptiveLinkHoverCard
              sheetSurface={sheetSurface}
              responsive={{ base: "drawer", sm: "sheet", lg: "hover-card" }}
              coarseSurface="popover"
            >
              <AdaptiveHoverCardTrigger
                href="https://example.com/el-doc"
                target="_blank"
                rel="noopener"
                download="el-doc.pdf"
                hrefLang="fr"
                ping="https://example.com/ping-el"
                referrerPolicy="origin"
                render={<a data-testid={`el-link-${cfg.surface}`} />}
              >
                Element link ({cfg.surface})
              </AdaptiveHoverCardTrigger>
              <AdaptiveHoverCardContent
                aria-label={`El preview ${cfg.surface}`}
              >
                <a href="https://example.com/el-doc">Visit el doc</a>
                <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                  Close el
                </AdaptiveHoverCardClose>
              </AdaptiveHoverCardContent>
            </AdaptiveLinkHoverCard>
          </ResponsiveProvider>
        </main>,
      )

      try {
        const fnLink = page
          .getByTestId(`fn-link-${cfg.surface}`)
          .element() as HTMLAnchorElement
        expect(fnLink.tagName).toBe("A")
        expect(fnLink.getAttribute("data-slot")).toBe(cfg.slot)
        expect(fnLink.getAttribute("data-surface")).toBe(cfg.surface)
        expect(fnLink.getAttribute("href")).toBe("https://example.com/fn-doc")
        expect(fnLink.getAttribute("target")).toBe("_blank")
        expect(fnLink.getAttribute("rel")).toBe("noopener noreferrer")
        expect(fnLink.getAttribute("download")).toBe("fn-doc.pdf")
        expect(fnLink.getAttribute("hreflang")).toBe("en")
        expect(fnLink.getAttribute("ping")).toBe("https://example.com/ping-fn")
        expect(fnLink.getAttribute("referrerpolicy")).toBe("no-referrer")

        const elLink = page
          .getByTestId(`el-link-${cfg.surface}`)
          .element() as HTMLAnchorElement
        expect(elLink.tagName).toBe("A")
        expect(elLink.getAttribute("data-slot")).toBe(cfg.slot)
        expect(elLink.getAttribute("data-surface")).toBe(cfg.surface)
        expect(elLink.getAttribute("href")).toBe("https://example.com/el-doc")
        expect(elLink.getAttribute("target")).toBe("_blank")
        expect(elLink.getAttribute("rel")).toBe("noopener")
        expect(elLink.getAttribute("download")).toBe("el-doc.pdf")
        expect(elLink.getAttribute("hreflang")).toBe("fr")
        expect(elLink.getAttribute("ping")).toBe("https://example.com/ping-el")
        expect(elLink.getAttribute("referrerpolicy")).toBe("origin")

        // Plain click opens the preview card on the adapted surface and updates state.open
        fnLink.dispatchEvent(
          new MouseEvent("click", {
            bubbles: true,
            cancelable: true,
            button: 0,
          }),
        )
        const dialog = page.getByRole("dialog", {
          name: `Fn preview ${cfg.surface}`,
        })
        await expect
          .element(dialog)
          .toHaveAttribute("data-surface", cfg.surface)
        expect(fnLink.getAttribute("data-open-state")).toBe("true")
        expect((await runAxe(document.body)).violations).toEqual([])

        await page.getByRole("button", { name: "Close fn" }).click()
        await expect.element(dialog).not.toBeInTheDocument()
      } finally {
        await view.unmount()
      }
    }

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("fills full Drawer width in AdaptiveHoverCardDemo under Always Drawer at 1280x800 and displays per-item Surface cues", async () => {
    await page.viewport(1280, 800)
    const view = await render(
      <main className="p-8">
        <ResponsiveProvider
          defaultResponsive={{ base: "drawer" }}
          defaultEdge={{ drawer: "bottom", sheet: "right" }}
        >
          <AdaptiveHoverCardDemo />
        </ResponsiveProvider>
      </main>,
    )

    try {
      const surfaceBadges = Array.from(
        document.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
      ).map((el) => el.textContent?.trim())
      expect(surfaceBadges).toContain("Drawer")
      expect(surfaceBadges).toContain("HoverCard")

      await page.getByRole("button", { name: "@ada_lovelace" }).click()
      const drawer = page.getByRole("dialog", { name: "Ada Lovelace" })
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")
      expect(drawer.element().getBoundingClientRect().width).toBeGreaterThan(
        900,
      )
      expect((await runAxe(document.body)).violations).toEqual([])
      await page.getByRole("button", { name: "Close" }).click()
    } finally {
      await view.unmount()
    }
  })

  it("blocks hover-card opening and navigation on disabled custom link triggers across click, Enter, and auxclick with valid ARIA", async () => {
    await page.viewport(1200, 800)
    const onElClick = vi.fn()
    const onFnClick = vi.fn()
    const onBtnClick = vi.fn()

    const view = await render(
      <main className="flex flex-wrap gap-6 p-12">
        <AdaptiveLinkHoverCard responsive="base">
          <AdaptiveHoverCardTrigger
            disabled
            delay={0}
            onClick={onElClick}
            render={<a href="#blocked-el-link" tabIndex={0} />}
          >
            Blocked element link
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            Never shown element link card
          </AdaptiveHoverCardContent>
        </AdaptiveLinkHoverCard>

        <AdaptiveLinkHoverCard responsive="base">
          <AdaptiveHoverCardTrigger
            disabled
            delay={0}
            onClick={onFnClick}
            render={(props) => (
              <a {...props} href="#blocked-fn-link" tabIndex={0} />
            )}
          >
            Blocked function link
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            Never shown function link card
          </AdaptiveHoverCardContent>
        </AdaptiveLinkHoverCard>

        <AdaptiveHoverCard responsive="base">
          <AdaptiveHoverCardTrigger
            disabled
            delay={0}
            onClick={onBtnClick}
            render={<Button variant="outline" />}
          >
            Blocked entity button
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            Never shown entity card
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>

        <AdaptiveLinkHoverCard
          responsive={{ base: "drawer" }}
          coarseSurface="popover"
        >
          <AdaptiveHoverCardTrigger
            disabled
            delay={0}
            render={<a href="#blocked-drawer-link" tabIndex={0} />}
          >
            Blocked drawer link
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            Never shown drawer link card
          </AdaptiveHoverCardContent>
        </AdaptiveLinkHoverCard>
      </main>,
    )

    try {
      const elLink = page.getByRole("link", { name: "Blocked element link" })
      const fnLink = page.getByRole("link", { name: "Blocked function link" })
      const drawerLink = page.getByRole("link", { name: "Blocked drawer link" })
      const entityBtn = page.getByRole("button", {
        name: "Blocked entity button",
      })

      for (const link of [elLink, fnLink, drawerLink]) {
        const el = link.element()
        expect(el.hasAttribute("href")).toBe(false)
        expect(el.hasAttribute("disabled")).toBe(false)
        expect(el.getAttribute("aria-disabled")).toBe("true")
        expect(el.getAttribute("data-disabled")).toBe("")
        expect(el.getAttribute("data-trigger-disabled")).toBe("")

        await link.hover()
        await link.click({ force: true })
        el.focus()
        await userEvent.keyboard("{Enter}")
        const auxEvent = new MouseEvent("auxclick", {
          bubbles: true,
          cancelable: true,
          button: 1,
        })
        el.dispatchEvent(auxEvent)
        expect(auxEvent.defaultPrevented).toBe(true)
      }

      expect((entityBtn.element() as HTMLButtonElement).disabled).toBe(true)
      expect(entityBtn.element().getAttribute("data-disabled")).toBe("")
      expect(entityBtn.element().getAttribute("data-trigger-disabled")).toBe("")

      await nextFrames(3)
      expect(window.location.hash).toBe("")
      expect(onElClick).not.toHaveBeenCalled()
      expect(onFnClick).not.toHaveBeenCalled()
      expect(onBtnClick).not.toHaveBeenCalled()
      expect(
        document.querySelector('[data-slot="hover-card-content"]'),
      ).toBeNull()
      expect(document.querySelector('[data-slot="drawer-content"]')).toBeNull()
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("handles ownership-guarded finalFocus handover, prod open isolation, and disabled fn-form entity links", async () => {
    await page.viewport(1200, 800)

    let prodContentRenders = 0
    const MemoProdContent = memo(function MemoProdContent() {
      prodContentRenders += 1
      return <AdaptiveHoverCardContent>Prod stable</AdaptiveHoverCardContent>
    })

    function FinalFocusAndProdHarness() {
      const [mode, setMode] = useState<"a" | "b" | "default">("a")
      const [open, setOpen] = useState(false)
      const targetARef = useRef<HTMLButtonElement | null>(null)
      const targetBRef = useRef<HTMLButtonElement | null>(null)

      return (
        <main className="flex gap-2 p-8">
          <Button
            ref={targetARef}
            type="button"
            data-testid="stale-final-focus"
          >
            Target A
          </Button>
          <Button ref={targetBRef} type="button" data-testid="handover-b">
            Target B
          </Button>
          <Button type="button" onClick={() => setMode("b")}>
            Switch B
          </Button>
          <Button type="button" onClick={() => setMode("default")}>
            Switch Default
          </Button>
          <Button type="button" onClick={() => setOpen((prev) => !prev)}>
            Toggle open
          </Button>
          <AdaptiveHoverCard
            responsive="base"
            open={open}
            onOpenChange={setOpen}
          >
            <AdaptiveHoverCardTrigger delay={0}>
              Hover target
            </AdaptiveHoverCardTrigger>
            {mode === "a" ? (
              <AdaptiveHoverCardContent key="owner-a" finalFocus={targetARef}>
                Owner A
              </AdaptiveHoverCardContent>
            ) : mode === "b" ? (
              <AdaptiveHoverCardContent key="owner-b" finalFocus={targetBRef}>
                Owner B
              </AdaptiveHoverCardContent>
            ) : (
              <AdaptiveHoverCardContent key="owner-default">
                Default content
              </AdaptiveHoverCardContent>
            )}
          </AdaptiveHoverCard>
          <AdaptiveHoverCard
            responsive="base"
            open={open}
            onOpenChange={setOpen}
          >
            <AdaptiveHoverCardTrigger delay={0}>
              Prod target
            </AdaptiveHoverCardTrigger>
            <MemoProdContent />
          </AdaptiveHoverCard>
        </main>
      )
    }

    vi.stubEnv("NODE_ENV", "production")
    const view = await render(<FinalFocusAndProdHarness />)
    try {
      const initialProdRenders = prodContentRenders
      // Keyed two-owner handover A -> B preserves B's finalFocus
      await page.getByRole("button", { name: "Switch B" }).click()
      await page.getByRole("button", { name: "Toggle open" }).click()
      await expect.element(page.getByText("Owner B")).toBeVisible()
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.activeElement)
        .toBe(page.getByTestId("handover-b").element())

      // Unmount Content with finalFocus -> default Content clears stale target
      await page.getByRole("button", { name: "Switch Default" }).click()
      await page.getByRole("button", { name: "Toggle open" }).click()
      await expect.element(page.getByText("Default content")).toBeVisible()
      await userEvent.keyboard("{Escape}")
      await nextFrames(3)
      expect(document.activeElement).not.toBe(
        page.getByTestId("stale-final-focus").element(),
      )
      expect(prodContentRenders).toBe(initialProdRenders)
    } finally {
      vi.unstubAllEnvs()
      await view.unmount()
    }

    // Function-form <a> on disabled rootKind="entity" strips href + disabled and sets aria-disabled
    for (const surface of ["hover-card", "sheet"] as const) {
      const entityFnView = await render(
        <AdaptiveHoverCard
          sheetSurface={sheetSurface}
          responsive={{ base: surface }}
        >
          <AdaptiveHoverCardTrigger
            disabled
            render={(props) => (
              <a
                {...props}
                href="https://example.com/entity-fn"
                data-testid={`entity-fn-${surface}`}
              />
            )}
          >
            Entity fn link
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>Never opens</AdaptiveHoverCardContent>
        </AdaptiveHoverCard>,
      )
      try {
        const el = page.getByTestId(`entity-fn-${surface}`).element()
        expect(el.tagName).toBe("A")
        expect(el.getAttribute("href")).toBeNull()
        expect(el.hasAttribute("disabled")).toBe(false)
        expect(el.getAttribute("role")).toBe("link")
        expect(el.getAttribute("aria-disabled")).toBe("true")
      } finally {
        await entityFnView.unmount()
      }
    }
  })
})
