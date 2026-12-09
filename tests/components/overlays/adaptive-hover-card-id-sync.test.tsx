import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  AdaptiveHoverCard,
  AdaptiveHoverCardContent,
  AdaptiveHoverCardDescription,
  AdaptiveHoverCardHeader,
  AdaptiveHoverCardTitle,
  AdaptiveHoverCardTrigger,
} from "@/components/ui/adaptive-hover-card"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"

describe("AdaptiveHoverCard popover ID sync", () => {
  it("syncs custom render id for AdaptiveHoverCardTitle and AdaptiveHoverCardDescription on popover surface", async () => {
    await page.viewport(1200, 800)

    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const titleClassProps = { className: () => "font-semibold" }
    // eslint-disable-next-line shadcn/require-static-classes -- testing Base UI function-form className parity
    const descClassProps = { className: () => "text-muted-foreground" }

    const view = await render(
      <ResponsiveProvider inputCapability="coarse">
        <AdaptiveHoverCard defaultOpen>
          <AdaptiveHoverCardTrigger>Coarse details</AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>
            <AdaptiveHoverCardHeader>
              <AdaptiveHoverCardTitle
                {...titleClassProps}
                render={(props) => (
                  <h2 {...props} id="custom-hover-popover-title" />
                )}
              >
                Hover card popover title
              </AdaptiveHoverCardTitle>
              <AdaptiveHoverCardDescription
                {...descClassProps}
                render={(props) => (
                  <p {...props} id="custom-hover-popover-desc" />
                )}
              >
                Hover card popover description
              </AdaptiveHoverCardDescription>
            </AdaptiveHoverCardHeader>
          </AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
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
        <AdaptiveHoverCard
          responsive="base"
          coarseSurface="drawer-bottom"
          drawerProps={{ snapPoints: [0.4, 1] }}
        >
          <AdaptiveHoverCardTrigger>
            Coarse vertical snap check
          </AdaptiveHoverCardTrigger>
          <AdaptiveHoverCardContent>Preview</AdaptiveHoverCardContent>
        </AdaptiveHoverCard>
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
          <AdaptiveHoverCard
            responsive="base"
            coarseSurface="drawer-left"
            drawerProps={{ snapPoints: [0.4, 1] }}
          >
            <AdaptiveHoverCardTrigger>
              Coarse horizontal snap check
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent>Preview</AdaptiveHoverCardContent>
          </AdaptiveHoverCard>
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
