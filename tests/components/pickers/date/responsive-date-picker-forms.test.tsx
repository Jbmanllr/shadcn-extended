import { useRef, useState } from "react"
import type { DateRange } from "react-day-picker"
import { fr } from "react-day-picker/locale"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerApply,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
  useDatePicker,
} from "@/components/ui/responsive-date-picker"
import {
  ResponsiveDateRangePicker,
  ResponsiveDateRangePickerApply,
  ResponsiveDateRangePickerCalendar,
  ResponsiveDateRangePickerContent,
  ResponsiveDateRangePickerFooter,
  ResponsiveDateRangePickerHeader,
  ResponsiveDateRangePickerTitle,
  ResponsiveDateRangePickerTrigger,
  ResponsiveDateRangePickerValue,
  useDateRangePicker,
} from "@/components/ui/responsive-date-range-picker"
import { runAxe } from "../../../setup/axe"

async function waitForTick() {
  await new Promise((resolve) => {
    window.setTimeout(resolve, 25)
  })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await page.viewport(1280, 800)
})

describe("DatePicker form & control parity", () => {
  it("submits iso-date in active timeZone (without UTC drift), iso-utc, and custom formValueFormat", async () => {
    // 2026-03-15T01:30:00.000Z is Mar 14 in America/New_York and Mar 15 in UTC
    const utcBoundary = new Date("2026-03-15T01:30:00.000Z")
    const endBoundary = new Date("2026-03-20T01:30:00.000Z")

    const screen = await render(
      <form data-testid="formats-form">
        <ResponsiveDatePicker
          name="isoDate"
          defaultValue={utcBoundary}
          timeZone="America/New_York"
        >
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="ISO date" />
          </ResponsiveDatePickerTrigger>
        </ResponsiveDatePicker>

        <ResponsiveDatePicker
          name="isoUtc"
          formValueFormat="iso-utc"
          defaultValue={utcBoundary}
          timeZone="America/New_York"
        >
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="ISO UTC" />
          </ResponsiveDatePickerTrigger>
        </ResponsiveDatePicker>

        <ResponsiveDatePicker
          name="custom"
          formValueFormat={(d, { timeZone }) =>
            `${timeZone ?? "local"}:${d.getUTCFullYear()}`
          }
          defaultValue={utcBoundary}
          timeZone="America/New_York"
        >
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="Custom" />
          </ResponsiveDatePickerTrigger>
        </ResponsiveDatePicker>

        <ResponsiveDateRangePicker
          startName="rangeFrom"
          endName="rangeTo"
          defaultValue={{ from: utcBoundary, to: endBoundary }}
          timeZone="America/New_York"
        >
          <ResponsiveDateRangePickerTrigger
            render={<Button variant="outline" />}
          >
            <ResponsiveDateRangePickerValue placeholder="Range" />
          </ResponsiveDateRangePickerTrigger>
        </ResponsiveDateRangePicker>
      </form>,
    )

    const formEl = screen
      .getByTestId("formats-form")
      .element() as HTMLFormElement
    const fd = new FormData(formEl)
    expect(fd.get("isoDate")).toBe("2026-03-14")
    expect(fd.get("isoUtc")).toBe("2026-03-15T01:30:00.000Z")
    expect(fd.get("custom")).toBe("America/New_York:2026")
    expect(fd.get("rangeFrom")).toBe("2026-03-14")
    expect(fd.get("rangeTo")).toBe("2026-03-19")

    const results = await runAxe(screen.container)
    expect(results.violations).toHaveLength(0)
  })

  it("enforces the 4-state D1 HTML form attribute matrix across FormData, checkValidity, and reset", async () => {
    const d1 = new Date(2026, 4, 10)
    const d2 = new Date(2026, 4, 20)

    function MatrixHarness() {
      const associatedRef = useRef<HTMLInputElement | null>(null)
      const dissociatedRef = useRef<HTMLInputElement | null>(null)
      const externalRef = useRef<HTMLInputElement | null>(null)
      const missingRef = useRef<HTMLInputElement | null>(null)

      return (
        <div>
          <form id="external-form" data-testid="external-form">
            <button type="reset" data-testid="reset-external">
              Reset external
            </button>
          </form>

          <form id="ancestor-form" data-testid="ancestor-form">
            <ResponsiveDatePicker
              name="associated"
              defaultValue={d1}
              required
              inputRef={associatedRef}
            >
              <ResponsiveDatePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="Associated" />
              </ResponsiveDatePickerTrigger>
              <ResponsiveDatePickerContent>
                <ResponsiveDatePickerHeader>
                  <ResponsiveDatePickerTitle>Assoc</ResponsiveDatePickerTitle>
                </ResponsiveDatePickerHeader>
                <ResponsiveDatePickerCalendar />
              </ResponsiveDatePickerContent>
            </ResponsiveDatePicker>

            <ResponsiveDatePicker
              name="dissociated"
              form=""
              required
              inputRef={dissociatedRef}
            >
              <ResponsiveDatePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="Dissociated" />
              </ResponsiveDatePickerTrigger>
            </ResponsiveDatePicker>

            <ResponsiveDatePicker
              name="external"
              form="external-form"
              defaultValue={d2}
              required
              inputRef={externalRef}
            >
              <ResponsiveDatePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="External" />
              </ResponsiveDatePickerTrigger>
            </ResponsiveDatePicker>

            <ResponsiveDatePicker
              name="missing"
              form="missing-id"
              required
              inputRef={missingRef}
            >
              <ResponsiveDatePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="Missing" />
              </ResponsiveDatePickerTrigger>
            </ResponsiveDatePicker>

            <button type="reset" data-testid="reset-ancestor">
              Reset ancestor
            </button>
          </form>
        </div>
      )
    }

    const screen = await render(<MatrixHarness />)
    const ancestorForm = screen
      .getByTestId("ancestor-form")
      .element() as HTMLFormElement
    const externalForm = screen
      .getByTestId("external-form")
      .element() as HTMLFormElement

    const associatedInput = ancestorForm.querySelector<HTMLInputElement>(
      'input[name="associated"]',
    )!
    const dissociatedInput = ancestorForm.querySelector<HTMLInputElement>(
      'input[name="dissociated"]',
    )!
    const externalInput = ancestorForm.querySelector<HTMLInputElement>(
      'input[name="external"]',
    )!
    const missingInput = ancestorForm.querySelector<HTMLInputElement>(
      'input[name="missing"]',
    )!

    expect(associatedInput.form).toBe(ancestorForm)
    expect(dissociatedInput.form).toBeNull()
    expect(externalInput.form).toBe(externalForm)
    expect(missingInput.form).toBeNull()

    const ancestorFd = new FormData(ancestorForm)
    expect(ancestorFd.get("associated")).toBe("2026-05-10")
    expect(ancestorFd.get("dissociated")).toBeNull()
    expect(ancestorFd.get("external")).toBeNull()
    expect(ancestorFd.get("missing")).toBeNull()

    const externalFd = new FormData(externalForm)
    expect(externalFd.get("external")).toBe("2026-05-20")
    expect(externalFd.get("associated")).toBeNull()

    // Empty dissociated & missing required inputs MUST NOT invalidate ancestorForm!
    expect(ancestorForm.checkValidity()).toBe(true)
    expect(externalForm.checkValidity()).toBe(true)

    // Modify associated value, then reset ancestor form -> restores defaultValue
    await userEvent.click(screen.getByRole("button", { name: /May 10, 2026/ }))
    await userEvent.click(page.getByRole("button", { name: /May 15, 2026/ }))
    expect(new FormData(ancestorForm).get("associated")).toBe("2026-05-15")

    await userEvent.click(screen.getByTestId("reset-ancestor"))
    await waitForTick()
    expect(new FormData(ancestorForm).get("associated")).toBe("2026-05-10")
  })

  it("keeps committed complete range intact during staged drafts and enforces setCustomValidity on Partial Selection", async () => {
    const committedA: DateRange = {
      from: new Date(2026, 6, 5),
      to: new Date(2026, 6, 10),
    }

    function RangeFormHarness() {
      const [committed, setCommitted] = useState<DateRange | undefined>(
        committedA,
      )
      return (
        <div>
          <form data-testid="committed-range-form">
            <ResponsiveDateRangePicker
              startName="fromA"
              endName="toA"
              value={committed}
              onValueChange={setCommitted}
              commitMode="staged"
              defaultOpen
            >
              <ResponsiveDateRangePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDateRangePickerValue placeholder="Range A" />
              </ResponsiveDateRangePickerTrigger>
              <ResponsiveDateRangePickerContent>
                <ResponsiveDateRangePickerHeader>
                  <ResponsiveDateRangePickerTitle>
                    Staged range
                  </ResponsiveDateRangePickerTitle>
                </ResponsiveDateRangePickerHeader>
                <ResponsiveDateRangePickerCalendar numberOfMonths={1} />
                <ResponsiveDateRangePickerFooter>
                  <ResponsiveDateRangePickerApply />
                </ResponsiveDateRangePickerFooter>
              </ResponsiveDateRangePickerContent>
            </ResponsiveDateRangePicker>
          </form>
        </div>
      )
    }

    const screenA = await render(<RangeFormHarness />)
    const formA = screenA
      .getByTestId("committed-range-form")
      .element() as HTMLFormElement

    // Click July 12 (stages partial draft B) -> hidden proxies MUST still submit committed A!
    await userEvent.click(page.getByRole("button", { name: /July 12, 2026/ }))
    let fdA = new FormData(formA)
    expect(fdA.get("fromA")).toBe("2026-07-05")
    expect(fdA.get("toA")).toBe("2026-07-10")
    expect(formA.checkValidity()).toBe(true)

    // Click July 18 (stages complete draft B before Apply) -> still submits committed A!
    await userEvent.click(page.getByRole("button", { name: /July 18, 2026/ }))
    fdA = new FormData(formA)
    expect(fdA.get("fromA")).toBe("2026-07-05")
    expect(fdA.get("toA")).toBe("2026-07-10")

    // Click Apply -> now commits B!
    await userEvent.click(page.getByRole("button", { name: "Apply" }))
    fdA = new FormData(formA)
    expect(fdA.get("fromA")).toBe("2026-07-12")
    expect(fdA.get("toA")).toBe("2026-07-18")
    await screenA.unmount()

    // Partial selection on an empty range submits "" and fails checkValidity via setCustomValidity
    const screenB = await render(
      <form data-testid="partial-range-form">
        <ResponsiveDateRangePicker
          startName="fromB"
          endName="toB"
          defaultMonth={new Date(2026, 6, 1)}
          defaultOpen
        >
          <ResponsiveDateRangePickerTrigger
            render={<Button variant="outline" />}
          >
            <ResponsiveDateRangePickerValue placeholder="Empty range" />
          </ResponsiveDateRangePickerTrigger>
          <ResponsiveDateRangePickerContent>
            <ResponsiveDateRangePickerHeader>
              <ResponsiveDateRangePickerTitle>
                Partial range
              </ResponsiveDateRangePickerTitle>
            </ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerCalendar numberOfMonths={1} />
          </ResponsiveDateRangePickerContent>
        </ResponsiveDateRangePicker>
      </form>,
    )

    const formB = screenB
      .getByTestId("partial-range-form")
      .element() as HTMLFormElement
    await userEvent.click(page.getByRole("button", { name: /July 14, 2026/ }))

    const fdB = new FormData(formB)
    expect(fdB.get("fromB")).toBe("")
    expect(fdB.get("toB")).toBe("")
    expect(formB.checkValidity()).toBe(false)

    // Completing the range clears customValidity
    await userEvent.click(page.getByRole("button", { name: /July 19, 2026/ }))
    expect(formB.checkValidity()).toBe(true)
    const fdComplete = new FormData(formB)
    expect(fdComplete.get("fromB")).toBe("2026-07-14")
    expect(fdComplete.get("toB")).toBe("2026-07-19")
  })

  it("focuses trigger on required validation, supports label htmlFor, disabled/readOnly/closeOnCommit, locales, and hooks", async () => {
    const onValueChange = vi.fn()
    const dInitial = new Date(2026, 5, 10)
    const dNext = new Date(2026, 5, 22)

    function HookControls() {
      const picker = useDatePicker()
      return (
        <div>
          <span data-testid="hook-open">{String(picker.state.open)}</span>
          <button
            type="button"
            data-testid="hook-set-value"
            onClick={() => picker.actions.setValue(dNext)}
          >
            Hook setValue
          </button>
          <button
            type="button"
            data-testid="hook-open-btn"
            onClick={() => picker.actions.setOpen(true)}
          >
            Hook open
          </button>
        </div>
      )
    }

    function RangeHookProbe() {
      const rangePicker = useDateRangePicker()
      return (
        <span data-testid="range-hook-partial">
          {String(rangePicker.state.isPartial)}
        </span>
      )
    }

    function ControlledResetHarness() {
      const [val, setVal] = useState<Date | undefined>(dInitial)
      return (
        <main>
          <form data-testid="ctrl-form">
            <label htmlFor="required-date">Required date</label>
            <ResponsiveDatePicker id="required-date" name="reqDate" required>
              <ResponsiveDatePickerTrigger
                data-testid="req-trigger"
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="Pick required" />
              </ResponsiveDatePickerTrigger>
            </ResponsiveDatePicker>

            <ResponsiveDatePicker
              name="ctrlDate"
              value={val}
              onValueChange={(next) => {
                setVal(next)
                onValueChange(next)
              }}
              commitMode="staged"
              closeOnCommit={false}
              locale="fr-FR"
            >
              <HookControls />
              <ResponsiveDatePickerTrigger
                data-testid="ctrl-trigger"
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="French BCP 47" />
              </ResponsiveDatePickerTrigger>
              <ResponsiveDatePickerContent>
                <ResponsiveDatePickerHeader>
                  <ResponsiveDatePickerTitle>Choisir</ResponsiveDatePickerTitle>
                </ResponsiveDatePickerHeader>
                <ResponsiveDatePickerCalendar />
                <ResponsiveDatePickerFooter>
                  <ResponsiveDatePickerApply />
                </ResponsiveDatePickerFooter>
              </ResponsiveDatePickerContent>
            </ResponsiveDatePicker>

            <ResponsiveDatePicker
              readOnly
              aria-invalid
              defaultValue={dInitial}
              locale={fr}
            >
              <ResponsiveDatePickerTrigger
                data-testid="readonly-trigger"
                render={<Button variant="outline" />}
              >
                <ResponsiveDatePickerValue placeholder="Readonly" />
              </ResponsiveDatePickerTrigger>
              <ResponsiveDatePickerContent>
                <ResponsiveDatePickerHeader>
                  <ResponsiveDatePickerTitle>Blocked</ResponsiveDatePickerTitle>
                </ResponsiveDatePickerHeader>
                <ResponsiveDatePickerCalendar />
              </ResponsiveDatePickerContent>
            </ResponsiveDatePicker>

            <ResponsiveDateRangePicker
              defaultValue={{ from: dInitial, to: undefined }}
            >
              <RangeHookProbe />
              <ResponsiveDateRangePickerTrigger
                render={<Button variant="outline" />}
              >
                <ResponsiveDateRangePickerValue placeholder="Range hook" />
              </ResponsiveDateRangePickerTrigger>
            </ResponsiveDateRangePicker>

            <button type="reset" data-testid="ctrl-reset">
              Reset
            </button>
          </form>
        </main>
      )
    }

    const screen = await render(<ControlledResetHarness />)
    const formEl = screen.getByTestId("ctrl-form").element() as HTMLFormElement
    const reqTrigger = screen
      .getByTestId("req-trigger")
      .element() as HTMLElement

    // 1. <label htmlFor="required-date"> focuses trigger
    await userEvent.click(screen.getByText("Required date"))
    expect(document.activeElement).toBe(reqTrigger)

    // 2. HTML5 required validation redirects focus onto reqTrigger on invalid event
    const reqProxy = formEl.querySelector<HTMLInputElement>(
      'input[name="reqDate"]',
    )!
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(reqProxy.checkValidity()).toBe(false)
    expect(document.activeElement).toBe(reqTrigger)

    // 3. BCP 47 string locale="fr-FR" formats value in French; Partial<Locale> fr formats too
    expect(screen.getByTestId("ctrl-trigger").element().textContent).toMatch(
      /juin/i,
    )
    expect(
      screen.getByTestId("readonly-trigger").element().textContent,
    ).toMatch(/juin/i)
    expect(
      screen
        .getByTestId("readonly-trigger")
        .element()
        .getAttribute("aria-invalid"),
    ).toBe("true")
    expect(
      screen
        .getByTestId("readonly-trigger")
        .element()
        .hasAttribute("data-readonly"),
    ).toBe(true)

    // 4. readOnly prevents overlay opening
    await userEvent.click(screen.getByTestId("readonly-trigger"))
    expect(document.querySelector('[role="dialog"]')).toBeNull()

    // 5. useDatePicker() hook actions & closeOnCommit={false}
    await userEvent.click(screen.getByTestId("hook-open-btn"))
    await expect
      .element(screen.getByTestId("hook-open"))
      .toHaveTextContent("true")
    await userEvent.click(page.getByRole("button", { name: /June 15, 2026/ }))
    await userEvent.click(page.getByRole("button", { name: "Apply" }))
    // closeOnCommit={false} keeps popover open!
    await expect
      .element(screen.getByTestId("hook-open"))
      .toHaveTextContent("true")

    // Controlled <form> reset discards any draft and keeps controlled value intact
    await userEvent.click(page.getByRole("button", { name: /June 18, 2026/ }))
    await userEvent.click(screen.getByTestId("ctrl-reset"))
    await waitForTick()
    expect(new FormData(formEl).get("ctrlDate")).toBe("2026-06-15")

    // Hook setValue commits directly
    await userEvent.click(screen.getByTestId("hook-set-value"))
    expect(new FormData(formEl).get("ctrlDate")).toBe("2026-06-22")

    // Range hook reports isPartial=true for incomplete range
    await expect
      .element(screen.getByTestId("range-hook-partial"))
      .toHaveTextContent("true")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toHaveLength(0)
  })

  it("keeps useDatePicker actions.setOpen(true) idempotent when already open", async () => {
    const onOpenChange = vi.fn()
    let setOpenAction: ((next: boolean) => void) | undefined

    function OpenIdempotencyProbe() {
      const picker = useDatePicker()
      setOpenAction = picker.actions.setOpen
      return null
    }

    await render(
      <main>
        <ResponsiveDatePicker open onOpenChange={onOpenChange}>
          <OpenIdempotencyProbe />
          <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
            <ResponsiveDatePickerValue placeholder="Already open" />
          </ResponsiveDatePickerTrigger>
        </ResponsiveDatePicker>
      </main>,
    )

    setOpenAction?.(true)
    await waitForTick()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("does not leak uncommitted staged partial range into form checkValidity on an optional empty range picker", async () => {
    const screen = await render(
      <form data-testid="staged-empty-range-form">
        <ResponsiveDateRangePicker
          startName="stagedFrom"
          endName="stagedTo"
          commitMode="staged"
          defaultMonth={new Date(2026, 6, 1)}
          defaultOpen
        >
          <ResponsiveDateRangePickerTrigger
            render={<Button variant="outline" />}
          >
            <ResponsiveDateRangePickerValue placeholder="Optional staged range" />
          </ResponsiveDateRangePickerTrigger>
          <ResponsiveDateRangePickerContent>
            <ResponsiveDateRangePickerHeader>
              <ResponsiveDateRangePickerTitle>
                Staged empty range
              </ResponsiveDateRangePickerTitle>
            </ResponsiveDateRangePickerHeader>
            <ResponsiveDateRangePickerCalendar numberOfMonths={1} />
            <ResponsiveDateRangePickerFooter>
              <ResponsiveDateRangePickerApply />
            </ResponsiveDateRangePickerFooter>
          </ResponsiveDateRangePickerContent>
        </ResponsiveDateRangePicker>
      </form>,
    )

    const formEl = screen
      .getByTestId("staged-empty-range-form")
      .element() as HTMLFormElement

    // Selecting only a start date in staged mode creates an uncommitted Staged Draft;
    // it must NOT invalidate the optional form before Apply is clicked.
    await userEvent.click(page.getByRole("button", { name: /July 14, 2026/ }))
    const fd = new FormData(formEl)
    expect(fd.get("stagedFrom")).toBe("")
    expect(fd.get("stagedTo")).toBe("")
    expect(formEl.checkValidity()).toBe(true)
  })
})
