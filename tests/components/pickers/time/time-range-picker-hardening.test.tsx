import { memo, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerCancel,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerDuration,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerInput,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerSlots,
  ResponsiveTimeRangePickerTab,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
} from "@/components/ui/responsive-time-range-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerContent,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerFooter,
  TimeRangePickerInput,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
  useTimeRangePicker,
} from "@/components/ui/time-range-picker"
import {
  useTimeRangeActions,
  type TimeRangePickerActionsContextValue,
} from "@/components/ui/time-range-picker-base"
import type { TimeRangeValue } from "@shadcn-extended/time/range"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

async function waitForSelector(selector: string) {
  await expect.poll(() => document.querySelector(selector)).not.toBeNull()
  await nextFrames(2)
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
})

describe("TimeRangePicker Hardening (#243)", () => {
  it("isolates external TimeRangePickerInput values from Staged Draft edits until Apply on both TimeRangePicker and ResponsiveTimeRangePicker", async () => {
    const onRangeChange = vi.fn()
    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "11:00" }}
          commitMode="staged"
          min="08:00"
          max="14:00"
          minuteStep={30}
          onValueChange={onRangeChange}
        >
          <TimeRangePickerInput bound="from" aria-label="Staged start" />
          <TimeRangePickerInput bound="to" aria-label="Staged end" />
          <TimeRangePickerTrigger aria-label="Open staged range">
            <TimeRangePickerValue />
          </TimeRangePickerTrigger>
          <TimeRangePickerContent>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList>
                <TimeRangePickerTab bound="from" />
                <TimeRangePickerTab bound="to" />
              </TimeRangePickerTabsList>
              <TimeRangePickerTabPanel bound="from">
                <TimeRangePickerSlots aria-label="Staged from slots" />
              </TimeRangePickerTabPanel>
              <TimeRangePickerTabPanel bound="to">
                <TimeRangePickerSlots aria-label="Staged to slots" />
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
            <TimeRangePickerFooter>
              <TimeRangePickerCancel />
              <TimeRangePickerApply />
            </TimeRangePickerFooter>
          </TimeRangePickerContent>
        </TimeRangePicker>
      </main>,
    )

    try {
      const startInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Staged start"]',
      )!
      const endInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Staged end"]',
      )!
      expect(startInput.value).toBe("09:00")
      expect(endInput.value).toBe("11:00")

      // Open staged overlay and stage edits to both Start and End
      await page.getByRole("button", { name: /Open staged range/i }).click()
      await waitForSelector('[data-slot="popover-content"]')

      await page
        .getByRole("group", { name: "Staged from slots" })
        .getByRole("button", { name: "10:00" })
        .click()
      await nextFrames(2)
      // External inputs must NOT reflect the staged Start edit before Apply
      expect(startInput.value).toBe("09:00")
      expect(endInput.value).toBe("11:00")

      await page.getByRole("tab", { name: /End/i }).click()
      await nextFrames(2)
      await page
        .getByRole("group", { name: "Staged to slots" })
        .getByRole("button", { name: "12:30" })
        .click()
      await nextFrames(2)
      // External inputs must still hold committed values prior to Apply
      expect(startInput.value).toBe("09:00")
      expect(endInput.value).toBe("11:00")
      expect(onRangeChange).not.toHaveBeenCalled()

      // Cancel leaves external inputs unchanged on committed bounds
      await page.getByRole("button", { name: "Cancel" }).click()
      await nextFrames(2)
      expect(startInput.value).toBe("09:00")
      expect(endInput.value).toBe("11:00")
      expect(onRangeChange).not.toHaveBeenCalled()

      // Re-open, stage edits, and Apply -> external inputs update atomically
      await page.getByRole("button", { name: /Open staged range/i }).click()
      await waitForSelector('[data-slot="popover-content"]')
      await page
        .getByRole("group", { name: "Staged from slots" })
        .getByRole("button", { name: "10:00" })
        .click()
      await nextFrames(2)
      await page.getByRole("tab", { name: /End/i }).click()
      await nextFrames(2)
      await page
        .getByRole("group", { name: "Staged to slots" })
        .getByRole("button", { name: "12:30" })
        .click()
      await nextFrames(2)
      expect(startInput.value).toBe("09:00")
      expect(endInput.value).toBe("11:00")

      await page.getByRole("button", { name: "Apply" }).click()
      await nextFrames(2)
      expect(startInput.value).toBe("10:00")
      expect(endInput.value).toBe("12:30")
      expect(onRangeChange).toHaveBeenCalledWith({ from: "10:00", to: "12:30" })
    } finally {
      await view.unmount()
    }

    // ResponsiveTimeRangePicker adapted Drawer (default staged) also isolates external inputs
    await emulateCoarseTouch(390, 844)
    const onResponsiveChange = vi.fn()
    const view2 = await render(
      <main>
        <ResponsiveTimeRangePicker
          defaultValue={{ from: "09:00", to: "11:00" }}
          min="08:00"
          max="14:00"
          minuteStep={60}
          onValueChange={onResponsiveChange}
        >
          <ResponsiveTimeRangePickerInput
            bound="from"
            aria-label="Mobile staged start"
          />
          <ResponsiveTimeRangePickerInput
            bound="to"
            aria-label="Mobile staged end"
          />
          <ResponsiveTimeRangePickerTrigger aria-label="Open mobile staged range">
            <ResponsiveTimeRangePickerValue />
          </ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerContent aria-label="Mobile staged range">
            <ResponsiveTimeRangePickerTabs>
              <ResponsiveTimeRangePickerTabsList>
                <ResponsiveTimeRangePickerTab bound="from" />
                <ResponsiveTimeRangePickerTab bound="to" />
              </ResponsiveTimeRangePickerTabsList>
              <ResponsiveTimeRangePickerTabPanel bound="from">
                <ResponsiveTimeRangePickerSlots aria-label="Mobile from slots" />
              </ResponsiveTimeRangePickerTabPanel>
              <ResponsiveTimeRangePickerTabPanel bound="to">
                <ResponsiveTimeRangePickerSlots aria-label="Mobile to slots" />
              </ResponsiveTimeRangePickerTabPanel>
            </ResponsiveTimeRangePickerTabs>
            <ResponsiveTimeRangePickerFooter>
              <ResponsiveTimeRangePickerCancel />
              <ResponsiveTimeRangePickerApply />
            </ResponsiveTimeRangePickerFooter>
          </ResponsiveTimeRangePickerContent>
        </ResponsiveTimeRangePicker>
      </main>,
    )

    try {
      const mobileStart = document.querySelector<HTMLInputElement>(
        'input[aria-label="Mobile staged start"]',
      )!
      const mobileEnd = document.querySelector<HTMLInputElement>(
        'input[aria-label="Mobile staged end"]',
      )!

      await page
        .getByRole("button", { name: /Open mobile staged range/i })
        .click()
      await waitForSelector('[data-slot="drawer-content"]')

      await page
        .getByRole("group", { name: "Mobile from slots" })
        .getByRole("button", { name: "10:00" })
        .click()
      await nextFrames(2)
      expect(mobileStart.value).toBe("09:00")
      expect(mobileEnd.value).toBe("11:00")
      expect(onResponsiveChange).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Cancel" }).click()
      await nextFrames(2)
      expect(mobileStart.value).toBe("09:00")
      expect(mobileEnd.value).toBe("11:00")
    } finally {
      await view2.unmount()
    }
  })

  it("clears stale partialBlurErrorState immediately when opening the overlay", async () => {
    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={null}
          min="08:00"
          max="14:00"
          minuteStep={60}
        >
          <TimeRangePickerInput bound="from" aria-label="Blur start" />
          <TimeRangePickerInput bound="to" aria-label="Blur end" />
          <TimeRangePickerTrigger aria-label="Open blur recovery">
            <TimeRangePickerValue placeholder="Pick range" />
          </TimeRangePickerTrigger>
          <TimeRangePickerContent>
            <TimeRangePickerSlots aria-label="Recovery slots" />
          </TimeRangePickerContent>
        </TimeRangePicker>
        <button type="button">Outside focus sink</button>
      </main>,
    )

    try {
      const startInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Blur start"]',
      )!
      const endInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Blur end"]',
      )!
      const trigger = document.querySelector<HTMLButtonElement>(
        '[data-time-range-picker-part="trigger"]',
      )!

      await userEvent.click(startInput)
      await userEvent.type(startInput, "09:00")
      await page.getByRole("button", { name: "Outside focus sink" }).click()
      await nextFrames(2)

      expect(trigger.getAttribute("aria-invalid")).toBe("true")
      expect(endInput.getAttribute("aria-invalid")).toBe("true")

      // Opening the overlay must clear stale blur-time invalid indicators
      await page.getByRole("button", { name: /Open blur recovery/i }).click()
      await waitForSelector('[data-slot="popover-content"]')

      expect(trigger.getAttribute("aria-invalid")).toBeNull()
      expect(endInput.getAttribute("aria-invalid")).toBeNull()
    } finally {
      await view.unmount()
    }
  })

  it("discards pending inputs, resets column goals, clears overlay drafts, announces ranges, and restarts past maxDurationSeconds on standalone two-click slots", async () => {
    const onValueChange = vi.fn()
    let capturedActions!: TimeRangePickerActionsContextValue

    function ActionsCapture() {
      capturedActions = useTimeRangeActions()
      return null
    }

    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={null}
          min="09:00"
          max="14:00"
          minuteStep={60}
          maxDurationSeconds={3600}
          durationPolicy="preserve"
          onValueChange={onValueChange}
        >
          <ActionsCapture />
          <TimeRangePickerInput
            bound="from"
            aria-label="Two-click pending start"
            trigger={null}
          />
          <TimeRangePickerPanel aria-label="Two-click standalone panel">
            <TimeRangePickerSlots aria-label="Two-click standalone slots" />
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    try {
      const startInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Two-click pending start"]',
      )!
      const liveRegion = document.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-live-region"]',
      )!
      expect(document.querySelectorAll('[aria-live="polite"]').length).toBe(1)

      // Seed dirty pending input text, a column goal, and an overlay draft text entry
      await userEvent.click(startInput)
      await userEvent.type(startInput, "bad-input")
      capturedActions.setColumnGoal("from", { hour: 9, minute: 0, second: 0 })
      capturedActions.setOverlayDraftText("overlay:from", "bad-draft")
      expect(startInput.value).toBe("bad-input")
      expect(capturedActions.getColumnGoal("from")).not.toBeNull()
      expect(capturedActions.getOverlayDraftText("overlay:from")).toBe(
        "bad-draft",
      )

      const slots = page.getByRole("group", {
        name: "Two-click standalone slots",
      })

      // First click: 09:00 starts open range and cleans pending input, goal, and overlay draft
      await slots.getByRole("button", { name: "09:00" }).click()
      await nextFrames(2)
      expect(startInput.value).toBe("09:00")
      expect(startInput.getAttribute("aria-invalid")).toBeNull()
      expect(capturedActions.getColumnGoal("from")).toBeNull()
      expect(capturedActions.getOverlayDraftText("overlay:from")).toBeNull()
      expect(liveRegion.textContent).toContain("09:00")

      // Spec 1 verification: 12:00 exceeds maxDurationSeconds (1 h from 09:00),
      // so it stays enabled and restarts a new open range at 12:00
      const slot12 = slots.getByRole("button", { name: "12:00" })
      expect(slot12.element().hasAttribute("disabled")).toBe(false)
      await slot12.click()
      await nextFrames(2)
      expect(startInput.value).toBe("12:00")
      expect(liveRegion.textContent).toContain("12:00")
      expect(onValueChange).not.toHaveBeenCalled()

      // Clicking 13:00 (1 h from 12:00) completes the range and announces it
      await slots.getByRole("button", { name: "13:00" }).click()
      await nextFrames(2)
      expect(onValueChange).toHaveBeenLastCalledWith({
        from: "12:00",
        to: "13:00",
      })
      expect(liveRegion.textContent).toContain("12:00")
      expect(liveRegion.textContent).toContain("13:00")
      expect(liveRegion.textContent).toContain("1 h")
    } finally {
      await view.unmount()
    }
  })

  it("updates and clears time-range-picker-live-region accurately across DurationPreset and native form reset, and rolls Sticky Duration overnight to +1d", async () => {
    const view = await render(
      <main>
        <form data-testid="default-range-form">
          <TimeRangePicker
            startName="startA"
            endName="endA"
            defaultValue={{ from: "09:00", to: "10:00" }}
            min="08:00"
            max="16:00"
            minuteStep={60}
            durationPolicy="preserve"
          >
            <TimeRangePickerTrigger aria-label="Form A summary">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel aria-label="Form A panel">
              <TimeRangePickerSlots
                bound="from"
                aria-label="Form A from slots"
              />
              <TimeRangePickerDurationPreset durationSeconds={7200} />
            </TimeRangePickerPanel>
          </TimeRangePicker>
          <button type="reset">Reset Form A</button>
        </form>

        <form data-testid="empty-range-form">
          <TimeRangePicker
            startName="startB"
            endName="endB"
            defaultValue={null}
            min="08:00"
            max="16:00"
            minuteStep={60}
            durationPolicy="preserve"
          >
            <TimeRangePickerPanel aria-label="Form B panel">
              <TimeRangePickerSlots aria-label="Form B two-click slots" />
              <TimeRangePickerSlots
                bound="from"
                aria-label="Form B from slots"
              />
            </TimeRangePickerPanel>
          </TimeRangePicker>
          <button type="reset">Reset Form B</button>
        </form>

        <section aria-label="Responsive sticky overnight">
          <ResponsiveTimeRangePicker
            defaultValue={{ from: "22:00", to: "23:30" }}
            minuteStep={30}
            allowOvernight
            durationPolicy="preserve"
            commitMode="immediate"
          >
            <ResponsiveTimeRangePickerTrigger aria-label="Responsive overnight summary">
              <ResponsiveTimeRangePickerValue />
              <ResponsiveTimeRangePickerDuration />
            </ResponsiveTimeRangePickerTrigger>
            <ResponsiveTimeRangePickerContent aria-label="Responsive overnight dialog">
              <ResponsiveTimeRangePickerList
                bound="from"
                aria-label="Responsive overnight from list"
              />
            </ResponsiveTimeRangePickerContent>
          </ResponsiveTimeRangePicker>
        </section>
      </main>,
    )

    try {
      const formA = document.querySelector<HTMLFormElement>(
        '[data-testid="default-range-form"]',
      )!
      const liveA = formA.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-live-region"]',
      )!
      expect(formA.querySelectorAll('[aria-live="polite"]').length).toBe(1)

      // Sticky shift 09:00 -> 10:00 produces 10:00 – 11:00 (1 h)
      await page
        .getByRole("group", { name: "Form A from slots" })
        .getByRole("button", { name: "10:00" })
        .click()
      await nextFrames(2)
      expect(liveA.textContent).toContain("10:00")
      expect(liveA.textContent).toContain("11:00")
      expect(liveA.textContent).toContain("1 h")

      // DurationPreset (2 h) must update the live region (never leave stale 10:00 – 11:00)
      await formA
        .querySelector<HTMLButtonElement>(
          '[data-slot="time-range-picker-duration-preset"]',
        )!
        .click()
      await nextFrames(2)
      expect(liveA.textContent).toContain("10:00")
      expect(liveA.textContent).toContain("12:00")
      expect(liveA.textContent).toContain("2 h")

      // Native form reset restores default 09:00 – 10:00 and updates live region
      await page.getByRole("button", { name: "Reset Form A" }).click()
      await expect.poll(() => liveA.textContent).toContain("09:00")
      expect(liveA.textContent).toContain("10:00")
      expect(liveA.textContent).toContain("1 h")
      expect(liveA.textContent).not.toContain("12:00")

      // Form B (empty defaultValue): select range, sticky shift, then native reset clears live region
      const formB = document.querySelector<HTMLFormElement>(
        '[data-testid="empty-range-form"]',
      )!
      const liveB = formB.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-live-region"]',
      )!
      const slotsB = page.getByRole("group", { name: "Form B two-click slots" })
      await slotsB.getByRole("button", { name: "09:00" }).click()
      await nextFrames(1)
      await slotsB.getByRole("button", { name: "10:00" }).click()
      await nextFrames(2)
      await page
        .getByRole("group", { name: "Form B from slots" })
        .getByRole("button", { name: "11:00" })
        .click()
      await nextFrames(2)
      expect(liveB.textContent).toContain("11:00")
      expect(liveB.textContent).toContain("12:00")

      await page.getByRole("button", { name: "Reset Form B" }).click()
      await expect.poll(() => liveB.textContent).toBe("")

      // Spec 1 verification: ResponsiveTimeRangePicker Sticky Duration + allowOvernight rolls past midnight to +1d
      const responsiveSection = document.querySelector<HTMLElement>(
        'section[aria-label="Responsive sticky overnight"]',
      )!
      await page
        .getByRole("button", { name: /Responsive overnight summary/i })
        .click()
      await waitForSelector('[data-slot="popover-content"]')
      await page
        .getByRole("listbox", { name: "Responsive overnight from list" })
        .getByRole("option", { name: "23:00" })
        .click()
      await nextFrames(2)

      const summaryBtn = page.getByRole("button", {
        name: /Responsive overnight summary/i,
      })
      expect(summaryBtn.element().textContent).toContain("23:00")
      expect(summaryBtn.element().textContent).toContain("00:30")
      expect(summaryBtn.element().textContent).toContain("+1d")
      expect(summaryBtn.element().textContent).toContain("1 h 30 min")
      const responsiveLive = responsiveSection.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-live-region"]',
      )!
      expect(responsiveLive.textContent).toContain("23:00")
      expect(responsiveLive.textContent).toContain("00:30")
      expect(responsiveLive.textContent).toContain("next day")
    } finally {
      await view.unmount()
    }
  })

  it("mounts with external from/to inputs with zero root validity setState cascades while preserving per-bound partial validity delegation", async () => {
    let displayContextRenderCount = 0

    const DisplayRenderProbe = memo(function DisplayRenderProbe() {
      useTimeRangePicker()
      displayContextRenderCount += 1
      return null
    })

    const view = await render(
      <main>
        <form data-testid="cascade-form">
          <TimeRangePicker
            startName="shiftStart"
            endName="shiftEnd"
            defaultValue={{ from: "09:00", to: "11:00" }}
            min="08:00"
            max="16:00"
          >
            <DisplayRenderProbe />
            <TimeRangePickerInput
              bound="from"
              aria-label="Cascade start"
              trigger={null}
            />
            <TimeRangePickerInput
              bound="to"
              aria-label="Cascade end"
              trigger={null}
            />
          </TimeRangePicker>
        </form>
      </main>,
    )

    try {
      await nextFrames(2)
      // Zero mount-time root boundInputsVersion / boundValidityOwnership setState cascades
      expect(displayContextRenderCount).toBe(1)

      const form = document.querySelector<HTMLFormElement>(
        '[data-testid="cascade-form"]',
      )!
      const endInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Cascade end"]',
      )!
      const endProxy = form.querySelector<HTMLInputElement>(
        '[data-slot="time-range-picker-field-to"]',
      )!
      expect(form.checkValidity()).toBe(true)

      // Clear End bound to create Partial Selection -> visible end input owns custom validity
      await userEvent.click(endInput)
      await userEvent.clear(endInput)
      endInput.blur()
      await nextFrames(2)

      expect(form.checkValidity()).toBe(false)
      expect(endInput.validity.customError).toBe(true)
      expect(endProxy.validity.customError).toBe(false)

      // Restoring End clears partial validity error cleanly
      await userEvent.click(endInput)
      await userEvent.type(endInput, "11:00")
      endInput.blur()
      await nextFrames(2)
      expect(form.checkValidity()).toBe(true)
      expect(endInput.validity.customError).toBe(false)
    } finally {
      await view.unmount()
    }
  })

  it("prevents uncontrolled mutation when cancelable onValueChange returns false across external input, two-click slots, duration preset, and staged Apply", async () => {
    const vetoSpy = vi.fn(
      (_next: { readonly from: string; readonly to: string } | null) =>
        false as const,
    )
    let latestImmediateCommitted: TimeRangeValue = null

    function ImmediateCommittedSpy() {
      latestImmediateCommitted = useTimeRangePicker().state.committedValue
      return null
    }

    const view = await render(
      <main>
        <section aria-label="Immediate veto">
          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "11:00" }}
            min="08:00"
            max="15:00"
            minuteStep={60}
            onValueChange={vetoSpy}
          >
            <ImmediateCommittedSpy />
            <TimeRangePickerInput
              bound="from"
              aria-label="Veto start input"
              trigger={null}
            />
            <TimeRangePickerTrigger aria-label="Veto summary">
              <TimeRangePickerValue />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel aria-label="Veto immediate panel">
              <TimeRangePickerSlots aria-label="Veto two-click slots" />
              <TimeRangePickerDurationPreset durationSeconds={3600} />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </section>

        <section aria-label="Staged veto">
          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "11:00" }}
            commitMode="staged"
            min="08:00"
            max="15:00"
            minuteStep={60}
            onValueChange={vetoSpy}
          >
            <TimeRangePickerTrigger aria-label="Staged veto summary">
              <TimeRangePickerValue />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel aria-label="Staged veto panel">
              <TimeRangePickerSlots
                bound="from"
                aria-label="Staged veto from"
              />
              <TimeRangePickerFooter>
                <TimeRangePickerApply />
              </TimeRangePickerFooter>
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </section>
      </main>,
    )

    try {
      const startInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Veto start input"]',
      )!
      const summary = page.getByRole("button", { name: /^Veto summary$/i })
      const immediateSection = document.querySelector<HTMLElement>(
        'section[aria-label="Immediate veto"]',
      )!

      // 1. External input edit vetoed
      await userEvent.click(startInput)
      await userEvent.clear(startInput)
      await userEvent.type(startInput, "10:00")
      startInput.blur()
      await nextFrames(2)
      expect(vetoSpy).toHaveBeenLastCalledWith({ from: "10:00", to: "11:00" })
      expect(summary.element().textContent).toContain("09:00")
      expect(summary.element().textContent).toContain("11:00")
      expect(startInput.value).toBe("09:00")

      // 2. DurationPreset vetoed
      immediateSection
        .querySelector<HTMLButtonElement>(
          '[data-slot="time-range-picker-duration-preset"]',
        )!
        .click()
      await nextFrames(2)
      expect(vetoSpy).toHaveBeenLastCalledWith({ from: "09:00", to: "10:00" })
      expect(summary.element().textContent).toContain("09:00")
      expect(summary.element().textContent).toContain("11:00")

      // 3. Standalone two-click completion vetoed: committed value stays { from: "09:00", to: "11:00" }
      const slots = page.getByRole("group", { name: "Veto two-click slots" })
      await slots.getByRole("button", { name: /^10:00/ }).click()
      await nextFrames(1)
      await slots.getByRole("button", { name: /^12:00/ }).click()
      await nextFrames(2)
      expect(vetoSpy).toHaveBeenLastCalledWith({ from: "10:00", to: "12:00" })
      expect(latestImmediateCommitted).toEqual({ from: "09:00", to: "11:00" })
      expect(summary.element().textContent).not.toContain("12:00")

      // 4. Staged Apply commit vetoed
      const stagedSummary = page.getByRole("button", {
        name: /Staged veto summary/i,
      })
      const stagedSection = document.querySelector<HTMLElement>(
        'section[aria-label="Staged veto"]',
      )!
      await page
        .getByRole("group", { name: "Staged veto from" })
        .getByRole("button", { name: "10:00" })
        .click()
      await nextFrames(1)
      stagedSection
        .querySelector<HTMLButtonElement>(
          '[data-slot="selection-commit-apply"]',
        )!
        .click()
      await nextFrames(2)
      expect(vetoSpy).toHaveBeenLastCalledWith({ from: "10:00", to: "11:00" })
      expect(stagedSummary.element().textContent).toContain("09:00")
      expect(stagedSummary.element().textContent).toContain("11:00")
    } finally {
      await view.unmount()
    }
  })

  it("preserves useNormalizedTimeRange identity and avoids duplicating root aria-label across Trigger and Panel", async () => {
    const observedCommitted: TimeRangeValue[] = []
    const observedValues: TimeRangeValue[] = []
    let triggerParentRerender!: () => void

    function ValueIdentityProbe() {
      const { state } = useTimeRangePicker()
      observedCommitted.push(state.committedValue)
      observedValues.push(state.value)
      return null
    }

    function Harness() {
      const [tick, setTick] = useState(0)
      triggerParentRerender = () => setTick((t) => t + 1)
      return (
        <main data-tick={tick}>
          <TimeRangePicker
            value={{ from: "09:00", to: "10:30" }}
            min="08:00"
            max="12:00"
            minuteStep={30}
            aria-label="Shared root hours"
            aria-describedby="shared-hint"
          >
            <ValueIdentityProbe />
            <TimeRangePickerTrigger>
              <TimeRangePickerValue />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel>
              <TimeRangePickerSlots />
            </TimeRangePickerPanel>
          </TimeRangePicker>

          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "10:30" }}
            min="08:00"
            max="12:00"
            minuteStep={30}
            aria-label="Inline-only hours"
            aria-describedby="inline-only-hint"
          >
            <TimeRangePickerPanel data-testid="inline-only-panel">
              <TimeRangePickerSlots />
            </TimeRangePickerPanel>
          </TimeRangePicker>

          <p id="shared-hint">Shared hint</p>
          <p id="inline-only-hint">Inline hint</p>
        </main>
      )
    }

    const view = await render(<Harness />)
    try {
      await nextFrames(2)
      const countBefore = observedCommitted.length
      expect(countBefore).toBeGreaterThan(0)
      const initialCommitted = observedCommitted.at(-1)
      const initialValue = observedValues.at(-1)

      triggerParentRerender()
      await nextFrames(2)
      expect(observedCommitted.length).toBeGreaterThan(countBefore)
      expect(Object.is(observedCommitted.at(-1), initialCommitted)).toBe(true)
      expect(Object.is(observedValues.at(-1), initialValue)).toBe(true)

      // Co-mounted Trigger + Panel: Trigger gets root aria-label; Panel does NOT duplicate it
      const coMountedTrigger = document.querySelector<HTMLElement>(
        '[data-time-range-picker-part="trigger"]',
      )!
      const panels = document.querySelectorAll<HTMLElement>(
        '[data-slot="time-range-picker-panel"]',
      )
      const coMountedPanel = panels[0]!
      const inlineOnlyPanel = document.querySelector<HTMLElement>(
        '[data-testid="inline-only-panel"]',
      )!

      expect(coMountedTrigger.getAttribute("aria-label")).toBe(
        "Shared root hours",
      )
      expect(coMountedPanel.getAttribute("aria-label")).toBeNull()
      expect(coMountedPanel.getAttribute("aria-describedby")).toBe(
        "shared-hint",
      )

      // Inline-only Panel (no Trigger): receives root aria-label and aria-describedby
      expect(inlineOnlyPanel.getAttribute("aria-label")).toBe(
        "Inline-only hours",
      )
      expect(inlineOnlyPanel.getAttribute("aria-describedby")).toBe(
        "inline-only-hint",
      )
    } finally {
      await view.unmount()
    }
  })

  it("renders distinct intermediate slot contrast in Light and Dark themes and passes axe with required triggers", async () => {
    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "12:00" }}
          min="09:00"
          max="14:00"
          minuteStep={60}
          required
          startName="a11yStart"
          endName="a11yEnd"
        >
          <TimeRangePickerTrigger>
            <TimeRangePickerValue />
          </TimeRangePickerTrigger>
          <TimeRangePickerInput bound="from" />
          <TimeRangePickerInput bound="to" />
          <TimeRangePickerContent aria-label="Business hours picker">
            <TimeRangePickerSlots aria-label="Overlay slots" />
          </TimeRangePickerContent>
          <TimeRangePickerPanel aria-label="Contrast slots panel">
            <TimeRangePickerSlots aria-label="Contrast slots" />
          </TimeRangePickerPanel>
        </TimeRangePicker>

        <ResponsiveTimeRangePicker
          defaultValue={{ from: "09:00", to: "11:00" }}
          required
        >
          <ResponsiveTimeRangePickerTrigger>
            <ResponsiveTimeRangePickerValue />
          </ResponsiveTimeRangePickerTrigger>
          <ResponsiveTimeRangePickerInput bound="from" />
          <ResponsiveTimeRangePickerInput bound="to" />
          <ResponsiveTimeRangePickerContent aria-label="Responsive shift picker">
            <ResponsiveTimeRangePickerSlots aria-label="Responsive overlay slots" />
          </ResponsiveTimeRangePickerContent>
        </ResponsiveTimeRangePicker>
      </main>,
    )

    try {
      await nextFrames(2)
      const contrastGroup = document.querySelector<HTMLElement>(
        '[aria-label="Contrast slots"]',
      )!
      const startSlot = contrastGroup.querySelector<HTMLElement>(
        '[data-slot-value="09:00"]',
      )!
      const middleSlot = contrastGroup.querySelector<HTMLElement>(
        '[data-slot-value="10:00"]',
      )!
      const unselectedSlot = contrastGroup.querySelector<HTMLElement>(
        '[data-slot-value="13:00"]',
      )!

      const assertDistinctContrast = () => {
        const startBg = getComputedStyle(startSlot).backgroundColor
        const middleBg = getComputedStyle(middleSlot).backgroundColor
        const middleBorder = getComputedStyle(middleSlot).borderColor
        const unselectedBg = getComputedStyle(unselectedSlot).backgroundColor
        expect(middleBg).not.toBe("rgba(0, 0, 0, 0)")
        expect(middleBg).not.toBe(unselectedBg)
        expect(middleBg).not.toBe(startBg)
        expect(middleBorder).not.toBe("rgba(0, 0, 0, 0)")
      }

      // Light mode contrast check
      document.documentElement.classList.remove("dark")
      await nextFrames(1)
      assertDistinctContrast()

      // Dark mode contrast check (zero manual dark: overrides)
      document.documentElement.classList.add("dark")
      await nextFrames(1)
      assertDistinctContrast()
      document.documentElement.classList.remove("dark")

      // Paired Start and End inline clock triggers have distinct accessible names
      const startClockButtons = document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="time-range-picker-input-trigger"][data-bound="from"]',
      )
      const endClockButtons = document.querySelectorAll<HTMLButtonElement>(
        '[data-slot="time-range-picker-input-trigger"][data-bound="to"]',
      )
      expect(startClockButtons.length).toBe(2)
      expect(endClockButtons.length).toBe(2)
      for (const btn of startClockButtons) {
        expect(btn.getAttribute("aria-label")).toBe("Open time picker (Start)")
      }
      for (const btn of endClockButtons) {
        expect(btn.getAttribute("aria-label")).toBe("Open time picker (End)")
      }

      // Zero axe-core violations (including aria-allowed-attr on required button triggers)
      const axeResults = await runAxe(view.container)
      expect(axeResults.violations).toEqual([])
    } finally {
      document.documentElement.classList.remove("dark")
      await view.unmount()
    }
  })
})
