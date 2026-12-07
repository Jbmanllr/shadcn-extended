import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ResponsiveInspectorDemo } from "../../../registry/base/examples/navigation/responsive-inspector-demo"
import {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
  useResponsiveInspector,
  useResponsiveInspectorActions,
  type InspectorDismissBehavior,
  type ResponsiveInspectorContentProps,
  type ResponsiveInspectorDrawerProps,
  type ResponsiveInspectorProps,
  type ResponsiveInspectorSheetProps,
  type ResponsiveInspectorState,
  type ResponsiveInspectorSurface,
} from "@/components/ui/responsive-inspector"
import {
  OverlaySlotsProvider,
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("ResponsiveInspector snap-point validation, SSR, and type contracts", () => {
  it("filters snap-point units strictly (accepts px, rem, finite positive numbers; rejects dvh, %, non-positive, non-finite)", () => {
    function readValidSnapPoints(
      snapPoints: ResponsiveInspectorProps["snapPoints"],
    ) {
      let observed: readonly (string | number)[] = []
      function Probe() {
        observed = useResponsiveInspector().state.snapPoints
        return null
      }
      renderToString(
        <ResponsiveInspector defaultOpen snapPoints={snapPoints}>
          <Probe />
        </ResponsiveInspector>,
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

  it("exports all 9 compound parts and useResponsiveInspector, rendering zero extra root wrapper DOM on SSR panel", () => {
    function InspectorStateBadge() {
      const { state } = useResponsiveInspector()
      return (
        <span data-testid="ssr-state">
          {`${state.surface}:${String(state.open)}:${String(state.activeSnapPoint)}`}
        </span>
      )
    }

    const tree = (
      <div className="flex">
        <ResponsiveInspector defaultOpen>
          <main>Canvas</main>
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>Node Details</ResponsiveInspectorTitle>
              <ResponsiveInspectorDescription>
                Inspect selected canvas node.
              </ResponsiveInspectorDescription>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <InspectorStateBadge />
            </ResponsiveInspectorBody>
            <ResponsiveInspectorFooter>
              <ResponsiveInspectorClose>Done</ResponsiveInspectorClose>
            </ResponsiveInspectorFooter>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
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
      const { state } = useResponsiveInspector()
      return (
        <output data-snap-points={JSON.stringify(state.snapPoints)}>
          {String(state.activeSnapPoint)}
        </output>
      )
    }

    const openPanelHtml = renderToString(
      <ResponsiveInspector
        defaultOpen
        snapPoints={["50dvh", "148px", "50%", 0.5]}
        panelProps={{ id: "custom-inspector-aside" }}
      >
        <ResponsiveInspectorTrigger nativeButton={false} render={<div />}>
          Open inspector
        </ResponsiveInspectorTrigger>
        <ResponsiveInspectorTrigger
          nativeButton={false}
          disabled
          render={<span />}
        >
          Disabled trigger
        </ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent
          showCloseButton={false}
          render={<section data-custom-panel="true" />}
        >
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>Custom Panel</ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <SnapProbe />
          </ResponsiveInspectorBody>
          <ResponsiveInspectorFooter>
            <ResponsiveInspectorClose nativeButton={false} render={<span />}>
              Close span
            </ResponsiveInspectorClose>
            <ResponsiveInspectorClose
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled close
            </ResponsiveInspectorClose>
          </ResponsiveInspectorFooter>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )

    // Panel Trigger nativeButton={false} delegates to Base UI ButtonPrimitive:
    // sets role="button", tabIndex=0, aria-controls pointing to panel id, data-popup-open (not data-open/data-closed)
    expect(openPanelHtml).toMatch(
      /<div[^>]*data-slot="responsive-inspector-trigger"/,
    )
    expect(openPanelHtml).toContain('role="button"')
    expect(openPanelHtml).toContain('tabindex="0"')
    expect(openPanelHtml).toContain('aria-controls="custom-inspector-aside"')
    expect(openPanelHtml).toContain('data-popup-open=""')
    expect(openPanelHtml).not.toMatch(
      /<div[^>]*data-slot="responsive-inspector-trigger"[^>]*data-open=""/,
    )
    expect(openPanelHtml).toContain('tabindex="-1"')
    expect(openPanelHtml).toContain('aria-disabled="true"')
    expect(openPanelHtml).toContain('data-disabled=""')
    // Panel Close nativeButton={false} renders accessible non-native close controls
    expect(openPanelHtml).toMatch(
      /<span[^>]*data-slot="responsive-inspector-close"/,
    )
    // Custom render on panel Content renders <section> while preserving id and data-slot
    expect(openPanelHtml).toContain(
      '<section data-custom-panel="true" data-slot="responsive-inspector-panel"',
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
      <ResponsiveInspector open={false} panelProps={{ id: "closed-aside" }}>
        <ResponsiveInspectorTrigger>Toggle</ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorTitle>Hidden</ResponsiveInspectorTitle>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    expect(closedPanelHtml).not.toContain("aria-controls=")
    expect(closedPanelHtml).not.toContain("data-popup-open=")
    expect(closedPanelHtml).not.toContain("data-closed=")

    // Function-form render on panel Content receives state { open, transitionStatus }
    // and emits data-open / data-closed via useRender stateAttributesMapping
    const fnRenderOpenHtml = renderToString(
      <ResponsiveInspector defaultOpen>
        <ResponsiveInspectorContent
          render={(props, state) => (
            <section
              {...props}
              data-render-open={String(state.open)}
              data-render-transition={String(state.transitionStatus)}
            />
          )}
        >
          <ResponsiveInspectorTitle>Open Panel</ResponsiveInspectorTitle>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    expect(fnRenderOpenHtml).toContain('data-render-open="true"')
    expect(fnRenderOpenHtml).toContain('data-render-transition="undefined"')
    expect(fnRenderOpenHtml).toContain('data-open=""')
    expect(fnRenderOpenHtml).not.toContain('data-closed=""')

    const fnRenderClosedHtml = renderToString(
      <ResponsiveInspector open={false} panelProps={{ keepMounted: true }}>
        <ResponsiveInspectorContent
          render={(props, state) => (
            <section {...props} data-render-open={String(state.open)} />
          )}
        >
          <ResponsiveInspectorTitle>Closed Panel</ResponsiveInspectorTitle>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    expect(fnRenderClosedHtml).toContain('data-render-open="false"')
    expect(fnRenderClosedHtml).toContain('data-closed=""')
    expect(fnRenderClosedHtml).not.toContain('data-open=""')
  })

  it("renders Drawer and Sheet Surfaces deterministically on SSR when responsive resolves to them", () => {
    const drawerHtml = renderToString(
      <ResponsiveInspector
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "bottom" },
        }}
      >
        <ResponsiveInspectorTrigger>Inspect</ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Drawer Inspector
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveInspector
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "sheet", edge: "right" },
        }}
      >
        <ResponsiveInspectorTrigger>Inspect sheet</ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>Sheet Inspector</ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="right"')
  })

  it("renders deterministically on SSR with a detached createResponsiveOverlayHandle and isolates detached triggers from parent overlay contexts", () => {
    const handle = createResponsiveOverlayHandle<{ readonly name: string }>()

    const html = renderToString(
      <div>
        <ResponsiveInspectorTrigger
          handle={handle}
          id="node-1"
          payload={{ name: "Gateway" }}
        >
          Gateway
        </ResponsiveInspectorTrigger>
        <ResponsiveInspector handle={handle}>
          {({ payload }) => (
            <ResponsiveInspectorContent>
              <ResponsiveInspectorHeader>
                <ResponsiveInspectorTitle>
                  {payload?.name ?? "Inspector"}
                </ResponsiveInspectorTitle>
              </ResponsiveInspectorHeader>
            </ResponsiveInspectorContent>
          )}
        </ResponsiveInspector>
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
        <ResponsiveInspectorTrigger
          handle={handle}
          id="nested-detached"
          payload={{ name: "Nested" }}
        >
          Nested detached
        </ResponsiveInspectorTrigger>
      </ResponsiveOverlayProvider>,
    )
    expect(nestedDetachedHtml).toContain('data-surface="panel"')
    expect(nestedDetachedHtml).not.toContain('data-slot="sheet-trigger"')

    // Detached trigger rendered INSIDE an open outer ResponsiveInspector must NOT leak outer panelId into aria-controls
    const innerHandle = createResponsiveOverlayHandle<{
      readonly name: string
    }>()
    const detachedInsideOuterHtml = renderToString(
      <ResponsiveInspector
        defaultOpen
        panelProps={{ id: "outer-inspector-aside" }}
      >
        <ResponsiveInspectorTrigger
          handle={innerHandle}
          id="detached-inside-outer"
          payload={{ name: "Inner" }}
        >
          Inner detached trigger
        </ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorTitle>Outer Inspector</ResponsiveInspectorTitle>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    const detachedTag =
      /<button[^>]*id="detached-inside-outer"[^>]*>/.exec(
        detachedInsideOuterHtml,
      )?.[0] ?? ""
    expect(detachedTag).toContain('id="detached-inside-outer"')
    expect(detachedTag).not.toContain('aria-controls="outer-inspector-aside"')
  })

  it("renders ResponsiveInspectorDemo deterministically on SSR", () => {
    const first = renderToString(<ResponsiveInspectorDemo />)
    const second = renderToString(<ResponsiveInspectorDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-surface="panel"')
  })

  it("enforces modal exclusion of panel, discriminated dismissBehavior types, slimmed drawerProps/sheetProps, removed hasFooter, and Content initialFocus/finalFocus symmetry", () => {
    const validSurface: ResponsiveInspectorSurface = "panel"
    const validDismiss: InspectorDismissBehavior = "peek-locked"
    const validModal: ResponsiveInspectorProps["modal"] = {
      drawer: false,
      sheet: true,
    }
    const validDrawerProps: ResponsiveInspectorDrawerProps = {
      showSwipeHandle: false,
      disablePointerDismissal: false,
    }
    const validSheetProps: ResponsiveInspectorSheetProps = {
      disablePointerDismissal: false,
    }
    const validContentFocusProps: Pick<
      ResponsiveInspectorContentProps,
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

    const invalidModal: ResponsiveInspectorProps["modal"] = {
      // @ts-expect-error "panel" is excluded from ResponsiveInspector modal map
      panel: true,
    }
    const invalidDrawerSnapPoints: ResponsiveInspectorDrawerProps = {
      // @ts-expect-error snapPoints belongs on ResponsiveInspector root, not drawerProps
      snapPoints: ["148px", 1],
    }
    const invalidDrawerComplete: ResponsiveInspectorDrawerProps = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveInspector root, not drawerProps
      onOpenChangeComplete: () => {},
    }
    const invalidDrawerFocus: ResponsiveInspectorDrawerProps = {
      // @ts-expect-error initialFocus belongs on ResponsiveInspectorContent, not drawerProps
      initialFocus: false,
    }
    const invalidSheetComplete: ResponsiveInspectorSheetProps = {
      // @ts-expect-error onOpenChangeComplete belongs on ResponsiveInspector root, not sheetProps
      onOpenChangeComplete: () => {},
    }
    const invalidSheetFocus: ResponsiveInspectorSheetProps = {
      // @ts-expect-error finalFocus belongs on ResponsiveInspectorContent, not sheetProps
      finalFocus: false,
    }
    type RemovedHasFooter =
      // @ts-expect-error hasFooter was removed from ResponsiveInspectorState
      ResponsiveInspectorState["hasFooter"]
    const removedHasFooterCheck: RemovedHasFooter | undefined = undefined
    const invalidPanelChildren: ResponsiveInspectorProps["panelProps"] = {
      // @ts-expect-error children is excluded from ResponsiveInspectorPanelProps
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

  it("merges panelProps.style ahead of Content style, renders flat Header without pe-8 wrapper, and uses h4 titles in ResponsiveInspectorDemo", () => {
    const html = renderToString(
      <ResponsiveInspector
        open
        panelProps={{ style: { width: "420px", opacity: 0.9 } }}
      >
        <ResponsiveInspectorContent showCloseButton style={{ width: "360px" }}>
          <ResponsiveInspectorHeader className="flex-row">
            <ResponsiveInspectorTitle>Flat Title</ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )

    expect(html).toContain("width:360px")
    expect(html).toContain("opacity:0.9")
    expect(html).not.toContain("pe-8")
    expect(html).toContain("pe-12")

    // Demo embedded panel title uses <h4> for showcase heading hierarchy (h1 -> h2 -> h3 -> h4)
    const demoHtml = renderToString(<ResponsiveInspectorDemo />)
    expect(demoHtml).not.toContain("<h2")
  })

  it("removes OVERLAY_SHEET_CLOSE_BUTTON_RENDER usage, declares react-utils and runtime-primitives in manifest, and renders panel ResponsiveOverlayCloseButton with custom closeIcon", () => {
    const navDir = resolve(process.cwd(), "registry/base/ui/navigation")
    const manifest = JSON.parse(
      readFileSync(
        resolve(navDir, "responsive-inspector.manifest.json"),
        "utf8",
      ),
    ) as { readonly registryDependencies: readonly string[] }

    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/react-utils",
    )
    expect(manifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/runtime-primitives",
    )
    expect(manifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    )

    const inspectorSource = readFileSync(
      resolve(navDir, "responsive-inspector.tsx"),
      "utf8",
    )
    expect(inspectorSource).not.toContain("OVERLAY_SHEET_CLOSE_BUTTON_RENDER")

    const customCloseHtml = renderToString(
      <ResponsiveInspector defaultOpen>
        <ResponsiveInspectorContent
          showCloseButton
          closeIcon={<span data-custom-close-icon="true">X</span>}
        >
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>With Icon</ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    expect(customCloseHtml).toMatch(
      /<button[^>]*data-slot="responsive-inspector-close"[^>]*data-surface="panel"[^>]*>.*?data-custom-close-icon="true".*?<span class="sr-only">Close<\/span><\/button>/,
    )
  })

  it("reads surface directly from ResponsiveOverlayProvider and preserves close clearance + centered vertical DrawerHeader symmetry", () => {
    const makeOverlayValue = (
      resolved: ResponsiveOverlayContextValue<ResponsiveInspectorSurface>["state"]["resolved"],
    ): ResponsiveOverlayContextValue<ResponsiveInspectorSurface> => ({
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
          <ResponsiveInspectorHeader>Bottom Drawer</ResponsiveInspectorHeader>
        </OverlaySlotsProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(verticalDrawerWithClose).toContain('data-has-close=""')
    expect(verticalDrawerWithClose).toMatch(/\bpe-12\b/)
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
          <ResponsiveInspectorHeader>Right Drawer</ResponsiveInspectorHeader>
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
          <ResponsiveInspectorHeader>No Close</ResponsiveInspectorHeader>
        </OverlaySlotsProvider>
      </ResponsiveOverlayProvider>,
    )
    expect(drawerWithoutClose).not.toContain("data-has-close")
    expect(drawerWithoutClose).not.toMatch(/\bpe-12\b/)
    expect(drawerWithoutClose).not.toMatch(/\bmax-md:ps-12\b/)

    expect(() => {
      function Orphan() {
        useResponsiveInspector()
        return null
      }
      renderToString(<Orphan />)
    }).toThrow(
      "useResponsiveInspector must be used within a ResponsiveInspector.",
    )

    expect(() => {
      function OrphanActions() {
        useResponsiveInspectorActions()
        return null
      }
      renderToString(<OrphanActions />)
    }).toThrow(
      "useResponsiveInspectorActions must be used within a ResponsiveInspector.",
    )
  })
})
