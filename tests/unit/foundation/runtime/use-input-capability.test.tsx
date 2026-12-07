import { useState } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import { InputCapabilityContext } from "@/lib/input-capability-context"

function InputCapabilityProbe() {
  const capability = useInputCapability()
  const hasCoarsePointer = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()

  return (
    <output
      data-capability={capability}
      data-coarse={String(hasCoarsePointer)}
      data-hover={String(hasAnyHover)}
    >
      {`${capability}:${String(hasCoarsePointer)}:${String(hasAnyHover)}`}
    </output>
  )
}

describe("use-input-capability SSR and isolation", () => {
  it("renders deterministic SSR output using default ssrInputCapability 'fine'", () => {
    const html = renderToString(<InputCapabilityProbe />)

    expect(html).toContain('data-capability="fine"')
    expect(html).toContain('data-coarse="false"')
    expect(html).toContain('data-hover="true"')
  })

  it("honors ssrInputCapability 'coarse' from InputCapabilityContext during SSR", () => {
    const html = renderToString(
      <InputCapabilityContext value={{ ssrInputCapability: "coarse" }}>
        <InputCapabilityProbe />
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
  })

  it("honors explicit inputCapability override from InputCapabilityContext during SSR", () => {
    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "fine" }}
      >
        <InputCapabilityProbe />
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
  })

  it("memoizes getSnapshot and getServerSnapshot across re-renders for all three hooks", async () => {
    const recordedStoreCalls: Array<{
      readonly getSnapshot: () => unknown
      readonly getServerSnapshot?: () => unknown
    }> = []

    vi.resetModules()
    vi.doMock("react", async (importOriginal) => {
      const actual = await importOriginal<typeof import("react")>()
      return {
        ...actual,
        useSyncExternalStore<T>(
          subscribe: (onStoreChange: () => void) => () => void,
          getSnapshot: () => T,
          getServerSnapshot?: () => T,
        ): T {
          recordedStoreCalls.push({
            getSnapshot,
            ...(getServerSnapshot !== undefined ? { getServerSnapshot } : {}),
          })
          return actual.useSyncExternalStore(
            subscribe,
            getSnapshot,
            getServerSnapshot,
          )
        },
      }
    })

    try {
      const freshHooks = await import("@/hooks/use-input-capability")

      function RerenderProbe() {
        const [step, setStep] = useState(0)
        const capability = freshHooks.useInputCapability()
        const hasCoarse = freshHooks.useHasCoarsePointer()
        const hasAnyHover = freshHooks.useHasAnyHover()
        if (step === 0) {
          setStep(1)
        }
        return (
          <output>{`${step}:${capability}:${String(hasCoarse)}:${String(hasAnyHover)}`}</output>
        )
      }

      const html = renderToString(<RerenderProbe />)
      expect(html).toContain("1:fine:false:true")
    } finally {
      vi.doUnmock("react")
      vi.resetModules()
    }

    // Two renders x 3 hooks = 6 calls; each hook must keep identical getSnapshot & getServerSnapshot refs.
    expect(recordedStoreCalls).toHaveLength(6)
    for (let hookIndex = 0; hookIndex < 3; hookIndex += 1) {
      const firstRender = recordedStoreCalls[hookIndex]!
      const secondRender = recordedStoreCalls[hookIndex + 3]!
      expect(secondRender.getSnapshot).toBe(firstRender.getSnapshot)
      expect(secondRender.getServerSnapshot).toBe(firstRender.getServerSnapshot)
    }
  })
})
