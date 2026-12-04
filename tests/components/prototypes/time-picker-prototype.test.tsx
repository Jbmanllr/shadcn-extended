import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, server, userEvent } from "vitest/browser"

import {
  computeCenterScrollTop,
  DateTimeMobilePrototypeHarness,
  prefersReducedMotion,
  TimePickerPrototypeHarness,
  type ProtoDateTimeLayout,
  type ProtoIntrinsicSizeMode,
  type ProtoSnapMode,
} from "../../../dev/prototypes/time-picker-prototype"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  pressTab,
  resetEmulation,
  scrollElementTo,
  supportsCdp,
  waitForNoEndingOverlays,
  waitMs,
} from "../../setup/browser-helpers"

const ENGINE = server.browser

function logEmpirical(tag: string, data: Record<string, unknown>) {
  console.info(`[EMPIRICAL][${ENGINE}][${tag}] ${JSON.stringify(data)}`)
}

function getMaskImage(el: HTMLElement): string {
  const style = getComputedStyle(el)
  return (
    style.maskImage || style.getPropertyValue("-webkit-mask-image") || "none"
  )
}

async function waitForPopupOpen(): Promise<HTMLElement> {
  await expect
    .poll(() =>
      document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]',
      ),
    )
    .not.toBeNull()
  const popup = document.querySelector<HTMLElement>(
    '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]',
  )!
  await expect
    .poll(() => {
      if (
        !popup.isConnected ||
        popup.hasAttribute("data-starting-style") ||
        popup.hasAttribute("data-ending-style")
      ) {
        return false
      }
      const style = getComputedStyle(popup)
      if (style.opacity !== "1") return false
      if (style.transform !== "none") {
        const m = new DOMMatrixReadOnly(style.transform)
        if (Math.abs(m.a - 1) > 0.005 || Math.abs(m.d - 1) > 0.005) return false
      }
      return popup.getBoundingClientRect().height > 0
    })
    .toBe(true)
  await nextFrames(3)
  return popup
}

async function waitForPopupClosed(): Promise<void> {
  await expect
    .poll(() =>
      document.querySelector(
        '[data-slot="drawer-popup"], [data-slot="sheet-content"], [data-slot="popover-content"]',
      ),
    )
    .toBeNull()
  await waitForNoEndingOverlays()
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

// ===========================================================================
// EXPERIMENT A — Columns scroll, scroll-snap vs offsetTop, & Drawer swipe
// ===========================================================================

describe("Exp A: Columns scroll, snap & swipe", () => {
  it("A1: bottom Drawer swipe-ignore protects scrollTop=0 & AM/PM", async () => {
    const hasCdp = await emulateCoarseTouch(375, 667)

    // 1. Control: WITHOUT data-base-ui-swipe-ignore="y"
    const controlView = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="00:00"
        hourCycle={12}
        swipeIgnore="none"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()
    const controlColumns = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-columns"]',
    )!
    expect(controlColumns.getAttribute("data-base-ui-swipe-ignore")).toBeNull()

    const controlHourList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    await scrollElementTo(controlHourList, 0, 2)
    expect(controlHourList.scrollTop).toBe(0)

    let controlHourDismissed: boolean | "n/a-no-cdp" = "n/a-no-cdp"
    let controlPeriodDismissed: boolean | "n/a-no-cdp" = "n/a-no-cdp"

    if (hasCdp) {
      await dispatchVerticalSwipeDismiss(controlHourList)
      await waitMs(450)
      controlHourDismissed =
        document.querySelector('[data-slot="drawer-popup"]') === null
    }
    await controlView.unmount()
    await waitForNoEndingOverlays()

    // Control 2: 2-item AM/PM column without swipe-ignore
    if (hasCdp) {
      const controlPeriodView = await render(
        <TimePickerPrototypeHarness
          view="columns"
          defaultOpen
          defaultValue="09:00"
          hourCycle={12}
          swipeIgnore="none"
          responsive={{ base: "drawer", lg: "popover" }}
        />,
      )
      await waitForPopupOpen()
      const controlPeriodList = document.querySelector<HTMLElement>(
        '[data-column-list="period"]',
      )!
      expect(controlPeriodList.scrollHeight).toBeLessThanOrEqual(
        controlPeriodList.clientHeight + 1,
      )
      await dispatchVerticalSwipeDismiss(controlPeriodList)
      await waitMs(450)
      controlPeriodDismissed =
        document.querySelector('[data-slot="drawer-popup"]') === null
      await controlPeriodView.unmount()
      await waitForNoEndingOverlays()
    }

    // 2. Protected: WITH data-base-ui-swipe-ignore="y"
    const protectedView = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="00:00"
        hourCycle={12}
        swipeIgnore="y"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()
    const protectedColumns = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-columns"]',
    )!
    expect(protectedColumns.getAttribute("data-base-ui-swipe-ignore")).toBe("y")
    const hourList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    const periodList = document.querySelector<HTMLElement>(
      '[data-column-list="period"]',
    )!
    const periodScrollHeight = periodList.scrollHeight
    const periodClientHeight = periodList.clientHeight
    expect(getComputedStyle(hourList).touchAction).toBe("pan-y")
    expect(getComputedStyle(hourList).overscrollBehaviorY).toBe("contain")

    let protectedHourStayedOpen: boolean | "n/a-no-cdp" = "n/a-no-cdp"
    let protectedPeriodStayedOpen: boolean | "n/a-no-cdp" = "n/a-no-cdp"
    let headerStillDismisses: boolean | "n/a-no-cdp" = "n/a-no-cdp"

    if (hasCdp) {
      await scrollElementTo(hourList, 0, 2)
      await dispatchVerticalSwipeDismiss(hourList)
      await waitMs(250)
      protectedHourStayedOpen =
        document.querySelector('[data-slot="drawer-popup"]') !== null
      expect(protectedHourStayedOpen).toBe(true)

      await dispatchVerticalSwipeDismiss(periodList)
      await waitMs(250)
      protectedPeriodStayedOpen =
        document.querySelector('[data-slot="drawer-popup"]') !== null
      expect(protectedPeriodStayedOpen).toBe(true)

      const header = document.querySelector<HTMLElement>(
        '[data-slot="drawer-header"]',
      )!
      await dispatchVerticalSwipeDismiss(header)
      await waitForPopupClosed()
      headerStillDismisses = true
      expect(headerStillDismisses).toBe(true)
    }

    logEmpirical("A1-bottom-drawer-swipe", {
      hasCdp,
      controlHourAt0Dismissed: controlHourDismissed,
      controlPeriodDismissed,
      protectedHourAt0StayedOpen: protectedHourStayedOpen,
      protectedPeriodStayedOpen,
      headerStillDismisses,
      periodScrollHeight,
      periodClientHeight,
    })

    if (hasCdp) {
      expect(controlHourDismissed).toBe(true)
      expect(controlPeriodDismissed).toBe(true)
    }

    await protectedView.unmount()
  })

  it("A2: right Drawer preserves vertical scroll & horizontal dismiss", async () => {
    const hasCdp = await emulateCoarseTouch(375, 667)

    const view = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="09:00"
        hourCycle={24}
        swipeIgnore="y"
        responsive={{ base: { surface: "drawer", edge: "right" } }}
      />,
    )
    const popup = await waitForPopupOpen()
    expect(popup.getAttribute("data-edge")).toBe("right")

    const hourList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    let verticalDragKeptOpen: boolean | "n/a-no-cdp" = "n/a-no-cdp"
    let horizontalSwipeFromColumnsDismissed: boolean | "n/a-no-cdp" =
      "n/a-no-cdp"

    if (hasCdp) {
      // Vertical drag inside Hour column must NOT dismiss right Drawer
      await dispatchTouchDrag(hourList, 0, -120, { steps: 6, settleFrames: 4 })
      await waitMs(200)
      verticalDragKeptOpen =
        document.querySelector('[data-slot="drawer-popup"]') !== null
      expect(verticalDragKeptOpen).toBe(true)

      // Horizontal right-swipe starting on Columns MUST dismiss right Drawer (crossScrollAxis)
      await dispatchTouchDrag(hourList, 240, 0, { steps: 8, settleFrames: 4 })
      await waitForPopupClosed()
      horizontalSwipeFromColumnsDismissed = true
      expect(horizontalSwipeFromColumnsDismissed).toBe(true)
    }

    logEmpirical("A2-right-drawer-swipe", {
      hasCdp,
      verticalDragKeptOpen,
      horizontalSwipeFromColumnsDismissed,
    })

    await view.unmount()
  })

  it("A3: Free vs proximity vs mandatory scroll-snap & SC 2.5.7 click", async () => {
    await emulateCoarseTouch(375, 667)

    const configs: readonly {
      readonly label: string
      readonly snapMode: ProtoSnapMode
      readonly snapSpacerPadding: boolean
      readonly scrollBehavior: "smooth" | "auto"
    }[] = [
      {
        label: "free-smooth",
        snapMode: "free",
        snapSpacerPadding: false,
        scrollBehavior: "smooth",
      },
      {
        label: "proximity-no-spacer-smooth",
        snapMode: "proximity",
        snapSpacerPadding: false,
        scrollBehavior: "smooth",
      },
      {
        label: "proximity-with-spacer-smooth",
        snapMode: "proximity",
        snapSpacerPadding: true,
        scrollBehavior: "smooth",
      },
      {
        label: "mandatory-no-spacer-smooth",
        snapMode: "mandatory",
        snapSpacerPadding: false,
        scrollBehavior: "smooth",
      },
      {
        label: "mandatory-with-spacer-smooth",
        snapMode: "mandatory",
        snapSpacerPadding: true,
        scrollBehavior: "smooth",
      },
      {
        label: "mandatory-no-spacer-auto",
        snapMode: "mandatory",
        snapSpacerPadding: false,
        scrollBehavior: "auto",
      },
    ]

    const results: Record<string, unknown>[] = []

    for (const cfg of configs) {
      const view = await render(
        <TimePickerPrototypeHarness
          view="columns"
          defaultOpen
          defaultValue="00:00"
          hourCycle={24}
          minuteStep={5}
          snapMode={cfg.snapMode}
          snapSpacerPadding={cfg.snapSpacerPadding}
          scrollBehavior={cfg.scrollBehavior}
          responsive={{ base: "drawer", lg: "popover" }}
        />,
      )
      await waitForPopupOpen()

      const hourList = document.querySelector<HTMLElement>(
        '[data-column-list="hour"]',
      )!
      const listRect = hourList.getBoundingClientRect()
      const hourOptions = Array.from(
        hourList.querySelectorAll<HTMLElement>('[role="option"]'),
      )

      // Count how many options are visible at initial 00:00
      const visibleAtZero = hourOptions.filter((opt) => {
        const r = opt.getBoundingClientRect()
        return r.bottom > listRect.top + 2 && r.top < listRect.bottom - 2
      }).length

      // Direct click WCAG 2.2 SC 2.5.7 on visible non-centered option "02"
      const opt02 = hourList.querySelector<HTMLElement>(
        '[data-option-key="02"]',
      )!
      await userEvent.click(opt02)
      await waitMs(350)
      const draftAfterClick02 = document
        .querySelector('[data-slot="proto-draft"]')
        ?.textContent?.trim()
      expect(draftAfterClick02).toBe("02:00")

      // Rapid 6x ArrowDown stepping ("02" -> "08") to test smooth/auto offsetTop vs scroll-snap conflict
      opt02.focus({ preventScroll: true })
      for (let i = 0; i < 6; i += 1) {
        await userEvent.keyboard("{ArrowDown}")
        await nextFrames(1)
      }
      await waitMs(450)
      const opt08 = hourList.querySelector<HTMLElement>(
        '[data-option-key="08"]',
      )!
      const expectedScroll08 = computeCenterScrollTop(hourList, opt08)
      const actualScroll08 = hourList.scrollTop
      const deltaAfterRapidArrows = Math.round(
        Math.abs(actualScroll08 - expectedScroll08),
      )

      // Check bottom edge ("23") via End key
      await userEvent.keyboard("{End}")
      await waitMs(450)
      const opt23 = hourList.querySelector<HTMLElement>(
        '[data-option-key="23"]',
      )!
      const expectedScroll23 = computeCenterScrollTop(hourList, opt23)
      const actualScroll23 = hourList.scrollTop
      const deltaAtEnd = Math.round(Math.abs(actualScroll23 - expectedScroll23))

      // Programmatic off-grid scroll (+18px past option 06) to measure browser snap pull
      const opt06 = hourList.querySelector<HTMLElement>(
        '[data-option-key="06"]',
      )!
      const base06 = computeCenterScrollTop(hourList, opt06)
      const nudgedTarget = base06 + 18
      hourList.scrollTop = nudgedTarget
      await waitMs(350)
      const scrollAfterNudge = Math.round(hourList.scrollTop)
      const nudgeSnapShift = Math.round(scrollAfterNudge - nudgedTarget)

      results.push({
        label: cfg.label,
        computedSnapType: getComputedStyle(hourList).scrollSnapType,
        computedSnapAlign: getComputedStyle(opt02).scrollSnapAlign,
        listHeight: Math.round(listRect.height),
        visibleAtZero,
        directClickWorked: draftAfterClick02 === "02:00",
        expectedScroll08: Math.round(expectedScroll08),
        actualScroll08: Math.round(actualScroll08),
        deltaAfterRapidArrows,
        expectedScroll23: Math.round(expectedScroll23),
        actualScroll23: Math.round(actualScroll23),
        deltaAtEnd,
        nudgeSnapShift,
      })

      await view.unmount()
      await waitForNoEndingOverlays()
    }

    logEmpirical("A3-columns-snap-comparison", { results })
    expect(results.length).toBe(6)
  }, 30_000)

  it("A4: prefers-reduced-motion disables scroll-snap & centers instantly", async () => {
    const applied = await emulateReducedMotion("reduce")
    const view = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="00:00"
        hourCycle={24}
        snapMode="mandatory"
        scrollBehavior="smooth"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()

    const hourList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    const computedSnap = getComputedStyle(hourList).scrollSnapType
    const reducedFlag = prefersReducedMotion()

    const opt00 = hourList.querySelector<HTMLElement>('[data-option-key="00"]')!
    opt00.focus({ preventScroll: true })
    await userEvent.keyboard("{End}")
    await nextFrames(2)
    const opt23 = hourList.querySelector<HTMLElement>('[data-option-key="23"]')!
    const expected = computeCenterScrollTop(hourList, opt23)
    const immediateDelta = Math.round(Math.abs(hourList.scrollTop - expected))

    logEmpirical("A4-reduced-motion", {
      emulatedViaCdp: applied,
      reducedFlag,
      computedSnap,
      immediateDelta,
    })

    if (applied) {
      expect(reducedFlag).toBe(true)
      expect(computedSnap).toBe("none")
      expect(immediateDelta).toBeLessThanOrEqual(2)
    }

    await view.unmount()
  })

  it("A5: Sheet & Popover focus ring clearance and axe check", async () => {
    const surfaces: readonly {
      readonly name: string
      readonly vw: number
      readonly vh: number
      readonly responsive: Parameters<
        typeof TimePickerPrototypeHarness
      >[0]["responsive"]
    }[] = [
      {
        name: "popover-desktop",
        vw: 1280,
        vh: 800,
        responsive: { base: "drawer", lg: "popover" },
      },
      {
        name: "sheet-right",
        vw: 375,
        vh: 667,
        responsive: { base: { surface: "sheet", edge: "right" } },
      },
      {
        name: "sheet-bottom",
        vw: 375,
        vh: 667,
        responsive: { base: { surface: "sheet", edge: "bottom" } },
      },
    ]

    for (const s of surfaces) {
      await page.viewport(s.vw, s.vh)
      const view = await render(
        <TimePickerPrototypeHarness
          view="columns"
          defaultOpen
          defaultValue="09:00"
          hourCycle={12}
          responsive={s.responsive}
        />,
      )
      await waitForPopupOpen()

      const activeOpt = document.querySelector<HTMLElement>(
        '[data-column-list="hour"] [role="option"][tabindex="0"]',
      )!
      expect(activeOpt).not.toBeNull()
      activeOpt.focus()
      expectFocusRingUnclipped(activeOpt, 2)

      const axe = await runAxe()
      expect(axe.violations).toEqual([])

      await view.unmount()
      await waitForNoEndingOverlays()
    }
  })
})

// ===========================================================================
// EXPERIMENT B — All 4 Time Views in Popover, Drawer & Sheet
// ===========================================================================

describe("Exp B: 4 Time Views, fade, 2D Slots, List & blur", () => {
  it("B1: target sizes & input font-size across surfaces", async () => {
    const metrics: Record<string, Record<string, number>> = {}

    const measureSurface = async (
      name: string,
      setup: () => Promise<void>,
      responsive: Parameters<
        typeof TimePickerPrototypeHarness
      >[0]["responsive"],
    ) => {
      await setup()
      const entry: Record<string, number> = {}

      // Columns + Input + Presets
      const colView = await render(
        <TimePickerPrototypeHarness
          view="input-header"
          defaultOpen
          defaultValue="09:00"
          hourCycle={12}
          responsive={responsive}
        />,
      )
      await waitForPopupOpen()
      const colOpt = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-option"]',
      )!
      const presetBtn = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-preset"]',
      )!
      const headerInput = document.querySelector<HTMLInputElement>(
        '[data-slot="time-picker-input"] input',
      )!
      const applyBtn = document.querySelector<HTMLElement>(
        '[data-slot="selection-commit-apply"]',
      )!
      entry.columnOptionH = Math.round(colOpt.getBoundingClientRect().height)
      entry.columnOptionW = Math.round(colOpt.getBoundingClientRect().width)
      entry.presetH = Math.round(presetBtn.getBoundingClientRect().height)
      entry.inputFontSize = parsePx(getComputedStyle(headerInput).fontSize)
      entry.applyBtnH = Math.round(applyBtn.getBoundingClientRect().height)
      await colView.unmount()
      await waitForNoEndingOverlays()

      // Slots 2D
      const slotView = await render(
        <TimePickerPrototypeHarness
          view="slots-2d"
          defaultOpen
          defaultValue="09:00"
          responsive={responsive}
        />,
      )
      await waitForPopupOpen()
      const slotBtn = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-slot"]',
      )!
      entry.slotBtnH = Math.round(slotBtn.getBoundingClientRect().height)
      await slotView.unmount()
      await waitForNoEndingOverlays()

      // List
      const listView = await render(
        <TimePickerPrototypeHarness
          view="list"
          defaultOpen
          defaultValue="09:00"
          responsive={responsive}
        />,
      )
      await waitForPopupOpen()
      const listOpt = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-list-item"]',
      )!
      entry.listItemH = Math.round(listOpt.getBoundingClientRect().height)
      await listView.unmount()
      await waitForNoEndingOverlays()

      // External Input clock trigger
      const extView = await render(
        <TimePickerPrototypeHarness
          view="input-external"
          defaultOpen={false}
          defaultValue="09:00"
          responsive={responsive}
        />,
      )
      await nextFrames(2)
      const clockTrigger = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-input-trigger"]',
      )!
      const trigRect = clockTrigger.getBoundingClientRect()
      entry.clockTriggerW = Math.round(trigRect.width)
      entry.clockTriggerH = Math.round(trigRect.height)
      await extView.unmount()

      metrics[name] = entry
    }

    await measureSurface("popover-fine", () => emulateFineDesktop(1280, 800), {
      base: "drawer",
      lg: "popover",
    })
    if (supportsCdp()) {
      await measureSurface(
        "popover-coarse",
        async () => {
          await emulateCoarseTouch(1280, 800)
        },
        { base: "drawer", lg: "popover" },
      )
    }
    await measureSurface(
      "drawer-bottom-mobile",
      async () => {
        await emulateCoarseTouch(375, 667)
      },
      { base: "drawer", lg: "popover" },
    )
    await measureSurface(
      "sheet-right-mobile",
      async () => {
        await emulateCoarseTouch(375, 667)
      },
      { base: { surface: "sheet", edge: "right" } },
    )

    logEmpirical("B1-target-sizes", metrics)

    expect(metrics["popover-fine"].columnOptionH).toBeGreaterThanOrEqual(32)
    expect(metrics["popover-fine"].columnOptionW).toBeGreaterThanOrEqual(56)
    expect(metrics["popover-fine"].slotBtnH).toBeGreaterThanOrEqual(36)
    expect(metrics["popover-fine"].listItemH).toBeGreaterThanOrEqual(36)
    expect(metrics["popover-fine"].clockTriggerH).toBeGreaterThanOrEqual(24)

    expect(
      metrics["drawer-bottom-mobile"].columnOptionH,
    ).toBeGreaterThanOrEqual(44)
    expect(
      metrics["drawer-bottom-mobile"].columnOptionW,
    ).toBeGreaterThanOrEqual(56)
    expect(metrics["drawer-bottom-mobile"].slotBtnH).toBeGreaterThanOrEqual(44)
    expect(metrics["drawer-bottom-mobile"].listItemH).toBeGreaterThanOrEqual(48)
    expect(metrics["drawer-bottom-mobile"].presetH).toBeGreaterThanOrEqual(44)
    expect(metrics["drawer-bottom-mobile"].applyBtnH).toBeGreaterThanOrEqual(44)

    expect(metrics["sheet-right-mobile"].columnOptionH).toBeGreaterThanOrEqual(
      44,
    )
    expect(metrics["sheet-right-mobile"].slotBtnH).toBeGreaterThanOrEqual(44)
    expect(metrics["sheet-right-mobile"].listItemH).toBeGreaterThanOrEqual(48)

    if (supportsCdp()) {
      expect(metrics["popover-coarse"].columnOptionH).toBeGreaterThanOrEqual(44)
      expect(metrics["popover-coarse"].slotBtnH).toBeGreaterThanOrEqual(44)
      expect(metrics["popover-coarse"].listItemH).toBeGreaterThanOrEqual(44)
      expect(metrics["popover-coarse"].inputFontSize).toBeGreaterThanOrEqual(16)
      expect(metrics["popover-coarse"].clockTriggerH).toBeGreaterThanOrEqual(44)
      expect(
        metrics["drawer-bottom-mobile"].inputFontSize,
      ).toBeGreaterThanOrEqual(16)
    }
  })

  it("B2: CSS mask fade with 0 React re-renders & 0px override", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="00:00"
        hourCycle={24}
        fadeEnabled
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()

    const hourCol = document.querySelector<HTMLElement>('[data-column="hour"]')!
    const hourList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    const rendersBefore = Number(hourCol.getAttribute("data-render-count"))

    // Top: scrollTop === 0
    await scrollElementTo(hourList, 0, 2)
    const topStart = hourList.hasAttribute("data-overflow-start")
    const topEnd = hourList.hasAttribute("data-overflow-end")
    const topMask = getMaskImage(hourList)

    // Middle
    const maxScroll = hourList.scrollHeight - hourList.clientHeight
    await scrollElementTo(hourList, Math.round(maxScroll / 2), 2)
    const midStart = hourList.hasAttribute("data-overflow-start")
    const midEnd = hourList.hasAttribute("data-overflow-end")
    const midMask = getMaskImage(hourList)

    // Bottom
    await scrollElementTo(hourList, maxScroll, 2)
    const botStart = hourList.hasAttribute("data-overflow-start")
    const botEnd = hourList.hasAttribute("data-overflow-end")
    const botMask = getMaskImage(hourList)

    const rendersAfter = Number(hourCol.getAttribute("data-render-count"))
    await view.unmount()
    await waitForNoEndingOverlays()

    // Disabled fade via CSS custom property override
    const noFadeView = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="12:00"
        hourCycle={24}
        fadeEnabled={false}
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()
    const noFadeList = document.querySelector<HTMLElement>(
      '[data-column-list="hour"]',
    )!
    const fadeSizeVar = getComputedStyle(noFadeList)
      .getPropertyValue("--time-picker-fade-size")
      .trim()
    const noFadeMask = getMaskImage(noFadeList)

    logEmpirical("B2-css-mask-fade", {
      rendersBefore,
      rendersAfter,
      reRendersOnScroll: rendersAfter - rendersBefore,
      top: {
        start: topStart,
        end: topEnd,
        hasGradient: topMask.includes("gradient"),
      },
      mid: {
        start: midStart,
        end: midEnd,
        hasGradient: midMask.includes("gradient"),
      },
      bot: {
        start: botStart,
        end: botEnd,
        hasGradient: botMask.includes("gradient"),
      },
      noFadeVar: fadeSizeVar,
      noFadeMask,
    })

    expect(rendersAfter).toBe(rendersBefore)
    expect(topStart).toBe(false)
    expect(topEnd).toBe(true)
    expect(topMask).toContain("gradient")
    expect(midStart).toBe(true)
    expect(midEnd).toBe(true)
    expect(botStart).toBe(true)
    expect(botEnd).toBe(false)
    expect(fadeSizeVar).toBe("0px")

    await noFadeView.unmount()
  })

  it("B3: Slots 2D geometric keyboard nav & single tab-stop", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <TimePickerPrototypeHarness
        view="slots-2d"
        defaultOpen
        defaultValue="09:00"
        commitMode="staged"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()

    const slotsGroup = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-slots"]',
    )!
    const tabStops = slotsGroup.querySelectorAll('[tabindex="0"]')
    expect(tabStops.length).toBe(1)

    const slot0900 = slotsGroup.querySelector<HTMLButtonElement>(
      '[data-slot-value="09:00"]',
    )!
    slot0900.focus()
    expect(document.activeElement).toBe(slot0900)

    // ArrowRight -> 09:30, ArrowRight -> 10:00 (must NOT select yet!)
    await userEvent.keyboard("{ArrowRight}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("09:30")
    await userEvent.keyboard("{ArrowRight}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("10:00")
    // Verify draft is STILL 09:00 (no selection-follows-focus!)
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("09:00")

    // ArrowDown from 10:00 (row 0, col 2) -> lands in row 1 col 2 (11:30, since 10:30 is disabled in col 0!)
    await userEvent.keyboard("{ArrowDown}")
    const afterDown = (document.activeElement as HTMLElement).getAttribute(
      "data-slot-value",
    )
    expect(afterDown).toBe("11:30")

    // ArrowLeft -> 11:00 (row 1, col 1)
    await userEvent.keyboard("{ArrowLeft}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("11:00")

    // ArrowUp -> 09:30 (row 0, col 1)
    await userEvent.keyboard("{ArrowUp}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("09:30")

    // End -> 14:30, Home -> 09:00
    await userEvent.keyboard("{End}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("14:30")
    await userEvent.keyboard("{Home}")
    expect(
      (document.activeElement as HTMLElement).getAttribute("data-slot-value"),
    ).toBe("09:00")

    // Move to 14:30 and activate manually with Enter
    await userEvent.keyboard("{End}{Enter}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("14:30")

    // Single tab-stop: Tab exits Slots straight into footer (Clear/Cancel/Apply)
    await pressTab()
    const focusedAfterTab = document.activeElement as HTMLElement | null
    expect(
      focusedAfterTab?.closest('[data-slot="time-picker-slots"]'),
    ).toBeNull()
    expect(
      focusedAfterTab?.closest('[data-slot="selection-commit-footer"]'),
    ).not.toBeNull()

    logEmpirical("B3-slots-2d-nav", {
      tabStopCount: tabStops.length,
      afterDownFrom1000: afterDown,
      exitedToFooterSlot: focusedAfterTab?.getAttribute("data-slot"),
    })

    await view.unmount()
  })

  it("B4: List typeahead & contain-intrinsic-size alignment", async () => {
    await emulateCoarseTouch(375, 667)

    // Part 1: Typeahead with Space preserved in 12h List ("02:30 PM")
    const taView = await render(
      <TimePickerPrototypeHarness
        view="list"
        defaultOpen
        defaultValue="00:00"
        hourCycle={12}
        listStepMinutes={15}
        commitMode="staged"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()
    const taList = document.querySelector<HTMLElement>(
      '[data-slot="time-picker-list"]',
    )!
    const firstOpt = taList.querySelector<HTMLElement>('[role="option"]')!
    firstOpt.focus({ preventScroll: true })

    await userEvent.keyboard("02:30 p")
    const focusedAfterTypeahead = (
      document.activeElement as HTMLElement | null
    )?.getAttribute("data-list-value")
    const draftAfterTypeahead = document
      .querySelector('[data-slot="proto-draft"]')
      ?.textContent?.trim()
    expect(focusedAfterTypeahead).toBe("14:30")
    expect(draftAfterTypeahead).toBe("00:00") // Space mid-query did NOT prematurely select!
    await taView.unmount()
    await waitForNoEndingOverlays()

    // Part 2: Measure offsetTop centering drift on 288-item (5-min) Drawer list (48px rows)
    const modes: readonly ProtoIntrinsicSizeMode[] = [
      "none",
      "matched",
      "matched-padded-bug",
      "mismatched",
    ]
    const driftResults: Record<string, unknown>[] = []

    for (const mode of modes) {
      const view = await render(
        <TimePickerPrototypeHarness
          view="list"
          defaultOpen
          defaultValue="22:00"
          hourCycle={24}
          listStepMinutes={5}
          intrinsicSizeMode={mode}
          responsive={{ base: "drawer", lg: "popover" }}
        />,
      )
      await waitForPopupOpen()
      const list = document.querySelector<HTMLElement>(
        '[data-slot="time-picker-list"]',
      )!
      const opt2200 = list.querySelector<HTMLElement>(
        '[data-list-value="22:00"]',
      )!
      const listRect = list.getBoundingClientRect()
      const optRect = opt2200.getBoundingClientRect()
      const listCenterY = listRect.top + listRect.height / 2
      const optCenterY = optRect.top + optRect.height / 2
      const visualCenterErrorPx = Math.round(Math.abs(optCenterY - listCenterY))
      const inViewport =
        optRect.top >= listRect.top - 1 && optRect.bottom <= listRect.bottom + 1

      driftResults.push({
        mode,
        itemHeight: Math.round(optRect.height),
        scrollHeight: list.scrollHeight,
        scrollTop: Math.round(list.scrollTop),
        offsetTop: opt2200.offsetTop,
        visualCenterErrorPx,
        inViewport,
      })

      await view.unmount()
      await waitForNoEndingOverlays()
    }

    logEmpirical("B4-list-intrinsic-size-288", {
      typeaheadFocused: focusedAfterTypeahead,
      driftResults,
    })

    const matchedRow = driftResults.find((r) => r.mode === "matched")!
    expect(matchedRow.inViewport).toBe(true)
    expect(matchedRow.visualCenterErrorPx as number).toBeLessThanOrEqual(4)
  })

  it("B5: naive blur vs flushPendingInput/discardPendingInput", async () => {
    await emulateFineDesktop(1280, 800)

    const runScenario = async (
      strategy: "naive-blur-only" | "contract",
      typedText: string,
      buttonSlot:
        | "selection-commit-apply"
        | "selection-commit-clear"
        | "selection-commit-cancel",
      simulateNoBlurOnApply = false,
    ) => {
      const invalidCalls: string[] = []
      const blurEvents: { relatedTargetTag: string | null }[] = []

      const view = await render(
        <TimePickerPrototypeHarness
          view="input-header"
          defaultOpen
          defaultValue="09:00"
          hourCycle={24}
          commitMode="staged"
          blurStrategy={strategy}
          simulateNoBlurOnApply={simulateNoBlurOnApply}
          onInvalidInput={(raw) => invalidCalls.push(raw)}
          onBlurEvent={(info) => blurEvents.push(info)}
          responsive={{ base: "drawer", lg: "popover" }}
        />,
      )
      await waitForPopupOpen()

      const input = document.querySelector<HTMLInputElement>(
        '[data-slot="time-picker-input"] input',
      )!
      await userEvent.click(input)
      await userEvent.clear(input)
      await userEvent.type(input, typedText)

      const btn = document.querySelector<HTMLButtonElement>(
        `[data-slot="${buttonSlot}"]`,
      )!
      let blurCountAtClick = -1
      btn.addEventListener(
        "click",
        () => {
          blurCountAtClick = blurEvents.length
        },
        { capture: true, once: true },
      )
      await userEvent.click(btn)
      await waitMs(280)

      const committed = document
        .querySelector('[data-slot="proto-committed"]')
        ?.textContent?.trim()
      const draft = document
        .querySelector('[data-slot="proto-draft"]')
        ?.textContent?.trim()
      const stillOpen =
        document.querySelector(
          '[data-slot="popover-content"]:not([data-ending-style])',
        ) !== null

      await view.unmount()
      await waitForNoEndingOverlays()

      return {
        strategy,
        typedText,
        buttonSlot,
        simulateNoBlurOnApply,
        blurCountAtClick,
        blurCountAfterClose: blurEvents.length,
        blurRelatedTarget: blurEvents[0]?.relatedTargetTag ?? null,
        invalidCalls,
        committed,
        draft,
        stillOpen,
      }
    }

    const applyNaive = await runScenario(
      "naive-blur-only",
      "14:30",
      "selection-commit-apply",
    )
    const applyContract = await runScenario(
      "contract",
      "14:30",
      "selection-commit-apply",
    )
    // Exact macOS Safari non-focusing button simulation (blurCount === 0 on Apply click!)
    const applyNoBlurNaive = await runScenario(
      "naive-blur-only",
      "14:30",
      "selection-commit-apply",
      true,
    )
    const applyNoBlurContract = await runScenario(
      "contract",
      "14:30",
      "selection-commit-apply",
      true,
    )
    const clearNaive = await runScenario(
      "naive-blur-only",
      "99:99",
      "selection-commit-clear",
    )
    const clearContract = await runScenario(
      "contract",
      "99:99",
      "selection-commit-clear",
    )
    const cancelNaive = await runScenario(
      "naive-blur-only",
      "99:99",
      "selection-commit-cancel",
    )
    const cancelContract = await runScenario(
      "contract",
      "99:99",
      "selection-commit-cancel",
    )

    logEmpirical("B5-safari-blur-flush-contract", {
      applyNaive,
      applyContract,
      applyNoBlurNaive,
      applyNoBlurContract,
      clearNaive,
      clearContract,
      cancelNaive,
      cancelContract,
    })

    // Naive fails stale-commit when button does not blur input before click (macOS Safari) AND fires false-positive onInvalidInput on Clear/Cancel!
    expect(applyNoBlurNaive.blurCountAtClick).toBe(0)
    expect(applyNoBlurNaive.committed).toBe("09:00")
    expect(clearNaive.invalidCalls).toEqual(["99:99"])
    expect(cancelNaive.invalidCalls).toEqual(["99:99"])

    // Contract MUST succeed cleanly on BOTH Chromium and WebKit, even with 0 blur events before Apply click!
    expect(applyContract.committed).toBe("14:30")
    expect(applyContract.stillOpen).toBe(false)
    expect(applyNoBlurContract.blurCountAtClick).toBe(0)
    expect(applyNoBlurContract.committed).toBe("14:30")
    expect(applyNoBlurContract.stillOpen).toBe(false)
    expect(clearContract.invalidCalls).toEqual([])
    expect(clearContract.draft).toBe("empty")
    expect(cancelContract.invalidCalls).toEqual([])
    expect(cancelContract.committed).toBe("09:00")
    expect(cancelContract.stillOpen).toBe(false)
  }, 30_000)
})

// ===========================================================================
// EXPERIMENT C — Keyboard, focus & touch virtual-keyboard hygiene
// ===========================================================================

describe("Exp C: Keyboard, focus & virtual keyboard", () => {
  it("C1: useTouchSafeInitialFocus touch vs keyboard open", async () => {
    const hasCdp = await emulateCoarseTouch(375, 667)

    // 1. Touch open on input-header Drawer -> focus MUST land on popup, NOT <input>
    const touchView = await render(
      <TimePickerPrototypeHarness
        view="input-header"
        defaultOpen={false}
        defaultValue="09:00"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    const trigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="proto-trigger"]',
    )!
    let touchActiveTag: string | null = null
    let touchFocusedInput: boolean | "n/a-no-cdp" = "n/a-no-cdp"

    if (hasCdp) {
      await dispatchTouchTap(trigger, { enableTouch: true, settleFrames: 4 })
      const popup = await waitForPopupOpen()
      const active = document.activeElement as HTMLElement | null
      touchActiveTag = active?.tagName ?? null
      touchFocusedInput = active?.tagName === "INPUT"
      expect(touchFocusedInput).toBe(false)
      expect(active === popup || popup.contains(active)).toBe(true)
    }
    await touchView.unmount()
    await waitForNoEndingOverlays()

    // 2. Keyboard open on input-header Drawer -> focus MUST land on <input>
    await emulateFineDesktop(1280, 800)
    const kbInputView = await render(
      <TimePickerPrototypeHarness
        view="input-header"
        defaultOpen={false}
        defaultValue="09:00"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    const kbInputTrigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="proto-trigger"]',
    )!
    kbInputTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await waitForPopupOpen()
    const kbInputActiveTag = document.activeElement?.tagName ?? null
    expect(kbInputActiveTag).toBe("INPUT")
    await kbInputView.unmount()
    await waitForNoEndingOverlays()

    // 3. Keyboard open on Columns Drawer -> focus MUST land on first active option
    const kbColView = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen={false}
        defaultValue="09:00"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    const kbColTrigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="proto-trigger"]',
    )!
    kbColTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await waitForPopupOpen()
    const kbColActiveRole = document.activeElement?.getAttribute("role")
    expect(kbColActiveRole).toBe("option")

    logEmpirical("C1-touch-safe-initial-focus", {
      hasCdp,
      touchActiveTag,
      touchFocusedInput,
      kbInputActiveTag,
      kbColActiveRole,
    })

    await kbColView.unmount()
  })

  it("C2: portal & editable onKeyDown isolation", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <TimePickerPrototypeHarness
        view="input-header"
        defaultOpen
        defaultValue="09:00"
        hourCycle={24}
        commitMode="staged"
        withNestedPortal
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()

    // 1. Editable <input> retains OS keys without triggering Columns handler
    const headerInput = document.querySelector<HTMLInputElement>(
      '[data-slot="time-picker-input"] input',
    )!
    await userEvent.click(headerInput)
    await userEvent.clear(headerInput)
    await userEvent.type(headerInput, "15:45")
    await userEvent.keyboard("{ArrowLeft}{Backspace}3")
    expect(headerInput.value).toBe("15:35")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("09:00")

    // 2. Non-editable button inside React portal mounted under Hour listbox
    // (Focusing portalBtn legitimately blurs headerInput -> commits "15:35")
    const portalBtn = document.querySelector<HTMLButtonElement>(
      '[data-testid="nested-portal-button"]',
    )!
    expect(portalBtn).not.toBeNull()
    portalBtn.focus()
    await nextFrames(2)
    const baselineAfterBlur = document
      .querySelector('[data-slot="proto-draft"]')
      ?.textContent?.trim()
    expect(baselineAfterBlur).toBe("15:35")

    await userEvent.keyboard("{ArrowDown}{End}{Enter}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("15:35")
    expect(
      document.querySelector('[data-slot="popover-content"]'),
    ).not.toBeNull()

    // 3. Editable input inside React portal
    const portalInput = document.querySelector<HTMLInputElement>(
      '[data-testid="nested-portal-input"]',
    )!
    portalInput.focus()
    await userEvent.type(portalInput, "23")
    await userEvent.keyboard("{ArrowDown}{Home}")
    expect(portalInput.value).toBe("23")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("15:35")

    logEmpirical("C2-portal-editable-isolation", {
      headerInputValue: headerInput.value,
      portalInputValue: portalInput.value,
      draftPreservedAfterPortalKeys: "15:35",
    })

    await view.unmount()
  })

  it("C3: Input in Header vs ScrollBody (16px phone/tablet, swipe, kb)", async () => {
    const hasCdp = await emulateCoarseTouch(375, 667)

    const measurePlacement = async (
      viewKind: "input-header" | "input-body",
      inputCoarseFontFix: boolean,
      vpW: number,
      vpH: number,
    ) => {
      await emulateCoarseTouch(vpW, vpH)
      const view = await render(
        <TimePickerPrototypeHarness
          view={viewKind}
          defaultOpen
          defaultValue="09:00"
          hourCycle={24}
          inputCoarseFontFix={inputCoarseFontFix}
          responsive={{ base: "drawer" }}
        />,
      )
      const popup = await waitForPopupOpen()
      const frame = document.querySelector<HTMLElement>(
        '[data-slot="responsive-picker-frame"]',
      )!
      const input = document.querySelector<HTMLInputElement>(
        '[data-slot="time-picker-input"] input',
      )!
      const fontSize = parsePx(getComputedStyle(input).fontSize)

      let swipeOnInputKeptOpen: boolean | "n/a-no-cdp" = "n/a-no-cdp"
      if (hasCdp && inputCoarseFontFix && vpW === 375) {
        await dispatchVerticalSwipeDismiss(input)
        await waitMs(200)
        swipeOnInputKeptOpen =
          document.querySelector('[data-slot="drawer-popup"]') !== null
        expect(swipeOnInputKeptOpen).toBe(true)
      }

      popup.style.setProperty("--drawer-keyboard-inset", "260px")
      await nextFrames(3)
      const framePaddingBottom = parsePx(getComputedStyle(frame).paddingBottom)
      const inputBottomAfterKb = Math.round(
        input.getBoundingClientRect().bottom,
      )
      const visibleAboveKeyboard = inputBottomAfterKb <= vpH - 260

      await view.unmount()
      await waitForNoEndingOverlays()

      return {
        viewport: `${vpW}x${vpH}`,
        viewKind,
        inputCoarseFontFix,
        fontSize,
        swipeOnInputKeptOpen,
        framePaddingBottom,
        inputBottomAfterKb,
        visibleAboveKeyboard,
      }
    }

    const phoneHeaderNoFix = await measurePlacement(
      "input-header",
      false,
      375,
      667,
    )
    const phoneBodyNoFix = await measurePlacement("input-body", false, 375, 667)
    const phoneHeaderFix = await measurePlacement(
      "input-header",
      true,
      375,
      667,
    )
    const phoneBodyFix = await measurePlacement("input-body", true, 375, 667)
    // iPad / tablet (>= md 768px): stock <Input> drops to md:text-sm (14px)!
    const tabletHeaderNoFix = await measurePlacement(
      "input-header",
      false,
      820,
      1180,
    )
    const tabletBodyNoFix = await measurePlacement(
      "input-body",
      false,
      820,
      1180,
    )
    const tabletBodyFix = await measurePlacement("input-body", true, 820, 1180)

    logEmpirical("C3-input-header-vs-body-drawer", {
      hasCdp,
      phoneHeaderNoFix,
      phoneBodyNoFix,
      phoneHeaderFix,
      phoneBodyFix,
      tabletHeaderNoFix,
      tabletBodyNoFix,
      tabletBodyFix,
    })

    expect(phoneHeaderFix.framePaddingBottom).toBe(260)
    expect(phoneBodyFix.framePaddingBottom).toBe(260)
    expect(phoneHeaderFix.visibleAboveKeyboard).toBe(true)
    expect(phoneBodyFix.visibleAboveKeyboard).toBe(true)

    if (hasCdp) {
      // On phone (< md 768px), stock <Input> already uses text-base (16px).
      expect(phoneBodyNoFix.fontSize).toBe(16)
      // On tablet (>= md 768px) coarse pointer, stock <Input> md:text-sm drops to 14px in ScrollBody unless fixed!
      expect(tabletHeaderNoFix.fontSize).toBe(16)
      expect(tabletBodyNoFix.fontSize).toBe(14)
      expect(tabletBodyFix.fontSize).toBe(16)
    }
  })

  it("C4: full Columns keyboard matrix", async () => {
    await emulateFineDesktop(1280, 800)

    const view = await render(
      <TimePickerPrototypeHarness
        view="columns"
        defaultOpen
        defaultValue="09:00"
        hourCycle={12}
        minuteStep={15}
        disabledHours={[10]}
        commitMode="staged"
        responsive={{ base: "drawer", lg: "popover" }}
      />,
    )
    await waitForPopupOpen()

    const opt09 = document.querySelector<HTMLElement>(
      '[data-column-list="hour"] [data-option-key="09"]',
    )!
    opt09.focus({ preventScroll: true })

    // ArrowDown from 09 MUST skip disabled 10 -> land on 11
    await userEvent.keyboard("{ArrowDown}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("11:00")

    // ArrowRight -> Minute column; type "3" -> prefix match "30"
    await userEvent.keyboard("{ArrowRight}3")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("11:30")

    // ArrowRight -> AM/PM column; press "p" -> PM (23:30)
    await userEvent.keyboard("{ArrowRight}p")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("23:30")

    // ArrowLeft x2 -> Hour column; Home -> 12 PM (12:30), PageDown -> +5 (17:30)
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}{Home}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("12:30")
    await userEvent.keyboard("{PageDown}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("17:30")

    // Space keeps overlay open; Enter commits staged draft and closes overlay
    await userEvent.keyboard(" ")
    expect(
      document.querySelector('[data-slot="popover-content"]'),
    ).not.toBeNull()
    await userEvent.keyboard("{Enter}")
    await waitForPopupClosed()
    expect(
      document
        .querySelector('[data-slot="proto-committed"]')
        ?.textContent?.trim(),
    ).toBe("17:30")

    // Reopen and verify Escape discards staged edit & Alt+ArrowUp closes
    const trigger = document.querySelector<HTMLButtonElement>(
      '[data-testid="proto-trigger"]',
    )!
    await userEvent.click(trigger)
    await waitForPopupOpen()
    const activeHour = document.querySelector<HTMLElement>(
      '[data-column-list="hour"] [tabindex="0"]',
    )!
    activeHour.focus({ preventScroll: true })
    await userEvent.keyboard("{ArrowUp}")
    expect(
      document.querySelector('[data-slot="proto-draft"]')?.textContent?.trim(),
    ).toBe("16:30")
    await userEvent.keyboard("{Escape}")
    await waitForPopupClosed()
    expect(
      document
        .querySelector('[data-slot="proto-committed"]')
        ?.textContent?.trim(),
    ).toBe("17:30")

    // Reopen and verify Alt+ArrowUp closes
    await userEvent.click(trigger)
    await waitForPopupOpen()
    const activeHour2 = document.querySelector<HTMLElement>(
      '[data-column-list="hour"] [tabindex="0"]',
    )!
    activeHour2.focus({ preventScroll: true })
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}")
    await waitForPopupClosed()

    await view.unmount()
  })
})

// ===========================================================================
// EXPERIMENT D — Mobile DateTime (375x667 & 390x844) empirical layout metrics
// ===========================================================================

describe("Exp D: Mobile DateTime layouts", () => {
  it("D1: measures 5 DateTime layouts at 375x667 & 390x844 + Calendar remount trap", async () => {
    // First prove stock <Calendar> remounts on tab switch without STABLE_CALENDAR_COMPONENTS
    await emulateCoarseTouch(375, 667)
    const stockCalView = await render(
      <DateTimeMobilePrototypeHarness
        layout="tabs-columns"
        defaultOpen
        stableCalendarRoot={false}
      />,
    )
    await waitForPopupOpen()
    const stockCalBefore = document.querySelector('[data-slot="calendar"]')
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-slot="datetime-tab-time"]',
      )!,
    )
    await nextFrames(2)
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-slot="datetime-tab-date"]',
      )!,
    )
    await nextFrames(2)
    const stockCalendarRemountedOnTabSwitch =
      document.querySelector('[data-slot="calendar"]') !== stockCalBefore
    expect(stockCalendarRemountedOnTabSwitch).toBe(true)
    await stockCalView.unmount()
    await waitForNoEndingOverlays()
    const viewports = [
      { label: "375x667", w: 375, h: 667 },
      { label: "390x844", w: 390, h: 844 },
    ] as const
    const layouts: readonly ProtoDateTimeLayout[] = [
      "tabs-columns",
      "tabs-slots",
      "tabs-list",
      "stacked-columns",
      "stacked-input-presets",
    ]

    const report: Record<string, unknown>[] = []

    for (const vp of viewports) {
      await emulateCoarseTouch(vp.w, vp.h)
      const drawerCapPx = vp.h - 96 // stock calc(100dvh - 6rem)

      for (const layout of layouts) {
        const view = await render(
          <DateTimeMobilePrototypeHarness layout={layout} defaultOpen />,
        )
        const popup = await waitForPopupOpen()
        const header = document.querySelector<HTMLElement>(
          '[data-slot="responsive-picker-header"]',
        )!
        const scrollBody = document.querySelector<HTMLElement>(
          '[data-slot="datetime-scroll-body"]',
        )!
        const footer = document.querySelector<HTMLElement>(
          '[data-slot="selection-commit-footer"]',
        )!
        const calendar = document.querySelector<HTMLElement>(
          '[data-slot="calendar"]',
        )!
        const tabsList = document.querySelector<HTMLElement>(
          '[data-slot="datetime-tabs-list"]',
        )
        const tabBtn = document.querySelector<HTMLElement>(
          '[data-slot="datetime-tab-date"]',
        )

        const popupH = Math.round(popup.getBoundingClientRect().height)
        const headerH = Math.round(header.getBoundingClientRect().height)
        const tabsListH = tabsList
          ? Math.round(tabsList.getBoundingClientRect().height)
          : 0
        const tabBtnH = tabBtn
          ? Math.round(tabBtn.getBoundingClientRect().height)
          : 0
        const footerH = Math.round(footer.getBoundingClientRect().height)
        const calendarH = Math.round(calendar.getBoundingClientRect().height)
        const bodyClientH = scrollBody.clientHeight
        const bodyScrollH = scrollBody.scrollHeight
        const outerOverflowPx = Math.max(0, bodyScrollH - bodyClientH)

        let tab2BodyOverflowPx = 0
        let timeViewH: number
        let timeVisibleAboveFoldPx: number
        let hasDoubleVerticalScroll: boolean
        let calendarPreservedOnTabSwitch: boolean | null = null

        if (layout.startsWith("tabs-")) {
          expect(tabBtnH).toBeGreaterThanOrEqual(44)
          const calBefore = calendar
          const timeTab = document.querySelector<HTMLButtonElement>(
            '[data-slot="datetime-tab-time"]',
          )!
          await userEvent.click(timeTab)
          await nextFrames(3)

          const timePanel = document.querySelector<HTMLElement>(
            '[data-slot="datetime-panel-time"]',
          )!
          timeViewH = Math.round(timePanel.getBoundingClientRect().height)
          tab2BodyOverflowPx = Math.max(
            0,
            scrollBody.scrollHeight - scrollBody.clientHeight,
          )
          const innerScrollers = Array.from(
            timePanel.querySelectorAll<HTMLElement>(
              '[data-slot="time-picker-column-list"], [data-slot="time-picker-list"]',
            ),
          )
          const anyInnerScrolls = innerScrollers.some(
            (el) => el.scrollHeight > el.clientHeight + 1,
          )
          hasDoubleVerticalScroll = tab2BodyOverflowPx > 1 && anyInnerScrolls
          timeVisibleAboveFoldPx = Math.round(
            Math.max(
              0,
              Math.min(
                scrollBody.getBoundingClientRect().bottom,
                timePanel.getBoundingClientRect().bottom,
              ) - timePanel.getBoundingClientRect().top,
            ),
          )
          // Switch back and verify keepMounted preserved exact Calendar DOM node
          const dateTab = document.querySelector<HTMLButtonElement>(
            '[data-slot="datetime-tab-date"]',
          )!
          await userEvent.click(dateTab)
          await nextFrames(2)
          calendarPreservedOnTabSwitch =
            document.querySelector('[data-slot="calendar"]') === calBefore
          expect(calendarPreservedOnTabSwitch).toBe(true)

          if (vp.label === "375x667" && layout === "tabs-columns") {
            const axe = await runAxe()
            expect(axe.violations).toEqual([])
          }
        } else {
          const stackedTime = document.querySelector<HTMLElement>(
            '[data-slot="datetime-stacked-time"]',
          )!
          const stackedRect = stackedTime.getBoundingClientRect()
          const bodyRect = scrollBody.getBoundingClientRect()
          timeViewH = Math.round(stackedRect.height)
          timeVisibleAboveFoldPx = Math.round(
            Math.max(
              0,
              Math.min(bodyRect.bottom, stackedRect.bottom) - stackedRect.top,
            ),
          )
          const innerScrollers = Array.from(
            stackedTime.querySelectorAll<HTMLElement>(
              '[data-slot="time-picker-column-list"]',
            ),
          )
          const anyInnerScrolls = innerScrollers.some(
            (el) => el.scrollHeight > el.clientHeight + 1,
          )
          hasDoubleVerticalScroll = outerOverflowPx > 1 && anyInnerScrolls
        }

        report.push({
          viewport: vp.label,
          drawerCapPx,
          layout,
          popupH,
          headerH,
          tabsListH,
          tabBtnH,
          footerH,
          calendarH,
          bodyClientH,
          bodyScrollH,
          outerOverflowPx,
          tab2BodyOverflowPx,
          timeViewH,
          timeVisibleAboveFoldPx,
          hasDoubleVerticalScroll,
          calendarPreservedOnTabSwitch,
        })

        await view.unmount()
        await waitForNoEndingOverlays()
      }
    }

    logEmpirical("D1-datetime-mobile-layouts", {
      stockCalendarRemountedOnTabSwitch,
      report,
    })

    // Verify core architectural hypotheses at 375x667
    const stackedCols375 = report.find(
      (r) => r.viewport === "375x667" && r.layout === "stacked-columns",
    )!
    const tabsCols375 = report.find(
      (r) => r.viewport === "375x667" && r.layout === "tabs-columns",
    )!
    const stackedInput375 = report.find(
      (r) => r.viewport === "375x667" && r.layout === "stacked-input-presets",
    )!

    expect(stackedCols375.hasDoubleVerticalScroll).toBe(true)
    expect(tabsCols375.hasDoubleVerticalScroll).toBe(false)
    expect(stackedInput375.hasDoubleVerticalScroll).toBe(false)
  }, 30_000)
})
