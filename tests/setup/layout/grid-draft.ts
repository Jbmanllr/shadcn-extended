import { expect } from "vitest"

export function editGridDraft(root: Element) {
  const input = root.querySelector("input")
  if (!input) throw new Error("Missing Grid draft input")
  input.focus()
  input.value = "edited draft"
  input.setSelectionRange(2, 6)
  return () => {
    expect(root.querySelector("input")).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe("edited draft")
    expect([input.selectionStart, input.selectionEnd]).toEqual([2, 6])
  }
}

export function winningMarkIds(root: Element) {
  return [...root.querySelectorAll('[data-slot="grid-mark"]')]
    .filter((mark) => mark.getBoundingClientRect().width > 0)
    .map((mark) => mark.id)
}
