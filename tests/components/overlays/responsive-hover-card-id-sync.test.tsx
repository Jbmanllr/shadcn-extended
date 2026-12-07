import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  ResponsiveHoverCard,
  ResponsiveHoverCardContent,
  ResponsiveHoverCardDescription,
  ResponsiveHoverCardHeader,
  ResponsiveHoverCardTitle,
  ResponsiveHoverCardTrigger,
} from "@/components/ui/responsive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("ResponsiveHoverCard popover ID sync", () => {
  it("syncs custom render id for ResponsiveHoverCardTitle and ResponsiveHoverCardDescription on popover surface", async () => {
    await page.viewport(1200, 800)

    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const titleClassProps = { className: () => "font-semibold" }
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const descClassProps = { className: () => "text-muted-foreground" }

    const view = await render(
      <ResponsiveProvider inputCapability="coarse">
        <ResponsiveHoverCard defaultOpen>
          <ResponsiveHoverCardTrigger>
            Coarse details
          </ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>
            <ResponsiveHoverCardHeader>
              <ResponsiveHoverCardTitle
                {...titleClassProps}
                render={(props) => (
                  <h2 {...props} id="custom-hover-popover-title" />
                )}
              >
                Hover card popover title
              </ResponsiveHoverCardTitle>
              <ResponsiveHoverCardDescription
                {...descClassProps}
                render={(props) => (
                  <p {...props} id="custom-hover-popover-desc" />
                )}
              >
                Hover card popover description
              </ResponsiveHoverCardDescription>
            </ResponsiveHoverCardHeader>
          </ResponsiveHoverCardContent>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )

    try {
      const popup = page.getByRole("dialog", {
        name: "Hover card popover title",
      })
      await expect.element(popup).toBeVisible()
      await expect
        .element(popup)
        .toHaveAttribute("aria-labelledby", "custom-hover-popover-title")
      await expect
        .element(popup)
        .toHaveAttribute("aria-describedby", "custom-hover-popover-desc")
    } finally {
      await view.unmount()
    }
  })

  it("preserves dynamic coarse Drawer snap-point guarding across re-renders", async () => {
    await page.viewport(1200, 800)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. responsive="base" (no Stage 1 vertical Drawer) + coarse vertical Drawer -> ZERO warning (proves dynamic coarse extraSnapSurfaces)
    const verticalView = await render(
      <ResponsiveProvider inputCapability="fine">
        <ResponsiveHoverCard
          responsive="base"
          coarseSurface={{ surface: "drawer", edge: "bottom" }}
          drawerProps={{ snapPoints: [0.4, 1] }}
        >
          <ResponsiveHoverCardTrigger>
            Coarse vertical snap check
          </ResponsiveHoverCardTrigger>
          <ResponsiveHoverCardContent>Preview</ResponsiveHoverCardContent>
        </ResponsiveHoverCard>
      </ResponsiveProvider>,
    )
    try {
      expect(
        warnSpy.mock.calls.some(([msg]) => String(msg).includes("snapPoints")),
      ).toBe(false)
    } finally {
      await verticalView.unmount()
    }

    // 2. responsive="base" + coarse horizontal Drawer -> warns once about snapPoints and stays stable across re-renders
    const renderHorizontalCard = (tick: number) => (
      <ResponsiveProvider inputCapability="fine">
        <div data-tick={tick}>
          <ResponsiveHoverCard
            responsive="base"
            coarseSurface={{ surface: "drawer", edge: "left" }}
            drawerProps={{ snapPoints: [0.4, 1] }}
          >
            <ResponsiveHoverCardTrigger>
              Coarse horizontal snap check
            </ResponsiveHoverCardTrigger>
            <ResponsiveHoverCardContent>Preview</ResponsiveHoverCardContent>
          </ResponsiveHoverCard>
        </div>
      </ResponsiveProvider>
    )

    const horizontalView = await render(renderHorizontalCard(0))
    try {
      expect(
        warnSpy.mock.calls.some(([msg]) => String(msg).includes("snapPoints")),
      ).toBe(true)
      const countAfterMount = warnSpy.mock.calls.length
      await horizontalView.rerender(renderHorizontalCard(1))
      expect(warnSpy.mock.calls.length).toBe(countAfterMount)
    } finally {
      await horizontalView.unmount()
      warnSpy.mockRestore()
    }
  })
})
