import { parseDate } from "@internationalized/date"
import { I18nProvider } from "react-aria-components/I18nProvider"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  CalendarAdapter,
  RangeCalendarAdapter,
} from "@/components/ui/shadcn-extended/calendar-adapter"

describe("date grids during server rendering", () => {
  const start = parseDate("2026-07-14")
  const end = start.add({ days: 2 })

  it("uses the provider's locale and exposes the selected calendar day", () => {
    const html = renderToString(
      <I18nProvider locale="fr-FR">
        <CalendarAdapter
          aria-label="Arrivée"
          value={start}
          onChange={() => {}}
        />
      </I18nProvider>,
    )
    expect(html).toContain("juillet 2026")
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1)
  })

  it("includes both endpoints in the selected range", () => {
    const html = renderToString(
      <RangeCalendarAdapter
        aria-label="Stay"
        value={{ start, end }}
        onChange={() => {}}
      />,
    )
    expect(html.match(/aria-selected="true"/g)).toHaveLength(3)
    expect(html).toContain("data-hovered:text-accent-foreground")
    expect(html).toContain("data-[selected]:text-accent-foreground")
  })
})
