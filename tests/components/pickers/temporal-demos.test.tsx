import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { ResponsiveDatePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-picker-demo"
import { ResponsiveDateRangePickerDemo } from "../../../registry/shadcn/examples/pickers/responsive-date-range-picker-demo"
import { DateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/date-time-picker-demo"
import { ResponsiveDateTimePickerDemo } from "../../../registry/shadcn/examples/pickers/datetime/responsive-date-time-picker-demo"
import { ResponsiveTimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-picker-demo"
import { ResponsiveTimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/responsive-time-range-picker-demo"
import { TimePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-picker-demo"
import { TimeRangePickerDemo } from "../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  waitForNoEndingOverlays,
} from "../../setup/browser-helpers"

async function waitForPopup(selector: string): Promise<HTMLElement> {
  let found: HTMLElement | null = null
  await expect
    .poll(() => {
      found = document.querySelector<HTMLElement>(selector)
      return found !== null && found.getBoundingClientRect().height > 0
    })
    .toBe(true)
  await nextFrames(2)
  return found!
}

interface ReactFiberLike {
  readonly type?: unknown
  readonly return?: ReactFiberLike | null
  readonly alternate?: ReactFiberLike | null
}

function findAncestorComponentFiber(
  element: Element,
  componentName: string,
): ReactFiberLike | null {
  const fiberKey = Object.keys(element).find((key) =>
    key.startsWith("__reactFiber$"),
  )
  let fiber =
    fiberKey !== undefined
      ? ((element as unknown as Record<string, unknown>)[
          fiberKey
        ] as ReactFiberLike | null)
      : null
  while (fiber !== null && fiber !== undefined) {
    if (
      typeof fiber.type === "function" &&
      (fiber.type as { name?: string }).name === componentName
    ) {
      return fiber
    }
    fiber = fiber.return ?? null
  }
  return null
}

afterEach(async () => {
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
  await waitForNoEndingOverlays()
})

describe("Temporal showcase demos", () => {
  it("sizes DstAmbiguityControls >= 44px on Drawer and Sheet with high-contrast active state in Light and Dark", async () => {
    // 1. Mobile coarse Drawer (390x844)
    await emulateCoarseTouch(390, 844)
    const drawerView = await render(
      <main className="p-4">
        <ResponsiveDateTimePickerDemo />
      </main>,
    )

    const mobileDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(mobileDstTrigger)
    const drawerPopup = await waitForPopup('[data-slot="drawer-popup"]')

    const mobileTimeTab = Array.from(
      drawerPopup.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.trim() === "Time")!
    await userEvent.click(mobileTimeTab)
    await nextFrames(2)

    const drawerEarlier = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
    const drawerLater = Array.from(
      drawerPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Later (EST)"))!

    expect(drawerEarlier.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerEarlier.getBoundingClientRect().width).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerLater.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(drawerLater.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)

    await userEvent.keyboard("{Escape}")
    await drawerView.unmount()
    await waitForNoEndingOverlays()

    // 2. Tablet Sheet (768x1024)
    await emulateFineDesktop(768, 1024)
    const sheetView = await render(
      <main className="p-4">
        <ResponsiveDateTimePickerDemo />
      </main>,
    )

    const tabletDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(tabletDstTrigger)
    const sheetPopup = await waitForPopup('[data-slot="sheet-content"]')

    const tabletTimeTab = Array.from(
      sheetPopup.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).find((tab) => tab.textContent?.trim() === "Time")!
    await userEvent.click(tabletTimeTab)
    await nextFrames(2)

    const sheetEarlier = Array.from(
      sheetPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
    const sheetLater = Array.from(
      sheetPopup.querySelectorAll<HTMLButtonElement>("button"),
    ).find((b) => b.textContent?.includes("Later (EST)"))!

    expect(sheetEarlier.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44,
    )
    expect(sheetLater.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

    await userEvent.keyboard("{Escape}")
    await sheetView.unmount()
    await waitForNoEndingOverlays()

    // 3. Semantic active-state contrast in Light and Dark themes
    await emulateFineDesktop(1280, 800)
    const contrastView = await render(
      <main className="p-6">
        <ResponsiveDateTimePickerDemo />
      </main>,
    )

    const desktopDstTrigger = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )[0]!
    await userEvent.click(desktopDstTrigger)
    const popover = await waitForPopup('[data-slot="popover-content"]')

    for (const theme of ["light", "dark"] as const) {
      document.documentElement.classList.toggle("dark", theme === "dark")
      await nextFrames(2)

      const earlierBtn = Array.from(
        popover.querySelectorAll<HTMLButtonElement>("button"),
      ).find((b) => b.textContent?.includes("Earlier (EDT)"))!
      const laterBtn = Array.from(
        popover.querySelectorAll<HTMLButtonElement>("button"),
      ).find((b) => b.textContent?.includes("Later (EST)"))!

      expect(earlierBtn.getAttribute("aria-pressed")).toBe("true")
      expect(laterBtn.getAttribute("aria-pressed")).toBe("false")

      const activeStyle = getComputedStyle(earlierBtn)
      const inactiveStyle = getComputedStyle(laterBtn)

      // Active pill must paint distinct high-contrast fill AND foreground text color
      expect(activeStyle.backgroundColor).not.toBe(
        inactiveStyle.backgroundColor,
      )
      expect(activeStyle.color).not.toBe(inactiveStyle.color)
    }

    expect((await runAxe(document.body)).violations).toEqual([])
    await userEvent.keyboard("{Escape}")
    await contrastView.unmount()
  })

  it("isolates sibling pickers inside TimePickerDemo and DateTimePickerDemo from re-renders", async () => {
    await emulateFineDesktop(1280, 800)

    const timeView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )

    const siblingTimeTrigger = document.querySelector<HTMLElement>(
      '[data-time-picker-part="trigger"]',
    )!
    const siblingTimeFiber = findAncestorComponentFiber(
      siblingTimeTrigger,
      "TimePicker",
    )
    expect(siblingTimeFiber).not.toBeNull()
    expect(siblingTimeFiber?.alternate).toBeNull()

    const slotButton = page.getByRole("button", { name: "10:30" }).first()
    await userEvent.click(slotButton)
    await nextFrames(2)

    // Zero sibling re-renders: React never allocated a work-in-progress alternate on the sibling TimePicker
    expect(siblingTimeFiber?.alternate === null).toBe(true)
    await timeView.unmount()

    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )

    const siblingDtTrigger = document.querySelector<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )!
    const siblingDtFiber = findAncestorComponentFiber(
      siblingDtTrigger,
      "DateTimePicker",
    )
    expect(siblingDtFiber).not.toBeNull()
    expect(siblingDtFiber?.alternate === null).toBe(true)

    const inlineSlotButton = page.getByRole("button", { name: "10:00" }).first()
    await userEvent.click(inlineSlotButton)
    await nextFrames(2)

    // Zero sibling re-renders on the sibling DateTimePicker
    expect(siblingDtFiber?.alternate === null).toBe(true)
    await dtView.unmount()
  })

  it("exercises expanded demo features (iso-offset Field.Root submit, dismissPolicy commit/prevent, focusable slots) with zero axe violations", async () => {
    await emulateFineDesktop(1280, 800)

    // 1. DateTimePickerDemo iso-offset form submission via Base UI Field.Root
    const dtView = await render(
      <main className="p-6">
        <DateTimePickerDemo />
      </main>,
    )
    await userEvent.click(page.getByRole("button", { name: "Submit Offset" }))
    await expect
      .poll(() =>
        document.body.textContent?.includes(
          "Submitted: 2026-06-18T14:00:00-04:00",
        ),
      )
      .toBe(true)
    expect((await runAxe(document.body)).violations).toEqual([])
    await dtView.unmount()

    // 2. ResponsiveTimePickerDemo dismissPolicy="commit" & dismissPolicy="prevent"
    const rtpView = await render(
      <main className="p-6">
        <ResponsiveTimePickerDemo />
      </main>,
    )
    const commitTrigger = page.getByRole("button", { name: "11:00" })
    await userEvent.click(commitTrigger)
    const commitPopover = await waitForPopup('[data-slot="popover-content"]')
    const option1130 = Array.from(
      commitPopover.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((opt) => opt.textContent?.includes("11:30"))!
    await userEvent.click(option1130)
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    await expect
      .poll(() => document.body.textContent?.includes("commit: 11:30"))
      .toBe(true)

    const preventTrigger = page.getByRole("button", { name: "15:30" })
    await userEvent.click(preventTrigger)
    const preventPopover = await waitForPopup('[data-slot="popover-content"]')
    const hour16 = Array.from(
      preventPopover.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((opt) => opt.textContent?.trim() === "16")!
    await userEvent.click(hour16)
    // Escape must NOT dismiss dirty draft under dismissPolicy="prevent"
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(
      document.querySelector('[data-slot="popover-content"]'),
    ).not.toBeNull()
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await waitForNoEndingOverlays()
    expect(document.body.textContent).toContain("prevent: 15:30")
    expect((await runAxe(document.body)).violations).toEqual([])
    await rtpView.unmount()

    // 3. TimePickerDemo focusable disabled slot + custom TimePickerSlot render prop + axe
    const tpView = await render(
      <main className="p-6">
        <TimePickerDemo />
      </main>,
    )
    const noonSlot = document.querySelector<HTMLButtonElement>(
      '[data-slot="time-picker-slot"][data-slot-value="12:00"]',
    )!
    expect(noonSlot.getAttribute("aria-disabled")).toBe("true")
    expect(noonSlot.disabled).toBe(false)
    noonSlot.focus()
    expect(document.activeElement).toBe(noonSlot)
    expect((await runAxe(document.body)).violations).toEqual([])
    await tpView.unmount()
  })

  it("renders all 8 temporal demos in RTL with 0 px horizontal overflow", async () => {
    await emulateFineDesktop(1280, 800)
    document.documentElement.dir = "rtl"
    document.documentElement.classList.add("dark")

    const view = await render(
      <main className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
        <ResponsiveDatePickerDemo />
        <ResponsiveDateRangePickerDemo />
        <TimePickerDemo />
        <ResponsiveTimePickerDemo />
        <TimeRangePickerDemo />
        <ResponsiveTimeRangePickerDemo />
        <DateTimePickerDemo />
        <ResponsiveDateTimePickerDemo />
      </main>,
    )
    await nextFrames(2)

    const findOffenders = () =>
      Array.from(document.querySelectorAll<HTMLElement>("*"))
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.left < -0.1 ||
            r.right > document.documentElement.clientWidth + 0.1
          )
        })
        .map((el) => {
          const r = el.getBoundingClientRect()
          return `${el.tagName}[data-slot=${el.getAttribute("data-slot")}][class=${el.className}] left=${r.left} right=${r.right}`
        })

    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    // Open ResponsiveDateTimePicker DST popover in Dark + RTL (repro of 35-dark-rtl-temporal-pickers.png)
    const dstTriggers = document.querySelectorAll<HTMLElement>(
      '[data-date-time-picker-part="trigger"]',
    )
    const dstTrigger = Array.from(dstTriggers).find((el) =>
      el.textContent?.includes("Nov 1, 2026"),
    )!
    await userEvent.click(dstTrigger)
    await waitForPopup('[data-slot="popover-content"]')

    expect(findOffenders()).toEqual([])
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )

    await userEvent.keyboard("{Escape}")
    await view.unmount()
  })
})
