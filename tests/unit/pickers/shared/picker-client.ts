import { act, type ReactElement } from "react"

import { vi } from "vitest"

import { createTestRoot } from "../../../setup/react-client"

export async function mountPicker(initial: ReactElement) {
  const root = createTestRoot()
  await root.render(initial)
  return {
    ...root,
    async typeInput(input: HTMLInputElement, text: string) {
      await act(async () => {
        input.focus()
        input.setRangeText(text, 0, input.value.length, "end")
        input.dispatchEvent(new Event("input", { bubbles: true }))
      })
    },
    async blurInput(input: HTMLInputElement, next?: HTMLElement) {
      await act(async () => {
        if (next) next.focus()
        else input.blur()
      })
    },
    async pressKey(
      target: HTMLElement,
      key: string,
      modifiers?: KeyboardEventInit,
    ) {
      await act(async () => {
        target.dispatchEvent(
          new KeyboardEvent("keydown", {
            bubbles: true,
            cancelable: true,
            key,
            ...modifiers,
          }),
        )
      })
    },
    async mouseDown(target: HTMLElement, button = 0) {
      const event = new MouseEvent("mousedown", {
        bubbles: true,
        cancelable: true,
        button,
      })
      await act(async () => {
        target.dispatchEvent(event)
      })
      return event
    },
    async click(target: HTMLElement) {
      await act(async () => target.click())
    },
  }
}

// EventTarget matches listener identity and capture. Passive and once do not
// affect removal. Only a removal after this registration counts.
export function observeListeners(target: EventTarget) {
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
