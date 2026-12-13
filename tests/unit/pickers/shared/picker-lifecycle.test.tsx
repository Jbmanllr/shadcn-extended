// @vitest-environment jsdom
import { act, type ComponentProps } from "react"
import { TZDate } from "react-day-picker"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  usePickerFormField,
  type PickerFormFieldController,
} from "@/components/ui/shadcn-extended/picker-form-field"
import { useTabAutoAdvanceFocus } from "@/components/ui/shadcn-extended/picker-tabs"
import { observeListeners } from "./picker-client"
import { createTestRoot } from "../../../setup/react-client"

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe("useTabAutoAdvanceFocus controlled startTransition & expiry (F18)", () => {
  it("retains pending arrival focus across microtasks and frame 1 for startTransition controlled tab switches, expires declined switches after 2 frames, and cancels queued rAF on unmount", async () => {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
    })
    const cancelFrame = vi.spyOn(window, "cancelAnimationFrame")
    const root = createTestRoot()
    const departingPanel = document.createElement("section")
    const activeDayButton = departingPanel.appendChild(
      document.createElement("button"),
    )
    const evacuationTarget = document.createElement("button")
    const arrivalTarget = document.createElement("button")
    vi.spyOn(evacuationTarget, "focus")
    vi.spyOn(arrivalTarget, "focus")
    const onSwitchTab = vi.fn()

    let handle: ReturnType<
      typeof useTabAutoAdvanceFocus<"date" | "time">
    > | null = null

    function Probe({ activeTab }: { readonly activeTab: "date" | "time" }) {
      handle = useTabAutoAdvanceFocus<"date" | "time">({
        activeTab,
        inputCapability: "fine",
        getDepartingPanel: () => departingPanel,
        getEvacuationTarget: () => evacuationTarget,
        getArrivalTarget: () => arrivalTarget,
        onSwitchTab,
      })
      return null
    }

    await root.render(<Probe activeTab="date" />)
    root.container.append(departingPanel, evacuationTarget, arrivalTarget)
    activeDayButton.focus()

    // 1. Controlled startTransition acceptance: survives microtask drain AND frame 1 before committing activeTab="time"
    await act(async () => {
      handle!.scheduleAdvance("time")
    })
    expect(document.activeElement).toBe(evacuationTarget)
    expect(evacuationTarget.focus).toHaveBeenCalledTimes(1)
    expect(onSwitchTab).toHaveBeenCalledWith("time")

    // Drain microtasks and tick frame 1 (simulating a deferred startTransition render)
    await Promise.resolve()
    await Promise.resolve()
    vi.advanceTimersToNextFrame()

    await root.render(<Probe activeTab="time" />)
    expect(arrivalTarget.focus).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(arrivalTarget)
    expect(arrivalTarget.focus).toHaveBeenCalledWith({ preventScroll: true })
    expect(vi.getTimerCount()).toBe(0)

    // 2. Controlled declined switch: expires after 2 frames so a later external tab change does NOT replay stale focus
    await root.render(<Probe activeTab="date" />)
    activeDayButton.focus()
    await act(async () => {
      handle!.scheduleAdvance("time")
    })
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersToNextFrame()
    expect(vi.getTimerCount()).toBe(1)
    vi.advanceTimersToNextFrame()
    expect(vi.getTimerCount()).toBe(0)

    await root.render(<Probe activeTab="time" />)
    // Still only 1 arrival focus from scenario 1
    expect(arrivalTarget.focus).toHaveBeenCalledTimes(1)

    // 3. Unmounting while pending cancels any queued animation frame
    await root.render(<Probe activeTab="date" />)
    activeDayButton.focus()
    await act(async () => {
      handle!.scheduleAdvance("time")
    })
    expect(vi.getTimerCount()).toBe(1)
    root.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(cancelFrame.mock.calls.length).toBeGreaterThanOrEqual(2)
  })
})

describe("usePickerFormField dynamic reset target lifecycle (F16)", () => {
  it("triggers reset when external <form id> mounts late or is replaced, honors defaultPrevented, and isolates owning ShadowRoot", async () => {
    vi.useFakeTimers()
    const onFormReset = vi.fn()
    const resetCommittedValue = vi.fn()
    const discardPendingInputs = vi.fn()
    let controller: PickerFormFieldController<string> | null = null

    function Probe({ formAttr }: { readonly formAttr: string }) {
      controller = usePickerFormField<string>({
        form: formAttr,
        defaultValue: "09:00",
        resetCommittedValue,
        discardPendingInputs,
        onFormReset,
        getResetProxyValue: () => "09:00",
      })
      return null
    }

    const root = createTestRoot()
    const host = document.createElement("div")
    const shadow = host.attachShadow({ mode: "open" })
    const documentListeners = observeListeners(document)
    const shadowListeners = observeListeners(shadow)
    await root.render(<Probe formAttr="booking" />)
    const proxyInput = document.createElement("input")
    proxyInput.value = "11:00"
    proxyInput.setAttribute("form", "booking")
    root.container.append(proxyInput, host)
    let unregister = controller!.registerProxy(proxyInput)
    expect(proxyInput.form).toBeNull()

    const formV1 = document.createElement("form")
    formV1.id = "booking"
    const unrelatedForm = document.createElement("form")
    unrelatedForm.id = "other"
    root.container.append(formV1, unrelatedForm)
    expect(proxyInput.form).toBe(formV1)
    unrelatedForm.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(0)

    formV1.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(1)
    expect(resetCommittedValue).toHaveBeenCalledWith("09:00")
    expect(discardPendingInputs).toHaveBeenCalledTimes(1)
    expect(proxyInput.value).toBe("09:00")

    // Both same-ID forms can dispatch a reset. Only the current owner should win.
    proxyInput.value = "14:00"
    const formV2 = document.createElement("form")
    formV2.id = "booking"
    formV1.before(formV2)
    expect(proxyInput.form).toBe(formV2)
    formV1.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(1)

    formV2.addEventListener("reset", (event) => event.preventDefault(), {
      once: true,
    })
    formV2.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(1)
    expect(proxyInput.value).toBe("14:00")
    formV2.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(2)
    expect(proxyInput.value).toBe("09:00")

    const shadowForm = document.createElement("form")
    shadowForm.id = "booking"
    const shadowProxy = document.createElement("input")
    shadowProxy.setAttribute("form", "booking")
    shadowProxy.value = "16:00"
    shadow.append(shadowForm, shadowProxy)
    expect(shadowProxy.form).toBe(shadowForm)
    await act(async () => {
      unregister()
      unregister = controller!.registerProxy(shadowProxy)
    })
    formV2.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(2)
    shadowForm.reset()
    vi.advanceTimersByTime(0)
    expect(onFormReset).toHaveBeenCalledTimes(3)
    expect(shadowProxy.value).toBe("09:00")

    await act(async () => unregister())
    root.unmount()
    for (const listeners of [documentListeners, shadowListeners]) {
      const registrations = listeners("reset")
      expect(registrations.length).toBeGreaterThan(0)
      for (const registration of registrations) {
        expect(registration.released).toBe(true)
      }
    }
  })
})

describe("CalendarAdapter", () => {
  it("invokes the latest onMonthChange closure (including undefined -> fn transitions) from memoized StableCalendarDayButton keyboard navigation without stale closures (F29)", async () => {
    let july15RenderCount = 0
    let july15OnKeyDown:
      | ComponentProps<
          typeof import("@/components/ui/button").Button
        >["onKeyDown"]
      | undefined
    let july15OnFocus:
      | ComponentProps<
          typeof import("@/components/ui/button").Button
        >["onFocus"]
      | undefined

    vi.resetModules()
    vi.doMock("@/components/ui/button", async (importOriginal) => {
      const actual =
        await importOriginal<typeof import("@/components/ui/button")>()
      return {
        ...actual,
        Button: (
          props: React.ComponentProps<typeof actual.Button> & {
            readonly "data-day"?: string | undefined
          },
        ) => {
          if (props["data-day"] === "7/15/2026") {
            july15RenderCount += 1
            july15OnKeyDown = props.onKeyDown
            july15OnFocus = props.onFocus
          }
          return actual.Button(props)
        },
      }
    })

    const root = createTestRoot()
    try {
      const { CalendarAdapter: IsolatedCalendarAdapter } =
        await import("@/components/ui/shadcn-extended/calendar-adapter")

      const displayMonth = new TZDate(2026, 6, 1, "UTC")
      const selection = {
        mode: "single" as const,
        required: false,
        selected: new TZDate(2026, 6, 15, "UTC"),
        onSelect: () => {},
      }
      const locale = { code: "en-US" }

      const renderMonth = (onMonthChange?: (date: Date) => void) =>
        root.render(
          <IsolatedCalendarAdapter
            month={displayMonth}
            timeZone="UTC"
            locale={locale}
            selection={selection}
            {...(onMonthChange && { onMonthChange })}
          />,
        )
      await renderMonth()
      expect(july15RenderCount).toBe(1)
      expect(typeof july15OnKeyDown).toBe("function")
      expect(typeof july15OnFocus).toBe("function")
      const day = root.container.querySelector<HTMLButtonElement>(
        'button[data-day="7/15/2026"]',
      )!
      await act(async () => day.focus())
      expect(document.activeElement).toBe(day)
      const rendersBeforeCallbackSwap = july15RenderCount
      const triggerPageDown = () => {
        day.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "PageDown",
            bubbles: true,
            cancelable: true,
          }),
        )
      }

      const onMonthChangeV1 = vi.fn()
      await renderMonth(onMonthChangeV1)
      expect(july15RenderCount).toBe(rendersBeforeCallbackSwap)

      await act(async () => {
        triggerPageDown()
      })
      expect(onMonthChangeV1).toHaveBeenCalledTimes(1)
      expect(onMonthChangeV1.mock.calls[0]?.[0]).toBeInstanceOf(Date)
      expect((onMonthChangeV1.mock.calls[0]?.[0] as Date).getUTCMonth()).toBe(7)

      // 3. Replace onMonthChangeV1 -> onMonthChangeV2 while keeping month stable:
      // memoized day button must invoke onMonthChangeV2, never stale onMonthChangeV1
      const onMonthChangeV2 = vi.fn()
      await renderMonth(onMonthChangeV2)
      await act(async () => {
        triggerPageDown()
      })
      expect(onMonthChangeV1).toHaveBeenCalledTimes(1)
      expect(onMonthChangeV2).toHaveBeenCalledTimes(1)
      expect((onMonthChangeV2.mock.calls[0]?.[0] as Date).getUTCMonth()).toBe(7)
    } finally {
      root.unmount()
      vi.doUnmock("@/components/ui/button")
      vi.resetModules()
    }
  })
})
