import { createElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { useStagedValue } from "@/hooks/use-staged-value"

describe("useStagedValue — bindOverlay() & SSR", () => {
  it("renders deterministically under SSR renderToString with zero console warnings", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    function SsrFixture({ value }: { readonly value: string }) {
      const controlled = useStagedValue({ value })
      const uncontrolled = useStagedValue({ defaultValue: "draft-default" })
      const bound = uncontrolled.bindOverlay({
        root: {
          open: false,
          onOpenChangeComplete() {},
        },
      })
      return createElement(
        "div",
        null,
        `${controlled.committed}:${controlled.draft}:${String(controlled.isDirty)}|${uncontrolled.committed}:${uncontrolled.draft}:${String(bound.root.open)}`,
      )
    }

    const first = renderToString(createElement(SsrFixture, { value: "ssr" }))
    const second = renderToString(createElement(SsrFixture, { value: "ssr" }))

    expect(first).toBe(
      "<div>ssr:ssr:false|draft-default:draft-default:false</div>",
    )
    expect(second).toBe(first)
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
  })
})
