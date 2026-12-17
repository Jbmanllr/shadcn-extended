// @vitest-environment jsdom
import { act, createElement, Profiler, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  useAdaptiveOverlay,
  type UseAdaptiveOverlayResult,
} from "@/hooks/use-adaptive-overlay"

import { installMediaQueries } from "../../../setup/media-queries"
import { createTestRoot } from "../../../setup/react-client"

describe("<Adaptive overlay={overlay} /> auto-triggered 2-phase S1 withdrawal", () => {
  it("triggers full 2-phase S1 withdrawal at sm and lg with NO responsive option, avoids spurious md swaps, and synthesizes mid-exit close completion", () => {
    const media = installMediaQueries()
    media.setWidth(400)
    const root = createTestRoot()

    const completions: boolean[] = []
    interface BranchSnapshot {
      readonly branch: "base" | "sm" | "lg"
      readonly swapPhase: "idle" | "withdrawing"
      readonly finalFocusIsFalse: boolean
      readonly swappedAttr: "" | undefined
    }
    const snapshots: BranchSnapshot[] = []
    let latestOverlay!: UseAdaptiveOverlayResult

    function BranchProbe({
      branch,
      overlay,
    }: {
      readonly branch: "base" | "sm" | "lg"
      readonly overlay: UseAdaptiveOverlayResult
    }) {
      snapshots.push({
        branch,
        swapPhase: overlay.swapPhase,
        finalFocusIsFalse: overlay.content.finalFocus === false,
        swappedAttr: overlay.content["data-adaptive-swapped"],
      })
      return <span data-branch={branch}>{branch}</span>
    }

    function Harness() {
      const overlay = useAdaptiveOverlay({
        onOpenChangeComplete: (open) => {
          completions.push(open)
        },
      })
      latestOverlay = overlay
      return (
        <Adaptive
          overlay={overlay}
          base={<BranchProbe branch="base" overlay={overlay} />}
          sm={<BranchProbe branch="sm" overlay={overlay} />}
          lg={<BranchProbe branch="lg" overlay={overlay} />}
        />
      )
    }

    root.render(createElement(Harness))

    expect(root.container.textContent).toBe("base")
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBeUndefined()
    const initialRoot = latestOverlay.root

    // Idle-closed resize (base -> sm -> base): swaps immediately without withdrawal or host invalidation
    act(() => {
      media.setWidth(700)
    })
    expect(root.container.textContent).toBe("sm")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBeUndefined()
    expect(snapshots.every((s) => !s.finalFocusIsFalse)).toBe(true)

    act(() => {
      media.setWidth(400)
    })
    expect(root.container.textContent).toBe("base")

    act(() => {
      latestOverlay.setOpen(true)
    })
    // Pre-idle-resize root still belongs to the same host and completes open
    act(() => {
      initialRoot.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])
    const baseOpenRoot = latestOverlay.root

    // 1. Live open swap base (400px) -> sm (700px):
    // must withdraw departing `base` with finalFocus=false BEFORE mounting `sm` with data-adaptive-swapped
    snapshots.length = 0
    act(() => {
      media.setWidth(700)
    })
    expect(root.container.textContent).toBe("sm")
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")
    expect(latestOverlay.content.finalFocus).not.toBe(false)

    const baseWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "base" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse,
    )
    const smArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.swappedAttr === "",
    )
    expect(baseWithdrawalIdx).toBeGreaterThanOrEqual(0)
    expect(smArrivalIdx).toBeGreaterThan(baseWithdrawalIdx)

    // Incoming host's duplicate open completion is deduplicated
    act(() => {
      latestOverlay.root.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // 2. Crossing unconfigured `md` (800px) must NOT fire a spurious swap
    snapshots.length = 0
    act(() => {
      media.setWidth(800)
    })
    expect(root.container.textContent).toBe("sm")
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(snapshots).toEqual([])
    const smOpenRoot = latestOverlay.root

    // 3. Live open swap sm (800px) -> lg (1100px): full 2-phase S1 withdrawal
    snapshots.length = 0
    act(() => {
      media.setWidth(1100)
    })
    expect(root.container.textContent).toBe("lg")
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")

    const smWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse,
    )
    const lgArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "lg" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.swappedAttr === "",
    )
    expect(smWithdrawalIdx).toBeGreaterThanOrEqual(0)
    expect(lgArrivalIdx).toBeGreaterThan(smWithdrawalIdx)

    // 4. Mid-exit swap: start closing on lg (no onOpenChangeComplete(false) yet), verify stale departing roots are ignored, then resize to base
    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(latestOverlay.open).toBe(false)
    act(() => {
      baseOpenRoot.onOpenChangeComplete(false)
      smOpenRoot.onOpenChangeComplete(false)
    })
    expect(completions).toEqual([true])

    const departingLgRoot = latestOverlay.root
    snapshots.length = 0
    act(() => {
      media.setWidth(400)
    })
    expect(root.container.textContent).toBe("base")
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBeUndefined()
    expect(
      snapshots.some(
        (s) =>
          s.branch === "lg" &&
          s.swapPhase === "withdrawing" &&
          s.finalFocusIsFalse,
      ),
    ).toBe(true)
    expect(completions).toEqual([true, false])

    // Reopening ignores stale pre-swap departing lg root completions
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      departingLgRoot.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true, false])
    act(() => {
      latestOverlay.root.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true, false, true])
  })

  it("mounts in a single render without double-render churn for explicit responsive, needsSurfaceIdentity, and multi-<Adaptive> siblings", () => {
    const media = installMediaQueries()
    media.setWidth(400)
    const root = createTestRoot()
    let explicitRenders = 0

    function ExplicitResponsiveHarness() {
      explicitRenders += 1
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive: { base: "drawer", md: "dialog" },
      })
      return (
        <>
          <Adaptive
            overlay={overlay}
            base={<span>drawer-branch</span>}
            md={<span>dialog-branch</span>}
          />
          <Adaptive
            overlay={overlay}
            base={<span>drawer-footer</span>}
            md={<span>dialog-footer</span>}
          />
        </>
      )
    }

    root.render(createElement(ExplicitResponsiveHarness))
    expect(root.container.textContent).toBe("drawer-branchdrawer-footer")
    expect(explicitRenders).toBe(1)

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    let surfaceIdentityRenders = 0
    function SurfaceIdentityHarness() {
      surfaceIdentityRenders += 1
      const overlay = useAdaptiveOverlay({
        nativeSurface: "identity-probe",
        modal: { drawer: true, "identity-probe": "trap-focus" },
      })
      return (
        <Adaptive
          overlay={overlay}
          base={<span>probe-base</span>}
          md={<span>probe-md</span>}
        />
      )
    }

    const identityRoot = createTestRoot()
    try {
      identityRoot.render(createElement(SurfaceIdentityHarness))
      expect(identityRoot.container.textContent).toBe("probe-base")
      expect(surfaceIdentityRenders).toBe(1)
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining("Pass responsive to useAdaptiveOverlay"),
      )
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("mounts default Case 2 useAdaptiveOverlay() + <Adaptive base sm lg /> in 1 render with 0 md listener churn (bare and under StrictMode)", () => {
    const media = installMediaQueries()
    media.setWidth(400)

    const countMdAdds = () =>
      media.addEventListenerSpy.mock.calls.filter(
        ([query]) => query === "(min-width: 48rem)",
      ).length

    let bareRenders = 0
    function DefaultCase2Harness() {
      bareRenders += 1
      const overlay = useAdaptiveOverlay()
      return (
        <Adaptive
          overlay={overlay}
          base={<span>base-branch</span>}
          sm={<span>sm-branch</span>}
          lg={<span>lg-branch</span>}
        />
      )
    }

    const activeListeners = (query: string) =>
      media
        .getInstances(query)
        .reduce((sum, mql) => sum + mql.activeListenerCount, 0)

    const bareRoot = createTestRoot()
    bareRoot.render(createElement(DefaultCase2Harness))
    expect(bareRoot.container.textContent).toBe("base-branch")
    expect(bareRenders).toBe(1)
    expect(countMdAdds()).toBe(0)
    expect(activeListeners("(min-width: 40rem)")).toBe(1)
    expect(activeListeners("(min-width: 64rem)")).toBe(1)
    bareRoot.unmount()

    media.addEventListenerSpy.mockClear()

    let strictCommits = 0
    let strictRenderCalls = 0
    function StrictCase2Harness() {
      strictRenderCalls += 1
      const overlay = useAdaptiveOverlay()
      return (
        <Adaptive
          overlay={overlay}
          base={<span>strict-base</span>}
          sm={<span>strict-sm</span>}
          lg={<span>strict-lg</span>}
        />
      )
    }

    const strictRoot = createTestRoot()
    strictRoot.render(
      <StrictMode>
        <Profiler
          id="strict-default-case-2"
          onRender={() => {
            strictCommits += 1
          }}
        >
          <StrictCase2Harness />
        </Profiler>
      </StrictMode>,
    )
    expect(strictRoot.container.textContent).toBe("strict-base")
    expect(strictCommits).toBe(1)
    expect(strictRenderCalls).toBe(2)
    expect(countMdAdds()).toBe(0)
    strictRoot.unmount()

    // SSR hydrateRoot: getServerSnapshot seeds lastSnapshot so post-commit checkIfSnapshotChanged
    // matches Object.is with 0 extra hydration renders and 0 md listeners even when viewport >= md.
    media.addEventListenerSpy.mockClear()
    media.setWidth(900)
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const prevActEnv = env.IS_REACT_ACT_ENVIRONMENT
    env.IS_REACT_ACT_ENVIRONMENT = true
    let hydrateRenders = 0
    function HydrateHarness() {
      hydrateRenders += 1
      const overlay = useAdaptiveOverlay()
      return (
        <Adaptive
          overlay={overlay}
          base={<span>hydrated-base</span>}
          xl={<span>hydrated-xl</span>}
        />
      )
    }
    const html = renderToString(createElement(HydrateHarness))
    hydrateRenders = 0
    const container = document.body.appendChild(document.createElement("div"))
    container.innerHTML = html
    let hydrated: ReturnType<typeof hydrateRoot> | undefined
    onTestFinished(() => {
      try {
        if (hydrated) {
          act(() => hydrated?.unmount())
        }
      } finally {
        container.remove()
        if (prevActEnv === undefined) delete env.IS_REACT_ACT_ENVIRONMENT
        else env.IS_REACT_ACT_ENVIRONMENT = prevActEnv
      }
    })
    act(() => {
      hydrated = hydrateRoot(container, createElement(HydrateHarness))
    })
    expect(container.textContent).toBe("hydrated-base")
    expect(hydrateRenders).toBe(1)
    expect(countMdAdds()).toBe(0)
  })

  it("keeps standalone useAdaptiveOverlay({ nativeSurface }) reactive and handles dynamic <Adaptive> mount, unmount, and responsive transitions", async () => {
    const media = installMediaQueries()
    media.setWidth(400)

    let latestOverlay!: UseAdaptiveOverlayResult<"dialog">
    let renders = 0
    function DynamicHarness({
      showAdaptive,
      responsive,
    }: {
      readonly showAdaptive: boolean
      readonly responsive?: { base: "drawer"; md: "dialog" } | undefined
    }) {
      renders += 1
      const overlay = useAdaptiveOverlay({
        nativeSurface: "dialog",
        responsive,
      })
      latestOverlay = overlay
      return showAdaptive ? (
        <Adaptive
          overlay={overlay}
          base={<span>dyn-base</span>}
          lg={<span>dyn-lg</span>}
        />
      ) : (
        <span data-surface={overlay.surface}>{overlay.surface}</span>
      )
    }

    const activeListeners = (query: string) =>
      media
        .getInstances(query)
        .reduce((sum, mql) => sum + mql.activeListenerCount, 0)

    const root = createTestRoot()
    root.render(createElement(DynamicHarness, { showAdaptive: false }))
    expect(latestOverlay.surface).toBe("drawer")
    expect(renders).toBe(1)
    expect(activeListeners("(min-width: 48rem)")).toBe(1)

    // Standalone reacts live to media.setWidth
    act(() => {
      media.setWidth(900)
    })
    expect(latestOverlay.surface).toBe("dialog")

    act(() => {
      media.setWidth(400)
    })
    expect(latestOverlay.surface).toBe("drawer")

    // Mounting <Adaptive> detaches the implicit md listener synchronously with 0 extra renders
    const rendersBeforeMount = renders
    root.render(createElement(DynamicHarness, { showAdaptive: true }))
    expect(root.container.textContent).toBe("dyn-base")
    expect(renders).toBe(rendersBeforeMount + 1)
    expect(activeListeners("(min-width: 48rem)")).toBe(0)

    // Crossing md while <Adaptive> is mounted causes 0 renders on the owner
    const rendersWhileMounted = renders
    act(() => {
      media.setWidth(900)
    })
    expect(renders).toBe(rendersWhileMounted)
    expect(latestOverlay.surface).toBe("drawer")

    // Adding explicit responsive while <Adaptive> is mounted immediately reads live width during render
    root.render(
      createElement(DynamicHarness, {
        showAdaptive: true,
        responsive: { base: "drawer", md: "dialog" },
      }),
    )
    expect(latestOverlay.surface).toBe("dialog")
    expect(activeListeners("(min-width: 48rem)")).toBe(1)

    // Removing explicit responsive returns to implicit suspension while <Adaptive> stays mounted
    act(() => {
      media.setWidth(400)
    })
    expect(latestOverlay.surface).toBe("drawer")
    root.render(createElement(DynamicHarness, { showAdaptive: true }))
    expect(activeListeners("(min-width: 48rem)")).toBe(0)

    // Resize to md while suspended, then unmount <Adaptive> -> microtask re-attaches listener and syncs surface
    act(() => {
      media.setWidth(900)
    })
    expect(latestOverlay.surface).toBe("drawer")

    await act(async () => {
      root.render(createElement(DynamicHarness, { showAdaptive: false }))
    })
    expect(latestOverlay.surface).toBe("dialog")
    expect(activeListeners("(min-width: 48rem)")).toBe(1)

    act(() => {
      media.setWidth(400)
    })
    expect(latestOverlay.surface).toBe("drawer")
  })
})
