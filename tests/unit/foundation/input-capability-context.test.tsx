import { use } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  defaultInputCapabilityContext,
  InputCapabilityContext,
  ssrInputCapability,
} from "@/lib/input-capability-context"
import {
  responsiveConfig,
  ssrInputCapability as reExportedSsrInputCapability,
} from "@/lib/responsive-config"

function ContextProbe() {
  const value = use(InputCapabilityContext)
  return (
    <output data-ssr={value.ssrInputCapability}>
      {value.inputCapability ?? "auto"}
    </output>
  )
}

describe("input-capability-context", () => {
  it("exports default ssrInputCapability 'fine' and frozen default context shared with responsiveConfig", () => {
    expect(ssrInputCapability).toBe("fine")
    expect(reExportedSsrInputCapability).toBe(ssrInputCapability)
    expect(responsiveConfig.ssrInputCapability).toBe(ssrInputCapability)
    expect(defaultInputCapabilityContext).toEqual({
      ssrInputCapability: "fine",
    })
    expect(Object.isFrozen(defaultInputCapabilityContext)).toBe(true)

    const html = renderToString(<ContextProbe />)
    expect(html).toContain('data-ssr="fine"')
    expect(html).toContain(">auto<")
  })

  it("propagates subtree overrides via InputCapabilityContext without mutating defaults", () => {
    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "coarse" }}
      >
        <ContextProbe />
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-ssr="coarse"')
    expect(html).toContain(">coarse<")
    expect(defaultInputCapabilityContext).toEqual({
      ssrInputCapability: "fine",
    })
  })
})
