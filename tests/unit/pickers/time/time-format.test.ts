import fs from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  formatDisplayTime,
  resolveLocaleTimeFormat,
} from "@shadcn-extended/time/format"
import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

describe("@shadcn-extended/time/format hardening", () => {
  it("falls back deterministically for unsupported explicit BCP-47 locales instead of host default", () => {
    const OriginalDateTimeFormat = Intl.DateTimeFormat
    let ctorCalls = 0
    const ctorSpy = vi
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(function (
        this: Intl.DateTimeFormat,
        locales?: Intl.LocalesArgument,
        options?: Intl.DateTimeFormatOptions,
      ) {
        ctorCalls += 1
        return new OriginalDateTimeFormat(locales, options)
      } as unknown as typeof Intl.DateTimeFormat)

    try {
      const expected24 = {
        hourCycle: 24,
        intlHourCycle: "h23",
        periodPosition: "end",
        amLabel: "AM",
        pmLabel: "PM",
      }
      const expected12 = {
        hourCycle: 12,
        intlHourCycle: "h12",
        periodPosition: "end",
        amLabel: "AM",
        pmLabel: "PM",
      }

      for (const unsupported of ["tlh", "zz", "qaa", "und"]) {
        expect(resolveLocaleTimeFormat(unsupported)).toEqual(expected24)
        expect(resolveLocaleTimeFormat(unsupported, 12)).toEqual(expected12)
        expect(formatDisplayTime("14:30", { locale: unsupported })).toBe(
          "14:30",
        )
        expect(
          formatDisplayTime("14:30", { locale: unsupported, hourCycle: 12 }),
        ).toBe("02:30 PM")
      }

      // Unsupported locales are rejected before constructing Intl.DateTimeFormat.
      expect(ctorCalls).toBe(0)
    } finally {
      ctorSpy.mockRestore()
    }
  })

  it("uses absolute canonical URLs in packages/time/README.md with zero root-relative links", () => {
    const readmePath = path.join(ROOT_DIR, "packages", "time", "README.md")
    const readme = fs.readFileSync(readmePath, "utf8")

    expect(readme).not.toMatch(/\]\(\//)
    expect(readme).toContain("/docs/packages/time")
    expect(readme).toMatch(
      /https:\/\/github\.com\/Jbmanllr\/shadcn-extended\/blob\/main\/docs\/packages\/time\/index\.mdx/,
    )
    expect(readme).toMatch(
      /https:\/\/github\.com\/Jbmanllr\/shadcn-extended\/blob\/main\/docs\/packages\/time\/grid\.mdx/,
    )
    expect(readme).toMatch(
      /https:\/\/github\.com\/Jbmanllr\/shadcn-extended\/blob\/main\/docs\/packages\/time\/range\.mdx/,
    )
    expect(readme).toMatch(
      /https:\/\/github\.com\/Jbmanllr\/shadcn-extended\/blob\/main\/docs\/packages\/time\/format\.mdx/,
    )
    expect(readme).toMatch(
      /https:\/\/github\.com\/Jbmanllr\/shadcn-extended\/blob\/main\/docs\/packages\/time\/dst\.mdx/,
    )
  })
})
