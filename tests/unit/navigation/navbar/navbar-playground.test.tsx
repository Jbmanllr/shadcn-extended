import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveProvider } from "@/components/ui/responsive-provider"

import { NavbarPlayground } from "../../../../apps/docs/src/playgrounds/navbar-playground"
import { SCENARIO_CATALOG } from "../../../../apps/docs/src/playgrounds/navbar-playground-scenarios"
import {
  INITIAL_WORKBENCH_CONFIG,
  buildWorkbenchProviderProps,
  createDomRenderCounter,
  getPlaygroundDockCorner,
} from "../../../../apps/docs/src/playgrounds/navbar-playground-sections"

describe("navbar playground sections, scenarios & SSR", () => {
  it("anchors the floating control dock in a free corner opposite the active Edge Direction in LTR and RTL", () => {
    expect(getPlaygroundDockCorner("top")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("left")).toBe("bottom-right")
    expect(getPlaygroundDockCorner("bottom")).toBe("top-right")
    expect(getPlaygroundDockCorner("right")).toBe("bottom-left")

    // Inline lateral rails mirror physically across CSS Grid columns in RTL
    expect(getPlaygroundDockCorner("left", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("right", { dir: "rtl" })).toBe(
      "bottom-right",
    )
    expect(getPlaygroundDockCorner("top", { dir: "rtl" })).toBe("bottom-left")
    expect(getPlaygroundDockCorner("bottom", { dir: "rtl" })).toBe("top-left")

    // Window-fixed overlay lateral rails stay anchored to their physical edge in RTL
    expect(
      getPlaygroundDockCorner("right", { dir: "rtl", flow: "overlay" }),
    ).toBe("bottom-left")
    expect(
      getPlaygroundDockCorner("left", { dir: "rtl", flow: "overlay" }),
    ).toBe("bottom-right")
    // Custom-container overlay lateral rails use logical grid placement and mirror in RTL
    expect(
      getPlaygroundDockCorner("left", {
        dir: "rtl",
        flow: "overlay",
        isCustomScrollContainer: true,
      }),
    ).toBe("bottom-left")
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
    const initial = buildWorkbenchProviderProps(INITIAL_WORKBENCH_CONFIG)
    expect(initial.edge).toBe("top")
    expect(initial.preset).toBe("morph-pill")

    const bottomLeft = buildWorkbenchProviderProps({
      ...INITIAL_WORKBENCH_CONFIG,
      responsiveEdge: "bottom-left",
      railMode: "expanded",
    })
    expect(bottomLeft.edge).toEqual({ base: "bottom", md: "left" })
    expect(bottomLeft.chrome).toEqual({ base: "pill", md: "full" })
    expect(bottomLeft.flow).toEqual({ base: "overlay", md: "inline" })
    expect(bottomLeft.railMode).toBe("expanded")

    const bottomTop = buildWorkbenchProviderProps({
      ...INITIAL_WORKBENCH_CONFIG,
      responsiveEdge: "bottom-top",
      railMode: "expanded",
    })
    expect(bottomTop.edge).toEqual({ base: "bottom", md: "top" })
    expect(bottomTop.railMode).toBeUndefined()

    const lateralRetractable = buildWorkbenchProviderProps({
      ...INITIAL_WORKBENCH_CONFIG,
      edge: "right",
      preset: "floating-pill",
      overrides: {
        ...INITIAL_WORKBENCH_CONFIG.overrides,
        behavior: "retractable",
      },
      visibilityRule: "directional",
    })
    expect(lateralRetractable.edge).toBe("right")
    expect(lateralRetractable.behavior).toBe("retractable")
    expect(lateralRetractable.flow).toBe("overlay")
    expect(lateralRetractable.visibility).toEqual({
      scrollingDown: "retracted",
      scrollingUp: "visible",
    })

    const topSanitized = buildWorkbenchProviderProps({
      ...INITIAL_WORKBENCH_CONFIG,
      edge: "top",
      railMode: "icon",
      keyboardBehavior: "lift",
      overrides: {
        ...INITIAL_WORKBENCH_CONFIG.overrides,
        behavior: "minimizable",
      },
    })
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
        }

        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    },
  )

  it("includes favicon, meta description, and static robots.txt hygiene for the development HTML entry document", () => {
    const repoRoot = path.resolve(import.meta.dirname, "../../../..")
    const indexHtml = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8")

    expect(indexHtml).toMatch(/<meta\s+name="description"\s+content="[^"]+"/i)

    const iconMatch = indexHtml.match(
      /<link\s+[^>]*rel="icon"[^>]*href="([^"]+)"[^>]*>/i,
    )
    expect(iconMatch).not.toBeNull()
    const iconHref = iconMatch![1]!
    expect(iconHref.startsWith("/")).toBe(true)

    const iconPath = path.join(repoRoot, "public", iconHref.slice(1))
    expect(fs.existsSync(iconPath)).toBe(true)
    const iconContent = fs.readFileSync(iconPath, "utf8")
    expect(iconContent).toContain("<svg")

    const robotsPath = path.join(repoRoot, "public", "robots.txt")
    expect(fs.existsSync(robotsPath)).toBe(true)
    expect(fs.readFileSync(robotsPath, "utf8")).toContain("User-agent:")
  })
})
