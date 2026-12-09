import { execFile } from "node:child_process"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import vm from "node:vm"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  getWallDateTimeParts,
  isValidDate,
  MAX_TIME_CLIP_MS,
  resolveWallDateTime,
  wallPartsToUtcMs,
} from "@systheme/time/dst"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

const execFileAsync = promisify(execFile)

async function runIsolatedDstProbe<T>(body: string): Promise<T> {
  const dstModuleUrl = pathToFileURL(
    path.join(ROOT_DIR, "packages", "time", "dist", "dst.js"),
  ).href
  const script = `
import {
  getDstFoldsForDay,
  getDstGapsForDay,
  getWallDateTimeParts,
  resolveWallDateTime,
} from ${JSON.stringify(dstModuleUrl)};

const result = (() => {
${body}
})();
process.stdout.write(JSON.stringify(result));
`
  const { stdout } = await execFileAsync(process.execPath, [
    "--input-type=module",
    "-e",
    script,
  ])
  return JSON.parse(stdout) as T
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("@systheme/time/dst hardening", () => {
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

  it("invalidates cached host timezone state when OS timezone changes without process.env.TZ mutations or when resolvedOptions().timeZone changes", async () => {
    const result = await runIsolatedDstProbe<{
      nyHour: number | undefined
      nyGapsCount: number
      tokyoHour: number | undefined
      tokyoGapsCount: number
      steadyRebuilds: number
      resolvedShiftHour: number | undefined
      resolvedShiftRebuilds: number
    }>(`
      const OriginalDateTimeFormat = Intl.DateTimeFormat;
      const originalGetTimezoneOffset = Date.prototype.getTimezoneOffset;
      let simulatedOsZone = "America/New_York";
      let simulatedOffsetMin = 300;
      let hostCtorCalls = 0;

      // Simulate browser runtime where globalThis.process is unavailable (TZ always undefined).
      const savedProcess = globalThis.process;
      Object.defineProperty(globalThis, "process", {
        value: undefined,
        configurable: true,
        writable: true,
      });

      Date.prototype.getTimezoneOffset = function () {
        return simulatedOffsetMin;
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

      // Steady state: zero extra Intl.DateTimeFormat allocations.
      getWallDateTimeParts(instant);
      getDstGapsForDay(nySpringDay);
      const steadyRebuilds = hostCtorCalls - callsAfterWarm;

      // Simulate browser OS timezone switch to Asia/Tokyo (still no process.env.TZ!).
      simulatedOsZone = "Asia/Tokyo";
      simulatedOffsetMin = -540;
      const tokyoHour = getWallDateTimeParts(instant)?.hour;
      const tokyoGapsCount = getDstGapsForDay(nySpringDay).length;

      // Also detect resolvedOptions().timeZone shift even when offset signature is unchanged.
      const callsBeforeResolvedShift = hostCtorCalls;
      simulatedOsZone = "UTC";
      const origResolvedOptions = OriginalDateTimeFormat.prototype.resolvedOptions;
      OriginalDateTimeFormat.prototype.resolvedOptions = function () {
        return { ...origResolvedOptions.call(this), timeZone: simulatedOsZone };
      };
      const resolvedShiftHour = getWallDateTimeParts(instant)?.hour;
      const resolvedShiftRebuilds = hostCtorCalls - callsBeforeResolvedShift;

      OriginalDateTimeFormat.prototype.resolvedOptions = origResolvedOptions;
      Intl.DateTimeFormat = OriginalDateTimeFormat;
      Date.prototype.getTimezoneOffset = originalGetTimezoneOffset;
      Object.defineProperty(globalThis, "process", {
        value: savedProcess,
        configurable: true,
        writable: true,
      });

      return {
        nyHour,
        nyGapsCount,
        tokyoHour,
        tokyoGapsCount,
        steadyRebuilds,
        resolvedShiftHour,
        resolvedShiftRebuilds,
      };
    `)

    expect(result.nyHour).toBe(8)
    expect(result.nyGapsCount).toBe(1)
    expect(result.steadyRebuilds).toBe(0)
    expect(result.tokyoHour).toBe(21)
    expect(result.tokyoGapsCount).toBe(0)
    expect(result.resolvedShiftHour).toBe(12)
    expect(result.resolvedShiftRebuilds).toBe(1)
  })
})
