import { memo, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { ResponsiveInspectorDemo } from "../../../registry/base/examples/navigation/responsive-inspector-demo"
import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  useResponsiveInspector,
  useResponsiveInspectorActions,
  type InspectorSnapPoint,
} from "@/components/ui/responsive-inspector"
import { runAxe } from "../../setup/axe"
import { nextFrames, parsePx } from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await page.viewport(1024, 768)
})

describe("ResponsiveInspectorDemo 3-stage peek", () => {
  it("renders unclipped 0.3 peek with clickable Details button, live KPI strip, Slider at 0.6, and scrollable telemetry at 1", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(
      <main className="p-4">
        <ResponsiveInspectorDemo />
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const drawer = page.getByRole("dialog", { name: "Edge Gateway" })
      await expect.element(drawer).toBeVisible()
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")
      await nextFrames(6)

      await expect
        .element(drawer.getByText(/Healthy · eu-west-1/))
        .toBeVisible()

      const detailsButton = drawer.getByRole("button", { name: /Details/i })
      await expect.element(detailsButton).toBeVisible()
      await expect
        .element(detailsButton)
        .toHaveAttribute("aria-expanded", "false")

      const detailsEl = detailsButton.element() as HTMLButtonElement
      const closeButton = drawer.getByRole("button", { name: "Close" })
      await expect.element(closeButton).toBeVisible()

      // Wait for the 450ms Drawer entrance transition to settle before geometry checks
      await expect
        .poll(() => closeButton.element().getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(window.innerHeight - 12)

      const detailsRect = detailsEl.getBoundingClientRect()
      const hitAtDetails = document.elementFromPoint(
        detailsRect.left + detailsRect.width / 2,
        detailsRect.top + detailsRect.height / 2,
      )
      expect(hitAtDetails !== null && detailsEl.contains(hitAtDetails)).toBe(
        true,
      )

      // Peek KPI strip tiles visible at 0.3
      const trafficTile = drawer.getByText("14.2k req/s")
      const latencyTile = drawer.getByText("p99 18ms")
      const opacityTile = drawer.getByText("85%").first()
      await expect.element(trafficTile).toBeVisible()
      await expect.element(latencyTile).toBeVisible()
      await expect.element(opacityTile).toBeVisible()

      // Footer cue & Close button unclipped with zero drawer-content overflow
      await expect
        .element(drawer.getByText("Swipe up for controls"))
        .toBeVisible()

      const drawerContent = document.querySelector<HTMLElement>(
        '[data-slot="drawer-content"]',
      )
      expect(drawerContent).not.toBeNull()
      expect(drawerContent!.scrollHeight).toBeLessThanOrEqual(
        drawerContent!.clientHeight + 1,
      )

      const footerEl = document.querySelector<HTMLElement>(
        '[data-slot="drawer-footer"]',
      )
      expect(footerEl).not.toBeNull()
      const footerRect = footerEl!.getBoundingClientRect()
      expect(
        opacityTile.element().getBoundingClientRect().bottom,
      ).toBeLessThanOrEqual(footerRect.top + 1)

      // Layer opacity slider thumb must never be clipped mid-circle above the sticky footer at 0.3
      const peekBodyEl = document.querySelector<HTMLElement>(
        '[data-slot="responsive-inspector-body"]',
      )
      const peekSliderThumb = document.querySelector<HTMLElement>(
        '[data-slot="slider-thumb"]',
      )
      expect(peekBodyEl).not.toBeNull()
      expect(peekSliderThumb).not.toBeNull()
      const peekClipBottom = Math.min(
        peekBodyEl!.getBoundingClientRect().bottom,
        footerRect.top,
      )
      const peekThumbRect = peekSliderThumb!.getBoundingClientRect()
      expect(
        peekThumbRect.bottom <= peekClipBottom + 1 ||
          peekThumbRect.top >= peekClipBottom - 1,
      ).toBe(true)

      // Tapping sibling canvas node updates peek header & KPI tiles live
      await page.getByRole("button", { name: "Inspect Session Cache" }).click()
      const updatedDrawer = page.getByRole("dialog", { name: "Session Cache" })
      await expect.element(updatedDrawer).toBeVisible()
      await expect
        .element(updatedDrawer.getByText(/Healthy · us-east-1/))
        .toBeVisible()
      await expect.element(updatedDrawer.getByText("60%").first()).toBeVisible()

      // Stage 2 (0.6): reveals Layer opacity slider & routing/health details
      await updatedDrawer.getByRole("button", { name: /Details/i }).click()
      await expect.element(updatedDrawer.getByText(/Snap: 0\.6/)).toBeVisible()
      await expect
        .element(updatedDrawer.getByRole("slider", { name: "Layer opacity" }))
        .toBeVisible()
      await expect
        .element(updatedDrawer.getByText(/Routing & health/i))
        .toBeVisible()

      // Stage 3 (1): button flips to Collapse and telemetry list scrolls cleanly
      await updatedDrawer.getByRole("button", { name: /Details/i }).click()
      const collapseButton = updatedDrawer.getByRole("button", {
        name: /Collapse/i,
      })
      await expect.element(collapseButton).toBeVisible()
      await expect
        .element(collapseButton)
        .toHaveAttribute("aria-expanded", "true")
      await expect
        .element(updatedDrawer.getByText(/Recent telemetry events/i))
        .toBeVisible()

      await expect
        .poll(() => {
          const body = document.querySelector<HTMLElement>(
            '[data-slot="responsive-inspector-body"]',
          )
          return body !== null && body.scrollHeight > body.clientHeight
        })
        .toBe(true)

      expect((await runAxe(document.body)).violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("shows desktop Surface indicator and labels Dismissible | Peek-locked as mobile Drawer-only", async () => {
    await page.viewport(1280, 800)
    const view = await render(
      <main className="p-4">
        <ResponsiveInspectorDemo />
      </main>,
    )

    try {
      await expect.element(page.getByText(/Surface: Panel/i)).toBeVisible()
      await expect.element(page.getByText(/Mobile Drawer only/i)).toBeVisible()
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const titleHeading = page.getByRole("heading", {
        level: 4,
        name: "Edge Gateway",
      })
      await expect.element(titleHeading).toBeVisible()
      expect(titleHeading.element().tagName).toBe("H4")
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("fits default peek chrome budget with 2-line description and safe-area, cycles monotonically on landscape 844x390, and preserves unmodified stock swipe handle on vertical edges", async () => {
    const slot = (name: string) =>
      document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!

    function CycleButton() {
      const { state, actions } = useResponsiveInspector()
      return (
        <Button
          data-testid="geom-cycle-btn"
          size="sm"
          onClick={actions.cycleSnapPoint}
        >
          Snap {String(state.activeSnapPoint)}
        </Button>
      )
    }

    function PeekFixture({
      edge,
      showFooter = true,
      showCloseButton,
    }: {
      readonly edge: "bottom" | "top" | "left" | "right"
      readonly showFooter?: boolean
      readonly showCloseButton?: boolean
    }) {
      return (
        <ResponsiveInspector
          defaultOpen
          responsive={{ base: { surface: "drawer", edge } }}
        >
          <CycleButton />
          <ResponsiveInspectorContent showCloseButton={showCloseButton}>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Node Properties
              </ResponsiveInspectorTitle>
              <ResponsiveInspectorDescription>
                Inspect active cluster routing policies and real-time latency
                budgets across regions without losing canvas focus.
              </ResponsiveInspectorDescription>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody data-testid="geom-body">
              <p className="text-sm text-muted-foreground">Body metrics row</p>
            </ResponsiveInspectorBody>
            {showFooter ? (
              <ResponsiveInspectorFooter data-testid="geom-footer">
                <ResponsiveInspectorClose
                  render={<Button variant="outline" data-testid="geom-close" />}
                >
                  Close inspector
                </ResponsiveInspectorClose>
              </ResponsiveInspectorFooter>
            ) : null}
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    const assertPeekFits = async (
      w: number,
      h: number,
      edge: "bottom" | "top",
      safeBottom = 0,
    ) => {
      await page.viewport(w, h)
      const view = await render(<PeekFixture edge={edge} />)
      try {
        const popup = slot("drawer-popup")
        const drawerContent = slot("drawer-content")
        const inner = slot("responsive-inspector-inner")
        const handle = slot("drawer-swipe-handle")
        const body = page.getByTestId("geom-body").element() as HTMLElement
        const footer = page.getByTestId("geom-footer").element() as HTMLElement
        const closeBtn = page.getByTestId("geom-close").element() as HTMLElement
        if (safeBottom > 0) {
          slot("drawer-viewport").style.setProperty(
            "--drawer-keyboard-inset",
            `${safeBottom}px`,
          )
        }
        const target = Math.round(h * 0.3)
        await expect
          .poll(() =>
            edge === "bottom"
              ? Math.abs(
                  window.innerHeight -
                    popup.getBoundingClientRect().top -
                    target,
                )
              : Math.abs(popup.getBoundingClientRect().bottom - target),
          )
          .toBeLessThanOrEqual(4)
        await nextFrames(2)
        expect(drawerContent.scrollHeight).toBeLessThanOrEqual(
          drawerContent.clientHeight + 1,
        )
        expect(closeBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
          window.innerHeight - 12,
        )
        if (edge === "top") {
          expect(closeBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            handle.getBoundingClientRect().top,
          )
        }
        const bodyStyle = getComputedStyle(body)
        expect(
          body.clientHeight -
            parsePx(bodyStyle.paddingTop) -
            parsePx(bodyStyle.paddingBottom),
        ).toBeGreaterThan(0)
        expect(getComputedStyle(inner).overflowY).toBe("visible")
        const rowGap = getComputedStyle(inner).rowGap
        expect(rowGap === "normal" ? 0 : parsePx(rowGap)).toBe(0)
        expect(parsePx(getComputedStyle(footer).paddingTop)).toBe(8)
        expect(handle.getBoundingClientRect().height).toBeGreaterThan(0)
      } finally {
        await view.unmount()
      }
    }

    await assertPeekFits(390, 844, "bottom", 34)
    await assertPeekFits(375, 667, "bottom")
    await assertPeekFits(640, 844, "bottom")
    await assertPeekFits(1280, 800, "bottom")
    await assertPeekFits(390, 844, "top")

    await page.viewport(390, 844)
    const contrastView = await render(
      <PeekFixture edge="bottom" showFooter={false} />,
    )
    try {
      await nextFrames(3)
      const body = page.getByTestId("geom-body").element() as HTMLElement
      expect(parsePx(getComputedStyle(body).paddingBottom)).toBe(16)
      expect(
        slot("drawer-swipe-handle").getBoundingClientRect().height,
      ).toBeGreaterThan(0)
      document.documentElement.classList.add("dark")
      await nextFrames(2)
      expect(
        slot("drawer-swipe-handle").getBoundingClientRect().height,
      ).toBeGreaterThan(0)
    } finally {
      document.documentElement.classList.remove("dark")
      await contrastView.unmount()
    }

    await page.viewport(844, 390)
    const landscapeView = await render(<PeekFixture edge="bottom" />)
    try {
      const popup = slot("drawer-popup")
      const cycleBtn = page.getByTestId("geom-cycle-btn")
      const visibleH = () =>
        window.innerHeight - popup.getBoundingClientRect().top
      await expect
        .poll(() => Math.abs(visibleH() - 390 * 0.3))
        .toBeLessThanOrEqual(4)
      const h0 = visibleH()
      await cycleBtn.click()
      await expect.element(cycleBtn).toHaveTextContent("Snap 0.6")
      await expect
        .poll(() => Math.abs(visibleH() - 390 * 0.6))
        .toBeLessThanOrEqual(4)
      const h1 = visibleH()
      await cycleBtn.click()
      await expect.element(cycleBtn).toHaveTextContent("Snap 1")
      await expect
        .poll(() => parsePx(getComputedStyle(popup).paddingBottom))
        .toBeLessThanOrEqual(2)
      await expect
        .poll(() => Math.abs(visibleH() - (390 - 96)))
        .toBeLessThanOrEqual(4)
      expect(h0).toBeLessThan(h1)
      expect(h1).toBeLessThan(visibleH())
    } finally {
      await landscapeView.unmount()
    }

    await page.viewport(390, 844)
    for (const edge of ["left", "right"] as const) {
      const sideView = await render(
        <PeekFixture edge={edge} showCloseButton={true} />,
      )
      try {
        await nextFrames(4)
        const handle = slot("drawer-swipe-handle")
        const closeBtn = page
          .getByRole("button", { name: "Close", exact: true })
          .element() as HTMLElement
        expect(handle.getBoundingClientRect().width).toBe(12)
        if (edge === "left") {
          expect(closeBtn.getBoundingClientRect().right).toBeLessThanOrEqual(
            handle.getBoundingClientRect().left,
          )
        }
      } finally {
        await sideView.unmount()
      }
    }
  })
})

describe("ResponsiveInspector hardening", () => {
  it("stabilizes inline snapPoints and isolates action-only controls", async () => {
    await page.viewport(390, 844)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    let stateConsumerRenders = 0
    let actionOnlyRenders = 0
    const observedSnapPointRefs: Array<readonly InspectorSnapPoint[]> = []
    const observedActionRefs: Array<
      ReturnType<typeof useResponsiveInspectorActions>
    > = []

    const MemoStateConsumer = memo(function MemoStateConsumer() {
      stateConsumerRenders += 1
      const { state } = useResponsiveInspector()
      observedSnapPointRefs.push(state.snapPoints)
      return (
        <span data-testid="memo-state-readout">
          {`${String(state.open)}:${String(state.activeSnapPoint)}:${JSON.stringify(state.snapPoints)}`}
        </span>
      )
    })

    const MemoActionOnlyControl = memo(function MemoActionOnlyControl() {
      actionOnlyRenders += 1
      const actions = useResponsiveInspectorActions()
      observedActionRefs.push(actions)
      return (
        <div className="flex gap-1">
          <Button
            data-testid="action-open"
            size="sm"
            onClick={() => actions.setOpen(true)}
          >
            Open
          </Button>
          <Button
            data-testid="action-snap-mid"
            size="sm"
            onClick={() => actions.setSnapPoint(0.6)}
          >
            Snap 0.6
          </Button>
          <Button
            data-testid="action-cycle"
            size="sm"
            onClick={() => actions.cycleSnapPoint()}
          >
            Cycle
          </Button>
          <Button
            data-testid="action-close"
            size="sm"
            onClick={() => actions.setOpen(false)}
          >
            Close action
          </Button>
        </div>
      )
    })

    function StabilityFixture() {
      const [parentTick, setParentTick] = useState(0)
      const [useStringFirst, setUseStringFirst] = useState(false)

      // Intentionally inline array literal created fresh on every render
      const inlineSnapPoints: readonly InspectorSnapPoint[] = useStringFirst
        ? ["0.3", 0.6, 1]
        : [0.3, 0.6, 1]

      return (
        <div>
          <Button
            data-testid="bump-parent"
            onClick={() => setParentTick((t) => t + 1)}
          >
            Parent tick: {parentTick}
          </Button>
          <Button
            data-testid="toggle-string-snap"
            onClick={() => setUseStringFirst((prev) => !prev)}
          >
            Toggle string snap
          </Button>
          <ResponsiveInspector
            snapPoints={inlineSnapPoints}
            responsive={{ base: { surface: "drawer", edge: "bottom" } }}
          >
            <MemoStateConsumer />
            <MemoActionOnlyControl />
            <ResponsiveInspectorContent>
              <ResponsiveInspectorHeader>
                <ResponsiveInspectorTitle>
                  Stability Inspector
                </ResponsiveInspectorTitle>
              </ResponsiveInspectorHeader>
              <ResponsiveInspectorBody>
                <p>Body</p>
              </ResponsiveInspectorBody>
            </ResponsiveInspectorContent>
          </ResponsiveInspector>
        </div>
      )
    }

    const view = await render(<StabilityFixture />)
    try {
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("false:0.3:[0.3,0.6,1]")

      const initialStateRenders = stateConsumerRenders
      const initialActionRenders = actionOnlyRenders
      const firstSnapPointsRef = observedSnapPointRefs.at(-1)
      const firstActionsRef = observedActionRefs.at(-1)

      // Re-render parent multiple times with fresh inline [0.3, 0.6, 1] literals ->
      // ZERO re-renders of both MemoStateConsumer and MemoActionOnlyControl!
      await page.getByTestId("bump-parent").click()
      await page.getByTestId("bump-parent").click()
      await expect
        .element(page.getByTestId("bump-parent"))
        .toHaveTextContent("Parent tick: 2")

      expect(stateConsumerRenders).toBe(initialStateRenders)
      expect(actionOnlyRenders).toBe(initialActionRenders)

      // Open -> setSnapPoint(0.6) -> cycleSnapPoint() -> close:
      // MemoStateConsumer updates, while MemoActionOnlyControl incurs ZERO re-renders!
      await page.getByTestId("action-open").click()
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("true:0.3:[0.3,0.6,1]")
      expect(observedSnapPointRefs.at(-1)).toBe(firstSnapPointsRef)
      expect(actionOnlyRenders).toBe(initialActionRenders)

      await page.getByTestId("action-snap-mid").click()
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("true:0.6:[0.3,0.6,1]")
      expect(observedSnapPointRefs.at(-1)).toBe(firstSnapPointsRef)
      expect(actionOnlyRenders).toBe(initialActionRenders)

      await page.getByTestId("action-cycle").click()
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("true:1:[0.3,0.6,1]")
      expect(observedSnapPointRefs.at(-1)).toBe(firstSnapPointsRef)
      expect(actionOnlyRenders).toBe(initialActionRenders)

      await page.getByTestId("action-close").click()
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("false:0.3:[0.3,0.6,1]")
      expect(actionOnlyRenders).toBe(initialActionRenders)
      expect(observedActionRefs.at(-1)).toBe(firstActionsRef)

      // Type-tagged signature distinguishes 0.3 (number, valid) from "0.3" (string, invalid unit)
      await page.getByTestId("toggle-string-snap").click()
      await expect
        .element(page.getByTestId("memo-state-readout"))
        .toHaveTextContent("false:0.6:[0.6,1]")
      expect(observedSnapPointRefs.at(-1)).not.toBe(firstSnapPointsRef)
      expect(actionOnlyRenders).toBe(initialActionRenders)
      expect(warnSpy).toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("bounds panel height, isolates RTL telemetry, and covers Sheet/left/keepMounted/detached", async () => {
    await page.viewport(1280, 800)

    // 1. Inherits ResponsiveProvider defaultResponsive by default
    const inheritedView = await render(
      <ResponsiveProvider defaultResponsive="2xl">
        <main className="p-4">
          <ResponsiveInspectorDemo />
        </main>
      </ResponsiveProvider>,
    )
    try {
      await expect.element(page.getByText(/Surface: Drawer/i)).toBeVisible()
    } finally {
      await inheritedView.unmount()
    }

    // 2. Desktop panel bounded max-h (zero open vertical CLS), panelProps.side="left", keepMounted, Sheet toggle, and outside-root detached trigger
    const desktopView = await render(
      <main className="p-4">
        <ResponsiveInspectorDemo />
      </main>,
    )
    try {
      const canvas = page
        .getByRole("region", { name: "Topology Canvas" })
        .element() as HTMLElement
      const workspaceShell = canvas.parentElement as HTMLElement
      const closedHeight = workspaceShell.getBoundingClientRect().height

      // Outside-root detached trigger opens Index Worker directly
      await page
        .getByRole("button", { name: "Quick inspect Index Worker" })
        .click()
      const panel = document.querySelector<HTMLElement>(
        '[data-slot="responsive-inspector-panel"]',
      )
      expect(panel).not.toBeNull()
      await expect
        .element(page.getByRole("heading", { level: 4, name: "Index Worker" }))
        .toBeVisible()

      // Bounded max-h prevents vertical stretching and open CLS; body scrolls cleanly
      const openHeight = workspaceShell.getBoundingClientRect().height
      expect(Math.abs(openHeight - closedHeight)).toBeLessThanOrEqual(2)
      expect(panel!.getBoundingClientRect().height).toBeLessThanOrEqual(520)
      const panelBody = panel!.querySelector<HTMLElement>(
        '[data-slot="responsive-inspector-body"]',
      )
      expect(panelBody).not.toBeNull()
      expect(panelBody!.scrollHeight).toBeGreaterThan(panelBody!.clientHeight)

      // panelProps.side="left" sets data-side="left" and visually docks panel on the left of canvas
      await page.getByRole("button", { name: "Left" }).click()
      expect(panel!.getAttribute("data-side")).toBe("left")
      expect(panel!.getBoundingClientRect().right).toBeLessThanOrEqual(
        canvas.getBoundingClientRect().left + 2,
      )

      // panelProps.keepMounted keeps closed <aside> mounted and hidden in the DOM
      await page.getByRole("button", { name: /Keep mounted/i }).click()
      await page.getByRole("button", { name: "Close inspector" }).click()
      const keptPanel = document.querySelector<HTMLElement>(
        '[data-slot="responsive-inspector-panel"]',
      )
      expect(keptPanel).not.toBeNull()
      expect(keptPanel!.hidden).toBe(true)
      expect(keptPanel!.getAttribute("aria-hidden")).toBe("true")

      // Sheet Surface mode updates live Surface badge and opens Sheet dialog
      await page.getByRole("button", { name: "Sheet" }).click()
      await expect.element(page.getByText(/Surface: Sheet/i)).toBeVisible()
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const sheetDialog = page.getByRole("dialog", { name: "Edge Gateway" })
      await expect.element(sheetDialog).toBeVisible()
      await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")

      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await desktopView.unmount()
    }

    // 3. RTL telemetry rows isolate timestamps from status codes (dir="ltr" + visual horizontal gap)
    const rtlView = await render(
      <div dir="rtl">
        <main className="p-4">
          <ResponsiveInspectorDemo />
        </main>
      </div>,
    )
    try {
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const timeEl = page.getByText("14:22:18").element() as HTMLElement
      const messageEl = page
        .getByText("200 GET /v2/edge/health")
        .first()
        .element() as HTMLElement
      const durationEl = page.getByText("12ms").element() as HTMLElement

      expect(getComputedStyle(timeEl).direction).toBe("ltr")
      expect(getComputedStyle(messageEl).direction).toBe("ltr")
      expect(getComputedStyle(durationEl).direction).toBe("ltr")

      const timeRect = timeEl.getBoundingClientRect()
      const messageRect = messageEl.getBoundingClientRect()
      expect(messageRect.left).toBeGreaterThanOrEqual(timeRect.right + 4)

      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await rtlView.unmount()
    }
  })
})
