import { execFile } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import ts from "typescript"
import { describe, expect, it } from "vitest"

import {
  resolveWallDateTime,
  type DstDisambiguation,
  type WallDateParts,
  type WallDateTimeInput,
} from "@/lib/datetime-helpers"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

const execFileAsync = promisify(execFile)

const HOST_TIME_ZONES = [
  "UTC",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Australia/Lord_Howe",
] as const

const DISAMBIGUATIONS: readonly DstDisambiguation[] = [
  "compatible",
  "earlier",
  "later",
  "reject",
]

interface ResolveMatrixCase {
  readonly label: string
  readonly timeZone: string
  readonly input: WallDateTimeInput
  readonly expectedStatus: "unique" | "ambiguous" | "nonexistent"
  readonly expectedSkippedDay?: boolean
  readonly expectedEpochByPolicy: Readonly<
    Record<DstDisambiguation, number | null>
  >
}

interface GapMatrixCase {
  readonly label: string
  readonly timeZone: string
  readonly ymd: WallDateParts
  readonly expectedGaps: ReadonlyArray<{
    readonly startSecond: number
    readonly endSecond: number
  }>
}

const RESOLVE_MATRIX_CASES: readonly ResolveMatrixCase[] = [
  // America/New_York spring-forward & fall-back
  {
    label: "America/New_York spring-forward 02:30",
    timeZone: "America/New_York",
    input: { year: 2027, month: 3, day: 14, hour: 2, minute: 30 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: false,
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-03-14T07:30:00.000Z"),
      earlier: Date.parse("2027-03-14T06:30:00.000Z"),
      later: Date.parse("2027-03-14T07:30:00.000Z"),
      reject: null,
    },
  },
  {
    label: "America/New_York fall-back 01:30",
    timeZone: "America/New_York",
    input: { year: 2027, month: 11, day: 7, hour: 1, minute: 30 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-11-07T05:30:00.000Z"),
      earlier: Date.parse("2027-11-07T05:30:00.000Z"),
      later: Date.parse("2027-11-07T06:30:00.000Z"),
      reject: null,
    },
  },
  // Europe/Paris spring-forward & fall-back
  {
    label: "Europe/Paris spring-forward 02:30",
    timeZone: "Europe/Paris",
    input: { year: 2027, month: 3, day: 28, hour: 2, minute: 30 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: false,
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-03-28T01:30:00.000Z"),
      earlier: Date.parse("2027-03-28T00:30:00.000Z"),
      later: Date.parse("2027-03-28T01:30:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Europe/Paris fall-back 02:30",
    timeZone: "Europe/Paris",
    input: { year: 2027, month: 10, day: 31, hour: 2, minute: 30 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-10-31T00:30:00.000Z"),
      earlier: Date.parse("2027-10-31T00:30:00.000Z"),
      later: Date.parse("2027-10-31T01:30:00.000Z"),
      reject: null,
    },
  },
  // America/Havana midnight spring-forward & fall-back
  {
    label: "America/Havana midnight spring-forward 00:30",
    timeZone: "America/Havana",
    input: { year: 2027, month: 3, day: 14, hour: 0, minute: 30 },
    expectedStatus: "nonexistent",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-03-14T05:30:00.000Z"),
      earlier: Date.parse("2027-03-14T04:30:00.000Z"),
      later: Date.parse("2027-03-14T05:30:00.000Z"),
      reject: null,
    },
  },
  {
    label: "America/Havana fall-back 00:30",
    timeZone: "America/Havana",
    input: { year: 2027, month: 11, day: 7, hour: 0, minute: 30 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-11-07T04:30:00.000Z"),
      earlier: Date.parse("2027-11-07T04:30:00.000Z"),
      later: Date.parse("2027-11-07T05:30:00.000Z"),
      reject: null,
    },
  },
  // America/Santiago midnight spring-forward & fall-back
  {
    label: "America/Santiago midnight spring-forward 00:30",
    timeZone: "America/Santiago",
    input: { year: 2026, month: 9, day: 6, hour: 0, minute: 30 },
    expectedStatus: "nonexistent",
    expectedEpochByPolicy: {
      compatible: Date.parse("2026-09-06T04:30:00.000Z"),
      earlier: Date.parse("2026-09-06T03:30:00.000Z"),
      later: Date.parse("2026-09-06T04:30:00.000Z"),
      reject: null,
    },
  },
  {
    label: "America/Santiago fall-back 23:30",
    timeZone: "America/Santiago",
    input: { year: 2026, month: 4, day: 4, hour: 23, minute: 30 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2026-04-05T02:30:00.000Z"),
      earlier: Date.parse("2026-04-05T02:30:00.000Z"),
      later: Date.parse("2026-04-05T03:30:00.000Z"),
      reject: null,
    },
  },
  // Australia/Lord_Howe 30-min spring-forward & fall-back
  {
    label: "Australia/Lord_Howe +30m spring-forward 02:15",
    timeZone: "Australia/Lord_Howe",
    input: { year: 2027, month: 10, day: 3, hour: 2, minute: 15 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: false,
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-10-02T15:45:00.000Z"),
      earlier: Date.parse("2027-10-02T15:15:00.000Z"),
      later: Date.parse("2027-10-02T15:45:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Australia/Lord_Howe -30m fall-back 01:45",
    timeZone: "Australia/Lord_Howe",
    input: { year: 2027, month: 4, day: 4, hour: 1, minute: 45 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-04-03T14:45:00.000Z"),
      earlier: Date.parse("2027-04-03T14:45:00.000Z"),
      later: Date.parse("2027-04-03T15:15:00.000Z"),
      reject: null,
    },
  },
  // Pacific/Chatham +45m offset spring-forward & fall-back
  {
    label: "Pacific/Chatham spring-forward 03:00",
    timeZone: "Pacific/Chatham",
    input: { year: 2027, month: 9, day: 26, hour: 3, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: false,
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-09-25T14:15:00.000Z"),
      earlier: Date.parse("2027-09-25T13:15:00.000Z"),
      later: Date.parse("2027-09-25T14:15:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Pacific/Chatham fall-back 03:00",
    timeZone: "Pacific/Chatham",
    input: { year: 2027, month: 4, day: 4, hour: 3, minute: 0 },
    expectedStatus: "ambiguous",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-04-03T13:15:00.000Z"),
      earlier: Date.parse("2027-04-03T13:15:00.000Z"),
      later: Date.parse("2027-04-03T14:15:00.000Z"),
      reject: null,
    },
  },
  // All five skipped dateline days
  {
    label: "Pacific/Apia skipped dateline day 2011-12-30",
    timeZone: "Pacific/Apia",
    input: { year: 2011, month: 12, day: 30, hour: 12, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: true,
    expectedEpochByPolicy: {
      compatible: Date.parse("2011-12-30T22:00:00.000Z"),
      earlier: Date.parse("2011-12-29T22:00:00.000Z"),
      later: Date.parse("2011-12-30T22:00:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Pacific/Fakaofo skipped dateline day 2011-12-30",
    timeZone: "Pacific/Fakaofo",
    input: { year: 2011, month: 12, day: 30, hour: 12, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: true,
    expectedEpochByPolicy: {
      compatible: Date.parse("2011-12-30T23:00:00.000Z"),
      earlier: Date.parse("2011-12-29T23:00:00.000Z"),
      later: Date.parse("2011-12-30T23:00:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Pacific/Kiritimati skipped dateline day 1994-12-31",
    timeZone: "Pacific/Kiritimati",
    input: { year: 1994, month: 12, day: 31, hour: 12, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: true,
    expectedEpochByPolicy: {
      compatible: Date.parse("1994-12-31T22:00:00.000Z"),
      earlier: Date.parse("1994-12-30T22:00:00.000Z"),
      later: Date.parse("1994-12-31T22:00:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Pacific/Enderbury skipped dateline day 1994-12-31",
    timeZone: "Pacific/Enderbury",
    input: { year: 1994, month: 12, day: 31, hour: 12, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: true,
    expectedEpochByPolicy: {
      compatible: Date.parse("1994-12-31T23:00:00.000Z"),
      earlier: Date.parse("1994-12-30T23:00:00.000Z"),
      later: Date.parse("1994-12-31T23:00:00.000Z"),
      reject: null,
    },
  },
  {
    label: "Pacific/Kwajalein skipped dateline day 1993-08-21",
    timeZone: "Pacific/Kwajalein",
    input: { year: 1993, month: 8, day: 21, hour: 12, minute: 0 },
    expectedStatus: "nonexistent",
    expectedSkippedDay: true,
    expectedEpochByPolicy: {
      compatible: Date.parse("1993-08-22T00:00:00.000Z"),
      earlier: Date.parse("1993-08-21T00:00:00.000Z"),
      later: Date.parse("1993-08-22T00:00:00.000Z"),
      reject: null,
    },
  },
  // DST-free America/Phoenix during US spring-forward and fall-back (host TZ=America/Los_Angeles trap)
  {
    label: "America/Phoenix DST-free on US spring-forward 2027-03-14 02:30",
    timeZone: "America/Phoenix",
    input: { year: 2027, month: 3, day: 14, hour: 2, minute: 30 },
    expectedStatus: "unique",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-03-14T09:30:00.000Z"),
      earlier: Date.parse("2027-03-14T09:30:00.000Z"),
      later: Date.parse("2027-03-14T09:30:00.000Z"),
      reject: Date.parse("2027-03-14T09:30:00.000Z"),
    },
  },
  {
    label: "America/Phoenix DST-free on US fall-back 2027-11-07 01:30",
    timeZone: "America/Phoenix",
    input: { year: 2027, month: 11, day: 7, hour: 1, minute: 30 },
    expectedStatus: "unique",
    expectedEpochByPolicy: {
      compatible: Date.parse("2027-11-07T08:30:00.000Z"),
      earlier: Date.parse("2027-11-07T08:30:00.000Z"),
      later: Date.parse("2027-11-07T08:30:00.000Z"),
      reject: Date.parse("2027-11-07T08:30:00.000Z"),
    },
  },
]

const GAP_MATRIX_CASES: readonly GapMatrixCase[] = [
  {
    label: "America/New_York 2027-03-14",
    timeZone: "America/New_York",
    ymd: { year: 2027, month: 3, day: 14 },
    expectedGaps: [{ startSecond: 7200, endSecond: 10_800 }],
  },
  {
    label: "Europe/Paris 2027-03-28",
    timeZone: "Europe/Paris",
    ymd: { year: 2027, month: 3, day: 28 },
    expectedGaps: [{ startSecond: 7200, endSecond: 10_800 }],
  },
  {
    label: "America/Havana 2027-03-14",
    timeZone: "America/Havana",
    ymd: { year: 2027, month: 3, day: 14 },
    expectedGaps: [{ startSecond: 0, endSecond: 3600 }],
  },
  {
    label: "America/Santiago 2026-09-06",
    timeZone: "America/Santiago",
    ymd: { year: 2026, month: 9, day: 6 },
    expectedGaps: [{ startSecond: 0, endSecond: 3600 }],
  },
  {
    label: "Australia/Lord_Howe 2027-10-03",
    timeZone: "Australia/Lord_Howe",
    ymd: { year: 2027, month: 10, day: 3 },
    expectedGaps: [{ startSecond: 7200, endSecond: 9000 }],
  },
  {
    label: "Pacific/Chatham 2027-09-26",
    timeZone: "Pacific/Chatham",
    ymd: { year: 2027, month: 9, day: 26 },
    expectedGaps: [{ startSecond: 9900, endSecond: 13_500 }],
  },
  {
    label: "Pacific/Apia 2011-12-30",
    timeZone: "Pacific/Apia",
    ymd: { year: 2011, month: 12, day: 30 },
    expectedGaps: [{ startSecond: 0, endSecond: 86_400 }],
  },
  {
    label: "Pacific/Fakaofo 2011-12-30",
    timeZone: "Pacific/Fakaofo",
    ymd: { year: 2011, month: 12, day: 30 },
    expectedGaps: [{ startSecond: 0, endSecond: 86_400 }],
  },
  {
    label: "Pacific/Kiritimati 1994-12-31",
    timeZone: "Pacific/Kiritimati",
    ymd: { year: 1994, month: 12, day: 31 },
    expectedGaps: [{ startSecond: 0, endSecond: 86_400 }],
  },
  {
    label: "Pacific/Enderbury 1994-12-31",
    timeZone: "Pacific/Enderbury",
    ymd: { year: 1994, month: 12, day: 31 },
    expectedGaps: [{ startSecond: 0, endSecond: 86_400 }],
  },
  {
    label: "Pacific/Kwajalein 1993-08-21",
    timeZone: "Pacific/Kwajalein",
    ymd: { year: 1993, month: 8, day: 21 },
    expectedGaps: [{ startSecond: 0, endSecond: 86_400 }],
  },
  {
    label: "America/Phoenix 2027-03-14 (DST-free)",
    timeZone: "America/Phoenix",
    ymd: { year: 2027, month: 3, day: 14 },
    expectedGaps: [],
  },
]

interface ChildMatrixOutput {
  readonly hostTimeZone: string
  readonly resolved: ReadonlyArray<{
    readonly label: string
    readonly byPolicy: Readonly<
      Record<
        DstDisambiguation,
        {
          readonly status: string
          readonly epochMs: number | null
          readonly rejected: boolean
          readonly candidateEpochs: readonly number[]
          readonly skippedDay?: boolean
        }
      >
    >
  }>
  readonly gaps: ReadonlyArray<{
    readonly label: string
    readonly gaps: ReadonlyArray<{
      readonly startSecond: number
      readonly endSecond: number
    }>
  }>
}

function buildTranspiledHelperModule(tmpDir: string): string {
  const sourcePath = path.join(
    ROOT_DIR,
    "registry/base/lib/pickers/datetime-helpers.ts",
  )
  const source = fs.readFileSync(sourcePath, "utf8")
  const transpiled = ts.transpileModule(source, {
    fileName: sourcePath,
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const outPath = path.join(tmpDir, "datetime-helpers.mjs")
  fs.writeFileSync(outPath, transpiled.outputText, "utf8")
  return outPath
}

function buildChildRunnerScript(moduleUrl: string): string {
  return `
import { getDstGapsForDay, resolveWallDateTime } from ${JSON.stringify(moduleUrl)};

const resolveCases = ${JSON.stringify(
    RESOLVE_MATRIX_CASES.map((c) => ({
      label: c.label,
      timeZone: c.timeZone,
      input: c.input,
    })),
  )};
const gapCases = ${JSON.stringify(
    GAP_MATRIX_CASES.map((c) => ({
      label: c.label,
      timeZone: c.timeZone,
      ymd: c.ymd,
    })),
  )};
const policies = ${JSON.stringify(DISAMBIGUATIONS)};

const resolved = resolveCases.map((entry) => {
  const byPolicy = {};
  for (const disambiguation of policies) {
    const res = resolveWallDateTime(entry.input, {
      timeZone: entry.timeZone,
      disambiguation,
    });
    byPolicy[disambiguation] = {
      status: res.status,
      epochMs: res.epochMs ?? null,
      rejected: res.rejected,
      candidateEpochs: res.candidates.map((d) => d.getTime()),
      ...(res.status === "nonexistent" ? { skippedDay: res.skippedDay } : {}),
    };
  }
  return { label: entry.label, byPolicy };
});

const gaps = gapCases.map((entry) => ({
  label: entry.label,
  gaps: getDstGapsForDay(entry.ymd, entry.timeZone),
}));

const hostTimeZone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
process.stdout.write(JSON.stringify({ hostTimeZone, resolved, gaps }));
`
}

describe("datetime-helpers multi-TZ DST matrix", { timeout: 20_000 }, () => {
  it("produces bit-identical resolveWallDateTime and getDstGapsForDay results across all 6 host time zones", async () => {
    const tmpDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "shadcn-datetime-tz-matrix-"),
    )
    try {
      const modulePath = buildTranspiledHelperModule(tmpDir)
      const runnerPath = path.join(tmpDir, "runner.mjs")
      fs.writeFileSync(
        runnerPath,
        buildChildRunnerScript(pathToFileURL(modulePath).href),
        "utf8",
      )

      const outputs = await Promise.all(
        HOST_TIME_ZONES.map(async (hostTz) => {
          const { stdout } = await execFileAsync(
            process.execPath,
            [runnerPath],
            {
              env: { ...process.env, TZ: hostTz },
            },
          )
          return {
            hostTz,
            data: JSON.parse(stdout) as ChildMatrixOutput,
          }
        }),
      )

      // Verify every child actually booted under the requested host TZ
      for (const { hostTz, data } of outputs) {
        if (hostTz === "UTC") {
          expect(["UTC", "Etc/UTC"]).toContain(data.hostTimeZone)
        } else {
          expect(data.hostTimeZone).toBe(hostTz)
        }
      }

      // Assert bit-identical serialized output across all 6 host TZs
      const baseline = outputs[0]?.data
      expect(baseline).toBeDefined()
      const baselinePayload = JSON.stringify({
        resolved: baseline?.resolved,
        gaps: baseline?.gaps,
      })

      for (const { hostTz, data } of outputs.slice(1)) {
        const currentPayload = JSON.stringify({
          resolved: data.resolved,
          gaps: data.gaps,
        })
        expect(
          currentPayload,
          `Host TZ=${hostTz} diverged from TZ=UTC baseline`,
        ).toBe(baselinePayload)
      }

      // Assert every case against known-good independent expectations
      for (let i = 0; i < RESOLVE_MATRIX_CASES.length; i += 1) {
        const spec = RESOLVE_MATRIX_CASES[i]
        const actual = baseline?.resolved[i]
        expect(actual?.label).toBe(spec.label)
        for (const policy of DISAMBIGUATIONS) {
          const entry = actual?.byPolicy[policy]
          expect(entry?.status, `${spec.label} [${policy}] status`).toBe(
            spec.expectedStatus,
          )
          expect(entry?.epochMs, `${spec.label} [${policy}] epochMs`).toBe(
            spec.expectedEpochByPolicy[policy],
          )
          expect(entry?.rejected, `${spec.label} [${policy}] rejected`).toBe(
            spec.expectedEpochByPolicy[policy] === null,
          )
          if (spec.expectedSkippedDay !== undefined) {
            expect(
              entry?.skippedDay,
              `${spec.label} [${policy}] skippedDay`,
            ).toBe(spec.expectedSkippedDay)
          }
        }
      }

      for (let i = 0; i < GAP_MATRIX_CASES.length; i += 1) {
        const spec = GAP_MATRIX_CASES[i]
        const actual = baseline?.gaps[i]
        expect(actual?.label).toBe(spec.label)
        expect(actual?.gaps, spec.label).toEqual(spec.expectedGaps)
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  it("matches native Temporal.ZonedDateTime.from across all matrix cases when Temporal is available", () => {
    const temporalGlobal = (
      globalThis as unknown as {
        readonly Temporal?: {
          readonly ZonedDateTime: {
            from(
              item: Record<string, unknown>,
              options: { readonly disambiguation: DstDisambiguation },
            ): { readonly epochMilliseconds: number }
          }
        }
      }
    ).Temporal

    if (!temporalGlobal) {
      return
    }

    for (const c of RESOLVE_MATRIX_CASES) {
      for (const disambiguation of DISAMBIGUATIONS) {
        const resolved = resolveWallDateTime(c.input, {
          timeZone: c.timeZone,
          disambiguation,
        })

        let temporalMs: number | undefined
        let temporalThrew = false
        try {
          temporalMs = temporalGlobal.ZonedDateTime.from(
            {
              timeZone: c.timeZone,
              year: c.input.year,
              month: c.input.month,
              day: c.input.day,
              hour: c.input.hour ?? 0,
              minute: c.input.minute ?? 0,
              second: c.input.second ?? 0,
              millisecond: c.input.millisecond ?? 0,
            },
            { disambiguation },
          ).epochMilliseconds
        } catch {
          temporalThrew = true
        }

        if (temporalThrew) {
          expect(
            resolved.rejected,
            `${c.label} [${disambiguation}] should reject like Temporal`,
          ).toBe(true)
          expect(resolved.epochMs).toBeUndefined()
        } else {
          expect(
            resolved.rejected,
            `${c.label} [${disambiguation}] should resolve like Temporal`,
          ).toBe(false)
          expect(
            resolved.epochMs,
            `${c.label} [${disambiguation}] should match Temporal epochMilliseconds`,
          ).toBe(temporalMs)
        }
      }
    }
  })
})
