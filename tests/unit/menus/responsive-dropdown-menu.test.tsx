import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import { useResponsiveMenu } from "@/components/ui/responsive-action-sheet"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuDescription,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuPortal,
  ResponsiveDropdownMenuRadioGroup,
  ResponsiveDropdownMenuRadioItem,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuShortcut,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
  resolveDropdownMenuAnchorTriggerId,
  resolveDropdownMenuModal,
} from "@/components/ui/responsive-dropdown-menu"
import {
  ResponsiveOverlayProvider,
  type ResponsiveOverlayContextValue,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("resolveDropdownMenuModal", () => {
  it('narrows "trap-focus" to true on the "dropdown" Native Surface and preserves booleans', () => {
    expect(resolveDropdownMenuModal(true)).toBe(true)
    expect(resolveDropdownMenuModal("trap-focus")).toBe(true)
    expect(resolveDropdownMenuModal(false)).toBe(false)
  })
})

describe("resolveDropdownMenuAnchorTriggerId", () => {
  it("returns requestedTriggerId only when mounted as detached or inline trigger", () => {
    expect(
      resolveDropdownMenuAnchorTriggerId("row-1", ["row-1", "row-2"], []),
    ).toBe("row-1")
    expect(
      resolveDropdownMenuAnchorTriggerId("inline-1", [], ["inline-1"]),
    ).toBe("inline-1")
    expect(
      resolveDropdownMenuAnchorTriggerId("missing", ["row-1"], []),
    ).toBeNull()
  })

  it("falls back to a lone mounted inline or detached trigger when unanchored", () => {
    expect(resolveDropdownMenuAnchorTriggerId(null, [], ["inline-only"])).toBe(
      "inline-only",
    )
    expect(
      resolveDropdownMenuAnchorTriggerId(undefined, ["row-only"], []),
    ).toBe("row-only")
    expect(
      resolveDropdownMenuAnchorTriggerId(
        null,
        ["row-1", "row-2"],
        ["inline-only"],
      ),
    ).toBe("inline-only")
  })

  it("returns null when unanchored with zero or ambiguous triggers", () => {
    expect(resolveDropdownMenuAnchorTriggerId(null, [], [])).toBeNull()
    expect(
      resolveDropdownMenuAnchorTriggerId(null, ["row-1", "row-2"], []),
    ).toBeNull()
    expect(
      resolveDropdownMenuAnchorTriggerId(null, [], ["inline-1", "inline-2"]),
    ).toBeNull()
  })
})

describe("ResponsiveDropdownMenu SSR", () => {
  it("renders deterministically on the server as dropdown at default ssrBreakpoint (md) with all 20 parts", () => {
    const html = renderToString(
      <ResponsiveDropdownMenu>
        <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
          Actions
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenuPortal>
          <ResponsiveDropdownMenuContent align="start" sideOffset={4}>
            <ResponsiveDropdownMenuHeader>
              <ResponsiveDropdownMenuTitle>Actions</ResponsiveDropdownMenuTitle>
              <ResponsiveDropdownMenuDescription>
                Choose an action.
              </ResponsiveDropdownMenuDescription>
            </ResponsiveDropdownMenuHeader>
            <ResponsiveDropdownMenuGroup>
              <ResponsiveDropdownMenuLabel>Account</ResponsiveDropdownMenuLabel>
              <ResponsiveDropdownMenuItem>
                Settings
                <ResponsiveDropdownMenuShortcut>
                  ⌘,
                </ResponsiveDropdownMenuShortcut>
              </ResponsiveDropdownMenuItem>
              <ResponsiveDropdownMenuCheckboxItem defaultChecked>
                Show toolbar
              </ResponsiveDropdownMenuCheckboxItem>
            </ResponsiveDropdownMenuGroup>
            <ResponsiveDropdownMenuSeparator />
            <ResponsiveDropdownMenuRadioGroup defaultValue="comfortable">
              <ResponsiveDropdownMenuRadioItem value="comfortable">
                Comfortable
              </ResponsiveDropdownMenuRadioItem>
            </ResponsiveDropdownMenuRadioGroup>
            <ResponsiveDropdownMenuSub>
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Copy link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuFooter>
              <ResponsiveDropdownMenuClose
                render={<Button variant="outline" />}
              >
                Cancel
              </ResponsiveDropdownMenuClose>
            </ResponsiveDropdownMenuFooter>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenuPortal>
      </ResponsiveDropdownMenu>,
    )

    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain('data-surface="dropdown"')
    expect(html).toContain("Actions")
  })

  it("renders drawer, sheet, and dropdown deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "dropdown",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open mobile
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open tablet
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const dropdownHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsiveDropdownMenu responsive={responsive}>
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Open desktop
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Rename</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(dropdownHtml).toContain('data-slot="dropdown-menu-trigger"')
    expect(dropdownHtml).toContain('data-surface="dropdown"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createResponsiveOverlayHandle<{ readonly rowName: string }>()
    const html = renderToString(
      <div>
        <ResponsiveDropdownMenuTrigger
          handle={handle}
          id="row-1"
          payload={{ rowName: "Invoice #104" }}
          render={<Button variant="outline" />}
        >
          Row actions
        </ResponsiveDropdownMenuTrigger>
        <ResponsiveDropdownMenu handle={handle}>
          {({ payload }) => (
            <ResponsiveDropdownMenuContent>
              <ResponsiveDropdownMenuItem>
                Open {payload?.rowName ?? "item"}
              </ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuContent>
          )}
        </ResponsiveDropdownMenu>
      </div>,
    )

    expect(html).toContain('id="row-1"')
    expect(html).toContain('data-slot="dropdown-menu-trigger"')
    expect(html).toContain("Row actions")
  })

  it("resolves detached trigger surface and edge from its own handle rather than a nested parent overlay context", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: string }>()
    handle.setActiveSurface("drawer", "top")
    const clientSnapshotHandle = {
      ...handle,
      getServerSnapshot: () => handle.getSnapshot(),
    }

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

    const html = renderToString(
      <ResponsiveOverlayProvider value={parentSheetContext}>
        <ResponsiveDropdownMenuTrigger
          handle={clientSnapshotHandle}
          id="nested-detached-menu"
        >
          Open detached menu
        </ResponsiveDropdownMenuTrigger>
      </ResponsiveOverlayProvider>,
    )

    expect(html).toContain('data-slot="drawer-trigger"')
    expect(html).toContain('data-surface="drawer"')
    expect(html).toContain('data-edge="top"')
    expect(html).not.toContain('data-slot="sheet-trigger"')
    expect(html).not.toContain('data-edge="left"')
  })

  it("propagates disabled and loopFocus on Drawer/Sheet and forwards render props and nativeButton={false} Close", () => {
    function LoopFocusProbe() {
      const { state } = useResponsiveMenu()
      return <output data-loop-focus={String(state.loopFocus)} />
    }

    const disabledDrawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu disabled loopFocus={false}>
          <LoopFocusProbe />
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Disabled mobile
          </ResponsiveDropdownMenuTrigger>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(disabledDrawerHtml).toContain('data-loop-focus="false"')
    expect(disabledDrawerHtml).toContain('disabled=""')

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
        <ResponsiveDropdownMenuCheckboxItem render={<div />} defaultChecked>
          Custom Checkbox
        </ResponsiveDropdownMenuCheckboxItem>
        <ResponsiveDropdownMenuRadioGroup defaultValue="a">
          <ResponsiveDropdownMenuRadioItem render={<div />} value="a">
            Custom Radio
          </ResponsiveDropdownMenuRadioItem>
        </ResponsiveDropdownMenuRadioGroup>
        <ResponsiveDropdownMenuSub disabled loopFocus={false}>
          <ResponsiveDropdownMenuSubTrigger render={<div />}>
            Disabled Sub
          </ResponsiveDropdownMenuSubTrigger>
          <ResponsiveDropdownMenuSubContent>
            <ResponsiveDropdownMenuItem>Nested</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuSubContent>
        </ResponsiveDropdownMenuSub>
      </ResponsiveOverlayProvider>,
    )

    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemcheckbox"/)
    expect(adaptedPartsHtml).toMatch(/<div[^>]*role="menuitemradio"/)
    expect(adaptedPartsHtml).toMatch(
      /<div[^>]*data-slot="action-sheet-sub-trigger"[^>]*aria-disabled="true"/,
    )

    const dropdownContext: ResponsiveOverlayContextValue<"dropdown"> = {
      ...sheetContext,
      state: {
        ...sheetContext.state,
        resolved: { surface: "dropdown" },
        surface: "dropdown",
        edge: undefined,
      },
    }

    const closeHtml = renderToString(
      <ResponsiveOverlayProvider value={dropdownContext}>
        <ResponsiveDropdownMenuClose nativeButton={false} render={<span />}>
          Dismiss
        </ResponsiveDropdownMenuClose>
      </ResponsiveOverlayProvider>,
    )

    expect(closeHtml).toMatch(
      /<span[^>]*data-slot="responsive-dropdown-menu-close"[^>]*role="button"[^>]*tabindex="0"[^>]*>Dismiss<\/span>/,
    )
  })

  it("skips handle.getTriggerIds() on Drawer/Sheet and uses w-auto, ActionSheetSurfaceContent, and useSafeDrilldownReset", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const getTriggerIdsSpy = vi.spyOn(handle, "getTriggerIds")

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveDropdownMenu handle={handle}>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Item</ResponsiveDropdownMenuItem>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
      </ResponsiveProvider>,
    )

    expect(getTriggerIdsSpy).not.toHaveBeenCalled()
    getTriggerIdsSpy.mockRestore()

    const manifest = JSON.parse(
      fs.readFileSync(
        path.resolve(
          "registry/base/ui/menus/responsive-dropdown-menu.manifest.json",
        ),
        "utf8",
      ),
    ) as { readonly dependencies: readonly string[] }
    expect(manifest.dependencies).toEqual(["@base-ui/react", "cn"])
    expect(manifest.dependencies).not.toContain("lucide-react")

    const source = fs.readFileSync(
      path.resolve("registry/base/ui/menus/responsive-dropdown-menu.tsx"),
      "utf8",
    )
    expect(source).toContain('cn("w-auto", className)')
    expect(source).toContain("ActionSheetSurfaceContent")
    expect(source).toContain("useSafeDrilldownReset")
  })
})
