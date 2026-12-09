import { execFile } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import vm from "node:vm"
import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { TZDate } from "react-day-picker"
import ts from "typescript"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  FULL_DATE_FORMAT_OPTIONS,
  MAX_FORMATTER_CACHE_SIZE,
  formatDateValue,
  getCachedDateTimeFormat,
  getTodayInTimeZone,
  normalizeValidDate,
  resolveCivilDateInTimeZone,
  startOfMonthInTimeZone,
} from "@/lib/calendar-date-helpers"
import {
  formatDateFormValue,
  formatDateRangeValue,
  resolveDatePresetMonth,
  resolveDateRangePresetMonth,
} from "@/lib/date-picker-helpers"
import { areDatesEqual } from "@/lib/selection-commit-core"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

const execFileAsync = promisify(execFile)
const nodeRequire = createRequire(import.meta.url)

afterEach(() => {
  vi.restoreAllMocks()
})

describe("calendar-date-helpers", () => {
  it("exports FULL_DATE_FORMAT_OPTIONS and bounded MAX_FORMATTER_CACHE_SIZE = 64", () => {
    expect(FULL_DATE_FORMAT_OPTIONS).toEqual({ dateStyle: "full" })
    expect(Object.isFrozen(FULL_DATE_FORMAT_OPTIONS)).toBe(true)
    expect(MAX_FORMATTER_CACHE_SIZE).toBe(64)
  })

  it("evicts oldest cached Intl.DateTimeFormat entries beyond MAX_FORMATTER_CACHE_SIZE", () => {
    const first = getCachedDateTimeFormat("en-US", "UTC", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
    expect(
      getCachedDateTimeFormat("en-US", "UTC", {
        year: "numeric",
        month: "numeric",
        day: "numeric",
      }),
    ).toBe(first)

    for (let i = 0; i < MAX_FORMATTER_CACHE_SIZE + 4; i += 1) {
      const hourOffset = String(Math.floor(i / 6)).padStart(2, "0")
      const minuteOffset = String((i % 6) * 10).padStart(2, "0")
      getCachedDateTimeFormat("en-US", `+${hourOffset}:${minuteOffset}`, {
        dateStyle: "short",
      })
    }

    const recreated = getCachedDateTimeFormat("en-US", "UTC", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    })
    expect(recreated).not.toBe(first)
  })

  it("refreshes hit entries in DATE_TIME_FORMAT_CACHE (true LRU eviction) while preserving capacity", () => {
    const first = getCachedDateTimeFormat("en-US", "UTC", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
    const second = getCachedDateTimeFormat("en-US", "UTC", {
      year: "2-digit",
      month: "2-digit",
      day: "2-digit",
    })

    // Fill the remaining capacity minus the two entries above so `first` is oldest and `second` is second-oldest.
    for (let i = 0; i < MAX_FORMATTER_CACHE_SIZE - 2; i += 1) {
      const hourOffset = String(Math.floor(i / 6)).padStart(2, "0")
      const minuteOffset = String((i % 6) * 10).padStart(2, "0")
      getCachedDateTimeFormat("de-DE", `+${hourOffset}:${minuteOffset}`, {
        dateStyle: "short",
      })
    }

    // Touch `first` so it becomes most-recently-used and `second` becomes least-recently-used.
    expect(
      getCachedDateTimeFormat("en-US", "UTC", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
    ).toBe(first)

    // Inserting one more unique entry must evict `second`, NOT the recently refreshed `first`.
    getCachedDateTimeFormat("fr-FR", "UTC", { dateStyle: "long" })

    expect(
      getCachedDateTimeFormat("en-US", "UTC", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
    ).toBe(first)
    expect(
      getCachedDateTimeFormat("en-US", "UTC", {
        year: "2-digit",
        month: "2-digit",
        day: "2-digit",
      }),
    ).not.toBe(second)
  })

  it("does not return a stale formatter when caller mutates formatOptions in place (S6)", () => {
    const sample = new Date("2026-07-15T12:00:00.000Z")
    const opts: Intl.DateTimeFormatOptions = {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }

    const numericFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(numericFmt.format(sample)).toBe("7/15/2026")

    // In-place value mutation
    opts.month = "long"
    const longMonthFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(longMonthFmt).not.toBe(numericFmt)
    expect(longMonthFmt.format(sample)).toBe("July 15, 2026")

    // In-place key addition
    opts.weekday = "short"
    const withWeekdayFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(withWeekdayFmt).not.toBe(longMonthFmt)
    expect(withWeekdayFmt.format(sample)).toBe("Wed, July 15, 2026")

    // In-place key deletion
    delete opts.weekday
    const withoutWeekdayFmt = getCachedDateTimeFormat("en-US", "UTC", opts)
    expect(withoutWeekdayFmt).toBe(longMonthFmt)
    expect(withoutWeekdayFmt.format(sample)).toBe("July 15, 2026")
  })

  it("guards invalid Date and invalid timeZone inputs in formatDateValue and formatDateRangeValue without throwing RangeError", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const invalid = new Date(Number.NaN)
    const valid = new Date("2026-07-15T23:30:00.000Z")

    expect(formatDateValue(invalid, { locale: "en-US", timeZone: "UTC" })).toBe(
      "",
    )
    expect(
      formatDateValue(valid, {
        locale: "en-US",
        timeZone: "Invalid/CalendarDateHelpersZone",
      }),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(valid),
    )
    expect(
      formatDateValue(valid, {
        locale: "en-US",
        formatOptions: { dateStyle: "short", timeZone: "UTC+99" },
      }),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "short" }).format(valid),
    )

    expect(
      formatDateRangeValue(
        { from: invalid, to: valid },
        { locale: "en-US", timeZone: "UTC" },
      ),
    ).toBe("")
    expect(
      formatDateRangeValue(
        { from: valid, to: invalid },
        { locale: "en-US", timeZone: "UTC" },
      ),
    ).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(valid),
    )
    expect(
      formatDateRangeValue(
        { from: valid, to: new Date("2026-07-20T23:30:00.000Z") },
        { locale: "en-US", timeZone: "-00:47" },
      ),
    ).toBe(
      new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).formatRange(
        valid,
        new Date("2026-07-20T23:30:00.000Z"),
      ),
    )
    expect(warnSpy).toHaveBeenCalled()
  })

  it("guards invalid referenceDate and invalid timeZone in getTodayInTimeZone", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})

    const fromInvalidRef = getTodayInTimeZone(
      "Asia/Tokyo",
      new Date(Number.NaN),
    )
    expect(Number.isFinite(fromInvalidRef.getTime())).toBe(true)
    expect(fromInvalidRef).toBeInstanceOf(TZDate)
    expect((fromInvalidRef as TZDate).timeZone).toBe("Asia/Tokyo")

    const fromInvalidTz = getTodayInTimeZone(
      "UTC+2",
      new Date("2026-07-15T12:00:00.000Z"),
    )
    expect(Number.isFinite(fromInvalidTz.getTime())).toBe(true)
    expect(fromInvalidTz.getHours()).toBe(0)
  })

  it("re-zones UTC instants in resolvedTimeZone before startOfMonth across startOfMonthInTimeZone and preset month helpers", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {})

    // 2026-12-01T00:00:00.000Z is Dec 1 09:00 in Asia/Tokyo and Nov 30 19:00 in America/New_York
    const boundaryInstant = new Date("2026-12-01T00:00:00.000Z")

    const tokyoMonth = startOfMonthInTimeZone(boundaryInstant, "Asia/Tokyo")
    expect(tokyoMonth).toBeInstanceOf(TZDate)
    expect((tokyoMonth as TZDate).timeZone).toBe("Asia/Tokyo")
    expect(tokyoMonth?.getFullYear()).toBe(2026)
    expect(tokyoMonth?.getMonth()).toBe(11)
    expect(tokyoMonth?.getDate()).toBe(1)

    const nyMonth = startOfMonthInTimeZone(boundaryInstant, "America/New_York")
    expect(nyMonth).toBeInstanceOf(TZDate)
    expect((nyMonth as TZDate).timeZone).toBe("America/New_York")
    expect(nyMonth?.getFullYear()).toBe(2026)
    expect(nyMonth?.getMonth()).toBe(10)
    expect(nyMonth?.getDate()).toBe(1)

    expect(
      startOfMonthInTimeZone(new Date(Number.NaN), "Asia/Tokyo"),
    ).toBeUndefined()

    const singlePresetTokyo = resolveDatePresetMonth(boundaryInstant, {
      timeZone: "Asia/Tokyo",
    })
    expect(singlePresetTokyo).toBeInstanceOf(TZDate)
    expect(singlePresetTokyo?.getMonth()).toBe(11)

    const singlePresetNy = resolveDatePresetMonth(boundaryInstant, {
      timeZone: "America/New_York",
    })
    expect(singlePresetNy).toBeInstanceOf(TZDate)
    expect(singlePresetNy?.getMonth()).toBe(10)

    expect(
      resolveDatePresetMonth(new Date(Number.NaN), { timeZone: "Asia/Tokyo" }),
    ).toBeUndefined()

    // Retroactive same-month range in Asia/Tokyo (Dec 1 -> Dec 5) aligns to [Nov, Dec] when numberOfMonths=2
    const rangePresetTokyo = resolveDateRangePresetMonth(
      {
        from: new Date("2026-12-01T00:00:00.000Z"),
        to: new Date("2026-12-05T00:00:00.000Z"),
      },
      {
        numberOfMonths: 2,
        today: new Date("2026-12-10T00:00:00.000Z"),
        timeZone: "Asia/Tokyo",
      },
    )
    expect(rangePresetTokyo).toBeInstanceOf(TZDate)
    expect(rangePresetTokyo?.getMonth()).toBe(10)

    expect(
      resolveDateRangePresetMonth(
        {
          from: new Date(Number.NaN),
          to: new Date("2026-12-05T00:00:00.000Z"),
        },
        { numberOfMonths: 2, timeZone: "Asia/Tokyo" },
      ),
    ).toBeUndefined()
  })

  it("preserves SelectionCommitCore.areDatesEqual(new Date(NaN), new Date(NaN)) === true untouched", () => {
    expect(areDatesEqual(new Date(Number.NaN), new Date(Number.NaN))).toBe(true)
    expect(areDatesEqual(new Date(Number.NaN), undefined)).toBe(false)
    expect(areDatesEqual(undefined, new Date(Number.NaN))).toBe(false)
  })

  it("never collides omitted formatOptions (default dateStyle: medium) with explicit {} in either call order or during SSR", () => {
    const sample = new Date("2026-07-15T12:00:00.000Z")
    const expectedMedium = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(sample)
    const expectedEmpty = new Intl.DateTimeFormat("en-US", {
      timeZone: "UTC",
    }).format(sample)

    expect(expectedMedium).not.toBe(expectedEmpty)

    // Order A: omitted (undefined) first, then explicit {}
    const omittedFirst = getCachedDateTimeFormat("en-US", "+01:00")
    const emptySecond = getCachedDateTimeFormat("en-US", "+01:00", {})
    expect(omittedFirst).not.toBe(emptySecond)
    expect(omittedFirst.format(sample)).toBe(expectedMedium)
    expect(emptySecond.format(sample)).toBe(expectedEmpty)

    // Order B: explicit {} first, then omitted (undefined)
    const emptyFirst = getCachedDateTimeFormat("en-US", "+02:00", {})
    const omittedSecond = getCachedDateTimeFormat("en-US", "+02:00")
    expect(emptyFirst).not.toBe(omittedSecond)
    expect(emptyFirst.format(sample)).toBe(expectedEmpty)
    expect(omittedSecond.format(sample)).toBe(expectedMedium)

    // SSR determinism for both omitted and explicit {}
    const html = renderToString(
      createElement(
        "div",
        null,
        createElement(
          "span",
          { "data-mode": "omitted" },
          formatDateValue(sample, { locale: "en-US", timeZone: "+03:00" }),
        ),
        createElement(
          "span",
          { "data-mode": "empty" },
          formatDateValue(sample, {
            locale: "en-US",
            timeZone: "+03:00",
            formatOptions: {},
          }),
        ),
      ),
    )
    expect(html).toContain(`data-mode="omitted">${expectedMedium}</span>`)
    expect(html).toContain(`data-mode="empty">${expectedEmpty}</span>`)
  })

  it("trims locale tags, isolates invalid locale fallback from invalid formatOptions, warns once, and caches under the original key", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const sample = new Date("2026-07-15T12:00:00.000Z")

    // Leading/trailing whitespace around valid locale trims cleanly without warning
    const expectedFr = new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(sample)
    expect(
      formatDateValue(sample, { locale: "  fr-FR  ", timeZone: "UTC" }),
    ).toBe(expectedFr)
    expect(
      formatDateValue(sample, {
        locale: { code: "  fr-FR  " },
        timeZone: "UTC",
      }),
    ).toBe(expectedFr)
    expect(warnSpy).not.toHaveBeenCalled()

    // Whitespace-only locale falls back safely without RangeError
    const expectedHost = new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(sample)
    expect(formatDateValue(sample, { locale: "   ", timeZone: "UTC" })).toBe(
      expectedHost,
    )
    expect(
      formatDateValue(sample, { locale: { code: "   " }, timeZone: "UTC" }),
    ).toBe(expectedHost)

    warnSpy.mockClear()

    // Malformed locale emits a single deduplicated dev warning and caches fallback under original key
    const malformed1 = getCachedDateTimeFormat("fr_FR_test1", "UTC", {
      month: "long",
      day: "numeric",
    })
    const malformed2 = getCachedDateTimeFormat("fr_FR_test1", "UTC", {
      month: "long",
      day: "numeric",
    })
    expect(malformed2).toBe(malformed1)
    expect(malformed1.format(sample)).toBe(
      new Intl.DateTimeFormat(undefined, {
        month: "long",
        day: "numeric",
        timeZone: "UTC",
      }).format(sample),
    )
    expect(warnSpy).toHaveBeenCalledTimes(1)

    warnSpy.mockClear()

    // Invalid locale + invalid formatOptions must NOT throw a second RangeError or TypeError
    const invalidBoth1 = getCachedDateTimeFormat("bad_locale_combo", "UTC", {
      dateStyle: "bogus" as never,
    })
    const invalidBoth2 = getCachedDateTimeFormat("bad_locale_combo", "UTC", {
      dateStyle: "bogus" as never,
    })
    expect(invalidBoth2).toBe(invalidBoth1)
    expect(invalidBoth1.format(sample)).toBe(expectedHost)
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Invalid locale + conflicting dateStyle/year (TypeError in Intl) also falls back cleanly during SSR
    const ssrHtml = renderToString(
      createElement(
        "span",
        null,
        formatDateValue(sample, {
          locale: "bad_locale_ssr",
          timeZone: "UTC",
          formatOptions: { dateStyle: "medium", year: "numeric" },
        }),
      ),
    )
    expect(ssrHtml).toContain(expectedHost)
  })

  it(
    "produces host-TZ-independent getTodayInTimeZone and startOfMonthInTimeZone wall dates across TZ=Australia/Lord_Howe, TZ=America/New_York, and TZ=UTC",
    { timeout: 20_000 },
    async () => {
      const hostTimeZones = [
        "UTC",
        "America/New_York",
        "Australia/Lord_Howe",
      ] as const
      const cases = [
        {
          label: "America/Santiago DST spring-forward 2026-09-06",
          timeZone: "America/Santiago",
          instant: "2026-09-06T12:00:00.000Z",
          expectedTodayYmd: [2026, 9, 6],
          expectedMonthYmd: [2026, 9, 1],
        },
        {
          label: "America/Santiago fall-back + Lord Howe DST day 2026-04-05",
          timeZone: "America/Santiago",
          instant: "2026-04-05T12:00:00.000Z",
          expectedTodayYmd: [2026, 4, 5],
          expectedMonthYmd: [2026, 4, 1],
        },
        {
          label: "America/Santiago fall-back 2026-04-04",
          timeZone: "America/Santiago",
          instant: "2026-04-04T18:00:00.000Z",
          expectedTodayYmd: [2026, 4, 4],
          expectedMonthYmd: [2026, 4, 1],
        },
        {
          label: "America/Santiago standard day 2026-10-15",
          timeZone: "America/Santiago",
          instant: "2026-10-15T15:00:00.000Z",
          expectedTodayYmd: [2026, 10, 15],
          expectedMonthYmd: [2026, 10, 1],
        },
        {
          label: "America/Havana midnight spring-forward 2027-03-14",
          timeZone: "America/Havana",
          instant: "2027-03-14T12:00:00.000Z",
          expectedTodayYmd: [2027, 3, 14],
          expectedMonthYmd: [2027, 3, 1],
        },
        {
          label: "America/New_York UTC month boundary 2026-12-01T00:00:00Z",
          timeZone: "America/New_York",
          instant: "2026-12-01T00:00:00.000Z",
          expectedTodayYmd: [2026, 11, 30],
          expectedMonthYmd: [2026, 11, 1],
        },
        {
          label: "Asia/Tokyo UTC month boundary 2026-12-01T00:00:00Z",
          timeZone: "Asia/Tokyo",
          instant: "2026-12-01T00:00:00.000Z",
          expectedTodayYmd: [2026, 12, 1],
          expectedMonthYmd: [2026, 12, 1],
        },
      ] as const

      const tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shadcn-calendar-date-tz-matrix-"),
      )
      try {
        const runtimeSourcePath = path.join(
          ROOT_DIR,
          "registry/core/lib/runtime/runtime-primitives.ts",
        )
        const dstDistPath = path.join(ROOT_DIR, "packages/time/dist/dst.js")
        const calSourcePath = path.join(
          ROOT_DIR,
          "registry/core/lib/pickers/calendar-date-helpers.ts",
        )

        const runtimeOut = path.join(tmpDir, "runtime-primitives.mjs")
        const calOut = path.join(tmpDir, "calendar-date-helpers.mjs")

        const transpileToEsm = (srcPath: string) =>
          ts.transpileModule(fs.readFileSync(srcPath, "utf8"), {
            fileName: srcPath,
            compilerOptions: {
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
            },
          }).outputText

        fs.writeFileSync(runtimeOut, transpileToEsm(runtimeSourcePath), "utf8")

        const resolveSpecUrl = (spec: string) => {
          if (spec === "@/lib/runtime-primitives") {
            return pathToFileURL(runtimeOut).href
          }
          if (spec === "@systheme/time/dst") {
            return pathToFileURL(dstDistPath).href
          }
          const resolved = nodeRequire.resolve(spec, { paths: [ROOT_DIR] })
          return pathToFileURL(resolved).href
        }

        const calJs = transpileToEsm(calSourcePath).replace(
          /from\s+["']([^"']+)["']/g,
          (_match, spec: string) =>
            `from ${JSON.stringify(resolveSpecUrl(spec))}`,
        )
        fs.writeFileSync(calOut, calJs, "utf8")

        const runnerPath = path.join(tmpDir, "runner.mjs")
        const runnerCode = `
import { getTodayInTimeZone, startOfMonthInTimeZone } from ${JSON.stringify(pathToFileURL(calOut).href)};
import { getWallDateTimeParts } from ${JSON.stringify(pathToFileURL(dstDistPath).href)};

const cases = ${JSON.stringify(cases)};
const results = cases.map((c) => {
  const ref = new Date(c.instant);
  const today = getTodayInTimeZone(c.timeZone, ref);
  const monthStart = startOfMonthInTimeZone(ref, c.timeZone);
  const todayParts = getWallDateTimeParts(today, c.timeZone);
  const monthParts = getWallDateTimeParts(monthStart, c.timeZone);
  return {
    label: c.label,
    todayEpochMs: today.getTime(),
    todayYmd: [todayParts.year, todayParts.month, todayParts.day],
    todayTz: today.timeZone ?? null,
    monthEpochMs: monthStart.getTime(),
    monthYmd: [monthParts.year, monthParts.month, monthParts.day],
    monthTz: monthStart.timeZone ?? null,
  };
});
const hostTimeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
process.stdout.write(JSON.stringify({ hostTimeZone, results }));
`
        fs.writeFileSync(runnerPath, runnerCode, "utf8")

        const outputs = await Promise.all(
          hostTimeZones.map(async (hostTz) => {
            const { stdout } = await execFileAsync(
              process.execPath,
              [runnerPath],
              { env: { ...process.env, TZ: hostTz } },
            )
            return {
              hostTz,
              data: JSON.parse(stdout) as {
                readonly hostTimeZone: string
                readonly results: ReadonlyArray<{
                  readonly label: string
                  readonly todayEpochMs: number
                  readonly todayYmd: readonly [number, number, number]
                  readonly todayTz: string | null
                  readonly monthEpochMs: number
                  readonly monthYmd: readonly [number, number, number]
                  readonly monthTz: string | null
                }>
              },
            }
          }),
        )

        for (const { hostTz, data } of outputs) {
          if (hostTz === "UTC") {
            expect(["UTC", "Etc/UTC"]).toContain(data.hostTimeZone)
          } else {
            expect(data.hostTimeZone).toBe(hostTz)
          }
        }

        const baseline = outputs[0]!.data.results
        for (const { hostTz, data } of outputs.slice(1)) {
          expect(
            data.results,
            `Host TZ=${hostTz} diverged from TZ=UTC baseline`,
          ).toEqual(baseline)
        }

        for (let i = 0; i < cases.length; i += 1) {
          const spec = cases[i]!
          const actual = baseline[i]!
          expect(actual.todayYmd, `${spec.label} todayYmd`).toEqual(
            spec.expectedTodayYmd,
          )
          expect(actual.monthYmd, `${spec.label} monthYmd`).toEqual(
            spec.expectedMonthYmd,
          )
          expect(actual.todayTz).toBe(spec.timeZone)
          expect(actual.monthTz).toBe(spec.timeZone)
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    },
  )

  it(
    "exports resolveCivilDateInTimeZone and keeps resolveDateRangePresetMonth host-TZ-deterministic across DST folds, spring-forward midnights, and year rollovers without direct date-fns",
    { timeout: 20_000 },
    async () => {
      // Direct resolveCivilDateInTimeZone contract
      const havanaFold = resolveCivilDateInTimeZone(
        2026,
        11,
        1,
        "America/Havana",
      )
      expect(havanaFold).toBeInstanceOf(TZDate)
      expect((havanaFold as TZDate).timeZone).toBe("America/Havana")
      expect(havanaFold.toISOString()).toBe("2026-11-01T00:00:00.000-04:00")
      expect(havanaFold.getTime()).toBe(Date.parse("2026-11-01T04:00:00.000Z"))

      // Year rollover on retroactive January range (2026-01 -> 2025-12)
      const janRollover = resolveDateRangePresetMonth(
        {
          from: new Date("2026-01-05T12:00:00.000Z"),
          to: new Date("2026-01-15T12:00:00.000Z"),
        },
        {
          numberOfMonths: 2,
          today: new Date("2026-01-20T12:00:00.000Z"),
          timeZone: "UTC",
        },
      )
      expect(janRollover?.getTime()).toBe(
        Date.parse("2025-12-01T00:00:00.000Z"),
      )

      // America/Asuncion midnight spring-forward (2023-10-01 00:00 -> 01:00):
      // stepping back one month must land on 2023-09-01 00:00 (zero 01:00 drift)
      const asuncionPrev = resolveDateRangePresetMonth(
        {
          from: new Date("2023-10-05T12:00:00.000Z"),
          to: new Date("2023-10-15T12:00:00.000Z"),
        },
        {
          numberOfMonths: 2,
          today: new Date("2023-10-15T12:00:00.000Z"),
          timeZone: "America/Asuncion",
        },
      )
      expect(asuncionPrev).toBeInstanceOf(TZDate)
      expect(asuncionPrev?.getHours()).toBe(0)
      expect(asuncionPrev?.getFullYear()).toBe(2023)
      expect(asuncionPrev?.getMonth()).toBe(8)
      expect(asuncionPrev?.getDate()).toBe(1)

      // Zero direct date-fns imports in date-picker-helpers.ts & date-picker-base.manifest.json
      const helpersSource = fs.readFileSync(
        path.join(ROOT_DIR, "registry/core/lib/date-picker-helpers.ts"),
        "utf8",
      )
      expect(helpersSource).not.toMatch(/from\s+["']date-fns/)
      const datePickerBaseManifest = JSON.parse(
        fs.readFileSync(
          path.join(
            ROOT_DIR,
            "registry/shadcn/ui/pickers/date/date-picker-base.manifest.json",
          ),
          "utf8",
        ),
      ) as { readonly dependencies?: readonly string[] }
      expect(
        (datePickerBaseManifest.dependencies ?? []).some((dep) =>
          dep.startsWith("date-fns"),
        ),
      ).toBe(false)

      // Subprocess host-TZ matrix: America/Havana fall-back fold 2026-11-01 across UTC, LA, Lord Howe
      const hostTimeZones = [
        "UTC",
        "America/Los_Angeles",
        "Australia/Lord_Howe",
      ] as const
      const tmpDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "shadcn-date-range-preset-tz-"),
      )
      try {
        const runtimeSourcePath = path.join(
          ROOT_DIR,
          "registry/core/lib/runtime/runtime-primitives.ts",
        )
        const dstDistPath = path.join(ROOT_DIR, "packages/time/dist/dst.js")
        const calSourcePath = path.join(
          ROOT_DIR,
          "registry/core/lib/pickers/calendar-date-helpers.ts",
        )
        const dpSourcePath = path.join(
          ROOT_DIR,
          "registry/core/lib/date-picker-helpers.ts",
        )

        const runtimeOut = path.join(tmpDir, "runtime-primitives.mjs")
        const calOut = path.join(tmpDir, "calendar-date-helpers.mjs")
        const dpOut = path.join(tmpDir, "date-picker-helpers.mjs")

        const transpileToEsm = (srcPath: string) =>
          ts.transpileModule(fs.readFileSync(srcPath, "utf8"), {
            fileName: srcPath,
            compilerOptions: {
              module: ts.ModuleKind.ESNext,
              target: ts.ScriptTarget.ES2022,
            },
          }).outputText

        const resolveSpecUrl = (spec: string) => {
          if (spec === "@/lib/runtime-primitives") {
            return pathToFileURL(runtimeOut).href
          }
          if (spec === "@systheme/time/dst") {
            return pathToFileURL(dstDistPath).href
          }
          if (spec === "@/lib/calendar-date-helpers") {
            return pathToFileURL(calOut).href
          }
          const resolved = nodeRequire.resolve(spec, { paths: [ROOT_DIR] })
          return pathToFileURL(resolved).href
        }
        const rewriteImports = (code: string) =>
          code.replace(
            /from\s+["']([^"']+)["']/g,
            (_match, spec: string) =>
              `from ${JSON.stringify(resolveSpecUrl(spec))}`,
          )

        fs.writeFileSync(runtimeOut, transpileToEsm(runtimeSourcePath), "utf8")
        fs.writeFileSync(
          calOut,
          rewriteImports(transpileToEsm(calSourcePath)),
          "utf8",
        )
        fs.writeFileSync(
          dpOut,
          rewriteImports(transpileToEsm(dpSourcePath)),
          "utf8",
        )

        const runnerPath = path.join(tmpDir, "runner.mjs")
        fs.writeFileSync(
          runnerPath,
          `
import { resolveDateRangePresetMonth } from ${JSON.stringify(pathToFileURL(dpOut).href)};
const singleMonthFold = resolveDateRangePresetMonth(
  { from: new Date("2026-11-15T12:00:00.000Z"), to: new Date("2026-11-20T12:00:00.000Z") },
  { numberOfMonths: 1, today: new Date("2026-11-20T12:00:00.000Z"), timeZone: "America/Havana" },
);
const retroactiveFold = resolveDateRangePresetMonth(
  { from: new Date("2026-12-01T12:00:00.000Z"), to: new Date("2026-12-15T12:00:00.000Z") },
  { numberOfMonths: 2, today: new Date("2026-12-15T12:00:00.000Z"), timeZone: "America/Havana" },
);
process.stdout.write(JSON.stringify({
  singleMonthEpoch: singleMonthFold?.getTime() ?? null,
  retroactiveEpoch: retroactiveFold?.getTime() ?? null,
}));
`,
          "utf8",
        )

        const outputs = await Promise.all(
          hostTimeZones.map(async (hostTz) => {
            const { stdout } = await execFileAsync(
              process.execPath,
              [runnerPath],
              { env: { ...process.env, TZ: hostTz } },
            )
            return {
              hostTz,
              data: JSON.parse(stdout) as {
                readonly singleMonthEpoch: number | null
                readonly retroactiveEpoch: number | null
              },
            }
          }),
        )

        const expectedFoldEpoch = Date.parse("2026-11-01T04:00:00.000Z")
        for (const { hostTz, data } of outputs) {
          expect(data.singleMonthEpoch, `TZ=${hostTz} singleMonth`).toBe(
            expectedFoldEpoch,
          )
          expect(data.retroactiveEpoch, `TZ=${hostTz} retroactive`).toBe(
            expectedFoldEpoch,
          )
        }
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true })
      }
    },
  )

  it("invalidates implicit host-timezone formatter cache on process.env.TZ mutations and OS offset changes with zero steady-state allocations (astra:F39)", () => {
    const sample = new Date("2026-07-15T23:30:00.000Z")
    const originalTz = process.env.TZ
    try {
      process.env.TZ = "Pacific/Honolulu"
      const honoluluFmt = getCachedDateTimeFormat("en-US", undefined, {
        dateStyle: "medium",
      })
      const OriginalDateTimeFormat = Intl.DateTimeFormat
      let ctorCalls = 0
      Intl.DateTimeFormat = new Proxy(OriginalDateTimeFormat, {
        construct(target, args, newTarget) {
          ctorCalls += 1
          return Reflect.construct(
            target,
            args,
            newTarget,
          ) as Intl.DateTimeFormat
        },
        apply(target, thisArg, args) {
          ctorCalls += 1
          return Reflect.apply(target, thisArg, args) as Intl.DateTimeFormat
        },
      })
      try {
        expect(
          getCachedDateTimeFormat("en-US", undefined, { dateStyle: "medium" }),
        ).toBe(honoluluFmt)
        expect(ctorCalls).toBe(0)
      } finally {
        Intl.DateTimeFormat = OriginalDateTimeFormat
      }
      const honoluluText = formatDateValue(sample, {
        locale: "en-US",
        formatOptions: { dateStyle: "medium" },
      })
      expect(honoluluText).toBe(
        new Intl.DateTimeFormat("en-US", {
          dateStyle: "medium",
          timeZone: "Pacific/Honolulu",
        }).format(sample),
      )

      process.env.TZ = "Asia/Tokyo"
      const tokyoFmt = getCachedDateTimeFormat("en-US", undefined, {
        dateStyle: "medium",
      })
      expect(tokyoFmt).not.toBe(honoluluFmt)
      const tokyoText = formatDateValue(sample, {
        locale: "en-US",
        formatOptions: { dateStyle: "medium" },
      })
      expect(tokyoText).toBe(
        new Intl.DateTimeFormat("en-US", {
          dateStyle: "medium",
          timeZone: "Asia/Tokyo",
        }).format(sample),
      )
      expect(tokyoText).not.toBe(honoluluText)

      // Simulate browser OS timezone change without process.env.TZ mutation
      let simulatedOffsets = { jan: 300, jul: 240 }
      const offsetSpy = vi
        .spyOn(Date.prototype, "getTimezoneOffset")
        .mockImplementation(function (this: Date) {
          return this.getUTCMonth() === 6
            ? simulatedOffsets.jul
            : simulatedOffsets.jan
        })
      try {
        const beforeOsChange = getCachedDateTimeFormat("en-US", undefined, {
          dateStyle: "short",
        })
        expect(
          getCachedDateTimeFormat("en-US", undefined, { dateStyle: "short" }),
        ).toBe(beforeOsChange)
        simulatedOffsets = { jan: 0, jul: -60 }
        const afterOsChange = getCachedDateTimeFormat("en-US", undefined, {
          dateStyle: "short",
        })
        expect(afterOsChange).not.toBe(beforeOsChange)
      } finally {
        offsetSpy.mockRestore()
      }
    } finally {
      if (originalTz === undefined) {
        delete process.env.TZ
      } else {
        process.env.TZ = originalTz
      }
    }
  })

  it("preserves prototype-inherited Intl.DateTimeFormatOptions properties and avoids cache collisions with and without explicit timeZone (astra:F42)", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const sample = new Date("2026-07-15T12:00:00.000Z")

    const dayProto = {
      get day(): "2-digit" {
        return "2-digit"
      },
    }
    const yearProto = {
      get year(): "numeric" {
        return "numeric"
      },
    }
    const dayOpts = Object.create(dayProto) as Intl.DateTimeFormatOptions
    const yearOpts = Object.create(yearProto) as Intl.DateTimeFormatOptions

    // Without explicit timeZone: no cache collision between distinct prototype chains
    expect(
      formatDateValue(sample, { locale: "en-US", formatOptions: dayOpts }),
    ).toBe("15")
    expect(
      formatDateValue(sample, { locale: "en-US", formatOptions: yearOpts }),
    ).toBe("2026")

    // With explicit timeZone: inherited properties/getters are preserved (not dropped by object spread)
    expect(
      formatDateValue(sample, {
        locale: "en-US",
        timeZone: "UTC",
        formatOptions: dayOpts,
      }),
    ).toBe("15")
    expect(
      formatDateValue(sample, {
        locale: "en-US",
        timeZone: "UTC",
        formatOptions: yearOpts,
      }),
    ).toBe("2026")

    // Inherited invalid timeZone is safely stripped without losing inherited formatting fields
    const invalidTzOpts = Object.create({
      day: "2-digit",
      timeZone: "Invalid/PrototypeZone",
    }) as Intl.DateTimeFormatOptions
    expect(
      formatDateValue(sample, {
        locale: "en-US",
        formatOptions: invalidTzOpts,
      }),
    ).toBe("15")
    expect(warnSpy).toHaveBeenCalled()
  })

  it("handles valid cross-realm Date instances from node:vm across calendar-date and date-picker helpers (astra:F40)", () => {
    const vmDate = vm.runInNewContext(
      'new Date("2026-07-15T23:30:00.000Z")',
    ) as Date
    const vmEndDate = vm.runInNewContext(
      'new Date("2026-07-20T12:00:00.000Z")',
    ) as Date
    const vmToday = vm.runInNewContext(
      'new Date("2026-07-25T12:00:00.000Z")',
    ) as Date
    const vmInvalid = vm.runInNewContext("new Date(NaN)") as Date
    const vmOverriddenNaN = vm.runInNewContext(`
      class PoisonedDate extends Date {
        getTime() { return Number.NaN }
      }
      new PoisonedDate("2026-07-15T23:30:00.000Z")
    `) as Date

    expect(vmDate instanceof Date).toBe(false)
    expect(normalizeValidDate(vmOverriddenNaN)).toBeUndefined()
    expect(formatDateValue(vmOverriddenNaN, { timeZone: "UTC" })).toBe("")
    expect(formatDateFormValue(vmOverriddenNaN, "iso-date", "UTC")).toBe("")

    expect(formatDateFormValue(vmDate, "iso-date", "Asia/Tokyo")).toBe(
      "2026-07-16",
    )
    expect(formatDateFormValue(vmDate, "iso-date", "America/New_York")).toBe(
      "2026-07-15",
    )
    expect(formatDateFormValue(vmDate, "iso-utc")).toBe(
      "2026-07-15T23:30:00.000Z",
    )
    expect(
      formatDateFormValue(
        vmDate,
        (d, ctx) => `${d instanceof Date}:${ctx.timeZone}:${d.getTime()}`,
        "UTC",
      ),
    ).toBe(`true:UTC:${Date.parse("2026-07-15T23:30:00.000Z")}`)
    expect(formatDateFormValue(vmInvalid, "iso-date", "UTC")).toBe("")

    expect(
      formatDateValue(vmDate, { locale: "en-US", timeZone: "Asia/Tokyo" }),
    ).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "Asia/Tokyo",
      }).format(new Date("2026-07-15T23:30:00.000Z")),
    )
    expect(
      formatDateRangeValue(
        { from: vmDate, to: vmEndDate },
        { locale: "en-US", timeZone: "UTC" },
      ),
    ).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "UTC",
      }).formatRange(
        new Date("2026-07-15T23:30:00.000Z"),
        new Date("2026-07-20T12:00:00.000Z"),
      ),
    )

    const tokyoToday = getTodayInTimeZone("Asia/Tokyo", vmDate)
    expect(tokyoToday).toBeInstanceOf(TZDate)
    expect(tokyoToday.getFullYear()).toBe(2026)
    expect(tokyoToday.getMonth()).toBe(6)
    expect(tokyoToday.getDate()).toBe(16)

    const tokyoMonth = startOfMonthInTimeZone(vmDate, "Asia/Tokyo")
    expect(tokyoMonth?.getMonth()).toBe(6)
    expect(startOfMonthInTimeZone(vmInvalid, "Asia/Tokyo")).toBeUndefined()

    const presetMonth = resolveDatePresetMonth(vmDate, {
      timeZone: "Asia/Tokyo",
    })
    expect(presetMonth?.getMonth()).toBe(6)

    const rangePresetMonth = resolveDateRangePresetMonth(
      { from: vmDate, to: vmEndDate },
      { numberOfMonths: 2, today: vmToday, timeZone: "UTC" },
    )
    expect(rangePresetMonth?.getMonth()).toBe(5)
  })
})
