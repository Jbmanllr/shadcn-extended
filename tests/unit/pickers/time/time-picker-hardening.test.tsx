import { Field } from "@base-ui/react/field"
import { act, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { FakeEvent, mountInFakeDom } from "./time-picker-test-helpers"

import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerInput,
  TimePickerList,
  TimePickerPanel,
  TimePickerSlot,
  TimePickerSlots,
  useTimePicker,
  type TimeSlotDescriptor,
} from "@/components/ui/time-picker"
import {
  TimePickerContainerContext,
  TimePickerRootBase,
} from "@/components/ui/time-picker-base"
import {
  TimeRangePicker,
  TimeRangePickerInput,
} from "@/components/ui/time-range-picker"
import type { TimeParts } from "@systheme/time/format"

describe("TimePicker hardening regressions", () => {
  it("neon:F1 — isolates TimePickerInputBase from enclosing Field.Root name and disabled", () => {
    const namedHtml = renderToString(
      <Field.Root name="meetingTime">
        <TimePicker defaultValue="14:30" hourCycle={12} locale="en-US">
          <TimePickerInput aria-label="Meeting time input" />
        </TimePicker>
      </Field.Root>,
    )

    const visibleInput = namedHtml.match(
      /<input[^>]*aria-label="Meeting time input"[^>]*>/,
    )?.[0]
    expect(visibleInput).toBeDefined()
    expect(visibleInput).not.toContain('name="meetingTime"')
    expect(visibleInput).not.toMatch(/\sname=/)

    const proxyInput = namedHtml.match(
      /<input[^>]*data-slot="time-picker-field"[^>]*>/,
    )?.[0]
    expect(proxyInput).toBeDefined()
    expect(proxyInput).toContain('name="meetingTime"')
    expect(proxyInput).toContain('value="14:30"')

    const disabledFieldHtml = renderToString(
      <Field.Root name="meetingTime" disabled>
        <TimePicker defaultValue="14:30">
          <TimePickerInput aria-label="Isolated disabled input" />
        </TimePicker>
      </Field.Root>,
    )
    const isolatedVisible = disabledFieldHtml.match(
      /<input[^>]*aria-label="Isolated disabled input"[^>]*>/,
    )?.[0]
    expect(isolatedVisible).toBeDefined()
    expect(isolatedVisible).not.toContain('disabled=""')
    expect(isolatedVisible).not.toContain('name="meetingTime"')

    const rangeFieldHtml = renderToString(
      <Field.Root name="shiftRange">
        <TimeRangePicker
          startName="shiftStart"
          endName="shiftEnd"
          defaultValue={{ from: "09:00", to: "17:00" }}
        >
          <TimeRangePickerInput bound="from" aria-label="Shift start" />
          <TimeRangePickerInput bound="to" aria-label="Shift end" />
        </TimeRangePicker>
      </Field.Root>,
    )
    const startInput = rangeFieldHtml.match(
      /<input[^>]*aria-label="Shift start"[^>]*>/,
    )?.[0]
    const endInput = rangeFieldHtml.match(
      /<input[^>]*aria-label="Shift end"[^>]*>/,
    )?.[0]
    expect(startInput).toBeDefined()
    expect(endInput).toBeDefined()
    expect(startInput).not.toContain('name="shiftRange"')
    expect(endInput).not.toContain('name="shiftRange"')

    // Outside Field.Root, TimePickerInput preserves exact explicit SSR id without Field.Root wrapping
    const standaloneHtml = renderToString(
      <TimePicker defaultValue="14:30">
        <TimePickerInput id="standalone-ssr-time" />
      </TimePicker>,
    )
    const standaloneInput = standaloneHtml.match(
      /<input[^>]*data-slot="input-group-control"[^>]*>/,
    )?.[0]
    expect(standaloneInput).toBeDefined()
    expect(standaloneInput).toContain('id="standalone-ssr-time"')
  })

  it("neon:F1 (mount) — removes fallback aria-label for <label htmlFor> outside Field.Root without extra Field.Root id swap", async () => {
    const standaloneEnv = await mountInFakeDom(
      <div>
        <label htmlFor="standalone-labeled-time">Meeting time</label>
        <TimePicker id="standalone-labeled-time" defaultValue="14:30">
          <TimePickerInput data-testid="standalone-labeled-input" />
        </TimePicker>
      </div>,
    )
    try {
      const input = standaloneEnv.container.querySelector(
        '[data-testid="standalone-labeled-input"]',
      )!
      expect(input.id).toBe("standalone-labeled-time")
      expect(input.getAttribute("aria-label")).toBeNull()
    } finally {
      await standaloneEnv.unmount()
    }
  })

  it("astra:F10 — prevents explicit disabled={false} on TimePickerSlot from bypassing grid bounds or root disabled", async () => {
    const html = renderToString(
      <TimePicker min="09:00" max="17:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="08:00" disabled={false} />
            <TimePickerSlot value="10:00" disabled={false} />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    const outOfBoundsSlot = html.match(
      /<button[^>]*data-slot-value="08:00"[^>]*>/,
    )?.[0]
    expect(outOfBoundsSlot).toBeDefined()
    expect(outOfBoundsSlot).toContain("disabled")

    const onValueChange = vi.fn()
    const env = await mountInFakeDom(
      <TimePicker
        min="09:00"
        max="17:00"
        minuteStep={60}
        onValueChange={onValueChange}
      >
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="08:00" disabled={false} />
            <TimePickerSlot value="10:00" disabled={false} />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const slot08 = env.container.querySelector('[data-slot-value="08:00"]')!
      expect(slot08.disabled).toBe(true)
      await env.click(slot08)
      expect(onValueChange).not.toHaveBeenCalled()

      const slot10 = env.container.querySelector('[data-slot-value="10:00"]')!
      expect(slot10.disabled).toBe(false)
      await env.click(slot10)
      expect(onValueChange).toHaveBeenCalledWith("10:00")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F11 — keeps a valid tab stop on custom Slots callbacks and binds panelRootId on explicit Slots only when renderable", async () => {
    // 0. Default generated Slots still emits one tabIndex=0 in SSR
    const defaultSsr = renderToString(
      <TimePicker min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots />
        </TimePickerPanel>
      </TimePicker>,
    )
    const defaultButtons =
      defaultSsr.match(/<button[^>]*data-slot="time-picker-slot"[^>]*>/g) ?? []
    expect(defaultButtons).toHaveLength(3)
    expect(
      defaultButtons.filter((tag) => tag.includes('tabindex="0"')),
    ).toHaveLength(1)

    // 1. Callback supplying explicit IDs reconciles a valid tab stop on mount and does not strand root id
    const customIdEnv = await mountInFakeDom(
      <TimePicker id="cb-custom-root" min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            {(slot: TimeSlotDescriptor) => (
              <TimePickerSlot
                value={slot.value}
                id={`custom-slot-${slot.value}`}
              />
            )}
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const customIdButtons = customIdEnv.container.querySelectorAll(
        '[data-slot="time-picker-slot"]',
      )
      expect(customIdButtons).toHaveLength(3)
      const tabbable = customIdButtons.filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(tabbable).toHaveLength(1)
      expect(tabbable[0]?.id).toBe("custom-slot-09:00")
    } finally {
      await customIdEnv.unmount()
    }

    // 2. Callback omitting the first generated option gives tabIndex=0 to the next rendered slot
    const omittedEnv = await mountInFakeDom(
      <TimePicker min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            {(slot: TimeSlotDescriptor) =>
              slot.value === "09:00" ? null : (
                <TimePickerSlot value={slot.value} />
              )
            }
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const omittedButtons = omittedEnv.container.querySelectorAll(
        '[data-slot="time-picker-slot"]',
      )
      expect(omittedButtons).toHaveLength(2)
      const omittedTabStops = omittedButtons.filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(omittedTabStops).toHaveLength(1)
      expect(omittedTabStops[0]?.getAttribute("data-slot-value")).toBe("10:00")
    } finally {
      await omittedEnv.unmount()
    }

    // 3. Wrapped custom slot component with explicit IDs still reconciles on client mount
    function WrappedSlot({ slot }: { readonly slot: TimeSlotDescriptor }) {
      return <TimePickerSlot value={slot.value} id={`wrapped-${slot.value}`} />
    }
    const env = await mountInFakeDom(
      <TimePicker id="explicit-root" min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            {(slot: TimeSlotDescriptor) => <WrappedSlot slot={slot} />}
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const wrappedButtons = env.container.querySelectorAll(
        '[data-slot="time-picker-slot"]',
      )
      expect(wrappedButtons).toHaveLength(3)
      const tabbable = wrappedButtons.filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(tabbable).toHaveLength(1)
      expect(tabbable[0]?.id).toBe("wrapped-09:00")
    } finally {
      await env.unmount()
    }

    // 4. Explicit inline Slots renders root id on the active Slot (so <label htmlFor> resolves)
    const explicitEnv = await mountInFakeDom(
      <TimePicker
        id="meeting-slot-root"
        min="09:00"
        max="11:00"
        minuteStep={60}
      >
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="09:00" />
            <TimePickerSlot value="10:00" />
          </TimePickerSlots>
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const labeledEl = explicitEnv.document.getElementById("meeting-slot-root")
      expect(labeledEl).not.toBeNull()
      expect(labeledEl?.getAttribute("data-slot-value")).toBe("09:00")
      expect(labeledEl?.getAttribute("tabindex")).toBe("0")
    } finally {
      await explicitEnv.unmount()
    }

    // 5. Explicit Slots with all custom IDs does NOT steal root id from a sibling view
    const siblingEnv = await mountInFakeDom(
      <TimePicker id="fallback-root" min="09:00" max="10:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots>
            <TimePickerSlot value="09:00" id="own-09" />
            <TimePickerSlot value="10:00" id="own-10" />
          </TimePickerSlots>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const owner = siblingEnv.document.getElementById("fallback-root")
      expect(owner).not.toBeNull()
      expect(owner?.getAttribute("data-slot")).toBe("time-picker-list-item")
    } finally {
      await siblingEnv.unmount()
    }
  })

  it("astra:F21 — marks Time View options with pointer-only blur-discard semantics, prevents blur-before-pick commit, and flushes on non-pointer blur", async () => {
    const html = renderToString(
      <TimePicker defaultValue="09:00" min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerSlots />
          <TimePickerList />
          <TimePickerColumns />
        </TimePickerPanel>
      </TimePicker>,
    )
    const slotTag = html.match(
      /<button[^>]*data-slot="time-picker-slot"[^>]*data-slot-value="11:00"[^>]*>/,
    )?.[0]
    const listTag = html.match(
      /<div[^>]*data-slot="time-picker-list-item"[^>]*data-list-value="11:00"[^>]*>/,
    )?.[0]
    const colTag = html.match(
      /<div[^>]*data-slot="time-picker-option"[^>]*data-option-key="11"[^>]*>/,
    )?.[0]
    expect(slotTag).toContain('data-selection-commit-discard-input="pointer"')
    expect(listTag).toContain('data-selection-commit-discard-input="pointer"')
    expect(colTag).toContain('data-selection-commit-discard-input="pointer"')

    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    const env = await mountInFakeDom(
      <TimePicker
        defaultValue="09:00"
        min="09:00"
        max="11:00"
        minuteStep={60}
        onValueChange={onValueChange}
        onInvalidInput={onInvalidInput}
      >
        <TimePickerPanel>
          <TimePickerInput aria-label="Inline time" />
          <TimePickerSlots />
        </TimePickerPanel>
      </TimePicker>,
    )
    try {
      const input = env.container.querySelector('[aria-label="Inline time"]')!
      const slot11 = env.container.querySelector('[data-slot-value="11:00"]')!
      await env.typeInput(input, "10:00")
      const mdEvent = await env.mouseDown(slot11, 0)
      expect(mdEvent.defaultPrevented).toBe(true)
      // Even if blur fires with relatedTarget=slot11 after pointer press, input must not flush "10:00"
      await env.blurInput(input, slot11)
      expect(onValueChange).not.toHaveBeenCalled()
      await env.click(slot11)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("11:00")
      expect(onInvalidInput).not.toHaveBeenCalled()

      // Keyboard/non-pointer blur (e.g. Tab) onto a Time View option DOES flush pending typed text
      onValueChange.mockClear()
      await env.typeInput(input, "10:00")
      await env.blurInput(input, slot11)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("10:00")

      // Drag-off cancellation clears pointer-discard state so a subsequent Tab blur still flushes
      onValueChange.mockClear()
      await env.typeInput(input, "09:00")
      await env.mouseDown(slot11, 0)
      await act(async () => {
        env.document.body.dispatchEvent(
          new FakeEvent("mouseup", { bubbles: true }),
        )
      })
      await env.blurInput(input, slot11)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("09:00")
    } finally {
      await env.unmount()
    }
  })

  it.each([
    [
      "custom slot",
      <TimePickerSlots>
        <TimePickerSlot value="10:00" />
      </TimePickerSlots>,
      '[data-slot-value="10:00"]',
    ],
    ["slot", <TimePickerSlots />, '[data-slot-value="10:00"]'],
    ["list", <TimePickerList />, '[data-list-value="10:00"]'],
    ["column", <TimePickerColumns />, '[data-option-key="10"]'],
  ] as const)(
    "releases the interrupted %s press when the view unmounts",
    async (_, view, selector) => {
      const picker = (content: ReactNode) => (
        <TimePicker
          defaultValue="09:00"
          min="09:00"
          max="11:00"
          minuteStep={30}
          hourCycle={24}
        >
          <TimePickerPanel>
            <TimePickerInput aria-label="Meeting time" />
            {content}
          </TimePickerPanel>
        </TimePicker>
      )
      const env = await mountInFakeDom(picker(view))
      const captures = () =>
        ["mouseup", "pointerup", "pointercancel"].map(
          (type) =>
            Array.from(env.document.listeners.get(type) ?? []).filter(
              (entry) => entry.capture,
            ).length,
        )
      try {
        const input = env.container.querySelector(
          '[aria-label="Meeting time"]',
        )!
        const option = env.container.querySelector(selector)!
        await env.typeInput(input, "10:")
        const baseline = captures()
        expect((await env.mouseDown(option)).defaultPrevented).toBe(true)
        await env.render(picker(null))
        expect(captures()).toEqual(baseline)
      } finally {
        await env.unmount()
      }
    },
  )

  it("astra:F22 — suppresses live-region announcements and overlay Enter close when onValueChange vetoes", async () => {
    const announcements: string[] = []
    let capturedActions: ReturnType<typeof useTimePicker>["actions"] | null =
      null
    let capturedOpen = false

    function Probe() {
      const picker = useTimePicker()
      capturedActions = picker.actions
      capturedOpen = picker.state.open
      return null
    }

    function FakeOverlayShell({
      children,
      open,
      onOpenChange,
      ...rest
    }: {
      readonly children?: ReactNode
      readonly open?: boolean
      readonly onOpenChange?: (next: boolean, details: unknown) => void
      readonly [key: string]: unknown
    }) {
      return (
        <TimePickerRootBase
          {...rest}
          open={open}
          onOpenChange={onOpenChange as never}
        >
          {children}
        </TimePickerRootBase>
      )
    }
    void FakeOverlayShell

    const env = await mountInFakeDom(
      <TimePickerRootBase
        defaultValue="09:00"
        resetValue="10:00"
        enableLiveRegion
        defaultOpen
        onValueChange={() => false}
        getSelectionAnnouncement={(next) => {
          announcements.push(String(next))
          return `Selected ${String(next)}`
        }}
      >
        <Probe />
        <TimePickerPanel>
          <TimePickerInput aria-label="Veto overlay input" />
        </TimePickerPanel>
      </TimePickerRootBase>,
    )
    try {
      await act(async () => {
        capturedActions!.select("11:00")
        capturedActions!.clear()
        capturedActions!.reset()
      })
      expect(announcements).toEqual([])
      expect(capturedOpen).toBe(true)
    } finally {
      await env.unmount()
    }

    // Overlay Enter veto must NOT call requestClose()
    const onOpenChange = vi.fn()
    const overlayEnv = await mountInFakeDom(
      <TimePickerRootBase
        defaultValue="09:00"
        defaultOpen
        onValueChange={() => false}
        onOpenChange={onOpenChange}
        renderOverlay={({ children }) => <div>{children}</div>}
      >
        <TimePickerContainerContext value="overlay">
          <TimePickerInput aria-label="Overlay veto input" />
          <TimePickerColumns />
        </TimePickerContainerContext>
      </TimePickerRootBase>,
    )
    try {
      const overlayInput = overlayEnv.container.querySelector(
        '[aria-label="Overlay veto input"]',
      )!
      expect(overlayInput).not.toBeNull()
      await overlayEnv.typeInput(overlayInput, "11:00")
      await overlayEnv.pressKey(overlayInput, "Enter")
      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything())

      const hourCol = overlayEnv.container.querySelector(
        '[data-slot="time-picker-column-list"][data-column="hour"]',
      )!
      const hour11 = hourCol.querySelector('[data-option-key="11"]')!
      expect(hour11).not.toBeNull()
      await act(async () => {
        hour11.focus()
      })
      await overlayEnv.pressKey(hour11, "Enter")
      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything())
    } finally {
      await overlayEnv.unmount()
    }
  })

  it("astra:F23 — does not flush pending input on Alt+ArrowDown when onOpenChange cancels opening", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    let cancelOpen = true
    const receivedTriggerIds: (string | undefined)[] = []

    const env = await mountInFakeDom(
      <TimePickerRootBase
        defaultValue="09:00"
        onValueChange={onValueChange}
        onInvalidInput={onInvalidInput}
        onOpenChange={(nextOpen, details) => {
          if (nextOpen) {
            receivedTriggerIds.push(
              (details as unknown as { trigger?: { id?: string } }).trigger?.id,
            )
            if (cancelOpen) {
              details.cancel()
            }
          }
        }}
      >
        <TimePickerInput aria-label="AltDown external" />
        <TimePickerContent>
          <TimePickerColumns />
        </TimePickerContent>
      </TimePickerRootBase>,
    )
    try {
      const input = env.container.querySelector(
        '[aria-label="AltDown external"]',
      )!
      await env.typeInput(input, "14:45")
      await env.pressKey(input, "ArrowDown", { altKey: true })
      expect(onValueChange).not.toHaveBeenCalled()
      expect(onInvalidInput).not.toHaveBeenCalled()
      expect(input.value).toBe("14:45")

      // When opening is NOT canceled, pending text flushes once after acceptance
      cancelOpen = false
      await env.pressKey(input, "ArrowDown", { altKey: true })
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("14:45")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F27 — removes disabled TimePickerList from tab order and exposes aria-disabled", () => {
    const disabledHtml = renderToString(
      <TimePicker disabled min="09:00" max="11:00" minuteStep={60}>
        <TimePickerPanel>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    const disabledListTag = disabledHtml.match(
      /<div[^>]*data-slot="time-picker-list"[^>]*>/,
    )?.[0]
    expect(disabledListTag).toBeDefined()
    expect(disabledListTag).toContain('aria-disabled="true"')
    expect(disabledListTag).toContain('tabindex="-1"')

    const emptyEnabledHtml = renderToString(
      <TimePicker
        min="09:00"
        max="11:00"
        minuteStep={60}
        isTimeDisabled={() => true}
      >
        <TimePickerPanel>
          <TimePickerList />
        </TimePickerPanel>
      </TimePicker>,
    )
    const emptyListTag = emptyEnabledHtml.match(
      /<div[^>]*data-slot="time-picker-list"[^>]*>/,
    )?.[0]
    expect(emptyListTag).toBeDefined()
    expect(emptyListTag).not.toContain("aria-disabled=")
    expect(emptyListTag).toContain('tabindex="0"')
  })

  it("w1-handoff (#105) — forwards intlHourCycle=h11 for bare hour 0 in custom onResolveTypedWallTime", async () => {
    const receivedParts: TimeParts[] = []
    const onValueChange = vi.fn()

    const env = await mountInFakeDom(
      <TimePickerRootBase
        isControlled={false}
        surface="popover"
        componentName="TimePicker"
        locale="ja-JP"
        hourCycle={12}
        min="12:00"
        max="17:00"
        onValueChange={onValueChange}
        onResolveTypedWallTime={(parts) => {
          receivedParts.push(parts)
          return parts
        }}
      >
        <TimePickerPanel>
          <TimePickerInput aria-label="Japanese h11 input" />
        </TimePickerPanel>
      </TimePickerRootBase>,
    )
    try {
      const input = env.container.querySelector(
        '[aria-label="Japanese h11 input"]',
      )!
      await env.typeInput(input, "0:30")
      await env.blurInput(input)
      // In ja-JP (h11) with min=12:00..17:00, bare "0:30" disambiguates to 12:30 PM
      expect(receivedParts).toEqual([{ hour: 12, minute: 30, second: 0 }])
      expect(onValueChange).toHaveBeenCalledWith("12:30")
    } finally {
      await env.unmount()
    }
  })
})
