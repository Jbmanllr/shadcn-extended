// @vitest-environment jsdom
import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DateTimePickerCalendarBase,
  DateTimePickerContainerContext,
  DateTimePickerNowBase,
  DateTimePickerPanelBase,
  DateTimePickerRootBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTimeColumnsBase,
  DateTimePickerTriggerBase,
  useDateTimePicker,
  useDateTimePickerActions,
  useDateTimePickerConfig,
  type DateTimePickerActionsContextValue,
  type DateTimePickerConfigContextValue,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker-base"
import {
  TimePickerContainerContext,
  useTimePickerActions,
  type TimePickerActionsContextValue,
} from "@/components/ui/time-picker-base"
import { getWallDateTimeParts } from "@systheme/time/dst"

import { mountPicker } from "../shared/picker-client"
import { createTestRoot } from "../../../setup/react-client"

function toUtcIso(date: Date | undefined): string | undefined {
  return date !== undefined ? Date.prototype.toISOString.call(date) : undefined
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("DateTimePickerRootBase hardening — docs, month, bounds, zone, intent, clock", () => {
  it("neon:F5 — preserves uncontrolled WallYearMonth across westward timeZone switches and preserves manual navigation on timezone-only controlled updates", async () => {
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    // 1. Uncontrolled defaultMonth June 2026 in UTC -> switch westward to America/New_York => stays June 2026
    await env.render(
      <DateTimePickerRootBase
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        timeZone="UTC"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 6,
    })

    await env.render(
      <DateTimePickerRootBase
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        timeZone="America/New_York"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(
      getWallDateTimeParts(latest!.state.month, "America/New_York"),
    ).toMatchObject({
      year: 2026,
      month: 6,
    })

    env.unmount()

    // 2. Controlled value June 15 in UTC -> navigate to August -> switch timeZone to Europe/Paris => stays August 2026
    const env2 = createTestRoot()
    const controlledDate = new Date("2026-06-15T12:00:00.000Z")
    await env2.render(
      <DateTimePickerRootBase value={controlledDate} timeZone="UTC">
        <Probe />
      </DateTimePickerRootBase>,
    )
    await act(async () => {
      latest!.actions.setMonth(new Date("2026-08-01T00:00:00.000Z"))
    })
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 8,
    })

    await env2.render(
      <DateTimePickerRootBase value={controlledDate} timeZone="Europe/Paris">
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(
      getWallDateTimeParts(latest!.state.month, "Europe/Paris"),
    ).toMatchObject({
      year: 2026,
      month: 8,
    })

    env2.unmount()
  })

  it("astra:F5 — enforces active bounds on canReset/reset, staged Apply when constraints tighten, and actions.setValue (keeping DST Disambiguation bypassed)", async () => {
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null
    const onValueChange = vi.fn()

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    // 1. Out-of-bounds resetValue disables canReset and blocks reset()
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        resetValue={new Date("2026-06-01T12:00:00.000Z")}
        minDateTime={new Date("2026-06-02T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.canReset).toBe(false)
    await act(async () => {
      latest!.actions.reset()
    })
    expect(onValueChange).not.toHaveBeenCalled()

    // 2. actions.setValue rejects out-of-bounds instants
    await act(async () => {
      latest!.actions.setValue(new Date("2026-06-01T12:00:00.000Z"))
    })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-06-05T12:00:00.000Z",
    )

    // 3. Staged Apply rejects a draft whose minDateTime tightened while open
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        commitMode="staged"
        defaultOpen
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        minDateTime={new Date("2026-06-02T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    await act(async () => {
      internalActions!.selectDate(new Date("2026-06-06T12:00:00.000Z"))
    })
    expect(latest!.state.canCommit).toBe(true)

    // Tighten minDateTime past the staged June 6 draft
    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        commitMode="staged"
        defaultOpen
        defaultValue={new Date("2026-06-05T12:00:00.000Z")}
        minDateTime={new Date("2026-06-10T00:00:00.000Z")}
        onValueChange={onValueChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.canCommit).toBe(false)
    let committed = true
    await act(async () => {
      committed = latest!.actions.commit()
    })
    expect(committed).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    env.unmount()

    // 4. actions.setValue still bypasses DST Disambiguation ("reject") for in-bounds concrete fold instants
    const env2 = createTestRoot()
    const onFoldChange = vi.fn()
    await env2.render(
      <DateTimePickerRootBase
        timeZone="America/New_York"
        dstDisambiguation="reject"
        onValueChange={onFoldChange}
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    const foldInstant = new Date("2026-11-01T06:30:00.000Z")
    await act(async () => {
      latest!.actions.setValue(foldInstant)
    })
    expect(onFoldChange).toHaveBeenCalledTimes(1)
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-11-01T06:30:00.000Z",
    )
    env2.unmount()
  })

  it("astra:F7 — reprojects uncontrolled and staged resolved drafts on timeZone change so the next time edit stays on the right civil day", async () => {
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    // 2026-07-01T01:00:00Z = July 1 01:00 UTC = June 30 18:00 PDT in America/Los_Angeles
    await env.render(
      <DateTimePickerRootBase
        defaultValue={new Date("2026-07-01T01:00:00.000Z")}
        timeZone="UTC"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 7, day: 1 })

    // Switch zone to America/Los_Angeles
    await env.render(
      <DateTimePickerRootBase
        defaultValue={new Date("2026-07-01T01:00:00.000Z")}
        timeZone="America/Los_Angeles"
      >
        <Probe />
      </DateTimePickerRootBase>,
    )
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 6, day: 30 })
    expect(latest!.state.wallTime).toEqual({ hour: 18, minute: 0, second: 0 })

    // Editing displayed 18:00 -> 19:00 must land on June 30 19:00 PDT (2026-07-01T02:00:00Z), NOT July 1 19:00 PDT!
    await act(async () => {
      internalActions!.selectTime("19:00", { close: false })
    })
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-07-01T02:00:00.000Z",
    )

    env.unmount()
  })

  it("astra:F17 — preserves committed spring-forward wall-clock intent across clean cancel/discard and abandoned staged edits", async () => {
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null
    let internalActions: DateTimePickerActionsContextValue | null = null
    let currentValue: Date | undefined = new Date("2026-03-07T07:30:00.000Z") // Mar 7 02:30 EST

    function Probe() {
      latest = useDateTimePicker()
      internalActions = useDateTimePickerActions()
      return null
    }

    const renderControlled = async (commitMode: "immediate" | "staged") => {
      await env.render(
        <DateTimePickerRootBase
          value={currentValue}
          onValueChange={(next) => {
            currentValue = next
          }}
          timeZone="America/New_York"
          commitMode={commitMode}
          defaultOpen
        >
          <Probe />
        </DateTimePickerRootBase>,
      )
    }

    await renderControlled("immediate")

    // Move Mar 7 02:30 -> Mar 8 spring-forward (commits 03:30 EDT = 07:30Z, wall intent 02:30)
    await act(async () => {
      internalActions!.selectDate(new Date("2026-03-08T12:00:00.000Z"))
    })
    expect(toUtcIso(currentValue)).toBe("2026-03-08T07:30:00.000Z")
    await renderControlled("immediate")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Cancel and discard on clean state must NOT erase committed 02:30 intent
    await act(async () => {
      latest!.actions.cancel()
      latest!.actions.discard()
    })
    await renderControlled("staged")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Staging an edit and canceling must ALSO preserve committed 02:30 intent
    await act(async () => {
      internalActions!.selectTime("10:00", { close: false })
    })
    await act(async () => {
      latest!.actions.cancel()
    })
    await renderControlled("immediate")
    expect(latest!.state.wallTime).toEqual({ hour: 2, minute: 30, second: 0 })

    // Selecting Mar 9 must restore 02:30 EDT (06:30Z), NOT 03:30 EDT (07:30Z)!
    await act(async () => {
      internalActions!.selectDate(new Date("2026-03-09T12:00:00.000Z"))
    })
    expect(toUtcIso(currentValue)).toBe("2026-03-09T06:30:00.000Z")

    env.unmount()
  })

  it("astra:F26 — refreshes inline Now availability across minDateTime and refreshes unpinned resolvedToday across civil midnight", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T23:59:00.000Z"))

    const env = createTestRoot()
    let latestConfig: DateTimePickerConfigContextValue | null = null

    function Probe() {
      latestConfig = useDateTimePickerConfig()
      return null
    }

    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        minDateTime={new Date("2026-06-16T00:00:00.000Z")}
      >
        <Probe />
        <DateTimePickerPanelBase>
          <DateTimePickerNowBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    const nowButton = env.container.querySelector<HTMLButtonElement>(
      '[data-slot="date-time-picker-now"]',
    )
    expect(nowButton).not.toBeNull()
    expect(nowButton!.disabled).toBe(true)
    expect(
      getWallDateTimeParts(latestConfig!.resolvedToday, "UTC"),
    ).toMatchObject({ year: 2026, month: 6, day: 15 })

    // Advance clock 65 seconds across both minDateTime and civil midnight
    await act(async () => {
      vi.advanceTimersByTime(65_000)
    })

    expect(nowButton!.disabled).toBe(false)
    expect(
      getWallDateTimeParts(latestConfig!.resolvedToday, "UTC"),
    ).toMatchObject({ year: 2026, month: 6, day: 16 })

    env.unmount()
  })

  it("keeps the civil day independent of a stalled Now clock and resumes both on foreground events", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T23:59:00Z"))
    const env = createTestRoot()
    const added = vi.spyOn(window, "addEventListener")
    const removed = vi.spyOn(window, "removeEventListener")
    let instant = new Date()
    const getNow = vi.fn(() => instant)
    let config: DateTimePickerConfigContextValue | null = null

    function Probe() {
      config = useDateTimePickerConfig()
      return null
    }

    try {
      await env.render(
        <DateTimePickerRootBase
          timeZone="UTC"
          minDateTime={new Date("2026-06-16T00:00:00Z")}
          getNow={getNow}
        >
          <Probe />
          <DateTimePickerPanelBase>
            <DateTimePickerNowBase />
          </DateTimePickerPanelBase>
        </DateTimePickerRootBase>,
      )
      const now = env.container.querySelector<HTMLButtonElement>(
        '[data-slot="date-time-picker-now"]',
      )!
      expect(now.disabled).toBe(true)
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(toUtcIso(config!.resolvedToday)).toBe("2026-06-16T00:00:00.000Z")
      expect(now.disabled).toBe(true)
      expect(getNow).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(1)

      instant = new Date()
      const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden")
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"))
      })
      expect(getNow).toHaveBeenCalledTimes(2)
      visibility.mockReturnValue("visible")
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"))
      })
      expect(now.disabled).toBe(false)
      expect(getNow).toHaveBeenCalledTimes(3)
      expect(vi.getTimerCount()).toBe(2)

      vi.setSystemTime(new Date("2026-06-17T01:00:00Z"))
      instant = new Date("2026-06-15T23:59:00Z")
      await act(async () => {
        window.dispatchEvent(new Event("focus"))
      })
      expect(now.disabled).toBe(true)
      expect(toUtcIso(config!.resolvedToday)).toBe("2026-06-17T00:00:00.000Z")
      expect(getNow).toHaveBeenCalledTimes(4)
      expect(vi.getTimerCount()).toBe(2)
    } finally {
      env.unmount()
    }
    expect(vi.getTimerCount()).toBe(0)
    const focusListeners = added.mock.calls.filter(([type]) => type === "focus")
    expect(focusListeners).toHaveLength(2)
    for (const [type, listener] of focusListeners) {
      expect(removed).toHaveBeenCalledWith(type, listener)
    }
    window.dispatchEvent(new Event("focus"))
    document.dispatchEvent(new Event("visibilitychange"))
    expect(getNow).toHaveBeenCalledTimes(4)
  })

  it("astra:F6 — translates Calendar timeZone overrides for day selection, month navigation, and effectiveMonth projection", async () => {
    // Eastward Calendar timeZone="Asia/Tokyo" under root timeZone="UTC":
    //    clicking Tokyo June 12 (2026-06-11T15:00Z) must select June 12 in root UTC,
    //    and advancing to Tokyo July 1 (2026-06-30T15:00Z) must move root month to July 2026.
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null
    const onMonthChange = vi.fn()

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    await env.render(
      <DateTimePickerRootBase
        timeZone="UTC"
        defaultTime="10:00"
        defaultMonth={new Date("2026-06-01T00:00:00.000Z")}
        onMonthChange={onMonthChange}
      >
        <Probe />
        <DateTimePickerPanelBase>
          <DateTimePickerCalendarBase timeZone="Asia/Tokyo" />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )

    const june12Btn = env.container.querySelector<HTMLButtonElement>(
      'td[data-day="2026-06-12"] button',
    )
    expect(june12Btn).not.toBeNull()
    expect(june12Btn!.disabled).toBe(false)
    await act(async () => june12Btn!.click())
    expect(latest!.state.ymd).toEqual({ year: 2026, month: 6, day: 12 })
    expect(toUtcIso(latest!.state.committedValue)).toBe(
      "2026-06-12T10:00:00.000Z",
    )

    const nextMonthBtn = env.container.querySelector<HTMLButtonElement>(
      'button[aria-label*="next" i]',
    )
    expect(nextMonthBtn).not.toBeNull()
    expect(nextMonthBtn!.disabled).toBe(false)
    await act(async () => nextMonthBtn!.click())
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 7,
    })

    env.unmount()
  })

  it("astra:F8 — assigns Partial Selection custom validity only to the single winning input matching the proxy form and resyncs when input form/disabled changes", async () => {
    const env = createTestRoot()
    let internalActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      internalActions = useDateTimePickerActions()
      return null
    }

    const renderForm = async (firstInputForm?: string) => {
      await env.render(
        <div>
          <form id="form-a">
            <DateTimePickerRootBase
              timeZone="UTC"
              commitMode="immediate"
              name="scheduledAt"
            >
              <Probe />
              <DateTimePickerPanelBase>
                <DateTimePickerTimeInputBase
                  data-testid="input-1"
                  form={firstInputForm}
                />
                <DateTimePickerTimeInputBase
                  data-testid="input-2"
                  form="form-b"
                />
              </DateTimePickerPanelBase>
            </DateTimePickerRootBase>
          </form>
          <form id="form-b" />
        </div>,
      )
    }

    await renderForm(undefined)

    // Select a date only -> Partial Selection in immediate mode
    await act(async () => {
      internalActions!.selectDate(new Date("2026-06-15T12:00:00.000Z"))
    })

    const input1 = env.container.querySelector<HTMLInputElement>(
      'input[data-testid="input-1"]',
    )!
    const input2 = env.container.querySelector<HTMLInputElement>(
      'input[data-testid="input-2"]',
    )!
    const proxy = env.container.querySelector<HTMLInputElement>(
      'input[data-slot="date-time-picker-field"]',
    )!

    expect(input1.validationMessage).toBe("Select both date and time")
    // Unrelated form-b input MUST NOT receive custom validity!
    expect(input2.validationMessage).toBe("")
    expect(proxy.validationMessage).toBe("")

    // Reassign input-1 to form="form-b" -> neither input matches form-a proxy; validity falls back to proxy and input-1 clears
    await renderForm("form-b")
    expect(input1.validationMessage).toBe("")
    expect(input2.validationMessage).toBe("")
    expect(proxy.validationMessage).toBe("Select both date and time")

    env.unmount()
  })

  it("astra:F9 — preserves typed overlay TimeInput text across live Surface/Tabs remounts and clears it on discard/cancel", async () => {
    const env = createTestRoot()
    let timeActions: TimePickerActionsContextValue | null = null
    let dtActions: DateTimePickerActionsContextValue | null = null

    function Probe() {
      timeActions = useTimePickerActions()
      dtActions = useDateTimePickerActions()
      return null
    }

    // Use a custom ShellComponent prop? Even simpler: toggle `key` on children inside DateTimePickerRootBase
    // OR toggle surface/layout to remount DateTimePickerTimeInputBase inside overlay container!
    const renderWithSwap = async (swapKey: string) => {
      await env.render(
        <DateTimePickerRootBase timeZone="UTC" commitMode="staged" defaultOpen>
          <Probe />
          <DateTimePickerContainerContext value="overlay">
            <TimePickerContainerContext value="overlay">
              <DateTimePickerTimeInputBase
                key={swapKey}
                data-testid="overlay-time-input"
              />
            </TimePickerContainerContext>
          </DateTimePickerContainerContext>
        </DateTimePickerRootBase>,
      )
    }

    await renderWithSwap("popover")
    expect(typeof timeActions!.getOverlayDraftText).toBe("function")
    expect(typeof timeActions!.setOverlayDraftText).toBe("function")

    // Simulate typing "14:4" into overlay TimeInput without blurring
    await act(async () => {
      timeActions!.setOverlayDraftText!("default", "14:4")
    })

    // Simulate a live Surface / Tabs swap remounting DateTimePickerTimeInputBase
    await renderWithSwap("drawer")
    const inputAfterSwap = env.container.querySelector(
      '[data-slot="date-time-picker-time-input"]',
    )
    expect(inputAfterSwap).not.toBeNull()
    const innerInput = inputAfterSwap!.querySelector("input")
    expect(innerInput?.value).toBe("14:4")

    // Discard clears the lifted overlay draft buffer
    await act(async () => {
      dtActions!.discard()
    })
    expect(timeActions!.getOverlayDraftText!("default")).toBeNull()

    env.unmount()
  })

  it("astra:F24 — native form reset realigns uncontrolled month back to controlled value month", async () => {
    vi.useFakeTimers()
    const env = createTestRoot()
    let latest: UseDateTimePickerResult | null = null

    function Probe() {
      latest = useDateTimePicker()
      return null
    }

    const controlledJune = new Date("2026-06-15T12:00:00.000Z")
    await env.render(
      <form id="reset-form">
        <DateTimePickerRootBase
          value={controlledJune}
          timeZone="UTC"
          name="scheduledAt"
        >
          <Probe />
          <DateTimePickerPanelBase />
        </DateTimePickerRootBase>
      </form>,
    )

    // User browses to August 2026
    await act(async () => {
      latest!.actions.setMonth(new Date("2026-08-01T00:00:00.000Z"))
    })
    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 8,
    })

    // Dispatch native <form> reset event
    const formEl = env.container.querySelector("form")!
    await act(async () => {
      formEl.reset()
      vi.advanceTimersByTime(10)
    })

    expect(getWallDateTimeParts(latest!.state.month, "UTC")).toMatchObject({
      year: 2026,
      month: 6,
    })

    env.unmount()
  })

  it("astra:F25 — unmounting the latest trigger preserves hasTriggerStore and validation focus redirection to a surviving trigger", async () => {
    const env = createTestRoot()
    let latestConfig: DateTimePickerConfigContextValue | null = null

    function Probe() {
      latestConfig = useDateTimePickerConfig()
      return null
    }

    const renderTriggers = async (showSecond: boolean) => {
      await env.render(
        <form id="multi-trigger-form">
          <DateTimePickerRootBase timeZone="UTC" name="scheduledAt" required>
            <Probe />
            <DateTimePickerTriggerBase data-testid="trigger-1">
              Trigger 1
            </DateTimePickerTriggerBase>
            {showSecond ? (
              <DateTimePickerTriggerBase data-testid="trigger-2">
                Trigger 2
              </DateTimePickerTriggerBase>
            ) : null}
          </DateTimePickerRootBase>
        </form>,
      )
    }

    await renderTriggers(true)
    expect(latestConfig!.hasTriggerStore.getSnapshot()).toBe(true)

    // Unmount trigger-2 while trigger-1 stays mounted
    await renderTriggers(false)
    expect(latestConfig!.hasTriggerStore.getSnapshot()).toBe(true)

    const trigger1 = env.container.querySelector('[data-testid="trigger-1"]')
    const proxy = env.container.querySelector<HTMLInputElement>(
      '[data-slot="date-time-picker-field"]',
    )
    expect(trigger1).not.toBeNull()
    expect(proxy).not.toBeNull()

    await act(async () => proxy!.focus())
    expect(document.activeElement).toBe(trigger1)

    env.unmount()
  })
})

describe("DateTimePicker hardening — transitions, DST, matchers, and grid", () => {
  it("keeps immediate overlay open and preserves column goal and pending inputs when onValueChange vetoes or preservePendingInputs is true", async () => {
    let veto = true
    const closeSpy = vi.fn()
    const overlayActionsRef = {
      current: { close: closeSpy, unmount: vi.fn() },
    }
    const siblingDiscard = vi.fn()
    const actionsRef: {
      current: ReturnType<typeof useDateTimePickerActions> | null
    } = { current: null }

    function ActionsProbe() {
      actionsRef.current = useDateTimePickerActions()
      return null
    }

    const env = await mountPicker(
      <DateTimePickerRootBase
        timeZone="UTC"
        hourCycle={24}
        commitMode="immediate"
        defaultOpen
        defaultValue={new Date("2026-06-15T09:00:00.000Z")}
        resetValue={new Date("2026-06-15T08:00:00.000Z")}
        getNow={() => new Date("2026-06-15T12:00:00.000Z")}
        onValueChange={() => (veto ? false : undefined)}
        actionsRef={overlayActionsRef}
        renderOverlay={({ children }) => <div>{children}</div>}
      >
        <ActionsProbe />
        <DateTimePickerContainerContext value="overlay">
          <TimePickerContainerContext value="overlay">
            <DateTimePickerTimeInputBase aria-label="Overlay time" />
            <DateTimePickerTimeColumnsBase />
          </TimePickerContainerContext>
        </DateTimePickerContainerContext>
      </DateTimePickerRootBase>,
    )

    try {
      const actions = actionsRef.current!
      const unregisterSibling = actions.registerPendingInput({
        flushPendingInput: () => true,
        discardPendingInput: siblingDiscard,
        hasDirtyPendingInput: () => true,
      })

      try {
        // Seed columnGoal before vetoed actions
        actions.setColumnGoal({ hour: 9, minute: 30, second: 0 })

        // 1. Vetoed Enter in immediate-mode TimeInput must NOT close overlay or clear goal/sibling pending inputs
        const overlayInput = env.container.querySelector<HTMLInputElement>(
          '[aria-label="Overlay time"]',
        )!
        await env.typeInput(overlayInput, "11:00")
        await env.pressKey(overlayInput, "Enter")
        expect(closeSpy).not.toHaveBeenCalled()
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        // 2. Vetoed Enter in immediate-mode TimeColumns must NOT close overlay or clear/overwrite goal
        const hourCol = env.container.querySelector<HTMLElement>(
          '[data-slot="date-time-picker-time-column-list"][data-column="hour"]',
        )!
        const hour11 = hourCol.querySelector<HTMLElement>(
          '[data-option-key="11"]',
        )!
        await act(async () => {
          hour11.focus()
        })
        await env.pressKey(hour11, "Enter")
        expect(closeSpy).not.toHaveBeenCalled()
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        // 3. Direct vetoed selectTime, selectDate, select, selectPreset, now, clear, reset preserve columnGoal
        expect(actions.selectTime("10:00", { close: true })).toBe(false)
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        await act(async () => {
          actions.selectDate(new Date("2026-06-16T12:00:00.000Z"))
          actions.select(new Date("2026-06-16T10:00:00.000Z"))
          actions.selectPreset(new Date("2026-06-16T11:00:00.000Z"))
          actions.now()
        })
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })
        expect(siblingDiscard).not.toHaveBeenCalled()

        await act(async () => {
          actions.clear()
          actions.reset()
        })
        expect(actions.getColumnGoal()).toEqual({
          hour: 9,
          minute: 30,
          second: 0,
        })

        // 4. When accepted, preservePendingInputs: true preserves registered pending inputs
        veto = false
        siblingDiscard.mockClear()
        let acceptedResult: boolean | undefined
        await act(async () => {
          acceptedResult = actions.selectTime("11:30", {
            close: false,
            preservePendingInputs: true,
          })
        })
        expect(acceptedResult).toBe(true)
        expect(siblingDiscard).not.toHaveBeenCalled()

        // Without preservePendingInputs, accepted selectTime discards pending inputs and clears columnGoal
        await act(async () => {
          acceptedResult = actions.selectTime("11:45", { close: false })
        })
        expect(acceptedResult).toBe(true)
        expect(siblingDiscard).toHaveBeenCalledTimes(1)
        expect(actions.getColumnGoal()).toBeNull()
      } finally {
        unregisterSibling()
      }
    } finally {
      env.unmount()
    }
  })

  it("evaluates Now availability once per clock tick and installs zero idle timers/listeners without a mounted active Now button", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-06-15T10:00:00.000Z"))

    const getNow = vi.fn(() => new Date())
    const isTimeDisabled = vi.fn(
      (parts: { readonly hour: number; readonly minute: number }) =>
        parts.hour === 10 && parts.minute < 2,
    )

    // 1. Closed picker with zero mounted Now buttons installs zero timers/listeners and never invokes getNow
    const added = vi.spyOn(document, "addEventListener")
    const removed = vi.spyOn(document, "removeEventListener")
    const visibilityListeners = () =>
      added.mock.calls.filter(([name]) => name === "visibilitychange")
    const idleEnv = await mountPicker(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T00:00:00.000Z")}
        isTimeDisabled={isTimeDisabled}
        getNow={getNow}
      >
        <DateTimePickerTriggerBase>Open</DateTimePickerTriggerBase>
        <DateTimePickerContainerContext value="overlay">
          <DateTimePickerNowBase data-testid="closed-overlay-now" />
        </DateTimePickerContainerContext>
      </DateTimePickerRootBase>,
    )
    try {
      expect(getNow).toHaveBeenCalledTimes(0)
      expect(vi.getTimerCount()).toBe(0)
      expect(visibilityListeners()).toHaveLength(0)
    } finally {
      idleEnv.unmount()
    }

    // 2. Inline Panel with mounted DateTimePickerNowBase evaluates once on mount and ONCE per clock tick
    getNow.mockClear()
    const inlineEnv = await mountPicker(
      <DateTimePickerRootBase
        timeZone="UTC"
        today={new Date("2026-06-15T00:00:00.000Z")}
        isTimeDisabled={isTimeDisabled}
        getNow={getNow}
      >
        <DateTimePickerPanelBase>
          <DateTimePickerNowBase />
        </DateTimePickerPanelBase>
      </DateTimePickerRootBase>,
    )
    try {
      const nowButton = inlineEnv.container.querySelector<HTMLButtonElement>(
        '[data-slot="date-time-picker-now"]',
      )!
      expect(nowButton).not.toBeNull()
      expect(nowButton.disabled).toBe(true)
      expect(getNow).toHaveBeenCalledTimes(1)
      expect(vi.getTimerCount()).toBe(1)
      expect(visibilityListeners()).toHaveLength(1)

      // Tick 1: 10:01 — still disabled, getNow invoked ONCE (total 2, not 3)
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(nowButton.disabled).toBe(true)
      expect(getNow).toHaveBeenCalledTimes(2)
      expect(vi.getTimerCount()).toBe(1)

      // Tick 2: 10:02 — becomes enabled, getNow invoked ONCE (total 3, not 5)
      await act(async () => {
        vi.advanceTimersByTime(60_000)
      })
      expect(nowButton.disabled).toBe(false)
      expect(getNow).toHaveBeenCalledTimes(3)

      // Unmounting Now tears down the timer and document listener cleanly
      await inlineEnv.render(
        <DateTimePickerRootBase
          timeZone="UTC"
          today={new Date("2026-06-15T00:00:00.000Z")}
          isTimeDisabled={isTimeDisabled}
          getNow={getNow}
        >
          <DateTimePickerPanelBase>No now button</DateTimePickerPanelBase>
        </DateTimePickerRootBase>,
      )
      expect(vi.getTimerCount()).toBe(0)
      expect(removed).toHaveBeenCalledWith(...visibilityListeners()[0]!)
      expect(visibilityListeners()).toHaveLength(1)
    } finally {
      inlineEnv.unmount()
    }
  })
})
