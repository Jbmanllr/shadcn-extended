import { memo, useEffect, useState, type ReactNode } from "react"
import type { HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { createPortal } from "react-dom"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogTitle,
} from "@/components/ui/responsive-alert-dialog"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog"
import {
  ResponsivePopover,
  ResponsivePopoverContent,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover"
import {
  ResponsiveProvider,
  useResponsiveConfig,
} from "@/components/ui/responsive-provider"
import {
  ResponsiveSheet,
  ResponsiveSheetContent,
  ResponsiveSheetTitle,
} from "@/components/ui/responsive-sheet"
import {
  useSlotPresence,
  useSlotRegistrationCounter,
  useSlotRegistrationStore,
  useSyncedRenderElementId,
  useTitleRegistry,
  useTitleRegistrySelector,
  useTitleRegistryStore,
} from "@/lib/react-utils"
import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import { responsiveBreakpoints } from "@/lib/responsive-config"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  buildTransitionQueries,
  compileBreakpointCascade,
  type ResolvedSurfaceVariant,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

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

describe("useResponsiveSurface & ResponsiveProvider", () => {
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
    await emulateCoarseTouch(390, 844, {
      setViewport: false,
      settleFrames: 0,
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
    await emulateCoarseTouch(390, 844, { settleFrames: 0 })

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

  it("preserves useResponsiveConfig() identity on structurally equal inline options with zero extra matchMedia churn", async () => {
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

  it("synchronizes element-form, function-form, swapped/removed render, and portal-ready ids in useSyncedRenderElementId without sticky loops", async () => {
    type Mode = "element" | "fn-a" | "fn-b" | "fn-passthrough" | "none"

    function SyncedRenderProbe({
      mode,
      usePortal,
      ready,
    }: {
      readonly mode: Mode
      readonly usePortal?: boolean
      readonly ready?: boolean
    }) {
      const [slot, setSlot] = useState<HTMLDivElement | null>(null)
      const renderProp =
        mode === "element" ? (
          <h4 id="elem-heading" />
        ) : mode === "fn-a" ? (
          (props: HTMLProps) => <h4 {...props} id="fn-heading-a" />
        ) : mode === "fn-b" ? (
          (props: HTMLProps) => <h4 {...props} id="fn-heading-b" />
        ) : mode === "fn-passthrough" ? (
          (props: HTMLProps) => <h4 {...props} />
        ) : undefined

      const { fallbackId, syncedId, ref } =
        useSyncedRenderElementId<HTMLHeadingElement>({
          render: renderProp,
          ready: usePortal ? slot !== null && (ready ?? true) : (ready ?? true),
        })

      const headingNode = useRender({
        defaultTagName: "h2",
        render: renderProp,
        ref,
        props: {
          id: fallbackId,
          "data-testid": "synced-heading",
          children: "Heading",
        },
      })

      return (
        <div>
          <output
            data-testid="id-probe"
            data-fallback={fallbackId}
            data-synced={syncedId}
          >
            {syncedId}
          </output>
          {usePortal ? (
            <>
              <div ref={setSlot} data-testid="portal-slot" />
              {slot !== null ? createPortal(headingNode, slot) : null}
            </>
          ) : (
            headingNode
          )}
        </div>
      )
    }

    const view = await render(<SyncedRenderProbe mode="element" />)
    const probe = page.getByTestId("id-probe")
    const heading = page.getByTestId("synced-heading")

    await expect.element(probe).toHaveAttribute("data-synced", "elem-heading")
    await expect.element(heading).toHaveAttribute("id", "elem-heading")

    await view.rerender(<SyncedRenderProbe mode="fn-a" />)
    await expect.element(probe).toHaveAttribute("data-synced", "fn-heading-a")
    await expect.element(heading).toHaveAttribute("id", "fn-heading-a")
    expect(probe.element().getAttribute("data-fallback")).not.toBe(
      "fn-heading-a",
    )

    await view.rerender(<SyncedRenderProbe mode="fn-b" />)
    await expect.element(probe).toHaveAttribute("data-synced", "fn-heading-b")
    await expect.element(heading).toHaveAttribute("id", "fn-heading-b")

    await view.rerender(<SyncedRenderProbe mode="fn-passthrough" />)
    const fallbackAfterSwap = probe.element().getAttribute("data-fallback")!
    await expect
      .element(probe)
      .toHaveAttribute("data-synced", fallbackAfterSwap)
    await expect.element(heading).toHaveAttribute("id", fallbackAfterSwap)

    await view.rerender(<SyncedRenderProbe mode="none" />)
    await expect
      .element(probe)
      .toHaveAttribute("data-synced", fallbackAfterSwap)
    await expect.element(heading).toHaveAttribute("id", fallbackAfterSwap)
    await view.unmount()

    // Pass-2 slot-portal readiness gating
    const portalView = await render(
      <SyncedRenderProbe mode="fn-a" usePortal ready={true} />,
    )
    await expect
      .element(page.getByTestId("id-probe"))
      .toHaveAttribute("data-synced", "fn-heading-a")
    await portalView.unmount()
  })

  it("preserves same-ID registration across two-owner handover in useTitleRegistry", async () => {
    function TitleOwner({
      register,
      id,
    }: {
      readonly register: (id?: string) => () => void
      readonly id: string
    }) {
      useEffect(() => register(id), [id, register])
      return <span data-owner={id} />
    }

    const observedRegisters: Array<(id?: string) => () => void> = []

    function HandoverHarness({
      showA,
      showB,
    }: {
      readonly showA: boolean
      readonly showB: boolean
    }) {
      const registry = useTitleRegistry()
      useEffect(() => {
        observedRegisters.push(registry.registerTitle)
      })

      return (
        <div>
          <output
            data-testid="registry-state"
            data-title-id={registry.titleId ?? "none"}
            data-title-ids={registry.titleIds.join(",")}
            data-mounted={String(registry.hasMountedTitle)}
          />
          {showA ? (
            <TitleOwner register={registry.registerTitle} id="shared-title" />
          ) : null}
          {showB ? (
            <TitleOwner register={registry.registerTitle} id="shared-title" />
          ) : null}
        </div>
      )
    }

    // Owner A registers -> Owner B registers same ID -> Owner A unmounts -> Owner B stays registered
    const view = await render(<HandoverHarness showA={true} showB={false} />)
    const state = page.getByTestId("registry-state")
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")
    await expect.element(state).toHaveAttribute("data-mounted", "true")

    await view.rerender(<HandoverHarness showA={true} showB={true} />)
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")

    await view.rerender(<HandoverHarness showA={false} showB={true} />)
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")
    await expect.element(state).toHaveAttribute("data-mounted", "true")

    await view.rerender(<HandoverHarness showA={false} showB={false} />)
    await expect.element(state).toHaveAttribute("data-title-id", "none")
    await expect.element(state).toHaveAttribute("data-title-ids", "")
    await expect.element(state).toHaveAttribute("data-mounted", "false")
    expect(observedRegisters.length).toBeGreaterThanOrEqual(4)
    expect(new Set(observedRegisters).size).toBe(1)
    await view.unmount()
  })

  it("keeps stock-delegating overlay Title aria-labelledby synced under function-form render id overrides and swaps", async () => {
    type TitleRenderMode = "fn-a" | "fn-b" | "fn-passthrough" | "none"

    function makeTitleRender(mode: TitleRenderMode, prefix: string) {
      if (mode === "fn-a") {
        return (props: HTMLProps) => <h4 {...props} id={`${prefix}-fn-a`} />
      }
      if (mode === "fn-b") {
        return (props: HTMLProps) => <h4 {...props} id={`${prefix}-fn-b`} />
      }
      if (mode === "fn-passthrough") {
        return (props: HTMLProps) => <h4 {...props} />
      }
      return undefined
    }

    async function assertSyncedTitleLifecycle(
      prefix: string,
      renderOverlay: (mode: TitleRenderMode) => ReactNode,
      popupSelector: string,
    ) {
      const view = await render(renderOverlay("fn-a"))
      try {
        await expect
          .poll(() => document.querySelector<HTMLElement>(popupSelector))
          .not.toBeNull()
        const getPopup = () =>
          document.querySelector<HTMLElement>(popupSelector)!

        await expect
          .poll(() => getPopup().getAttribute("aria-labelledby"))
          .toBe(`${prefix}-fn-a`)
        expect(
          document.getElementById(
            getPopup().getAttribute("aria-labelledby") ?? "",
          )?.textContent,
        ).toBe(`${prefix} heading`)

        await view.rerender(renderOverlay("fn-b"))
        await expect
          .poll(() => getPopup().getAttribute("aria-labelledby"))
          .toBe(`${prefix}-fn-b`)
        expect(
          document.getElementById(
            getPopup().getAttribute("aria-labelledby") ?? "",
          )?.textContent,
        ).toBe(`${prefix} heading`)

        await view.rerender(renderOverlay("fn-passthrough"))
        await expect
          .poll(() => getPopup().getAttribute("aria-labelledby"))
          .not.toBe(`${prefix}-fn-b`)
        await expect
          .poll(() => {
            const labelledBy = getPopup().getAttribute("aria-labelledby") ?? ""
            return document.getElementById(labelledBy)?.textContent ?? null
          })
          .toBe(`${prefix} heading`)

        await view.rerender(renderOverlay("none"))
        await expect
          .poll(() => {
            const labelledBy = getPopup().getAttribute("aria-labelledby") ?? ""
            return document.getElementById(labelledBy)?.textContent ?? null
          })
          .toBe(`${prefix} heading`)
      } finally {
        await view.unmount()
      }
    }

    await assertSyncedTitleLifecycle(
      "dialog",
      (mode) => (
        <ResponsiveDialog responsive="base" defaultOpen>
          <ResponsiveDialogContent>
            <ResponsiveDialogTitle render={makeTitleRender(mode, "dialog")}>
              dialog heading
            </ResponsiveDialogTitle>
          </ResponsiveDialogContent>
        </ResponsiveDialog>
      ),
      '[data-slot="dialog-content"]',
    )

    await assertSyncedTitleLifecycle(
      "alert-dialog",
      (mode) => (
        <ResponsiveAlertDialog responsive="base" defaultOpen>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogTitle
              render={makeTitleRender(mode, "alert-dialog")}
            >
              alert-dialog heading
            </ResponsiveAlertDialogTitle>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>
      ),
      '[data-slot="alert-dialog-content"]',
    )

    await assertSyncedTitleLifecycle(
      "sheet",
      (mode) => (
        <ResponsiveSheet responsive="base" defaultOpen>
          <ResponsiveSheetContent>
            <ResponsiveSheetTitle render={makeTitleRender(mode, "sheet")}>
              sheet heading
            </ResponsiveSheetTitle>
          </ResponsiveSheetContent>
        </ResponsiveSheet>
      ),
      '[data-slot="sheet-content"]',
    )

    await assertSyncedTitleLifecycle(
      "popover",
      (mode) => (
        <ResponsivePopover responsive="base" defaultOpen>
          <ResponsivePopoverTrigger>Open popover</ResponsivePopoverTrigger>
          <ResponsivePopoverContent>
            <ResponsivePopoverTitle render={makeTitleRender(mode, "popover")}>
              popover heading
            </ResponsivePopoverTitle>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      ),
      '[data-slot="popover-content"]',
    )
  })

  it("isolates explicit-map, compiled-breakpoint, and edge-only consumers from ResponsiveProvider defaultResponsive updates", async () => {
    await page.viewport(820, 844)

    const compiledTier = compileBreakpointCascade<string>({
      allTiers: ["base", "sm", "md", "lg", "xl", "2xl"],
      fallbackValue: "compact",
      getExplicitValue: (tier) => (tier === "md" ? "wide" : undefined),
      getValueKey: (value) => value,
    })
    const explicitMap: ResponsiveOverlayInput<"dialog"> = {
      base: "drawer",
      md: "dialog",
    }

    const explicitRenderSpy = vi.fn()
    const compiledRenderSpy = vi.fn()
    const edgeRenderSpy = vi.fn()
    const inheritingRenderSpy = vi.fn()

    const ExplicitMapConsumer = memo(function ExplicitMapConsumer() {
      const resolved = useResponsiveSurface(explicitMap, "dialog")
      useEffect(() => {
        explicitRenderSpy()
      })
      return <output data-testid="explicit-surface">{resolved.surface}</output>
    })

    const CompiledBreakpointConsumer = memo(
      function CompiledBreakpointConsumer() {
        const tier = useCompiledBreakpointValue(compiledTier)
        useEffect(() => {
          compiledRenderSpy()
        })
        return <output data-testid="compiled-tier">{tier}</output>
      },
    )

    const EdgeOnlyConsumer = memo(function EdgeOnlyConsumer() {
      const defaultEdge = useResponsiveDefaultEdge()
      useEffect(() => {
        edgeRenderSpy()
      })
      return <output data-testid="edge-only">{defaultEdge.drawer}</output>
    })

    const DefaultInheritingConsumer = memo(
      function DefaultInheritingConsumer() {
        const resolved = useResponsiveSurface(undefined, "dialog")
        useEffect(() => {
          inheritingRenderSpy()
        })
        return (
          <output data-testid="inheriting-surface">{resolved.surface}</output>
        )
      },
    )

    function ProviderToggleHarness() {
      const [defaultResponsive, setDefaultResponsive] = useState<
        "md" | "lg" | "base"
      >("md")

      return (
        <div>
          <button
            type="button"
            data-testid="switch-lg"
            onClick={() => setDefaultResponsive("lg")}
          >
            Switch lg
          </button>
          <button
            type="button"
            data-testid="switch-base"
            onClick={() => setDefaultResponsive("base")}
          >
            Switch base
          </button>
          <ResponsiveProvider defaultResponsive={defaultResponsive}>
            <ExplicitMapConsumer />
            <CompiledBreakpointConsumer />
            <EdgeOnlyConsumer />
            <DefaultInheritingConsumer />
          </ResponsiveProvider>
        </div>
      )
    }

    await render(<ProviderToggleHarness />)
    await expect
      .element(page.getByTestId("inheriting-surface"))
      .toHaveTextContent("dialog")
    await expect
      .element(page.getByTestId("explicit-surface"))
      .toHaveTextContent("dialog")
    await expect
      .element(page.getByTestId("compiled-tier"))
      .toHaveTextContent("wide")
    await expect
      .element(page.getByTestId("edge-only"))
      .toHaveTextContent("bottom")

    const initialExplicit = explicitRenderSpy.mock.calls.length
    const initialCompiled = compiledRenderSpy.mock.calls.length
    const initialEdge = edgeRenderSpy.mock.calls.length
    const initialInheriting = inheritingRenderSpy.mock.calls.length

    await page.getByTestId("switch-lg").click()
    await expect
      .element(page.getByTestId("inheriting-surface"))
      .toHaveTextContent("drawer")

    await page.getByTestId("switch-base").click()
    await expect
      .element(page.getByTestId("inheriting-surface"))
      .toHaveTextContent("dialog")

    expect(inheritingRenderSpy.mock.calls.length).toBeGreaterThan(
      initialInheriting,
    )
    expect(explicitRenderSpy.mock.calls.length).toBe(initialExplicit)
    expect(compiledRenderSpy.mock.calls.length).toBe(initialCompiled)
    expect(edgeRenderSpy.mock.calls.length).toBe(initialEdge)
  })

  it("skips matchMedia subscriptions in useCompiledBreakpointValue when disabled with disabledValue: undefined", async () => {
    await page.viewport(900, 844)
    const matchMediaSpy = vi.spyOn(window, "matchMedia")

    const compiled = compileBreakpointCascade<string | undefined>({
      allTiers: ["base", "sm", "md", "lg", "xl", "2xl"],
      fallbackValue: "small",
      getExplicitValue: (tier) => (tier === "md" ? "medium" : undefined),
      getValueKey: (value) => String(value),
    })

    function DisabledBreakpointProbe({
      disabled,
    }: {
      readonly disabled: boolean
    }) {
      const value = useCompiledBreakpointValue(compiled, {
        disabled,
        disabledValue: undefined,
      })
      return <output data-testid="disabled-bp-value">{String(value)}</output>
    }

    const view = await render(<DisabledBreakpointProbe disabled={true} />)
    await expect
      .element(page.getByTestId("disabled-bp-value"))
      .toHaveTextContent("undefined")
    expect(matchMediaSpy).not.toHaveBeenCalled()

    await view.rerender(<DisabledBreakpointProbe disabled={false} />)
    await expect
      .element(page.getByTestId("disabled-bp-value"))
      .toHaveTextContent("medium")
    expect(matchMediaSpy).toHaveBeenCalled()
    await view.unmount()
  })

  it("keeps :root --breakpoint-* cache warm across scroll-lock inline styles and invalidates on breakpoint, className, and stylesheet mutations", async () => {
    const rootStyle = document.documentElement.style
    const injectedStyle = document.createElement("style")
    const getComputedStyleSpy = vi.spyOn(window, "getComputedStyle")

    try {
      rootStyle.setProperty("--breakpoint-md", "500px")
      expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
        { tier: "md", query: "(min-width: 500px)" },
      ])
      const callsAfterFirstRead = getComputedStyleSpy.mock.calls.length
      expect(callsAfterFirstRead).toBe(1)

      // Mutating unrelated scroll-lock inline styles must NOT bust the cache.
      rootStyle.overflow = "hidden"
      rootStyle.paddingRight = "15px"
      expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
        { tier: "md", query: "(min-width: 500px)" },
      ])
      expect(getComputedStyleSpy.mock.calls.length).toBe(callsAfterFirstRead)

      // Toggling a class on :root MUST invalidate immediately.
      document.documentElement.classList.add("bp-cache-test")
      expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
        { tier: "md", query: "(min-width: 500px)" },
      ])
      expect(getComputedStyleSpy.mock.calls.length).toBe(
        callsAfterFirstRead + 1,
      )

      // Changing --breakpoint-md inline value MUST invalidate immediately.
      rootStyle.setProperty("--breakpoint-md", "540px")
      expect(buildTransitionQueries(["md"], responsiveBreakpoints)).toEqual([
        { tier: "md", query: "(min-width: 540px)" },
      ])
      expect(getComputedStyleSpy.mock.calls.length).toBe(
        callsAfterFirstRead + 2,
      )

      // Adding a stylesheet MUST invalidate immediately.
      injectedStyle.textContent = ":root { --breakpoint-lg: 900px; }"
      document.head.appendChild(injectedStyle)
      expect(buildTransitionQueries(["lg"], responsiveBreakpoints)).toEqual([
        { tier: "lg", query: "(min-width: 900px)" },
      ])
      expect(getComputedStyleSpy.mock.calls.length).toBe(
        callsAfterFirstRead + 3,
      )
    } finally {
      injectedStyle.remove()
      document.documentElement.classList.remove("bp-cache-test")
      rootStyle.removeProperty("overflow")
      rootStyle.removeProperty("padding-right")
      rootStyle.removeProperty("--breakpoint-md")
      rootStyle.removeProperty("--breakpoint-lg")
    }
  })

  it("avoids root mount cascades with store-backed title/slot primitives and suppresses 1<->2+ churn in useSlotRegistrationCounter", async () => {
    const storeRootRenderSpy = vi.fn()
    const slotCounterRenderSpy = vi.fn()

    function TitleRegistrant({
      registerTitle,
      id,
    }: {
      readonly registerTitle: (id?: string) => () => void
      readonly id: string
    }) {
      useEffect(() => registerTitle(id), [id, registerTitle])
      return null
    }

    function SlotRegistrant({
      register,
    }: {
      readonly register: () => () => void
    }) {
      useEffect(() => register(), [register])
      return null
    }

    function LeafTitleObserver({
      store,
    }: {
      readonly store: ReturnType<typeof useTitleRegistryStore>
    }) {
      const titleId = useTitleRegistrySelector(store, (s) => s.titleId)
      return <output data-testid="leaf-title-id">{titleId ?? "none"}</output>
    }

    function LeafSlotObserver({
      store,
    }: {
      readonly store: ReturnType<typeof useSlotRegistrationStore>
    }) {
      const hasRegistered = useSlotPresence(store)
      return (
        <output data-testid="leaf-slot-presence">
          {String(hasRegistered)}
        </output>
      )
    }

    function StoreRootHarness() {
      const titleStore = useTitleRegistryStore()
      const slotStore = useSlotRegistrationStore()
      useEffect(() => {
        storeRootRenderSpy()
      })
      return (
        <div>
          <TitleRegistrant
            registerTitle={titleStore.registerTitle}
            id="heading-1"
          />
          <SlotRegistrant register={slotStore.register} />
          <LeafTitleObserver store={titleStore} />
          <LeafSlotObserver store={slotStore} />
        </div>
      )
    }

    const storeView = await render(<StoreRootHarness />)
    await expect
      .element(page.getByTestId("leaf-title-id"))
      .toHaveTextContent("heading-1")
    await expect
      .element(page.getByTestId("leaf-slot-presence"))
      .toHaveTextContent("true")
    expect(storeRootRenderSpy).toHaveBeenCalledTimes(1)
    await storeView.unmount()

    function SlotCounterChurnHarness({ count }: { readonly count: number }) {
      const {
        count: activeCount,
        hasRegistered,
        register,
      } = useSlotRegistrationCounter()
      useEffect(() => {
        slotCounterRenderSpy()
      })
      return (
        <div>
          <output
            data-testid="slot-counter-output"
            data-count={String(activeCount)}
            data-registered={String(hasRegistered)}
          >
            {`${activeCount}:${String(hasRegistered)}`}
          </output>
          {Array.from({ length: count }, (_, index) => (
            <SlotRegistrant key={index} register={register} />
          ))}
        </div>
      )
    }

    const counterView = await render(<SlotCounterChurnHarness count={1} />)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("1:true")

    const rendersAtOne = slotCounterRenderSpy.mock.calls.length
    // Increasing from 1 -> 2 -> 3 registrants triggers only the explicit rerender, ZERO extra store notifications.
    await counterView.rerender(<SlotCounterChurnHarness count={2} />)
    await nextFrames(2)
    expect(slotCounterRenderSpy.mock.calls.length).toBe(rendersAtOne + 1)

    await counterView.rerender(<SlotCounterChurnHarness count={3} />)
    await nextFrames(2)
    expect(slotCounterRenderSpy.mock.calls.length).toBe(rendersAtOne + 2)

    // Dropping from 3 -> 1 triggers only the explicit rerender, ZERO extra store notifications.
    await counterView.rerender(<SlotCounterChurnHarness count={1} />)
    await nextFrames(2)
    expect(slotCounterRenderSpy.mock.calls.length).toBe(rendersAtOne + 3)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("1:true")

    // Dropping from 1 -> 0 updates presence cleanly back to 0:false.
    await counterView.rerender(<SlotCounterChurnHarness count={0} />)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("0:false")
    await counterView.unmount()
  })
})
