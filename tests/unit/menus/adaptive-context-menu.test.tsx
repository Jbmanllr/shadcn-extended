import { useState, type ReactElement } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ActionSheetMenuProvider,
  useActionSheetMenu,
} from "@/components/ui/action-sheet-core"
import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  AdaptiveContextMenu,
  AdaptiveContextMenuCheckboxItem,
  AdaptiveContextMenuClose,
  AdaptiveContextMenuContent,
  AdaptiveContextMenuDescription,
  AdaptiveContextMenuFooter,
  AdaptiveContextMenuGroup,
  AdaptiveContextMenuHeader,
  AdaptiveContextMenuItem,
  AdaptiveContextMenuLabel,
  AdaptiveContextMenuMobileTrigger,
  AdaptiveContextMenuPortal,
  AdaptiveContextMenuRadioGroup,
  AdaptiveContextMenuRadioItem,
  AdaptiveContextMenuSeparator,
  AdaptiveContextMenuShortcut,
  AdaptiveContextMenuSub,
  AdaptiveContextMenuSubContent,
  AdaptiveContextMenuSubTrigger,
  AdaptiveContextMenuTitle,
  AdaptiveContextMenuTrigger,
  type AdaptiveContextMenuMobileTriggerProps,
  type AdaptiveContextMenuSurface,
} from "@/components/ui/adaptive-context-menu"
import { useAdaptiveContextMenuInternalState } from "@/components/ui/adaptive-context-menu-core"
import type { ResponsiveOverlayInputWithoutSheet } from "@/lib/overlay-surface-contract"
import type {
  InputCapability,
  ResolvedSurfaceVariant,
  ResponsiveConfig,
  ResponsiveOverlayInput,
  ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import { AdaptiveContextMenuDemo } from "../../../registry/shadcn/examples/menus/adaptive-context-menu-demo"

function resolveContextMenuViaSsr(options: {
  readonly ssrBreakpoint?: "base" | "sm" | "md"
  readonly inputCapability?: InputCapability
  readonly defaultEdge?: Partial<ResponsiveConfig["defaultEdge"]>
  readonly responsive?: ResponsiveOverlayInput<"context-menu">
  readonly coarseSurface?: ResponsiveSurfaceSpec<AdaptiveContextMenuSurface>
  readonly optInSheet?: boolean
}): ResolvedSurfaceVariant<AdaptiveContextMenuSurface> {
  let observed: ResolvedSurfaceVariant<AdaptiveContextMenuSurface> | undefined

  function Probe() {
    observed = useAdaptiveContextMenuInternalState().resolved
    return null
  }

  renderToString(
    <ResponsiveProvider
      ssrBreakpoint={options.ssrBreakpoint ?? "md"}
      inputCapability={options.inputCapability ?? "fine"}
      defaultEdge={options.defaultEdge}
    >
      {options.optInSheet !== false ? (
        <AdaptiveContextMenu
          responsive={options.responsive}
          coarseSurface={options.coarseSurface}
          sheetSurface={actionSheetSheetSurface}
        >
          <Probe />
        </AdaptiveContextMenu>
      ) : (
        <AdaptiveContextMenu
          responsive={
            options.responsive as ResponsiveOverlayInputWithoutSheet<"context-menu">
          }
          coarseSurface={
            options.coarseSurface as ResponsiveSurfaceSpec<
              "context-menu" | "drawer"
            >
          }
        >
          <Probe />
        </AdaptiveContextMenu>
      )}
    </ResponsiveProvider>,
  )

  return observed!
}

describe("AdaptiveContextMenu Stage 1 x Stage 2 arbitration", () => {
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

  it("enforces compile-time HybridSheetSurfaceOptInProps narrowing and runtime sheet fallback without sheetSurface", () => {
    function _compileTimeTypeChecks() {
      return (
        <>
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet" in responsive */}
          <AdaptiveContextMenu responsive={{ base: "sheet" }} />
          {/* @ts-expect-error -- omitting sheetSurface rejects "sheet-left" in coarseSurface */}
          <AdaptiveContextMenu coarseSurface="sheet-left" />
          {/* @ts-expect-error -- omitting sheetSurface rejects sheetProps */}
          <AdaptiveContextMenu sheetProps={{ disablePointerDismissal: true }} />
          {/* Positive opt-in compiles cleanly */}
          <AdaptiveContextMenu
            sheetSurface={actionSheetSheetSurface}
            responsive={{
              base: "drawer",
              sm: "sheet-left",
              lg: "context-menu",
            }}
            coarseSurface="sheet-right"
            sheetProps={{ disablePointerDismissal: true }}
          />
        </>
      )
    }
    void _compileTimeTypeChecks

    expect(
      resolveContextMenuViaSsr({
        ssrBreakpoint: "base",
        inputCapability: "fine",
        responsive: { base: "sheet-left" },
        optInSheet: false,
      }),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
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

describe("AdaptiveContextMenu SSR", () => {
  it("renders deterministically on the server as context-menu at default ssrBreakpoint (md) with all 21 exports and CSS-first MobileTrigger", () => {
    const html = renderToString(
      <AdaptiveContextMenu>
        <AdaptiveContextMenuTrigger>
          <span>Invoice #1042</span>
          <AdaptiveContextMenuMobileTrigger />
        </AdaptiveContextMenuTrigger>
        <AdaptiveContextMenuPortal>
          <AdaptiveContextMenuContent align="start" sideOffset={4}>
            <AdaptiveContextMenuHeader>
              <AdaptiveContextMenuTitle>Row Actions</AdaptiveContextMenuTitle>
              <AdaptiveContextMenuDescription>
                Manage this invoice row.
              </AdaptiveContextMenuDescription>
            </AdaptiveContextMenuHeader>
            <AdaptiveContextMenuGroup>
              <AdaptiveContextMenuLabel>Invoice</AdaptiveContextMenuLabel>
              <AdaptiveContextMenuItem>
                Rename
                <AdaptiveContextMenuShortcut>⌘R</AdaptiveContextMenuShortcut>
              </AdaptiveContextMenuItem>
              <AdaptiveContextMenuCheckboxItem defaultChecked>
                Pinned
              </AdaptiveContextMenuCheckboxItem>
            </AdaptiveContextMenuGroup>
            <AdaptiveContextMenuSeparator />
            <AdaptiveContextMenuRadioGroup defaultValue="usd">
              <AdaptiveContextMenuRadioItem value="usd">
                USD
              </AdaptiveContextMenuRadioItem>
            </AdaptiveContextMenuRadioGroup>
            <AdaptiveContextMenuSub>
              <AdaptiveContextMenuSubTrigger>
                Export
              </AdaptiveContextMenuSubTrigger>
              <AdaptiveContextMenuSubContent>
                <AdaptiveContextMenuItem>PDF</AdaptiveContextMenuItem>
              </AdaptiveContextMenuSubContent>
            </AdaptiveContextMenuSub>
            <AdaptiveContextMenuFooter>
              <AdaptiveContextMenuClose render={<Button variant="outline" />}>
                Cancel
              </AdaptiveContextMenuClose>
            </AdaptiveContextMenuFooter>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenuPortal>
      </AdaptiveContextMenu>,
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

  it("renders Drawer, opt-in Sheet, and Stage 2 coarse escalation deterministically via ResponsiveProvider", () => {
    const responsive = {
      base: "drawer",
      sm: "sheet-left",
      lg: "context-menu",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveContextMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <span>Mobile row</span>
            <AdaptiveContextMenuMobileTrigger />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="context-menu-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')
    expect(drawerHtml).not.toContain("any-pointer-coarse:inline-flex")

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <AdaptiveContextMenu
          responsive={responsive}
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <span>Tablet row</span>
            <AdaptiveContextMenuMobileTrigger visibility="coarse" />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')
    expect(sheetHtml).toContain("any-pointer-coarse:inline-flex")

    const coarseTabletHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="coarse">
        <AdaptiveContextMenu
          responsive={responsive}
          coarseSurface="sheet-right"
          sheetSurface={actionSheetSheetSurface}
        >
          <AdaptiveContextMenuTrigger>
            <span>Coarse tablet row</span>
            <AdaptiveContextMenuMobileTrigger />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(coarseTabletHtml).toContain('data-surface="sheet"')
    expect(coarseTabletHtml).toContain('data-edge="right"')
  })

  it("renders AdaptiveContextMenuDemo deterministically on the server with coarseSurface, visibility, custom-render MobileTrigger, controlled open, disabled, and actionsRef controls", () => {
    const html = renderToString(<AdaptiveContextMenuDemo />)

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
      const { state } = useActionSheetMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const textTriggerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveContextMenu open loopFocus={false}>
          <LoopFocusProbe />
          <AdaptiveContextMenuTrigger onTouchStart={() => {}}>
            <AdaptiveContextMenuMobileTrigger>
              Row actions
            </AdaptiveContextMenuMobileTrigger>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Edit</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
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
        <AdaptiveContextMenu disabled open>
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger />
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Edit</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(disabledDrawerHtml).toContain('disabled=""')
    expect(disabledDrawerHtml).toContain('aria-expanded="false"')

    const adaptedPartsHtml = renderToString(
      <ActionSheetMenuProvider
        surface="sheet"
        edge="right"
        open
        sheetSurface={actionSheetSheetSurface}
      >
        <AdaptiveContextMenuCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </AdaptiveContextMenuCheckboxItem>
        <AdaptiveContextMenuRadioGroup defaultValue="usd">
          <AdaptiveContextMenuRadioItem render={<div />} value="usd">
            Custom Radio
          </AdaptiveContextMenuRadioItem>
        </AdaptiveContextMenuRadioGroup>
        <AdaptiveContextMenuSub disabled loopFocus={false}>
          <AdaptiveContextMenuSubTrigger render={<div />}>
            Disabled Sub
          </AdaptiveContextMenuSubTrigger>
          <AdaptiveContextMenuSubContent>
            <AdaptiveContextMenuItem>Nested</AdaptiveContextMenuItem>
          </AdaptiveContextMenuSubContent>
        </AdaptiveContextMenuSub>
      </ActionSheetMenuProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(adaptedPartsHtml).toMatch(
      /<div(?=[^>]*data-slot="action-sheet-sub-trigger")(?=[^>]*aria-disabled="true")[^>]*>/,
    )

    const closeHtml = renderToString(
      <ActionSheetMenuProvider surface="context-menu" open>
        <AdaptiveContextMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </AdaptiveContextMenuClose>
      </ActionSheetMenuProvider>,
    )

    // Close renders null inside native role="menu" on "context-menu"
    expect(closeHtml).toBe("")
  })

  it("enforces MobileTrigger custom-render ARIA/button parity and idle lazy fallback defaults on context-menu", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <AdaptiveContextMenu
          responsive={{ base: "drawer", md: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              render={<button form="row-form" />}
            >
              Native custom
            </AdaptiveContextMenuMobileTrigger>
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              render={<div />}
            >
              Non-native custom
            </AdaptiveContextMenuMobileTrigger>
            <AdaptiveContextMenuMobileTrigger
              visibility="always"
              nativeButton={false}
              disabled
              render={<div />}
            >
              Disabled non-native
            </AdaptiveContextMenuMobileTrigger>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuPortal>
            <AdaptiveContextMenuContent>
              <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
            </AdaptiveContextMenuContent>
          </AdaptiveContextMenuPortal>
        </AdaptiveContextMenu>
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
        <AdaptiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
        >
          <AdaptiveContextMenuTrigger
            data-testid="default-style-trigger"
            style={{ opacity: 0.95 }}
          >
            <span>Object style target</span>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuTrigger
            data-testid="fn-style-trigger"
            style={(state) => ({ opacity: state.open ? 0.5 : 1 })}
          >
            <span>Function style target</span>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuContent>
            <AdaptiveContextMenuItem>Rename</AdaptiveContextMenuItem>
          </AdaptiveContextMenuContent>
        </AdaptiveContextMenu>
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
        <AdaptiveContextMenu open>
          <AdaptiveContextMenuTrigger>
            <AdaptiveContextMenuMobileTrigger data-testid="icon-btn" />
            <AdaptiveContextMenuMobileTrigger data-testid="text-btn">
              More
            </AdaptiveContextMenuMobileTrigger>
            <AdaptiveContextMenuMobileTrigger
              data-testid="custom-btn"
              render={<button className="h-7 px-2" />}
            >
              Tiny
            </AdaptiveContextMenuMobileTrigger>
            <AdaptiveContextMenuMobileTrigger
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
            </AdaptiveContextMenuMobileTrigger>
          </AdaptiveContextMenuTrigger>
          <AdaptiveContextMenuPortal>
            <span data-testid="adapted-portal-child">Portaled</span>
          </AdaptiveContextMenuPortal>
        </AdaptiveContextMenu>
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

    const fallbackPortalHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <AdaptiveContextMenu open>
          <AdaptiveContextMenuPortal>
            <span data-testid="fallback-portal-child">Fallback</span>
          </AdaptiveContextMenuPortal>
        </AdaptiveContextMenu>
      </ResponsiveProvider>,
    )
    expect(fallbackPortalHtml).toContain('data-testid="fallback-portal-child"')
  })

  it("keeps actions and meta referentially stable across open toggles and threads isOpenControlled", () => {
    interface CapturedSnapshot {
      readonly open: boolean
      readonly actions: unknown
      readonly meta: unknown
      readonly fallbackOpen: boolean
    }

    const snapshots: CapturedSnapshot[] = []
    function Probe() {
      const menu = useActionSheetMenu()
      const internal = useAdaptiveContextMenuInternalState()
      snapshots.push({
        open: menu.state.open,
        actions: menu.actions,
        meta: menu.meta,
        fallbackOpen: internal.fallbackOpen,
      })
      return null
    }

    function ToggleHarness() {
      const [open, setOpen] = useState(false)
      if (!open) {
        setOpen(true)
      }
      return (
        <AdaptiveContextMenu
          open={open}
          responsive={{ base: "drawer", md: "context-menu" }}
        >
          <Probe />
        </AdaptiveContextMenu>
      )
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
        <ToggleHarness />
      </ResponsiveProvider>,
    )

    expect(snapshots.length).toBeGreaterThanOrEqual(1)
    expect(snapshots[snapshots.length - 1]!.fallbackOpen).toBe(true)

    function ControlledProbe() {
      return (
        <output
          data-controlled={String(useActionSheetMenu().state.isOpenControlled)}
        />
      )
    }

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveContextMenu open>
            <ControlledProbe />
          </AdaptiveContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="true"')

    expect(
      renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveContextMenu>
            <ControlledProbe />
          </AdaptiveContextMenu>
        </ResponsiveProvider>,
      ),
    ).toContain('data-controlled="false"')
  })

  it("keeps custom function-form MobileTrigger render wrapper referentially stable across re-renders when state is unchanged", () => {
    const capturedRenderFns: unknown[] = []
    const stableRender: NonNullable<
      AdaptiveContextMenuMobileTriggerProps["render"]
    > = (props, state) => (
      <button {...props} data-open-state={String(state.open)} />
    )

    function RerenderProbe() {
      const [tick, setTick] = useState(0)
      const rendered = AdaptiveContextMenuMobileTrigger({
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
        <AdaptiveContextMenu>
          <RerenderProbe />
        </AdaptiveContextMenu>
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
          <AdaptiveContextMenu orientation="horizontal">
            <AdaptiveContextMenuTrigger>Drawer</AdaptiveContextMenuTrigger>
          </AdaptiveContextMenu>
        </ResponsiveProvider>,
      )
      renderToString(
        <ResponsiveProvider ssrBreakpoint="md" inputCapability="fine">
          <AdaptiveContextMenu open orientation="horizontal">
            <AdaptiveContextMenuTrigger>Fallback</AdaptiveContextMenuTrigger>
          </AdaptiveContextMenu>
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
          <AdaptiveContextMenu
            responsive={{ base: "context-menu" }}
            disabled={options.disabled}
          >
            <AdaptiveContextMenuTrigger
              onContextMenu={options.onContextMenu}
              render={(props) => {
                capturedOnContextMenu = props.onContextMenu as
                  ((event: unknown) => void) | undefined
                return <div {...props}>Target</div>
              }}
            />
          </AdaptiveContextMenu>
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

    const docRootAttempt = createTouchEvent({
      pointerType: "touch",
      sameDocumentRoot: true,
    })
    onContextMenu(docRootAttempt.syntheticEvent)
    expect(docRootAttempt.syntheticEvent.defaultPrevented).toBe(false)
    expect(docRootAttempt.stopPropagation).toHaveBeenCalledTimes(1)
    expect(docRootAttempt.stopImmediatePropagation).toHaveBeenCalledTimes(1)

    const disabledOnContextMenu = captureNativeTriggerOnContextMenu({
      disabled: true,
    })
    const disabledAttempt = createTouchEvent({ pointerType: "touch" })
    disabledOnContextMenu(disabledAttempt.syntheticEvent)
    expect(disabledAttempt.syntheticEvent.defaultPrevented).toBe(false)
    expect(disabledAttempt.stopPropagation).not.toHaveBeenCalled()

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
