import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "@/components/ui/button"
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
})
