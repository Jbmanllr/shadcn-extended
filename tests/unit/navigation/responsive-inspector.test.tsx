import fs from "node:fs"
import path from "node:path"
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
  isValidInspectorSnapPoint,
  useResponsiveInspector,
  validateInspectorSnapPoints,
  type InspectorDismissBehavior,
  type ResponsiveInspectorContentProps,
  type ResponsiveInspectorProps,
  type ResponsiveInspectorSurface,
} from "@/components/ui/responsive-inspector"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

interface RegistryManifest {
  readonly name: string
  readonly type: string
  readonly dependencies: readonly string[]
  readonly registryDependencies: readonly string[]
  readonly files: ReadonlyArray<{
    readonly path: string
    readonly type: string
  }>
  readonly meta: {
    readonly base: string
    readonly tier: number
  }
}

function readManifest(relativePath: string): RegistryManifest {
  return JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), relativePath), "utf8"),
  ) as RegistryManifest
}

describe("ResponsiveInspector snap-point validator, manifests, SSR, and type contracts", () => {
  it("validates snap-point units strictly (accepts px, rem, finite positive numbers; rejects dvh, %, non-positive, non-finite)", () => {
    expect(isValidInspectorSnapPoint("148px")).toBe(true)
    expect(isValidInspectorSnapPoint(" 240.5px ")).toBe(true)
    expect(isValidInspectorSnapPoint("18rem")).toBe(true)
    expect(isValidInspectorSnapPoint("12.25rem")).toBe(true)
    expect(isValidInspectorSnapPoint(0.5)).toBe(true)
    expect(isValidInspectorSnapPoint(1)).toBe(true)
    expect(isValidInspectorSnapPoint(320)).toBe(true)

    expect(isValidInspectorSnapPoint("50dvh")).toBe(false)
    expect(isValidInspectorSnapPoint("50%")).toBe(false)
    expect(isValidInspectorSnapPoint("80vh")).toBe(false)
    expect(isValidInspectorSnapPoint("10em")).toBe(false)
    expect(isValidInspectorSnapPoint("0px")).toBe(false)
    expect(isValidInspectorSnapPoint("-24px")).toBe(false)
    expect(isValidInspectorSnapPoint("0rem")).toBe(false)
    expect(isValidInspectorSnapPoint("auto")).toBe(false)
    expect(isValidInspectorSnapPoint("148")).toBe(false)
    expect(isValidInspectorSnapPoint(0)).toBe(false)
    expect(isValidInspectorSnapPoint(-0.5)).toBe(false)
    expect(isValidInspectorSnapPoint(Number.NaN)).toBe(false)
    expect(isValidInspectorSnapPoint(Number.POSITIVE_INFINITY)).toBe(false)

    const validation = validateInspectorSnapPoints([
      "148px",
      "50dvh",
      0.5,
      "75%",
      "20rem",
      1,
      0,
    ])
    expect(validation.valid).toEqual(["148px", 0.5, "20rem", 1])
    expect(validation.invalid).toEqual(["50dvh", "75%", 0])
  })

  it("declares strict capability-isolated manifests for responsive-inspector and responsive-inspector-demo", () => {
    const uiManifest = readManifest(
      "registry/base/ui/navigation/responsive-inspector.manifest.json",
    )
    expect(uiManifest.name).toBe("responsive-inspector")
    expect(uiManifest.type).toBe("registry:ui")
    expect(uiManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(uiManifest.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(uiManifest.registryDependencies).toEqual([
      "drawer",
      "sheet",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/responsive-engine",
    ])
    expect(uiManifest.registryDependencies).not.toContain("slider")
    expect(uiManifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/use-input-capability",
    )
    expect(uiManifest.registryDependencies).not.toContain(
      "Jbmanllr/shadcn-extended/responsive-action-sheet",
    )
    expect(uiManifest.dependencies).not.toContain("motion/react")
    expect(uiManifest.files).toEqual([
      {
        path: "registry/base/ui/navigation/responsive-inspector-root.tsx",
        type: "registry:ui",
        target: "@ui/responsive-inspector-root.tsx",
      },
      {
        path: "registry/base/ui/navigation/responsive-inspector.tsx",
        type: "registry:ui",
        target: "@ui/responsive-inspector.tsx",
      },
    ])

    const demoManifest = readManifest(
      "registry/base/examples/navigation/responsive-inspector-demo.manifest.json",
    )
    expect(demoManifest.name).toBe("responsive-inspector-demo")
    expect(demoManifest.type).toBe("registry:component")
    expect(demoManifest.meta).toEqual({ base: "base", tier: 3 })
    expect(demoManifest.registryDependencies).toContain("slider")
    expect(demoManifest.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/responsive-inspector",
    )
    expect(demoManifest.files).toEqual([
      {
        path: "registry/base/examples/navigation/responsive-inspector-demo.tsx",
        type: "registry:component",
      },
    ])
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
    expect(first).toContain("Node Details")
    expect(first).toContain("panel:true:148px")
    // Header gets right-padding clearance when close button is visible and decorative icon has aria-hidden
    expect(first).toContain("pe-12")
    expect(first).toContain('aria-hidden="true"')
    expect(first).toContain("pointer-coarse:after:-inset-2")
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

    // Panel Trigger nativeButton={false} sets role="button", tabIndex=0, aria-controls pointing to panel id, and no HTML button type/disabled
    expect(openPanelHtml).toContain(
      '<div data-slot="responsive-inspector-trigger"',
    )
    expect(openPanelHtml).toContain('role="button"')
    expect(openPanelHtml).toContain('tabindex="0"')
    expect(openPanelHtml).toContain('aria-controls="custom-inspector-aside"')
    expect(openPanelHtml).toContain('tabindex="-1"')
    expect(openPanelHtml).toContain('aria-disabled="true"')
    expect(openPanelHtml).toContain('data-disabled=""')
    // Panel Close nativeButton={false} renders accessible non-native close controls
    expect(openPanelHtml).toContain(
      '<span data-slot="responsive-inspector-close"',
    )
    // Custom render on panel Content renders <section> while preserving id and data-slot
    expect(openPanelHtml).toContain(
      '<section data-custom-panel="true" data-slot="responsive-inspector-panel"',
    )
    expect(openPanelHtml).toContain('id="custom-inspector-aside"')
    // Header omits pe-12 clearance when showCloseButton={false}
    expect(openPanelHtml).not.toContain("pe-12")
    // Invalid snapPoints ("50dvh", "50%") are filtered out, keeping valid ["148px", 0.5]
    expect(openPanelHtml).toContain(
      'data-snap-points="[&quot;148px&quot;,0.5]"',
    )

    // Closed unmounted panel omits aria-controls (zero dangling IDREF)
    const closedPanelHtml = renderToString(
      <ResponsiveInspector open={false} panelProps={{ id: "closed-aside" }}>
        <ResponsiveInspectorTrigger>Toggle</ResponsiveInspectorTrigger>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorTitle>Hidden</ResponsiveInspectorTitle>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    expect(closedPanelHtml).not.toContain("aria-controls=")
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
        edge: "left",
        swipeDirection: undefined,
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
  })

  it("renders ResponsiveInspectorDemo deterministically on SSR", () => {
    const first = renderToString(<ResponsiveInspectorDemo />)
    const second = renderToString(<ResponsiveInspectorDemo />)
    expect(first).toBe(second)
    expect(first).toContain('data-surface="panel"')
  })

  it("enforces modal exclusion of panel, discriminated dismissBehavior types, and Content initialFocus/finalFocus symmetry", () => {
    const validSurface: ResponsiveInspectorSurface = "panel"
    const validDismiss: InspectorDismissBehavior = "peek-locked"
    const validModal: ResponsiveInspectorProps["modal"] = {
      drawer: false,
      sheet: true,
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
      validContentFocusProps,
    ]).toBeDefined()

    const invalidModal: ResponsiveInspectorProps["modal"] = {
      // @ts-expect-error "panel" is excluded from ResponsiveInspector modal map
      panel: true,
    }
    expect(invalidModal).toBeDefined()
  })
})
