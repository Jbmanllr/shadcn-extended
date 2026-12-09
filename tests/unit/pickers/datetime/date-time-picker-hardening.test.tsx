import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DateTimePickerCalendarBase,
  DateTimePickerPanelBase,
  DateTimePickerPresetBase,
  DateTimePickerRootBase,
  EMPTY_DATETIME_DRAFT,
  applyDateTimeAmbiguousOccurrence,
  applyDateTimeDaySelect,
  computeDateTimeDstState,
  createDateTimeDraftFromDate,
  isDateDisabledByMatcher,
  isDateTimeAllowedForConfig,
  resolveDateTimeNowCandidate,
} from "@/components/ui/date-time-picker-base"

function toUtcIso(date: Date | undefined): string | undefined {
  return date !== undefined ? Date.prototype.toISOString.call(date) : undefined
}

afterEach(() => {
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
})
