import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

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
  resolveContextMenuFallbackSurface,
  resolveContextMenuSurface,
} from "@/components/ui/responsive-context-menu"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { responsiveConfig } from "@/lib/responsive-config"

describe("resolveContextMenuSurface (Stage 1 x Stage 2 arbitration)", () => {
  const defaultEdge = responsiveConfig.defaultEdge

  it('keeps "context-menu" when inputCapability is "fine"', () => {
    const stage1 = { surface: "context-menu" } as const
    expect(
      resolveContextMenuSurface(stage1, "fine", undefined, defaultEdge),
    ).toEqual({ surface: "context-menu" })
    expect(
      resolveContextMenuSurface(stage1, "fine", "sheet", defaultEdge),
    ).toEqual({ surface: "context-menu" })
  })

  it('escalates Stage 1 "context-menu" to Drawer (default) or configured coarseSurface when inputCapability is "coarse"', () => {
    const stage1 = { surface: "context-menu" } as const

    expect(
      resolveContextMenuSurface(stage1, "coarse", undefined, defaultEdge),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })

    expect(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "drawer", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "drawer",
      edge: "left",
      swipeDirection: "left",
    })

    expect(
      resolveContextMenuSurface(stage1, "coarse", "sheet", defaultEdge),
    ).toEqual({
      surface: "sheet",
      edge: "right",
    })

    expect(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })

    expect(
      resolveContextMenuSurface(stage1, "coarse", "context-menu", defaultEdge),
    ).toEqual({
      surface: "context-menu",
    })
  })

  it("never downgrades a Stage 1 Drawer or Sheet regardless of inputCapability or coarseSurface", () => {
    const stage1Drawer = {
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    } as const
    const stage1Sheet = {
      surface: "sheet",
      edge: "left",
    } as const

    expect(
      resolveContextMenuSurface(
        stage1Drawer,
        "coarse",
        "context-menu",
        defaultEdge,
      ),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuSurface(stage1Drawer, "coarse", "sheet", defaultEdge),
    ).toBe(stage1Drawer)
    expect(
      resolveContextMenuSurface(
        stage1Sheet,
        "coarse",
        "context-menu",
        defaultEdge,
      ),
    ).toBe(stage1Sheet)
    expect(
      resolveContextMenuSurface(stage1Sheet, "coarse", "drawer", defaultEdge),
    ).toBe(stage1Sheet)
  })
})

describe("resolveContextMenuFallbackSurface", () => {
  const defaultEdge = responsiveConfig.defaultEdge

  it('defaults to Drawer when coarseSurface is omitted or "context-menu"', () => {
    expect(resolveContextMenuFallbackSurface(undefined, defaultEdge)).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
    expect(
      resolveContextMenuFallbackSurface("context-menu", defaultEdge),
    ).toEqual({
      surface: "drawer",
      edge: "bottom",
      swipeDirection: "down",
    })
  })

  it("honors coarseSurface Drawer/Sheet and explicit Edge Direction", () => {
    expect(
      resolveContextMenuFallbackSurface(
        { surface: "drawer", edge: "top" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "drawer",
      edge: "top",
      swipeDirection: "up",
    })
    expect(resolveContextMenuFallbackSurface("sheet", defaultEdge)).toEqual({
      surface: "sheet",
      edge: "right",
    })
    expect(
      resolveContextMenuFallbackSurface(
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    ).toEqual({
      surface: "sheet",
      edge: "left",
    })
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
    expect(html).toContain('data-slot="button"')
    expect(html).toContain('data-context-menu-part="mobile-trigger"')
    expect(html).toContain('aria-label="Open menu"')
    expect(html).toContain("size-11")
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

  it("renders ResponsiveContextMenuDemo deterministically on the server", () => {
    const html = renderToString(<ResponsiveContextMenuDemo />)

    expect(html).toContain('data-slot="context-menu-trigger"')
    expect(html).toContain("select-auto")
    expect(html).toContain('data-slot="button"')
    expect(html).toContain('data-context-menu-part="mobile-trigger"')
    expect(html).toContain("Invoice #2048")
  })

  it("returns referentially stable frozen singletons from surface resolvers", () => {
    const defaultEdge = responsiveConfig.defaultEdge
    const stage1 = { surface: "context-menu" } as const

    expect(
      resolveContextMenuSurface(stage1, "coarse", "drawer", defaultEdge),
    ).toBe(resolveContextMenuSurface(stage1, "coarse", "drawer", defaultEdge))
    expect(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    ).toBe(
      resolveContextMenuSurface(
        stage1,
        "coarse",
        { surface: "sheet", edge: "left" },
        defaultEdge,
      ),
    )
    expect(resolveContextMenuFallbackSurface(undefined, defaultEdge)).toBe(
      resolveContextMenuFallbackSurface("context-menu", defaultEdge),
    )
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

    expect(textTriggerHtml).toContain('data-slot="button"')
    expect(textTriggerHtml).toContain('data-context-menu-part="mobile-trigger"')
    expect(textTriggerHtml).toContain("min-h-11 min-w-11")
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
        edge: "right",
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
        edge: undefined,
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

  it("accepts closeParentOnEsc on ResponsiveContextMenu root across native and adapted Surfaces", () => {
    const nativeHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg" inputCapability="fine">
        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
          closeParentOnEsc
        >
          <ResponsiveContextMenuTrigger>
            <span>Row with closeParentOnEsc</span>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(nativeHtml).toContain('data-surface="context-menu"')
    expect(nativeHtml).toContain("Row with closeParentOnEsc")

    const adaptedHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveContextMenu
          responsive={{ base: "drawer", lg: "context-menu" }}
          closeParentOnEsc={false}
        >
          <ResponsiveContextMenuTrigger>
            <span>Mobile row with closeParentOnEsc</span>
          </ResponsiveContextMenuTrigger>
          <ResponsiveContextMenuContent>
            <ResponsiveContextMenuItem>Rename</ResponsiveContextMenuItem>
          </ResponsiveContextMenuContent>
        </ResponsiveContextMenu>
      </ResponsiveProvider>,
    )

    expect(adaptedHtml).toContain('data-surface="drawer"')
    expect(adaptedHtml).toContain("Mobile row with closeParentOnEsc")
  })
})
