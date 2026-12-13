import { act, type ReactElement } from "react"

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
