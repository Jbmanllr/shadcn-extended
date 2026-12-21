// @vitest-environment jsdom
import { act, useState } from "react"
import { createPortal } from "react-dom"
import { parseDate, parseZonedDateTime, Time } from "@internationalized/date"
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest"

import {
  DatePicker,
  DatePickerContent,
  DatePickerField,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"
import {
  DateTimePicker,
  DateTimePickerDateField,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  TemporalPicker,
  TemporalPickerDescription,
  TemporalPickerPanel,
  TemporalPickerTitle,
  TemporalPickerTrigger,
  useTemporalPicker,
} from "@/components/ui/shadcn-extended/temporal-picker"
import {
  TimePicker,
  TimePickerApply,
  TimePickerContent,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  type TimeRange,
} from "@/components/ui/shadcn-extended/time-range-picker"
import { createTestRoot } from "../../../setup/react-client"

// EventTarget matches listener identity and capture. Passive and once do not
// affect removal. Only a removal after this registration counts.
function observeListeners(target: EventTarget) {
  const added = vi.spyOn(target, "addEventListener").mock
  const removed = vi.spyOn(target, "removeEventListener").mock

  function captures(options?: boolean | EventListenerOptions) {
    return typeof options === "boolean" ? options : (options?.capture ?? false)
  }

  return function registrations(type: string) {
    return added.calls.flatMap(([name, listener, options], index) => {
      if (name !== type) return []
      const capture = captures(options)
      const released = removed.calls.some(
        ([event, callback, cleanup], removal) =>
          event === type &&
          callback === listener &&
          captures(cleanup) === capture &&
          removed.invocationCallOrder[removal]! >
            added.invocationCallOrder[index]!,
      )
      return [{ capture, released }]
    })
  }
}

beforeEach(() => {
  if (typeof globalThis.CSS?.escape !== "function") {
    vi.stubGlobal("CSS", {
      escape: (value: string) => value.replaceAll(/([^\w-])/g, "\\$1"),
    })
  }
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it("follows the native form owner across late mounts, replacements and shadow roots", async () => {
  vi.useFakeTimers()
  let lastResetKey = 0
  let setDraftRef: ((next: [Time, Time]) => void) | null = null
  const root = createTestRoot()
  const host = document.createElement("div")
  const shadow = host.attachShadow({ mode: "open" })
  const documentListeners = observeListeners(document)
  const shadowListeners = observeListeners(shadow)

  function Probe() {
    const { resetKey, setDraft } = useTemporalPicker<
      [Time, Time],
      [Time, Time] | null
    >()
    lastResetKey = resetKey
    setDraftRef = setDraft
    return null
  }

  function Range({ target }: { target: HTMLElement }) {
    return createPortal(
      <TemporalPicker<[Time, Time], [Time, Time] | null>
        slot="time-range-picker"
        form="booking"
        startName="start"
        endName="end"
        defaultValue={[new Time(9), new Time(18)]}
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={([s, e]) => `${s.toString()}-${e.toString()}`}
        serialize={(v) => (v ? [v[0].toString(), v[1].toString()] : ["", ""])}
      >
        <Probe />
      </TemporalPicker>,
      target,
    )
  }

  const ancestor = document.createElement("form")
  document.body.append(ancestor, host)
  onTestFinished(() => {
    ancestor.remove()
    host.remove()
  })
  await root.render(<Range target={ancestor} />)
  const first = ancestor.querySelector<HTMLInputElement>("input")!
  expect(first.form).toBeNull()
  expect(first.value).toBe("09:00:00")

  const wrong = document.createElement("div")
  wrong.id = "booking"
  root.container.append(wrong)
  expect(first.form).toBeNull()
  ancestor.reset()
  vi.advanceTimersByTime(0)
  expect(lastResetKey).toBe(0)

  const original = document.createElement("form")
  original.id = "booking"
  wrong.replaceWith(original)
  expect(first.form).toBe(original)
  act(() => {
    setDraftRef!([new Time(10), new Time(19)])
  })
  expect(first.value).toBe("10:00:00")
  original.reset()
  expect(lastResetKey).toBe(0)
  act(() => {
    vi.advanceTimersByTime(0)
  })
  expect(lastResetKey).toBe(1)
  expect(first.value).toBe("09:00:00")

  const replacement = document.createElement("form")
  replacement.id = "booking"
  original.before(replacement)
  expect(first.form).toBe(replacement)
  original.reset()
  replacement.addEventListener("reset", (event) => event.preventDefault(), {
    once: true,
  })
  replacement.reset()
  act(() => {
    vi.advanceTimersByTime(0)
  })
  expect(lastResetKey).toBe(1)
  replacement.reset()
  act(() => {
    vi.advanceTimersByTime(0)
  })
  expect(lastResetKey).toBe(2)

  const shadowContainer = shadow.appendChild(document.createElement("div"))
  await root.render(<Range target={shadowContainer} />)
  const shadowProxy = shadow.querySelector<HTMLInputElement>("input")!
  expect(shadowProxy.form).toBeNull()
  const shadowForm = document.createElement("form")
  shadowForm.id = "booking"
  shadow.append(shadowForm)
  expect(shadowProxy.form).toBe(shadowForm)
  act(() => {
    setDraftRef!([new Time(11), new Time(20)])
  })
  expect(shadowProxy.value).toBe("11:00:00")
  const shadowResetKeyBefore = lastResetKey
  replacement.reset()
  act(() => {
    vi.advanceTimersByTime(0)
  })
  expect(lastResetKey).toBe(shadowResetKeyBefore)
  expect(shadowProxy.value).toBe("11:00:00")
  shadowForm.reset()
  act(() => {
    vi.advanceTimersByTime(0)
  })
  expect(lastResetKey).toBe(shadowResetKeyBefore + 1)
  expect(shadowProxy.value).toBe("09:00:00")

  shadowForm.reset()
  root.unmount()
  vi.advanceTimersByTime(0)
  expect(lastResetKey).toBe(shadowResetKeyBefore + 1)
  for (const listeners of [documentListeners, shadowListeners]) {
    const registrations = listeners("reset")
    expect(registrations.length).toBeGreaterThan(0)
    for (const registration of registrations) {
      expect(registration.released).toBe(true)
    }
  }
})

it("keeps validation alert reportId unique across closed and open transitions on inline panels", async () => {
  const root = createTestRoot()
  let setDraftRef: ((next: string | null) => void) | null = null

  function DraftHarness() {
    setDraftRef = useTemporalPicker<string, string | null>().setDraft
    return null
  }

  function Harness({ open }: { readonly open: boolean }) {
    return (
      <TemporalPicker<string, string | null>
        slot="time-picker"
        name="meeting"
        required
        open={open}
        onOpenChange={() => {}}
        toDraft={(v) => v}
        resolve={(v) =>
          v === "bad" ? { value: null, error: "Invalid time." } : { value: v }
        }
        format={(v) => v}
        serialize={(v) => v ?? ""}
      >
        <TemporalPickerTrigger>Pick time</TemporalPickerTrigger>
        <TemporalPickerPanel aria-label="Meeting">
          <DraftHarness />
        </TemporalPickerPanel>
      </TemporalPicker>
    )
  }

  await root.render(<Harness open={false} />)
  const proxy = root.container.querySelector<HTMLInputElement>(
    '[data-slot="picker-form-field"]',
  )!
  const trigger = root.container.querySelector<HTMLButtonElement>("button")!
  const panel = root.container.querySelector<HTMLDivElement>(
    '[data-slot="time-picker-panel"]',
  )!

  // Before form validation is reported, an invalid draft shows inside the panel with no reportId.
  act(() => {
    setDraftRef!("bad")
  })
  const draftAlerts = root.container.querySelectorAll('[role="alert"]')
  expect(draftAlerts).toHaveLength(1)
  expect(draftAlerts[0]?.textContent).toBe("Invalid time.")
  expect(draftAlerts[0]?.hasAttribute("id")).toBe(false)
  expect(panel.contains(draftAlerts[0]!)).toBe(true)

  // Clear invalid draft back to empty so required validation reports "Choose a value."
  act(() => {
    setDraftRef!(null)
  })
  expect(root.container.querySelectorAll('[role="alert"]')).toHaveLength(0)

  // Focusing the form proxy triggers reported validation while closed:
  // exactly one alert with reportId exists (closed-state alert outside panel).
  act(() => {
    proxy.focus()
  })
  const closedAlerts = root.container.querySelectorAll('[role="alert"]')
  expect(closedAlerts).toHaveLength(1)
  const reportId = closedAlerts[0]!.getAttribute("id")
  expect(reportId).toBeTruthy()
  expect(closedAlerts[0]!.textContent).toBe("Choose a value.")
  expect(panel.contains(closedAlerts[0]!)).toBe(false)
  expect(trigger.getAttribute("aria-describedby")).toBe(reportId)
  expect(panel.getAttribute("aria-errormessage")).toBe(reportId)
  expect(root.container.querySelectorAll(`[id="${reportId}"]`)).toHaveLength(1)

  // Opening moves the single reportId alert inside the panel with zero duplicate IDs.
  await root.render(<Harness open={true} />)
  const openAlerts = root.container.querySelectorAll('[role="alert"]')
  expect(openAlerts).toHaveLength(1)
  expect(openAlerts[0]!.getAttribute("id")).toBe(reportId)
  expect(openAlerts[0]!.textContent).toBe("Choose a value.")
  expect(panel.contains(openAlerts[0]!)).toBe(true)
  expect(root.container.querySelectorAll(`[id="${reportId}"]`)).toHaveLength(1)
})

it("stacks inline panel title and description IDs, restores overrides, and cleans up on unmount", async () => {
  const root = createTestRoot()

  function PanelHarness({
    showSecondTitle = false,
    showDescription = true,
    ariaLabelledBy,
    ariaDescribedBy,
  }: {
    readonly showSecondTitle?: boolean
    readonly showDescription?: boolean
    readonly ariaLabelledBy?: string
    readonly ariaDescribedBy?: string
  }) {
    return (
      <TemporalPicker<string, string | null>
        slot="time-picker"
        toDraft={(v) => v}
        resolve={(v) => ({ value: v })}
        format={(v) => v}
        serialize={(v) => v ?? ""}
      >
        <TemporalPickerPanel
          aria-labelledby={ariaLabelledBy}
          aria-describedby={ariaDescribedBy}
        >
          <TemporalPickerTitle id="primary-title">Primary</TemporalPickerTitle>
          {showSecondTitle && (
            <TemporalPickerTitle id="secondary-title">
              Secondary
            </TemporalPickerTitle>
          )}
          {showDescription && (
            <TemporalPickerDescription id="primary-desc">
              Details
            </TemporalPickerDescription>
          )}
        </TemporalPickerPanel>
      </TemporalPicker>
    )
  }

  await root.render(<PanelHarness />)
  const panel = root.container.querySelector<HTMLDivElement>(
    '[data-slot="time-picker-panel"]',
  )!
  expect(panel.getAttribute("aria-labelledby")).toBe("primary-title")
  expect(panel.getAttribute("aria-describedby")).toBe("primary-desc")

  // Mounting a second title pushes onto the LIFO stack; unmounting restores the first.
  await root.render(<PanelHarness showSecondTitle />)
  expect(panel.getAttribute("aria-labelledby")).toBe("secondary-title")
  await root.render(<PanelHarness showSecondTitle={false} />)
  expect(panel.getAttribute("aria-labelledby")).toBe("primary-title")

  // Explicit ARIA overrides take precedence and restore registered IDs when cleared.
  await root.render(
    <PanelHarness
      ariaLabelledBy="manual-title"
      ariaDescribedBy="manual-desc"
    />,
  )
  expect(panel.getAttribute("aria-labelledby")).toBe("manual-title")
  expect(panel.getAttribute("aria-describedby")).toBe("manual-desc")
  await root.render(<PanelHarness />)
  expect(panel.getAttribute("aria-labelledby")).toBe("primary-title")
  expect(panel.getAttribute("aria-describedby")).toBe("primary-desc")

  // Unmounting the description removes aria-describedby cleanly.
  await root.render(<PanelHarness showDescription={false} />)
  expect(panel.hasAttribute("aria-describedby")).toBe(false)
})

it("ignores WebKit IME keyCode=229 Escape on open temporal pickers and preserves Staged Draft", async () => {
  const onOpenChange = vi.fn()
  const onCancel = vi.fn()
  const initialDate = parseDate("2026-07-14")
  const stagedDate = parseDate("2026-07-20")
  const probe: {
    setDraft: ((next: typeof initialDate | null) => void) | null
    draft: typeof initialDate | null
  } = {
    setDraft: null,
    draft: null,
  }

  function DraftProbe() {
    const picker = useTemporalPicker<
      typeof initialDate,
      typeof initialDate | null
    >()
    probe.setDraft = picker.setDraft
    probe.draft = picker.draft
    return null
  }

  const root = createTestRoot()
  await root.render(
    <DatePicker
      locale="en-US"
      commitMode="staged"
      defaultOpen
      defaultValue={initialDate}
      onOpenChange={onOpenChange}
      onCancel={onCancel}
    >
      <DatePickerTrigger>
        <DatePickerValue />
      </DatePickerTrigger>
      <DatePickerContent>
        <DatePickerField aria-label="Travel date" />
        <DraftProbe />
      </DatePickerContent>
    </DatePicker>,
  )

  const popup = document.querySelector<HTMLElement>(
    '[data-slot="popover-content"]',
  )
  expect(popup).not.toBeNull()
  act(() => {
    probe.setDraft?.(stagedDate)
  })
  expect(probe.draft?.toString()).toBe("2026-07-20")

  // Dispatch WebKit IME keyCode=229 Escape on popup and document — picker must stay open & keep Staged Draft.
  await act(async () => {
    popup!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    )
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    )
    await Promise.resolve()
  })

  expect(onOpenChange).not.toHaveBeenCalled()
  expect(onCancel).not.toHaveBeenCalled()
  expect(document.querySelector('[data-slot="popover-content"]')).not.toBeNull()
  expect(probe.draft?.toString()).toBe("2026-07-20")

  // Non-composing Escape still dismisses and discards the Staged Draft.
  await act(async () => {
    popup!.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
    )
    await Promise.resolve()
  })

  expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  expect(onCancel).toHaveBeenCalledTimes(1)
})

it("resolves Base UI function-form className on TemporalPickerTitle and TemporalPickerDescription for both popover and inline panels", async () => {
  // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
  const titleClassName = () => "tracking-tight"
  // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
  const descriptionClassName = () => "italic"

  const inlineRoot = createTestRoot()
  await inlineRoot.render(
    <TemporalPicker<string, string | null>
      slot="time-picker"
      toDraft={(v) => v}
      resolve={(v) => ({ value: v })}
      format={(v) => v}
      serialize={(v) => v ?? ""}
    >
      <TemporalPickerPanel>
        <TemporalPickerTitle className={titleClassName}>
          Inline title
        </TemporalPickerTitle>
        <TemporalPickerDescription className={descriptionClassName}>
          Inline description
        </TemporalPickerDescription>
      </TemporalPickerPanel>
    </TemporalPicker>,
  )

  const inlineTitle = inlineRoot.container.querySelector(
    '[data-slot="time-picker-title"]',
  )
  const inlineDescription = inlineRoot.container.querySelector(
    '[data-slot="time-picker-description"]',
  )
  expect(inlineTitle?.className).toContain("tracking-tight")
  expect(inlineDescription?.className).toContain("italic")

  const popoverRoot = createTestRoot()
  await popoverRoot.render(
    <TemporalPicker<string, string | null>
      slot="time-picker"
      defaultOpen
      toDraft={(v) => v}
      resolve={(v) => ({ value: v })}
      format={(v) => v}
      serialize={(v) => v ?? ""}
    >
      <TemporalPickerTrigger>Open</TemporalPickerTrigger>
      <TemporalPickerTitle className={titleClassName}>
        Popover title
      </TemporalPickerTitle>
      <TemporalPickerDescription className={descriptionClassName}>
        Popover description
      </TemporalPickerDescription>
    </TemporalPicker>,
  )

  const popoverTitle = popoverRoot.container.querySelector(
    '[data-slot="popover-title"]',
  )
  const popoverDescription = popoverRoot.container.querySelector(
    '[data-slot="popover-description"]',
  )
  expect(popoverTitle?.className).toContain("tracking-tight")
  expect(popoverDescription?.className).toContain("italic")
})

it("blocks defaultOpen when disabled, closes an open uncontrolled popover on disabled=true without reopening, and suppresses controlled open while disabled", async () => {
  // 1. defaultOpen={true} + disabled={true} stays closed on initial mount and after re-enabling.
  const onInitialOpenChange = vi.fn()
  const initialRoot = createTestRoot()
  const renderInitial = (disabled: boolean) =>
    initialRoot.render(
      <TimePicker
        defaultOpen
        disabled={disabled}
        hourCycle={24}
        onOpenChange={onInitialOpenChange}
      >
        <TimePickerTrigger>
          <TimePickerValue placeholder="Pick time" />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerSlots aria-label="Times" />
        </TimePickerContent>
      </TimePicker>,
    )

  await renderInitial(true)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  await renderInitial(false)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  expect(onInitialOpenChange).not.toHaveBeenCalled()
  initialRoot.unmount()

  // 2. Open uncontrolled staged popover closes on disabled=true, discards stale draft silently, and stays closed when re-enabled.
  const onUncontrolledOpenChange = vi.fn()
  const onUncontrolledCancel = vi.fn()
  const onUncontrolledValueChange = vi.fn()
  const uncontrolledRoot = createTestRoot()
  const renderUncontrolled = (disabled: boolean) =>
    uncontrolledRoot.render(
      <TimePicker
        defaultOpen
        disabled={disabled}
        commitMode="staged"
        defaultValue={new Time(9, 0)}
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(12, 0)}
        onOpenChange={onUncontrolledOpenChange}
        onCancel={onUncontrolledCancel}
        onValueChange={onUncontrolledValueChange}
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerSlots aria-label="Uncontrolled times" />
        </TimePickerContent>
      </TimePicker>,
    )

  await renderUncontrolled(false)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).not.toBeNull()
  const slot10 = Array.from(
    document.body.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "10:00")!
  act(() => {
    slot10.click()
  })
  expect(
    document.body.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("10:00")

  await renderUncontrolled(true)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  expect(onUncontrolledOpenChange).not.toHaveBeenCalled()
  expect(onUncontrolledCancel).not.toHaveBeenCalled()
  expect(onUncontrolledValueChange).not.toHaveBeenCalled()

  // Re-enabling stays closed; manually reopening starts clean at committed 09:00.
  await renderUncontrolled(false)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  act(() => {
    uncontrolledRoot.container
      .querySelector<HTMLButtonElement>('[data-slot="popover-trigger"]')!
      .click()
  })
  expect(
    document.body.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("09:00")
  uncontrolledRoot.unmount()

  // 3. Controlled open={true} is suppressed while disabled={true} and resumes when disabled={false}.
  const onControlledCancel = vi.fn()
  const controlledRoot = createTestRoot()
  const renderControlled = (open: boolean, disabled: boolean) =>
    controlledRoot.render(
      <TimePicker
        open={open}
        disabled={disabled}
        commitMode="staged"
        defaultValue={new Time(9, 0)}
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(12, 0)}
        onCancel={onControlledCancel}
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerSlots aria-label="Controlled times" />
        </TimePickerContent>
      </TimePicker>,
    )

  await renderControlled(true, true)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  await renderControlled(true, false)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).not.toBeNull()
  const controlledSlot11 = Array.from(
    document.body.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "11:00")!
  act(() => {
    controlledSlot11.click()
  })
  expect(
    document.body.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("11:00")
  await renderControlled(true, true)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  expect(onControlledCancel).not.toHaveBeenCalled()
  await renderControlled(true, false)
  expect(
    document.body.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("09:00")
})

it("resets stale staged and partial drafts on external controlled value changes while preserving equal re-renders and re-entrant drafts", async () => {
  // 1. Inline staged TimePicker: equal re-render preserves draft; external value change syncs controls cleanly.
  const onTimeCancel = vi.fn()
  let setControlledTime!: (next: Time | null) => void
  let bumpTick!: () => void

  function StagedTimeHarness() {
    const [value, setValue] = useState<Time | null>(new Time(9, 0))
    const [tick, setTick] = useState(0)
    setControlledTime = setValue
    bumpTick = () => setTick((n) => n + 1)
    return (
      <div data-tick={tick}>
        <TimePicker
          value={value ? new Time(value.hour, value.minute) : null}
          onValueChange={setValue}
          onCancel={onTimeCancel}
          commitMode="staged"
          hourCycle={24}
          minuteStep={30}
          minValue={new Time(9, 0)}
          maxValue={new Time(12, 0)}
        >
          <TimePickerPanel>
            <TimePickerSlots aria-label="Staged times" />
            <TimePickerApply />
            <TimePickerValue />
          </TimePickerPanel>
        </TimePicker>
      </div>
    )
  }

  const timeRoot = createTestRoot()
  await timeRoot.render(<StagedTimeHarness />)
  const getSelectedTime = () =>
    timeRoot.container.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent
  const clickTimeSlot = (label: string) => {
    const slot = Array.from(
      timeRoot.container.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((el) => el.textContent === label)!
    act(() => {
      slot.click()
    })
  }

  expect(getSelectedTime()).toBe("09:00")
  clickTimeSlot("10:00")
  expect(getSelectedTime()).toBe("10:00")

  // Re-rendering with a fresh but semantically identical Time(9, 0) preserves staged draft 10:00.
  act(() => {
    bumpTick()
  })
  expect(getSelectedTime()).toBe("10:00")

  // External update to 11:30 clears stale draft without calling onCancel.
  act(() => {
    setControlledTime(new Time(11, 30))
  })
  expect(
    timeRoot.container.querySelector('[data-slot="time-picker-value"]')
      ?.textContent,
  ).toBe("11:30")
  expect(getSelectedTime()).toBe("11:30")
  expect(onTimeCancel).not.toHaveBeenCalled()

  // Subsequent staged edits still work normally after external sync.
  clickTimeSlot("12:00")
  expect(getSelectedTime()).toBe("12:00")
  expect(
    timeRoot.container.querySelector('[data-slot="time-picker-value"]')
      ?.textContent,
  ).toBe("11:30")
  timeRoot.unmount()

  // 2. Inline immediate TimeRangePicker: external controlled range clears incomplete partial draft.
  let setControlledRange!: (next: TimeRange | null) => void

  function RangeHarness() {
    const [value, setValue] = useState<TimeRange | null>(null)
    setControlledRange = setValue
    return (
      <TimeRangePicker
        value={value}
        onValueChange={setValue}
        commitMode="immediate"
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(14, 0)}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerSlots bound="start" aria-label="Start times" />
          <TimeRangePickerSlots bound="end" aria-label="End times" />
        </TimeRangePickerPanel>
      </TimeRangePicker>
    )
  }

  const rangeRoot = createTestRoot()
  await rangeRoot.render(<RangeHarness />)
  const startList = rangeRoot.container.querySelector(
    '[aria-label="Start times"]',
  )!
  const endList = rangeRoot.container.querySelector('[aria-label="End times"]')!
  const start09 = Array.from(
    startList.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "09:00")!
  act(() => {
    start09.click()
  })
  expect(
    startList.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("09:00")

  act(() => {
    setControlledRange({ start: new Time(11, 0), end: new Time(13, 0) })
  })
  expect(
    startList.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("11:00")
  expect(
    endList.querySelector('[role="option"][aria-selected="true"]')?.textContent,
  ).toBe("13:00")
  rangeRoot.unmount()

  // 3. Inline staged DateTimePicker: external controlled ZonedDateTime clears dirty staged draft.
  const initialDt = parseZonedDateTime("2026-06-15T09:00+02:00[Europe/Paris]")
  const externalDt = parseZonedDateTime("2026-06-15T11:30+02:00[Europe/Paris]")
  let setControlledDt!: (next: typeof initialDt | null) => void

  function DateTimeHarness() {
    const [value, setValue] = useState<typeof initialDt | null>(initialDt)
    setControlledDt = setValue
    return (
      <DateTimePicker
        locale="en-GB"
        timeZone="Europe/Paris"
        hourCycle={24}
        minuteStep={30}
        minTime={new Time(9, 0)}
        maxTime={new Time(12, 0)}
        value={value}
        onValueChange={setValue}
        commitMode="staged"
      >
        <DateTimePickerPanel>
          <DateTimePickerDateField aria-label="Date" />
          <DateTimePickerTimeSlots aria-label="Slots" />
        </DateTimePickerPanel>
      </DateTimePicker>
    )
  }

  const dtRoot = createTestRoot()
  await dtRoot.render(<DateTimeHarness />)
  const getSelectedDtSlot = () =>
    dtRoot.container.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent
  expect(getSelectedDtSlot()).toBe("09:00")
  const dtSlot10 = Array.from(
    dtRoot.container.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "10:00")!
  act(() => {
    dtSlot10.click()
  })
  expect(getSelectedDtSlot()).toBe("10:00")

  act(() => {
    setControlledDt(externalDt)
  })
  expect(getSelectedDtSlot()).toBe("11:30")
  dtRoot.unmount()

  // 4. Controlled staged picker preserves a re-entrant setDraft made inside onValueChange.
  let reentrantSetDraft!: (next: Time | null) => void
  function ReentrantProbe() {
    reentrantSetDraft = useTemporalPicker<Time, Time | null>().setDraft
    return null
  }
  function ReentrantControlledHarness() {
    const [value, setValue] = useState<Time | null>(new Time(9, 0))
    return (
      <TimePicker
        value={value}
        commitMode="staged"
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(12, 0)}
        onValueChange={(next) => {
          setValue(next)
          if (next?.hour === 10) {
            reentrantSetDraft(new Time(12, 0))
          }
        }}
      >
        <TimePickerPanel>
          <TimePickerSlots aria-label="Reentrant times" />
          <TimePickerApply />
          <ReentrantProbe />
        </TimePickerPanel>
      </TimePicker>
    )
  }

  const reentrantRoot = createTestRoot()
  await reentrantRoot.render(<ReentrantControlledHarness />)
  const rSlot10 = Array.from(
    reentrantRoot.container.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "10:00")!
  act(() => {
    rSlot10.click()
  })
  act(() => {
    reentrantRoot.container
      .querySelector<HTMLButtonElement>('[data-slot="selection-commit-apply"]')!
      .click()
  })
  expect(
    reentrantRoot.container.querySelector(
      '[role="option"][aria-selected="true"]',
    )?.textContent,
  ).toBe("12:00")
})

it("applies transition-none to TemporalPickerContent while keeping keyframe animations and flushes pending descendant transitions on unmount so React Aria releases detached subtrees", async () => {
  const root = createTestRoot()
  const renderPicker = (open: boolean) =>
    root.render(
      <TimePicker
        open={open}
        commitMode="staged"
        defaultValue={new Time(9, 0)}
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(12, 0)}
      >
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerSlots aria-label="Transition times" />
          <TimePickerApply data-testid="apply-btn" />
          <button type="button" data-testid="finished-btn">
            Finished
          </button>
        </TimePickerContent>
      </TimePicker>,
    )

  await renderPicker(true)
  const popup = document.body.querySelector<HTMLElement>(
    '[data-slot="popover-content"]',
  )!
  expect(popup).not.toBeNull()
  const classes = popup.className.split(/\s+/)
  expect(classes).toContain("transition-none")
  expect(classes).toContain("duration-100")
  expect(classes).toContain("data-open:animate-in")
  expect(classes).toContain("data-closed:animate-out")

  const applyBtn = popup.querySelector<HTMLButtonElement>(
    '[data-testid="apply-btn"]',
  )!
  const finishedBtn = popup.querySelector<HTMLButtonElement>(
    '[data-testid="finished-btn"]',
  )!

  const applyListeners = observeListeners(applyBtn)
  const finishedCancelSpy = vi.fn()
  finishedBtn.addEventListener("transitioncancel", finishedCancelSpy)

  const makeTransitionEvent = (type: string, propertyName: string) =>
    Object.assign(new Event(type, { bubbles: true }), { propertyName })

  // Start an in-flight transition on applyBtn (left running across unmount)
  // and a completed transition on finishedBtn (ended before unmount).
  applyBtn.dispatchEvent(
    makeTransitionEvent("transitionrun", "background-color"),
  )
  finishedBtn.dispatchEvent(makeTransitionEvent("transitionrun", "opacity"))
  finishedBtn.dispatchEvent(makeTransitionEvent("transitionend", "opacity"))

  // React Aria's document `transitionrun` listener registers `transitioncancel` on applyBtn.
  const beforeClose = applyListeners("transitioncancel")
  expect(beforeClose.length).toBeGreaterThan(0)
  expect(beforeClose.every((r) => !r.released)).toBe(true)

  // Closing/unmounting the popover must flush `transitioncancel` on applyBtn so
  // React Aria deletes it from `transitionsByElement` and removes its listener,
  // without spuriously canceling the already-finished transition on finishedBtn.
  await renderPicker(false)
  const afterClose = applyListeners("transitioncancel")
  expect(afterClose.length).toBeGreaterThan(0)
  expect(afterClose.every((r) => r.released)).toBe(true)
  expect(finishedCancelSpy).not.toHaveBeenCalled()
})

it("avoids spurious transitioncancel on TemporalPickerContent inline ref re-renders while open and flushes in-flight transitions on TemporalPickerPanel unmount", async () => {
  const makeTransitionEvent = (type: string, propertyName: string) =>
    Object.assign(new Event(type, { bubbles: true }), { propertyName })

  // 1. TemporalPickerContent: inline callback ref churn while open must NOT dispatch transitioncancel; real unmount MUST.
  const popupRoot = createTestRoot()
  let lastContentNode: HTMLDivElement | null = null
  const renderPopup = (open: boolean, tick: number) =>
    popupRoot.render(
      <div data-tick={tick}>
        <TimePicker
          open={open}
          commitMode="staged"
          defaultValue={new Time(9, 0)}
          hourCycle={24}
          minuteStep={60}
          minValue={new Time(9, 0)}
          maxValue={new Time(12, 0)}
        >
          <TimePickerTrigger>
            <TimePickerValue />
          </TimePickerTrigger>
          <TimePickerContent
            ref={(node) => {
              lastContentNode = node
            }}
          >
            <TimePickerSlots aria-label="Inline ref times" />
            <TimePickerApply data-testid="inline-ref-apply" />
          </TimePickerContent>
        </TimePicker>
      </div>,
    )

  await renderPopup(true, 0)
  const popup = document.body.querySelector<HTMLElement>(
    '[data-slot="popover-content"]',
  )!
  expect(popup).not.toBeNull()
  expect(lastContentNode).toBe(popup)

  const popupApply = popup.querySelector<HTMLButtonElement>(
    '[data-testid="inline-ref-apply"]',
  )!
  const popupCancelSpy = vi.fn()
  popupApply.addEventListener("transitioncancel", popupCancelSpy)
  popupApply.dispatchEvent(
    makeTransitionEvent("transitionrun", "background-color"),
  )

  // Parent re-renders while open with a brand new inline callback ref identity
  await renderPopup(true, 1)
  await renderPopup(true, 2)
  expect(lastContentNode).toBe(popup)
  expect(popupCancelSpy).toHaveBeenCalledTimes(0)

  // Real unmount must still flush the in-flight transition once
  await renderPopup(false, 3)
  expect(popupCancelSpy).toHaveBeenCalledTimes(1)
  expect(lastContentNode).toBeNull()
  popupRoot.unmount()

  // 2. TemporalPickerPanel (Drawer/Sheet/Dialog surface): inline ref churn does not cancel; real unmount flushes.
  const panelRoot = createTestRoot()
  let lastPanelNode: HTMLDivElement | null = null
  const renderPanel = (mounted: boolean, tick: number) =>
    panelRoot.render(
      <div data-tick={tick}>
        {mounted ? (
          <TimePicker
            commitMode="staged"
            defaultValue={new Time(9, 0)}
            hourCycle={24}
            minuteStep={60}
            minValue={new Time(9, 0)}
            maxValue={new Time(12, 0)}
          >
            <TimePickerPanel
              data-testid="surface-panel"
              ref={(node) => {
                lastPanelNode = node
              }}
            >
              <TimePickerSlots aria-label="Panel transition times" />
              <TimePickerApply data-testid="panel-apply-btn" />
            </TimePickerPanel>
          </TimePicker>
        ) : null}
      </div>,
    )

  await renderPanel(true, 0)
  const panel = panelRoot.container.querySelector<HTMLElement>(
    '[data-testid="surface-panel"]',
  )!
  expect(panel).not.toBeNull()
  expect(lastPanelNode).toBe(panel)

  const panelApply = panel.querySelector<HTMLButtonElement>(
    '[data-testid="panel-apply-btn"]',
  )!
  const panelCancelSpy = vi.fn()
  panelApply.addEventListener("transitioncancel", panelCancelSpy)
  panelApply.dispatchEvent(makeTransitionEvent("transitionrun", "opacity"))

  await renderPanel(true, 1)
  expect(lastPanelNode).toBe(panel)
  expect(panelCancelSpy).toHaveBeenCalledTimes(0)

  await renderPanel(false, 2)
  expect(panelCancelSpy).toHaveBeenCalledTimes(1)
  expect(lastPanelNode).toBeNull()
  panelRoot.unmount()
})

it("silently clears staged draft during render without onCancel or a 1-render stale flash when controlled open={true} transitions disabled false -> true even with a pending dismissal", async () => {
  const onCancel = vi.fn()
  const onValueChange = vi.fn()
  const onOpenChange = vi.fn()
  const observedWhileDisabled: Array<{
    readonly draftHour: number | null
    readonly committedHour: number | null
  }> = []

  function DraftObserver({ disabled }: { readonly disabled: boolean }) {
    const picker = useTemporalPicker<Time, Time | null>()
    if (disabled) {
      observedWhileDisabled.push({
        draftHour: picker.draft?.hour ?? null,
        committedHour: picker.value?.hour ?? null,
      })
    }
    return null
  }

  let setDisabled!: (next: boolean) => void
  function ControlledDisabledHarness() {
    const [disabled, _setDisabled] = useState(false)
    setDisabled = _setDisabled
    return (
      <TimePicker
        open={true}
        disabled={disabled}
        commitMode="staged"
        defaultValue={new Time(9, 0)}
        hourCycle={24}
        minuteStep={60}
        minValue={new Time(9, 0)}
        maxValue={new Time(12, 0)}
        onOpenChange={onOpenChange}
        onCancel={onCancel}
        onValueChange={onValueChange}
      >
        <DraftObserver disabled={disabled} />
        <TimePickerTrigger>
          <TimePickerValue />
        </TimePickerTrigger>
        <TimePickerContent>
          <TimePickerSlots aria-label="Disabled transition times" />
          <TimePickerApply />
        </TimePickerContent>
      </TimePicker>
    )
  }

  const root = createTestRoot()
  await root.render(<ControlledDisabledHarness />)
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).not.toBeNull()

  // Stage a dirty draft (11:00)
  const slot11 = Array.from(
    document.body.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((el) => el.textContent === "11:00")!
  act(() => {
    slot11.click()
  })
  expect(slot11.getAttribute("aria-selected")).toBe("true")

  // Trigger a controlled dismissal request that parent ignores without details.cancel()
  // (arms pendingControlledCloseRef).
  const popup = document.body.querySelector<HTMLElement>(
    '[data-slot="popover-content"]',
  )!
  act(() => {
    popup.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    )
  })
  expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  expect(onCancel).not.toHaveBeenCalled()

  // Immediately disable while open={true} and pendingControlledCloseRef is still armed:
  // must NOT call settleDismissal()/onCancel() and must NOT flash dirty draft on the first disabled render.
  act(() => {
    setDisabled(true)
  })
  expect(
    document.body.querySelector('[data-slot="popover-content"]'),
  ).toBeNull()
  expect(onCancel).not.toHaveBeenCalled()
  expect(onValueChange).not.toHaveBeenCalled()
  expect(observedWhileDisabled.length).toBeGreaterThan(0)
  expect(observedWhileDisabled).toEqual(
    observedWhileDisabled.map(() => ({ draftHour: 9, committedHour: 9 })),
  )

  // Re-enabling shows clean committed value 09:00
  act(() => {
    setDisabled(false)
  })
  expect(
    document.body.querySelector('[role="option"][aria-selected="true"]')
      ?.textContent,
  ).toBe("09:00")
  root.unmount()
})
