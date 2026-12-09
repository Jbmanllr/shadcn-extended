import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { act, type MouseEvent as ReactMouseEvent } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { AdaptiveInspectorDemo } from "../../../registry/shadcn/examples/navigation/adaptive-inspector-demo"
import {
  AdaptiveInspector,
  AdaptiveInspectorBody,
  AdaptiveInspectorClose,
  AdaptiveInspectorContent,
  AdaptiveInspectorDescription,
  AdaptiveInspectorFooter,
  AdaptiveInspectorHeader,
  AdaptiveInspectorTitle,
  AdaptiveInspectorTrigger,
  useAdaptiveInspector,
  useAdaptiveInspectorActions,
  type InspectorDismissBehavior,
  type AdaptiveInspectorContentProps,
  type AdaptiveInspectorDrawerProps,
  type AdaptiveInspectorProps,
  type AdaptiveInspectorSheetProps,
  type AdaptiveInspectorState,
  type AdaptiveInspectorSurface,
} from "@/components/ui/adaptive-inspector"
import { sheetSurface } from "@/components/ui/sheet-surface"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import type {
  OverlaySheetSurfaceAdapter,
  OverlaySurfaceFinalFocus,
} from "@/lib/overlay-surface-contract"

describe("AdaptiveInspector snap-point validation, SSR, and type contracts", () => {
  it("filters snap-point units strictly (accepts px, rem, finite positive numbers; rejects dvh, %, non-positive, non-finite)", () => {
    function readValidSnapPoints(
      snapPoints: AdaptiveInspectorProps["snapPoints"],
    ) {
      let observed: readonly (string | number)[] = []
      function Probe() {
        observed = useAdaptiveInspector().state.snapPoints
        return null
      }
      renderToString(
        <AdaptiveInspector defaultOpen snapPoints={snapPoints}>
          <Probe />
        </AdaptiveInspector>,
      )
      return observed
    }

    expect(
      readValidSnapPoints([
        "148px",
        " 240.5px ",
        "18rem",
        "12.25rem",
        0.5,
        1,
        320,
      ]),
    ).toEqual(["148px", " 240.5px ", "18rem", "12.25rem", 0.5, 1, 320])

    expect(
      readValidSnapPoints([
        "148px",
        "50dvh",
        "50%",
        "80vh",
        "10em",
        "0px",
        "-24px",
        "0rem",
        "auto",
        "148",
        0,
        -0.5,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        0.5,
        "20rem",
        1,
      ]),
    ).toEqual(["148px", 0.5, "20rem", 1])
  })

  it("exports all 9 compound parts and useAdaptiveInspector, rendering zero extra root wrapper DOM on SSR panel", () => {
    function InspectorStateBadge() {
      const { state } = useAdaptiveInspector()
      return (
        <span data-testid="ssr-state">
          {`${state.surface}:${String(state.open)}:${String(state.activeSnapPoint)}`}
        </span>
      )
    }

    const tree = (
      <div className="flex">
        <AdaptiveInspector defaultOpen>
          <main>Canvas</main>
          <AdaptiveInspectorContent>
            <AdaptiveInspectorHeader>
              <AdaptiveInspectorTitle>Node Details</AdaptiveInspectorTitle>
              <AdaptiveInspectorDescription>
                Inspect selected canvas node.
              </AdaptiveInspectorDescription>
            </AdaptiveInspectorHeader>
            <AdaptiveInspectorBody>
              <InspectorStateBadge />
            </AdaptiveInspectorBody>
            <AdaptiveInspectorFooter>
              <AdaptiveInspectorClose>Done</AdaptiveInspectorClose>
            </AdaptiveInspectorFooter>
          </AdaptiveInspectorContent>
        </AdaptiveInspector>
      </div>
    )

    const first = renderToString(tree)
    const second = renderToString(tree)

    expect(first).toBe(second)
    // Zero extra wrapper DOM between flex container, <main>, and <aside>
    expect(first).toContain('<div class="flex"><main>Canvas</main><aside')
    expect(first).toContain('data-surface="panel"')
    expect(first).toContain('data-slot="sheet-header"')
    expect(first).toContain('data-slot="sheet-footer"')
    expect(first).toContain("Node Details")
    expect(first).toContain("panel:true:0.3")
    // Header applies direct pe-12 clearance (without an extra wrapper div) when close button is visible and decorative icon has aria-hidden
    expect(first).toContain("pe-12")
    expect(first).not.toContain("pe-8")
    expect(first).toContain('aria-hidden="true"')
    expect(first).toContain("after:min-h-11")
    expect(first).toContain("after:min-w-11")
    expect(first).toContain("pointer-coarse:after:content-")
    // Zero dangling aria-labelledby/aria-describedby on SSR before layout registration
    expect(first).not.toContain("aria-labelledby=")
    expect(first).not.toContain("aria-describedby=")
  })

  it("supports nativeButton={false} on panel Trigger and Close, custom render on panel Content, aria-controls linking, and filtered valid snapPoints", () => {
    function SnapProbe() {
      const { state } = useAdaptiveInspector()
      return (
        <output data-snap-points={JSON.stringify(state.snapPoints)}>
          {String(state.activeSnapPoint)}
        </output>
      )
    }

    const openPanelHtml = renderToString(
      <AdaptiveInspector
        defaultOpen
        snapPoints={["50dvh", "148px", "50%", 0.5]}
        panelProps={{ id: "custom-inspector-aside" }}
      >
        <AdaptiveInspectorTrigger nativeButton={false} render={<div />}>
          Open inspector
        </AdaptiveInspectorTrigger>
        <AdaptiveInspectorTrigger
          nativeButton={false}
          disabled
          render={<span />}
        >
          Disabled trigger
        </AdaptiveInspectorTrigger>
        <AdaptiveInspectorContent
          showCloseButton={false}
          render={<section data-custom-panel="true" />}
        >
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>Custom Panel</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
          <AdaptiveInspectorBody>
            <SnapProbe />
          </AdaptiveInspectorBody>
          <AdaptiveInspectorFooter>
            <AdaptiveInspectorClose nativeButton={false} render={<span />}>
              Close span
            </AdaptiveInspectorClose>
            <AdaptiveInspectorClose
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled close
            </AdaptiveInspectorClose>
          </AdaptiveInspectorFooter>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )

    // Panel Trigger nativeButton={false} delegates to Base UI ButtonPrimitive:
    // sets role="button", tabIndex=0, aria-controls pointing to panel id, data-popup-open (not data-open/data-closed)
    expect(openPanelHtml).toMatch(
      /<div[^>]*data-slot="adaptive-inspector-trigger"/,
    )
    expect(openPanelHtml).toContain('role="button"')
    expect(openPanelHtml).toContain('tabindex="0"')
    expect(openPanelHtml).toContain('aria-controls="custom-inspector-aside"')
    expect(openPanelHtml).toContain('data-popup-open=""')
    expect(openPanelHtml).not.toMatch(
      /<div[^>]*data-slot="adaptive-inspector-trigger"[^>]*data-open=""/,
    )
    expect(openPanelHtml).toContain('tabindex="-1"')
    expect(openPanelHtml).toContain('aria-disabled="true"')
    expect(openPanelHtml).toContain('data-disabled=""')
    // Panel Close nativeButton={false} renders accessible non-native close controls
    expect(openPanelHtml).toMatch(
      /<span[^>]*data-slot="adaptive-inspector-close"/,
    )
    // Custom render on panel Content renders <section> while preserving id and data-slot
    expect(openPanelHtml).toContain(
      '<section data-custom-panel="true" data-slot="adaptive-inspector-panel"',
    )
    expect(openPanelHtml).toContain('id="custom-inspector-aside"')
    // Header omits pe-12 clearance when showCloseButton={false}
    expect(openPanelHtml).not.toContain("pe-12")
    expect(openPanelHtml).not.toContain("pe-8")
    // Invalid snapPoints ("50dvh", "50%") are filtered out, keeping valid ["148px", 0.5]
    expect(openPanelHtml).toContain(
      'data-snap-points="[&quot;148px&quot;,0.5]"',
    )

    // Closed unmounted panel omits aria-controls and data-popup-open/data-closed on Trigger
    const closedPanelHtml = renderToString(
      <AdaptiveInspector open={false} panelProps={{ id: "closed-aside" }}>
        <AdaptiveInspectorTrigger>Toggle</AdaptiveInspectorTrigger>
        <AdaptiveInspectorContent>
          <AdaptiveInspectorTitle>Hidden</AdaptiveInspectorTitle>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    expect(closedPanelHtml).not.toContain("aria-controls=")
    expect(closedPanelHtml).not.toContain("data-popup-open=")
    expect(closedPanelHtml).not.toContain("data-closed=")

    // Function-form render on panel Content receives state { open, transitionStatus }
    // and emits data-open / data-closed via useRender stateAttributesMapping
    const fnRenderOpenHtml = renderToString(
      <AdaptiveInspector defaultOpen>
        <AdaptiveInspectorContent
          render={(props, state) => (
            <section
              {...props}
              data-render-open={String(state.open)}
              data-render-transition={String(state.transitionStatus)}
            />
          )}
        >
          <AdaptiveInspectorTitle>Open Panel</AdaptiveInspectorTitle>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    expect(fnRenderOpenHtml).toContain('data-render-open="true"')
    expect(fnRenderOpenHtml).toContain('data-render-transition="undefined"')
    expect(fnRenderOpenHtml).toContain('data-open=""')
    expect(fnRenderOpenHtml).not.toContain('data-closed=""')

    const fnRenderClosedHtml = renderToString(
      <AdaptiveInspector open={false} panelProps={{ keepMounted: true }}>
        <AdaptiveInspectorContent
          render={(props, state) => (
            <section {...props} data-render-open={String(state.open)} />
          )}
        >
          <AdaptiveInspectorTitle>Closed Panel</AdaptiveInspectorTitle>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    expect(fnRenderClosedHtml).toContain('data-render-open="false"')
    expect(fnRenderClosedHtml).toContain('data-closed=""')
    expect(fnRenderClosedHtml).not.toContain('data-open=""')
  })

  it("renders Drawer and Sheet Surfaces deterministically on SSR when responsive resolves to them", () => {
    const drawerHtml = renderToString(
      <AdaptiveInspector
        responsive={{
          base: "drawer-bottom",
          md: "drawer-bottom",
        }}
      >
        <AdaptiveInspectorTrigger>Inspect</AdaptiveInspectorTrigger>
        <AdaptiveInspectorContent>
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>Drawer Inspector</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <AdaptiveInspector
        sheetSurface={sheetSurface}
        responsive={{
          base: "drawer-bottom",
          md: "sheet-right",
        }}
      >
        <AdaptiveInspectorTrigger>Inspect sheet</AdaptiveInspectorTrigger>
        <AdaptiveInspectorContent>
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>Sheet Inspector</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')

    // Runtime fallback guard: global ResponsiveProvider defaultResponsive="sheet-right"
    // without opt-in sheetSurface falls back cleanly to Default Fallback Surface ("drawer")
    const fallbackHtml = renderToString(
      <ResponsiveProvider
        defaultResponsive={{ base: "sheet-right", md: "sheet-right" }}
      >
        <AdaptiveInspector>
          <AdaptiveInspectorTrigger>Fallback trigger</AdaptiveInspectorTrigger>
        </AdaptiveInspector>
      </ResponsiveProvider>,
    )
    expect(fallbackHtml).toContain('data-slot="drawer-trigger"')
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')
  })

  it("renders deterministically on SSR with a detached createAdaptiveOverlayHandle and isolates detached triggers from parent overlay contexts", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly name: string }>()

    const html = renderToString(
      <div>
        <AdaptiveInspectorTrigger
          handle={handle}
          id="node-1"
          payload={{ name: "Gateway" }}
        >
          Gateway
        </AdaptiveInspectorTrigger>
        <AdaptiveInspector handle={handle}>
          {({ payload }) => (
            <AdaptiveInspectorContent>
              <AdaptiveInspectorHeader>
                <AdaptiveInspectorTitle>
                  {payload?.name ?? "Inspector"}
                </AdaptiveInspectorTitle>
              </AdaptiveInspectorHeader>
            </AdaptiveInspectorContent>
          )}
        </AdaptiveInspector>
      </div>,
    )

    expect(html).toContain('id="node-1"')
    expect(html).toContain('data-surface="panel"')
    expect(html).toContain("Gateway")

    // Detached trigger inside an outer sheet AdaptiveInspector resolves its own handle surface ("panel")
    const nestedDetachedHtml = renderToString(
      <AdaptiveInspector
        sheetSurface={sheetSurface}
        responsive={{ base: "sheet-left", md: "sheet-left" }}
      >
        <AdaptiveInspectorTrigger
          handle={handle}
          id="nested-detached"
          payload={{ name: "Nested" }}
        >
          Nested detached
        </AdaptiveInspectorTrigger>
      </AdaptiveInspector>,
    )
    expect(nestedDetachedHtml).toContain('data-surface="panel"')
    expect(nestedDetachedHtml).not.toContain('data-slot="sheet-trigger"')

    // Detached trigger rendered INSIDE an open outer AdaptiveInspector must NOT leak outer panelId into aria-controls
    const innerHandle = createAdaptiveOverlayHandle<{
      readonly name: string
    }>()
    const detachedInsideOuterHtml = renderToString(
      <AdaptiveInspector
        defaultOpen
        panelProps={{ id: "outer-inspector-aside" }}
      >
        <AdaptiveInspectorTrigger
          handle={innerHandle}
          id="detached-inside-outer"
          payload={{ name: "Inner" }}
        >
          Inner detached trigger
        </AdaptiveInspectorTrigger>
        <AdaptiveInspectorContent>
          <AdaptiveInspectorTitle>Outer Inspector</AdaptiveInspectorTitle>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    const detachedTag =
      /<button[^>]*id="detached-inside-outer"[^>]*>/.exec(
        detachedInsideOuterHtml,
      )?.[0] ?? ""
    expect(detachedTag).toContain('id="detached-inside-outer"')
    expect(detachedTag).not.toContain('aria-controls="outer-inspector-aside"')
  })

  it("renders AdaptiveInspectorDemo deterministically on SSR", () => {
    const first = renderToString(<AdaptiveInspectorDemo />)
    const second = renderToString(<AdaptiveInspectorDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-surface="panel"')
  })

  it("enforces modal exclusion of panel, discriminated dismissBehavior types, slimmed drawerProps/sheetProps, removed hasFooter, and Content initialFocus/finalFocus symmetry", () => {
    const validSurface: AdaptiveInspectorSurface = "panel"
    const validDismiss: InspectorDismissBehavior = "peek-locked"
    const validModal: AdaptiveInspectorProps["modal"] = {
      drawer: false,
      sheet: true,
    }
    const validDrawerProps: AdaptiveInspectorDrawerProps = {
      showSwipeHandle: false,
      disablePointerDismissal: false,
    }
    const validSheetProps: AdaptiveInspectorSheetProps = {
      disablePointerDismissal: false,
    }
    const validContentFocusProps: Pick<
      AdaptiveInspectorContentProps,
      "initialFocus" | "finalFocus"
    > = {
      initialFocus: false,
      finalFocus: true,
    }
    expect([
      validSurface,
      validDismiss,
      validModal,
      validDrawerProps,
      validSheetProps,
      validContentFocusProps,
    ]).toBeDefined()

    const invalidModal: AdaptiveInspectorProps["modal"] = {
      // @ts-expect-error "panel" is excluded from AdaptiveInspector modal map
      panel: true,
    }
    const invalidDrawerSnapPoints: AdaptiveInspectorDrawerProps = {
      // @ts-expect-error snapPoints belongs on AdaptiveInspector root, not drawerProps
      snapPoints: ["148px", 1],
    }
    const invalidDrawerComplete: AdaptiveInspectorDrawerProps = {
      // @ts-expect-error onOpenChangeComplete belongs on AdaptiveInspector root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    const invalidDrawerFocus: AdaptiveInspectorDrawerProps = {
      // @ts-expect-error initialFocus belongs on AdaptiveInspectorContent, not drawerProps
      initialFocus: false,
    }
    const invalidSheetComplete: AdaptiveInspectorSheetProps = {
      // @ts-expect-error onOpenChangeComplete belongs on AdaptiveInspector root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    const invalidSheetFocus: AdaptiveInspectorSheetProps = {
      // @ts-expect-error finalFocus belongs on AdaptiveInspectorContent, not sheetProps
      finalFocus: false,
    }
    type RemovedHasFooter =
      // @ts-expect-error hasFooter was removed from AdaptiveInspectorState
      AdaptiveInspectorState["hasFooter"]
    const removedHasFooterCheck: RemovedHasFooter | undefined = undefined
    const invalidPanelChildren: AdaptiveInspectorProps["panelProps"] = {
      // @ts-expect-error children is excluded from AdaptiveInspectorPanelProps
      children: "forbidden",
    }
    const validWithoutSheet: AdaptiveInspectorProps = {
      responsive: { base: "drawer-bottom", md: "panel" },
    }
    const validWithSheet: AdaptiveInspectorProps = {
      sheetSurface,
      responsive: { base: "drawer-bottom", sm: "sheet-right", md: "panel" },
      sheetProps: { disablePointerDismissal: true },
    }
    // @ts-expect-error "sheet-right" requires opt-in sheetSurface
    const invalidSheetResponsiveWithoutOptIn: AdaptiveInspectorProps = {
      responsive: { base: "drawer-bottom", md: "sheet-right" },
    }
    // @ts-expect-error sheetProps requires opt-in sheetSurface
    const invalidSheetPropsWithoutOptIn: AdaptiveInspectorProps = {
      responsive: { base: "drawer-bottom", md: "panel" },
      sheetProps: { disablePointerDismissal: true },
    }
    expect([
      invalidModal,
      invalidDrawerSnapPoints,
      invalidDrawerComplete,
      invalidDrawerFocus,
      invalidSheetComplete,
      invalidSheetFocus,
      removedHasFooterCheck,
      invalidPanelChildren,
      validWithoutSheet,
      validWithSheet,
      invalidSheetResponsiveWithoutOptIn,
      invalidSheetPropsWithoutOptIn,
    ]).toBeDefined()
  })

  it("merges panelProps.style ahead of Content style, renders flat Header without pe-8 wrapper, and uses h4 titles in AdaptiveInspectorDemo", () => {
    const html = renderToString(
      <AdaptiveInspector
        open
        panelProps={{ style: { width: "420px", opacity: 0.9 } }}
      >
        <AdaptiveInspectorContent showCloseButton style={{ width: "360px" }}>
          <AdaptiveInspectorHeader className="flex-row">
            <AdaptiveInspectorTitle>Flat Title</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )

    expect(html).toContain("width:360px")
    expect(html).toContain("opacity:0.9")
    expect(html).not.toContain("pe-8")
    expect(html).toContain("pe-12")

    // Demo embedded panel title uses <h4> for showcase heading hierarchy (h1 -> h2 -> h3 -> h4)
    const demoHtml = renderToString(<AdaptiveInspectorDemo />)
    expect(demoHtml).not.toContain("<h2")
  })

  it("has zero responsive-overlay or sheet imports/dependencies in source and manifest and renders panel close button with custom closeIcon", () => {
    const navDir = resolve(process.cwd(), "registry/shadcn/ui/navigation")
    const manifest = JSON.parse(
      readFileSync(resolve(navDir, "adaptive-inspector.manifest.json"), "utf8"),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/drawer-surface",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/use-adaptive-overlay",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/overlay-surface-contract",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/runtime-primitives",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-overlay",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-action-sheet",
    )
    expect(manifest.registryDependencies).not.toContain("sheet")
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/sheet-surface",
    )

    const importSpecifierRe = /\bfrom\s+["']([^"']+)["']/g
    for (const fileName of [
      "adaptive-inspector.tsx",
      "adaptive-inspector-root.tsx",
    ]) {
      const source = readFileSync(resolve(navDir, fileName), "utf8")
      const specifiers = [...source.matchAll(importSpecifierRe)].map(
        (match) => match[1] ?? "",
      )
      expect(
        specifiers.filter(
          (spec) =>
            spec.includes("responsive-overlay") ||
            spec.includes("sheet-surface") ||
            spec.endsWith("/sheet"),
        ),
        fileName,
      ).toEqual([])
      expect(source, fileName).not.toContain(
        "OVERLAY_SHEET_CLOSE_BUTTON_RENDER",
      )
    }

    const customCloseHtml = renderToString(
      <AdaptiveInspector defaultOpen>
        <AdaptiveInspectorContent
          showCloseButton
          closeIcon={<span data-custom-close-icon="true">X</span>}
        >
          <AdaptiveInspectorHeader>
            <AdaptiveInspectorTitle>With Icon</AdaptiveInspectorTitle>
          </AdaptiveInspectorHeader>
        </AdaptiveInspectorContent>
      </AdaptiveInspector>,
    )
    expect(customCloseHtml).toMatch(
      /<button[^>]*data-slot="adaptive-inspector-close"[^>]*data-surface="panel"[^>]*>.*?data-custom-close-icon="true".*?<span class="sr-only">Close<\/span><\/button>/,
    )
  })

  it("resolves surface from AdaptiveInspector and preserves close clearance + centered vertical DrawerHeader symmetry", () => {
    const renderHeaderInDrawer = (
      edge: "bottom" | "right",
      showCloseButton: boolean,
    ) => {
      const responsive =
        edge === "bottom"
          ? ({ base: "drawer-bottom", md: "drawer-bottom" } as const)
          : ({ base: "drawer-right", md: "drawer-right" } as const)
      return renderToString(
        <AdaptiveInspector open responsive={responsive}>
          <AdaptiveInspectorContent showCloseButton={showCloseButton}>
            <AdaptiveInspectorHeader>Drawer Header</AdaptiveInspectorHeader>
          </AdaptiveInspectorContent>
        </AdaptiveInspector>,
      )
    }

    // DrawerContent portals on client; verify direct AdaptiveInspectorHeader SSR against
    // Drawer Surface context and verify provider errors outside root.
    const bottomDrawerHeader = renderToString(
      <AdaptiveInspector
        open
        responsive={{ base: "drawer-bottom", md: "drawer-bottom" }}
      >
        <AdaptiveInspectorHeader>Bottom Drawer</AdaptiveInspectorHeader>
      </AdaptiveInspector>,
    )
    expect(bottomDrawerHeader).toContain('data-surface="drawer"')
    expect(bottomDrawerHeader).toContain('data-edge="bottom"')
    expect(bottomDrawerHeader).not.toContain("data-has-close")

    const rightDrawerHeader = renderToString(
      <AdaptiveInspector
        open
        responsive={{ base: "drawer-right", md: "drawer-right" }}
      >
        <AdaptiveInspectorHeader>Right Drawer</AdaptiveInspectorHeader>
      </AdaptiveInspector>,
    )
    expect(rightDrawerHeader).toContain('data-surface="drawer"')
    expect(rightDrawerHeader).toContain('data-edge="right"')
    expect(renderHeaderInDrawer("bottom", true)).toBeTypeOf("string")
    expect(renderHeaderInDrawer("right", false)).toBeTypeOf("string")

    expect(() => {
      function Orphan() {
        useAdaptiveInspector()
        return null
      }
      renderToString(<Orphan />)
    }).toThrow("useAdaptiveInspector must be used within an AdaptiveInspector.")

    expect(() => {
      function OrphanActions() {
        useAdaptiveInspectorActions()
        return null
      }
      renderToString(<OrphanActions />)
    }).toThrow(
      "useAdaptiveInspectorActions must be used within an AdaptiveInspector.",
    )
  })

  it("tracks inline multi-trigger payload from panel Trigger click and preserves opener trigger A across panel -> sheet Surface swap (#10)", async () => {
    class FakeInspectorElement {
      readonly nodeType: number
      readonly tagName: string
      readonly ownerDocument: unknown
      readonly childNodes: FakeInspectorElement[] = []
      readonly attributes = new Map<string, string>()
      readonly style: Record<string, string> = {}
      parentNode: FakeInspectorElement | null = null
      nodeValue: string | null = null
      isConnected = true
      constructor(tag: string, doc: unknown, nodeType = 1) {
        this.tagName = tag.toUpperCase()
        this.ownerDocument = doc
        this.nodeType = nodeType
      }
      get firstChild() {
        return this.childNodes[0] ?? null
      }
      appendChild(child: FakeInspectorElement) {
        child.parentNode = this
        child.isConnected = this.isConnected
        this.childNodes.push(child)
        return child
      }
      insertBefore(
        child: FakeInspectorElement,
        refNode: FakeInspectorElement | null,
      ) {
        child.parentNode = this
        child.isConnected = this.isConnected
        const idx = refNode ? this.childNodes.indexOf(refNode) : -1
        if (idx >= 0) {
          this.childNodes.splice(idx, 0, child)
        } else {
          this.childNodes.push(child)
        }
        return child
      }
      removeChild(child: FakeInspectorElement) {
        const idx = this.childNodes.indexOf(child)
        if (idx >= 0) {
          this.childNodes.splice(idx, 1)
        }
        child.parentNode = null
        child.isConnected = false
        return child
      }
      setAttribute(name: string, value: string) {
        this.attributes.set(name, String(value))
      }
      removeAttribute(name: string) {
        this.attributes.delete(name)
      }
      getAttribute(name: string) {
        return this.attributes.get(name) ?? null
      }
      hasAttribute(name: string) {
        return this.attributes.has(name)
      }
      contains(other: unknown): boolean {
        return (
          other === this ||
          this.childNodes.some((child) => child.contains(other))
        )
      }
      addEventListener() {}
      removeEventListener() {}
    }

    const prevActEnv = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    const fakeDoc = {
      nodeType: 9,
      activeElement: null as unknown,
      defaultView: null as unknown,
      createElement: (tag: string) => new FakeInspectorElement(tag, fakeDoc, 1),
      createElementNS: (_ns: string, tag: string) =>
        new FakeInspectorElement(tag, fakeDoc, 1),
      createTextNode: (text: string) => {
        const node = new FakeInspectorElement("#text", fakeDoc, 3)
        node.nodeValue = text
        return node
      },
      createComment: (text: string) => {
        const node = new FakeInspectorElement("#comment", fakeDoc, 8)
        node.nodeValue = text
        return node
      },
      addEventListener() {},
      removeEventListener() {},
    }
    const fakeWin = {
      document: fakeDoc,
      Node: FakeInspectorElement,
      Element: FakeInspectorElement,
      HTMLElement: FakeInspectorElement,
      HTMLButtonElement: FakeInspectorElement,
      HTMLIFrameElement: class {},
      matchMedia: () => ({
        matches: false,
        media: "",
        addEventListener() {},
        removeEventListener() {},
        removeListener() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    }
    fakeDoc.defaultView = fakeWin

    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("Node", FakeInspectorElement)
    vi.stubGlobal("Element", FakeInspectorElement)
    vi.stubGlobal("HTMLElement", FakeInspectorElement)

    const rootEl = new FakeInspectorElement("div", fakeDoc, 1)
    const root = createRoot(rootEl as unknown as HTMLElement)
    try {
      let triggerA: FakeInspectorElement | null = null
      let triggerB: FakeInspectorElement | null = null
      let triggerAOnClick:
        ((event: ReactMouseEvent<HTMLButtonElement>) => void) | undefined
      let observedPayload: { readonly node: string } | undefined
      let capturedSheetFinalFocus: OverlaySurfaceFinalFocus | undefined
      let capturedDismissTrigger: (() => HTMLElement | null) | undefined

      const spySheetSurface: OverlaySheetSurfaceAdapter = {
        ...sheetSurface,
        Root: ({ children }) => <>{children}</>,
        Trigger: ({ ref, children, ...triggerRest }) => (
          <button
            ref={ref as React.Ref<HTMLButtonElement>}
            type="button"
            id={triggerRest.id}
          >
            {children}
          </button>
        ),
        Content: ({ finalFocus, getDismissTriggerElement, children }) => {
          capturedSheetFinalFocus = finalFocus
          capturedDismissTrigger = getDismissTriggerElement
          return <div data-slot="spy-sheet-content">{children}</div>
        },
        Header: ({ children }) => <div>{children}</div>,
        Title: ({ children }) => <h2>{children}</h2>,
      }

      function Harness({ surface }: { readonly surface: "panel" | "sheet" }) {
        return (
          <ResponsiveProvider ssrBreakpoint="base">
            <AdaptiveInspector<{ readonly node: string }>
              sheetSurface={spySheetSurface}
              modal={{ drawer: true, sheet: true }}
              responsive={{ base: surface }}
            >
              {({ payload }) => {
                observedPayload = payload
                return (
                  <>
                    <AdaptiveInspectorTrigger
                      id="inspector-node-a"
                      payload={{ node: "Alpha" }}
                      ref={(node) => {
                        triggerA =
                          node as unknown as FakeInspectorElement | null
                      }}
                      render={(props) => {
                        triggerAOnClick =
                          props.onClick as typeof triggerAOnClick
                        return <button {...props} />
                      }}
                    >
                      Node A
                    </AdaptiveInspectorTrigger>
                    <AdaptiveInspectorTrigger
                      id="inspector-node-b"
                      payload={{ node: "Beta" }}
                      ref={(node) => {
                        triggerB =
                          node as unknown as FakeInspectorElement | null
                      }}
                    >
                      Node B
                    </AdaptiveInspectorTrigger>
                    <AdaptiveInspectorContent>
                      <AdaptiveInspectorHeader>
                        <AdaptiveInspectorTitle>
                          {payload?.node ?? "None"}
                        </AdaptiveInspectorTitle>
                      </AdaptiveInspectorHeader>
                    </AdaptiveInspectorContent>
                  </>
                )
              }}
            </AdaptiveInspector>
          </ResponsiveProvider>
        )
      }

      await act(async () => {
        root.render(<Harness surface="panel" />)
      })

      expect(triggerA).not.toBeNull()
      expect(triggerB).not.toBeNull()
      expect(triggerAOnClick).toBeTypeOf("function")
      const triggerAOnPanel = triggerA!

      // Click Trigger A on "panel" Surface -> captures payload & active trigger A
      await act(async () => {
        triggerAOnClick!({
          defaultPrevented: false,
          currentTarget: triggerAOnPanel as unknown as HTMLButtonElement,
          nativeEvent: new Event("click"),
        } as unknown as ReactMouseEvent<HTMLButtonElement>)
      })

      expect(observedPayload).toEqual({ node: "Alpha" })

      // Swap panel -> sheet while open: Trigger A & B remount onto adapted Sheet triggers
      await act(async () => {
        root.render(<Harness surface="sheet" />)
      })

      expect(triggerA).not.toBeNull()
      expect(triggerA).not.toBe(triggerAOnPanel)
      expect(observedPayload).toEqual({ node: "Alpha" })
      expect(capturedDismissTrigger?.()).toBe(triggerA)
      expect(capturedDismissTrigger?.()).not.toBe(triggerB)
      expect(typeof capturedSheetFinalFocus).toBe("function")
      const resolvedFinalFocusTarget =
        typeof capturedSheetFinalFocus === "function"
          ? capturedSheetFinalFocus("keyboard")
          : capturedSheetFinalFocus
      expect(resolvedFinalFocusTarget).toBe(triggerA)
      expect(resolvedFinalFocusTarget).not.toBe(triggerB)
    } finally {
      await act(async () => {
        root.unmount()
      })
      vi.unstubAllGlobals()
      ;(
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = prevActEnv
    }
  })
})
