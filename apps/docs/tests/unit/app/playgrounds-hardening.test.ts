import { describe, expect, it, vi } from "vitest"

import {
  compileBarTable,
  resolveBarVisualAxes,
  type BarBehavior,
  type BarChrome,
  type BarEdgeOffset,
  type BarFlow,
  type BarPreset,
} from "@/lib/bar-axis-engine"
import {
  responsiveBreakpoints,
  type EdgeDirection,
} from "@/lib/responsive-config"

import {
  INITIAL_WORKBENCH_CONFIG,
  SCENARIO_CATALOG,
  compileWorkbench,
  createDomRenderCounter,
  createInitialPlaygroundState,
  derivePlaygroundSession,
  getOskAccessoryAvailability,
  getPlaygroundDockCorner,
  getScenarioById,
  hasSiblingAccessoryInput,
  reducePlaygroundState,
  scenarioHasInternalAccessoryInput,
  stepScenarioId,
  type ScenarioId,
  type WorkbenchConfig,
} from "../../../src/playgrounds/navbar/workbench-model"

const EXPECTED_SCENARIO_IDS: readonly ScenarioId[] = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "13",
  "14",
]

function withWorkbench(patch: Partial<WorkbenchConfig>): WorkbenchConfig {
  return {
    ...INITIAL_WORKBENCH_CONFIG,
    ...patch,
    overrides: {
      ...INITIAL_WORKBENCH_CONFIG.overrides,
      ...patch.overrides,
    },
  }
}

describe("Navbar Playground unified 14-scenario registry & OSK accessory eligibility", () => {
  it("declares metadata, execution kind, and internal accessory capability for every scenario", () => {
    expect(SCENARIO_CATALOG).toHaveLength(14)
    expect(SCENARIO_CATALOG.map((entry) => entry.id)).toEqual(
      EXPECTED_SCENARIO_IDS,
    )

    const declarativeIds = SCENARIO_CATALOG.filter(
      (entry) => entry.kind === "declarative",
    ).map((entry) => entry.id)
    const sceneKeys = SCENARIO_CATALOG.flatMap((entry) =>
      entry.kind === "scene" ? [entry.sceneKey] : [],
    )

    expect(declarativeIds).toEqual(["1", "3", "4", "5", "7", "9", "10"])
    expect(sceneKeys).toHaveLength(7)
    expect(new Set(sceneKeys).size).toBe(7)

    for (const entry of SCENARIO_CATALOG) {
      expect(getScenarioById(entry.id)).toBe(entry)
      expect(entry.title.length).toBeGreaterThan(0)
      expect(entry.badge.length).toBeGreaterThan(0)
      expect(entry.shortLabel.length).toBeGreaterThan(0)
      expect(entry.summary.length).toBeGreaterThan(0)
      expect(scenarioHasInternalAccessoryInput(entry.id)).toBe(
        entry.hasInternalAccessoryInput,
      )
      if (entry.kind === "declarative") {
        expect(entry.hasInternalAccessoryInput).toBe(
          entry.spec.accessory === "media-search",
        )
      }
    }

    const accessoryEligibleIds = SCENARIO_CATALOG.filter(
      (entry) => entry.hasInternalAccessoryInput,
    ).map((entry) => entry.id)
    expect(accessoryEligibleIds).toEqual(["5"])
  })

  it("derives OSK accessory availability and unavailable messaging from SCENARIO_CATALOG without hardcoded dock literals", () => {
    for (const id of EXPECTED_SCENARIO_IDS) {
      expect(getOskAccessoryAvailability("workbench", id)).toEqual({
        available: true,
        unavailableTooltip: null,
        unavailableNotice: null,
      })

      const scenarioAvailability = getOskAccessoryAvailability("scenarios", id)
      if (id === "5") {
        expect(scenarioAvailability).toEqual({
          available: true,
          unavailableTooltip: null,
          unavailableNotice: null,
        })
      } else {
        expect(scenarioAvailability.available).toBe(false)
        expect(scenarioAvailability.unavailableTooltip).toContain(
          "Scenario 5 (Media)",
        )
        expect(scenarioAvailability.unavailableNotice).toContain("Scenario 5")
      }
    }
  })

  it("wraps scenario stepping cleanly across the full 14-scenario ring", () => {
    expect(stepScenarioId("1", -1)).toBe("14")
    expect(stepScenarioId("14", 1)).toBe("1")
    expect(stepScenarioId("5", 1)).toBe("6")
    expect(stepScenarioId("5", -1)).toBe("4")
  })
})

describe("Navbar Playground single-source workbench compiler & control availability", () => {
  it("pairs top morph-pill defaults with exact railMode, keyboardBehavior, and minimizable restrictions", () => {
    const { providerProps, controls } = compileWorkbench(
      INITIAL_WORKBENCH_CONFIG,
    )

    expect(providerProps.edge).toBe("top")
    expect(providerProps.preset).toBe("morph-pill")
    expect(providerProps.railMode).toBeUndefined()
    expect(providerProps.keyboardBehavior).toBeUndefined()

    expect(controls.edge.disabled).toBe(false)
    expect(controls.pricingLandmarkShift.disabled).toBe(false)
    expect(controls.behavior.disabled).toBe(false)
    expect(controls.behavior.disabledOptions.minimizable).toBeTruthy()
    expect(controls.behavior.disabledOptions.static).toBeUndefined()
    expect(controls.flow.disabled).toBe(false)
    expect(controls.chrome.disabled).toBe(false)
    expect(controls.chrome.disabledOptions.contained).toBeUndefined()
    expect(controls.edgeOffset.disabled).toBe(false)
    expect(controls.railMode.disabled).toBe(true)
    expect(controls.railMode.reason).toContain("Navigation Rail")
    expect(controls.keyboardBehavior.disabled).toBe(true)
    expect(controls.keyboardBehavior.reason).toContain("bottom")
    expect(controls.visibilityRule.disabled).toBe(false)
    expect(controls.containerSize.disabled).toBe(false)
  })

  it("suppresses invalid bottom-edge overrides and locks Bar Flow while enabling keyboardBehavior", () => {
    const { providerProps, controls } = compileWorkbench(
      withWorkbench({
        edge: "bottom",
        preset: "floating-pill",
        keyboardBehavior: "lift",
        railMode: "expanded",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "static",
          flow: "inline",
          chrome: "contained",
        },
      }),
    )

    expect(providerProps.behavior).toBeUndefined()
    expect(providerProps.flow).toBeUndefined()
    expect(providerProps.chrome).toBeUndefined()
    expect(providerProps.railMode).toBeUndefined()
    expect(providerProps.keyboardBehavior).toBe("lift")

    expect(controls.behavior.disabledOptions.static).toBeTruthy()
    expect(controls.behavior.disabledOptions.minimizable).toBeUndefined()
    expect(controls.behavior.suppressedSelectionReason).toBe(
      controls.behavior.disabledOptions.static,
    )
    expect(controls.flow.disabled).toBe(true)
    expect(controls.flow.disabledOptions.inline).toBeTruthy()
    expect(controls.flow.suppressedSelectionReason).toBe(controls.flow.reason)
    expect(controls.chrome.disabledOptions.contained).toBeTruthy()
    expect(controls.chrome.suppressedSelectionReason).toBe(
      controls.chrome.disabledOptions.contained,
    )
    expect(controls.keyboardBehavior.disabled).toBe(false)
    expect(controls.railMode.disabled).toBe(true)
  })

  it("locks lateral Bar Flow to overlay for retractable or visibility-driven rails and gates edgeOffset on inset chrome", () => {
    const solidFullRail = compileWorkbench(
      withWorkbench({
        edge: "left",
        preset: "solid",
        railMode: "expanded",
        visibilityRule: "directional",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          flow: "inline",
          edgeOffset: "md",
        },
      }),
    )

    expect(solidFullRail.providerProps.flow).toBe("overlay")
    expect(solidFullRail.providerProps.visibility).toEqual({
      scrollingDown: "retracted",
      scrollingUp: "visible",
    })
    expect(solidFullRail.providerProps.railMode).toBe("expanded")
    expect(solidFullRail.providerProps.edgeOffset).toBeUndefined()

    expect(solidFullRail.controls.flow.disabled).toBe(true)
    expect(solidFullRail.controls.flow.suppressedSelectionReason).toBeTruthy()
    expect(solidFullRail.controls.edgeOffset.disabled).toBe(true)
    expect(
      solidFullRail.controls.edgeOffset.suppressedSelectionReason,
    ).toBeTruthy()
    expect(solidFullRail.controls.railMode.disabled).toBe(false)
    expect(solidFullRail.controls.keyboardBehavior.disabled).toBe(true)
    expect(solidFullRail.controls.containerSize.disabled).toBe(true)

    const pillRail = compileWorkbench(
      withWorkbench({
        edge: "left",
        preset: "solid",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          chrome: "pill",
          edgeOffset: "md",
        },
      }),
    )

    expect(pillRail.controls.edgeOffset.disabled).toBe(false)
    expect(pillRail.providerProps.edgeOffset).toBe("md")
  })

  it("disables declarative retraction on static inline top bars and re-enables it with overlay flow", () => {
    const staticInline = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "solid",
        visibilityRule: "retract-pricing",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "static",
        },
      }),
    )

    expect(staticInline.controls.visibilityRule.disabled).toBe(true)
    expect(staticInline.providerProps.visibility).toBeUndefined()

    const staticOverlay = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "solid",
        visibilityRule: "retract-pricing",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "static",
          flow: "overlay",
        },
      }),
    )

    expect(staticOverlay.controls.visibilityRule.disabled).toBe(false)
    expect(staticOverlay.providerProps.visibility).toEqual({
      landmarks: { hero: "visible", pricing: "retracted" },
    })

    const toggleableTop = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "solid",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "toggleable",
          flow: "inline",
        },
      }),
    )

    expect(toggleableTop.controls.flow.disabled).toBe(true)
    expect(toggleableTop.controls.flow.suppressedSelectionReason).toBeTruthy()
    expect(toggleableTop.providerProps.flow).toBeUndefined()
  })

  it("disables static-only controls during responsive single-tree transitions while keeping railMode active only for bottom <-> left", () => {
    const baseOverrides = {
      ...INITIAL_WORKBENCH_CONFIG.overrides,
      behavior: "retractable" as const,
      flow: "overlay" as const,
      chrome: "contained" as const,
      edgeOffset: "md" as const,
    }

    const bottomLeft = compileWorkbench(
      withWorkbench({
        responsiveEdge: "bottom-left",
        railMode: "expanded",
        visibilityRule: "directional",
        keyboardBehavior: "lift",
        overrides: baseOverrides,
      }),
    )

    expect(bottomLeft.providerProps.edge).toEqual({
      base: "bottom",
      md: "left",
    })
    expect(bottomLeft.providerProps.behavior).toBeUndefined()
    expect(bottomLeft.providerProps.flow).toEqual({
      base: "overlay",
      md: "inline",
    })
    expect(bottomLeft.providerProps.chrome).toEqual({
      base: "pill",
      md: "full",
    })
    expect(bottomLeft.providerProps.edgeOffset).toBeUndefined()
    expect(bottomLeft.providerProps.visibility).toBeUndefined()
    expect(bottomLeft.providerProps.keyboardBehavior).toBeUndefined()
    expect(bottomLeft.providerProps.railMode).toBe("expanded")

    expect(bottomLeft.controls.edge.disabled).toBe(true)
    expect(bottomLeft.controls.pricingLandmarkShift.disabled).toBe(true)
    expect(bottomLeft.controls.behavior.disabled).toBe(true)
    expect(bottomLeft.controls.behavior.suppressedSelectionReason).toBeTruthy()
    expect(bottomLeft.controls.flow.disabled).toBe(true)
    expect(bottomLeft.controls.chrome.disabled).toBe(true)
    expect(bottomLeft.controls.edgeOffset.disabled).toBe(true)
    expect(bottomLeft.controls.visibilityRule.disabled).toBe(true)
    expect(bottomLeft.controls.keyboardBehavior.disabled).toBe(true)
    expect(bottomLeft.controls.railMode.disabled).toBe(false)

    const bottomTop = compileWorkbench(
      withWorkbench({
        responsiveEdge: "bottom-top",
        railMode: "expanded",
      }),
    )

    expect(bottomTop.providerProps.edge).toEqual({ base: "bottom", md: "top" })
    expect(bottomTop.providerProps.railMode).toBeUndefined()
    expect(bottomTop.controls.railMode.disabled).toBe(true)

    const lateralRetractable = compileWorkbench(
      withWorkbench({
        edge: "right",
        preset: "floating-pill",
        visibilityRule: "directional",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "retractable",
        },
      }),
    ).providerProps
    expect(lateralRetractable.edge).toBe("right")
    expect(lateralRetractable.behavior).toBe("retractable")
    expect(lateralRetractable.flow).toBe("overlay")
    expect(lateralRetractable.visibility).toEqual({
      scrollingDown: "retracted",
      scrollingUp: "visible",
    })

    const topSanitized = compileWorkbench(
      withWorkbench({
        edge: "top",
        railMode: "icon",
        keyboardBehavior: "lift",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "minimizable",
        },
      }),
    ).providerProps
    expect(topSanitized.railMode).toBeUndefined()
    expect(topSanitized.keyboardBehavior).toBeUndefined()
    expect(topSanitized.behavior).toBeUndefined()
  })

  it("derives density and 2D Nav Indicator control availability from scrollMorphDensity and navigationKind", () => {
    const morphDensity = compileWorkbench(
      withWorkbench({
        scrollMorphDensity: true,
        navigationKind: "responsive-menu",
      }),
    )

    expect(morphDensity.controls.densityChoice.disabled).toBe(true)
    expect(morphDensity.providerProps.density).toEqual({
      atTop: "lg",
      scrolled: "sm",
    })
    expect(morphDensity.controls.indicatorEnabled.disabled).toBe(true)
    expect(morphDensity.controls.customIndicator.disabled).toBe(true)
    expect(morphDensity.controls.activePolicy.disabled).toBe(true)

    const indicatorOff = compileWorkbench(
      withWorkbench({
        navigationKind: "links",
        indicatorEnabled: false,
      }),
    )

    expect(indicatorOff.controls.indicatorEnabled.disabled).toBe(false)
    expect(indicatorOff.controls.customIndicator.disabled).toBe(true)
    expect(indicatorOff.controls.activePolicy.disabled).toBe(true)
  })

  it("gates morph-pill edgeOffset by scrollPhaseScope and scopes both-phase morph-pill edgeOffset to scrolled", () => {
    const morphAtTop = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "morph-pill",
        scrollPhaseScope: "atTop",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          edgeOffset: "sm",
        },
      }),
    )
    expect(morphAtTop.controls.edgeOffset.disabled).toBe(true)
    expect(
      morphAtTop.controls.edgeOffset.suppressedSelectionReason,
    ).toBeTruthy()
    expect(morphAtTop.providerProps.edgeOffset).toBeUndefined()

    const morphBoth = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "morph-pill",
        scrollPhaseScope: "both",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          edgeOffset: "sm",
        },
      }),
    )
    expect(morphBoth.controls.edgeOffset.disabled).toBe(false)
    expect(morphBoth.providerProps.edgeOffset).toEqual({
      atTop: "none",
      scrolled: "sm",
    })

    const morphScrolled = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "morph-pill",
        scrollPhaseScope: "scrolled",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          edgeOffset: "sm",
        },
      }),
    )
    expect(morphScrolled.controls.edgeOffset.disabled).toBe(false)
    expect(morphScrolled.providerProps.edgeOffset).toEqual({ scrolled: "sm" })

    const morphCascade = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "morph-pill",
        breakpointCascade: true,
        scrollPhaseScope: "both",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          edgeOffset: "sm",
        },
      }),
    )
    expect(morphCascade.controls.edgeOffset.disabled).toBe(false)
    expect(morphCascade.providerProps.edgeOffset).toEqual({
      md: { atTop: "none", scrolled: "sm" },
    })
  })

  it("accounts for breakpointCascade base: solid when gating lateral flow and static inline retraction", () => {
    const lateralCascade = compileWorkbench(
      withWorkbench({
        edge: "left",
        preset: "morph-pill",
        breakpointCascade: true,
        visibilityRule: "directional",
      }),
    )
    expect(lateralCascade.controls.flow.disabled).toBe(true)
    expect(lateralCascade.providerProps.flow).toBe("overlay")
    expect(lateralCascade.providerProps.visibility).toEqual({
      scrollingDown: "retracted",
      scrollingUp: "visible",
    })

    const staticCascade = compileWorkbench(
      withWorkbench({
        edge: "top",
        preset: "floating-pill",
        breakpointCascade: true,
        visibilityRule: "directional",
        overrides: {
          ...INITIAL_WORKBENCH_CONFIG.overrides,
          behavior: "static",
        },
      }),
    )
    expect(staticCascade.controls.visibilityRule.disabled).toBe(true)
    expect(staticCascade.providerProps.visibility).toBeUndefined()
  })

  it("forces overlay flow for lateral minimal preset so retractable behavior never silently degrades to pinned", () => {
    for (const edge of ["left", "right"] as const) {
      const lateralMinimal = compileWorkbench(
        withWorkbench({
          edge,
          preset: "minimal",
        }),
      )
      expect(lateralMinimal.controls.flow.disabled).toBe(true)
      expect(lateralMinimal.providerProps.flow).toBe("overlay")

      const compiledTable = compileBarTable(
        {
          edge: lateralMinimal.providerProps.edge,
          preset: lateralMinimal.providerProps.preset,
          behavior: lateralMinimal.providerProps.behavior,
          flow: lateralMinimal.providerProps.flow,
        },
        { breakpoints: responsiveBreakpoints },
      )
      expect(compiledTable.table.base.behavior).toBe("retractable")
      expect(compiledTable.table.md.behavior).toBe("retractable")
    }
  })

  it("produces zero bar-axis-engine dev warnings and zero silent behavior/retraction degradations across workbench combinations", ({
    onTestFinished,
  }) => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    onTestFinished(() => {
      warnSpy.mockRestore()
    })

    const edges: readonly EdgeDirection[] = ["top", "bottom", "left", "right"]
    const presets: readonly BarPreset[] = [
      "solid",
      "glass",
      "morph-pill",
      "floating-pill",
      "minimal",
      "rail",
    ]
    const behaviors: readonly ("preset" | BarBehavior)[] = [
      "preset",
      "static",
      "pinned",
      "retractable",
      "minimizable",
      "toggleable",
    ]
    const flows: readonly ("preset" | BarFlow)[] = [
      "preset",
      "inline",
      "overlay",
    ]
    const chromes: readonly ("preset" | BarChrome)[] = [
      "preset",
      "full",
      "contained",
      "pill",
    ]
    const edgeOffsets: readonly ("preset" | BarEdgeOffset)[] = [
      "preset",
      "none",
      "sm",
      "md",
    ]
    const scopes = ["both", "atTop", "scrolled"] as const

    const verifyConfig = (config: WorkbenchConfig) => {
      warnSpy.mockClear()
      const compiled = compileWorkbench(config)
      const p = compiled.providerProps
      const table = compileBarTable(
        {
          edge: p.edge,
          preset: p.preset,
          behavior: p.behavior,
          flow: p.flow,
          chrome: p.chrome,
          fill: p.fill,
          border: p.border,
          shadow: p.shadow,
          edgeOffset: p.edgeOffset,
          density: p.density,
          itemDisplay: p.itemDisplay,
          railMode: p.railMode,
          visibility: p.visibility,
          keyboardBehavior: p.keyboardBehavior,
        },
        { breakpoints: responsiveBreakpoints },
      )
      for (const bp of ["base", "md"] as const) {
        resolveBarVisualAxes(table.table[bp], {
          scrolled: false,
          direction: "idle",
          thresholds: {},
          passedLandmarks: [],
        })
        resolveBarVisualAxes(table.table[bp], {
          scrolled: true,
          direction: "down",
          thresholds: { compact: true },
          passedLandmarks: ["hero", "pricing"],
        })
      }
      expect(warnSpy.mock.calls, JSON.stringify(config)).toEqual([])
      if (
        config.visibilityRule !== "auto" &&
        !compiled.controls.visibilityRule.disabled
      ) {
        for (const bp of ["base", "md"] as const) {
          const tier = table.table[bp]
          expect(
            (tier.edge === "left" || tier.edge === "right") &&
              tier.flow === "inline",
            `${bp} lateral inline ${JSON.stringify(config)}`,
          ).toBe(false)
          expect(
            tier.behavior === "static" && tier.flow === "inline",
            `${bp} static inline ${JSON.stringify(config)}`,
          ).toBe(false)
        }
      }
      if (
        config.responsiveEdge === "static" &&
        (config.edge === "left" || config.edge === "right") &&
        config.preset === "minimal" &&
        config.overrides.behavior === "preset"
      ) {
        expect(table.table.md.behavior, JSON.stringify(config)).toBe(
          "retractable",
        )
      }
    }

    for (const edge of edges) {
      for (const preset of presets) {
        for (const breakpointCascade of [false, true]) {
          for (const behavior of behaviors) {
            for (const flow of flows) {
              for (const visibilityRule of ["auto", "directional"] as const) {
                verifyConfig(
                  withWorkbench({
                    edge,
                    preset,
                    breakpointCascade,
                    visibilityRule,
                    overrides: {
                      ...INITIAL_WORKBENCH_CONFIG.overrides,
                      behavior,
                      flow,
                    },
                  }),
                )
              }
            }
          }
          for (const scrollPhaseScope of scopes) {
            for (const chrome of chromes) {
              for (const edgeOffset of edgeOffsets) {
                verifyConfig(
                  withWorkbench({
                    edge,
                    preset,
                    breakpointCascade,
                    scrollPhaseScope,
                    overrides: {
                      ...INITIAL_WORKBENCH_CONFIG.overrides,
                      chrome,
                      edgeOffset,
                    },
                  }),
                )
              }
            }
          }
        }
      }
    }
  })
})

describe("Navbar Playground pure reducer transitions & session derivation", () => {
  it("transitions cleanly into Navigation Rail from top or responsive modes while preserving static right edge", () => {
    let state = createInitialPlaygroundState()

    state = reducePlaygroundState(state, {
      type: "select-preset",
      preset: "rail",
    })
    expect(state.config.preset).toBe("rail")
    expect(state.config.edge).toBe("left")
    expect(state.config.responsiveEdge).toBe("static")

    state = reducePlaygroundState(state, {
      type: "update-config",
      patch: { edge: "right" },
    })
    state = reducePlaygroundState(state, {
      type: "select-preset",
      preset: "solid",
    })
    state = reducePlaygroundState(state, {
      type: "select-preset",
      preset: "rail",
    })
    expect(state.config.edge).toBe("right")
    expect(state.config.responsiveEdge).toBe("static")

    state = reducePlaygroundState(state, {
      type: "update-config",
      patch: { responsiveEdge: "bottom-left" },
    })
    state = reducePlaygroundState(state, {
      type: "select-preset",
      preset: "rail",
    })
    expect(state.config.edge).toBe("left")
    expect(state.config.responsiveEdge).toBe("static")
  })

  it("resets overrides while preserving scrollContainer and ensures sibling accessory for OSK testing", () => {
    let state = createInitialPlaygroundState()

    state = reducePlaygroundState(state, {
      type: "set-scroll-container",
      scrollContainer: "custom",
    })
    state = reducePlaygroundState(state, {
      type: "update-override",
      key: "behavior",
      value: "toggleable",
    })
    state = reducePlaygroundState(state, {
      type: "update-config",
      patch: { accessoryChoice: "rail-fab" },
    })
    expect(hasSiblingAccessoryInput(state.config.accessoryChoice)).toBe(false)

    state = reducePlaygroundState(state, { type: "ensure-internal-accessory" })
    expect(state.config.accessoryChoice).toBe("trailing")
    expect(hasSiblingAccessoryInput(state.config.accessoryChoice)).toBe(true)

    const unchanged = reducePlaygroundState(state, {
      type: "ensure-internal-accessory",
    })
    expect(unchanged).toBe(state)

    state = reducePlaygroundState(state, { type: "reset-workbench" })
    expect(state.config).toEqual({
      ...INITIAL_WORKBENCH_CONFIG,
      scrollContainer: "custom",
    })

    const scenarioState = reducePlaygroundState(state, {
      type: "set-mode",
      mode: "scenarios",
    })
    const session = derivePlaygroundSession(scenarioState)
    expect(session.activeScrollContainer).toBe("window")
    expect(session.activeScenario.id).toBe("1")
    expect(session.oskAccessory.available).toBe(false)
  })

  it("anchors the floating control dock in a free corner opposite the active Edge Direction in LTR and RTL", () => {
    expect(getPlaygroundDockCorner("top")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("left")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("bottom")).toBe("top-right")
    expect(getPlaygroundDockCorner("right")).toBe("bottom-left")

    expect(getPlaygroundDockCorner("top", { dir: "ltr" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("left", { dir: "ltr" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("bottom", { dir: "ltr" })).toBe("top-right")
    expect(getPlaygroundDockCorner("right", { dir: "ltr" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("left", { dir: "rtl" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("right", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("top", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("bottom", { dir: "rtl" })).toBe("top-left")
  })

  it("updates bound DOM render counter text synchronously without React state", () => {
    const counter = createDomRenderCounter()
    const fakeSpan = { textContent: "" } as HTMLSpanElement
    counter.bind(fakeSpan)
    expect(fakeSpan.textContent).toBe("0")
    counter.increment()
    counter.increment()
    expect(fakeSpan.textContent).toBe("2")
    counter.reset()
    expect(fakeSpan.textContent).toBe("0")
  })
})
