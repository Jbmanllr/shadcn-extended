import { useState, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SysthemeContextMenuDemo } from "../../../registry/shadcn/examples/menus/systheme-context-menu-demo"
import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  SysthemeContextMenu,
  SysthemeContextMenuCheckboxItem,
  SysthemeContextMenuClose,
  SysthemeContextMenuContent,
  SysthemeContextMenuDescription,
  SysthemeContextMenuFooter,
  SysthemeContextMenuGroup,
  SysthemeContextMenuHeader,
  SysthemeContextMenuItem,
  SysthemeContextMenuLabel,
  SysthemeContextMenuMobileTrigger,
  SysthemeContextMenuPortal,
  SysthemeContextMenuRadioGroup,
  SysthemeContextMenuRadioItem,
  SysthemeContextMenuSeparator,
  SysthemeContextMenuShortcut,
  SysthemeContextMenuSub,
  SysthemeContextMenuSubContent,
  SysthemeContextMenuSubTrigger,
  SysthemeContextMenuTitle,
  SysthemeContextMenuTrigger,
  type SysthemeContextMenuMobileTriggerProps,
  type SysthemeContextMenuProps,
  type SysthemeContextMenuSurface,
} from "@/components/ui/systheme-context-menu"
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
  readonly responsive?: SysthemeContextMenuProps["responsive"]
  readonly coarseSurface?: SysthemeContextMenuProps["coarseSurface"]
}): ResolvedSurfaceVariant<SysthemeContextMenuSurface> {
  let observed: ResolvedSurfaceVariant<SysthemeContextMenuSurface> | undefined

  function Probe() {
    observed = useResponsiveOverlay<SysthemeContextMenuSurface>().state.resolved
    return null
  }

  renderToString(
    <ResponsiveProvider
      ssrBreakpoint={options.ssrBreakpoint ?? "md"}
      inputCapability={options.inputCapability ?? "fine"}
      defaultEdge={options.defaultEdge}
    >
      <SysthemeContextMenu
        responsive={options.responsive}
        coarseSurface={options.coarseSurface}
      >
        <Probe />
      </SysthemeContextMenu>
    </ResponsiveProvider>,
  )

  return observed!
}

describe("SysthemeContextMenu Stage 1 x Stage 2 arbitration", () => {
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
        coarseSurface: "drawer-left",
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
        coarseSurface: "sheet-left",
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

  it("falls back to Default Fallback Surface (drawer) with a dev warning when coarseSurface is malformed", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      expect(
        resolveContextMenuViaSsr({
          inputCapability: "coarse",
          coarseSurface: "sheet-context-invalid" as unknown as "sheet",
        }),
      ).toEqual({
        surface: "drawer",
        edge: "bottom",
        swipeDirection: "down",
      })
      expect(warnSpy).toHaveBeenCalledTimes(1)
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("never downgrades a Stage 1 Drawer or Sheet regardless of inputCapability or coarseSurface", () => {
    const stage1Drawer = resolveContextMenuViaSsr({
      ssrBreakpoint: "base",
      inputCapability: "fine",
      responsive: { base: "drawer-bottom" },
    })
    const stage1Sheet = resolveContextMenuViaSsr({
      ssrBreakpoint: "base",
      inputCapability: "fine",
      responsive: { base: "sheet-left" },
    })

    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: "drawer-bottom" },
        coarseSurface: "context-menu",
      }),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: "drawer-bottom" },
        coarseSurface: "sheet",
      }),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: "sheet-left" },
        coarseSurface: "context-menu",
      }),
    ).toBe(stage1Sheet)
    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "coarse",
        responsive: { base: "sheet-left" },
        coarseSurface: "drawer",
      }),
    ).toBe(stage1Sheet)
  })
})

describe("SysthemeContextMenu SSR", () => {
  it("renders deterministically on the server as context-menu at default ssrBreakpoint (md) with all 21 exports and CSS-first MobileTrigger", () => {
    const html = renderToString(
      <SysthemeContextMenu>
        <SysthemeContextMenuTrigger>
          <span>Invoice #1042</span>
          <SysthemeContextMenuMobileTrigger />
        </SysthemeContextMenuTrigger>
        <SysthemeContextMenuPortal>
          <SysthemeContextMenuContent align="start" sideOffset={4}>
            <SysthemeContextMenuHeader>
              <SysthemeContextMenuTitle>Row Actions</SysthemeContextMenuTitle>
              <SysthemeContextMenuDescription>
                Manage this invoice row.
              </SysthemeContextMenuDescription>
            </SysthemeContextMenuHeader>
            <SysthemeContextMenuGroup>
              <SysthemeContextMenuLabel>Invoice</SysthemeContextMenuLabel>
              <SysthemeContextMenuItem>
                Rename
                <SysthemeContextMenuShortcut>⌘R</SysthemeContextMenuShortcut>
              </SysthemeContextMenuItem>
              <SysthemeContextMenuCheckboxItem defaultChecked>
                Pinned
              </SysthemeContextMenuCheckboxItem>
            </SysthemeContextMenuGroup>
            <SysthemeContextMenuSeparator />
            <SysthemeContextMenuRadioGroup defaultValue="usd">
              <SysthemeContextMenuRadioItem value="usd">
                USD
              </SysthemeContextMenuRadioItem>
            </SysthemeContextMenuRadioGroup>
            <SysthemeContextMenuSub>
              <SysthemeContextMenuSubTrigger>
                Export
              </SysthemeContextMenuSubTrigger>
              <SysthemeContextMenuSubContent>
                <SysthemeContextMenuItem>PDF</SysthemeContextMenuItem>
              </SysthemeContextMenuSubContent>
            </SysthemeContextMenuSub>
            <SysthemeContextMenuFooter>
              <SysthemeContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </SysthemeContextMenuClose>
            </SysthemeContextMenuFooter>
          </SysthemeContextMenuContent>
        </SysthemeContextMenuPortal>
      </SysthemeContextMenu>,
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
      sm: "sheet-left",
      lg: "context-menu",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <SysthemeContextMenu responsive={responsive}>
          <SysthemeContextMenuTrigger>
            <span>Mobile row</span>
            <SysthemeContextMenuMobileTrigger />
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="context-menu-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    // On adapted Drawer Surface, visibility="auto" renders visible inline-flex without hidden.
    expect(drawerHtml).not.toContain("any-pointer-coarse:inline-flex")

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <SysthemeContextMenu responsive={responsive}>
          <SysthemeContextMenuTrigger>
            <span>Tablet row</span>
            <SysthemeContextMenuMobileTrigger visibility="coarse" />
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    // Explicit visibility="coarse" keeps CSS-first coarse-only visibility even on Sheet.
    expect(sheetHtml).toContain("any-pointer-coarse:inline-flex")

    const coarseTabletHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="coarse">
        <SysthemeContextMenu
          responsive={responsive}
          coarseSurface="sheet-right"
        >
          <SysthemeContextMenuTrigger>
            <span>Coarse tablet row</span>
            <SysthemeContextMenuMobileTrigger />
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    expect(coarseTabletHtml).toContain('data-surface="sheet"')
    expect(coarseTabletHtml).toContain('data-edge="right"')
  })

  it("renders SysthemeContextMenuDemo deterministically on the server with coarseSurface, visibility, custom-render MobileTrigger, controlled open, disabled, and actionsRef controls", () => {
    const html = renderToString(<SysthemeContextMenuDemo />)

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
      coarseSurface: "sheet-left",
    })
    expect(Object.isFrozen(sheetLeftFirst)).toBe(true)
    expect(
      resolveContextMenuViaSsr({
        inputCapability: "coarse",
        coarseSurface: "sheet-left",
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
        <SysthemeContextMenu open loopFocus={false}>
          <LoopFocusProbe />
          <SysthemeContextMenuTrigger onTouchStart={() => {}}>
            <SysthemeContextMenuMobileTrigger>
              Row actions
            </SysthemeContextMenuMobileTrigger>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Edit</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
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
        <SysthemeContextMenu disabled open>
          <SysthemeContextMenuTrigger>
            <SysthemeContextMenuMobileTrigger />
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Edit</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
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
        <SysthemeContextMenuCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </SysthemeContextMenuCheckboxItem>
        <SysthemeContextMenuRadioGroup defaultValue="usd">
          <SysthemeContextMenuRadioItem render={<div />} value="usd">
            Custom Radio
          </SysthemeContextMenuRadioItem>
        </SysthemeContextMenuRadioGroup>
        <SysthemeContextMenuSub disabled loopFocus={false}>
          <SysthemeContextMenuSubTrigger render={<div />}>
            Disabled Sub
          </SysthemeContextMenuSubTrigger>
          <SysthemeContextMenuSubContent>
            <SysthemeContextMenuItem>Nested</SysthemeContextMenuItem>
          </SysthemeContextMenuSubContent>
        </SysthemeContextMenuSub>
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
        <SysthemeContextMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </SysthemeContextMenuClose>
      </ResponsiveOverlayProvider>,
    )

    // Close renders null inside native role="menu" on "context-menu"
    expect(closeHtml).toBe("")
  })

  it("enforces MobileTrigger custom-render ARIA/button parity and idle lazy fallback defaults on context-menu", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <SysthemeContextMenu
          responsive={{ base: "drawer", md: "context-menu" }}
        >
          <SysthemeContextMenuTrigger>
            <SysthemeContextMenuMobileTrigger
              visibility="always"
              render={<button form="row-form" />}
            >
              Native custom
            </SysthemeContextMenuMobileTrigger>
            <SysthemeContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              render={<div />}
            >
              Non-native custom
            </SysthemeContextMenuMobileTrigger>
            <SysthemeContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled non-native
            </SysthemeContextMenuMobileTrigger>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuPortal>
            <SysthemeContextMenuContent>
              <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
            </SysthemeContextMenuContent>
          </SysthemeContextMenuPortal>
        </SysthemeContextMenu>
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
        <SysthemeContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <SysthemeContextMenuTrigger
            data-testid="default-style-trigger"
            style={{ opacity: 0.95 }}
          >
            <span>Object style target</span>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuTrigger
            data-testid="fn-style-trigger"
            style={(state) => ({ opacity: state.open ? 0.5 : 1 })}
          >
            <span>Function style target</span>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuContent>
            <SysthemeContextMenuItem>Rename</SysthemeContextMenuItem>
          </SysthemeContextMenuContent>
        </SysthemeContextMenu>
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
        <SysthemeContextMenu open>
          <SysthemeContextMenuTrigger>
            <SysthemeContextMenuMobileTrigger data-testid="icon-btn" />
            <SysthemeContextMenuMobileTrigger data-testid="text-btn">
              More
            </SysthemeContextMenuMobileTrigger>
            <SysthemeContextMenuMobileTrigger
              data-testid="custom-btn"
              render={<button className="h-7 px-2" />}
            >
              Tiny
            </SysthemeContextMenuMobileTrigger>
            <SysthemeContextMenuMobileTrigger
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
            </SysthemeContextMenuMobileTrigger>
          </SysthemeContextMenuTrigger>
          <SysthemeContextMenuPortal>
            <span data-testid="adapted-portal-child">Portaled</span>
          </SysthemeContextMenuPortal>
        </SysthemeContextMenu>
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
        <SysthemeContextMenu open>
          <SysthemeContextMenuPortal>
            <span data-testid="fallback-portal-child">Fallback</span>
          </SysthemeContextMenuPortal>
        </SysthemeContextMenu>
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
      readonly overlayContextValue?: ResponsiveOverlayContextValue<SysthemeContextMenuSurface>
      readonly children?: ProviderElement
    }>

    function unwrapProviders(element: ProviderElement): CapturedSnapshot {
      // ConfigContext -> InternalActionsContext -> OpenSourceContext -> InternalStateContext -> ResponsiveAdaptedMenuRoot
      const internalStateEl =
        element.props.children!.props.children!.props.children!
      const internalState = internalStateEl.props.value as {
        readonly fallbackOverlayContextValue: ResponsiveOverlayContextValue<SysthemeContextMenuSurface>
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
      const rendered = SysthemeContextMenu({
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
          <SysthemeContextMenu open>
            <ControlledProbe />
          </SysthemeContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="true"')

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeContextMenu>
            <ControlledProbe />
          </SysthemeContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="false"')
  })

  it("keeps custom function-form MobileTrigger render wrapper referentially stable across re-renders when state is unchanged", () => {
    const capturedRenderFns: unknown[] = []
    const stableRender: NonNullable<
      SysthemeContextMenuMobileTriggerProps["render"]
    > = (props, state) => (
      <button {...props} data-open-state={String(state.open)} />
    )

    function RerenderProbe() {
      const [tick, setTick] = useState(0)
      const rendered = SysthemeContextMenuMobileTrigger({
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
        <SysthemeContextMenu>
          <RerenderProbe />
        </SysthemeContextMenu>
      </ResponsiveProvider>,
    )

    expect(capturedRenderFns).toHaveLength(2)
    expect(typeof capturedRenderFns[0]).toBe("function")
    expect(capturedRenderFns[1]).toBe(capturedRenderFns[0])
  })

  it("does not emit render-time dev warnings during SSR when orientation='horizontal' is passed (deferred to client effect)", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    try {
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <SysthemeContextMenu orientation="horizontal">
            <SysthemeContextMenuTrigger>Drawer</SysthemeContextMenuTrigger>
          </SysthemeContextMenu>
        </ResponsiveProvider>,
      )
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
          <SysthemeContextMenu open orientation="horizontal">
            <SysthemeContextMenuTrigger>Fallback</SysthemeContextMenuTrigger>
          </SysthemeContextMenu>
        </ResponsiveProvider>,
      )
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      warnSpy.mockRestore()
    }
  })

  it("stops touch-originated contextmenu propagation on native ContextMenuTrigger without calling preventDefault so Base UI's document listener preserves native touch callouts", () => {
    const captureNativeTriggerOnContextMenu = (options: {
      readonly disabled?: boolean
      readonly onContextMenu?: (event: unknown) => void
    }) => {
      let capturedOnContextMenu: ((event: unknown) => void) | undefined
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
          <SysthemeContextMenu
            responsive={{ base: "context-menu" }}
            disabled={options.disabled}
          >
            <SysthemeContextMenuTrigger
              onContextMenu={options.onContextMenu}
              render={(props) => {
                capturedOnContextMenu = props.onContextMenu as
                  ((event: unknown) => void) | undefined
                return <div {...props}>Target</div>
              }}
            />
          </SysthemeContextMenu>
        </ResponsiveProvider>,
      )
      expect(typeof capturedOnContextMenu).toBe("function")
      return capturedOnContextMenu!
    }

    const createTouchEvent = (options: {
      readonly pointerType?: "touch" | "mouse"
      readonly sameDocumentRoot?: boolean
    }) => {
      const fakeDocument = {} as Document
      const fakeRootContainer = options.sameDocumentRoot
        ? fakeDocument
        : ({ ownerDocument: fakeDocument } as unknown as EventTarget)
      let defaultPrevented = false
      const stopPropagation = vi.fn()
      const stopImmediatePropagation = vi.fn()
      const preventDefault = vi.fn(() => {
        defaultPrevented = true
      })
      const nativeEvent = {
        type: "contextmenu",
        pointerType: options.pointerType ?? "touch",
        button: options.pointerType === "mouse" ? 2 : 0,
        currentTarget: fakeRootContainer,
        get defaultPrevented() {
          return defaultPrevented
        },
        preventDefault,
        stopPropagation,
        stopImmediatePropagation,
      }
      const syntheticEvent = {
        nativeEvent,
        currentTarget: { ownerDocument: fakeDocument },
        clientX: 12,
        clientY: 24,
        get defaultPrevented() {
          return defaultPrevented
        },
        preventDefault,
        stopPropagation: vi.fn(),
        isPropagationStopped: () => false,
      }
      return {
        syntheticEvent,
        nativeEvent,
        stopPropagation,
        stopImmediatePropagation,
        preventDefault,
      }
    }

    // Enabled native trigger + touch contextmenu: runs consumer handler, suppresses Base UI
    // trigger handler AND stops native bubble before document listener without preventDefault.
    const consumerHandler = vi.fn()
    const onContextMenu = captureNativeTriggerOnContextMenu({
      onContextMenu: consumerHandler,
    })
    const touchAttempt = createTouchEvent({ pointerType: "touch" })
    onContextMenu(touchAttempt.syntheticEvent)
    expect(consumerHandler).toHaveBeenCalledTimes(1)
    expect(touchAttempt.syntheticEvent.defaultPrevented).toBe(false)
    expect(touchAttempt.preventDefault).not.toHaveBeenCalled()
    expect(touchAttempt.stopPropagation).toHaveBeenCalledTimes(1)
    expect(touchAttempt.stopImmediatePropagation).not.toHaveBeenCalled()

    // Full-document hydration root (nativeEvent.currentTarget === ownerDocument): also stops
    // immediate propagation so Base UI's document listener registered after React cannot preventDefault.
    const docRootAttempt = createTouchEvent({
      pointerType: "touch",
      sameDocumentRoot: true,
    })
    onContextMenu(docRootAttempt.syntheticEvent)
    expect(docRootAttempt.syntheticEvent.defaultPrevented).toBe(false)
    expect(docRootAttempt.stopPropagation).toHaveBeenCalledTimes(1)
    expect(docRootAttempt.stopImmediatePropagation).toHaveBeenCalledTimes(1)

    // Disabled native trigger: Base UI document listener already ignores disabled triggers,
    // so touch contextmenu does not unnecessarily stop propagation or call preventDefault.
    const disabledOnContextMenu = captureNativeTriggerOnContextMenu({
      disabled: true,
    })
    const disabledAttempt = createTouchEvent({ pointerType: "touch" })
    disabledOnContextMenu(disabledAttempt.syntheticEvent)
    expect(disabledAttempt.syntheticEvent.defaultPrevented).toBe(false)
    expect(disabledAttempt.stopPropagation).not.toHaveBeenCalled()

    // Fine-pointer right-click still delegates to Base UI (calls preventDefault).
    vi.stubGlobal("document", { addEventListener: vi.fn() })
    try {
      const mouseAttempt = createTouchEvent({ pointerType: "mouse" })
      onContextMenu(mouseAttempt.syntheticEvent)
      expect(mouseAttempt.syntheticEvent.defaultPrevented).toBe(true)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
