import { memo, Profiler, useState } from "react"
import { Field } from "@base-ui/react/field"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { userEvent } from "vitest/browser"

import {
  SysthemeTimePicker,
  SysthemeTimePickerColumns,
  SysthemeTimePickerContent,
  SysthemeTimePickerNow,
  SysthemeTimePickerTrigger,
  SysthemeTimePickerValue,
} from "@/components/ui/systheme-time-picker"
import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerInput,
  TimePickerList,
  TimePickerNow,
  TimePickerPanel,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
  useTimePicker,
} from "@/components/ui/time-picker"
import {
  TimePickerListBase,
  TimePickerRootBase,
  TimePickerSlotsBase,
  useTimePickerConfig,
  type TimePickerConfigContextValue,
} from "@/components/ui/time-picker-base"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await emulateFineDesktop(1280, 800)
})

describe("TimePicker & SysthemeTimePicker Hardening (#242)", () => {
  it("keeps PickerFormField as single committed-value required validator when visible TimePickerInput text is cleared", async () => {
    const view = await render(
      <main>
        <form data-testid="valid-committed-form">
          <TimePicker
            id="req-time-valid"
            name="meetingTime"
            defaultValue="09:00"
            required
          >
            <label htmlFor="req-time-valid">Meeting time</label>
            <TimePickerTrigger>
              <TimePickerValue />
            </TimePickerTrigger>
            <TimePickerInput />
            <TimePickerContent>
              <TimePickerColumns />
            </TimePickerContent>
          </TimePicker>
        </form>
        <form data-testid="empty-committed-form">
          <TimePicker name="emptyTime" defaultValue={null} required>
            <TimePickerInput aria-label="Empty required time" trigger={null} />
          </TimePicker>
        </form>
      </main>,
    )

    try {
      const validForm = document.querySelector<HTMLFormElement>(
        '[data-testid="valid-committed-form"]',
      )!
      const trigger = validForm.querySelector<HTMLElement>(
        '[data-time-picker-part="trigger"]',
      )!
      const input = document.getElementById(
        "req-time-valid",
      ) as HTMLInputElement

      expect(trigger.hasAttribute("aria-required")).toBe(false)
      expect(trigger.hasAttribute("data-required")).toBe(true)
      expect(input.getAttribute("aria-required")).toBe("true")
      expect(input.hasAttribute("data-required")).toBe(true)
      expect(input.hasAttribute("required")).toBe(false)

      // Clearing visible text while committed value ("09:00") is valid must not fail HTML5 checkValidity()
      input.focus()
      await userEvent.clear(input)
      expect(input.value).toBe("")
      expect(input.validity.valueMissing).toBe(false)
      expect(validForm.checkValidity()).toBe(true)

      // Blurring cleared required input still sets custom validity on the visible input
      input.blur()
      await nextFrames(2)
      expect(input.validity.valid).toBe(false)
      expect(validForm.checkValidity()).toBe(false)

      // Empty committed value fails HTML5 checkValidity() through PickerFormField
      const emptyForm = document.querySelector<HTMLFormElement>(
        '[data-testid="empty-committed-form"]',
      )!
      expect(emptyForm.checkValidity()).toBe(false)
    } finally {
      await view.unmount()
    }
  })

  it("gates Alt+ArrowDown and aria-keyshortcuts strictly to closed external inputs with mounted overlay Content", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const inlineOpenChanges: boolean[] = []
    let latestInlineOpen = false
    const overlayOpenChanges: boolean[] = []

    function InlineOpenSpy() {
      const picker = useTimePicker()
      latestInlineOpen = picker.state.open
      return null
    }

    const view = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          onOpenChange={(nextOpen) => inlineOpenChanges.push(nextOpen)}
        >
          <InlineOpenSpy />
          <TimePickerInput aria-label="Inline external input" />
          <TimePickerPanel aria-label="Inline-only panel">
            <TimePickerInput aria-label="Inline inner input" />
          </TimePickerPanel>
        </TimePicker>

        <TimePicker
          defaultValue="09:00"
          onOpenChange={(nextOpen) => overlayOpenChanges.push(nextOpen)}
        >
          <TimePickerInput aria-label="Overlay external input" />
          <TimePickerContent>
            <TimePickerInput aria-label="Overlay inner input" />
          </TimePickerContent>
        </TimePicker>
      </main>,
    )

    try {
      await nextFrames(2)
      const inlineExternal = document.querySelector<HTMLInputElement>(
        'input[aria-label="Inline external input"]',
      )!
      const inlineInner = document.querySelector<HTMLInputElement>(
        'input[aria-label="Inline inner input"]',
      )!
      expect(inlineExternal.getAttribute("aria-keyshortcuts")).toBeNull()
      expect(inlineInner.getAttribute("aria-keyshortcuts")).toBeNull()

      inlineExternal.focus()
      await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
      inlineInner.focus()
      await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
      await nextFrames(1)
      expect(latestInlineOpen).toBe(false)
      expect(inlineOpenChanges).toEqual([])

      // Closed external input with mounted Content advertises and handles Alt+ArrowDown
      const overlayExternal = document.querySelector<HTMLInputElement>(
        'input[aria-label="Overlay external input"]',
      )!
      expect(overlayExternal.getAttribute("aria-keyshortcuts")).toBe(
        "Alt+ArrowDown",
      )
      overlayExternal.focus()
      await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
      await nextFrames(2)
      expect(overlayOpenChanges).toEqual([true])

      // Once open, both external and overlay inputs omit aria-keyshortcuts and ignore Alt+ArrowDown
      const overlayInner = document.querySelector<HTMLInputElement>(
        'input[aria-label="Overlay inner input"]',
      )!
      expect(overlayExternal.getAttribute("aria-keyshortcuts")).toBeNull()
      expect(overlayInner.getAttribute("aria-keyshortcuts")).toBeNull()

      overlayInner.focus()
      await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}")
      await nextFrames(1)
      expect(overlayOpenChanges).toEqual([true])
    } finally {
      warnSpy.mockRestore()
      await view.unmount()
    }
  })

  it("omits +1d day-offset badges on 1,440 daytime List options and daytime Slots while rendering overnight +1d badges and announcements", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const view = await render(
      <main>
        <TimePicker minuteStep={1} defaultValue="09:00">
          <TimePickerPanel aria-label="Dense daytime list">
            <TimePickerList />
          </TimePickerPanel>
        </TimePicker>
        <TimePicker
          min="09:00"
          max="11:00"
          minuteStep={30}
          defaultValue="09:00"
        >
          <TimePickerPanel aria-label="Daytime slots">
            <TimePickerSlots />
          </TimePickerPanel>
        </TimePicker>
        <TimePicker
          min="23:00"
          max="01:00"
          minuteStep={60}
          defaultValue="23:00"
        >
          <TimePickerPanel aria-label="Overnight views">
            <TimePickerListBase
              decorateEntry={(entry) =>
                entry.isNextDay
                  ? { nextDayLabel: "+1d", nextDayAnnouncement: "next day" }
                  : {}
              }
            />
            <TimePickerSlotsBase
              decorateEntry={(entry) =>
                entry.isNextDay
                  ? { nextDayLabel: "+1d", nextDayAnnouncement: "next day" }
                  : {}
              }
            />
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    const countVisibleNextDayBadges = (container: Element) =>
      Array.from(
        container.querySelectorAll<HTMLElement>('span[aria-hidden="true"]'),
      ).filter((el) => el.textContent?.trim() === "+1d").length

    const countNextDayAnnouncements = (container: Element) =>
      Array.from(
        container.querySelectorAll<HTMLElement>("span.sr-only"),
      ).filter((el) => el.textContent?.trim() === "next day").length

    try {
      const denseList = document.querySelector(
        '[aria-label="Dense daytime list"] [data-slot="time-picker-list"]',
      )!
      expect(
        denseList.querySelectorAll('[data-slot="time-picker-list-item"]')
          .length,
      ).toBe(1440)
      expect(countVisibleNextDayBadges(denseList)).toBe(0)
      expect(countNextDayAnnouncements(denseList)).toBe(0)

      const daytimeSlots = document.querySelector(
        '[aria-label="Daytime slots"] [data-slot="time-picker-slots"]',
      )!
      expect(
        daytimeSlots.querySelectorAll('[data-slot="time-picker-slot"]').length,
      ).toBe(5)
      expect(countVisibleNextDayBadges(daytimeSlots)).toBe(0)
      expect(countNextDayAnnouncements(daytimeSlots)).toBe(0)

      const overnightList = document.querySelector(
        '[aria-label="Overnight views"] [data-slot="time-picker-list"]',
      )!
      expect(countVisibleNextDayBadges(overnightList)).toBe(2)
      expect(countNextDayAnnouncements(overnightList)).toBe(2)

      const overnightSlots = document.querySelector(
        '[aria-label="Overnight views"] [data-slot="time-picker-slots"]',
      )!
      expect(countVisibleNextDayBadges(overnightSlots)).toBe(2)
      expect(countNextDayAnnouncements(overnightSlots)).toBe(2)
    } finally {
      warnSpy.mockRestore()
      await view.unmount()
    }
  })

  it("keeps TimePickerConfigContext stable across inline callback props, avoids extra label mount rerenders, and skips unchanged TimeColumnOption rerenders on hour change", async () => {
    const tpConfigs: TimePickerConfigContextValue[] = []
    const rtpConfigs: TimePickerConfigContextValue[] = []
    const baseConfigs: TimePickerConfigContextValue[] = []
    const invalidCalls: string[] = []
    let nowHour = 10
    const inputMountCommits: string[] = []
    let memoConfigCommits = 0
    let memoColumnsCommits = 0

    function ConfigObserver({
      bucket,
    }: {
      readonly bucket: TimePickerConfigContextValue[]
    }) {
      bucket.push(useTimePickerConfig())
      return null
    }

    const MemoConfigConsumer = memo(function MemoConfigConsumer() {
      const config = useTimePickerConfig()
      return (
        <Profiler
          id="memo-config-consumer"
          onRender={() => {
            memoConfigCommits += 1
          }}
        >
          <span data-testid="memo-config-granularity">
            {config.granularity}
          </span>
        </Profiler>
      )
    })

    const MemoColumns = memo(function MemoColumns() {
      return (
        <Profiler
          id="memo-columns"
          onRender={() => {
            memoColumnsCommits += 1
          }}
        >
          <TimePickerColumns />
        </Profiler>
      )
    })

    function Harness() {
      const [tick, setTick] = useState(0)
      return (
        <main>
          <button
            type="button"
            data-testid="rerender-parent"
            onClick={() => setTick((n) => n + 1)}
          >
            Tick {tick}
          </button>

          <TimePicker
            id="labeled-mount-input"
            defaultValue="09:30:15"
            granularity="second"
            hourCycle={12}
            getNow={() => ({ hour: nowHour, minute: 0, second: 0 })}
            onInvalidInput={(raw) => invalidCalls.push(`tp:${tick}:${raw}`)}
          >
            <ConfigObserver bucket={tpConfigs} />
            <MemoConfigConsumer />
            <label htmlFor="labeled-mount-input">External labeled time</label>
            <Profiler
              id="labeled-input"
              onRender={(_id, phase) => {
                inputMountCommits.push(phase)
              }}
            >
              <TimePickerInput />
            </Profiler>
            <TimePickerContent>
              <TimePickerColumns />
            </TimePickerContent>
            <TimePickerPanel aria-label="Memo columns panel">
              <MemoColumns />
              <TimePickerNow />
            </TimePickerPanel>
          </TimePicker>

          <SysthemeTimePicker
            responsive={{ base: "popover" }}
            defaultValue="09:00"
            getNow={() => ({ hour: nowHour, minute: 0, second: 0 })}
            onInvalidInput={(raw) => invalidCalls.push(`rtp:${tick}:${raw}`)}
          >
            <ConfigObserver bucket={rtpConfigs} />
            <SysthemeTimePickerTrigger>
              <SysthemeTimePickerValue />
            </SysthemeTimePickerTrigger>
            <SysthemeTimePickerContent>
              <SysthemeTimePickerColumns />
              <SysthemeTimePickerNow />
            </SysthemeTimePickerContent>
          </SysthemeTimePicker>

          <TimePickerRootBase
            defaultValue="09:00"
            getNow={() => ({ hour: nowHour, minute: 0, second: 0 })}
            onInvalidInput={(raw) => invalidCalls.push(`base:${tick}:${raw}`)}
            onResolveTypedWallTime={() => null}
          >
            <ConfigObserver bucket={baseConfigs} />
            <TimePickerInput
              aria-label="Base inline callback input"
              trigger={null}
            />
          </TimePickerRootBase>
        </main>
      )
    }

    const view = await render(<Harness />)
    try {
      await nextFrames(2)
      const tpBefore = tpConfigs[tpConfigs.length - 1]
      const rtpBefore = rtpConfigs[rtpConfigs.length - 1]
      const baseBefore = baseConfigs[baseConfigs.length - 1]
      const labeledInput = document.getElementById(
        "labeled-mount-input",
      ) as HTMLInputElement

      // External <label htmlFor> removes fallback aria-label without triggering an extra mount setState rerender
      expect(labeledInput.getAttribute("aria-label")).toBeNull()
      expect(inputMountCommits).toEqual(["mount"])

      // Re-rendering parent with fresh inline getNow/onInvalidInput/onResolveTypedWallTime keeps config context identical
      const memoConfigBeforeParentTick = memoConfigCommits
      const memoColumnsBeforeParentTick = memoColumnsCommits
      nowHour = 14
      await userEvent.click(
        document.querySelector('[data-testid="rerender-parent"]')!,
      )
      await nextFrames(1)
      expect(tpConfigs[tpConfigs.length - 1]).toBe(tpBefore)
      expect(rtpConfigs[rtpConfigs.length - 1]).toBe(rtpBefore)
      expect(baseConfigs[baseConfigs.length - 1]).toBe(baseBefore)
      expect(memoConfigCommits).toBe(memoConfigBeforeParentTick)
      expect(memoColumnsCommits).toBe(memoColumnsBeforeParentTick)

      // Latest closure is still invoked after parent re-render
      await userEvent.click(
        document.querySelector('[data-slot="time-picker-now"]')!,
      )
      await nextFrames(1)
      expect(labeledInput.value).toBe("02:00:00 PM")

      // Changing hour in TimePickerColumns isolates config-only consumers and keeps unchanged minute, second, and period option rows untouched
      const cols = document.querySelector(
        '[aria-label="Memo columns panel"] [data-slot="time-picker-columns"]',
      )!
      const minute00 = cols.querySelector(
        '[data-column="minute"] [data-option-key="0"]',
      )!
      const minute30 = cols.querySelector(
        '[data-column="minute"] [data-option-key="30"]',
      )!
      const second00 = cols.querySelector(
        '[data-column="second"] [data-option-key="0"]',
      )!
      const second15 = cols.querySelector(
        '[data-column="second"] [data-option-key="15"]',
      )!
      const periodPm = cols.querySelector(
        '[data-column="period"] [data-option-key="pm"]',
      )!
      const hour15 = cols.querySelector<HTMLElement>(
        '[data-column="hour"] [data-option-key="15"]',
      )!

      const unchangedRows = [minute00, minute30, second00, second15, periodPm]
      const observedMutations: MutationRecord[] = []
      const observer = new MutationObserver((records) => {
        observedMutations.push(...records)
      })
      for (const row of unchangedRows) {
        observer.observe(row, {
          attributes: true,
          childList: true,
          characterData: true,
          subtree: true,
        })
      }

      const memoConfigBeforeHourPick = memoConfigCommits
      try {
        await userEvent.click(hour15)
        await nextFrames(1)
      } finally {
        observer.disconnect()
      }

      expect(hour15.getAttribute("aria-selected")).toBe("true")
      expect(labeledInput.value).toBe("03:00:00 PM")
      expect(memoConfigCommits).toBe(memoConfigBeforeHourPick)
      expect(observedMutations).toEqual([])
      expect(
        cols.querySelector('[data-column="minute"] [data-option-key="0"]'),
      ).toBe(minute00)
      expect(minute00.getAttribute("aria-selected")).toBe("true")
      expect(
        cols.querySelector('[data-column="minute"] [data-option-key="30"]'),
      ).toBe(minute30)
      expect(minute30.getAttribute("aria-selected")).toBe("false")
      expect(
        cols.querySelector('[data-column="second"] [data-option-key="0"]'),
      ).toBe(second00)
      expect(second00.getAttribute("aria-selected")).toBe("true")
      expect(
        cols.querySelector('[data-column="second"] [data-option-key="15"]'),
      ).toBe(second15)
      expect(second15.getAttribute("aria-selected")).toBe("false")
      expect(
        cols.querySelector('[data-column="period"] [data-option-key="pm"]'),
      ).toBe(periodPm)
      expect(periodPm.getAttribute("aria-selected")).toBe("true")
    } finally {
      await view.unmount()
    }
  })

  it("clears top faded option below column headings and auto-centers columns on programmatic changes without jumping on direct clicks", async () => {
    const view = await render(
      <main>
        <TimePicker
          defaultValue="09:00"
          minuteStep={5}
          getNow={() => ({ hour: 1, minute: 15, second: 0 })}
        >
          <TimePickerInput
            aria-label="Programmatic sync input"
            trigger={null}
          />
          <TimePickerPanel aria-label="Auto-center panel">
            <TimePickerPresets>
              <TimePickerPreset value="22:45">Late night</TimePickerPreset>
            </TimePickerPresets>
            <TimePickerColumns />
            <TimePickerNow />
          </TimePickerPanel>
        </TimePicker>
      </main>,
    )

    try {
      await nextFrames(3)
      const panel = document.querySelector('[aria-label="Auto-center panel"]')!
      const hourCol = panel.querySelector<HTMLElement>(
        '[data-slot="time-picker-column"][data-column="hour"]',
      )!
      const hourLabel = hourCol.querySelector<HTMLElement>(
        '[data-slot="time-picker-column-label"]',
      )!
      const hourList = hourCol.querySelector<HTMLElement>(
        '[data-slot="time-picker-column-list"]',
      )!
      const minuteList = panel.querySelector<HTMLElement>(
        '[data-slot="time-picker-column-list"][data-column="minute"]',
      )!

      // 1. Top-fade clearance below heading while preserving exact 5-row height (160px)
      const labelRect = hourLabel.getBoundingClientRect()
      const listRect = hourList.getBoundingClientRect()
      expect(listRect.top - labelRect.bottom).toBeGreaterThanOrEqual(6)
      expect(listRect.height).toBeCloseTo(160, 0)
      expect(
        Number.parseFloat(getComputedStyle(hourList).paddingTop),
      ).toBeGreaterThanOrEqual(6)

      const isOptionVisibleInside = (
        scroller: HTMLElement,
        optionKey: string,
      ) => {
        const opt = scroller.querySelector<HTMLElement>(
          `[data-option-key="${optionKey}"]`,
        )!
        const sRect = scroller.getBoundingClientRect()
        const oRect = opt.getBoundingClientRect()
        return oRect.top >= sRect.top && oRect.bottom <= sRect.bottom
      }

      // 2. Clicking Preset 22:45 auto-centers hour=22 and minute=45 into view
      const scrollBeforePreset = hourList.scrollTop
      await userEvent.click(
        panel.querySelector('[data-slot="time-picker-preset"]')!,
      )
      await nextFrames(3)
      expect(hourList.scrollTop).toBeGreaterThan(scrollBeforePreset + 100)
      expect(isOptionVisibleInside(hourList, "22")).toBe(true)
      expect(isOptionVisibleInside(minuteList, "45")).toBe(true)

      // 3. Clicking Now (01:15) auto-centers hour=1 and minute=15 near top
      await userEvent.click(
        panel.querySelector('[data-slot="time-picker-now"]')!,
      )
      await nextFrames(3)
      expect(hourList.scrollTop).toBeLessThan(100)
      expect(isOptionVisibleInside(hourList, "1")).toBe(true)
      expect(isOptionVisibleInside(minuteList, "15")).toBe(true)

      // 4. External TimePickerInput Enter ("17:30") auto-centers hour=17 and minute=30
      const extInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="Programmatic sync input"]',
      )!
      extInput.focus()
      await userEvent.clear(extInput)
      await userEvent.type(extInput, "17:30{Enter}")
      await nextFrames(3)
      expect(isOptionVisibleInside(hourList, "17")).toBe(true)
      expect(isOptionVisibleInside(minuteList, "30")).toBe(true)

      // 5. Direct click on a visible off-center hour option selects without jumping scrollTop
      const hour18 = hourList.querySelector<HTMLElement>(
        '[data-option-key="18"]',
      )!
      expect(isOptionVisibleInside(hourList, "18")).toBe(true)
      const scrollBeforeDirectClick = hourList.scrollTop
      await userEvent.click(hour18)
      await nextFrames(3)
      expect(hour18.getAttribute("aria-selected")).toBe("true")
      expect(
        Math.abs(hourList.scrollTop - scrollBeforeDirectClick),
      ).toBeLessThanOrEqual(1)
    } finally {
      await view.unmount()
    }
  })

  it("routes TimePickerInput ArrowUp/ArrowDown stepping through onResolveTypedWallTime to advance across rejected DST gaps", async () => {
    const seenCandidates: string[] = []
    const view = await render(
      <main>
        <TimePickerRootBase
          defaultValue="01:45"
          minuteStep={15}
          onResolveTypedWallTime={(parts, raw) => {
            seenCandidates.push(raw)
            if (parts.hour === 2) {
              return "reject"
            }
            return null
          }}
        >
          <TimePickerInput aria-label="DST gap stepper" trigger={null} />
        </TimePickerRootBase>

        <TimePickerRootBase
          defaultValue="22:00"
          minuteStep={60}
          onResolveTypedWallTime={(parts) =>
            parts.hour >= 23 ? "reject" : null
          }
        >
          <TimePickerInput aria-label="End-rejected stepper" trigger={null} />
        </TimePickerRootBase>
      </main>,
    )

    try {
      const gapInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="DST gap stepper"]',
      )!
      expect(gapInput.value).toBe("01:45")

      // ArrowUp from 01:45 steps cleanly across rejected 02:00..02:45 to 03:00
      gapInput.focus()
      await userEvent.keyboard("{ArrowUp}")
      await nextFrames(1)
      expect(gapInput.value).toBe("03:00")
      expect(seenCandidates).toContain("02:00")
      expect(seenCandidates).toContain("03:00")

      // ArrowDown from 03:00 steps cleanly back across rejected 02:45..02:00 to 01:45
      await userEvent.keyboard("{ArrowDown}")
      await nextFrames(1)
      expect(gapInput.value).toBe("01:45")

      // When all remaining candidates in pressed direction are rejected, stay cleanly at current time
      const endInput = document.querySelector<HTMLInputElement>(
        'input[aria-label="End-rejected stepper"]',
      )!
      endInput.focus()
      await userEvent.keyboard("{ArrowUp}")
      await nextFrames(1)
      expect(endInput.value).toBe("22:00")
    } finally {
      await view.unmount()
    }
  })

  it("forwards root ARIA attributes on TimePicker and SysthemeTimePicker without duplicating aria-label on co-mounted Panel and passes axe-core on required triggers", async () => {
    const view = await render(
      <main>
        <p id="co-time-hint">Choose departure window</p>
        <p id="solo-time-label">Solo panel label</p>
        <TimePicker
          defaultValue="09:00"
          required
          aria-label="Departure time: 09:00"
          aria-describedby="co-time-hint"
        >
          <TimePickerTrigger data-testid="tp-co-trigger">
            <TimePickerValue />
          </TimePickerTrigger>
          <TimePickerPanel data-testid="tp-co-panel">
            <TimePickerColumns />
          </TimePickerPanel>
        </TimePicker>

        <TimePicker
          defaultValue="10:00"
          aria-label="Standalone schedule time"
          aria-labelledby="solo-time-label"
          aria-describedby="co-time-hint"
        >
          <TimePickerPanel data-testid="tp-solo-panel">
            <TimePickerColumns />
          </TimePickerPanel>
        </TimePicker>

        <SysthemeTimePicker
          responsive={{ base: "popover" }}
          defaultValue="14:00"
          required
          aria-label="Responsive alarm: 14:00"
          aria-describedby="co-time-hint"
        >
          <SysthemeTimePickerTrigger data-testid="rtp-trigger">
            <SysthemeTimePickerValue />
          </SysthemeTimePickerTrigger>
          <SysthemeTimePickerContent>
            <SysthemeTimePickerColumns />
          </SysthemeTimePickerContent>
        </SysthemeTimePicker>
      </main>,
    )

    try {
      await nextFrames(2)
      const coTrigger = document.querySelector<HTMLButtonElement>(
        '[data-testid="tp-co-trigger"]',
      )!
      const coPanel = document.querySelector<HTMLElement>(
        '[data-testid="tp-co-panel"]',
      )!
      const soloPanel = document.querySelector<HTMLElement>(
        '[data-testid="tp-solo-panel"]',
      )!
      const rtpTrigger = document.querySelector<HTMLButtonElement>(
        '[data-testid="rtp-trigger"]',
      )!

      expect(coTrigger.getAttribute("aria-label")).toBe("Departure time: 09:00")
      expect(coTrigger.getAttribute("aria-describedby")).toBe("co-time-hint")
      expect(coTrigger.hasAttribute("data-required")).toBe(true)
      expect(coTrigger.hasAttribute("aria-required")).toBe(false)
      // Co-mounted Panel suppresses duplicated root aria-label while preserving aria-describedby
      expect(coPanel.getAttribute("aria-label")).toBeNull()
      expect(coPanel.getAttribute("aria-describedby")).toBe("co-time-hint")

      expect(soloPanel.getAttribute("aria-label")).toBe(
        "Standalone schedule time",
      )
      expect(soloPanel.getAttribute("aria-labelledby")).toBe("solo-time-label")
      expect(soloPanel.getAttribute("aria-describedby")).toBe("co-time-hint")

      expect(rtpTrigger.getAttribute("aria-label")).toBe(
        "Responsive alarm: 14:00",
      )
      expect(rtpTrigger.getAttribute("aria-describedby")).toBe("co-time-hint")
      expect(rtpTrigger.hasAttribute("data-required")).toBe(true)
      expect(rtpTrigger.hasAttribute("aria-required")).toBe(false)

      const axeResults = await runAxe(view.container)
      expect(axeResults.violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("restores explicit aria-label matching config.labels.input after associated-label DOM removal on TimePickerInput", async () => {
    function Harness() {
      const [explicitLabel, setExplicitLabel] = useState<string | undefined>(
        undefined,
      )
      return (
        <main>
          <label htmlFor="desync-time-input">Start</label>
          <TimePicker defaultValue="09:00">
            <TimePickerInput
              id="desync-time-input"
              aria-label={explicitLabel}
              trigger={null}
            />
          </TimePicker>
          <button
            type="button"
            data-testid="apply-explicit-label"
            onClick={() => {
              setExplicitLabel("Time input")
            }}
          >
            Set explicit
          </button>
          <button
            type="button"
            data-testid="clear-explicit-label"
            onClick={() => {
              setExplicitLabel(undefined)
            }}
          >
            Clear explicit
          </button>
        </main>
      )
    }

    const view = await render(<Harness />)
    try {
      await nextFrames(1)
      const input = document.getElementById(
        "desync-time-input",
      ) as HTMLInputElement
      // Initially has associated <label htmlFor>, so fallback aria-label="Time input" is removed
      expect(input.getAttribute("aria-label")).toBeNull()

      // Re-rendering with explicit aria-label="Time input" (same value as fallback) must restore DOM attribute
      await userEvent.click(
        document.querySelector('[data-testid="apply-explicit-label"]')!,
      )
      await nextFrames(1)
      expect(input.getAttribute("aria-label")).toBe("Time input")

      // Returning to undefined re-applies associated-label suppression
      await userEvent.click(
        document.querySelector('[data-testid="clear-explicit-label"]')!,
      )
      await nextFrames(1)
      expect(input.getAttribute("aria-label")).toBeNull()
    } finally {
      await view.unmount()
    }
  })

  it("isolates TimePickerInput inside Field.Root while removing fallback aria-label for <label htmlFor>, and flushes Tab vs discards pointer clicks on Time Views", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    const view = await render(
      <main>
        <Field.Root name="meetingTime" data-testid="outer-field">
          <label htmlFor="field-labeled-time">Meeting time</label>
          <TimePicker
            id="field-labeled-time"
            defaultValue="09:00"
            minuteStep={30}
            onValueChange={onValueChange}
            onInvalidInput={onInvalidInput}
          >
            <TimePickerInput data-testid="field-labeled-input" trigger={null} />
            <TimePickerPanel aria-label="Field time panel">
              <TimePickerColumns />
            </TimePickerPanel>
          </TimePicker>
        </Field.Root>
      </main>,
    )

    try {
      await nextFrames(2)
      const outerField = document.querySelector<HTMLElement>(
        '[data-testid="outer-field"]',
      )!
      const input = document.querySelector<HTMLInputElement>(
        '[data-testid="field-labeled-input"]',
      )!

      // 1. Inside Field.Root: visible input is isolated from name/dirty while keeping <label htmlFor> association
      expect(input.id).toBe("field-labeled-time")
      expect(input.getAttribute("name")).toBeNull()
      expect(input.getAttribute("aria-label")).toBeNull()

      // Typing uncommitted draft text must not mark enclosing Field.Root dirty
      await userEvent.click(input)
      await userEvent.clear(input)
      await userEvent.type(input, "bad-draft")
      await nextFrames(1)
      expect(outerField.hasAttribute("data-dirty")).toBe(false)

      // 2. Clicking a TimeColumnOption discards invalid pending text without firing onInvalidInput
      const hour11 = document.querySelector<HTMLElement>(
        '[data-column="hour"] [data-option-key="11"]',
      )!
      await userEvent.click(hour11)
      await nextFrames(1)
      expect(onInvalidInput).not.toHaveBeenCalled()
      expect(onValueChange).toHaveBeenLastCalledWith("11:00")

      // 3. Pressing Tab from TimePickerInput into TimePickerColumns flushes valid typed text
      onValueChange.mockClear()
      await userEvent.click(input)
      await userEvent.clear(input)
      await userEvent.type(input, "13:30{Tab}")
      await nextFrames(2)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("13:30")
    } finally {
      await view.unmount()
    }
  })
})
