import { Profiler, memo, useState, type FormEvent } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerColumns,
  TimeRangePickerContent,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerFooter,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerNow,
  TimeRangePickerPanel,
  TimeRangePickerPreset,
  TimeRangePickerPresets,
  TimeRangePickerReset,
  TimeRangePickerSlot,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
  useTimeRangePicker,
  type TimeRangeSlotDescriptor,
} from "@/components/ui/shadcn-extended/time-range-picker"
import type { TimeRangeValue } from "@shadcn-extended/time/range"
import { TimeRangePickerDemo } from "../../../../registry/shadcn/examples/pickers/time/time-range-picker-demo"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  expectFocusRingUnclipped,
  expectVisuallyChecked,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
})

describe("TimeRangePicker browser behavior", () => {
  it("enforces controlled partial input, duration bounds, Overnight Window +1d, reachability, out-of-grid Apply, and staged warning", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const onPartialChange = vi.fn()
    const onOutOfGridChange = vi.fn()

    function ControlledPartialHarness() {
      const [val, setVal] = useState<TimeRangeValue>({
        from: "09:00",
        to: null,
      })
      return (
        <main>
          <form>
            <TimeRangePicker
              value={val}
              resetValue={{ from: "09:00", to: "10:00" }}
              onValueChange={(next) => {
                onPartialChange(next)
                setVal(next)
              }}
              startName="partialStart"
              endName="partialEnd"
            >
              <TimeRangePickerTrigger>
                <TimeRangePickerValue placeholder="End time" />
              </TimeRangePickerTrigger>
              <TimeRangePickerPanel>
                <TimeRangePickerFooter visibility="always">
                  <TimeRangePickerReset />
                </TimeRangePickerFooter>
              </TimeRangePickerPanel>
            </TimeRangePicker>
          </form>

          {/* Overnight Window: min="22:00" max="02:00" with maxDurationSeconds */}
          <TimeRangePicker
            defaultValue={{ from: "22:00", to: "02:00" }}
            min="22:00"
            max="02:00"
            minuteStep={60}
            defaultActiveBound="from"
          >
            <TimeRangePickerTrigger aria-label="Overnight range">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel>
              <TimeRangePickerSlots
                bound="from"
                aria-label="Overnight from slots"
              />
            </TimeRangePickerPanel>
          </TimeRangePicker>

          {/* minDurationSeconds=0 permits equal endpoints */}
          <TimeRangePicker
            defaultValue={{ from: "10:00", to: "10:00" }}
            min="09:00"
            max="11:00"
            minuteStep={60}
            minDurationSeconds={0}
          >
            <TimeRangePickerTrigger aria-label="Zero min duration">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
          </TimeRangePicker>

          {/* Out-of-grid committed value never blocks Apply in staged mode */}
          <TimeRangePicker
            defaultValue={{ from: "09:07", to: "10:07" }}
            min="09:00"
            max="12:00"
            minuteStep={30}
            commitMode="staged"
            onValueChange={onOutOfGridChange}
          >
            <TimeRangePickerPanel>
              <TimeRangePickerSlots bound="to" aria-label="Out of grid to" />
              <TimeRangePickerFooter visibility="always">
                <TimeRangePickerApply>Apply Out Of Grid</TimeRangePickerApply>
              </TimeRangePickerFooter>
            </TimeRangePickerPanel>
          </TimeRangePicker>

          {/* Staged without Apply warns once */}
          <TimeRangePicker commitMode="staged">
            <TimeRangePickerPanel>
              <TimeRangePickerSlots aria-label="Staged missing apply" />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </main>
      )
    }

    await render(<ControlledPartialHarness />)

    // Controlled partial input renders bound + separator + placeholder and submits ""
    const partialValue = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-value"]',
    )!
    expect(partialValue.textContent).toContain("09:00")
    expect(partialValue.textContent).toContain("–")
    expect(partialValue.textContent).toContain("End time")
    expect(partialValue.hasAttribute("data-incomplete")).toBe(true)

    const startProxy = document.querySelector<HTMLInputElement>(
      'input[name="partialStart"]',
    )!
    const endProxy = document.querySelector<HTMLInputElement>(
      'input[name="partialEnd"]',
    )!
    expect(startProxy.value).toBe("")
    expect(endProxy.value).toBe("")

    // canReset derives via isDraftValid(resolvedResetValue) -> enabled, resets cleanly
    const resetBtn = page.getByRole("button", { name: "Reset" })
    await expect.element(resetBtn).toBeEnabled()
    await resetBtn.click()
    expect(onPartialChange).toHaveBeenCalledWith({ from: "09:00", to: "10:00" })
    expect(startProxy.value).toBe("09:00")
    expect(endProxy.value).toBe("10:00")

    // Overnight Window renders +1d badge and disables unreachable "02:00" start slot
    const overnightTrigger = page.getByRole("button", {
      name: /Overnight range/i,
    })
    expect(overnightTrigger.element().textContent).toContain("+1d")
    expect(overnightTrigger.element().textContent).toContain("4 h")
    const overnightGroup = page.getByRole("group", {
      name: "Overnight from slots",
    })
    await expect
      .element(overnightGroup.getByRole("button", { name: /02:00/i }))
      .toBeDisabled()
    await expect
      .element(overnightGroup.getByRole("button", { name: /01:00/i }))
      .toBeEnabled()

    // minDurationSeconds=0 shows valid 0 min duration
    expect(
      page.getByRole("button", { name: /Zero min duration/i }).element()
        .textContent,
    ).toContain("0 min")

    // Out-of-grid committed value does not block Apply
    const applyBtn = page.getByRole("button", { name: "Apply Out Of Grid" })
    await expect.element(applyBtn).toBeEnabled()
    await applyBtn.click()
    expect(onOutOfGridChange).not.toHaveBeenCalled() // unchanged draft commits cleanly

    // Staged without Apply emits dev warning
    expect(
      warnSpy.mock.calls.some(([msg]) =>
        String(msg).includes('commitMode="staged" without a mounted Apply'),
      ),
    ).toBe(true)
  })

  it("enforces Sticky Duration preserve (shift, clamp, target retention, manual reseed, single aria-live) vs free mode", async () => {
    const onFreeChange = vi.fn()
    const onPreserveChange = vi.fn()

    await render(
      <main>
        {/* Free mode: external preserves to, overlay clears to */}
        <section aria-label="Free mode test">
          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "10:00" }}
            min="08:00"
            max="17:00"
            minuteStep={30}
            durationPolicy="free"
            onValueChange={onFreeChange}
          >
            <TimeRangePickerInput
              bound="from"
              aria-label="Free external from"
            />
            <TimeRangePickerInput bound="to" aria-label="Free external to" />
            <TimeRangePickerTrigger>Open Free Overlay</TimeRangePickerTrigger>
            <TimeRangePickerContent>
              <TimeRangePickerSlots
                bound="from"
                aria-label="Free overlay from slots"
              />
            </TimeRangePickerContent>
          </TimeRangePicker>
        </section>

        {/* Preserve mode: shift, clamp to 17:00 without midnight cross, retain 2h target, manual reseed */}
        <section aria-label="Preserve mode test">
          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "11:00" }}
            min="08:00"
            max="17:00"
            minuteStep={30}
            minDurationSeconds={1800}
            durationPolicy="preserve"
            onValueChange={onPreserveChange}
          >
            <TimeRangePickerTrigger aria-label="Preserve summary">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel>
              <TimeRangePickerSlots
                bound="from"
                aria-label="Preserve from slots"
              />
              <TimeRangePickerSlots bound="to" aria-label="Preserve to slots" />
              <TimeRangePickerFooter visibility="always">
                <TimeRangePickerReset>Reset Preserve</TimeRangePickerReset>
              </TimeRangePickerFooter>
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </section>
      </main>,
    )

    // Free external: typing from=12:00 keeps external to="10:00" visible and does NOT emit invalid range
    const freeFrom = page.getByRole("textbox", { name: "Free external from" })
    const freeTo = page.getByRole("textbox", { name: "Free external to" })
    await freeFrom.click()
    await userEvent.keyboard("{ControlOrMeta>}a{/ControlOrMeta}12:00")
    await userEvent.tab()
    expect(onFreeChange).not.toHaveBeenCalled()
    await expect.element(freeTo).toHaveValue("10:00")

    // Preserve mode: move from 09:00->10:00 (2h preserved -> 12:00) + single aria-live
    const preserveSummary = page.getByRole("button", {
      name: /Preserve summary/i,
    })
    const preserveFrom = page.getByRole("group", {
      name: "Preserve from slots",
    })
    const preserveTo = page.getByRole("group", { name: "Preserve to slots" })

    await preserveFrom.getByRole("button", { name: "10:00" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("10:00 – 12:00")
    expect(onPreserveChange).toHaveBeenLastCalledWith({
      from: "10:00",
      to: "12:00",
    })

    const liveRegion = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-live-region"]',
    )!
    expect(liveRegion.getAttribute("aria-live")).toBe("polite")
    expect(liveRegion.textContent).toContain("10:00")
    expect(liveRegion.textContent).toContain("12:00")

    // Move from to 16:00 -> clamps to 17:00 (1h) without crossing midnight
    await preserveFrom.getByRole("button", { name: "16:00" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("16:00 – 17:00")
    expect(preserveSummary.element().textContent).not.toContain("+1d")

    // Move from back to 11:00 -> restores original 2h target -> 13:00!
    await preserveFrom.getByRole("button", { name: "11:00" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("11:00 – 13:00")

    // Manual edit of `to` to 11:30 reseeds sticky duration to 30m
    await preserveTo.getByRole("button", { name: "11:30" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("11:00 – 11:30")
    await preserveFrom.getByRole("button", { name: "14:00" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("14:00 – 14:30")

    // Reset clears sticky duration back to default 2h (09:00-11:00)
    await page.getByRole("button", { name: "Reset Preserve" }).click()
    await expect
      .poll(() => preserveSummary.element().textContent)
      .toContain("09:00 – 11:00")
  })

  it("rolls Sticky Duration into +1d with next-day aria-live announcement when allowOvernight is enabled while keeping same-day clamping when disabled", async () => {
    const onOvernightChange = vi.fn()
    const onSameDayChange = vi.fn()

    const view = await render(
      <main>
        <section aria-label="Overnight sticky preserve">
          <TimeRangePicker
            defaultValue={{ from: "22:00", to: "23:30" }}
            minuteStep={15}
            allowOvernight
            durationPolicy="preserve"
            onValueChange={onOvernightChange}
          >
            <TimeRangePickerTrigger aria-label="Overnight preserve summary">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel>
              <TimeRangePickerList
                bound="from"
                aria-label="Overnight preserve from list"
              />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </section>

        <section aria-label="Same-day sticky preserve">
          <TimeRangePicker
            defaultValue={{ from: "22:00", to: "23:30" }}
            minuteStep={15}
            allowOvernight={false}
            durationPolicy="preserve"
            onValueChange={onSameDayChange}
          >
            <TimeRangePickerTrigger aria-label="Same-day preserve summary">
              <TimeRangePickerValue />
              <TimeRangePickerDuration />
            </TimeRangePickerTrigger>
            <TimeRangePickerPanel>
              <TimeRangePickerList
                bound="from"
                aria-label="Same-day preserve from list"
              />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </section>
      </main>,
    )

    try {
      const overnightSummary = page.getByRole("button", {
        name: /Overnight preserve summary/i,
      })
      const overnightFromList = page.getByRole("listbox", {
        name: "Overnight preserve from list",
      })
      const overnightSection = document.querySelector<HTMLElement>(
        'section[aria-label="Overnight sticky preserve"]',
      )!

      // Shifting from 22:00 -> 23:00 with allowOvernight rolls to 00:30 (+1d) and announces next day
      await overnightFromList.getByRole("option", { name: "23:00" }).click()
      await expect
        .poll(() => overnightSummary.element().textContent)
        .toContain("23:00 – 00:30")
      expect(overnightSummary.element().textContent).toContain("+1d")
      expect(overnightSummary.element().textContent).toContain("1 h 30 min")
      expect(
        overnightSummary.element().querySelector('[data-next-day=""]'),
      ).not.toBeNull()
      expect(onOvernightChange).toHaveBeenLastCalledWith({
        from: "23:00",
        to: "00:30",
      })

      const overnightLive = overnightSection.querySelector<HTMLElement>(
        '[data-slot="time-range-picker-live-region"]',
      )!
      expect(overnightLive.getAttribute("aria-live")).toBe("polite")
      expect(overnightLive.textContent).toContain("23:00")
      expect(overnightLive.textContent).toContain("00:30")
      expect(overnightLive.textContent).toContain("next day")
      expect(overnightLive.textContent).toContain("1 h 30 min")

      // Shifting from back to 21:00 returns to same day 22:30 without +1d
      await overnightFromList.getByRole("option", { name: "21:00" }).click()
      await expect
        .poll(() => overnightSummary.element().textContent)
        .toContain("21:00 – 22:30")
      expect(overnightSummary.element().textContent).not.toContain("+1d")
      expect(onOvernightChange).toHaveBeenLastCalledWith({
        from: "21:00",
        to: "22:30",
      })

      // With allowOvernight={false}, shifting from 22:00 -> 23:00 clamps at 23:45 without +1d
      const sameDaySummary = page.getByRole("button", {
        name: /Same-day preserve summary/i,
      })
      const sameDayFromList = page.getByRole("listbox", {
        name: "Same-day preserve from list",
      })
      await sameDayFromList.getByRole("option", { name: "23:00" }).click()
      await expect
        .poll(() => sameDaySummary.element().textContent)
        .toContain("23:00 – 23:45")
      expect(sameDaySummary.element().textContent).not.toContain("+1d")
      expect(onSameDayChange).toHaveBeenLastCalledWith({
        from: "23:00",
        to: "23:45",
      })

      // Moving from back to 21:00 restores original 1 h 30 min target -> 22:30
      await sameDayFromList.getByRole("option", { name: "21:00" }).click()
      await expect
        .poll(() => sameDaySummary.element().textContent)
        .toContain("21:00 – 22:30")
      expect(onSameDayChange).toHaveBeenLastCalledWith({
        from: "21:00",
        to: "22:30",
      })
    } finally {
      await view.unmount()
    }
  })

  it("supports multi-trigger finalFocus, 2 keepMounted TabPanels, 1 dynamic TabPanel, and focus-before-hidden auto-advance", async () => {
    const openDetails: Array<string | undefined> = []

    await render(
      <main>
        {/* Multi-trigger + 2 keepMounted TabPanels with List auto-advance */}
        <TimeRangePicker
          defaultValue={null}
          min="09:00"
          max="11:00"
          minuteStep={30}
          closeOnSelect={false}
          onOpenChange={(nextOpen, details) => {
            if (nextOpen) {
              openDetails.push(details?.trigger?.id)
            }
          }}
        >
          <TimeRangePickerTrigger id="trig-from" bound="from">
            Start:{" "}
            <TimeRangePickerValue bound="from" placeholder="Pick start" />
          </TimeRangePickerTrigger>
          <TimeRangePickerTrigger id="trig-to" bound="to">
            End: <TimeRangePickerValue bound="to" placeholder="Pick end" />
          </TimeRangePickerTrigger>
          <TimeRangePickerContent>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList>
                <TimeRangePickerTab bound="from" />
                <TimeRangePickerTab bound="to" />
              </TimeRangePickerTabsList>
              <TimeRangePickerTabPanel bound="from">
                <TimeRangePickerList aria-label="KeepMounted from list" />
              </TimeRangePickerTabPanel>
              <TimeRangePickerTabPanel bound="to">
                <TimeRangePickerList aria-label="KeepMounted to list" />
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
          </TimeRangePickerContent>
        </TimeRangePicker>

        {/* Single dynamic TabPanel (<Fragment key={activeBound}>) with Columns Enter auto-advance */}
        <TimeRangePicker
          defaultValue={null}
          min="09:00"
          max="11:00"
          minuteStep={30}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList />
              <TimeRangePickerTabPanel>
                <TimeRangePickerColumns />
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    // Open from "trig-to": details.trigger?.id === "trig-to" and active tab is "to"
    const trigTo = document.getElementById("trig-to")!
    await page.getByRole("button", { name: /End:/i }).click()
    await nextFrames(2)
    expect(openDetails[0]).toBe("trig-to")
    const popoverContent = document.querySelector<HTMLElement>(
      '[data-time-range-picker-part="content"]',
    )!
    expect(
      popoverContent
        .querySelector('[data-slot="time-range-picker-tab"][data-bound="to"]')
        ?.getAttribute("aria-selected"),
    ).toBe("true")

    // Escape closes and returns finalFocus strictly to trig-to
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() =>
        document.querySelector('[data-time-range-picker-part="content"]'),
      )
      .toBeNull()
    await expect.poll(() => document.activeElement).toBe(trigTo)

    // Open from "trig-from": pick 09:00 in List -> auto-advances focus into "to" panel while "from" becomes hidden + inert
    await page.getByRole("button", { name: /Start:/i }).click()
    await nextFrames(2)
    expect(openDetails[1]).toBe("trig-from")

    const fromList = page.getByRole("listbox", {
      name: "KeepMounted from list",
    })
    await fromList.getByRole("option", { name: "09:00" }).click()
    await nextFrames(2)

    const openPopoverContent = document.querySelector<HTMLElement>(
      '[data-time-range-picker-part="content"]',
    )!
    const fromPanel = openPopoverContent.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="from"]',
    )!
    const toPanel = openPopoverContent.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="to"]',
    )!
    expect(fromPanel.hidden).toBe(false)
    expect(fromPanel.hasAttribute("data-hidden")).toBe(true)
    expect(getComputedStyle(fromPanel).visibility).toBe("hidden")
    expect(fromPanel.inert).toBe(true)
    expect(toPanel.hidden).toBe(false)
    expect(toPanel.hasAttribute("data-hidden")).toBe(false)
    expect(toPanel.contains(document.activeElement)).toBe(true)

    // Verify List duration hint on "to" option: 09:30 (30 min) and expectVisuallyChecked after pick
    const toList = page.getByRole("listbox", { name: "KeepMounted to list" })
    const opt930 = toList.getByRole("option", { name: /09:30.*30 min/i })
    await expect.element(opt930).toBeVisible()
    await opt930.click()
    await nextFrames(2)
    expectVisuallyChecked(opt930.element() as HTMLElement, true)

    // Focus ring unclipped check on focused option inside scrollable List
    const opt930El = opt930.element() as HTMLElement
    opt930El.focus()
    expectFocusRingUnclipped(opt930El)

    await userEvent.keyboard("{Escape}")
    await nextFrames(2)

    // Dynamic single TabPanel (<Fragment key={activeBound}>): Columns Enter advances from -> to
    const inlinePanel = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-panel"]',
    )!
    const hourOption = inlinePanel.querySelector<HTMLElement>(
      '[role="option"][tabindex="0"]',
    )!
    hourOption.focus()
    await userEvent.keyboard("{Enter}")
    await nextFrames(2)
    const dynamicTabPanel = inlinePanel.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"]',
    )!
    expect(dynamicTabPanel.getAttribute("data-bound")).toBe("to")
  })

  it("supports standalone 2-click Slots (reposition, clear, overnight, sr-only labels, derived disabling never hides)", async () => {
    const onDayChange = vi.fn()
    const onNightChange = vi.fn()
    const seenDescriptors: TimeRangeSlotDescriptor[] = []

    await render(
      <main>
        {/* Daytime 2-click Slots with disabledBehavior="hide" and one base-disabled slot */}
        <TimeRangePicker
          defaultValue={null}
          min="09:00"
          max="11:00"
          minuteStep={30}
          minDurationSeconds={1800}
          isTimeDisabled={(p) => p.hour === 10 && p.minute === 30}
          onValueChange={onDayChange}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerSlots
              aria-label="Day 2-click slots"
              disabledBehavior="hide"
              className="grid-cols-3"
            >
              {(slot) => {
                seenDescriptors.push(slot)
                return <TimeRangePickerSlot value={slot.value} />
              }}
            </TimeRangePickerSlots>
          </TimeRangePickerPanel>
        </TimeRangePicker>

        {/* Overnight 2-click Slots with maxDurationSeconds=4h */}
        <TimeRangePicker
          defaultValue={null}
          minuteStep={60}
          allowOvernight
          maxDurationSeconds={14_400}
          onValueChange={onNightChange}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerSlots
              aria-label="Overnight 2-click slots"
              className="grid-cols-6"
            />
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    const dayGroup = page.getByRole("group", { name: "Day 2-click slots" })
    // Base-disabled 10:30 is hidden by disabledBehavior="hide"
    await expect
      .element(dayGroup.getByRole("button", { name: /10:30/i }))
      .not.toBeInTheDocument()

    // Click 1: 10:00 sets from -> 11:00 stays visible (derived disabling never hides 09:00/09:30)
    await dayGroup.getByRole("button", { name: /10:00/i }).click()
    expect(onDayChange).not.toHaveBeenCalled()
    await expect
      .element(dayGroup.getByRole("button", { name: /09:00/i }))
      .toBeVisible()

    // Click 2 < from (09:00) repositions from to 09:00
    await dayGroup.getByRole("button", { name: /09:00/i }).click()
    expect(onDayChange).not.toHaveBeenCalled()

    // Click 3 === from (09:00) clears to null
    await dayGroup.getByRole("button", { name: /09:00/i }).click()

    // Now select 09:00 -> 10:00 to complete range
    await dayGroup.getByRole("button", { name: /09:00/i }).click()
    await dayGroup.getByRole("button", { name: /10:00/i }).click()
    expect(onDayChange).toHaveBeenLastCalledWith({ from: "09:00", to: "10:00" })

    const s900 = dayGroup.getByRole("button", { name: /09:00/i }).element()
    const s930 = dayGroup.getByRole("button", { name: /09:30/i }).element()
    const s1000 = dayGroup.getByRole("button", { name: /10:00/i }).element()
    expect(s900.getAttribute("aria-pressed")).toBe("true")
    expect(s900.hasAttribute("data-range-start")).toBe(true)
    expect(s900.textContent).toContain("Range start")
    expect(s930.getAttribute("aria-pressed")).toBe("true")
    expect(s930.hasAttribute("data-range-middle")).toBe(true)
    expect(s930.textContent).toContain("In selected range")
    expect(s1000.getAttribute("aria-pressed")).toBe("true")
    expect(s1000.hasAttribute("data-range-end")).toBe(true)
    expect(s1000.textContent).toContain("Range end")

    expect(
      seenDescriptors.some(
        (d) => d.value === "10:00" && d.durationLabel === "1 h",
      ),
    ).toBe(true)

    // Overnight 2-click: 22:00 -> 01:00 completes (3h <= 4h); 22:00 -> 10:00 repositions
    const nightGroup = page.getByRole("group", {
      name: "Overnight 2-click slots",
    })
    await nightGroup.getByRole("button", { name: /^22:00/i }).click()
    await nightGroup.getByRole("button", { name: /^01:00/i }).click()
    expect(onNightChange).toHaveBeenLastCalledWith({
      from: "22:00",
      to: "01:00",
    })

    await nightGroup.getByRole("button", { name: /^22:00/i }).click()
    await nightGroup.getByRole("button", { name: /^10:00/i }).click()
    // Repositioned from to 10:00 (did not emit invalid 12h range)
    expect(onNightChange).toHaveBeenCalledTimes(1)
  })

  it("keeps reachable restart slots enabled after from + maxDurationSeconds in standalone 2-click Slots while keeping unreachable tail slots disabled", async () => {
    const onValueChange = vi.fn()
    const latestDescriptors = new Map<string, TimeRangeSlotDescriptor>()

    const view = await render(
      <main>
        <TimeRangePicker
          defaultValue={null}
          min="09:00"
          max="17:00"
          minuteStep={60}
          minDurationSeconds={3600}
          maxDurationSeconds={7200}
          onValueChange={onValueChange}
        >
          <TimeRangePickerPanel>
            <TimeRangePickerSlots
              aria-label="Max duration 2-click slots"
              className="grid-cols-3"
            >
              {(slot) => {
                latestDescriptors.set(slot.value, slot)
                return <TimeRangePickerSlot value={slot.value} />
              }}
            </TimeRangePickerSlots>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    try {
      const group = page.getByRole("group", {
        name: "Max duration 2-click slots",
      })

      // Click 09:00 to open a range start
      await group.getByRole("button", { name: /^09:00/i }).click()
      await nextFrames(2)
      expect(onValueChange).not.toHaveBeenCalled()

      // Slots within maxDurationSeconds (10:00, 11:00) are enabled with durations
      await expect
        .element(group.getByRole("button", { name: /^11:00/i }))
        .toBeEnabled()
      expect(latestDescriptors.get("11:00")?.durationSeconds).toBe(7200)
      expect(latestDescriptors.get("11:00")?.durationLabel).toBe("2 h")

      // Later reachable slots beyond from + maxDurationSeconds (12:00..16:00) stay enabled as restart-only slots with null duration
      await expect
        .element(group.getByRole("button", { name: /^13:00/i }))
        .toBeEnabled()
      await expect
        .element(group.getByRole("button", { name: /^16:00/i }))
        .toBeEnabled()
      expect(latestDescriptors.get("13:00")?.durationSeconds).toBeNull()
      expect(latestDescriptors.get("13:00")?.durationLabel).toBeNull()

      // Unreachable tail slot (17:00) remains disabled
      await expect
        .element(group.getByRole("button", { name: /^17:00/i }))
        .toBeDisabled()

      // Clicking 13:00 restarts `from` cleanly without emitting an invalid 4h range
      await group.getByRole("button", { name: /^13:00/i }).click()
      await nextFrames(2)
      expect(onValueChange).not.toHaveBeenCalled()
      expect(
        group
          .getByRole("button", { name: /^13:00/i })
          .element()
          .hasAttribute("data-range-start"),
      ).toBe(true)

      // Clicking valid end 15:00 completes and emits the new 2h Time Range
      await group.getByRole("button", { name: /^15:00/i }).click()
      await nextFrames(2)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenLastCalledWith({
        from: "13:00",
        to: "15:00",
      })
    } finally {
      await view.unmount()
    }
  })

  it("supports Preset (pure vs click-only resolveOnSelect), DurationPreset, and Now ({ close: false })", async () => {
    const resolveSpy = vi.fn(() => ({ from: "11:00", to: "12:00" }))
    const onValueChange = vi.fn()

    await render(
      <main>
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "10:00" }}
          min="08:00"
          max="14:00"
          minuteStep={30}
          getNow={() => ({ hour: 13, minute: 0, second: 0 })}
          onValueChange={onValueChange}
        >
          <TimeRangePickerTrigger>Open Presets Popover</TimeRangePickerTrigger>
          <TimeRangePickerContent>
            <TimeRangePickerPresets aria-label="Preset test rail">
              <TimeRangePickerPreset value={{ from: "09:00", to: "10:00" }}>
                Morning
              </TimeRangePickerPreset>
              <TimeRangePickerPreset value={{ from: "07:00", to: "08:00" }}>
                OutOfWindow
              </TimeRangePickerPreset>
              <TimeRangePickerPreset resolveOnSelect={resolveSpy}>
                Dynamic Slot
              </TimeRangePickerPreset>
              <TimeRangePickerDurationPreset durationSeconds={3600}>
                1h Dur
              </TimeRangePickerDurationPreset>
              <TimeRangePickerDurationPreset durationSeconds={28_800}>
                8h TooLong
              </TimeRangePickerDurationPreset>
            </TimeRangePickerPresets>
            <TimeRangePickerFooter visibility="always">
              <TimeRangePickerNow bound="to">Now End</TimeRangePickerNow>
              <TimeRangePickerCancel />
            </TimeRangePickerFooter>
          </TimeRangePickerContent>
        </TimeRangePicker>
      </main>,
    )

    await page.getByRole("button", { name: "Open Presets Popover" }).click()
    await nextFrames(2)

    expect(resolveSpy).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole("button", { name: "Morning" }))
      .toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByRole("button", { name: "OutOfWindow" }))
      .toBeDisabled()
    await expect
      .element(page.getByRole("button", { name: "Dynamic Slot" }))
      .not.toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByRole("button", { name: "1h Dur" }))
      .toHaveAttribute("aria-current", "true")
    await expect
      .element(page.getByRole("button", { name: "8h TooLong" }))
      .toBeDisabled()

    // Now targets bound="to" with { close: false } -> popover stays open
    await page.getByRole("button", { name: "Now End" }).click()
    await nextFrames(2)
    expect(onValueChange).toHaveBeenLastCalledWith({
      from: "09:00",
      to: "13:00",
    })
    await expect
      .element(page.getByRole("button", { name: "Dynamic Slot" }))
      .toBeVisible()

    // Click resolveOnSelect -> invokes callback and closes (closeOnSelect=true default)
    await page.getByRole("button", { name: "Dynamic Slot" }).click()
    await nextFrames(2)
    expect(resolveSpy).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith({
      from: "11:00",
      to: "12:00",
    })
    await expect
      .element(page.getByRole("button", { name: "Dynamic Slot" }))
      .not.toBeInTheDocument()
  })

  it("supports external Partial Selection, dual form Enter/submit/reset, single-name warning, demo smoke, and zero axe violations", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const submitted: Array<{ start: string; end: string }> = []
    let latestIsPartial = false

    function PartialProbe() {
      const { state } = useTimeRangePicker()
      latestIsPartial = state.isPartial
      return null
    }

    function FormHarness() {
      const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        const fd = new FormData(event.currentTarget)
        submitted.push({
          start: String(fd.get("shiftStart") ?? ""),
          end: String(fd.get("shiftEnd") ?? ""),
        })
      }
      return (
        <main>
          <form onSubmit={handleSubmit}>
            <TimeRangePicker
              startName="shiftStart"
              endName="shiftEnd"
              defaultValue={null}
              min="08:00"
              max="18:00"
              minuteStep={30}
            >
              <PartialProbe />
              <TimeRangePickerInput
                bound="from"
                aria-label="Form start input"
              />
              <TimeRangePickerInput bound="to" aria-label="Form end input" />
              <TimeRangePickerTrigger>Open Form Popover</TimeRangePickerTrigger>
              <TimeRangePickerContent>
                <TimeRangePickerTabs>
                  <TimeRangePickerTabsList />
                  <TimeRangePickerTabPanel bound="from">
                    <TimeRangePickerSlots aria-label="Form popover from" />
                  </TimeRangePickerTabPanel>
                  <TimeRangePickerTabPanel bound="to">
                    <TimeRangePickerSlots aria-label="Form popover to" />
                  </TimeRangePickerTabPanel>
                </TimeRangePickerTabs>
              </TimeRangePickerContent>
            </TimeRangePicker>
            <Button type="submit">Submit Dual Form</Button>
            <Button type="reset">Reset Dual Form</Button>
          </form>

          {/* Only startName without endName triggers warnDevOnce */}
          <TimeRangePicker startName="onlyStart">
            <TimeRangePickerTrigger>Single Name Warning</TimeRangePickerTrigger>
          </TimeRangePicker>

          {/* Smoke render full TimeRangePickerDemo for axe verification */}
          <section aria-label="TimeRangePicker demo harness">
            <h3>TimeRangePicker</h3>
            <TimeRangePickerDemo />
          </section>
        </main>
      )
    }

    await render(<FormHarness />)

    expect(
      warnSpy.mock.calls.some(([msg]) =>
        String(msg).includes("only one of startName/endName"),
      ),
    ).toBe(true)

    const startInput = page.getByRole("textbox", { name: "Form start input" })
    const endInput = page.getByRole("textbox", { name: "Form end input" })

    // Type valid from="09:00" and press Enter -> enters Partial Selection & focuses empty `to` input
    await startInput.click()
    await userEvent.keyboard("09:00{Enter}")
    await nextFrames(2)
    expect(latestIsPartial).toBe(true)
    expect(document.activeElement).toBe(endInput.element())
    expect(startInput.element().hasAttribute("data-incomplete")).toBe(true)

    // Partial selection survives open/close without completion and seeds draft on open
    await page.getByRole("button", { name: "Open Form Popover" }).click()
    await nextFrames(2)
    // Unbound trigger opens "to" tab when { from, to: null }
    await expect
      .element(page.getByRole("tab", { name: /^End/i }).first())
      .toHaveAttribute("aria-selected", "true")
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(latestIsPartial).toBe(true)

    // Blur to unrelated element sets aria-invalid + setCustomValidity on missing `to` input
    await endInput.click()
    await userEvent.tab()
    await nextFrames(2)
    expect(endInput.element().getAttribute("aria-invalid")).toBe("true")
    expect(
      (endInput.element() as HTMLInputElement).validationMessage,
    ).toContain("Select both start and end times")

    // Type valid to="10:30" and press Enter -> flushSync + DOM sync submits both proxies atomically!
    await endInput.click()
    await userEvent.keyboard("10:30{Enter}")
    await nextFrames(2)
    expect(latestIsPartial).toBe(false)
    expect(submitted).toContainEqual({ start: "09:00", end: "10:30" })

    // Native form reset clears both inputs, proxies, and partial state
    await page.getByRole("button", { name: "Reset Dual Form" }).click()
    await nextFrames(2)
    await expect.element(startInput).toHaveValue("")
    await expect.element(endInput).toHaveValue("")
    expect(
      document.querySelector<HTMLInputElement>('input[name="shiftStart"]')!
        .value,
    ).toBe("")
    expect(
      document.querySelector<HTMLInputElement>('input[name="shiftEnd"]')!.value,
    ).toBe("")

    const axeResult = await runAxe(document.body)
    expect(axeResult.violations).toEqual([])
  })

  it("maintains controlled form reset symmetry (S2) and announces post-flush committed range on direct Apply (S4)", async () => {
    // S2: controlled TimeRangePicker <form> reset preserves updated controlled proxies and discards staged draft
    let latestIsDirty = false
    const stageRangeBox: { current: ((next: TimeRangeValue) => void) | null } =
      { current: null }
    function ControlledRangeHarness() {
      const [val, setVal] = useState<TimeRangeValue>({
        from: "09:00",
        to: "10:00",
      })
      function Probe() {
        const { state, actions } = useTimeRangePicker()
        latestIsDirty = state.isDirty
        stageRangeBox.current = actions.select
        return null
      }
      return (
        <main>
          <button
            type="button"
            onClick={() => {
              setVal({ from: "13:00", to: "15:00" })
            }}
          >
            Update controlled range
          </button>
          <form id="trp-controlled-reset-form">
            <TimeRangePicker
              startName="ctrlStart"
              endName="ctrlEnd"
              value={val}
              onValueChange={setVal}
              commitMode="staged"
            >
              <Probe />
              <TimeRangePickerPanel aria-label="Controlled range staged panel">
                <TimeRangePickerColumns />
                <TimeRangePickerFooter>
                  <TimeRangePickerApply />
                </TimeRangePickerFooter>
              </TimeRangePickerPanel>
            </TimeRangePicker>
          </form>
        </main>
      )
    }

    const view1 = await render(<ControlledRangeHarness />)
    await page.getByRole("button", { name: "Update controlled range" }).click()
    await nextFrames(2)
    stageRangeBox.current?.({ from: "14:00", to: "16:00" })
    await nextFrames(2)
    expect(latestIsDirty).toBe(true)

    const formEl = document.getElementById(
      "trp-controlled-reset-form",
    ) as HTMLFormElement
    formEl.reset()
    await new Promise((r) => setTimeout(r, 30))
    await nextFrames(2)

    expect(
      formEl.querySelector<HTMLInputElement>('input[name="ctrlStart"]')!.value,
    ).toBe("13:00")
    expect(
      formEl.querySelector<HTMLInputElement>('input[name="ctrlEnd"]')!.value,
    ).toBe("15:00")
    expect(latestIsDirty).toBe(false)
    await view1.unmount()

    // S4: direct input typing without blur followed by Apply announces post-flush committed range
    const announceSpy = vi.fn((r: TimeRangeValue) =>
      r ? `${r.from ?? ""}-${r.to ?? ""}` : "empty",
    )
    const onRangeCommit = vi.fn()
    const view2 = await render(
      <main>
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "10:00" }}
          commitMode="staged"
          onValueChange={onRangeCommit}
          getSelectionAnnouncement={announceSpy}
        >
          <TimeRangePickerPanel aria-label="Range staged announcement panel">
            <TimeRangePickerInput bound="to" aria-label="Direct range end" />
            <TimeRangePickerFooter>
              <TimeRangePickerApply />
            </TimeRangePickerFooter>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </main>,
    )

    const endInput = document.querySelector<HTMLInputElement>(
      '[aria-label="Direct range end"]',
    )!
    await userEvent.click(endInput)
    await userEvent.clear(endInput)
    await userEvent.type(endInput, "16:30")
    announceSpy.mockClear()

    document
      .querySelector<HTMLButtonElement>('[data-slot="selection-commit-apply"]')!
      .click()
    await nextFrames(2)

    expect(onRangeCommit).toHaveBeenLastCalledWith({
      from: "09:00",
      to: "16:30",
    })
    expect(announceSpy).toHaveBeenLastCalledWith({
      from: "09:00",
      to: "16:30",
    })
    expect(
      document.querySelector('[data-slot="time-range-picker-live-region"]')
        ?.textContent,
    ).toBe("09:00-16:30")
    await view2.unmount()
  })

  it("maintains O(1) activeId updates and stable contexts on edits", async () => {
    await emulateFineDesktop(1280, 800)
    const renders = {
      trigger: 0,
      value: 0,
      cancel: 0,
      slots: new Map<string, number>(),
    }

    const MemoTrigger = memo(function MemoTrigger() {
      return (
        <Profiler
          id="trigger"
          onRender={() => {
            renders.trigger += 1
          }}
        >
          <TimeRangePickerTrigger>
            <Profiler
              id="value"
              onRender={() => {
                renders.value += 1
              }}
            >
              <TimeRangePickerValue placeholder="Pick range" />
            </Profiler>
          </TimeRangePickerTrigger>
        </Profiler>
      )
    })

    const MemoCancel = memo(function MemoCancel() {
      return (
        <Profiler
          id="cancel"
          onRender={() => {
            renders.cancel += 1
          }}
        >
          <TimeRangePickerCancel />
        </Profiler>
      )
    })

    const SLOT_VALUES = ["09:00", "09:30", "10:00", "10:30", "11:00", "11:30"]
    const MemoSlot = memo(function MemoSlot({
      value,
    }: {
      readonly value: string
    }) {
      return (
        <Profiler
          id={`slot-${value}`}
          onRender={() => {
            renders.slots.set(value, (renders.slots.get(value) ?? 0) + 1)
          }}
        >
          <TimeRangePickerSlot value={value} />
        </Profiler>
      )
    })

    const MemoSlots = memo(function MemoSlots() {
      return (
        <TimeRangePickerSlots aria-label="Perf slots" className="grid-cols-3">
          {SLOT_VALUES.map((v) => (
            <MemoSlot key={v} value={v} />
          ))}
        </TimeRangePickerSlots>
      )
    })

    const MemoBody = memo(function MemoBody() {
      return (
        <TimeRangePickerContent>
          <TimeRangePickerTabs>
            <TimeRangePickerTabsList>
              <TimeRangePickerTab bound="from" />
              <TimeRangePickerTab bound="to" />
            </TimeRangePickerTabsList>
            <TimeRangePickerTabPanel bound="from">
              <TimeRangePickerColumns />
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              <TimeRangePickerColumns />
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>
          <TimeRangePickerFooter>
            <MemoCancel />
            <TimeRangePickerApply />
          </TimeRangePickerFooter>
        </TimeRangePickerContent>
      )
    })

    const DEFAULT_VAL = { from: "09:00", to: "10:30" } as const
    let bumpParent!: () => void
    function Harness() {
      const [tick, setTick] = useState(0)
      bumpParent = () => setTick((t) => t + 1)
      return (
        <main data-tick={tick}>
          <TimeRangePicker
            defaultValue={DEFAULT_VAL}
            commitMode="staged"
            minuteStep={15}
            onInvalidInput={() => {}}
            getNow={() => "09:00"}
            getSelectionAnnouncement={() => "Updated"}
          >
            <MemoTrigger />
            <MemoBody />
            <TimeRangePickerPanel aria-label="Perf slots panel">
              <MemoSlots />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </main>
      )
    }

    const view = await render(<Harness />)
    await nextFrames(2)

    // Open Popover first
    await page.getByRole("button", { name: /09:00.*10:30/i }).click()
    await nextFrames(2)

    // QA-R3 / QA-R8: 2 unrelated parent renders with fresh inline callbacks -> 0 Trigger/Value/Cancel/Slot renders
    renders.trigger = 0
    renders.value = 0
    renders.cancel = 0
    renders.slots.clear()
    bumpParent()
    await nextFrames(2)
    bumpParent()
    await nextFrames(2)
    expect(renders.trigger).toBe(0)
    expect(renders.value).toBe(0)
    expect(renders.cancel).toBe(0)
    expect(renders.slots.size).toBe(0)

    // QA-R5: staged minute click in from-Columns -> 0 re-renders on Trigger, Value, Cancel
    const min30 = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="from"] [data-column="minute"] [data-option-key="30"]',
    )!
    await userEvent.click(min30)
    await nextFrames(2)
    expect(renders.trigger).toBe(0)
    expect(renders.value).toBe(0)
    expect(renders.cancel).toBe(0)

    // QA-R1: ArrowRight across manual slots re-renders only the 2 transitioning slots (O(1))
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    const firstSlot = document.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-slot"][data-slot-value="09:00"]',
    )!
    firstSlot.focus()
    await nextFrames(1)
    renders.slots.clear()
    await userEvent.keyboard("{ArrowRight}")
    await nextFrames(2)
    expect(renders.slots.size).toBe(2)

    await view.unmount()
  })

  it("enforces per-bound W2 partial validity, split focus refs, both partial directions, unique IDs, and label htmlFor", async () => {
    function FormHarness() {
      const [showToInput, setShowToInput] = useState(true)
      return (
        <main>
          <form id="booking" data-testid="booking-form" />
          <form id="other" data-testid="other-form">
            {/* Nested inside #other but targeting form="booking" */}
            <label htmlFor="shift-range">Shift time</label>
            <TimeRangePicker
              id="shift-range"
              form="booking"
              startName="bookingStart"
              endName="bookingEnd"
              defaultValue={{ from: null, to: "10:00" }}
              minuteStep={15}
            >
              <TimeRangePickerTrigger bound="from" data-testid="from-trig">
                Start
              </TimeRangePickerTrigger>
              <TimeRangePickerInput bound="from" data-testid="from-inp" />
              {showToInput ? (
                <TimeRangePickerInput bound="to" data-testid="to-inp" />
              ) : null}
              <TimeRangePickerContent>
                <TimeRangePickerTabs>
                  <TimeRangePickerTabsList />
                  <TimeRangePickerTabPanel bound="from">
                    <TimeRangePickerList />
                  </TimeRangePickerTabPanel>
                  <TimeRangePickerTabPanel bound="to">
                    <TimeRangePickerList />
                  </TimeRangePickerTabPanel>
                </TimeRangePickerTabs>
              </TimeRangePickerContent>
            </TimeRangePicker>

            {/* Dissociated form="" partial range must NOT invalidate #other */}
            <TimeRangePicker
              form=""
              startName="dissocStart"
              endName="dissocEnd"
              defaultValue={{ from: "09:00", to: null }}
            >
              <TimeRangePickerInput bound="from" data-testid="dissoc-from" />
              <TimeRangePickerInput bound="to" data-testid="dissoc-to" />
            </TimeRangePicker>
          </form>

          {/* Split focus targeting on portaled overlay partial range: invalid endProxy focuses to-trigger */}
          <form id="split-focus-form" data-testid="split-focus-form">
            <TimeRangePicker
              startName="sfStart"
              endName="sfEnd"
              defaultValue={{ from: "09:00", to: null }}
            >
              <TimeRangePickerTrigger bound="from" data-testid="sf-from-trig">
                From
              </TimeRangePickerTrigger>
              <TimeRangePickerTrigger bound="to" data-testid="sf-to-trig">
                To
              </TimeRangePickerTrigger>
              <TimeRangePickerContent>
                <TimeRangePickerList bound="to" />
              </TimeRangePickerContent>
            </TimeRangePicker>
          </form>

          <button
            type="button"
            data-testid="unmount-to"
            onClick={() => setShowToInput(false)}
          >
            Unmount To
          </button>
        </main>
      )
    }

    const view = await render(<FormHarness />)
    await nextFrames(2)

    const bookingForm = document.querySelector<HTMLFormElement>(
      '[data-testid="booking-form"]',
    )!
    const otherForm = document.querySelector<HTMLFormElement>(
      '[data-testid="other-form"]',
    )!
    const fromInp = document.querySelector<HTMLInputElement>(
      '[data-testid="from-inp"]',
    )!
    const toInp = document.querySelector<HTMLInputElement>(
      '[data-testid="to-inp"]',
    )!

    // 1. Zero duplicate DOM ids when combining bound Trigger & Input
    const allIds = Array.from(document.querySelectorAll("[id]")).map(
      (el) => el.id,
    )
    expect(new Set(allIds).size).toBe(allIds.length)

    // 2. <label htmlFor="shift-range"> focuses the owning from-input
    await userEvent.click(page.getByText("Shift time"))
    expect(document.activeElement).toBe(fromInp)

    // 3. Both-direction partial validation: { from: null, to: "10:00" } flags ONLY Start invalid,
    //    leaves filled End input valid, fails bookingForm, and NEVER invalidates unrelated otherForm!
    expect(fromInp.validity.customError).toBe(true)
    expect(toInp.validity.valid).toBe(true)
    expect(bookingForm.checkValidity()).toBe(false)
    expect(otherForm.checkValidity()).toBe(true)

    // 4. Split focus targeting: invalid endProxy focuses "to" trigger (NOT "from" trigger)
    const splitForm = document.querySelector<HTMLFormElement>(
      '[data-testid="split-focus-form"]',
    )!
    const sfToTrig = document.querySelector<HTMLElement>(
      '[data-testid="sf-to-trig"]',
    )!
    expect(splitForm.checkValidity()).toBe(false)
    const sfEndProxy = splitForm.querySelector<HTMLInputElement>(
      '[data-slot="time-range-picker-field-to"]',
    )!
    expect(sfEndProxy.checkValidity()).toBe(false)
    expect(document.activeElement).toBe(sfToTrig)

    // 5. Dynamic unmount of bound input re-syncs validity cleanly
    await userEvent.click(page.getByTestId("unmount-to"))
    await nextFrames(1)
    expect(otherForm.checkValidity()).toBe(true)

    const axeResults = await runAxe(view.container)
    expect(axeResults.violations).toHaveLength(0)
    await view.unmount()
  })

  it("keeps controlled activeBound rejection inert, skips input focus on touch auto-advance, stabilizes 0px tab height, and guards Now/Preset blur-discard", async () => {
    const onInvalidInput = vi.fn()
    const onValueChange = vi.fn()

    function TabsAndDiscardHarness() {
      const [activeBound] = useState<"from" | "to">("from")
      return (
        <main>
          {/* Controlled activeBound that rejects switching away from "from" */}
          <TimeRangePicker
            activeBound={activeBound}
            onActiveBoundChange={() => {}}
            defaultValue={{ from: null, to: null }}
            minuteStep={30}
          >
            <TimeRangePickerPanel data-testid="ctrl-tabs-panel">
              <TimeRangePickerTabs>
                <TimeRangePickerTabsList />
                <TimeRangePickerTabPanel bound="from">
                  <TimeRangePickerList aria-label="Ctrl from list" />
                </TimeRangePickerTabPanel>
                <TimeRangePickerTabPanel bound="to">
                  <TimeRangePickerInput
                    bound="to"
                    data-testid="ctrl-to-input"
                  />
                </TimeRangePickerTabPanel>
              </TimeRangePickerTabs>
            </TimeRangePickerPanel>
          </TimeRangePicker>

          {/* Uncontrolled asymmetric Start/End panels + Now / Preset / DurationPreset blur-discard */}
          <TimeRangePicker
            defaultValue={{ from: "09:00", to: "10:00" }}
            onValueChange={onValueChange}
            onInvalidInput={onInvalidInput}
            getNow={() => "11:00"}
            minuteStep={30}
          >
            <TimeRangePickerInput bound="from" data-testid="discard-from-inp" />
            <TimeRangePickerPanel data-testid="asym-panel">
              <TimeRangePickerTabs>
                <TimeRangePickerTabsList />
                <TimeRangePickerTabPanel bound="from">
                  <TimeRangePickerList aria-label="Asym from list" />
                </TimeRangePickerTabPanel>
                <TimeRangePickerTabPanel bound="to">
                  <TimeRangePickerInput bound="to" data-testid="asym-to-inp" />
                  <TimeRangePickerSlots className="grid-cols-2" />
                </TimeRangePickerTabPanel>
              </TimeRangePickerTabs>
              <TimeRangePickerNow bound="from" />
              <TimeRangePickerPresets>
                <TimeRangePickerPreset value={{ from: "13:00", to: "14:00" }}>
                  13:00-14:00
                </TimeRangePickerPreset>
                <TimeRangePickerDurationPreset durationSeconds={7200}>
                  2h
                </TimeRangePickerDurationPreset>
                <TimeRangePickerDurationPreset durationSeconds={90_000}>
                  25h
                </TimeRangePickerDurationPreset>
              </TimeRangePickerPresets>
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </main>
      )
    }

    const view = await render(<TabsAndDiscardHarness />)
    await nextFrames(2)

    // 1. Controlled activeBound rejection leaves inactive "to" panel declaratively hidden & inert
    const ctrlPanel = document.querySelector<HTMLElement>(
      '[data-testid="ctrl-tabs-panel"]',
    )!
    const ctrlToPanel = ctrlPanel.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tab-panel"][data-bound="to"]',
    )!
    const ctrlFromOpt = page
      .getByRole("listbox", { name: "Ctrl from list" })
      .getByRole("option", { name: "09:00" })
    await ctrlFromOpt.click()
    await nextFrames(2)
    expect(ctrlToPanel.inert).toBe(true)
    expect(ctrlToPanel.hasAttribute("data-hidden")).toBe(true)
    expect(ctrlToPanel.hidden).toBe(false)

    // 2. Asymmetric Start/End hidden={false} tab height stability (0 px shift)
    const asymPanel = document.querySelector<HTMLElement>(
      '[data-testid="asym-panel"]',
    )!
    const tabsBox = asymPanel.querySelector<HTMLElement>(
      '[data-slot="time-range-picker-tabs"]',
    )!
    const heightBefore = tabsBox.getBoundingClientRect().height
    // Simulate touch pointer tap on Start option -> auto-advances to End WITHOUT focusing <input>
    const asymFromOpt = page
      .getByRole("listbox", { name: "Asym from list" })
      .getByRole("option", { name: "09:30" })
    const asymFromEl = asymFromOpt.element() as HTMLElement
    asymFromEl.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
    )
    await asymFromOpt.click()
    await nextFrames(2)
    const heightAfter = tabsBox.getBoundingClientRect().height
    expect(Math.abs(heightAfter - heightBefore)).toBeLessThanOrEqual(1)
    expect(document.activeElement).not.toBe(
      document.querySelector('[data-testid="asym-to-inp"]'),
    )

    // 3. Non-representable 90,000 s duration preset is disabled
    expect(
      (page.getByRole("button", { name: "25h" }).element() as HTMLButtonElement)
        .disabled,
    ).toBe(true)

    // 4. ADR-0014 §2 blur-discard on Now, Preset, and DurationPreset
    const fromInp = document.querySelector<HTMLInputElement>(
      '[data-testid="discard-from-inp"]',
    )!
    for (const btnName of ["Now", "13:00-14:00", "2h"]) {
      onInvalidInput.mockClear()
      await userEvent.click(fromInp)
      await userEvent.clear(fromInp)
      await userEvent.type(fromInp, "invalid-range-text")
      await userEvent.click(page.getByRole("button", { name: btnName }))
      await nextFrames(2)
      expect(onInvalidInput).not.toHaveBeenCalled()
    }

    const axeResults = await runAxe(view.container)
    expect(axeResults.violations).toHaveLength(0)
    await view.unmount()
  })

  it("guards controlled handleExternalEnter proxy mutation and staged partial form validity", async () => {
    await emulateFineDesktop(1280, 800)
    const onValueChange = vi.fn()

    const view = await render(
      <main>
        {/* 1. Controlled TimeRangePicker whose parent ignores onValueChange */}
        <form data-testid="ctrl-range-form">
          <TimeRangePicker
            value={{ from: "09:00", to: "10:00" }}
            onValueChange={onValueChange}
            startName="ctrlFrom"
            endName="ctrlTo"
            hourCycle={24}
          >
            <TimeRangePickerInput
              bound="from"
              aria-label="Controlled range start"
            />
            <TimeRangePickerInput
              bound="to"
              aria-label="Controlled range end"
            />
          </TimeRangePicker>
        </form>

        {/* 2. Staged TimeRangePicker with uncommitted partial draft */}
        <form data-testid="staged-range-form">
          <TimeRangePicker
            commitMode="staged"
            startName="stagedFrom"
            endName="stagedTo"
            hourCycle={24}
            minuteStep={30}
          >
            <TimeRangePickerTrigger data-testid="staged-range-trigger">
              <TimeRangePickerValue placeholder="Staged range" />
            </TimeRangePickerTrigger>
            <TimeRangePickerContent>
              <TimeRangePickerList
                bound="from"
                aria-label="Staged start list"
              />
            </TimeRangePickerContent>
          </TimeRangePicker>
        </form>
      </main>,
    )
    await nextFrames(3)

    // Pressing Enter in controlled external input must NOT mutate hidden proxies when parent rejects
    const ctrlFromInput = page
      .getByLabelText("Controlled range start")
      .element() as HTMLInputElement
    await userEvent.click(ctrlFromInput)
    await userEvent.clear(ctrlFromInput)
    await userEvent.type(ctrlFromInput, "09:30{Enter}")
    await nextFrames(2)

    const ctrlForm = page
      .getByTestId("ctrl-range-form")
      .element() as HTMLFormElement
    const ctrlFd = new FormData(ctrlForm)
    expect(ctrlFd.get("ctrlFrom")).toBe("09:00")
    expect(ctrlFd.get("ctrlTo")).toBe("10:00")

    // Staging only a start time inside a staged overlay must NOT invalidate <form> before Apply
    await page.getByTestId("staged-range-trigger").click()
    await nextFrames(3)
    await userEvent.click(
      page
        .getByRole("listbox", { name: "Staged start list" })
        .getByRole("option", { name: "09:00" }),
    )
    await nextFrames(2)
    const stagedForm = page
      .getByTestId("staged-range-form")
      .element() as HTMLFormElement
    expect(stagedForm.checkValidity()).toBe(true)

    await view.unmount()
  })

  it("reconciles stale externalPartial and partialBlurError when controlled value changes (including ABA) and blocks staged external Enter proxy leaks", async () => {
    const onOpenChange = vi.fn()
    function ControlledReconcileHarness() {
      const [val, setVal] = useState<TimeRangeValue>(null)
      const [stagedOpen, setStagedOpen] = useState(false)
      return (
        <main className="flex flex-col gap-6 p-4">
          <form
            data-testid="reconcile-range-form"
            onSubmit={(e) => e.preventDefault()}
          >
            <TimeRangePicker
              startName="recFrom"
              endName="recTo"
              onOpenChange={onOpenChange}
              value={val}
              onValueChange={setVal}
              minuteStep={30}
            >
              <TimeRangePickerInput bound="from" aria-label="Reconcile start" />
              <TimeRangePickerInput bound="to" aria-label="Reconcile end" />
              <TimeRangePickerTrigger data-testid="reconcile-trigger">
                <TimeRangePickerValue placeholder="Empty" />
              </TimeRangePickerTrigger>
            </TimeRangePicker>
            <button
              type="button"
              data-testid="set-complete-range"
              onClick={() => setVal({ from: "14:00", to: "15:00" })}
            >
              Set 14:00-15:00
            </button>
            <button
              type="button"
              data-testid="set-null-range"
              onClick={() => setVal(null)}
            >
              Clear controlled
            </button>
          </form>

          {/* Staged overlay open + external Enter must NOT overwrite proxies with staged draft */}
          <form
            data-testid="staged-enter-range-form"
            onSubmit={(e) => e.preventDefault()}
          >
            <TimeRangePicker
              startName="stFrom"
              endName="stTo"
              defaultValue={{ from: "09:00", to: "10:00" }}
              commitMode="staged"
              open={stagedOpen}
              minuteStep={30}
            >
              <TimeRangePickerInput
                bound="from"
                aria-label="Staged enter start"
              />
              <TimeRangePickerInput bound="to" aria-label="Staged enter end" />
              <TimeRangePickerContent data-testid="staged-range-content">
                <TimeRangePickerColumns bound="from" />
                <TimeRangePickerFooter>
                  <TimeRangePickerApply />
                </TimeRangePickerFooter>
              </TimeRangePickerContent>
            </TimeRangePicker>
            <button
              type="button"
              data-testid="open-staged-range"
              onClick={() => setStagedOpen(true)}
            >
              Open staged range
            </button>
          </form>
        </main>
      )
    }

    const view = await render(<ControlledReconcileHarness />)
    try {
      await nextFrames(2)
      const recForm = page
        .getByTestId("reconcile-range-form")
        .element() as HTMLFormElement
      const fromInput = page
        .getByLabelText("Reconcile start")
        .element() as HTMLInputElement
      const toInput = page
        .getByLabelText("Reconcile end")
        .element() as HTMLInputElement
      const trigger = page.getByTestId("reconcile-trigger").element()

      // 1. Blurring to a trigger without Content must not open an invisible draft.
      await userEvent.click(fromInput)
      await userEvent.type(fromInput, "09:00")
      await userEvent.click(page.getByTestId("reconcile-trigger"))
      await nextFrames(2)
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(trigger.getAttribute("aria-invalid")).toBe("true")
      expect(recForm.checkValidity()).toBe(false)

      // 2. Parent updates controlled `value` to a valid complete range -> clears stale partial + error immediately!
      await userEvent.click(page.getByTestId("set-complete-range"))
      await nextFrames(2)
      expect(fromInput.value).toBe("14:00")
      expect(toInput.value).toBe("15:00")
      expect(trigger.getAttribute("aria-invalid")).toBeNull()
      expect(recForm.checkValidity()).toBe(true)
      const fdComplete = new FormData(recForm)
      expect(fdComplete.get("recFrom")).toBe("14:00")
      expect(fdComplete.get("recTo")).toBe("15:00")

      // 3. ABA check: parent resets controlled `value` back to null -> must NOT resurrect stale 09:00 partial or blur error
      await userEvent.click(page.getByTestId("set-null-range"))
      await nextFrames(2)
      expect(fromInput.value).toBe("")
      expect(toInput.value).toBe("")
      expect(trigger.getAttribute("aria-invalid")).toBeNull()
      expect(recForm.checkValidity()).toBe(true)

      // 4. Staged overlay open + Enter in external input must NOT leak uncommitted staged draft to hidden proxies
      const stagedForm = page
        .getByTestId("staged-enter-range-form")
        .element() as HTMLFormElement
      await userEvent.click(page.getByTestId("open-staged-range"))
      await expect
        .poll(() =>
          document.querySelector('[data-testid="staged-range-content"]'),
        )
        .not.toBeNull()
      await nextFrames(2)
      const stagedFromInput = page
        .getByLabelText("Staged enter start")
        .element() as HTMLInputElement
      stagedFromInput.focus()
      stagedFromInput.select()
      await nextFrames(1)
      expect(document.activeElement).toBe(stagedFromInput)
      expect(
        document.querySelector('[data-testid="staged-range-content"]'),
      ).not.toBeNull()
      await userEvent.keyboard("09:30{Enter}")
      await nextFrames(2)
      expect(
        document.querySelector('[data-testid="staged-range-content"]'),
      ).not.toBeNull()
      const stagedFd = new FormData(stagedForm)
      expect(stagedFd.get("stFrom")).toBe("09:00")
      expect(stagedFd.get("stTo")).toBe("10:00")
    } finally {
      await view.unmount()
    }
  })
})
