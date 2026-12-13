import vm from "node:vm"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getWallDateTimeParts,
  isValidDate,
  MAX_TIME_CLIP_MS,
  resolveWallDateTime,
  wallPartsToUtcMs,
} from "@shadcn-extended/time/dst"
import { runIsolatedHostTzProbe } from "../shared/host-time-zone"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("@shadcn-extended/time/dst hardening", () => {
  it("accepts valid cross-realm Date instances in isValidDate and getWallDateTimeParts while rejecting invalid or spoofed objects", () => {
    const crossRealmDate = vm.runInNewContext(
      'new Date("2026-07-01T12:34:56.789Z")',
    ) as Date
    expect(crossRealmDate instanceof Date).toBe(false)
    expect(isValidDate(crossRealmDate)).toBe(true)
    expect(getWallDateTimeParts(crossRealmDate, "UTC")).toEqual({
      year: 2026,
      month: 7,
      day: 1,
      hour: 12,
      minute: 34,
      second: 56,
      millisecond: 789,
    })

    const crossRealmInvalid = vm.runInNewContext("new Date(NaN)") as Date
    expect(isValidDate(crossRealmInvalid)).toBe(false)
    expect(getWallDateTimeParts(crossRealmInvalid, "UTC")).toBeUndefined()

    // Plain objects mimicking Date methods must still be rejected.
    expect(isValidDate({ getTime: () => 0 })).toBe(false)
    // Date subclass with overridden out-of-range getTime() must still be rejected.
    class OutOfRangeDate extends Date {
      override getTime(): number {
        return MAX_TIME_CLIP_MS + 1
      }
    }
    expect(isValidDate(new OutOfRangeDate(0))).toBe(false)
  })

  it("round-trips TimeClip boundary instants (±8.64e15) across positive and negative timezone offsets while rejecting out-of-range instants", () => {
    // +8.64e15 in Asia/Tokyo (+09:00) has local wall time 275760-09-13 09:00:00
    const maxTokyoParts = getWallDateTimeParts(
      new Date(MAX_TIME_CLIP_MS),
      "Asia/Tokyo",
    )
    expect(maxTokyoParts).toBeDefined()
    const maxTokyoResolved = resolveWallDateTime(maxTokyoParts!, {
      timeZone: "Asia/Tokyo",
    })
    expect(maxTokyoResolved.status).toBe("unique")
    expect(maxTokyoResolved.epochMs).toBe(MAX_TIME_CLIP_MS)

    // +8.64e15 in Pacific/Kiritimati (+14:00)
    const maxKiritimatiParts = getWallDateTimeParts(
      new Date(MAX_TIME_CLIP_MS),
      "Pacific/Kiritimati",
    )
    expect(maxKiritimatiParts).toBeDefined()
    const maxKiritimatiResolved = resolveWallDateTime(maxKiritimatiParts!, {
      timeZone: "Pacific/Kiritimati",
    })
    expect(maxKiritimatiResolved.status).toBe("unique")
    expect(maxKiritimatiResolved.epochMs).toBe(MAX_TIME_CLIP_MS)

    // -8.64e15 in America/New_York (negative offset)
    const minNyParts = getWallDateTimeParts(
      new Date(-MAX_TIME_CLIP_MS),
      "America/New_York",
    )
    expect(minNyParts).toBeDefined()
    const minNyResolved = resolveWallDateTime(minNyParts!, {
      timeZone: "America/New_York",
    })
    expect(minNyResolved.status).toBe("unique")
    expect(minNyResolved.epochMs).toBe(-MAX_TIME_CLIP_MS)

    // 1 ms past +8.64e15 in Asia/Tokyo must still be rejected as invalid.
    const pastMaxTokyo = resolveWallDateTime(
      { ...maxTokyoParts!, millisecond: 1 },
      { timeZone: "Asia/Tokyo" },
    )
    expect(pastMaxTokyo.status).toBe("invalid")
    expect(pastMaxTokyo.rejected).toBe(true)

    // 1 ms before -8.64e15 in America/New_York must still be rejected as invalid.
    const beforeMinNy = resolveWallDateTime(
      { ...minNyParts!, second: minNyParts!.second - 1 },
      { timeZone: "America/New_York" },
    )
    expect(beforeMinNy.status).toBe("invalid")
    expect(beforeMinNy.rejected).toBe(true)

    // Public wallPartsToUtcMs still enforces TimeClip directly on UTC wall parts.
    expect(wallPartsToUtcMs(maxTokyoParts!)).toBeUndefined()
    expect(wallPartsToUtcMs(minNyParts!)).toBeUndefined()
    expect(wallPartsToUtcMs({ year: 275760, month: 9, day: 13, hour: 0 })).toBe(
      MAX_TIME_CLIP_MS,
    )
    expect(
      wallPartsToUtcMs({ year: -271821, month: 4, day: 20, hour: 0 }),
    ).toBe(-MAX_TIME_CLIP_MS)
  })

  it("keys implicit formatters by the host even when two TZ settings have equal offsets", async () => {
    const keys = await runIsolatedHostTzProbe<string[]>(`
      process.env.TZ = "UTC";
      const utc = getHostTimeZoneCacheKey();
      getWallDateTimeParts(new Date(), "Asia/Tokyo");
      const unchanged = getHostTimeZoneCacheKey();
      process.env.TZ = "Etc/UTC";
      const sameOffsets = getHostTimeZoneCacheKey();
      process.env.TZ = "Asia/Tokyo";
      const tokyo = getHostTimeZoneCacheKey();
      process.env.TZ = "UTC";
      return [utc, unchanged, sameOffsets, tokyo, getHostTimeZoneCacheKey()];
    `)
    const [utc, unchanged, sameOffsets, tokyo, restored] = keys
    expect(utc).toBeTypeOf("string")
    expect(unchanged).toBe(utc)
    expect(sameOffsets).not.toBe(utc)
    expect(tokyo).not.toBe(utc)
    expect(restored).toBe(utc)
  })

  it("distinguishes an unset TZ from an empty TZ when host metadata is identical", async () => {
    const [unset, empty] = await runIsolatedHostTzProbe<[string, string]>(`
      Date.prototype.getTimezoneOffset = () => 0;
      Intl.DateTimeFormat.prototype.resolvedOptions = () => ({});
      delete process.env.TZ;
      const unset = getHostTimeZoneCacheKey();
      process.env.TZ = "";
      return [unset, getHostTimeZoneCacheKey()];
    `)
    expect(empty).not.toBe(unset)
  })

  it("invalidates cached host timezone state on OS offset changes (including pre-2019 historical offsets) and process.env.TZ mutations with zero steady-state allocations", async () => {
    const result = await runIsolatedHostTzProbe<{
      nyHour: number | undefined
      nyGapsCount: number
      tokyoHour: number | undefined
      tokyoGapsCount: number
      steadyRebuilds: number
      steadyResolvedOptionsCalls: number
      saoPauloRebuilds: number
      buenosAiresRebuilds: number
      tzNyHour: number | undefined
      tzTokyoHour: number | undefined
      tzUtcHour: number | undefined
      tzSaoPauloHistHour: number | undefined
      tzBuenosAiresHistHour: number | undefined
    }>(`
      const OriginalDateTimeFormat = Intl.DateTimeFormat;
      const originalGetTimezoneOffset = Date.prototype.getTimezoneOffset;
      const origResolvedOptions = OriginalDateTimeFormat.prototype.resolvedOptions;
      let simulatedOsZone = "America/New_York";
      let simulatedOffsetFn = () => 300;
      let hostCtorCalls = 0;
      let resolvedOptionsCalls = 0;

      // Simulate browser runtime where globalThis.process is unavailable (TZ always undefined).
      const savedProcess = globalThis.process;
      Object.defineProperty(globalThis, "process", {
        value: undefined,
        configurable: true,
        writable: true,
      });

      Date.prototype.getTimezoneOffset = function () {
        return simulatedOffsetFn(this);
      };

      OriginalDateTimeFormat.prototype.resolvedOptions = function () {
        resolvedOptionsCalls += 1;
        return origResolvedOptions.call(this);
      };

      Intl.DateTimeFormat = function PatchedDateTimeFormat(locales, options) {
        if (options?.timeZone === undefined) {
          hostCtorCalls += 1;
          return new OriginalDateTimeFormat(locales, {
            ...options,
            timeZone: simulatedOsZone,
          });
        }
        return new OriginalDateTimeFormat(locales, options);
      };

      const instant = new Date("2027-03-14T12:00:00.000Z");
      const nySpringDay = { year: 2027, month: 3, day: 14 };

      const nyHour = getWallDateTimeParts(instant)?.hour;
      const nyGapsCount = getDstGapsForDay(nySpringDay).length;
      const callsAfterWarm = hostCtorCalls;
      const resolvedCallsAfterWarm = resolvedOptionsCalls;

      // Steady state: zero extra Intl.DateTimeFormat allocations and zero resolvedOptions() calls.
      getWallDateTimeParts(instant);
      getDstGapsForDay(nySpringDay);
      const steadyRebuilds = hostCtorCalls - callsAfterWarm;
      const steadyResolvedOptionsCalls = resolvedOptionsCalls - resolvedCallsAfterWarm;

      // Simulate browser OS timezone switch to Asia/Tokyo (still no process.env.TZ!).
      simulatedOsZone = "Asia/Tokyo";
      simulatedOffsetFn = () => -540;
      const tokyoHour = getWallDateTimeParts(instant)?.hour;
      const tokyoGapsCount = getDstGapsForDay(nySpringDay).length;

      // Historical pre-2019 probe differentiates zones sharing identical 2026 offsets
      // (America/Sao_Paulo had UTC-2 on 2018-12-01 vs America/Argentina/Buenos_Aires UTC-3).
      const callsBeforeSaoPaulo = hostCtorCalls;
      simulatedOsZone = "America/Sao_Paulo";
      simulatedOffsetFn = (d) => (d.getUTCFullYear() < 2019 ? 120 : 180);
      getWallDateTimeParts(instant);
      const saoPauloRebuilds = hostCtorCalls - callsBeforeSaoPaulo;

      const callsBeforeBuenosAires = hostCtorCalls;
      simulatedOsZone = "America/Argentina/Buenos_Aires";
      simulatedOffsetFn = () => 180;
      getWallDateTimeParts(instant);
      const buenosAiresRebuilds = hostCtorCalls - callsBeforeBuenosAires;

      OriginalDateTimeFormat.prototype.resolvedOptions = origResolvedOptions;
      Intl.DateTimeFormat = OriginalDateTimeFormat;
      Date.prototype.getTimezoneOffset = originalGetTimezoneOffset;
      Object.defineProperty(globalThis, "process", {
        value: savedProcess,
        configurable: true,
        writable: true,
      });

      // Real process.env.TZ switching without monkey-patching Intl or Date.
      const histInstant = new Date("2018-12-01T12:00:00.000Z");
      process.env.TZ = "America/New_York";
      const tzNyHour = getWallDateTimeParts(instant)?.hour;
      process.env.TZ = "Asia/Tokyo";
      const tzTokyoHour = getWallDateTimeParts(instant)?.hour;
      process.env.TZ = "UTC";
      const tzUtcHour = getWallDateTimeParts(instant)?.hour;
      process.env.TZ = "America/Sao_Paulo";
      const tzSaoPauloHistHour = getWallDateTimeParts(histInstant)?.hour;
      process.env.TZ = "America/Argentina/Buenos_Aires";
      const tzBuenosAiresHistHour = getWallDateTimeParts(histInstant)?.hour;

      return {
        nyHour,
        nyGapsCount,
        tokyoHour,
        tokyoGapsCount,
        steadyRebuilds,
        steadyResolvedOptionsCalls,
        saoPauloRebuilds,
        buenosAiresRebuilds,
        tzNyHour,
        tzTokyoHour,
        tzUtcHour,
        tzSaoPauloHistHour,
        tzBuenosAiresHistHour,
      };
    `)

    expect(result.nyHour).toBe(8)
    expect(result.nyGapsCount).toBe(1)
    expect(result.steadyRebuilds).toBe(0)
    expect(result.steadyResolvedOptionsCalls).toBe(0)
    expect(result.tokyoHour).toBe(21)
    expect(result.tokyoGapsCount).toBe(0)
    expect(result.saoPauloRebuilds).toBe(1)
    expect(result.buenosAiresRebuilds).toBe(1)
    expect(result.tzNyHour).toBe(8)
    expect(result.tzTokyoHour).toBe(21)
    expect(result.tzUtcHour).toBe(12)
    expect(result.tzSaoPauloHistHour).toBe(10)
    expect(result.tzBuenosAiresHistHour).toBe(9)
  })
})
