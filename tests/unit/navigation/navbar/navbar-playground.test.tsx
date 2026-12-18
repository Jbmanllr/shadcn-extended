import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"

import { NavbarPlayground } from "../../../../apps/docs/src/playgrounds/navbar-playground"
import {
  INITIAL_WORKBENCH_CONFIG,
  SCENARIO_CATALOG,
  compileWorkbench,
  createDomRenderCounter,
  getPlaygroundDockCorner,
} from "../../../../apps/docs/src/playgrounds/navbar/workbench-model"

describe("navbar playground sections, scenarios & SSR", () => {
  it("anchors the floating control dock in a free corner opposite the active Edge Direction in LTR and RTL", () => {
    expect(getPlaygroundDockCorner("top")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("left")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("bottom")).toBe("top-right")
    expect(getPlaygroundDockCorner("right")).toBe("bottom-left")

    // Explicit LTR options match defaults; lateral rails stay anchored to their
    // physical edge in RTL.
    expect(getPlaygroundDockCorner("top", { dir: "ltr" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("left", { dir: "ltr" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("bottom", { dir: "ltr" })).toBe("top-right")
    expect(getPlaygroundDockCorner("right", { dir: "ltr" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("left", { dir: "rtl" })).toBe("bottom-right")
    expect(getPlaygroundDockCorner("right", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("top", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("bottom", { dir: "rtl" })).toBe("top-left")
  })

  it("defines all 14 canonical real-world scenarios from Spec #133 in order", () => {
    expect(SCENARIO_CATALOG).toHaveLength(14)
    expect(SCENARIO_CATALOG.map((item) => item.id)).toEqual([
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
    ])
    expect(SCENARIO_CATALOG[10]?.summary).toContain("createNavbarHandle")
    expect(SCENARIO_CATALOG[11]?.title).toContain("Sidebar")
    expect(SCENARIO_CATALOG[12]?.title).toContain("More")
    expect(SCENARIO_CATALOG[13]?.title).toContain("NavbarTrigger")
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

  it("compiles 4-edge Workbench props across static edges, single-tree maps, presets, and visibility rules without invalid overrides", () => {
    const initial = compileWorkbench(INITIAL_WORKBENCH_CONFIG).providerProps
    expect(initial.edge).toBe("top")
    expect(initial.preset).toBe("morph-pill")

    const bottomLeft = compileWorkbench({
      ...INITIAL_WORKBENCH_CONFIG,
      responsiveEdge: "bottom-left",
      railMode: "expanded",
    }).providerProps
    expect(bottomLeft.edge).toEqual({ base: "bottom", md: "left" })
    expect(bottomLeft.chrome).toEqual({ base: "pill", md: "full" })
    expect(bottomLeft.flow).toEqual({ base: "overlay", md: "inline" })
    expect(bottomLeft.railMode).toBe("expanded")

    const bottomTop = compileWorkbench({
      ...INITIAL_WORKBENCH_CONFIG,
      responsiveEdge: "bottom-top",
      railMode: "expanded",
    }).providerProps
    expect(bottomTop.edge).toEqual({ base: "bottom", md: "top" })
    expect(bottomTop.railMode).toBeUndefined()

    const lateralRetractable = compileWorkbench({
      ...INITIAL_WORKBENCH_CONFIG,
      edge: "right",
      preset: "floating-pill",
      overrides: {
        ...INITIAL_WORKBENCH_CONFIG.overrides,
        behavior: "retractable",
      },
      visibilityRule: "directional",
    }).providerProps
    expect(lateralRetractable.edge).toBe("right")
    expect(lateralRetractable.behavior).toBe("retractable")
    expect(lateralRetractable.flow).toBe("overlay")
    expect(lateralRetractable.visibility).toEqual({
      scrollingDown: "retracted",
      scrollingUp: "visible",
    })

    const topSanitized = compileWorkbench({
      ...INITIAL_WORKBENCH_CONFIG,
      edge: "top",
      railMode: "icon",
      keyboardBehavior: "lift",
      overrides: {
        ...INITIAL_WORKBENCH_CONFIG.overrides,
        behavior: "minimizable",
      },
    }).providerProps
    expect(topSanitized.railMode).toBeUndefined()
    expect(topSanitized.keyboardBehavior).toBeUndefined()
    expect(topSanitized.behavior).toBeUndefined()
  })

  it(
    "renders the 4-Edge Workbench and all 14 canonical scenarios deterministically on SSR with zero warnings",
    { timeout: 15_000 },
    () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

      try {
        const workbenchHtml = renderToString(
          <ResponsiveProvider>
            <NavbarPlayground onBackToShowcase={() => {}} />
          </ResponsiveProvider>,
        )
        expect(workbenchHtml).toContain('data-slot="navbar"')
        expect(workbenchHtml).toContain('data-dock-corner="bottom-right"')
        expect(workbenchHtml).toContain("inspector-offset-top")
        expect(workbenchHtml).not.toMatch(/placeholder="[^"]*\.\.\./)
        expect(workbenchHtml).toContain("…")
        expect(workbenchHtml).not.toContain(
          'data-testid="keyboard-accessory-unavailable"',
        )

        for (const scenario of SCENARIO_CATALOG) {
          const scenarioHtml = renderToString(
            <ResponsiveProvider>
              <NavbarPlayground
                initialMode="scenarios"
                initialScenarioId={scenario.id}
                onBackToShowcase={() => {}}
              />
            </ResponsiveProvider>,
          )
          expect(scenarioHtml).toContain('data-slot="navbar"')
          expect(scenarioHtml).not.toMatch(/placeholder="[^"]*\.\.\./)
          if (scenario.hasInternalAccessoryInput) {
            expect(scenarioHtml).not.toContain(
              'data-testid="keyboard-accessory-unavailable"',
            )
          } else {
            expect(scenarioHtml).toContain(
              'data-testid="keyboard-accessory-unavailable"',
            )
          }
        }

        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    },
  )
})
