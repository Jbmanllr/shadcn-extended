import { use } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  InputCapabilityContext,
  type InputCapabilityContextValue,
} from "@/lib/input-capability-context"
import { responsiveConfig } from "@/lib/responsive-config"

function ContextProbe({
  onRead,
}: {
  readonly onRead?: (value: InputCapabilityContextValue) => void
}) {
  const value = use(InputCapabilityContext)
  onRead?.(value)
  return (
    <output data-ssr={value.ssrInputCapability}>
      {value.inputCapability ?? "auto"}
    </output>
  )
}

describe("input-capability-context", () => {
  it("provides a frozen default context matching responsiveConfig.ssrInputCapability", () => {
    let readDefault: InputCapabilityContextValue | undefined
    const html = renderToString(
      <ContextProbe
        onRead={(value) => {
          readDefault = value
        }}
      />,
    )

    expect(readDefault).toBeDefined()
    expect(readDefault?.ssrInputCapability).toBe("fine")
    expect(readDefault?.ssrInputCapability).toBe(
      responsiveConfig.ssrInputCapability,
    )
    expect(readDefault?.inputCapability).toBeUndefined()
    expect(Object.isFrozen(readDefault)).toBe(true)
    expect(html).toContain('data-ssr="fine"')
    expect(html).toContain(">auto<")
  })

  it("propagates subtree overrides via InputCapabilityContext without mutating defaults", () => {
    let readOverride: InputCapabilityContextValue | undefined
    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <ContextProbe
          onRead={(value) => {
            readOverride = value
          }}
        />
      </InputCapabilityContext>,
    )

    expect(readOverride).toEqual({
      inputCapability: "coarse",
      ssrInputCapability: "coarse",
    })
    expect(html).toContain('data-ssr="coarse"')
    expect(html).toContain(">coarse<")

    let readAfter: InputCapabilityContextValue | undefined
    renderToString(
      <ContextProbe
        onRead={(value) => {
          readAfter = value
        }}
      />,
    )
    expect(readAfter).toEqual({ ssrInputCapability: "fine" })
  })
})
