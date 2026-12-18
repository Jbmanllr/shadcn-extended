// @vitest-environment jsdom
import { act } from "react"
import { createPortal } from "react-dom"
import { parseDate, Time } from "@internationalized/date"
import { afterEach, expect, it, onTestFinished, vi } from "vitest"

import {
  DatePicker,
  DatePickerContent,
  DatePickerField,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"
import {
  TemporalPicker,
  TemporalPickerDescription,
  TemporalPickerPanel,
  TemporalPickerTitle,
  TemporalPickerTrigger,
  useTemporalPicker,
} from "@/components/ui/shadcn-extended/temporal-picker"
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

afterEach(() => {
  vi.restoreAllMocks()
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
