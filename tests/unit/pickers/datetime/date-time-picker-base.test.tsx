import fs from "node:fs"
import path from "node:path"
import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  EMPTY_DATETIME_DRAFT,
  applyDateTimeDaySelect,
  applyDateTimeTimeEdit,
  applyDateTimeAmbiguousOccurrence,
  areDateTimeDraftsEqual,
  areMatchersStructurallyEqual,
  buildDateTimeDayGrid,
  computeDateTimeDstState,
  createDateTimeDraftFromDate,
  createEmittedDate,
  deserializeMatcherSignature,
  formatDateTimeFormValue,
  isDateDisabledByMatcher,
  isDateTimeAllowedForConfig,
  isDateTimeDraftEmpty,
  isDateTimeDraftPartial,
  isDateTimeWithinBounds,
  resolveBoundedWallDateTime,
  resolveDateTimeNowCandidate,
  resolveDateTimePickerLabels,
  serializeMatcherSignature,
  stepDateTimeWallTime,
  type DateTimeDraft,
} from "@/components/ui/shadcn-extended/date-time-picker-base"
import { getWallDateTimeParts } from "@shadcn-extended/time/dst"
import { isTimeEnabled, resolveColumnPick } from "@shadcn-extended/time/grid"

function toUtcIso(date: Date | undefined): string | undefined {
  return date !== undefined ? Date.prototype.toISOString.call(date) : undefined
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("DateTimePickerBase draft invariants and DST state machine", () => {
  it("freezes EMPTY_DATETIME_DRAFT, compares wall intent + resolved instant, and distinguishes partial selection from empty", () => {
    expect(Object.isFrozen(EMPTY_DATETIME_DRAFT)).toBe(true)
    expect(isDateTimeDraftEmpty(EMPTY_DATETIME_DRAFT)).toBe(true)
    expect(isDateTimeDraftPartial(EMPTY_DATETIME_DRAFT)).toBe(false)

    const dateOnlyPartial: DateTimeDraft = {
      ymd: { year: 2026, month: 6, day: 15 },
      wallTime: null,
      occurrencePreference: null,
      resolvedDate: undefined,
    }
    expect(isDateTimeDraftEmpty(dateOnlyPartial)).toBe(false)
    expect(isDateTimeDraftPartial(dateOnlyPartial)).toBe(true)
    expect(areDateTimeDraftsEqual(dateOnlyPartial, EMPTY_DATETIME_DRAFT)).toBe(
      false,
    )

    const timeOnlyPartial: DateTimeDraft = {
      ymd: null,
      wallTime: { hour: 14, minute: 30, second: 0 },
      occurrencePreference: null,
      resolvedDate: undefined,
    }
    expect(isDateTimeDraftEmpty(timeOnlyPartial)).toBe(false)
    expect(isDateTimeDraftPartial(timeOnlyPartial)).toBe(true)
    expect(areDateTimeDraftsEqual(timeOnlyPartial, dateOnlyPartial)).toBe(false)

    // Same resolved instant but different wall intent (e.g. spring-forward shifted intent) are NOT equal
    const shiftedInstant = new Date("2026-03-08T07:30:00.000Z")
    const intent0230: DateTimeDraft = {
      ymd: { year: 2026, month: 3, day: 8 },
      wallTime: { hour: 2, minute: 30, second: 0 },
      occurrencePreference: null,
      resolvedDate: shiftedInstant,
    }
    const intent0330: DateTimeDraft = {
      ymd: { year: 2026, month: 3, day: 8 },
      wallTime: { hour: 3, minute: 30, second: 0 },
      occurrencePreference: null,
      resolvedDate: shiftedInstant,
    }
    expect(areDateTimeDraftsEqual(intent0230, intent0330)).toBe(false)
    expect(
      areDateTimeDraftsEqual(intent0230, {
        ...intent0230,
        resolvedDate: new Date(shiftedInstant.getTime()),
      }),
    ).toBe(true)
  })

  it("emits TZDate when a valid timeZone is active and native Date otherwise, preserving out-of-grid seconds on day click and truncating on time edit", () => {
    const epochMs = Date.parse("2026-06-15T18:30:45.250Z")
    const zoned = createEmittedDate(epochMs, "America/New_York")
    expect(zoned).toBeInstanceOf(Date)
    expect(zoned).toBeInstanceOf(TZDate)
    expect((zoned as TZDate).timeZone).toBe("America/New_York")
    expect(zoned.getTime()).toBe(epochMs)

    const native = createEmittedDate(epochMs, undefined)
    expect(native).toBeInstanceOf(Date)
    expect(native).not.toBeInstanceOf(TZDate)
    expect(native.getTime()).toBe(epochMs)

    // Controlled value with out-of-grid seconds (14:30:45.250 EDT) stays unmutated on mount
    const initialDraft = createDateTimeDraftFromDate(
      new Date(epochMs),
      "America/New_York",
    )
    expect(initialDraft.ymd).toEqual({ year: 2026, month: 6, day: 15 })
    expect(initialDraft.wallTime).toEqual({ hour: 14, minute: 30, second: 45 })
    expect(initialDraft.resolvedDate?.getTime()).toBe(epochMs)

    // Day click to June 16 preserves full Wall Time including out-of-grid seconds & ms
    const clickedJune16 = new Date("2026-06-16T04:00:00.000Z") // 00:00 EDT in America/New_York
    const afterDayClick = applyDateTimeDaySelect(initialDraft, clickedJune16, {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "compatible",
    })
    expect(afterDayClick.changed).toBe(true)
    expect(afterDayClick.draft.ymd).toEqual({ year: 2026, month: 6, day: 16 })
    expect(afterDayClick.draft.wallTime).toEqual({
      hour: 14,
      minute: 30,
      second: 45,
    })
    expect(afterDayClick.draft.resolvedDate).toBeInstanceOf(TZDate)
    expect(toUtcIso(afterDayClick.draft.resolvedDate)).toBe(
      "2026-06-16T18:30:45.250Z",
    )

    // Same-day re-click is a strict no-op
    const sameDay = applyDateTimeDaySelect(
      afterDayClick.draft,
      new Date("2026-06-16T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
      },
    )
    expect(sameDay.changed).toBe(false)
    expect(sameDay.draft).toBe(afterDayClick.draft)

    // Time edit zeroes ms and truncates seconds for granularity="minute" and minute+second for granularity="hour"
    const afterMinuteEdit = applyDateTimeTimeEdit(
      afterDayClick.draft,
      { hour: 16, minute: 15, second: 59 },
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
      },
    )
    expect(afterMinuteEdit.wallTime).toEqual({
      hour: 16,
      minute: 15,
      second: 0,
    })
    expect(toUtcIso(afterMinuteEdit.resolvedDate)).toBe(
      "2026-06-16T20:15:00.000Z",
    )

    const afterHourEdit = applyDateTimeTimeEdit(
      afterMinuteEdit,
      { hour: 9, minute: 45, second: 30 },
      {
        timeZone: "America/New_York",
        granularity: "hour",
        disambiguation: "compatible",
      },
    )
    expect(afterHourEdit.wallTime).toEqual({ hour: 9, minute: 0, second: 0 })
    expect(toUtcIso(afterHourEdit.resolvedDate)).toBe(
      "2026-06-16T13:00:00.000Z",
    )
  })

  it("prevents wall-intent drift across spring-forward (Mar 7 02:30 -> Mar 8 03:30 -> Mar 9 02:30)", () => {
    const mar7 = createDateTimeDraftFromDate(
      new Date("2026-03-07T07:30:00.000Z"), // 02:30 EST in America/New_York
      "America/New_York",
    )
    expect(mar7.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Move to spring-forward day March 8 (02:00..02:59 nonexistent -> shifts to 03:30 EDT = 07:30Z)
    const mar8 = applyDateTimeDaySelect(
      mar7,
      new Date("2026-03-08T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
      },
    )
    expect(mar8.draft.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })
    expect(toUtcIso(mar8.draft.resolvedDate)).toBe("2026-03-08T07:30:00.000Z")
    expect(
      getWallDateTimeParts(mar8.draft.resolvedDate!, "America/New_York"),
    ).toMatchObject({ year: 2026, month: 3, day: 8, hour: 3, minute: 30 })
    expect(
      computeDateTimeDstState(mar8.draft, "America/New_York", "compatible"),
    ).toEqual({ status: "shifted" })

    // Move to March 9 -> wall intent 02:30 is restored! (02:30 EDT = 06:30Z)
    const mar9 = applyDateTimeDaySelect(
      mar8.draft,
      new Date("2026-03-09T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
      },
    )
    expect(mar9.draft.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })
    expect(toUtcIso(mar9.draft.resolvedDate)).toBe("2026-03-09T06:30:00.000Z")
    expect(
      computeDateTimeDstState(mar9.draft, "America/New_York", "compatible"),
    ).toEqual({ status: "unique" })
  })

  it("drops to date-only Partial Selection with status rejected-nonexistent and zero console warnings under dstDisambiguation='reject'", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const mar7 = createDateTimeDraftFromDate(
      new Date("2026-03-07T07:30:00.000Z"),
      "America/New_York",
    )

    const mar8DayMove = applyDateTimeDaySelect(
      mar7,
      new Date("2026-03-08T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "reject",
      },
    )
    expect(mar8DayMove.draft.ymd).toEqual({ year: 2026, month: 3, day: 8 })
    expect(mar8DayMove.draft.wallTime).toBeNull()
    expect(mar8DayMove.draft.resolvedDate).toBeUndefined()
    expect(isDateTimeDraftPartial(mar8DayMove.draft)).toBe(true)
    expect(
      computeDateTimeDstState(mar8DayMove.draft, "America/New_York", "reject"),
    ).toEqual({ status: "rejected-nonexistent" })

    // defaultTime landing in gap under "reject" also drops cleanly to date-only Partial Selection
    const mar8DefaultTime = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-03-08T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "reject",
        defaultTime: "02:30",
      },
    )
    expect(mar8DefaultTime.draft.ymd).toEqual({ year: 2026, month: 3, day: 8 })
    expect(mar8DefaultTime.draft.wallTime).toBeNull()
    expect(mar8DefaultTime.draft.resolvedDate).toBeUndefined()
    expect(
      computeDateTimeDstState(
        mar8DefaultTime.draft,
        "America/New_York",
        "reject",
      ),
    ).toEqual({ status: "rejected-nonexistent" })

    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("handles fall-back ambiguity, exposes ambiguousCandidates, switches earlier/later, and preserves 2nd occurrence on same-day re-click", () => {
    // 2026-11-01 01:30 in America/New_York: earlier = 05:30Z (EDT), later = 06:30Z (EST)
    const nov1 = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-11-01T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
        defaultTime: "01:30",
      },
    )
    expect(toUtcIso(nov1.draft.resolvedDate)).toBe("2026-11-01T05:30:00.000Z")
    const dstBefore = computeDateTimeDstState(
      nov1.draft,
      "America/New_York",
      "compatible",
    )
    expect(dstBefore.status).toBe("ambiguous")
    expect(dstBefore.ambiguousCandidates).toHaveLength(2)
    expect(toUtcIso(dstBefore.ambiguousCandidates?.[0])).toBe(
      "2026-11-01T05:30:00.000Z",
    )
    expect(toUtcIso(dstBefore.ambiguousCandidates?.[1])).toBe(
      "2026-11-01T06:30:00.000Z",
    )

    // Switch to 2nd (later) occurrence
    const laterDraft = applyDateTimeAmbiguousOccurrence(nov1.draft, "later", {
      timeZone: "America/New_York",
    })
    expect(laterDraft?.occurrencePreference).toBe("later")
    expect(toUtcIso(laterDraft?.resolvedDate)).toBe("2026-11-01T06:30:00.000Z")

    // Same-day re-click preserves the 2nd occurrence!
    const reclicked = applyDateTimeDaySelect(
      laterDraft!,
      new Date("2026-11-01T15:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "compatible",
      },
    )
    expect(reclicked.changed).toBe(false)
    expect(toUtcIso(reclicked.draft.resolvedDate)).toBe(
      "2026-11-01T06:30:00.000Z",
    )
    expect(reclicked.draft.occurrencePreference).toBe("later")
  })

  it("enforces Australia/Lord_Howe +30 min partial-hour gaps and snaps 01:15 -> hour 02 to 02:30 via nearestEnabledTime", () => {
    const { grid, isTimeNonexistent } = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 10, day: 4 },
      timeZone: "Australia/Lord_Howe",
      granularity: "minute",
    })
    expect(isTimeNonexistent).toBeDefined()
    expect(isTimeNonexistent!({ hour: 2, minute: 0, second: 0 })).toBe(true)
    expect(isTimeNonexistent!({ hour: 2, minute: 29, second: 0 })).toBe(true)
    expect(isTimeNonexistent!({ hour: 2, minute: 30, second: 0 })).toBe(false)
    expect(isTimeNonexistent!({ hour: 1, minute: 15, second: 0 })).toBe(false)

    // Picking hour 02 from 01:15 snaps cleanly to 02:30
    const picked = resolveColumnPick(
      grid,
      { hour: 1, minute: 15, second: 0 },
      { column: "hour", value: 2 },
    )
    expect(picked).toEqual({ hour: 2, minute: 30, second: 0 })
  })

  it("intersects minDateTime/maxDateTime with minTime/maxTime without creating bogus overnight windows and evaluates calendar disabled matchers in timeZone", () => {
    // Limit day: minDateTime = 2026-06-10 14:00Z, maxTime = 12:00 -> empty intersection (not overnight!)
    const emptyIntersection = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 6, day: 10 },
      timeZone: "UTC",
      granularity: "minute",
      minDateTime: new Date("2026-06-10T14:00:00.000Z"),
      maxTime: "12:00",
    })
    expect(emptyIntersection.grid.isOvernight).toBe(false)
    expect(
      emptyIntersection.grid.isTimeDisabled?.(
        { hour: 10, minute: 0, second: 0 },
        "10:00",
      ),
    ).toBe(true)
    expect(
      emptyIntersection.grid.isTimeDisabled?.(
        { hour: 15, minute: 0, second: 0 },
        "15:00",
      ),
    ).toBe(true)

    // Valid intersection on limit day: minDateTime = 10:30, maxDateTime = 15:00, minTime = 09:00, maxTime = 14:00 -> [10:30, 14:00]
    const validIntersection = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 6, day: 10 },
      timeZone: "UTC",
      granularity: "minute",
      minDateTime: new Date("2026-06-10T10:30:00.000Z"),
      maxDateTime: new Date("2026-06-10T15:00:00.000Z"),
      minTime: "09:00",
      maxTime: "14:00",
    })
    expect(validIntersection.grid.min).toEqual({
      hour: 10,
      minute: 30,
      second: 0,
    })
    expect(validIntersection.grid.max).toEqual({
      hour: 14,
      minute: 0,
      second: 0,
    })

    expect(
      isDateTimeWithinBounds(new Date("2026-06-10T10:29:59.000Z"), {
        minDateTime: new Date("2026-06-10T10:30:00.000Z"),
        maxDateTime: new Date("2026-06-10T15:00:00.000Z"),
      }),
    ).toBe(false)
    expect(
      isDateTimeWithinBounds(new Date("2026-06-10T10:30:00.000Z"), {
        minDateTime: new Date("2026-06-10T10:30:00.000Z"),
        maxDateTime: new Date("2026-06-10T15:00:00.000Z"),
      }),
    ).toBe(true)

    // Weekend matcher evaluated in target timeZone:
    // 2026-06-13T02:00:00Z is Saturday in UTC (day 6), Friday in America/New_York (day 5)
    const instant = new Date("2026-06-13T02:00:00.000Z")
    expect(isDateDisabledByMatcher(instant, { dayOfWeek: [0, 6] }, "UTC")).toBe(
      true,
    )
    expect(
      isDateDisabledByMatcher(
        instant,
        { dayOfWeek: [0, 6] },
        "America/New_York",
      ),
    ).toBe(false)
  })

  it("formats form values for iso-utc, iso-offset (with warnDevOnce when timeZone absent), rejects iso-local, and runs render-pure custom formatters", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const instant = new TZDate(
      Date.parse("2026-03-08T07:30:00.000Z"),
      "America/New_York",
    )

    expect(
      formatDateTimeFormValue(instant, "iso-utc", "America/New_York"),
    ).toBe("2026-03-08T07:30:00.000Z")
    expect(
      formatDateTimeFormValue(undefined, "iso-utc", "America/New_York"),
    ).toBe("")

    // iso-offset in EDT (-04:00) and Australia/Lord_Howe (+11:00)
    const nyOffset = formatDateTimeFormValue(
      instant,
      "iso-offset",
      "America/New_York",
    )
    expect(nyOffset).toBe("2026-03-08T03:30:00-04:00")
    expect(Date.parse(nyOffset)).toBe(instant.getTime())

    const lordHowe = new Date("2026-10-04T16:00:00.000Z") // 2026-10-05 03:00 +11:00
    const lhOffset = formatDateTimeFormValue(
      lordHowe,
      "iso-offset",
      "Australia/Lord_Howe",
    )
    expect(lhOffset).toBe("2026-10-05T03:00:00+11:00")
    expect(Date.parse(lhOffset)).toBe(lordHowe.getTime())

    // iso-offset without timeZone warns once and falls back to iso-utc
    const noTz1 = formatDateTimeFormValue(instant, "iso-offset", undefined)
    const noTz2 = formatDateTimeFormValue(instant, "iso-offset", undefined)
    expect(noTz1).toBe("2026-03-08T07:30:00.000Z")
    expect(noTz2).toBe("2026-03-08T07:30:00.000Z")
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Runtime "iso-local" is rejected with warnDevOnce and falls back to iso-utc
    const isoLocal = formatDateTimeFormValue(
      instant,
      "iso-local" as unknown as "iso-utc",
      "America/New_York",
    )
    expect(isoLocal).toBe("2026-03-08T07:30:00.000Z")
    expect(warnSpy).toHaveBeenCalledTimes(2)

    // Custom render-pure formatter
    const custom = formatDateTimeFormValue(
      instant,
      (value, ctx) => `${ctx.timeZone ?? "host"}:${value.getTime()}`,
      "America/New_York",
    )
    expect(custom).toBe(`America/New_York:${instant.getTime()}`)

    // Labels extend TimePickerLabels with DateTime defaults
    const labels = resolveDateTimePickerLabels({ now: "Right now" })
    expect(labels.now).toBe("Right now")
    expect(labels.hour).toBe("Hour")
    expect(labels.incompleteDateTimeError).toBe("Select both date and time")
  })

  it("supports setValue bypass on fall-back instants, rejects ambiguous times under 'reject' until occurrence is picked, and clamps limit-day clicks / presets", () => {
    // 2nd fall-back occurrence (01:30 EST = 06:30Z) bypasses disambiguation="earlier" and "reject"
    const secondOccurrence = new Date("2026-11-01T06:30:00.000Z")
    const bypassed = createDateTimeDraftFromDate(
      secondOccurrence,
      "America/New_York",
    )
    expect(bypassed.occurrencePreference).toBe("later")
    expect(toUtcIso(bypassed.resolvedDate)).toBe("2026-11-01T06:30:00.000Z")
    expect(isDateTimeDraftPartial(bypassed)).toBe(false)
    expect(
      computeDateTimeDstState(bypassed, "America/New_York", "reject").status,
    ).toBe("ambiguous")

    // Picking 01:30 on Nov 1 under disambiguation="reject" enters ambiguous partial selection
    const rejectedAmbiguous = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-11-01T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        disambiguation: "reject",
        defaultTime: "01:30",
      },
    )
    expect(isDateTimeDraftPartial(rejectedAmbiguous.draft)).toBe(true)
    expect(rejectedAmbiguous.draft.resolvedDate).toBeUndefined()
    const rejectedDst = computeDateTimeDstState(
      rejectedAmbiguous.draft,
      "America/New_York",
      "reject",
    )
    expect(rejectedDst.status).toBe("ambiguous")
    expect(rejectedDst.ambiguousCandidates).toHaveLength(2)

    // Resolving via setAmbiguousOccurrence completes the rejected ambiguous partial selection
    const resolvedLater = applyDateTimeAmbiguousOccurrence(
      rejectedAmbiguous.draft,
      "later",
      { timeZone: "America/New_York" },
    )
    expect(resolvedLater).not.toBeNull()
    expect(isDateTimeDraftPartial(resolvedLater!)).toBe(false)
    expect(toUtcIso(resolvedLater!.resolvedDate)).toBe(
      "2026-11-01T06:30:00.000Z",
    )

    // Day click onto limit day clamps existing earlier wall time up to minDateTime
    const june12Morning = createDateTimeDraftFromDate(
      new Date("2026-06-12T09:00:00.000Z"),
      "UTC",
    )
    const clickedLimitDay = applyDateTimeDaySelect(
      june12Morning,
      new Date("2026-06-10T00:00:00.000Z"),
      {
        timeZone: "UTC",
        granularity: "minute",
        disambiguation: "compatible",
        minDateTime: new Date("2026-06-10T14:00:00.000Z"),
      },
    )
    expect(clickedLimitDay.changed).toBe(true)
    expect(toUtcIso(clickedLimitDay.draft.resolvedDate)).toBe(
      "2026-06-10T14:00:00.000Z",
    )

    // Disabled day click is a no-op
    const clickedDisabledDay = applyDateTimeDaySelect(
      june12Morning,
      new Date("2026-06-13T12:00:00.000Z"), // Saturday
      {
        timeZone: "UTC",
        granularity: "minute",
        disabledDates: { dayOfWeek: [0, 6] },
      },
    )
    expect(clickedDisabledDay.changed).toBe(false)

    // Preset validation across Dec 31 -> Jan 1 year rollover + bounds
    const jan1Allowed = isDateTimeAllowedForConfig(
      new Date("2027-01-01T10:00:00.000Z"),
      {
        timeZone: "UTC",
        minDateTime: new Date("2026-12-31T08:00:00.000Z"),
        maxDateTime: new Date("2027-01-05T18:00:00.000Z"),
        minTime: "09:00",
        maxTime: "17:00",
      },
    )
    expect(jan1Allowed).toBe(true)

    const jan1TooEarly = isDateTimeAllowedForConfig(
      new Date("2027-01-01T08:30:00.000Z"),
      {
        timeZone: "UTC",
        minDateTime: new Date("2026-12-31T08:00:00.000Z"),
        maxDateTime: new Date("2027-01-05T18:00:00.000Z"),
        minTime: "09:00",
        maxTime: "17:00",
      },
    )
    expect(jan1TooEarly).toBe(false)
  })

  it("enforces full W3 DST fall-back repeated-hour windows across buildDateTimeDayGrid, resolveBoundedWallDateTime, and transitions", () => {
    const nov1Ny = { year: 2026, month: 11, day: 1 }

    // 1. America/New_York 2026-11-01 [05:45Z, 06:15Z] with minuteStep=15:
    //    01:00 (06:00Z), 01:15 (06:15Z), 01:45 (05:45Z) enabled; 00:45, 01:30, 02:00 disabled
    const minTight = new Date("2026-11-01T05:45:00.000Z")
    const maxTight = new Date("2026-11-01T06:15:00.000Z")
    const tight = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: minTight,
      maxDateTime: maxTight,
    })
    expect(tight.dayFullyDisabled).toBe(false)
    expect(isTimeEnabled(tight.grid, { hour: 0, minute: 45, second: 0 })).toBe(
      false,
    )
    expect(isTimeEnabled(tight.grid, { hour: 1, minute: 0, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(tight.grid, { hour: 1, minute: 15, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(tight.grid, { hour: 1, minute: 30, second: 0 })).toBe(
      false,
    )
    expect(isTimeEnabled(tight.grid, { hour: 1, minute: 45, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(tight.grid, { hour: 2, minute: 0, second: 0 })).toBe(
      false,
    )

    // resolveBoundedWallDateTime auto-selects sole legal occurrence, rejects when neither in bounds
    const res0115 = resolveBoundedWallDateTime(
      { ...nov1Ny, hour: 1, minute: 15, second: 0, millisecond: 0 },
      {
        timeZone: "America/New_York",
        disambiguation: "compatible",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(res0115.epochMs).toBe(Date.parse("2026-11-01T06:15:00.000Z"))
    expect(res0115.occurrencePreference).toBe("later")
    expect(res0115.outOfBounds).toBe(false)

    const res0145 = resolveBoundedWallDateTime(
      { ...nov1Ny, hour: 1, minute: 45, second: 0, millisecond: 0 },
      {
        timeZone: "America/New_York",
        disambiguation: "later",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(res0145.epochMs).toBe(Date.parse("2026-11-01T05:45:00.000Z"))
    expect(res0145.occurrencePreference).toBe("earlier")

    const res0130 = resolveBoundedWallDateTime(
      { ...nov1Ny, hour: 1, minute: 30, second: 0, millisecond: 0 },
      {
        timeZone: "America/New_York",
        disambiguation: "compatible",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(res0130.epochMs).toBeUndefined()
    expect(res0130.outOfBounds).toBe(true)

    // applyDateTimeTimeEdit honors sole in-bounds occurrence and rejects out-of-bounds 01:30
    const nov1Partial = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-11-01T12:00:00.000Z"),
      { timeZone: "America/New_York", granularity: "minute" },
    ).draft
    const edited0115 = applyDateTimeTimeEdit(nov1Partial, "01:15", {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "compatible",
      minDateTime: minTight,
      maxDateTime: maxTight,
    })
    expect(toUtcIso(edited0115.resolvedDate)).toBe("2026-11-01T06:15:00.000Z")
    expect(edited0115.occurrencePreference).toBe("later")

    const edited0130 = applyDateTimeTimeEdit(edited0115, "01:30", {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "compatible",
      minDateTime: minTight,
      maxDateTime: maxTight,
    })
    expect(edited0130).toBe(edited0115)

    // disambiguation="reject" STILL auto-selects sole in-bounds fold occurrence across edit & day-select (initial + post-snap)
    const edited0115Reject = applyDateTimeTimeEdit(nov1Partial, "01:15", {
      timeZone: "America/New_York",
      granularity: "minute",
      disambiguation: "reject",
      minDateTime: minTight,
      maxDateTime: maxTight,
    })
    expect(toUtcIso(edited0115Reject.resolvedDate)).toBe(
      "2026-11-01T06:15:00.000Z",
    )
    expect(edited0115Reject.occurrencePreference).toBe("later")

    const initialDayReject = applyDateTimeDaySelect(
      EMPTY_DATETIME_DRAFT,
      new Date("2026-11-01T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        defaultTime: "01:45",
        disambiguation: "reject",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(toUtcIso(initialDayReject.draft.resolvedDate)).toBe(
      "2026-11-01T05:45:00.000Z",
    )
    expect(initialDayReject.draft.occurrencePreference).toBe("earlier")

    const snappedDayReject = applyDateTimeDaySelect(
      createDateTimeDraftFromDate(
        new Date("2026-10-31T16:00:00.000Z"),
        "America/New_York",
      ),
      new Date("2026-11-01T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        minuteStep: 15,
        disambiguation: "reject",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(snappedDayReject.draft.resolvedDate).toBeDefined()
    expect(
      isDateTimeWithinBounds(snappedDayReject.draft.resolvedDate, {
        minDateTime: minTight,
        maxDateTime: maxTight,
      }),
    ).toBe(true)

    // applyDateTimeAmbiguousOccurrence rejects out-of-bounds occurrence switch
    expect(
      applyDateTimeAmbiguousOccurrence(edited0115, "earlier", {
        timeZone: "America/New_York",
        minDateTime: minTight,
        maxDateTime: maxTight,
      }),
    ).toBeNull()

    // applyDateTimeDaySelect post-snap onto tight fall-back day selects an in-bounds occurrence
    const prevDay = createDateTimeDraftFromDate(
      new Date("2026-10-31T16:00:00.000Z"),
      "America/New_York",
    )
    const snappedDay = applyDateTimeDaySelect(
      prevDay,
      new Date("2026-11-01T12:00:00.000Z"),
      {
        timeZone: "America/New_York",
        granularity: "minute",
        minuteStep: 15,
        disambiguation: "compatible",
        minDateTime: minTight,
        maxDateTime: maxTight,
      },
    )
    expect(snappedDay.changed).toBe(true)
    expect(snappedDay.draft.resolvedDate).toBeDefined()
    expect(
      isDateTimeWithinBounds(snappedDay.draft.resolvedDate, {
        minDateTime: minTight,
        maxDateTime: maxTight,
      }),
    ).toBe(true)

    // 2. Millisecond bounds on repeated hour
    const msBounded = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "second",
      minDateTime: new Date("2026-11-01T05:45:00.001Z"),
      maxDateTime: new Date("2026-11-01T06:14:59.999Z"),
    })
    expect(
      isTimeEnabled(msBounded.grid, { hour: 1, minute: 45, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(msBounded.grid, { hour: 1, minute: 45, second: 1 }),
    ).toBe(true)
    expect(
      isTimeEnabled(msBounded.grid, { hour: 1, minute: 14, second: 59 }),
    ).toBe(true)
    expect(
      isTimeEnabled(msBounded.grid, { hour: 1, minute: 15, second: 0 }),
    ).toBe(false)

    // 3. Single-sided 1st-occurrence bound (minDateTime = 05:30Z): 01:15 enabled via 2nd occurrence
    const singleMin = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: new Date("2026-11-01T05:30:00.000Z"),
    })
    expect(
      isTimeEnabled(singleMin.grid, { hour: 0, minute: 45, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(singleMin.grid, { hour: 1, minute: 15, second: 0 }),
    ).toBe(true)

    // 4. Single-sided 2nd-occurrence bound (maxDateTime = 06:30Z): 01:45 enabled via 1st occurrence
    const singleMax = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "minute",
      minuteStep: 15,
      maxDateTime: new Date("2026-11-01T06:30:00.000Z"),
    })
    expect(
      isTimeEnabled(singleMax.grid, { hour: 1, minute: 45, second: 0 }),
    ).toBe(true)
    expect(
      isTimeEnabled(singleMax.grid, { hour: 2, minute: 0, second: 0 }),
    ).toBe(false)

    // 5. Overlapping bounds [05:15Z, 06:45Z]: 01:30 has both occurrences -> follows disambiguation
    const minOverlap = new Date("2026-11-01T05:15:00.000Z")
    const maxOverlap = new Date("2026-11-01T06:45:00.000Z")
    expect(
      resolveBoundedWallDateTime(
        { ...nov1Ny, hour: 1, minute: 30, second: 0, millisecond: 0 },
        {
          timeZone: "America/New_York",
          disambiguation: "earlier",
          minDateTime: minOverlap,
          maxDateTime: maxOverlap,
        },
      ).epochMs,
    ).toBe(Date.parse("2026-11-01T05:30:00.000Z"))
    expect(
      resolveBoundedWallDateTime(
        { ...nov1Ny, hour: 1, minute: 30, second: 0, millisecond: 0 },
        {
          timeZone: "America/New_York",
          disambiguation: "later",
          minDateTime: minOverlap,
          maxDateTime: maxOverlap,
        },
      ).epochMs,
    ).toBe(Date.parse("2026-11-01T06:30:00.000Z"))
    expect(
      resolveBoundedWallDateTime(
        { ...nov1Ny, hour: 1, minute: 30, second: 0, millisecond: 0 },
        {
          timeZone: "America/New_York",
          disambiguation: "reject",
          minDateTime: minOverlap,
          maxDateTime: maxOverlap,
        },
      ).epochMs,
    ).toBeUndefined()

    // 6. minTime/maxTime intersection on fall-back day
    const intersected = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: minTight,
      maxDateTime: maxTight,
      minTime: "01:10",
      maxTime: "01:50",
    })
    expect(
      isTimeEnabled(intersected.grid, { hour: 1, minute: 0, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(intersected.grid, { hour: 1, minute: 15, second: 0 }),
    ).toBe(true)
    expect(
      isTimeEnabled(intersected.grid, { hour: 1, minute: 30, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(intersected.grid, { hour: 1, minute: 45, second: 0 }),
    ).toBe(true)

    // 7. Inverted minDateTime > maxDateTime bounds
    const inverted = buildDateTimeDayGrid({
      ymd: nov1Ny,
      timeZone: "America/New_York",
      granularity: "minute",
      minDateTime: new Date("2026-11-01T07:00:00.000Z"),
      maxDateTime: new Date("2026-11-01T05:00:00.000Z"),
    })
    expect(inverted.dayFullyDisabled).toBe(true)
    expect(
      resolveBoundedWallDateTime(
        { ...nov1Ny, hour: 1, minute: 30, second: 0, millisecond: 0 },
        {
          timeZone: "America/New_York",
          minDateTime: new Date("2026-11-01T07:00:00.000Z"),
          maxDateTime: new Date("2026-11-01T05:00:00.000Z"),
        },
      ).outOfBounds,
    ).toBe(true)

    // 8. Australia/Lord_Howe +30m partial-hour fold (2026-04-05, 01:30..02:00 repeated around 15:00Z)
    const lhFold = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 4, day: 5 },
      timeZone: "Australia/Lord_Howe",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: new Date("2026-04-04T14:45:00.000Z"), // 01:45 +11:00
      maxDateTime: new Date("2026-04-04T15:00:00.000Z"), // 01:30 +10:30
    })
    expect(lhFold.dayFullyDisabled).toBe(false)
    expect(isTimeEnabled(lhFold.grid, { hour: 1, minute: 15, second: 0 })).toBe(
      false,
    )
    expect(isTimeEnabled(lhFold.grid, { hour: 1, minute: 30, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(lhFold.grid, { hour: 1, minute: 45, second: 0 })).toBe(
      true,
    )
    expect(isTimeEnabled(lhFold.grid, { hour: 2, minute: 0, second: 0 })).toBe(
      false,
    )

    // 9. America/Havana 00:00 fold (2026-11-01, 00:00..01:00 repeated around 05:00Z)
    const havanaFold = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 11, day: 1 },
      timeZone: "America/Havana",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: new Date("2026-11-01T04:45:00.000Z"), // 00:45 -04:00
      maxDateTime: new Date("2026-11-01T05:15:00.000Z"), // 00:15 -05:00
    })
    expect(havanaFold.dayFullyDisabled).toBe(false)
    expect(
      isTimeEnabled(havanaFold.grid, { hour: 0, minute: 0, second: 0 }),
    ).toBe(true)
    expect(
      isTimeEnabled(havanaFold.grid, { hour: 0, minute: 15, second: 0 }),
    ).toBe(true)
    expect(
      isTimeEnabled(havanaFold.grid, { hour: 0, minute: 30, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(havanaFold.grid, { hour: 0, minute: 45, second: 0 }),
    ).toBe(true)

    // 10. America/Santiago 23:00 fold with cross-midnight bounds (2026-04-04 -> 2026-04-05)
    const santiagoFold = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 4, day: 4 },
      timeZone: "America/Santiago",
      granularity: "minute",
      minuteStep: 15,
      minDateTime: new Date("2026-04-05T03:15:00.000Z"), // 2026-04-04 23:15 -04:00 (2nd)
      maxDateTime: new Date("2026-04-05T04:30:00.000Z"), // 2026-04-05 00:30 -04:00
    })
    expect(santiagoFold.dayFullyDisabled).toBe(false)
    expect(
      isTimeEnabled(santiagoFold.grid, { hour: 23, minute: 0, second: 0 }),
    ).toBe(false)
    expect(
      isTimeEnabled(santiagoFold.grid, { hour: 23, minute: 15, second: 0 }),
    ).toBe(true)
    expect(
      isTimeEnabled(santiagoFold.grid, { hour: 23, minute: 45, second: 0 }),
    ).toBe(true)
  })

  it("handles open-bound disabledDates ({ from: undefined, to: day } and { from: day, to: undefined }) identically to react-day-picker across matcher, serialization, and presets", () => {
    const targetDay = new Date("2026-06-15T12:00:00.000Z")
    const prevDay = new Date("2026-06-14T12:00:00.000Z")
    const nextDay = new Date("2026-06-16T12:00:00.000Z")

    const toOnlyMatcher = { from: undefined, to: targetDay }
    const fromOnlyMatcher = { from: targetDay, to: undefined }

    expect(isDateDisabledByMatcher(targetDay, toOnlyMatcher, "UTC")).toBe(true)
    expect(isDateDisabledByMatcher(prevDay, toOnlyMatcher, "UTC")).toBe(false)
    expect(isDateDisabledByMatcher(nextDay, toOnlyMatcher, "UTC")).toBe(false)

    expect(isDateDisabledByMatcher(targetDay, fromOnlyMatcher, "UTC")).toBe(
      true,
    )
    expect(isDateDisabledByMatcher(prevDay, fromOnlyMatcher, "UTC")).toBe(false)
    expect(isDateDisabledByMatcher(nextDay, fromOnlyMatcher, "UTC")).toBe(false)

    // Matcher signature serialization must preserve `"from" in matcher` for `{ from: undefined, to: day }`
    const encoded = serializeMatcherSignature(toOnlyMatcher)
    expect(encoded).not.toBeNull()
    const decoded = deserializeMatcherSignature(encoded!) as Record<
      string,
      unknown
    >
    expect("from" in decoded).toBe(true)
    expect(decoded.from).toBeUndefined()
    expect(decoded.to).toBeInstanceOf(Date)
    expect(isDateDisabledByMatcher(targetDay, decoded as never, "UTC")).toBe(
      true,
    )

    // Preset validation respects both open-bound matchers identically
    expect(
      isDateTimeAllowedForConfig(targetDay, {
        timeZone: "UTC",
        disabledDates: toOnlyMatcher,
      }),
    ).toBe(false)
    expect(
      isDateTimeAllowedForConfig(prevDay, {
        timeZone: "UTC",
        disabledDates: toOnlyMatcher,
      }),
    ).toBe(true)
    expect(
      isDateTimeAllowedForConfig(targetDay, {
        timeZone: "UTC",
        disabledDates: fromOnlyMatcher,
      }),
    ).toBe(false)
    expect(
      isDateTimeAllowedForConfig(nextDay, {
        timeZone: "UTC",
        disabledDates: fromOnlyMatcher,
      }),
    ).toBe(true)
  })

  it("treats object matchers with identical keys in different insertion order as structurally equal", () => {
    const d1 = new Date("2026-06-10T12:00:00.000Z")
    const d2 = new Date("2026-06-20T12:00:00.000Z")
    const d1Clone = new Date(d1.getTime())
    const d2Clone = new Date(d2.getTime())

    expect(
      areMatchersStructurallyEqual(
        { before: d1, after: d2 },
        { after: d2Clone, before: d1Clone },
      ),
    ).toBe(true)
    expect(
      areMatchersStructurallyEqual(
        [{ from: d1, to: d2 }],
        [{ to: d2Clone, from: d1Clone }],
      ),
    ).toBe(true)
    expect(
      areMatchersStructurallyEqual(
        { before: d1, after: undefined },
        { before: d1, extra: undefined },
      ),
    ).toBe(false)
    expect(
      areMatchersStructurallyEqual(
        { before: d1, after: d2 },
        { before: d1, after: new Date("2026-06-21T12:00:00.000Z") },
      ),
    ).toBe(false)
  })

  it("resolves Now candidates strictly within minDateTime/maxDateTime, disabledDates, minTime/maxTime, and isTimeDisabled", () => {
    const currentInstant = new Date("2026-07-15T14:07:32.000Z")

    const validNow = resolveDateTimeNowCandidate(currentInstant, {
      timeZone: "UTC",
      minuteStep: 15,
      minDateTime: new Date("2026-07-15T10:00:00.000Z"),
      maxDateTime: new Date("2026-07-15T18:00:00.000Z"),
    })
    expect(toUtcIso(validNow?.resolvedDate)).toBe("2026-07-15T14:00:00.000Z")

    // Before minDateTime (same day and future day)
    expect(
      resolveDateTimeNowCandidate(currentInstant, {
        timeZone: "UTC",
        minuteStep: 15,
        minDateTime: new Date("2026-07-15T15:00:00.000Z"),
      }),
    ).toBeNull()
    expect(
      resolveDateTimeNowCandidate(currentInstant, {
        timeZone: "UTC",
        minuteStep: 15,
        minDateTime: new Date("2026-07-16T00:00:00.000Z"),
      }),
    ).toBeNull()

    // After maxDateTime
    expect(
      resolveDateTimeNowCandidate(currentInstant, {
        timeZone: "UTC",
        minuteStep: 15,
        maxDateTime: new Date("2026-07-15T14:00:00.000Z"),
      }),
    ).toBeNull()

    // Disabled by disabledDates
    expect(
      resolveDateTimeNowCandidate(currentInstant, {
        timeZone: "UTC",
        minuteStep: 15,
        disabledDates: new Date("2026-07-15T00:00:00.000Z"),
      }),
    ).toBeNull()

    // Disabled by isTimeDisabled
    expect(
      resolveDateTimeNowCandidate(currentInstant, {
        timeZone: "UTC",
        minuteStep: 15,
        isTimeDisabled: (parts) => parts.hour === 14,
      }),
    ).toBeNull()
  })

  it("steps wall time cleanly across spring-forward DST gaps under dstDisambiguation=reject", () => {
    const gapYmd = { year: 2026, month: 3, day: 8 }
    const { grid } = buildDateTimeDayGrid({
      ymd: gapYmd,
      timeZone: "America/New_York",
      granularity: "minute",
      minuteStep: 15,
    })

    const forward = stepDateTimeWallTime(
      grid,
      { hour: 1, minute: 45, second: 0 },
      1,
      {
        ymd: gapYmd,
        timeZone: "America/New_York",
        disambiguation: "reject",
      },
    )
    expect(forward).toEqual({ hour: 3, minute: 0, second: 0 })

    const backward = stepDateTimeWallTime(
      grid,
      { hour: 3, minute: 0, second: 0 },
      -1,
      {
        ymd: gapYmd,
        timeZone: "America/New_York",
        disambiguation: "reject",
      },
    )
    expect(backward).toEqual({ hour: 1, minute: 45, second: 0 })
  })
})

describe("DateTimePickerRootBase hardening — docs, month, bounds, zone, intent, clock", () => {
  it("neon:F9 — documents minTime > maxTime as an empty daily window (not an Overnight Window) while preserving intentional dayFullyDisabled semantics", () => {
    const rootSource = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "registry/shadcn/ui/pickers/datetime/date-time-picker-base-root.tsx",
      ),
      "utf8",
    )
    expect(rootSource).not.toContain(
      "minTime > maxTime` defines an **Overnight Window**",
    )
    expect(rootSource).toContain("empty daily window")

    // Intentional astra:F4 runtime semantics remain preserved
    const inverted = buildDateTimeDayGrid({
      ymd: { year: 2026, month: 6, day: 15 },
      timeZone: "UTC",
      minTime: "22:00",
      maxTime: "06:00",
    })
    expect(inverted.dayFullyDisabled).toBe(true)
    expect(inverted.grid.isOvernight).toBe(false)
  })
})
