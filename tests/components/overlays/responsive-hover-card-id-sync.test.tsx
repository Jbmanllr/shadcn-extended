import { describe, expect, it } from "vitest"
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
})
