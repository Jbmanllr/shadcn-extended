import { act } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { mountInFakeDom } from "../time/time-picker-test-helpers"

import {
  DateTimePickerCalendarBase,
  DateTimePickerContainerContext,
  DateTimePickerNowBase,
  DateTimePickerPanelBase,
  DateTimePickerPresetBase,
  DateTimePickerRootBase,
  DateTimePickerTimeColumnsBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTriggerBase,
  EMPTY_DATETIME_DRAFT,
  applyDateTimeAmbiguousOccurrence,
  applyDateTimeDaySelect,
  computeDateTimeDstState,
  createDateTimeDraftFromDate,
  isDateDisabledByMatcher,
  isDateTimeAllowedForConfig,
  resolveDateTimeNowCandidate,
  useDateTimePickerActions,
} from "@/components/ui/date-time-picker-base"
import { TimePickerContainerContext } from "@/components/ui/time-picker-base"

function toUtcIso(date: Date | undefined): string | undefined {
  return date !== undefined ? Date.prototype.toISOString.call(date) : undefined
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("DateTimePicker hardening — transitions, DST, matchers, and grid", () => {
  it("astra:F19 — matches DayPicker closed vs open interval classification for same-day { after, before } matchers", () => {
    const june2 = new Date("2026-06-02T12:00:00.000Z")
    const june1 = new Date("2026-06-01T12:00:00.000Z")

    // before (18:00) > after (08:00) on the same civil day => DayPicker treats as closed interval (empty: disables no day).
    const sameDayClosed = {
      after: new Date("2026-06-01T08:00:00.000Z"),
      before: new Date("2026-06-01T18:00:00.000Z"),
    }
    expect(isDateDisabledByMatcher(june2, sameDayClosed, "UTC")).toBe(false)
    expect(isDateDisabledByMatcher(june1, sameDayClosed, "UTC")).toBe(false)

    // before (08:00) < after (18:00) on the same civil day => DayPicker treats as open interval (disables days != June 1).
    const sameDayOpen = {
      before: new Date("2026-06-01T08:00:00.000Z"),
      after: new Date("2026-06-01T18:00:00.000Z"),
    }
    expect(isDateDisabledByMatcher(june2, sameDayOpen, "UTC")).toBe(true)
    expect(isDateDisabledByMatcher(june1, sameDayOpen, "UTC")).toBe(false)
  })

  it("astra:F16 — preserves existing milliseconds on state.dst.ambiguousCandidates to match applyDateTimeAmbiguousOccurrence", () => {
    const instantWithMs = new Date("2026-11-01T05:30:12.345Z")
    const draft = createDateTimeDraftFromDate(instantWithMs, "America/New_York")

    const dstState = computeDateTimeDstState(
      draft,
      "America/New_York",
      "compatible",
    )
    expect(dstState.status).toBe("ambiguous")
    expect(toUtcIso(dstState.ambiguousCandidates?.[0])).toBe(
      "2026-11-01T05:30:12.345Z",
    )
    expect(toUtcIso(dstState.ambiguousCandidates?.[1])).toBe(
      "2026-11-01T06:30:12.345Z",
    )

    const switched = applyDateTimeAmbiguousOccurrence(draft, "later", {
      timeZone: "America/New_York",
    })
    expect(switched?.resolvedDate?.getTime()).toBe(
      dstState.ambiguousCandidates?.[1].getTime(),
    )
  })

  it("astra:F15 — resolveDateTimeNowCandidate preserves the clock instant's DST fold occurrence under compatible and reject", () => {
    // 2026-11-01T06:30:00.000Z is the 2nd ("later") local 01:30 EST in America/New_York.
    const secondFoldInstant = new Date("2026-11-01T06:30:00.000Z")

    const compatibleNow = resolveDateTimeNowCandidate(secondFoldInstant, {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "compatible",
    })
    expect(toUtcIso(compatibleNow?.resolvedDate)).toBe(
      "2026-11-01T06:30:00.000Z",
    )
    expect(compatibleNow?.occurrencePreference).toBe("later")

    const rejectNow = resolveDateTimeNowCandidate(secondFoldInstant, {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "reject",
    })
    expect(toUtcIso(rejectNow?.resolvedDate)).toBe("2026-11-01T06:30:00.000Z")
    expect(rejectNow?.occurrencePreference).toBe("later")
  })

  it("neon:F2 — validates exact instants and exact daily bounds so sub-granularity minDateTime accepts Now/presets and maxTime rejects excess seconds/ms", () => {
    // Sub-granularity minDateTime (e.g. minDateTime={new Date()} at 09:15:00.500Z) under minute granularity
    const minWithMs = new Date("2026-06-15T09:15:00.500Z")
    expect(
      isDateTimeAllowedForConfig(minWithMs, {
        timeZone: "UTC",
        granularity: "minute",
        minDateTime: minWithMs,
      }),
    ).toBe(true)

    const nowCandidate = resolveDateTimeNowCandidate(minWithMs, {
      timeZone: "UTC",
      granularity: "minute",
      minDateTime: minWithMs,
    })
    expect(toUtcIso(nowCandidate?.resolvedDate)).toBe(
      "2026-06-15T09:16:00.000Z",
    )

    // Preset with seconds >= minDateTime within the same minute must be allowed
    const presetAfterMin = new Date("2026-06-15T10:00:59.000Z")
    expect(
      isDateTimeAllowedForConfig(presetAfterMin, {
        timeZone: "UTC",
        granularity: "minute",
        minDateTime: new Date("2026-06-15T10:00:30.000Z"),
      }),
    ).toBe(true)

    // Preset past maxTime by seconds or milliseconds must be rejected
    expect(
      isDateTimeAllowedForConfig(new Date("2026-06-15T10:00:59.000Z"), {
        timeZone: "UTC",
        granularity: "minute",
        maxTime: "10:00",
      }),
    ).toBe(false)
    expect(
      isDateTimeAllowedForConfig(new Date("2026-06-15T10:00:00.001Z"), {
        timeZone: "UTC",
        granularity: "minute",
        maxTime: "10:00",
      }),
    ).toBe(false)
    expect(
      isDateTimeAllowedForConfig(new Date("2026-06-15T10:00:00.000Z"), {
        timeZone: "UTC",
        granularity: "minute",
        maxTime: "10:00",
      }),
    ).toBe(true)
    // Without maxTime, 23:59:59.500 remains valid
    expect(
      isDateTimeAllowedForConfig(new Date("2026-06-15T23:59:59.500Z"), {
        timeZone: "UTC",
        granularity: "minute",
      }),
    ).toBe(true)

    // Preset UI enables sub-granularity in-bounds preset and disables past-maxTime preset
    const html = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        granularity="minute"
        minDateTime={new Date("2026-06-15T10:00:30.000Z")}
        maxTime="10:30"
      >
        <DateTimePickerPanelBase>
          <DateTimePickerPresetBase
            value={new Date("2026-06-15T10:00:45.000Z")}
          >
            Valid Sub-Granularity Preset
          </DateTimePickerPresetBase>
          <DateTimePickerPresetBase
            value={new Date("2026-06-15T10:30:45.000Z")}
          >
            Over MaxTime Preset
          </DateTimePickerPresetBase>
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    expect(html).not.toMatch(/disabled=""[^>]*>Valid Sub-Granularity Preset/)
    expect(html).toMatch(/disabled=""[^>]*>Over MaxTime Preset/)
  })

  it("neon:F3 — enforces daily bounds, isTimeDisabled, and empty-intersection boundary days in applyDateTimeDaySelect and Calendar mergedDisabled", () => {
    // 1. defaultTime violating minTime snaps to nearest enabled time instead of emitting 08:00
    const snappedMin = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-06-15T12:00:00.000Z"),
      {
        timeZone: "UTC",
        granularity: "minute",
        minTime: "09:00",
        maxTime: "17:00",
        defaultTime: "08:00",
      },
    )
    expect(snappedMin.changed).toBe(true)
    expect(toUtcIso(snappedMin.draft.resolvedDate)).toBe(
      "2026-06-15T09:00:00.000Z",
    )

    // 2. defaultTime matching isTimeDisabled snaps to nearest enabled time
    const snappedDisabled = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-06-15T12:00:00.000Z"),
      {
        timeZone: "UTC",
        granularity: "minute",
        minuteStep: 30,
        defaultTime: "12:00",
        isTimeDisabled: (parts) => parts.hour === 12,
      },
    )
    expect(snappedDisabled.changed).toBe(true)
    expect(snappedDisabled.draft.wallTime?.hour).not.toBe(12)

    // 3. Empty-intersection boundary day (minDateTime 16:00Z, maxTime 15:00) is rejected with or without defaultTime
    const emptyDayNoDefault = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-06-15T12:00:00.000Z"),
      {
        timeZone: "UTC",
        granularity: "minute",
        minDateTime: new Date("2026-06-15T16:00:00.000Z"),
        maxTime: "15:00",
      },
    )
    expect(emptyDayNoDefault.changed).toBe(false)
    expect(emptyDayNoDefault.draft).toBe(EMPTY_DATETIME_DRAFT)

    const emptyDayWithDefault = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-06-15T12:00:00.000Z"),
      {
        timeZone: "UTC",
        granularity: "minute",
        minDateTime: new Date("2026-06-15T16:00:00.000Z"),
        maxTime: "15:00",
        defaultTime: "16:30",
      },
    )
    expect(emptyDayWithDefault.changed).toBe(false)
    expect(emptyDayWithDefault.draft).toBe(EMPTY_DATETIME_DRAFT)

    // 4. Calendar marks empty-intersection boundary day June 15 disabled
    const calendarHtml = renderToString(
      <DateTimePickerRootBase
        timeZone="UTC"
        granularity="minute"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        minDateTime={new Date("2026-06-15T16:00:00.000Z")}
        maxTime="15:00"
      >
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    expect(calendarHtml).toMatch(
      /data-day="2026-06-15"[^>]*data-disabled="true"|data-disabled="true"[^>]*data-day="2026-06-15"/,
    )
  })

  it("keeps immediate overlay open and preserves column goal and pending inputs when onValueChange vetoes or preservePendingInputs is true", async () => {
    let veto = true
    const closeSpy = vi.fn()
    const overlayActionsRef = {
      current: { close: closeSpy, unmount: vi.fn() },
    }
    const siblingDiscard = vi.fn()
    const actionsRef: {
      current: ReturnType<typeof useDateTimePickerActions> | null
    } = { current: null }

    function ActionsProbe() {
      actionsRef.current = useDateTimePickerActions()
      return null
    }

    const env = await mountInFakeDom(
      <DateTimePickerRootBase
        timeZone="UTC"
        hourCycle={24}
        commitMode="immediate"
        defaultOpen
        defaultValue={new Date("2026-06-15T09:00:00.000Z")}
        resetValue={new Date("2026-06-15T08:00:00.000Z")}
        getNow={() => new Date("2026-06-15T12:00:00.000Z")}
        onValueChange={() => (veto ? false : undefined)}
        actionsRef={overlayActionsRef}
        renderOverlay={({ children }) => <div>{children}</div>}
      >
        <ActionsProbe />
        <DateTimePickerContainerContext value="overlay">
          <TimePickerContainerContext value="overlay">
            <DateTimePickerTimeInputBase aria-label="Overlay time" />
            <DateTimePickerTimeColumnsBase />
          </TimePickerContainerContext>
        </DateTimePickerContainerContext>
      </DateTimePickerRootBase>,
    )

    try {
      const actions = actionsRef.current!
      const unregisterSibling = actions.registerPendingInput({
        flushPendingInput: () => true,
        discardPendingInput: siblingDiscard,
        hasDirtyPendingInput: () => true,
      })

      try {
        // Seed columnGoal before vetoed actions
        actions.setColumnGoal({ hour: 9, minute: 30, second: 0 })

        // 1. Vetoed Enter in immediate-mode TimeInput must NOT close overlay or clear goal/sibling pending inputs
        const overlayInput = env.container.querySelector(
          '[aria-label="Overlay time"]',
        )!
        await env.typeInput(overlayInput, "11:00")
        await env.pressKey(overlayInput, "Enter")
        expect(closeSpy).not.toHaveBeenCalled()
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        // 2. Vetoed Enter in immediate-mode TimeColumns must NOT close overlay or clear/overwrite goal
        const hourCol = env.container.querySelector(
          '[data-slot="date-time-picker-time-column-list"][data-column="hour"]',
        )!
        const hour11 = hourCol.querySelector('[data-option-key="11"]')!
        await act(async () => {
          hour11.focus()
        })
        await env.pressKey(hour11, "Enter")
        expect(closeSpy).not.toHaveBeenCalled()
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        // 3. Direct vetoed selectTime, selectDate, select, selectPreset, now, clear, reset preserve columnGoal
        expect(actions.selectTime("10:00", { close: true })).toBe(false)
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        await act(async () => {
          actions.selectDate(new Date("2026-06-16T12:00:00.000Z"))
          actions.select(new Date("2026-06-16T10:00:00.000Z"))
          actions.selectPreset(new Date("2026-06-16T11:00:00.000Z"))
          actions.now()
        })
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        await act(async () => {
          actions.clear()
          actions.reset()
        })
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })

        // 4. When accepted, preservePendingInputs: true preserves registered pending inputs
        veto = false
        siblingDiscard.mockClear()
        let acceptedResult: boolean | undefined
        await act(async () => {
          acceptedResult = actions.selectTime("11:30", {
            close: false,
            preservePendingInputs: true,
          })
        })
        expect(acceptedResult).toBe(true)
        expect(siblingDiscard).not.toHaveBeenCalled()

        // Without preservePendingInputs, accepted selectTime discards pending inputs and clears columnGoal
        await act(async () => {
          acceptedResult = actions.selectTime("11:45", { close: false })
        })
        expect(acceptedResult).toBe(true)
        expect(siblingDiscard).toHaveBeenCalledTimes(1)
        expect(actions.getColumnGoal()).toBeNull()
      } finally {
        unregisterSibling()
      }
    } finally {
      await env.unmount()
    }
  })

  it("evaluates Now availability once per clock tick and installs zero idle timers/listeners without a mounted active Now button", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T10:00:00.000Z"))

    const getNow = vi.fn(() => new Date())
    const isTimeDisabled = vi.fn(
      (parts: { readonly hour: number; readonly minute: number }) =>
        parts.hour === 10 && parts.minute < 2,
    )

    // 1. Closed picker with zero mounted Now buttons installs zero timers/listeners and never invokes getNow
    const idleEnv = await mountInFakeDom(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T00:00:00.000Z")}
        isTimeDisabled={isTimeDisabled}
        getNow={getNow}
      >
        <DateTimePickerTriggerBase>Open</DateTimePickerTriggerBase>
        <DateTimePickerContainerContext value="overlay">
          <DateTimePickerNowBase data-testid="closed-overlay-now" />
        </DateTimePickerContainerContext>
      </DateTimePickerRootBase>,
    )
    try {
      expect(getNow).toHaveBeenCalledTimes(0)
      expect(vi.getTimerCount()).toBe(0)
      expect(
        idleEnv.document.listeners.get("visibilitychange")?.size ?? 0,
      ).toBe(0)
    } finally {
      await idleEnv.unmount()
    }

    // 2. Inline Panel with mounted DateTimePickerNowBase evaluates once on mount and ONCE per clock tick
    getNow.mockClear()
    const inlineEnv = await mountInFakeDom(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T00:00:00.000Z")}
        isTimeDisabled={isTimeDisabled}
        getNow={getNow}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerNowBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    try {
      const nowButton = inlineEnv.container.querySelector(
        '[data-slot="date-time-picker-now"]',
      )!
      expect(nowButton).not.toBeNull()
      expect(nowButton.disabled).toBe(true)
      expect(getNow).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(1)
      expect(
        inlineEnv.document.listeners.get("visibilitychange")?.size ?? 0,
      ).toBe(1)

      // Tick 1: 10:01 — still disabled, getNow invoked ONCE (total 2, not 3)
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(nowButton.disabled).toBe(true)
      expect(getNow).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(1)

      // Tick 2: 10:02 — becomes enabled, getNow invoked ONCE (total 3, not 5)
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(nowButton.disabled).toBe(false)
      expect(getNow).toHaveBeenCalledTimes(3)

      // Unmounting Now tears down the timer and document listener cleanly
      await inlineEnv.render(
        <DateTimePickerRootBase
          timeZone="UTC"
          today={new Date("2026-06-15T00:00:00.000Z")}
          isTimeDisabled={isTimeDisabled}
          getNow={getNow}
        >
          <DateTimePickerPanelBase>No now button</DateTimePickerPanelBase>
        </DateTimePickerRootBase>,
      )
      expect(vi.getTimerCount()).toBe(0)
      expect(
        inlineEnv.document.listeners.get("visibilitychange")?.size ?? 0,
      ).toBe(0)
    } finally {
      await inlineEnv.unmount()
    }
  })
})
