import { describe, expect, it } from "vitest"

import {
  isBarToggleableReopen,
  reconcileBarRevealState,
  resolveBarEffectiveRetract,
  resolveBarVisibilityState,
  resolveEffectiveTrackDirection,
  type BarRevealState,
  type BarVisibilityInput,
} from "@/lib/bar-visibility"

const BASE_INPUT: BarVisibilityInput = {
  edge: "top",
  behavior: "pinned",
  scrollBehavior: "pinned",
  effectiveOpen: true,
  visibility: "auto",
  scrollRetracted: false,
  manualRevealActive: false,
  effectiveLocked: false,
  keyboardHidden: false,
}

describe("bar-visibility pure Bar Behavior & Retraction Lock state machine", () => {
  it("resolves hidden, retracted, and minimized across Bar Behaviors, Edge Directions, and explicit visibility overrides", () => {
    // Closed toggleable bar is always hidden, never retracted or minimized
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "toggleable",
        scrollBehavior: "minimizable",
        effectiveOpen: false,
        visibility: "minimized",
        scrollRetracted: true,
        effectiveLocked: true,
      }),
    ).toEqual({ retracted: false, hidden: true, minimized: false })

    // Retractable bar with visibility="auto" tracks scrollRetracted
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "retractable",
        scrollRetracted: true,
      }),
    ).toEqual({ retracted: true, hidden: true, minimized: false })

    // Explicit visibility="visible" overrides scrollRetracted
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "retractable",
        visibility: "visible",
        scrollRetracted: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    // Explicit visibility="retracted" (e.g. Scroll Landmark hide) retracts pinned bars unless manually revealed
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "pinned",
        visibility: "retracted",
      }),
    ).toEqual({ retracted: true, hidden: true, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "pinned",
        visibility: "retracted",
        manualRevealActive: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    // Minimizable bottom bar minimizes on scroll or explicit visibility="minimized", suppressed by manual reveal
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "minimizable",
        scrollRetracted: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: true })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "pinned",
        visibility: "minimized",
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: true })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "pinned",
        visibility: "minimized",
        manualRevealActive: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    // Minimized state is strictly restricted to edge="bottom"
    for (const edge of ["top", "left", "right"] as const) {
      expect(
        resolveBarVisibilityState({
          ...BASE_INPUT,
          edge,
          behavior: "minimizable",
          visibility: "minimized",
          scrollRetracted: true,
        }),
      ).toEqual({ retracted: false, hidden: false, minimized: false })
    }

    // Open toggleable bar adopts its configured scrollBehavior
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "top",
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        scrollRetracted: true,
      }),
    ).toEqual({ retracted: true, hidden: true, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "toggleable",
        scrollBehavior: "minimizable",
        effectiveOpen: true,
        scrollRetracted: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: true })
  })

  it("enforces Retraction Lock against scroll/landmark retraction and minimization while allowing keyboardHidden and closed state to hide", () => {
    // Retraction Lock blocks auto retraction, landmark retraction, auto minimization, and landmark minimization
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "retractable",
        scrollRetracted: true,
        effectiveLocked: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "pinned",
        visibility: "retracted",
        effectiveLocked: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "minimizable",
        scrollRetracted: true,
        effectiveLocked: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "pinned",
        visibility: "minimized",
        effectiveLocked: true,
      }),
    ).toEqual({ retracted: false, hidden: false, minimized: false })

    // External OSK keyboardHidden supersedes Retraction Lock, manual reveal, and visibility="visible", and clears minimized
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "minimizable",
        visibility: "visible",
        scrollRetracted: true,
        manualRevealActive: true,
        effectiveLocked: true,
        keyboardHidden: true,
      }),
    ).toEqual({ retracted: false, hidden: true, minimized: false })

    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        edge: "bottom",
        behavior: "minimizable",
        scrollRetracted: true,
        keyboardHidden: true,
      }),
    ).toEqual({ retracted: false, hidden: true, minimized: false })
  })

  it("activates toggleable scroll modes and effective retract strictly while open", () => {
    const minimizeConfig = { threshold: 64, revealAtTop: 32 }
    const customRetract = { threshold: 40 }

    expect(
      resolveBarEffectiveRetract({
        behavior: "static",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(false)
    expect(
      resolveBarEffectiveRetract({
        behavior: "retractable",
        scrollBehavior: "pinned",
        effectiveOpen: true,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(customRetract)
    expect(
      resolveBarEffectiveRetract({
        behavior: "minimizable",
        scrollBehavior: "pinned",
        effectiveOpen: true,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(minimizeConfig)
    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "minimizable",
        effectiveOpen: false,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(false)
    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "minimizable",
        effectiveOpen: true,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(minimizeConfig)
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: false,
        scrollRetracted: true,
      }).retracted,
    ).toBe(false)
    expect(
      resolveBarVisibilityState({
        ...BASE_INPUT,
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        scrollRetracted: true,
      }).retracted,
    ).toBe(true)

    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: false,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(false)
    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        retract: customRetract,
        minimizeConfig,
      }),
    ).toBe(customRetract)
    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        retract: undefined,
        minimizeConfig,
      }),
    ).toBe(true)
    expect(
      resolveBarEffectiveRetract({
        behavior: "toggleable",
        scrollBehavior: "minimizable",
        effectiveOpen: true,
        retract: undefined,
        minimizeConfig,
      }),
    ).toBe(minimizeConfig)
  })

  it("reconciles transient manual reveal state and directional scroll tracking cleanly", () => {
    const closed: BarRevealState = {
      prevToggleable: true,
      prevOpen: false,
      active: false,
      signature: "0|idle|||",
    }

    // Reopening while toggleable activates transient manual reveal and records signature
    expect(isBarToggleableReopen(closed, true, true)).toBe(true)
    const reopened = reconcileBarRevealState(closed, true, true, "1|down|||")
    expect(reopened.changed).toBe(true)
    expect(reopened.nextState).toEqual({
      prevToggleable: true,
      prevOpen: true,
      active: true,
      signature: "1|down|||",
    })

    // Same toggleable, open state, and scroll signature preserves object identity
    const unchanged = reconcileBarRevealState(
      reopened.nextState,
      true,
      true,
      "1|down|||",
    )
    expect(unchanged.changed).toBe(false)
    expect(unchanged.nextState).toBe(reopened.nextState)

    // Next discrete scroll signature transition clears manual reveal
    const cleared = reconcileBarRevealState(
      reopened.nextState,
      true,
      true,
      "1|up|||",
    )
    expect(cleared.changed).toBe(true)
    expect(cleared.nextState).toEqual({
      prevToggleable: true,
      prevOpen: true,
      active: false,
      signature: "1|up|||",
    })

    // Closing a manually revealed bar at the same scroll signature clears active
    // immediately so later scroll changes while closed preserve state identity.
    const closedAfterReopen = reconcileBarRevealState(
      reopened.nextState,
      true,
      false,
      "1|down|||",
    )
    expect(closedAfterReopen.changed).toBe(true)
    expect(closedAfterReopen.nextState).toEqual({
      prevToggleable: true,
      prevOpen: false,
      active: false,
      signature: "1|down|||",
    })

    const scrolledWhileClosed = reconcileBarRevealState(
      closedAfterReopen.nextState,
      true,
      false,
      "1|up|||",
    )
    expect(scrolledWhileClosed.changed).toBe(false)
    expect(scrolledWhileClosed.nextState).toBe(closedAfterReopen.nextState)

    // Breakpoint switch from closed toggleable to non-toggleable (effectiveOpen: false -> true)
    // must NOT synthesize a phantom manual reveal override.
    expect(isBarToggleableReopen(closed, false, true)).toBe(false)
    const switchedToPinned = reconcileBarRevealState(
      closed,
      false,
      true,
      "0|idle|||",
    )
    expect(switchedToPinned.changed).toBe(true)
    expect(switchedToPinned.nextState).toEqual({
      prevToggleable: false,
      prevOpen: true,
      active: false,
      signature: "0|idle|||",
    })

    // Returning to closed toggleable updates prevToggleable so a later genuine open DOES reveal.
    const backToClosedToggleable = reconcileBarRevealState(
      switchedToPinned.nextState,
      true,
      false,
      "0|idle|||",
    )
    expect(backToClosedToggleable.nextState).toEqual({
      prevToggleable: true,
      prevOpen: false,
      active: false,
      signature: "0|idle|||",
    })
    const genuineOpenAfterReturn = reconcileBarRevealState(
      backToClosedToggleable.nextState,
      true,
      true,
      "1|down|||",
    )
    expect(genuineOpenAfterReturn.nextState).toEqual({
      prevToggleable: true,
      prevOpen: true,
      active: true,
      signature: "1|down|||",
    })

    expect(
      resolveEffectiveTrackDirection({
        trackDirection: undefined,
        tierUsesDirection: false,
        behavior: "pinned",
        scrollBehavior: "pinned",
        effectiveOpen: true,
        revealActive: true,
        reopenedInRender: true,
      }),
    ).toBe(false)
    expect(
      resolveEffectiveTrackDirection({
        trackDirection: undefined,
        tierUsesDirection: false,
        behavior: "toggleable",
        scrollBehavior: "retractable",
        effectiveOpen: true,
        revealActive: false,
        reopenedInRender: true,
      }),
    ).toBe(true)
    expect(
      resolveEffectiveTrackDirection({
        trackDirection: undefined,
        tierUsesDirection: true,
        behavior: "pinned",
        scrollBehavior: "pinned",
        effectiveOpen: true,
        revealActive: false,
        reopenedInRender: false,
      }),
    ).toBe(true)
  })
})
