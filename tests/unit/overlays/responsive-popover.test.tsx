import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  RESPONSIVE_POPOVER_DEFAULT_MODAL,
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverFooter,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  resolvePopoverAnchorTriggerId,
} from "@/components/ui/responsive-popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

describe("RESPONSIVE_POPOVER_DEFAULT_MODAL", () => {
  it("defaults popover to non-modal and Drawer/Sheet to modal", () => {
    expect(RESPONSIVE_POPOVER_DEFAULT_MODAL).toEqual({
      popover: false,
      drawer: true,
      sheet: true,
    })
  })
})

describe("resolvePopoverAnchorTriggerId", () => {
  it("returns requestedTriggerId only when mounted as detached or inline trigger", () => {
    expect(resolvePopoverAnchorTriggerId("row-1", ["row-1", "row-2"], [])).toBe(
      "row-1",
    )
    expect(resolvePopoverAnchorTriggerId("inline-1", [], ["inline-1"])).toBe(
      "inline-1",
    )
    expect(resolvePopoverAnchorTriggerId("missing", ["row-1"], [])).toBeNull()
  })

  it("falls back to a lone mounted inline or detached trigger when unanchored", () => {
    expect(resolvePopoverAnchorTriggerId(null, [], ["inline-only"])).toBe(
      "inline-only",
    )
    expect(resolvePopoverAnchorTriggerId(undefined, ["row-only"], [])).toBe(
      "row-only",
    )
    expect(
      resolvePopoverAnchorTriggerId(null, ["row-1", "row-2"], ["inline-only"]),
    ).toBe("inline-only")
  })

  it("returns null when unanchored with zero or ambiguous triggers", () => {
    expect(resolvePopoverAnchorTriggerId(null, [], [])).toBeNull()
    expect(
      resolvePopoverAnchorTriggerId(null, ["row-1", "row-2"], []),
    ).toBeNull()
    expect(
      resolvePopoverAnchorTriggerId(null, [], ["inline-1", "inline-2"]),
    ).toBeNull()
  })
})

describe("ResponsivePopover SSR", () => {
  it("renders deterministically on the server as popover at default ssrBreakpoint (md)", () => {
    const html = renderToString(
      <ResponsivePopover>
        <ResponsivePopoverTrigger render={<Button variant="outline" />}>
          Open filters
        </ResponsivePopoverTrigger>
        <ResponsivePopoverContent side="bottom" align="start">
          <ResponsivePopoverHeader>
            <ResponsivePopoverTitle>Filters</ResponsivePopoverTitle>
            <ResponsivePopoverDescription>
              Refine visible items.
            </ResponsivePopoverDescription>
          </ResponsivePopoverHeader>
          <ResponsivePopoverBody>
            <p>Filter controls</p>
          </ResponsivePopoverBody>
          <ResponsivePopoverFooter>
            <ResponsivePopoverClose render={<Button variant="outline" />}>
              Close
            </ResponsivePopoverClose>
          </ResponsivePopoverFooter>
        </ResponsivePopoverContent>
      </ResponsivePopover>,
    )

    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain('data-surface="popover"')
    expect(html).toContain("Open filters")
  })

  it("renders drawer, sheet, and popover deterministically across ResponsiveProvider ssrBreakpoint overrides", () => {
    const responsive = {
      base: "drawer",
      sm: { surface: "sheet", edge: "left" },
      lg: "popover",
    } as const

    const drawerHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open mobile
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Mobile filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(drawerHtml).toContain('data-slot="drawer-trigger"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain('data-edge="bottom"')

    const sheetHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="sm">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open tablet
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Tablet filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(sheetHtml).toContain('data-slot="sheet-trigger"')
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain('data-edge="left"')

    const popoverHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="lg">
        <ResponsivePopover responsive={responsive}>
          <ResponsivePopoverTrigger render={<Button variant="outline" />}>
            Open desktop
          </ResponsivePopoverTrigger>
          <ResponsivePopoverContent aria-label="Desktop filters">
            <p>Controls</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(popoverHtml).toContain('data-slot="popover-trigger"')
    expect(popoverHtml).toContain('data-surface="popover"')
  })

  it("renders detached handle triggers deterministically on the server", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const html = renderToString(
      <div>
        <ResponsivePopoverTrigger
          handle={handle}
          id="row-1"
          payload={{ label: "Row 1" }}
          render={<Button variant="outline" />}
        >
          Inspect row
        </ResponsivePopoverTrigger>
        <ResponsivePopover handle={handle}>
          {({ payload }) => (
            <ResponsivePopoverContent aria-label="Row details">
              <p>{payload?.label ?? "None"}</p>
            </ResponsivePopoverContent>
          )}
        </ResponsivePopover>
      </div>,
    )

    expect(html).toContain('id="row-1"')
    expect(html).toContain('data-slot="popover-trigger"')
    expect(html).toContain("Inspect row")
  })

  it("skips handle.getTriggerIds() when resolved surface is Drawer or Sheet", () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()
    const getTriggerIdsSpy = vi.spyOn(handle, "getTriggerIds")

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsivePopover handle={handle}>
          <ResponsivePopoverContent aria-label="Drawer popover">
            <p>Drawer body</p>
          </ResponsivePopoverContent>
        </ResponsivePopover>
      </ResponsiveProvider>,
    )

    expect(getTriggerIdsSpy).not.toHaveBeenCalled()

    renderToString(
      <ResponsivePopover
        handle={handle}
        responsive={{
          base: "drawer",
          md: { surface: "sheet", edge: "bottom" },
        }}
      >
        <ResponsivePopoverContent aria-label="Sheet popover">
          <p>Sheet body</p>
        </ResponsivePopoverContent>
      </ResponsivePopover>,
    )

    expect(getTriggerIdsSpy).not.toHaveBeenCalled()
    getTriggerIdsSpy.mockRestore()
  })

  it("uses ResponsiveSheetContentShell for max-h-dvh and bottom safe-area clearance on Sheet", () => {
    const source = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "registry/base/ui/overlays/responsive-popover.tsx",
      ),
      "utf8",
    )
    expect(source).toContain("ResponsiveSheetContentShell")
  })
})
