// @vitest-environment jsdom
import { act, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { mountPicker } from "../shared/picker-client"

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
import type { TimeParts } from "@systheme/time/format"

describe("TimePicker hardening regressions", () => {
  it("neon:F1 (mount) — removes fallback aria-label for <label htmlFor> outside Field.Root without extra Field.Root id swap", async () => {
    const standaloneEnv = await mountPicker(
      <div>
        <label htmlFor="standalone-labeled-time">Meeting time</label>
        <TimePicker id="standalone-labeled-time" defaultValue="14:30">
          <TimePickerInput data-testid="standalone-labeled-input" />
        </TimePicker>
      </div>,
    )
    try {
      const input = standaloneEnv.container.querySelector<HTMLInputElement>(
        '[data-testid="standalone-labeled-input"]',
      )!
      expect(input.id).toBe("standalone-labeled-time")
      expect(input.getAttribute("aria-label")).toBeNull()
    } finally {
      standaloneEnv.unmount()
    }
  })

  it("astra:F10 — prevents explicit disabled={false} on TimePickerSlot from bypassing grid bounds or root disabled", async () => {
    const onValueChange = vi.fn()
    const env = await mountPicker(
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
      const slot08 = env.container.querySelector<HTMLButtonElement>(
        '[data-slot-value="08:00"]',
      )!
      expect(slot08.disabled).toBe(true)
      await env.click(slot08)
      expect(onValueChange).not.toHaveBeenCalled()

      const slot10 = env.container.querySelector<HTMLButtonElement>(
        '[data-slot-value="10:00"]',
      )!
      expect(slot10.disabled).toBe(false)
      await env.click(slot10)
      expect(onValueChange).toHaveBeenCalledWith("10:00")
    } finally {
      env.unmount()
    }
  })

  it("astra:F11 — keeps a valid tab stop on custom Slots callbacks and binds panelRootId on explicit Slots only when renderable", async () => {
    // 1. Callback supplying explicit IDs reconciles a valid tab stop on mount and does not strand root id
    const customIdEnv = await mountPicker(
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
      const tabbable = Array.from(customIdButtons).filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(tabbable).toHaveLength(1)
      expect(tabbable[0]?.id).toBe("custom-slot-09:00")
    } finally {
      customIdEnv.unmount()
    }

    // 2. Callback omitting the first generated option gives tabIndex=0 to the next rendered slot
    const omittedEnv = await mountPicker(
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
      const omittedTabStops = Array.from(omittedButtons).filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(omittedTabStops).toHaveLength(1)
      expect(omittedTabStops[0]?.getAttribute("data-slot-value")).toBe("10:00")
    } finally {
      omittedEnv.unmount()
    }

    // 3. Wrapped custom slot component with explicit IDs still reconciles on client mount
    function WrappedSlot({ slot }: { readonly slot: TimeSlotDescriptor }) {
      return <TimePickerSlot value={slot.value} id={`wrapped-${slot.value}`} />
    }
    const env = await mountPicker(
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
      const tabbable = Array.from(wrappedButtons).filter(
        (btn) => btn.getAttribute("tabindex") === "0",
      )
      expect(tabbable).toHaveLength(1)
      expect(tabbable[0]?.id).toBe("wrapped-09:00")
    } finally {
      env.unmount()
    }

    // 4. Explicit inline Slots renders root id on the active Slot (so <label htmlFor> resolves)
    const explicitEnv = await mountPicker(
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
      const labeledEl = document.getElementById("meeting-slot-root")
      expect(labeledEl).not.toBeNull()
      expect(labeledEl?.getAttribute("data-slot-value")).toBe("09:00")
      expect(labeledEl?.getAttribute("tabindex")).toBe("0")
    } finally {
      explicitEnv.unmount()
    }

    // 5. Explicit Slots with all custom IDs does NOT steal root id from a sibling view
    const siblingEnv = await mountPicker(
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
      const owner = document.getElementById("fallback-root")
      expect(owner).not.toBeNull()
      expect(owner?.getAttribute("data-slot")).toBe("time-picker-list-item")
    } finally {
      siblingEnv.unmount()
    }
  })

  it("astra:F21 — marks Time View options with pointer-only blur-discard semantics, prevents blur-before-pick commit, and flushes on non-pointer blur", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    const env = await mountPicker(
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
      const input = env.container.querySelector<HTMLInputElement>(
        '[aria-label="Inline time"]',
      )!
      const slot11 = env.container.querySelector<HTMLButtonElement>(
        '[data-slot-value="11:00"]',
      )!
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
        document.body.dispatchEvent(
          new MouseEvent("mouseup", { bubbles: true }),
        )
      })
      await env.blurInput(input, slot11)
      expect(onValueChange).toHaveBeenCalledTimes(1)
      expect(onValueChange).toHaveBeenCalledWith("09:00")
    } finally {
      env.unmount()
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
      const env = await mountPicker(picker(view))
      const added = vi.spyOn(document, "addEventListener")
      const removed = vi.spyOn(document, "removeEventListener")
      try {
        const input = env.container.querySelector<HTMLInputElement>(
          '[aria-label="Meeting time"]',
        )!
        const option = env.container.querySelector<HTMLElement>(selector)!
        await env.typeInput(input, "10:")
        expect((await env.mouseDown(option)).defaultPrevented).toBe(true)
        await env.render(picker(null))
        for (const type of ["mouseup", "pointerup", "pointercancel"]) {
          const captures = added.mock.calls.filter(
            ([name, , capture]) => name === type && capture === true,
          )
          expect(captures).toHaveLength(1)
          expect(removed).toHaveBeenCalledWith(...captures[0]!)
        }
      } finally {
        env.unmount()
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

    const env = await mountPicker(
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
      env.unmount()
    }

    // Overlay Enter veto must NOT call requestClose()
    const onOpenChange = vi.fn()
    const overlayEnv = await mountPicker(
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
      const overlayInput = overlayEnv.container.querySelector<HTMLInputElement>(
        '[aria-label="Overlay veto input"]',
      )!
      expect(overlayInput).not.toBeNull()
      await overlayEnv.typeInput(overlayInput, "11:00")
      await overlayEnv.pressKey(overlayInput, "Enter")
      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything())

      const hourCol = overlayEnv.container.querySelector<HTMLElement>(
        '[data-slot="time-picker-column-list"][data-column="hour"]',
      )!
      const hour11 = hourCol.querySelector<HTMLElement>(
        '[data-option-key="11"]',
      )!
      expect(hour11).not.toBeNull()
      await act(async () => {
        hour11.focus()
      })
      await overlayEnv.pressKey(hour11, "Enter")
      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything())
    } finally {
      overlayEnv.unmount()
    }
  })

  it("astra:F23 — does not flush pending input on Alt+ArrowDown when onOpenChange cancels opening", async () => {
    const onValueChange = vi.fn()
    const onInvalidInput = vi.fn()
    let cancelOpen = true
    const receivedTriggerIds: (string | undefined)[] = []

    const env = await mountPicker(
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
      const input = env.container.querySelector<HTMLInputElement>(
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
      env.unmount()
    }
  })

  it("w1-handoff (#105) — forwards intlHourCycle=h11 for bare hour 0 in custom onResolveTypedWallTime", async () => {
    const receivedParts: TimeParts[] = []
    const onValueChange = vi.fn()

    const env = await mountPicker(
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
      const input = env.container.querySelector<HTMLInputElement>(
        '[aria-label="Japanese h11 input"]',
      )!
      await env.typeInput(input, "0:30")
      await env.blurInput(input)
      // In ja-JP (h11) with min=12:00..17:00, bare "0:30" disambiguates to 12:30 PM
      expect(receivedParts).toEqual([{ hour: 12, minute: 30, second: 0 }])
      expect(onValueChange).toHaveBeenCalledWith("12:30")
    } finally {
      env.unmount()
    }
  })
})
