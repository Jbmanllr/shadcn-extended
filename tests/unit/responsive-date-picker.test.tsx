import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerApply,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerCancel,
  ResponsiveDatePickerClear,
  ResponsiveDatePickerClose,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerDescription,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerPresets,
  ResponsiveDatePickerReset,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"
import { ResponsiveDatePickerDemo } from "../../registry/base/examples/responsive-date-picker-demo"

describe("ResponsiveDatePicker SSR", () => {
  it("renders closed trigger with custom placeholder and zero hardcoded English text", () => {
    const html = renderToString(
      <ResponsiveDatePicker>
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue placeholder="Choisir une date" />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerHeader>
            <ResponsiveDatePickerTitle>Date</ResponsiveDatePickerTitle>
            <ResponsiveDatePickerDescription>
              Selectionner un jour
            </ResponsiveDatePickerDescription>
          </ResponsiveDatePickerHeader>
          <ResponsiveDatePickerPresets>
            <ResponsiveDatePickerPreset value={(today) => today}>
              Aujourd&apos;hui
            </ResponsiveDatePickerPreset>
          </ResponsiveDatePickerPresets>
          <ResponsiveDatePickerCalendar />
          <ResponsiveDatePickerFooter>
            <ResponsiveDatePickerClear>Effacer</ResponsiveDatePickerClear>
            <ResponsiveDatePickerReset>Reinitialiser</ResponsiveDatePickerReset>
            <ResponsiveDatePickerCancel>Annuler</ResponsiveDatePickerCancel>
            <ResponsiveDatePickerApply>Appliquer</ResponsiveDatePickerApply>
          </ResponsiveDatePickerFooter>
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    expect(html).toContain("Choisir une date")
    expect(html).toContain('data-placeholder=""')
    expect(html).not.toContain("Pick a date")
    expect(html).not.toContain("Select a date")
  })

  it("renders formatted committed Date honoring locale and IANA timeZone on SSR", () => {
    const fixedDate = new Date("2026-07-15T23:30:00.000Z")
    const expectedTokyo = new Intl.DateTimeFormat("en-US", {
      dateStyle: "medium",
      timeZone: "Asia/Tokyo",
    }).format(fixedDate)
    const expectedFr = new Intl.DateTimeFormat("fr-FR", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(fixedDate)

    const tokyoHtml = renderToString(
      <ResponsiveDatePicker
        defaultValue={fixedDate}
        locale={{ code: "en-US" }}
        timeZone="Asia/Tokyo"
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    expect(tokyoHtml).toContain(expectedTokyo)

    const frHtml = renderToString(
      <ResponsiveDatePicker
        defaultValue={fixedDate}
        locale={{ code: "fr-FR" }}
        timeZone="UTC"
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    expect(frHtml).toContain(expectedFr)
  })

  it("supports format and children overrides on ResponsiveDatePickerValue plus optional aria-live slot", () => {
    const fixedDate = new Date("2026-07-15T12:00:00.000Z")

    const formattedHtml = renderToString(
      <ResponsiveDatePicker
        defaultValue={fixedDate}
        getSelectionAnnouncement={(d) => (d ? `ISO:${d.toISOString()}` : "")}
      >
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue
            format={(d) => `Custom:${d.getUTCFullYear()}`}
          />
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerClose />
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    expect(formattedHtml).toContain("Custom:2026")
    expect(formattedHtml).toContain('aria-live="polite"')

    const renderPropHtml = renderToString(
      <ResponsiveDatePicker defaultValue={fixedDate}>
        <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
          <ResponsiveDatePickerValue>
            {(d) => (d ? `Fn:${d.getUTCMonth() + 1}` : "Empty")}
          </ResponsiveDatePickerValue>
        </ResponsiveDatePickerTrigger>
        <ResponsiveDatePickerContent>
          <ResponsiveDatePickerCalendar />
        </ResponsiveDatePickerContent>
      </ResponsiveDatePicker>,
    )

    expect(renderPropHtml).toContain("Fn:7")
  })

  it("renders ResponsiveDatePickerDemo cleanly during SSR", () => {
    const html = renderToString(<ResponsiveDatePickerDemo />)
    expect(html).toContain('data-date-picker-trigger=""')
    expect(html).toContain('data-slot="date-picker-value"')
  })
})
