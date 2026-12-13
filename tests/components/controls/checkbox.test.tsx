import { createRef, useState } from "react"
import { expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Checkbox } from "@/components/ui/shadcn-extended/checkbox"

function Selection() {
  const [count, setCount] = useState(1)
  return (
    <Checkbox
      aria-label="Select all rows"
      checked={count === 2}
      indeterminate={count === 1}
      onCheckedChange={(checked) => setCount(checked ? 2 : 0)}
    />
  )
}

it("shows a minus for partial selection and restores the stock indicator on Space", async () => {
  await render(<Selection />)
  const checkbox = page.getByRole("checkbox", { name: "Select all rows" })
  const root = checkbox.element()
  expect(root.getAttribute("aria-checked")).toBe("mixed")
  expect(root.querySelector("svg.lucide-minus")).toBeVisible()
  expect(root.querySelectorAll("svg")).toHaveLength(1)

  await userEvent.tab()
  expect(root).toHaveFocus()
  await userEvent.keyboard(" ")
  expect(root.getAttribute("aria-checked")).toBe("true")
  expect(root.querySelector("svg.lucide-check")).toBeVisible()
  expect(root.querySelectorAll("svg")).toHaveLength(1)
  await checkbox.click()
  expect(root.getAttribute("aria-checked")).toBe("false")
  expect(root.querySelector("svg")).toBeNull()
})

it("merges the custom root's ref and events and forwards the indicator to a render callback", async () => {
  const rootRef = createRef<HTMLElement>()
  const elementRef = createRef<HTMLSpanElement>()
  const events: string[] = []
  await render(
    <>
      <Checkbox
        aria-label="All projects"
        ref={rootRef}
        onCheckedChange={() => events.push("change")}
        render={<span ref={elementRef} onClick={() => events.push("click")} />}
      />
      <Checkbox
        aria-label="All tasks"
        indeterminate
        className="ms-2"
        render={(props, state) => (
          <span {...props} data-partial={state.indeterminate} />
        )}
      />
    </>,
  )
  const projects = page.getByRole("checkbox", { name: "All projects" })
  expect(rootRef.current).toBe(projects.element())
  expect(elementRef.current).toBe(projects.element())
  await projects.click()
  expect(events).toEqual(["click", "change"])
  const tasks = page.getByRole("checkbox", { name: "All tasks" }).element()
  expect(tasks).toHaveAttribute("data-partial", "true")
  expect(tasks).toHaveClass("ms-2")
  expect(tasks.querySelector("svg.lucide-minus")).toBeVisible()
})
