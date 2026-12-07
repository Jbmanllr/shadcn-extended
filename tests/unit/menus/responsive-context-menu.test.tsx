import { useState, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { ResponsiveContextMenuDemo } from "../../../registry/base/examples/menus/responsive-context-menu-demo"
import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuDescription,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuPortal,
  ResponsiveContextMenuRadioGroup,
  ResponsiveContextMenuRadioItem,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
  ResponsiveContextMenuTrigger,
  type ResponsiveContextMenuMobileTriggerProps,
  type ResponsiveContextMenuProps,
  type ResponsiveContextMenuSurface,
} from "@/components/ui/responsive-context-menu"
import {
  ResponsiveOverlayProvider,
  useResponsiveOverlay,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import type {
  InputCapability,
  ResolvedSurfaceVariant,
  ResponsiveConfig,
} from "@/lib/responsive-engine"

function resolveContextMenuViaSsr(options: {
  readonly ssrBreakpoint?: "base" | "sm" | "md"
  readonly inputCapability?: InputCapability
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly responsive?: ResponsiveContextMenuProps["responsive"]
  readonly coarseSurface?: ResponsiveContextMenuProps["coarseSurface"]
}): ResolvedSurfaceVariant<ResponsiveContextMenuSurface> {
  let observed: ResolvedSurfaceVariant<ResponsiveContextMenuSurface> | undefined

  function Probe() {
    observed =
      useResponsiveOverlay<ResponsiveContextMenuSurface>().state.resolved
    return null
  }

  renderToString(
    <ResponsiveProvider
      ssrBreakpoint={options.ssrBreakpoint ?? "md"}
      inputCapability={options.inputCapability ?? "fine"}
      defaultEdge={options.defaultEdge}
    >
      <ResponsiveContextMenu
        responsive={options.responsive}
        coarseSurface={options.coarseSurface}
      >
        <Probe />
      </ResponsiveContextMenu>
    </ResponsiveProvider>,
  )

  return observed!
}

describe("ResponsiveContextMenu Stage 1 x Stage 2 arbitration", () => {
  it('keeps "context-menu" when inputCapability is "fine"', () => {
    expect(resolveContextMenuViaSsr({ inputCapability: "fine" })).toEqual({
      surface: "context-menu",
    })
    expect(
      resolveContextMenuViaSsr({
        inputCapability: "fine",
        coarseSurface: "sheet",
      }),
    ).toEqual({ surface: "context-menu" })
  })

  it('escalates Stage 1 "context-menu" to Drawer (default) or configured coarseSurface when inputCapability is "coarse"', () => {
    expect(resolveContextMenuViaSsr({ inputCapability: "coarse" })).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })

    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: { surface: "drawer", edge: "left" },
      }),
    ).toEqual({
      surface: "drawer",
      edge: "left",
      swipeDirection: "left",
    })

    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet",
      }),
    ).toEqual({
      surface: "sheet",
      edge: "right",
    })

    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: { surface: "sheet", edge: "left" },
      }),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })

    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: "context-menu",
      }),
    ).toEqual({
      surface: "context-menu",
    })
  })

  it("never downgrades a Stage 1 Drawer or Sheet regardless of inputCapability or coarseSurface", () => {
    const stage1Drawer = resolveContextMenuViaSsr({
      ssrBreakpoint: "base",
      inputCapability: "fine",
      responsive: { base: { surface: "drawer", edge: "bottom" } },
    })
    const stage1Sheet = resolveContextMenuViaSsr({
      ssrBreakpoint: "base",
      inputCapability: "fine",
      responsive: { base: { surface: "sheet", edge: "left" } },
    })

    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: { surface: "drawer", edge: "bottom" } },
        coarseSurface: "context-menu",
      }),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: { surface: "drawer", edge: "bottom" } },
        coarseSurface: "sheet",
      }),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: { surface: "sheet", edge: "left" } },
        coarseSurface: "context-menu",
      }),
    ).toBe(stage1Sheet)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: { surface: "sheet", edge: "left" } },
        coarseSurface: "drawer",
      }),
    ).toBe(stage1Sheet)
  })
})

describe("ResponsiveContextMenu SSR", () => {
  it("renders deterministically on the server as context-menu at default ssrBreakpoint (md) with all 21 exports and CSS-first MobileTrigger", () => {
    const html = renderToString(
      <ResponsiveContextMenu>
        <ResponsiveContextMenuTrigger>
          <span>Invoice #1042</span>
          <ResponsiveContextMenuMobileTrigger />
        </ResponsiveContextMenuTrigger>
        <ResponsiveContextMenuPortal>
          <ResponsiveContextMenuContent align="start" sideOffset={4}>
            <ResponsiveContextMenuHeader>
              <ResponsiveContextMenuTitle>
                Row Actions
              </ResponsiveContextMenuTitle>
              <ResponsiveContextMenuDescription>
                Manage this invoice row.
              </ResponsiveContextMenuDescription>
            </ResponsiveContextMenuHeader>
            <ResponsiveContextMenuGroup>
              <ResponsiveContextMenuLabel>Invoice</ResponsiveContextMenuLabel>
              <ResponsiveContextMenuItem>
                Rename
                <ResponsiveContextMenuShortcut>
                  ⌘R
                </ResponsiveContextMenuShortcut>
              </ResponsiveContextMenuItem>
              <ResponsiveContextMenuCheckboxItem defaultChecked>
                Pinned
              </ResponsiveContextMenuCheckboxItem>
            </ResponsiveContextMenuGroup>
            <ResponsiveContextMenuSeparator />
            <ResponsiveContextMenuRadioGroup defaultValue="usd">
              <ResponsiveContextMenuRadioItem value="usd">
                USD
              </ResponsiveContextMenuRadioItem>
            </ResponsiveContextMenuRadioGroup>
            <ResponsiveContextMenuSub>
              <ResponsiveContextMenuSubTrigger>
                Export
              </ResponsiveContextMenuSubTrigger>
              <ResponsiveContextMenuSubContent>
                <ResponsiveContextMenuItem>PDF</ResponsiveContextMenuItem>
              </ResponsiveContextMenuSubContent>
            </ResponsiveContextMenuSub>
            <ResponsiveContextMenuFooter>
              <ResponsiveContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </ResponsiveContextMenuClose>
            </ResponsiveContextMenuFooter>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenuPortal>
      </ResponsiveContextMenu>,
    )

    expect(html).toContain('data-slot="context-menu-trigger"')
    expect(html).toContain('data-surface="context-menu"')
    expect(html).toContain("select-auto")
    expect(html).toContain('data-slot="context-menu-mobile-trigger"')
    expect(html).toContain('data-context-menu-part="mobile-trigger"')
    expect(html).toContain('aria-label="Open menu"')
    expect(html).toContain("after:min-h-11")
    expect(html).toContain("after:min-w-11")
    expect(html).not.toContain("size-11")
    expect(html).toContain("hidden")
    expect(html).toContain("any-pointer-coarse:inline-flex")
  })

  it("renders Drawer, Sheet, and Stage 2 coarse escalation deterministically via ResponsiveProvider", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "context-menu",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu responsive={responsive}>
          <ResponsiveContextMenuTrigger>
            <span>Mobile row</span>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="context-menu-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    // On adapted Drawer Surface, visibility="auto" renders visible inline-flex without hidden.
    expect(drawerHtml).not.toContain("any-pointer-coarse:inline-flex")

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveContextMenu responsive={responsive}>
          <ResponsiveContextMenuTrigger>
            <span>Tablet row</span>
            <ResponsiveContextMenuMobileTrigger visibility="coarse" />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    // Explicit visibility="coarse" keeps CSS-first coarse-only visibility even on Sheet.
    expect(sheetHtml).toContain("any-pointer-coarse:inline-flex")

    const coarseTabletHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="coarse">
        <ResponsiveContextMenu
          responsive={responsive}
          coarseSurface={{ surface: "sheet", edge: "right" }}
        >
          <ResponsiveContextMenuTrigger>
            <span>Coarse tablet row</span>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(coarseTabletHtml).toContain('data-surface="sheet"')
    expect(coarseTabletHtml).toContain('data-edge="right"')
  })

  it("renders ResponsiveContextMenuDemo deterministically on the server with coarseSurface, visibility, custom-render MobileTrigger, controlled open, disabled, and actionsRef controls", () => {
    const html = renderToString(<ResponsiveContextMenuDemo />)

    expect(html).toContain('data-slot="context-menu-trigger"')
    expect(html).toContain("select-auto")
    expect(html).toContain('data-slot="context-menu-mobile-trigger"')
    expect(html).toContain('data-context-menu-part="mobile-trigger"')
    expect(html).toContain('data-visibility="always"')
    expect(html).toContain("Invoice #2048")
    expect(html).toContain("Invoice #2049")
    expect(html).toContain("Open controlled")
    expect(html).toContain("Disable menu")
  })

  it("returns referentially stable frozen singletons across repeated renders", () => {
    const drawerFirst = resolveContextMenuViaSsr({
      inputCapability: "coarse",
      coarseSurface: "drawer",
    })
    expect(Object.isFrozen(drawerFirst)).toBe(true)
    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: "drawer",
      }),
    ).toBe(drawerFirst)

    const sheetLeftFirst = resolveContextMenuViaSsr({
      inputCapability: "coarse",
      coarseSurface: { surface: "sheet", edge: "left" },
    })
    expect(Object.isFrozen(sheetLeftFirst)).toBe(true)
    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: { surface: "sheet", edge: "left" },
      }),
    ).toBe(sheetLeftFirst)
  })

  it("sizes MobileTrigger cleanly for text children vs icon-only, reflects aria-expanded, and propagates disabled/loopFocus/render", () => {
    function LoopFocusProbe() {
      const { state } = useResponsiveMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const textTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu open loopFocus={false}>
          <LoopFocusProbe />
          <ResponsiveContextMenuTrigger onTouchStart={() => {}}>
            <ResponsiveContextMenuMobileTrigger>
              Row actions
            </ResponsiveContextMenuMobileTrigger>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Edit</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(textTriggerHtml).toContain('data-slot="context-menu-mobile-trigger"')
    expect(textTriggerHtml).toContain('data-context-menu-part="mobile-trigger"')
    expect(textTriggerHtml).toContain("after:min-h-11")
    expect(textTriggerHtml).toContain("after:min-w-11")
    expect(textTriggerHtml).not.toContain("size-11")
    expect(textTriggerHtml).toContain('aria-expanded="true"')
    expect(textTriggerHtml).not.toContain('aria-label="Open menu"')
    expect(textTriggerHtml).toContain('data-loop-focus="false"')

    const disabledDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu disabled open>
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger />
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Edit</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(disabledDrawerHtml).toContain('disabled=""')
    expect(disabledDrawerHtml).toContain('aria-expanded="false"')

    const sheetContext: ResponsiveOverlayContextValue<"sheet"> = {
      state: {
        resolved: { surface: "sheet", edge: "right" },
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

    const adaptedPartsHtml = renderToString(
      <ResponsiveOverlayProvider value={sheetContext}>
        <ResponsiveContextMenuCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </ResponsiveContextMenuCheckboxItem>
        <ResponsiveContextMenuRadioGroup defaultValue="usd">
          <ResponsiveContextMenuRadioItem render={<div />} value="usd">
            Custom Radio
          </ResponsiveContextMenuRadioItem>
        </ResponsiveContextMenuRadioGroup>
        <ResponsiveContextMenuSub disabled loopFocus={false}>
          <ResponsiveContextMenuSubTrigger render={<div />}>
            Disabled Sub
          </ResponsiveContextMenuSubTrigger>
          <ResponsiveContextMenuSubContent>
            <ResponsiveContextMenuItem>Nested</ResponsiveContextMenuItem>
          </ResponsiveContextMenuSubContent>
        </ResponsiveContextMenuSub>
      </ResponsiveOverlayProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(adaptedPartsHtml).toMatch(
      /<div[^>]*data-slot="action-sheet-sub-trigger"[^>]*aria-disabled="true"/,
    )

    const nativeContext: ResponsiveOverlayContextValue<"context-menu"> = {
      ...sheetContext,
      state: {
        ...sheetContext.state,
        resolved: { surface: "context-menu" },
        surface: "context-menu",
      },
    }

    const closeHtml = renderToString(
      <ResponsiveOverlayProvider value={nativeContext}>
        <ResponsiveContextMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </ResponsiveContextMenuClose>
      </ResponsiveOverlayProvider>,
    )

    // Close renders null inside native role="menu" on "context-menu"
    expect(closeHtml).toBe("")
  })

  it("enforces MobileTrigger custom-render ARIA/button parity and idle lazy fallback defaults on context-menu", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <ResponsiveContextMenu
          responsive={{ base: "drawer", md: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              render={<button form="row-form" />}
            >
              Native custom
            </ResponsiveContextMenuMobileTrigger>
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              render={<div />}
            >
              Non-native custom
            </ResponsiveContextMenuMobileTrigger>
            <ResponsiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled non-native
            </ResponsiveContextMenuMobileTrigger>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuPortal>
            <ResponsiveContextMenuContent>
              <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
            </ResponsiveContextMenuContent>
          </ResponsiveContextMenuPortal>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(html).toMatch(/<button[^>]*form="row-form"[^>]*type="button"/)
    expect(html).toMatch(/<div[^>]*role="button"[^>]*tabindex="0"/)
    expect(html).toMatch(
      /<div[^>]*role="button"[^>]*tabindex="-1"[^>]*aria-disabled="true"/,
    )
    expect(html).toContain('data-disabled=""')
    expect(html).not.toContain('data-slot="drawer-popup"')
    expect(html).not.toContain('data-slot="action-sheet-list"')
  })

  it("neutralizes Base UI -webkit-touch-callout:none with inline -webkit-touch-callout:default on native Trigger for both object and function styles", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="fine">
        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <ResponsiveContextMenuTrigger
            data-testid="default-style-trigger"
            style={{ opacity: 0.95 }}
          >
            <span>Object style target</span>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuTrigger
            data-testid="fn-style-trigger"
            style={(state) => ({ opacity: state.open ? 0.5 : 1 })}
          >
            <span>Function style target</span>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    const objectStyleTag =
      /<div [^>]*data-testid="default-style-trigger"[^>]*>/.exec(html)?.[0] ??
      ""
    expect(objectStyleTag).toContain("-webkit-touch-callout:default")
    expect(objectStyleTag).toContain("opacity:0.95")

    const fnStyleTag =
      /<div [^>]*data-testid="fn-style-trigger"[^>]*>/.exec(html)?.[0] ?? ""
    expect(fnStyleTag).toContain("-webkit-touch-callout:default")
    expect(fnStyleTag).toContain("opacity:1")
  })

  it("preserves stock Button sizing without unconditional min-h-11 on MobileTrigger, stamps data-slot and coarse 44x44px hit targets on both default and custom render branches, and dispatches Portal via openSource", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu open>
          <ResponsiveContextMenuTrigger>
            <ResponsiveContextMenuMobileTrigger data-testid="icon-btn" />
            <ResponsiveContextMenuMobileTrigger data-testid="text-btn">
              More
            </ResponsiveContextMenuMobileTrigger>
            <ResponsiveContextMenuMobileTrigger
              data-testid="custom-btn"
              render={<button className="h-7 px-2" />}
            >
              Tiny
            </ResponsiveContextMenuMobileTrigger>
            <ResponsiveContextMenuMobileTrigger
              data-testid="custom-fn-btn"
              render={(props, state) => (
                <button
                  {...props}
                  data-state-open={String(state.open)}
                  className="h-7 px-2"
                />
              )}
            >
              Fn Tiny
            </ResponsiveContextMenuMobileTrigger>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuPortal>
            <span data-testid="adapted-portal-child">Portaled</span>
          </ResponsiveContextMenuPortal>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    const iconTag =
      /<button [^>]*data-testid="icon-btn"[^>]*>/.exec(html)?.[0] ?? ""
    expect(iconTag).toContain('data-slot="context-menu-mobile-trigger"')
    expect(iconTag).toContain("any-pointer-coarse:min-h-11")
    expect(iconTag).toContain("any-pointer-coarse:min-w-11")
    expect(iconTag).toContain("after:min-h-11")
    expect(iconTag).toContain("after:min-w-11")
    expect(iconTag).not.toMatch(/(?:^|[\s"])(?:size-11|min-h-11)(?=$|[\s"])/)

    const textTag =
      /<button [^>]*data-testid="text-btn"[^>]*>/.exec(html)?.[0] ?? ""
    expect(textTag).toContain('data-slot="context-menu-mobile-trigger"')
    expect(textTag).toContain("any-pointer-coarse:min-h-11")
    expect(textTag).toContain("any-pointer-coarse:min-w-11")
    expect(textTag).toContain("after:min-h-11")
    expect(textTag).toContain("after:min-w-11")
    expect(textTag).not.toMatch(/(?:^|[\s"])(?:size-11|min-h-11)(?=$|[\s"])/)

    const customTag =
      /<button [^>]*data-testid="custom-btn"[^>]*>/.exec(html)?.[0] ?? ""
    expect(customTag).toContain('data-slot="context-menu-mobile-trigger"')
    expect(customTag).toContain("h-7 px-2")
    expect(customTag).toContain("any-pointer-coarse:min-h-11")
    expect(customTag).toContain("any-pointer-coarse:min-w-11")
    expect(customTag).toContain("after:min-h-11")
    expect(customTag).toContain("after:min-w-11")
    expect(customTag).not.toMatch(/(?:^|[\s"])(?:size-11|min-h-11)(?=$|[\s"])/)

    const customFnTag =
      /<button [^>]*data-testid="custom-fn-btn"[^>]*>/.exec(html)?.[0] ?? ""
    expect(customFnTag).toContain('data-slot="context-menu-mobile-trigger"')
    expect(customFnTag).toContain('data-state-open="true"')
    expect(html).toContain('data-testid="adapted-portal-child"')

    // Controlled open on native "context-menu" starts with openSource="adapted-context-menu",
    // so Portal passes children through without mounting ContextMenuPortal.
    const fallbackPortalHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <ResponsiveContextMenu open>
          <ResponsiveContextMenuPortal>
            <span data-testid="fallback-portal-child">Fallback</span>
          </ResponsiveContextMenuPortal>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )
    expect(fallbackPortalHtml).toContain('data-testid="fallback-portal-child"')
  })

  it("keeps actions and meta referentially stable across open toggles for both primary and fallback contexts and threads isOpenControlled", () => {
    interface CapturedSnapshot {
      readonly open: boolean
      readonly actions: unknown
      readonly meta: unknown
      readonly fallbackOpen: boolean
      readonly fallbackActions: unknown
      readonly fallbackMeta: unknown
    }

    type ProviderElement = ReactElement<{
      readonly value?: Record<string, unknown>
      readonly overlayContextValue?: ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
      readonly children?: ProviderElement
    }>

    function unwrapProviders(element: ProviderElement): CapturedSnapshot {
      // ConfigContext -> InternalActionsContext -> OpenSourceContext -> InternalStateContext -> ResponsiveAdaptedMenuRoot
      const internalStateEl =
        element.props.children!.props.children!.props.children!
      const internalState = internalStateEl.props.value as {
        readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<ResponsiveContextMenuSurface>
      }
      const adaptedRootEl = internalStateEl.props.children!
      const primary = adaptedRootEl.props.overlayContextValue!
      const fallback = internalState.fallbackOverlayContextValue
      return {
        open: primary.state.open,
        actions: primary.actions,
        meta: primary.meta,
        fallbackOpen: fallback.state.open,
        fallbackActions: fallback.actions,
        fallbackMeta: fallback.meta,
      }
    }

    const snapshots: CapturedSnapshot[] = []
    function ToggleHarness() {
      const [open, setOpen] = useState(false)
      const rendered = ResponsiveContextMenu({
        open,
        responsive: { base: "drawer", md: "context-menu" },
      }) as ProviderElement
      snapshots.push(unwrapProviders(rendered))
      if (!open) {
        setOpen(true)
      }
      return rendered
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <ToggleHarness />
      </ResponsiveProvider>,
    )

    const closed = snapshots.find((s) => !s.open)
    const opened = snapshots.find((s) => s.open && s.fallbackOpen)
    expect(closed).toBeDefined()
    expect(opened).toBeDefined()
    expect(opened!.actions).toBe(closed!.actions)
    expect(opened!.meta).toBe(closed!.meta)
    expect(opened!.fallbackActions).toBe(closed!.fallbackActions)
    expect(opened!.fallbackMeta).toBe(closed!.fallbackMeta)

    function ControlledProbe() {
      return (
        <output
          data-controlled={String(useResponsiveMenu().state.isOpenControlled)}
        />
      )
    }

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveContextMenu open>
            <ControlledProbe />
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="true"')

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveContextMenu>
            <ControlledProbe />
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="false"')
  })

  it("keeps custom function-form MobileTrigger render wrapper referentially stable across re-renders when state is unchanged", () => {
    const capturedRenderFns: unknown[] = []
    const stableRender: NonNullable<
      ResponsiveContextMenuMobileTriggerProps["render"]
    > = (props, state) => (
      <button {...props} data-open-state={String(state.open)} />
    )

    function RerenderProbe() {
      const [tick, setTick] = useState(0)
      const rendered = ResponsiveContextMenuMobileTrigger({
        visibility: "always",
        render: stableRender,
        children: `Open ${tick}`,
      }) as ReactElement<{ readonly render?: unknown }>
      capturedRenderFns.push(rendered.props.render)
      if (tick === 0) {
        setTick(1)
      }
      return rendered
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu>
          <RerenderProbe />
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(capturedRenderFns).toHaveLength(2)
    expect(typeof capturedRenderFns[0]).toBe("function")
    expect(capturedRenderFns[1]).toBe(capturedRenderFns[0])
  })

  it("emits a dev contract warning when orientation='horizontal' is used on adapted or active fallback Action Sheet surfaces, but not on native context-menu or vertical orientation", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      // Native closed/idle context-menu with orientation="horizontal" -> zero warnings
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
          <ResponsiveContextMenu orientation="horizontal">
            <ResponsiveContextMenuTrigger>Native</ResponsiveContextMenuTrigger>
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).not.toHaveBeenCalled()

      // Adapted Drawer with orientation="vertical" -> zero warnings
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveContextMenu orientation="vertical">
            <ResponsiveContextMenuTrigger>Drawer</ResponsiveContextMenuTrigger>
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).not.toHaveBeenCalled()

      // Adapted Drawer with orientation="horizontal" -> warns once
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveContextMenu orientation="horizontal">
            <ResponsiveContextMenuTrigger>Drawer</ResponsiveContextMenuTrigger>
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(String(warnSpy.mock.calls[0]?.[0])).toContain(
        'orientation="horizontal"',
      )

      // Deduplicated on repeated render of same surface
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveContextMenu orientation="horizontal">
            <ResponsiveContextMenuTrigger>Drawer</ResponsiveContextMenuTrigger>
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(1)

      // Active fallback Action Sheet on desktop ("context-menu" + controlled open) with orientation="horizontal" -> warns once
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
          <ResponsiveContextMenu open orientation="horizontal">
            <ResponsiveContextMenuTrigger>
              Fallback
            </ResponsiveContextMenuTrigger>
          </ResponsiveContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).toHaveBeenCalledTimes(2)
      expect(String(warnSpy.mock.calls[1]?.[0])).toContain(
        'orientation="horizontal"',
      )
    } finally {
      warnSpy.mockRestore()
    }
  })
})
