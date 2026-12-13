// @vitest-environment jsdom
import { createRef } from "react"
import { describe, expect, it } from "vitest"

import { ScrollProgressValue } from "@/components/ui/shadcn-extended/scroll-progress"
import { createTestRoot } from "../../../setup/react-client"

describe("ScrollProgress SSR & capability isolation", () => {
  it("clears ScrollProgressValue textContent when format transitions to returning an empty string", async () => {
    const root = createTestRoot()
    const value = createRef<HTMLSpanElement>()
    await root.render(
      <ScrollProgressValue
        ref={value}
        format={(progress) => `${Math.round(progress * 100)}%`}
      />,
    )
    expect(value.current).not.toBeNull()
    expect(value.current?.textContent).toBe("0%")

    await root.render(<ScrollProgressValue ref={value} format={() => ""} />)
    expect(value.current?.textContent).toBe("")
  })
})
