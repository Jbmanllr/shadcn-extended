// @vitest-environment jsdom
import { act, createElement } from "react"
import { describe, expect, it, vi } from "vitest"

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
})
