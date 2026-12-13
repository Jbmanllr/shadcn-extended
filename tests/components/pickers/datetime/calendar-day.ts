export function getCalendarDayButton(
  dayNumber: number,
  root: ParentNode = document,
): HTMLButtonElement {
  const buttons = Array.from(
    root.querySelectorAll<HTMLButtonElement>(
      '[data-slot="calendar"] td:not([data-outside="true"]) button[data-day]',
    ),
  )
  const match = buttons.find(
    (btn) => btn.textContent?.trim() === String(dayNumber),
  )
  if (match === undefined) {
    throw new Error(`Calendar day button ${dayNumber} not found`)
  }
  return match
}
