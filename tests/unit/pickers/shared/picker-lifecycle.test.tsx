// @vitest-environment jsdom
import { createPortal } from "react-dom"
import { afterEach, expect, it, onTestFinished, vi } from "vitest"

import {
  PickerFormField,
  usePickerFormField,
} from "@/components/ui/shadcn-extended/picker-form-field"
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
  const onFormReset = vi.fn()
  const root = createTestRoot()
  const host = document.createElement("div")
  const shadow = host.attachShadow({ mode: "open" })
  const documentListeners = observeListeners(document)
  const shadowListeners = observeListeners(shadow)

  function Range({ target }: { target: HTMLElement }) {
    const controller = usePickerFormField({ onFormReset })
    return createPortal(
      <>
        <PickerFormField
          controller={controller}
          form="booking"
          name="start"
          value="09:00"
        />
        <PickerFormField
          controller={controller}
          form="booking"
          name="end"
          value="18:00"
        />
      </>,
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
  const first = ancestor.querySelector("input")!
  expect(first.form).toBeNull()
  const wrong = document.createElement("div")
  wrong.id = "booking"
  root.container.append(wrong)
  expect(first.form).toBeNull()
  ancestor.reset()
  vi.advanceTimersByTime(0)
  expect(onFormReset).not.toHaveBeenCalled()

  const original = document.createElement("form")
  original.id = "booking"
  wrong.replaceWith(original)
  expect(first.form).toBe(original)
  original.reset()
  expect(onFormReset).not.toHaveBeenCalled()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(1)

  const replacement = document.createElement("form")
  replacement.id = "booking"
  original.before(replacement)
  expect(first.form).toBe(replacement)
  original.reset()
  replacement.addEventListener("reset", (event) => event.preventDefault(), {
    once: true,
  })
  replacement.reset()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(1)
  replacement.reset()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(2)

  const shadowContainer = shadow.appendChild(document.createElement("div"))
  await root.render(<Range target={shadowContainer} />)
  const shadowProxy = shadow.querySelector("input")!
  expect(shadowProxy.form).toBeNull()
  const shadowForm = document.createElement("form")
  shadowForm.id = "booking"
  shadow.append(shadowForm)
  expect(shadowProxy.form).toBe(shadowForm)
  replacement.reset()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(2)
  shadowForm.reset()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(3)

  shadowForm.reset()
  root.unmount()
  vi.advanceTimersByTime(0)
  expect(onFormReset).toHaveBeenCalledTimes(3)
  for (const listeners of [documentListeners, shadowListeners]) {
    const registrations = listeners("reset")
    expect(registrations.length).toBeGreaterThan(0)
    for (const registration of registrations) {
      expect(registration.released).toBe(true)
    }
  }
})
