"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  ResponsiveHoverCard,
  ResponsiveHoverCardBody,
  ResponsiveHoverCardClose,
  ResponsiveHoverCardContent,
  ResponsiveHoverCardDescription,
  ResponsiveHoverCardFooter,
  ResponsiveHoverCardHeader,
  ResponsiveHoverCardTitle,
  ResponsiveHoverCardTrigger,
  ResponsiveLinkHoverCard,
} from "@/components/ui/responsive-hover-card"

/**
 * Runnable demo showcasing 2-axis Breakpoint x Input Capability adaptation:
 * 1. `<ResponsiveHoverCard>` non-link entity card (`md+` fine HoverCard,
 *    `md+` coarse Popover, `< md` Drawer).
 * 2. `<ResponsiveLinkHoverCard>` default link preview (native `<a href>` on
 *    coarse touch, zero double-tap trap).
 * 3. `<ResponsiveLinkHoverCard>` opted-in touch preview (`responsive="md"`,
 *    `coarseSurface="popover"`, reachable in-card `<a href>`).
 */
export function ResponsiveHoverCardDemo() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger render={<Button variant="outline" />}>
          @ada_lovelace
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
            <ResponsiveHoverCardDescription>
              Analytical Engine researcher
            </ResponsiveHoverCardDescription>
          </ResponsiveHoverCardHeader>
          <ResponsiveHoverCardBody>
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Maintains core mathematical algorithms and notation standards.
              </p>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">Maintainer</Badge>
                <span className="text-xs text-muted-foreground">
                  Joined 1843
                </span>
              </div>
            </div>
          </ResponsiveHoverCardBody>
          <ResponsiveHoverCardFooter>
            <ResponsiveHoverCardClose render={<Button variant="outline" />}>
              Close
            </ResponsiveHoverCardClose>
          </ResponsiveHoverCardFooter>
        </ResponsiveHoverCardContent>
      </ResponsiveHoverCard>

      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger
          href="https://base-ui.com"
          target="_blank"
          rel="noreferrer"
        >
          <span className="text-sm font-medium text-foreground underline underline-offset-4">
            Base UI Docs (native touch)
          </span>
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>Base UI</ResponsiveHoverCardTitle>
            <ResponsiveHoverCardDescription>
              Unstyled accessible React primitives
            </ResponsiveHoverCardDescription>
          </ResponsiveHoverCardHeader>
          <ResponsiveHoverCardBody>
            <p className="text-sm text-muted-foreground">
              Hover on desktop to preview; coarse touch taps follow the link
              directly without a double-tap trap.
            </p>
          </ResponsiveHoverCardBody>
        </ResponsiveHoverCardContent>
      </ResponsiveLinkHoverCard>

      <ResponsiveLinkHoverCard responsive="md" coarseSurface="popover">
        <ResponsiveHoverCardTrigger
          href="https://ui.shadcn.com"
          target="_blank"
          rel="noreferrer"
        >
          <span className="text-sm font-medium text-foreground underline underline-offset-4">
            shadcn/ui Docs (touch preview)
          </span>
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>shadcn/ui</ResponsiveHoverCardTitle>
            <ResponsiveHoverCardDescription>
              Open-source component distribution system
            </ResponsiveHoverCardDescription>
          </ResponsiveHoverCardHeader>
          <ResponsiveHoverCardBody>
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">
                Opted into coarse touch preview: plain taps open this card while
                Cmd/Ctrl-click opens a new tab.
              </p>
              <a
                href="https://ui.shadcn.com"
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-primary underline underline-offset-4"
              >
                Open ui.shadcn.com
              </a>
            </div>
          </ResponsiveHoverCardBody>
          <ResponsiveHoverCardFooter>
            <ResponsiveHoverCardClose render={<Button variant="outline" />}>
              Close
            </ResponsiveHoverCardClose>
          </ResponsiveHoverCardFooter>
        </ResponsiveHoverCardContent>
      </ResponsiveLinkHoverCard>
    </div>
  )
}
