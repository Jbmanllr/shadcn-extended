import { act, useState, type ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { mountInFakeDom } from "./time-picker-test-helpers"

import {
  PickerContainerScopeProvider,
  PickerShell,
  type PickerShellProps,
} from "@/components/ui/picker-shell"
import type { SelectionCommitOpenChangeDetails } from "@/components/ui/selection-commit"
import { TimePickerContainerContext } from "@/components/ui/time-picker-base"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerContent,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerPanel,
  TimeRangePickerReset,
  TimeRangePickerSlot,
  TimeRangePickerSlots,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTrigger,
  useTimeRangePicker,
  type TimeRangeSlotDescriptor,
} from "@/components/ui/time-range-picker"
import { TimeRangePickerRootBase } from "@/components/ui/time-range-picker-base"
import {
  formatDuration,
  type CompleteTimeRange,
  type TimeRangeValue,
} from "@systheme/time/range"

describe("TimeRangePicker hardening regressions", () => {
  it("astra:F1 — does not write a vetoed external end time to form proxies on Enter, and honors reentrant updates", async () => {
    let mode: "veto" | "accept" | "reentrant" = "veto"
    const pickerRef: {
      current: ReturnType<typeof useTimeRangePicker> | null
    } = { current: null }
    function PickerProbe() {
      pickerRef.current = useTimeRangePicker()
      return null
    }
    const env = await mountInFakeDom(
      <form id="f1-form">
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "11:00" }}
          startName="start"
          endName="end"
          onValueChange={() => {
            if (mode === "veto") return false
            if (mode === "reentrant") {
              mode = "accept"
              pickerRef.current?.actions.setValue({
                from: "08:00",
                to: "09:30",
              })
            }
            return undefined
          }}
        >
          <PickerProbe />
          <TimeRangePickerInput bound="from" aria-label="Start" />
          <TimeRangePickerInput bound="to" aria-label="End" />
        </TimeRangePicker>
      </form>,
    )
    try {
      const endInput = env.container.querySelector('[aria-label="End"]')!
      const startProxy = env.container.querySelector(
        '[data-slot="time-range-picker-field-from"]',
      )!
      const endProxy = env.container.querySelector(
        '[data-slot="time-range-picker-field-to"]',
      )!

      expect(startProxy.value).toBe("09:00")
      expect(endProxy.value).toBe("11:00")

      await env.typeInput(endInput, "10:00")
      await env.pressKey(endInput, "Enter")

      // Vetoed edit must NOT overwrite endProxy with "10:00"
      expect(startProxy.value).toBe("09:00")
      expect(endProxy.value).toBe("11:00")

      // Accepted edit DOES sync endProxy synchronously before submit
      mode = "accept"
      await env.typeInput(endInput, "10:30")
      await env.pressKey(endInput, "Enter")
      expect(startProxy.value).toBe("09:00")
      expect(endProxy.value).toBe("10:30")

      // Reentrant setValue inside onValueChange wins over the typed text in both proxies
      mode = "reentrant"
      await env.typeInput(endInput, "12:00")
      await env.pressKey(endInput, "Enter")
      expect(startProxy.value).toBe("08:00")
      expect(endProxy.value).toBe("09:30")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F2 — preserves an invalid sibling range input when flushing the other input on Apply", async () => {
    const onValueChange = vi.fn()
    let applyResult: boolean | undefined

    function ApplyHarness() {
      const picker = useTimeRangePicker()
      return (
        <button
          type="button"
          data-testid="custom-apply"
          onClick={() => {
            applyResult = picker.actions.commit()
          }}
        >
          Apply
        </button>
      )
    }

    const env = await mountInFakeDom(
      <TimeRangePicker
        commitMode="staged"
        defaultValue={{ from: "09:00", to: "12:00" }}
        onValueChange={onValueChange}
      >
        <TimeRangePickerPanel>
          <TimeRangePickerInput bound="from" aria-label="Panel start" />
          <TimeRangePickerInput bound="to" aria-label="Panel end" />
          <ApplyHarness />
          <TimeRangePickerApply />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Panel start"]',
      )!
      const endInput = env.container.querySelector('[aria-label="Panel end"]')!
      const applyBtn = env.container.querySelector(
        '[data-testid="custom-apply"]',
      )!

      await env.typeInput(endInput, "not-a-time")
      await env.blurInput(endInput, startInput)
      expect(endInput.getAttribute("aria-invalid")).toBe("true")
      expect(endInput.value).toBe("not-a-time")

      await env.typeInput(startInput, "10:00")
      await env.click(applyBtn)

      expect(applyResult).toBe(false)
      expect(onValueChange).not.toHaveBeenCalled()
      expect(endInput.value).toBe("not-a-time")
      expect(endInput.getAttribute("aria-invalid")).toBe("true")

      // Now fix End to valid "11:00" while Start also has valid typed "10:30"
      await env.typeInput(startInput, "10:30")
      await env.typeInput(endInput, "11:00")
      await env.click(applyBtn)

      expect(applyResult).toBe(true)
      expect(onValueChange).toHaveBeenCalledWith({ from: "10:30", to: "11:00" })
    } finally {
      await env.unmount()
    }
  })

  it("astra:F8 — grants partial-selection custom validity strictly to one eligible input in the proxy form and resyncs on form/disabled change", async () => {
    function DualFormHarness({ input1Form }: { readonly input1Form: string }) {
      return (
        <div>
          <form id="form-a" />
          <form id="form-b" />
          <TimeRangePicker
            form="form-a"
            startName="startA"
            endName="endA"
            defaultValue={null}
          >
            <TimeRangePickerPanel>
              <TimeRangePickerInput
                bound="from"
                form="form-a"
                aria-label="Start A"
              />
              <TimeRangePickerInput
                bound="to"
                form={input1Form}
                aria-label="End primary"
              />
              <TimeRangePickerInput
                bound="to"
                form="form-b"
                aria-label="End foreign"
              />
            </TimeRangePickerPanel>
          </TimeRangePicker>
        </div>
      )
    }

    const env = await mountInFakeDom(<DualFormHarness input1Form="form-a" />)
    try {
      const formA = env.document.getElementById("form-a")!
      const formB = env.document.getElementById("form-b")!
      const startA = env.container.querySelector('[aria-label="Start A"]')!
      const endPrimary = env.container.querySelector(
        '[aria-label="End primary"]',
      )!
      const endForeign = env.container.querySelector(
        '[aria-label="End foreign"]',
      )!
      const endProxy = env.container.querySelector(
        '[data-slot="time-range-picker-field-to"]',
      )!

      await env.typeInput(startA, "09:00")
      await env.blurInput(startA)

      expect(endPrimary.validationMessage).not.toBe("")
      expect(endForeign.validationMessage).toBe("")
      expect(endProxy.validationMessage).toBe("")
      expect(formA.checkValidity()).toBe(false)
      expect(formB.checkValidity()).toBe(true)

      // Move primary input from form-a to form-b: must clear its validity and return validity to form-a proxy
      await env.render(<DualFormHarness input1Form="form-b" />)
      expect(endPrimary.validationMessage).toBe("")
      expect(endForeign.validationMessage).toBe("")
      expect(endProxy.validationMessage).not.toBe("")
      expect(formA.checkValidity()).toBe(false)
      expect(formB.checkValidity()).toBe(true)
    } finally {
      await env.unmount()
    }
  })

  it("neon:F4 — never delegates partial-selection custom validity to an inert keepMounted tab-panel input", async () => {
    let setBound: ((b: "from" | "to") => void) | null = null
    function BoundControl() {
      const picker = useTimeRangePicker()
      setBound = picker.actions.setActiveBound
      return null
    }

    const env = await mountInFakeDom(
      <form id="tabs-form">
        <TimeRangePicker
          startName="tabStart"
          endName="tabEnd"
          defaultValue={null}
          defaultActiveBound="from"
        >
          <BoundControl />
          <TimeRangePickerPanel>
            <TimeRangePickerTabs>
              <TimeRangePickerTabsList>
                <TimeRangePickerTab bound="from" />
                <TimeRangePickerTab bound="to" />
              </TimeRangePickerTabsList>
              <TimeRangePickerTabPanel bound="from">
                <TimeRangePickerInput bound="from" aria-label="Tab start" />
              </TimeRangePickerTabPanel>
              <TimeRangePickerTabPanel bound="to">
                <TimeRangePickerInput bound="to" aria-label="Tab end" />
              </TimeRangePickerTabPanel>
            </TimeRangePickerTabs>
          </TimeRangePickerPanel>
        </TimeRangePicker>
      </form>,
    )
    try {
      const tabStart = env.container.querySelector('[aria-label="Tab start"]')!
      const tabEnd = env.container.querySelector('[aria-label="Tab end"]')!
      const endProxy = env.container.querySelector(
        '[data-slot="time-range-picker-field-to"]',
      )!

      await env.typeInput(tabStart, "09:00")
      await env.blurInput(tabStart)

      // "to" panel is inert while activeBound === "from" -> proxy MUST own validity, not inert tabEnd
      expect(tabEnd.closest("[hidden], [inert]")).not.toBeNull()
      expect(tabEnd.validationMessage).toBe("")
      expect(endProxy.validationMessage).not.toBe("")

      // Switching to "to" tab makes tabEnd active -> tabEnd owns validity, proxy clears
      await act(async () => {
        setBound!("to")
      })
      expect(tabEnd.closest("[hidden], [inert]")).toBeNull()
      expect(tabEnd.validationMessage).not.toBe("")
      expect(endProxy.validationMessage).toBe("")

      // Switching back to "from" tab makes tabEnd inert again -> proxy reclaims validity
      await act(async () => {
        setBound!("from")
      })
      expect(tabEnd.validationMessage).toBe("")
      expect(endProxy.validationMessage).not.toBe("")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F9 — preserves a closed external half-range and partial validation across a live Surface remount", async () => {
    function SurfaceWrapperA({ children }: { readonly children: ReactNode }) {
      return <div data-surface-wrapper="a">{children}</div>
    }
    function SurfaceWrapperB({ children }: { readonly children: ReactNode }) {
      return <section data-surface-wrapper="b">{children}</section>
    }
    function RemountingShell(
      props: PickerShellProps<TimeRangeValue, SelectionCommitOpenChangeDetails>,
    ) {
      return (
        <PickerShell
          {...props}
          renderOverlay={({ children }) =>
            props.surface === "drawer" ? (
              <SurfaceWrapperB>{children}</SurfaceWrapperB>
            ) : (
              <SurfaceWrapperA>{children}</SurfaceWrapperA>
            )
          }
        />
      )
    }

    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    function StateProbe() {
      latestStateRef.current = useTimeRangePicker().state
      return null
    }

    const renderTree = (surface: "popover" | "drawer") => (
      <form id="swap-form">
        <TimeRangePickerRootBase
          surface={surface}
          shellComponent={RemountingShell}
          startName="swapStart"
          endName="swapEnd"
          defaultValue={null}
        >
          <StateProbe />
          <TimeRangePickerInput
            bound="from"
            trigger={null}
            aria-label="Swap start"
          />
          <TimeRangePickerInput
            bound="to"
            trigger={null}
            aria-label="Swap end"
          />
        </TimeRangePickerRootBase>
      </form>
    )

    const env = await mountInFakeDom(renderTree("popover"))
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Swap start"]',
      )!
      await env.typeInput(startInput, "09:00")
      await env.blurInput(startInput)

      expect(latestStateRef.current?.value).toEqual({
        from: "09:00",
        to: null,
      })
      expect(latestStateRef.current?.isPartial).toBe(true)
      expect(latestStateRef.current?.invalid).toBe(true)

      // Trigger a live Surface swap that remounts everything below Shell
      await env.render(renderTree("drawer"))

      const remountedStart = env.container.querySelector(
        '[aria-label="Swap start"]',
      )!
      const remountedEnd = env.container.querySelector(
        '[aria-label="Swap end"]',
      )!
      expect(remountedStart.value).toBe("09:00")
      expect(latestStateRef.current?.value).toEqual({
        from: "09:00",
        to: null,
      })
      expect(latestStateRef.current?.isPartial).toBe(true)
      expect(latestStateRef.current?.invalid).toBe(true)
      expect(remountedEnd.validationMessage).not.toBe("")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F12 — keeps overlay open and advances to End when pressing Enter after editing Start clears End", async () => {
    const onOpenChange = vi.fn()
    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    function Probe() {
      latestStateRef.current = useTimeRangePicker().state
      return null
    }

    const env = await mountInFakeDom(
      <TimeRangePickerRootBase
        defaultValue={{ from: "09:00", to: "11:00" }}
        durationPolicy="free"
        commitMode="immediate"
        defaultOpen
        onOpenChange={onOpenChange}
        renderOverlay={({ children }) => <div>{children}</div>}
      >
        <Probe />
        <PickerContainerScopeProvider container="overlay" isVisible>
          <TimePickerContainerContext value="overlay">
            <TimeRangePickerInput bound="from" aria-label="Overlay start" />
            <TimeRangePickerInput bound="to" aria-label="Overlay end" />
          </TimePickerContainerContext>
        </PickerContainerScopeProvider>
      </TimeRangePickerRootBase>,
    )
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Overlay start"]',
      )!
      await env.typeInput(startInput, "12:00")
      await env.pressKey(startInput, "Enter")

      // Must NOT request close; must advance activeBound to "to" and preserve from="12:00"
      expect(onOpenChange).not.toHaveBeenCalledWith(false, expect.anything())
      expect(latestStateRef.current?.open).toBe(true)
      expect(latestStateRef.current?.activeBound).toBe("to")
      expect(latestStateRef.current?.value).toEqual({
        from: "12:00",
        to: null,
      })
    } finally {
      await env.unmount()
    }
  })

  it("astra:F13 — clears stale Sticky Duration after replacing a range via whole-range preset or setValue", async () => {
    let captured: ReturnType<typeof useTimeRangePicker> | null = null
    function Probe() {
      captured = useTimeRangePicker()
      return null
    }

    const env = await mountInFakeDom(
      <TimeRangePicker
        defaultValue={{ from: "09:00", to: "10:00" }}
        durationPolicy="preserve"
        closeOnSelect={false}
      >
        <Probe />
        <TimeRangePickerPanel>
          <TimeRangePickerInput bound="from" aria-label="Sticky start" />
        </TimeRangePickerPanel>
      </TimeRangePicker>,
    )
    try {
      // Apply 30-min Duration Preset -> caches stickyDurationSeconds = 1800
      await act(async () => {
        captured!.actions.applyDuration(1800)
      })
      expect(captured!.state.value).toEqual({ from: "09:00", to: "09:30" })

      // Choose a 2-hour whole-range preset
      await act(async () => {
        captured!.actions.select({ from: "10:00", to: "12:00" })
      })
      expect(captured!.state.value).toEqual({ from: "10:00", to: "12:00" })

      // Move Start to 11:00 -> MUST preserve 2h (11:00–13:00), NOT stale 30 min (11:00–11:30)
      await act(async () => {
        captured!.actions.selectBound("from", "11:00")
      })
      expect(captured!.state.value).toEqual({ from: "11:00", to: "13:00" })

      // Repeat for imperative setValue
      await act(async () => {
        captured!.actions.applyDuration(1800)
      })
      expect(captured!.state.value).toEqual({ from: "11:00", to: "11:30" })
      await act(async () => {
        captured!.actions.setValue({ from: "13:00", to: "15:00" })
      })
      expect(captured!.state.value).toEqual({ from: "13:00", to: "15:00" })
      await act(async () => {
        captured!.actions.selectBound("from", "14:00")
      })
      expect(captured!.state.value).toEqual({ from: "14:00", to: "16:00" })
    } finally {
      await env.unmount()
    }
  })

  it("astra:F14 — seeds closed external Partial Selection on controlled open and enables TimeRangePickerReset", async () => {
    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    let setControlledOpen: ((next: boolean) => void) | null = null

    function ControlledHarness() {
      const [open, setOpen] = useState(false)
      setControlledOpen = setOpen
      function Probe() {
        latestStateRef.current = useTimeRangePicker().state
        return null
      }
      return (
        <TimeRangePickerRootBase
          open={open}
          onOpenChange={setOpen}
          defaultValue={null}
          renderOverlay={({ children }) => <div>{children}</div>}
        >
          <Probe />
          <TimeRangePickerInput
            bound="from"
            trigger={null}
            aria-label="Ext start"
          />
          <TimeRangePickerInput
            bound="to"
            trigger={null}
            aria-label="Ext end"
          />
          <TimeRangePickerReset data-testid="range-reset" />
        </TimeRangePickerRootBase>
      )
    }

    const env = await mountInFakeDom(<ControlledHarness />)
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Ext start"]',
      )!
      const resetBtn = env.container.querySelector(
        '[data-testid="range-reset"]',
      )!

      expect(resetBtn.disabled).toBe(true)

      await env.typeInput(startInput, "09:00")
      await env.blurInput(startInput)

      // Reset MUST become enabled for the external half-range and clear it on click
      expect(latestStateRef.current?.canReset).toBe(true)
      expect(resetBtn.disabled).toBe(false)
      await env.click(resetBtn)
      expect(latestStateRef.current?.value).toBeNull()
      expect(startInput.value).toBe("")
      expect(resetBtn.disabled).toBe(true)

      // Re-enter external Start and flip controlled `open` from false -> true directly
      await env.typeInput(startInput, "09:00")
      await env.blurInput(startInput)
      expect(latestStateRef.current?.value).toEqual({
        from: "09:00",
        to: null,
      })

      await act(async () => {
        setControlledOpen!(true)
      })
      expect(latestStateRef.current?.open).toBe(true)
      expect(latestStateRef.current?.value).toEqual({
        from: "09:00",
        to: null,
      })
      expect(latestStateRef.current?.activeBound).toBe("to")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F23 (range) — Alt+ArrowDown on external End input opens to End tab and respects onOpenChange cancel", async () => {
    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    let cancelOpen = true
    const onValueChange = vi.fn()
    function Probe() {
      latestStateRef.current = useTimeRangePicker().state
      return null
    }

    const env = await mountInFakeDom(
      <TimeRangePickerRootBase
        defaultValue={{ from: "09:00", to: "11:00" }}
        defaultActiveBound="from"
        onValueChange={onValueChange}
        onOpenChange={(next, details) => {
          if (next && cancelOpen) details.cancel()
        }}
      >
        <Probe />
        <TimeRangePickerInput bound="from" aria-label="Range start" />
        <TimeRangePickerInput bound="to" aria-label="Range end" />
        <TimeRangePickerContent>
          <TimeRangePickerSlots />
        </TimeRangePickerContent>
      </TimeRangePickerRootBase>,
    )
    try {
      const endInput = env.container.querySelector('[aria-label="Range end"]')!
      await env.typeInput(endInput, "12:00")
      await env.pressKey(endInput, "ArrowDown", { altKey: true })
      expect(onValueChange).not.toHaveBeenCalled()
      expect(latestStateRef.current?.open).toBe(false)

      cancelOpen = false
      await env.pressKey(endInput, "ArrowDown", { altKey: true })
      expect(onValueChange).toHaveBeenCalledWith({ from: "09:00", to: "12:00" })
      expect(latestStateRef.current?.activeBound).toBe("to")
    } finally {
      await env.unmount()
    }
  })

  it("astra:F25 — preserves validation focus redirection to surviving trigger when another trigger unmounts", async () => {
    function MultiTriggerHarness({
      showSecond,
    }: {
      readonly showSecond: boolean
    }) {
      return (
        <form id="trig-form">
          <TimeRangePicker
            required
            startName="reqStart"
            endName="reqEnd"
            defaultValue={null}
          >
            <TimeRangePickerTrigger bound="from" data-testid="trig-1">
              Trigger 1
            </TimeRangePickerTrigger>
            {showSecond ? (
              <TimeRangePickerTrigger bound="from" data-testid="trig-2">
                Trigger 2
              </TimeRangePickerTrigger>
            ) : null}
          </TimeRangePicker>
        </form>
      )
    }

    const env = await mountInFakeDom(<MultiTriggerHarness showSecond />)
    try {
      await env.render(<MultiTriggerHarness showSecond={false} />)
      const trig1 = env.container.querySelector('[data-testid="trig-1"]')!
      const startProxy = env.container.querySelector(
        '[data-slot="time-range-picker-field-from"]',
      )!
      await act(async () => {
        startProxy.checkValidity()
      })
      expect(env.document.activeElement).toBe(trig1)
    } finally {
      await env.unmount()
    }
  })

  it("astra:F28 — formats range slot durations at most once per option in custom List and custom Slots renderers", () => {
    const countFormatterCalls = (renderView: () => ReactNode) => {
      const spy = vi.fn(
        (seconds: number, granularity: "hour" | "minute" | "second") =>
          formatDuration(seconds, granularity),
      )
      renderToString(
        <TimeRangePicker
          defaultValue={{ from: "09:00", to: "10:00" }}
          min="00:00"
          max="23:45"
          minuteStep={15}
          formatDuration={spy}
        >
          <TimeRangePickerPanel>{renderView()}</TimeRangePickerPanel>
        </TimeRangePicker>,
      )
      return spy.mock.calls.length
    }

    const defaultListCalls = countFormatterCalls(() => (
      <TimeRangePickerList bound="to" />
    ))
    const customListCalls = countFormatterCalls(() => (
      <TimeRangePickerList bound="to">
        {(slot: TimeRangeSlotDescriptor) => (
          <span>
            {slot.label} {slot.durationLabel}
          </span>
        )}
      </TimeRangePickerList>
    ))
    const customSlotsCalls = countFormatterCalls(() => (
      <TimeRangePickerSlots bound="to">
        {(slot: TimeRangeSlotDescriptor) => (
          <TimeRangePickerSlot value={slot.value} />
        )}
      </TimeRangePickerSlots>
    ))

    expect(defaultListCalls).toBeGreaterThan(0)
    expect(customListCalls).toBe(defaultListCalls)
    expect(customSlotsCalls).toBe(defaultListCalls)
  })

  it("neon:F6 — enforces config.fromGrid on external bound=from input while keeping reachable from > currentTo allowed", async () => {
    const onValueChange = vi.fn<(next: CompleteTimeRange | null) => void>()
    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    function Probe() {
      latestStateRef.current = useTimeRangePicker().state
      return null
    }

    const env = await mountInFakeDom(
      <TimeRangePicker
        min="09:00"
        max="17:00"
        minuteStep={30}
        minDurationSeconds={3600}
        durationPolicy="preserve"
        defaultValue={{ from: "15:00", to: "16:00" }}
        onValueChange={onValueChange}
      >
        <Probe />
        <TimeRangePickerInput bound="from" aria-label="Bounded start" />
        <TimeRangePickerInput bound="to" aria-label="Bounded end" />
      </TimeRangePicker>,
    )
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Bounded start"]',
      )!
      const endInput = env.container.querySelector(
        '[aria-label="Bounded end"]',
      )!

      // 17:00 has zero reachable valid end times under max=17:00, minDurationSeconds=3600;
      // fromGrid snaps it to 16:00 (valid 16:00–17:00) instead of stranding in an uncompletable partial
      await env.typeInput(startInput, "17:00")
      await env.blurInput(startInput)
      expect(latestStateRef.current?.isPartial).toBe(false)
      expect(latestStateRef.current?.value).toEqual({
        from: "16:00",
        to: "17:00",
      })
      expect(startInput.value).toBe("16:00")
      expect(endInput.value).toBe("17:00")
      expect(onValueChange).toHaveBeenLastCalledWith({
        from: "16:00",
        to: "17:00",
      })

      // ArrowUp from 16:00 must NOT step into unreachable 16:30 or 17:00
      onValueChange.mockClear()
      await act(async () => {
        startInput.focus()
      })
      await env.pressKey(startInput, "ArrowUp")
      expect(onValueChange).not.toHaveBeenCalled()
      expect(startInput.value).toBe("16:00")
      expect(endInput.value).toBe("17:00")
    } finally {
      await env.unmount()
    }

    // Reachable from > currentTo (e.g. 12:00 while to=10:00 under free policy) MUST stay permitted
    const freeEnv = await mountInFakeDom(
      <TimeRangePicker
        min="09:00"
        max="17:00"
        minuteStep={30}
        minDurationSeconds={3600}
        durationPolicy="free"
        defaultValue={{ from: "09:00", to: "10:00" }}
      >
        <Probe />
        <TimeRangePickerInput bound="from" aria-label="Free start" />
        <TimeRangePickerInput bound="to" aria-label="Free end" />
      </TimeRangePicker>,
    )
    try {
      const startInput = freeEnv.container.querySelector(
        '[aria-label="Free start"]',
      )!
      await freeEnv.typeInput(startInput, "12:00")
      await freeEnv.blurInput(startInput)
      expect(startInput.value).toBe("12:00")
      expect(latestStateRef.current?.value?.from).toBe("12:00")
    } finally {
      await freeEnv.unmount()
    }
  })

  it("clears stale external partial and blur error on controlled value change without cross-component render-phase setState", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const latestStateRef: {
      current: ReturnType<typeof useTimeRangePicker>["state"] | null
    } = { current: null }
    function Probe() {
      latestStateRef.current = useTimeRangePicker().state
      return null
    }
    let setControlledValue!: (next: TimeRangeValue) => void
    function ControlledHarness() {
      const [val, setVal] = useState<TimeRangeValue>(null)
      setControlledValue = setVal
      return (
        <TimeRangePicker value={val} onValueChange={setVal}>
          <Probe />
          <TimeRangePickerInput bound="from" aria-label="Controlled start" />
          <TimeRangePickerInput bound="to" aria-label="Controlled end" />
        </TimeRangePicker>
      )
    }

    const env = await mountInFakeDom(<ControlledHarness />)
    try {
      const startInput = env.container.querySelector(
        '[aria-label="Controlled start"]',
      )!
      const endInput = env.container.querySelector(
        '[aria-label="Controlled end"]',
      )!

      await env.typeInput(startInput, "09:00")
      await env.blurInput(startInput)
      expect(latestStateRef.current?.isPartial).toBe(true)
      expect(latestStateRef.current?.invalid).toBe(true)
      expect(endInput.getAttribute("aria-invalid")).toBe("true")

      await act(async () => {
        setControlledValue({ from: "10:00", to: "11:00" })
      })
      expect(latestStateRef.current?.isPartial).toBe(false)
      expect(latestStateRef.current?.invalid).toBe(false)
      expect(endInput.getAttribute("aria-invalid")).toBeNull()
      expect(startInput.value).toBe("10:00")
      expect(endInput.value).toBe("11:00")

      // ABA transition back to null must not resurrect the stale partial or blur error
      await act(async () => {
        setControlledValue(null)
      })
      expect(latestStateRef.current?.isPartial).toBe(false)
      expect(latestStateRef.current?.invalid).toBe(false)
      expect(endInput.getAttribute("aria-invalid")).toBeNull()
      expect(startInput.value).toBe("")
      expect(endInput.value).toBe("")
      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      await env.unmount()
      consoleErrorSpy.mockRestore()
    }
  })
})
