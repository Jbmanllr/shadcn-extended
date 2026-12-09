import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { SysthemeInspectorDemo } from "../../../registry/shadcn/examples/navigation/systheme-inspector-demo"
import {
  SysthemeInspector,
  SysthemeInspectorBody,
  SysthemeInspectorClose,
  SysthemeInspectorContent,
  SysthemeInspectorDescription,
  SysthemeInspectorFooter,
  SysthemeInspectorHeader,
  SysthemeInspectorTitle,
  SysthemeInspectorTrigger,
  useSysthemeInspector,
  useSysthemeInspectorActions,
  type InspectorDismissBehavior,
  type SysthemeInspectorContentProps,
  type SysthemeInspectorDrawerProps,
  type SysthemeInspectorProps,
  type SysthemeInspectorSheetProps,
  type SysthemeInspectorState,
  type SysthemeInspectorSurface,
} from "@/components/ui/systheme-inspector"
import {
  OverlaySlotsProvider,
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("SysthemeInspector snap-point validation, SSR, and type contracts", () => {
  it("filters snap-point units strictly (accepts px, rem, finite positive numbers; rejects dvh, %, non-positive, non-finite)", () => {
    function readValidSnapPoints(
      snapPoints: SysthemeInspectorProps["snapPoints"],
    ) {
      let observed: readonly (string | number)[] = []
      function Probe() {
        observed = useSysthemeInspector().state.snapPoints
        return null
      }
      renderToString(
        <SysthemeInspector defaultOpen snapPoints={snapPoints}>
          <Probe />
        </SysthemeInspector>,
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

  it("exports all 9 compound parts and useSysthemeInspector, rendering zero extra root wrapper DOM on SSR panel", () => {
    function InspectorStateBadge() {
      const { state } = useSysthemeInspector()
      return (
        <span data-testid="ssr-state">
          {`${state.surface}:${String(state.open)}:${String(state.activeSnapPoint)}`}
        </span>
      )
    }

    const tree = (
      <div className="flex">
        <SysthemeInspector defaultOpen>
          <main>Canvas</main>
          <SysthemeInspectorContent>
            <SysthemeInspectorHeader>
              <SysthemeInspectorTitle>Node Details</SysthemeInspectorTitle>
              <SysthemeInspectorDescription>
                Inspect selected canvas node.
              </SysthemeInspectorDescription>
            </SysthemeInspectorHeader>
            <SysthemeInspectorBody>
              <InspectorStateBadge />
            </SysthemeInspectorBody>
            <SysthemeInspectorFooter>
              <SysthemeInspectorClose>Done</SysthemeInspectorClose>
            </SysthemeInspectorFooter>
          </SysthemeInspectorContent>
        </SysthemeInspector>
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
      const { state } = useSysthemeInspector()
      return (
        <output data-snap-points={JSON.stringify(state.snapPoints)}>
          {String(state.activeSnapPoint)}
        </output>
      )
    }

    const openPanelHtml = renderToString(
      <SysthemeInspector
        defaultOpen
        snapPoints={["50dvh", "148px", "50%", 0.5]}
        panelProps={{ id: "custom-inspector-aside" }}
      >
        <SysthemeInspectorTrigger nativeButton={false} render={<div />}>
          Open inspector
        </SysthemeInspectorTrigger>
        <SysthemeInspectorTrigger
          nativeButton={false}
          disabled
          render={<span />}
        >
          Disabled trigger
        </SysthemeInspectorTrigger>
        <SysthemeInspectorContent
          showCloseButton={false}
          render={<section data-custom-panel="true" />}
        >
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>Custom Panel</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
          <SysthemeInspectorBody>
            <SnapProbe />
          </SysthemeInspectorBody>
          <SysthemeInspectorFooter>
            <SysthemeInspectorClose nativeButton={false} render={<span />}>
              Close span
            </SysthemeInspectorClose>
            <SysthemeInspectorClose
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled close
            </SysthemeInspectorClose>
          </SysthemeInspectorFooter>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )

    // Panel Trigger nativeButton={false} delegates to Base UI ButtonPrimitive:
    // sets role="button", tabIndex=0, aria-controls pointing to panel id, data-popup-open (not data-open/data-closed)
    expect(openPanelHtml).toMatch(
      /<div[^>]*data-slot="systheme-inspector-trigger"/,
    )
    expect(openPanelHtml).toContain('role="button"')
    expect(openPanelHtml).toContain('tabindex="0"')
    expect(openPanelHtml).toContain('aria-controls="custom-inspector-aside"')
    expect(openPanelHtml).toContain('data-popup-open=""')
    expect(openPanelHtml).not.toMatch(
      /<div[^>]*data-slot="systheme-inspector-trigger"[^>]*data-open=""/,
    )
    expect(openPanelHtml).toContain('tabindex="-1"')
    expect(openPanelHtml).toContain('aria-disabled="true"')
    expect(openPanelHtml).toContain('data-disabled=""')
    // Panel Close nativeButton={false} renders accessible non-native close controls
    expect(openPanelHtml).toMatch(
      /<span[^>]*data-slot="systheme-inspector-close"/,
    )
    // Custom render on panel Content renders <section> while preserving id and data-slot
    expect(openPanelHtml).toContain(
      '<section data-custom-panel="true" data-slot="systheme-inspector-panel"',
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
      <SysthemeInspector open={false} panelProps={{ id: "closed-aside" }}>
        <SysthemeInspectorTrigger>Toggle</SysthemeInspectorTrigger>
        <SysthemeInspectorContent>
          <SysthemeInspectorTitle>Hidden</SysthemeInspectorTitle>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    expect(closedPanelHtml).not.toContain("aria-controls=")
    expect(closedPanelHtml).not.toContain("data-popup-open=")
    expect(closedPanelHtml).not.toContain("data-closed=")

    // Function-form render on panel Content receives state { open, transitionStatus }
    // and emits data-open / data-closed via useRender stateAttributesMapping
    const fnRenderOpenHtml = renderToString(
      <SysthemeInspector defaultOpen>
        <SysthemeInspectorContent
          render={(props, state) => (
            <section
              {...props}
              data-render-open={String(state.open)}
              data-render-transition={String(state.transitionStatus)}
            />
          )}
        >
          <SysthemeInspectorTitle>Open Panel</SysthemeInspectorTitle>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    expect(fnRenderOpenHtml).toContain('data-render-open="true"')
    expect(fnRenderOpenHtml).toContain('data-render-transition="undefined"')
    expect(fnRenderOpenHtml).toContain('data-open=""')
    expect(fnRenderOpenHtml).not.toContain('data-closed=""')

    const fnRenderClosedHtml = renderToString(
      <SysthemeInspector open={false} panelProps={{ keepMounted: true }}>
        <SysthemeInspectorContent
          render={(props, state) => (
            <section {...props} data-render-open={String(state.open)} />
          )}
        >
          <SysthemeInspectorTitle>Closed Panel</SysthemeInspectorTitle>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    expect(fnRenderClosedHtml).toContain('data-render-open="false"')
    expect(fnRenderClosedHtml).toContain('data-closed=""')
    expect(fnRenderClosedHtml).not.toContain('data-open=""')
  })

  it("renders Drawer and Sheet Surfaces deterministically on SSR when responsive resolves to them", () => {
    const drawerHtml = renderToString(
      <SysthemeInspector
        responsive={{
          base: "drawer-bottom",
          md: "drawer-bottom",
        }}
      >
        <SysthemeInspectorTrigger>Inspect</SysthemeInspectorTrigger>
        <SysthemeInspectorContent>
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>Drawer Inspector</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <SysthemeInspector
        responsive={{
          base: "drawer-bottom",
          md: "sheet-right",
        }}
      >
        <SysthemeInspectorTrigger>Inspect sheet</SysthemeInspectorTrigger>
        <SysthemeInspectorContent>
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>Sheet Inspector</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')
  })

  it("renders deterministically on SSR with a detached createResponsiveOverlayHandle and isolates detached triggers from parent overlay contexts", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()

    const html = renderToString(
      <div>
        <SysthemeInspectorTrigger
          handle={handle}
          id="node-1"
          payload={{ name: "Gateway" }}
        >
          Gateway
        </SysthemeInspectorTrigger>
        <SysthemeInspector handle={handle}>
          {({ payload }) => (
            <SysthemeInspectorContent>
              <SysthemeInspectorHeader>
                <SysthemeInspectorTitle>
                  {payload?.name ?? "Inspector"}
                </SysthemeInspectorTitle>
              </SysthemeInspectorHeader>
            </SysthemeInspectorContent>
          )}
        </SysthemeInspector>
      </div>,
    )

    expect(html).toContain('id="node-1"')
    expect(html).toContain('data-surface="panel"')
    expect(html).toContain("Gateway")

    // Detached trigger inside a parent sheet overlay resolves its own handle surface ("panel")
    const parentSheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "left" },
        surface: "sheet",
        open: true,
        modal: true,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    }

    const nestedDetachedHtml = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <SysthemeInspectorTrigger
          handle={handle}
          id="nested-detached"
          payload={{ name: "Nested" }}
        >
          Nested detached
        </SysthemeInspectorTrigger>
      </ResponsiveOverlayProvider>,
    )
    expect(nestedDetachedHtml).toContain('data-surface="panel"')
    expect(nestedDetachedHtml).not.toContain('data-slot="sheet-trigger"')

    // Detached trigger rendered INSIDE an open outer SysthemeInspector must NOT leak outer panelId into aria-controls
    const innerHandle = createResponsiveOverlayHandle<{
      readonly name: string
    }>()
    const detachedInsideOuterHtml = renderToString(
      <SysthemeInspector
        defaultOpen
        panelProps={{ id: "outer-inspector-aside" }}
      >
        <SysthemeInspectorTrigger
          handle={innerHandle}
          id="detached-inside-outer"
          payload={{ name: "Inner" }}
        >
          Inner detached trigger
        </SysthemeInspectorTrigger>
        <SysthemeInspectorContent>
          <SysthemeInspectorTitle>Outer Inspector</SysthemeInspectorTitle>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    const detachedTag =
      /<button[^>]*id="detached-inside-outer"[^>]*>/.exec(
        detachedInsideOuterHtml,
      )?.[0] ?? ""
    expect(detachedTag).toContain('id="detached-inside-outer"')
    expect(detachedTag).not.toContain('aria-controls="outer-inspector-aside"')
  })

  it("renders SysthemeInspectorDemo deterministically on SSR", () => {
    const first = renderToString(<SysthemeInspectorDemo />)
    const second = renderToString(<SysthemeInspectorDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-surface="panel"')
  })

  it("enforces modal exclusion of panel, discriminated dismissBehavior types, slimmed drawerProps/sheetProps, removed hasFooter, and Content initialFocus/finalFocus symmetry", () => {
    const validSurface: SysthemeInspectorSurface = "panel"
    const validDismiss: InspectorDismissBehavior = "peek-locked"
    const validModal: SysthemeInspectorProps["modal"] = {
      drawer: false,
      sheet: true,
    }
    const validDrawerProps: SysthemeInspectorDrawerProps = {
      showSwipeHandle: false,
      disablePointerDismissal: false,
    }
    const validSheetProps: SysthemeInspectorSheetProps = {
      disablePointerDismissal: false,
    }
    const validContentFocusProps: Pick<
      SysthemeInspectorContentProps,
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

    const invalidModal: SysthemeInspectorProps["modal"] = {
      // @ts-expect-error "panel" is excluded from SysthemeInspector modal map
      panel: true,
    }
    const invalidDrawerSnapPoints: SysthemeInspectorDrawerProps = {
      // @ts-expect-error snapPoints belongs on SysthemeInspector root, not drawerProps
      snapPoints: ["148px", 1],
    }
    const invalidDrawerComplete: SysthemeInspectorDrawerProps = {
      // @ts-expect-error onOpenChangeComplete belongs on SysthemeInspector root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    const invalidDrawerFocus: SysthemeInspectorDrawerProps = {
      // @ts-expect-error initialFocus belongs on SysthemeInspectorContent, not drawerProps
      initialFocus: false,
    }
    const invalidSheetComplete: SysthemeInspectorSheetProps = {
      // @ts-expect-error onOpenChangeComplete belongs on SysthemeInspector root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    const invalidSheetFocus: SysthemeInspectorSheetProps = {
      // @ts-expect-error finalFocus belongs on SysthemeInspectorContent, not sheetProps
      finalFocus: false,
    }
    type RemovedHasFooter =
      // @ts-expect-error hasFooter was removed from SysthemeInspectorState
      SysthemeInspectorState["hasFooter"]
    const removedHasFooterCheck: RemovedHasFooter | undefined = undefined
    const invalidPanelChildren: SysthemeInspectorProps["panelProps"] = {
      // @ts-expect-error children is excluded from SysthemeInspectorPanelProps
      children: "forbidden",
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
    ]).toBeDefined()
  })

  it("merges panelProps.style ahead of Content style, renders flat Header without pe-8 wrapper, and uses h4 titles in SysthemeInspectorDemo", () => {
    const html = renderToString(
      <SysthemeInspector
        open
        panelProps={{ style: { width: "420px", opacity: 0.9 } }}
      >
        <SysthemeInspectorContent showCloseButton style={{ width: "360px" }}>
          <SysthemeInspectorHeader className="flex-row">
            <SysthemeInspectorTitle>Flat Title</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )

    expect(html).toContain("width:360px")
    expect(html).toContain("opacity:0.9")
    expect(html).not.toContain("pe-8")
    expect(html).toContain("pe-12")

    // Demo embedded panel title uses <h4> for showcase heading hierarchy (h1 -> h2 -> h3 -> h4)
    const demoHtml = renderToString(<SysthemeInspectorDemo />)
    expect(demoHtml).not.toContain("<h2")
  })

  it("removes OVERLAY_SHEET_CLOSE_BUTTON_RENDER usage, declares react-utils and runtime-primitives in manifest, and renders panel ResponsiveOverlayCloseButton with custom closeIcon", () => {
    const navDir = resolve(process.cwd(), "registry/shadcn/ui/navigation")
    const manifest = JSON.parse(
      readFileSync(resolve(navDir, "systheme-inspector.manifest.json"), "utf8"),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/react-utils",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/systheme/runtime-primitives",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/systheme/responsive-action-sheet",
    )

    const inspectorSource = readFileSync(
      resolve(navDir, "systheme-inspector.tsx"),
      "utf8",
    )
    expect(inspectorSource).not.toContain("OVERLAY_SHEET_CLOSE_BUTTON_RENDER")

    const customCloseHtml = renderToString(
      <SysthemeInspector defaultOpen>
        <SysthemeInspectorContent
          showCloseButton
          closeIcon={<span data-custom-close-icon="true">X</span>}
        >
          <SysthemeInspectorHeader>
            <SysthemeInspectorTitle>With Icon</SysthemeInspectorTitle>
          </SysthemeInspectorHeader>
        </SysthemeInspectorContent>
      </SysthemeInspector>,
    )
    expect(customCloseHtml).toMatch(
      /<button[^>]*data-slot="systheme-inspector-close"[^>]*data-surface="panel"[^>]*>.*?data-custom-close-icon="true".*?<span class="sr-only">Close<\/span><\/button>/,
    )
  })

  it("reads surface directly from ResponsiveOverlayProvider and preserves close clearance + centered vertical DrawerHeader symmetry", () => {
    const makeOverlayValue = (
      resolved: ResponsiveOverlayContextValue<SysthemeInspectorSurface>["state"]["resolved"],
    ): ResponsiveOverlayContextValue<SysthemeInspectorSurface> => ({
      state: {
        resolved,
        surface: resolved.surface,
        open: true,
        modal: false,
        payload: undefined,
        activeTriggerId: null,
        openedWithoutTrigger: false,
      },
      actions: {
        setOpen: () => {},
        close: () => true,
        onOpenChange: () => {},
        setTriggerElement: () => {},
      },
      meta: {
        triggerRef: { current: null },
        handle: undefined,
        resolveFinalFocus: () => true,
      },
    })

    const verticalDrawerWithClose = renderToString(
      <ResponsiveOverlayProvider
        value={makeOverlayValue({
          surface: "drawer",
          edge: "bottom",
          swipeDirection: "down",
        })}
      >
        <OverlaySlotsProvider showCloseButton={true}>
          <SysthemeInspectorHeader>Bottom Drawer</SysthemeInspectorHeader>
        </OverlaySlotsProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(verticalDrawerWithClose).toContain('data-has-close=""')
    expect(verticalDrawerWithClose).toMatch(/\bpx-12\b/)
    expect(verticalDrawerWithClose).toMatch(/\bmax-md:ps-12\b/)

    const horizontalDrawerWithClose = renderToString(
      <ResponsiveOverlayProvider
        value={makeOverlayValue({
          surface: "drawer",
          edge: "right",
          swipeDirection: "right",
        })}
      >
        <OverlaySlotsProvider showCloseButton={true}>
          <SysthemeInspectorHeader>Right Drawer</SysthemeInspectorHeader>
        </OverlaySlotsProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(horizontalDrawerWithClose).toContain('data-has-close=""')
    expect(horizontalDrawerWithClose).toMatch(/\bpe-12\b/)
    expect(horizontalDrawerWithClose).not.toMatch(/\bmax-md:ps-12\b/)

    const drawerWithoutClose = renderToString(
      <ResponsiveOverlayProvider
        value={makeOverlayValue({
          surface: "drawer",
          edge: "bottom",
          swipeDirection: "down",
        })}
      >
        <OverlaySlotsProvider showCloseButton={false}>
          <SysthemeInspectorHeader>No Close</SysthemeInspectorHeader>
        </OverlaySlotsProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(drawerWithoutClose).not.toContain("data-has-close")
    expect(drawerWithoutClose).not.toMatch(/\bpe-12\b/)
    expect(drawerWithoutClose).not.toMatch(/\bmax-md:ps-12\b/)

    expect(() => {
      function Orphan() {
        useSysthemeInspector()
        return null
      }
      renderToString(<Orphan />)
    }).toThrow("useSysthemeInspector must be used within a SysthemeInspector.")

    expect(() => {
      function OrphanActions() {
        useSysthemeInspectorActions()
        return null
      }
      renderToString(<OrphanActions />)
    }).toThrow(
      "useSysthemeInspectorActions must be used within a SysthemeInspector.",
    )
  })
})
