// @vitest-environment jsdom
import { useRef, type ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

import {
  RetainedBranch,
  useRetainedSession,
  useSessionProps,
  useValueWhileOpen,
  type SessionSource,
} from "@/lib/react-utils"
import { createTestRoot } from "../../setup/react-client"

describe("useValueWhileOpen", () => {
  it("holds the accepted value while open and while exiting, updates immediately when closed and idle, and adopts the latest value on reopen", async () => {
    const seen: string[] = []

    function PolicyProbe({
      open,
      value,
      exiting,
    }: {
      readonly open: boolean
      readonly value: string
      readonly exiting?: boolean | undefined
    }) {
      const active = useValueWhileOpen(open, value, exiting)
      seen.push(active)
      return <span data-policy={active}>{active}</span>
    }

    const root = createTestRoot()

    // Closed and idle: adopts initial value and reflects prop changes immediately.
    await root.render(<PolicyProbe open={false} value="immediate" />)
    expect(seen.at(-1)).toBe("immediate")

    await root.render(<PolicyProbe open={false} value="staged" />)
    expect(seen.at(-1)).toBe("staged")

    // Opening captures the current value and holds it across live prop changes.
    await root.render(<PolicyProbe open={true} value="staged" />)
    expect(seen.at(-1)).toBe("staged")

    await root.render(<PolicyProbe open={true} value="immediate" />)
    expect(seen.at(-1)).toBe("staged")

    // Closing with exiting: true keeps the session's accepted value intact across further prop updates.
    await root.render(
      <PolicyProbe open={false} value="immediate" exiting={true} />,
    )
    expect(seen.at(-1)).toBe("staged")

    await root.render(
      <PolicyProbe open={false} value="deferred" exiting={true} />,
    )
    expect(seen.at(-1)).toBe("staged")

    // Once exiting clears to false, the latest closed value takes effect immediately.
    await root.render(
      <PolicyProbe open={false} value="deferred" exiting={false} />,
    )
    expect(seen.at(-1)).toBe("deferred")

    // Reopening adopts the new value; interrupting an active exit also adopts the new value.
    await root.render(
      <PolicyProbe open={true} value="staged" exiting={false} />,
    )
    expect(seen.at(-1)).toBe("staged")

    await root.render(
      <PolicyProbe open={false} value="immediate" exiting={true} />,
    )
    expect(seen.at(-1)).toBe("staged")

    await root.render(
      <PolicyProbe open={true} value="immediate" exiting={true} />,
    )
    expect(seen.at(-1)).toBe("immediate")
  })

  it("releases the held value immediately when closing with exiting: false", async () => {
    let latest = ""

    function ExitFalseProbe({
      open,
      value,
      exiting,
    }: {
      readonly open: boolean
      readonly value: string
      readonly exiting?: boolean | undefined
    }) {
      latest = useValueWhileOpen(open, value, exiting)
      return <span>{latest}</span>
    }

    const root = createTestRoot()
    await root.render(
      <ExitFalseProbe open={true} value="staged" exiting={false} />,
    )
    expect(latest).toBe("staged")

    await root.render(
      <ExitFalseProbe open={false} value="immediate" exiting={false} />,
    )
    expect(latest).toBe("immediate")
  })
})

describe("RetainedBranch, useSessionProps, and useRetainedSession", () => {
  interface BranchProps {
    readonly label: string
    readonly count: number
  }

  it("returns null from useRetainedSession with zero subscriptions when RetainedBranch is false", async () => {
    const subscribeSpy = vi.fn(() => vi.fn())
    const getSnapshotSpy = vi.fn<() => BranchProps>(() => ({
      label: "live",
      count: 1,
    }))
    const trackedSource: SessionSource<BranchProps> = {
      subscribe: subscribeSpy,
      getSnapshot: getSnapshotSpy,
    }
    let received: BranchProps | null | undefined

    function Consumer({
      source,
    }: {
      readonly source?: SessionSource<BranchProps> | undefined
    }) {
      received = useRetainedSession(source)
      return <span>{received?.label ?? "direct"}</span>
    }

    const root = createTestRoot()
    await root.render(<Consumer source={trackedSource} />)
    expect(received).toBeNull()
    expect(subscribeSpy).not.toHaveBeenCalled()
    expect(getSnapshotSpy).not.toHaveBeenCalled()

    await root.render(
      <RetainedBranch value={false}>
        <Consumer source={trackedSource} />
      </RetainedBranch>,
    )
    expect(received).toBeNull()
    expect(subscribeSpy).not.toHaveBeenCalled()

    // Undefined source inside an active RetainedBranch also safely resolves to null.
    await root.render(
      <RetainedBranch value={true}>
        <Consumer />
      </RetainedBranch>,
    )
    expect(received).toBeNull()
  })

  it("streams live useSessionProps updates to a retained element while RetainedBranch is true and unsubscribes on false or unmount", async () => {
    let activeSubscriptions = 0
    const subscribeCalls = vi.fn()
    const unsubscribeCalls = vi.fn()

    function RetainedLeaf({
      label: initialLabel,
      count: initialCount,
      sessionSource,
    }: BranchProps & {
      readonly sessionSource?: SessionSource<BranchProps> | undefined
    }) {
      const retained = useRetainedSession(sessionSource)
      const label = retained?.label ?? initialLabel
      const count = retained?.count ?? initialCount
      return (
        <output data-retained={retained !== null ? "true" : "false"}>
          {label}:{count}
        </output>
      )
    }

    function Owner({
      label,
      count,
      retained,
    }: BranchProps & { readonly retained: boolean }) {
      const published = useSessionProps({ label, count })
      const instrumentedRef = useRef<SessionSource<BranchProps> | null>(null)
      if (instrumentedRef.current === null) {
        instrumentedRef.current = {
          getSnapshot: published.sessionSource.getSnapshot,
          subscribe(listener) {
            subscribeCalls()
            activeSubscriptions += 1
            const stop = published.sessionSource.subscribe(listener)
            let disposed = false
            return () => {
              if (disposed) return
              disposed = true
              activeSubscriptions -= 1
              unsubscribeCalls()
              stop()
            }
          },
        }
      }

      // Freeze the child element instance on first render to simulate a retained
      // OverlayBranch whose owner no longer forwards updated props directly.
      const frozenChildRef = useRef<ReactElement | null>(null)
      if (frozenChildRef.current === null) {
        frozenChildRef.current = (
          <RetainedLeaf
            label={published.label}
            count={published.count}
            sessionSource={instrumentedRef.current}
          />
        )
      }

      return (
        <RetainedBranch value={retained}>
          {frozenChildRef.current}
        </RetainedBranch>
      )
    }

    const root = createTestRoot()
    await root.render(<Owner label="alpha" count={1} retained={false} />)
    expect(root.container.textContent).toBe("alpha:1")
    expect(subscribeCalls).toHaveBeenCalledTimes(0)
    expect(activeSubscriptions).toBe(0)

    // Enable retention: child subscribes and streams subsequent owner updates.
    await root.render(<Owner label="beta" count={2} retained={true} />)
    expect(root.container.textContent).toBe("beta:2")
    expect(
      root.container.querySelector("output")?.getAttribute("data-retained"),
    ).toBe("true")
    expect(subscribeCalls).toHaveBeenCalledTimes(1)
    expect(activeSubscriptions).toBe(1)

    await root.render(<Owner label="gamma" count={3} retained={true} />)
    expect(root.container.textContent).toBe("gamma:3")
    expect(activeSubscriptions).toBe(1)

    // Flip RetainedBranch back to false: unsubscribes cleanly and returns null.
    await root.render(<Owner label="delta" count={4} retained={false} />)
    expect(root.container.textContent).toBe("alpha:1")
    expect(
      root.container.querySelector("output")?.getAttribute("data-retained"),
    ).toBe("false")
    expect(unsubscribeCalls).toHaveBeenCalledTimes(1)
    expect(activeSubscriptions).toBe(0)

    // Re-enable retention and unmount: verifies unmount cleanup disconnects listener.
    await root.render(<Owner label="epsilon" count={5} retained={true} />)
    expect(root.container.textContent).toBe("epsilon:5")
    expect(activeSubscriptions).toBe(1)

    root.unmount()
    expect(unsubscribeCalls).toHaveBeenCalledTimes(2)
    expect(activeSubscriptions).toBe(0)
  })
})
