// @vitest-environment jsdom
import { act, createElement } from "react"
import { describe, expect, it } from "vitest"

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
      readonly hostGeneration: number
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
        hostGeneration: overlay.hostGeneration,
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
    expect(latestOverlay.hostGeneration).toBe(0)
    expect(latestOverlay.swapPhase).toBe("idle")

    // Idle-closed resize (base -> sm -> base): swaps immediately without withdrawal or hostGeneration bump
    act(() => {
      media.setWidth(700)
    })
    expect(root.container.textContent).toBe("sm")
    expect(latestOverlay.hostGeneration).toBe(0)
    expect(snapshots.every((s) => !s.finalFocusIsFalse)).toBe(true)

    act(() => {
      media.setWidth(400)
    })
    expect(root.container.textContent).toBe("base")
    expect(latestOverlay.hostGeneration).toBe(0)

    // Open at base and complete open transition
    act(() => {
      latestOverlay.setOpen(true)
    })
    act(() => {
      latestOverlay.root.onOpenChangeComplete(true)
    })
    expect(completions).toEqual([true])

    // 1. Live open swap base (400px) -> sm (700px):
    // must withdraw departing `base` with finalFocus=false BEFORE mounting `sm` with hostGeneration=1 & data-adaptive-swapped
    snapshots.length = 0
    act(() => {
      media.setWidth(700)
    })
    expect(root.container.textContent).toBe("sm")
    expect(latestOverlay.hostGeneration).toBe(1)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")
    expect(latestOverlay.content.finalFocus).not.toBe(false)

    const baseWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "base" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse &&
        s.hostGeneration === 0,
    )
    const smArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.hostGeneration === 1 &&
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
    expect(latestOverlay.hostGeneration).toBe(1)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(snapshots).toEqual([])

    // 3. Live open swap sm (800px) -> lg (1100px): full 2-phase S1 withdrawal -> hostGeneration=2
    snapshots.length = 0
    act(() => {
      media.setWidth(1100)
    })
    expect(root.container.textContent).toBe("lg")
    expect(latestOverlay.hostGeneration).toBe(2)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBe("")

    const smWithdrawalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "sm" &&
        s.swapPhase === "withdrawing" &&
        s.finalFocusIsFalse &&
        s.hostGeneration === 1,
    )
    const lgArrivalIdx = snapshots.findIndex(
      (s) =>
        s.branch === "lg" &&
        s.swapPhase === "idle" &&
        !s.finalFocusIsFalse &&
        s.hostGeneration === 2 &&
        s.swappedAttr === "",
    )
    expect(smWithdrawalIdx).toBeGreaterThanOrEqual(0)
    expect(lgArrivalIdx).toBeGreaterThan(smWithdrawalIdx)

    // 4. Mid-exit swap: start closing on lg (no onOpenChangeComplete(false) yet), then resize to base
    act(() => {
      latestOverlay.setOpen(false)
    })
    expect(latestOverlay.open).toBe(false)
    expect(completions).toEqual([true])

    snapshots.length = 0
    act(() => {
      media.setWidth(400)
    })
    expect(root.container.textContent).toBe("base")
    expect(latestOverlay.hostGeneration).toBe(3)
    expect(latestOverlay.swapPhase).toBe("idle")
    expect(latestOverlay.content["data-adaptive-swapped"]).toBeUndefined()
    expect(
      snapshots.some(
        (s) =>
          s.branch === "lg" &&
          s.swapPhase === "withdrawing" &&
          s.finalFocusIsFalse &&
          s.hostGeneration === 2,
      ),
    ).toBe(true)
    // Synthesized exact-once close completion!
    expect(completions).toEqual([true, false])
  })
})
