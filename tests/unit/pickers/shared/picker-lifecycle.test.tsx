// @vitest-environment jsdom
import { act } from "react"
import { createPortal } from "react-dom"
import { Time } from "@internationalized/date"
import { afterEach, expect, it, onTestFinished, vi } from "vitest"

import {
  TemporalPicker,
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
