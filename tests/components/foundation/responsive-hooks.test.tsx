import { useState } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page } from "vitest/browser"

import {
  ResponsiveProvider,
  useResponsiveConfig,
} from "@/components/ui/responsive-provider"
import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import type {
  ResolvedSurfaceVariant,
  ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"

const activeHydratedRoots: Root[] = []
const activeContainers: HTMLElement[] = []

afterEach(async () => {
  document.documentElement.style.removeProperty("--breakpoint-md")
  vi.restoreAllMocks()

  while (activeHydratedRoots.length > 0) {
    activeHydratedRoots.pop()?.unmount()
  }
  while (activeContainers.length > 0) {
    activeContainers.pop()?.remove()
  }

  await resetEmulation()
  await page.viewport(1024, 768)
})

function SurfaceObserver({
  responsive,
  onSnapshot,
}: {
  readonly responsive?: ResponsiveOverlayInput<"dialog">
  readonly onSnapshot?: (
    snapshot: ResolvedSurfaceVariant<"dialog" | "drawer" | "sheet">,
  ) => void
}) {
  const resolved = useResponsiveSurface(responsive, "dialog")
  onSnapshot?.(resolved)

  const edge = "edge" in resolved ? resolved.edge : "none"
  const swipe = "swipeDirection" in resolved ? resolved.swipeDirection : "none"

  return (
    <output
      data-testid="surface-output"
      data-surface={resolved.surface}
      data-edge={edge}
      data-swipe={swipe}
    >
      {`${resolved.surface}:${edge}:${swipe}`}
    </output>
  )
}

function InlineLiteralParent({
  onSnapshot,
}: {
  readonly onSnapshot: (
    snapshot: ResolvedSurfaceVariant<"dialog" | "drawer" | "sheet">,
  ) => void
}) {
  const [tick, setTick] = useState(0)

  return (
    <div>
      <button type="button" onClick={() => setTick((n) => n + 1)}>
        Bump parent ({tick})
      </button>
      <SurfaceObserver
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
        onSnapshot={onSnapshot}
      />
    </div>
  )
}

function InputCapabilityObserver({
  testId = "capability-output",
}: {
  readonly testId?: string
}) {
  const capability = useInputCapability()
  const hasCoarse = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()

  return (
    <output
      data-testid={testId}
      data-capability={capability}
      data-coarse={String(hasCoarse)}
      data-hover={String(hasAnyHover)}
    >
      {`${capability}:${String(hasCoarse)}:${String(hasAnyHover)}`}
    </output>
  )
}

function CustomXsProbe() {
  const resolved = useResponsiveSurface<
    "dialog" | "drawer" | "sheet",
    "base" | "xs" | "md"
  >({ xs: "sheet", md: "dialog" }, "dialog")
  const edge = "edge" in resolved ? resolved.edge : "none"

  return (
    <output
      data-testid="xs-output"
      data-surface={resolved.surface}
      data-edge={edge}
    >
      {`${resolved.surface}:${edge}`}
    </output>
  )
}

function HydrationHarness() {
  const resolved = useResponsiveSurface<"dialog" | "drawer" | "sheet">(
    "md",
    "dialog",
  )
  const capability = useInputCapability()
  const hasCoarse = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()
  const edge = "edge" in resolved ? resolved.edge : "none"

  return (
    <div data-testid="hydration-root">
      <output
        data-testid="hydration-surface"
        data-surface={resolved.surface}
        data-edge={edge}
      >
        {resolved.surface}
      </output>
      <output
        data-testid="hydration-capability"
        data-capability={capability}
        data-coarse={String(hasCoarse)}
        data-hover={String(hasAnyHover)}
      >
        {`${capability}:${String(hasCoarse)}:${String(hasAnyHover)}`}
      </output>
    </div>
  )
}

describe("useResponsiveSurface, ResponsiveProvider, and useInputCapability in Chromium", () => {
  it("adapts across live viewport resizes, triggers zero re-renders across irrelevant Breakpoints, and keeps frozen snapshot identity stable", async () => {
    await page.viewport(390, 844)

    const snapshots: ResolvedSurfaceVariant<"dialog" | "drawer" | "sheet">[] =
      []
    await render(
      <InlineLiteralParent
        onSnapshot={(snap) => {
          snapshots.push(snap)
        }}
      />,
    )

    const output = page.getByTestId("surface-output")
    await expect.element(output).toHaveAttribute("data-surface", "drawer")
    await expect.element(output).toHaveAttribute("data-edge", "bottom")
    await expect.element(output).toHaveAttribute("data-swipe", "down")
    expect(Object.isFrozen(snapshots[snapshots.length - 1])).toBe(true)

    // Cross sm (40rem = 640px) -> sheet
    await page.viewport(700, 844)
    await expect.element(output).toHaveAttribute("data-surface", "sheet")
    await expect.element(output).toHaveAttribute("data-edge", "right")
    const rendersAtSm = snapshots.length

    // Cross md (48rem = 768px) which is NOT in compiled.transitions -> ZERO re-renders
    await page.viewport(820, 844)
    await nextFrames(3)
    expect(snapshots.length).toBe(rendersAtSm)
    await expect.element(output).toHaveAttribute("data-surface", "sheet")

    // Cross lg (64rem = 1024px) -> dialog
    await page.viewport(1100, 844)
    await expect.element(output).toHaveAttribute("data-surface", "dialog")
    await expect.element(output).toHaveAttribute("data-edge", "none")
    const rendersAtLg = snapshots.length
    const snapshotAtLg = snapshots[snapshots.length - 1]
    expect(Object.isFrozen(snapshotAtLg)).toBe(true)

    // Cross xl (80rem = 1280px) and 2xl (96rem = 1536px) -> ZERO re-renders
    await page.viewport(1350, 844)
    await nextFrames(2)
    await page.viewport(1600, 844)
    await nextFrames(2)
    expect(snapshots.length).toBe(rendersAtLg)

    // Force parent re-render with a fresh inline object literal -> same frozen snapshot reference
    await page.getByRole("button", { name: "Bump parent (0)" }).click()
    await expect
      .element(page.getByRole("button", { name: "Bump parent (1)" }))
      .toBeVisible()
    expect(snapshots[snapshots.length - 1]).toBe(snapshotAtLg)
  })

  it("attaches zero matchMedia listeners for responsive='base' and responsive={{}}, and subscribes only to compiled.transitions", async () => {
    await page.viewport(390, 844)
    const matchMediaSpy = vi.spyOn(window, "matchMedia")

    const baseSnapshots: ResolvedSurfaceVariant<
      "dialog" | "drawer" | "sheet"
    >[] = []
    const emptySnapshots: ResolvedSurfaceVariant<
      "dialog" | "drawer" | "sheet"
    >[] = []

    const view = await render(
      <div>
        <SurfaceObserver
          responsive="base"
          onSnapshot={(snap) => baseSnapshots.push(snap)}
        />
        <SurfaceObserver
          responsive={{}}
          onSnapshot={(snap) => emptySnapshots.push(snap)}
        />
      </div>,
    )

    expect(matchMediaSpy).not.toHaveBeenCalled()
    expect(baseSnapshots[0]).toEqual({ surface: "dialog" })
    expect(emptySnapshots[0]).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })

    const initialBaseCount = baseSnapshots.length
    const initialEmptyCount = emptySnapshots.length

    await page.viewport(1280, 844)
    await nextFrames(3)
    expect(matchMediaSpy).not.toHaveBeenCalled()
    expect(baseSnapshots.length).toBe(initialBaseCount)
    expect(emptySnapshots.length).toBe(initialEmptyCount)

    await view.unmount()

    // Now mount a transition-only config ({ base: "drawer", lg: "dialog" }) and assert ONLY lg is queried.
    matchMediaSpy.mockClear()
    await render(
      <SurfaceObserver responsive={{ base: "drawer", lg: "dialog" }} />,
    )

    const queriedStrings = matchMediaSpy.mock.calls.map(([query]) => query)
    expect(queriedStrings.length).toBeGreaterThan(0)
    expect(new Set(queriedStrings)).toEqual(new Set(["(min-width: 64rem)"]))
  })

  it("reads custom Tailwind CSS v4 --breakpoint-* custom properties from :root and falls back to configured rem defaults when unemitted", async () => {
    document.documentElement.style.setProperty("--breakpoint-md", "500px")
    await page.viewport(480, 844)

    const firstRender = await render(<SurfaceObserver responsive="md" />)
    const output = page.getByTestId("surface-output")
    await expect.element(output).toHaveAttribute("data-surface", "drawer")

    // 520px is below default 48rem (768px) but above custom --breakpoint-md: 500px.
    await page.viewport(520, 844)
    await expect.element(output).toHaveAttribute("data-surface", "dialog")

    await firstRender.unmount()
    document.documentElement.style.removeProperty("--breakpoint-md")

    // Unemitted custom breakpoint `--breakpoint-xs` falls back cleanly to configured `30rem` (480px).
    await page.viewport(460, 844)
    await render(
      <ResponsiveProvider breakpoints={{ xs: "30rem", md: "48rem" } as const}>
        <CustomXsProbe />
      </ResponsiveProvider>,
    )

    const xsOutput = page.getByTestId("xs-output")
    await expect.element(xsOutput).toHaveAttribute("data-surface", "drawer")

    await page.viewport(500, 844)
    await expect.element(xsOutput).toHaveAttribute("data-surface", "sheet")

    await page.viewport(800, 844)
    await expect.element(xsOutput).toHaveAttribute("data-surface", "dialog")
  })

  it("applies ResponsiveProvider subtree overrides deterministically without mocking globals or leaking to siblings", async () => {
    await page.viewport(390, 844)

    await render(
      <div>
        <div data-testid="outside">
          <SurfaceObserver />
          <InputCapabilityObserver testId="outside-cap" />
        </div>
        <ResponsiveProvider
          defaultResponsive="base"
          defaultEdge={{ drawer: "top", sheet: "left" }}
          inputCapability="coarse"
        >
          <div data-testid="inside">
            <SurfaceObserver />
            <InputCapabilityObserver testId="inside-cap" />
          </div>
          <ResponsiveProvider
            defaultResponsive="lg"
            defaultEdge={{ drawer: "left" }}
            inputCapability="fine"
          >
            <div data-testid="nested">
              <SurfaceObserver />
              <InputCapabilityObserver testId="nested-cap" />
            </div>
          </ResponsiveProvider>
        </ResponsiveProvider>
      </div>,
    )

    const outsideSurface = page
      .getByTestId("outside")
      .getByTestId("surface-output")
    await expect
      .element(outsideSurface)
      .toHaveAttribute("data-surface", "drawer")
    await expect.element(outsideSurface).toHaveAttribute("data-edge", "bottom")
    await expect
      .element(page.getByTestId("outside-cap"))
      .toHaveTextContent("fine:false:true")

    const insideSurface = page
      .getByTestId("inside")
      .getByTestId("surface-output")
    await expect
      .element(insideSurface)
      .toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("inside-cap"))
      .toHaveTextContent("coarse:true:false")

    const nestedSurface = page
      .getByTestId("nested")
      .getByTestId("surface-output")
    await expect
      .element(nestedSurface)
      .toHaveAttribute("data-surface", "drawer")
    await expect.element(nestedSurface).toHaveAttribute("data-edge", "left")
    await expect
      .element(page.getByTestId("nested-cap"))
      .toHaveTextContent("fine:false:true")
  })

  it("reacts to real Chromium pointer and hover media emulation via CDP", async () => {
    await render(<InputCapabilityObserver />)
    const output = page.getByTestId("capability-output")

    // Default headless desktop Chromium has a fine hover-capable pointer.
    await expect.element(output).toHaveAttribute("data-capability", "fine")
    await expect.element(output).toHaveAttribute("data-coarse", "false")
    await expect.element(output).toHaveAttribute("data-hover", "true")

    // Emulate a coarse-pointer touch-only mobile device in Blink via CDP.
    const session = cdp()
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })

    await expect.element(output).toHaveAttribute("data-capability", "coarse")
    await expect.element(output).toHaveAttribute("data-coarse", "true")
    await expect.element(output).toHaveAttribute("data-hover", "false")

    // Restore desktop fine pointer and confirm live transition back.
    await resetEmulation()
    await expect.element(output).toHaveAttribute("data-capability", "fine")
    await expect.element(output).toHaveAttribute("data-coarse", "false")
    await expect.element(output).toHaveAttribute("data-hover", "true")
  })

  it("hydrates real renderToString SSR HTML into a narrow coarse-pointer viewport with zero React hydration warnings", async () => {
    const ssrHtml = renderToString(<HydrationHarness />)
    expect(ssrHtml).toContain('data-surface="dialog"')
    expect(ssrHtml).toContain('data-capability="fine"')
    expect(ssrHtml).toContain('data-coarse="false"')
    expect(ssrHtml).toContain('data-hover="true"')

    // Emulate a narrow coarse-pointer device so BOTH Breakpoint and Input Capability differ from SSR ("md" + "fine").
    await page.viewport(390, 844)
    const session = cdp()
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)
    activeContainers.push(container)

    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const root = hydrateRoot(container, <HydrationHarness />)
    activeHydratedRoots.push(root)

    // After hydration completes, client snapshots reconcile cleanly to live viewport + touch pointer.
    await expect
      .element(page.getByTestId("hydration-surface"))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("hydration-surface"))
      .toHaveAttribute("data-edge", "bottom")
    await expect
      .element(page.getByTestId("hydration-capability"))
      .toHaveAttribute("data-capability", "coarse")
    await expect
      .element(page.getByTestId("hydration-capability"))
      .toHaveAttribute("data-coarse", "true")
    await expect
      .element(page.getByTestId("hydration-capability"))
      .toHaveAttribute("data-hover", "false")

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("preserves useResponsiveConfig() referential identity across parent re-renders with structurally equal inline breakpoints/defaultResponsive and causes zero extra matchMedia churn", async () => {
    await page.viewport(500, 844)

    const observedConfigs: Array<ReturnType<typeof useResponsiveConfig>> = []
    const matchMediaSpy = vi.spyOn(window, "matchMedia")

    function ConfigAndSurfaceProbe() {
      const config = useResponsiveConfig()
      observedConfigs.push(config)
      const resolved = useResponsiveSurface(undefined, "dialog")
      return <output data-testid="stable-surface">{resolved.surface}</output>
    }

    function InlineProviderParent() {
      const [tick, setTick] = useState(0)
      const [useWide, setUseWide] = useState(false)

      return (
        <div>
          <button
            type="button"
            data-testid="bump-provider"
            onClick={() => setTick((n) => n + 1)}
          >
            Tick {tick}
          </button>
          <button
            type="button"
            data-testid="toggle-breakpoints"
            onClick={() => setUseWide((w) => !w)}
          >
            Toggle breakpoints
          </button>
          <ResponsiveProvider
            breakpoints={
              useWide
                ? ({ xs: "30rem", md: "60rem" } as const)
                : ({ xs: "30rem", md: "48rem" } as const)
            }
            defaultResponsive={
              useWide
                ? { base: "drawer", md: "native" }
                : { base: "drawer", xs: "sheet", md: "native" }
            }
            ssrBreakpoint="md"
          >
            <ConfigAndSurfaceProbe />
          </ResponsiveProvider>
        </div>
      )
    }

    await render(<InlineProviderParent />)
    const output = page.getByTestId("stable-surface")
    await expect.element(output).toHaveTextContent("sheet")

    const initialConfig = observedConfigs[observedConfigs.length - 1]
    const matchMediaCallsAfterMount = matchMediaSpy.mock.calls.length

    // Re-render parent multiple times with structurally equal fresh inline objects
    await page.getByTestId("bump-provider").click()
    await expect
      .element(page.getByTestId("bump-provider"))
      .toHaveTextContent("Tick 1")
    await page.getByTestId("bump-provider").click()
    await expect
      .element(page.getByTestId("bump-provider"))
      .toHaveTextContent("Tick 2")

    expect(observedConfigs[observedConfigs.length - 1]).toBe(initialConfig)
    expect(matchMediaSpy.mock.calls.length).toBe(matchMediaCallsAfterMount)

    // Changing breakpoints/defaultResponsive structurally updates config and resolved surface
    await page.getByTestId("toggle-breakpoints").click()
    await expect.element(output).toHaveTextContent("drawer")
    expect(observedConfigs[observedConfigs.length - 1]).not.toBe(initialConfig)
  })
})
