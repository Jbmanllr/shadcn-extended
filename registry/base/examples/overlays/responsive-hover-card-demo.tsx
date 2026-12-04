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
  type ResponsiveHoverCardSurface,
} from "@/components/ui/responsive-hover-card"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"

const SURFACE_DISPLAY_LABELS: Readonly<
  Record<ResponsiveHoverCardSurface, string>
> = {
  "hover-card": "HoverCard",
  popover: "Popover",
  drawer: "Drawer",
  sheet: "Sheet",
}

function getInteractionCue(
  surface: ResponsiveHoverCardSurface,
  isNativeTouchLink: boolean,
): string {
  if (isNativeTouchLink) {
    return "Tap navigates directly"
  }
  if (surface === "hover-card") {
    return "Hover or focus to preview"
  }
  if (surface === "popover") {
    return "Hover or tap to open"
  }
  return `Tap to open ${SURFACE_DISPLAY_LABELS[surface]}`
}

export function ResponsiveHoverCardDemo() {
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const inheritedStage1 = useResponsiveSurface<"hover-card">(
    undefined,
    "hover-card",
  )
  const explicitMdStage1 = useResponsiveSurface<"hover-card">(
    "md",
    "hover-card",
  )

  const entitySurface: ResponsiveHoverCardSurface =
    inheritedStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : inheritedStage1.surface

  const nativeLinkSurface: ResponsiveHoverCardSurface = inheritedStage1.surface
  const isNativeLinkDirectTouch = nativeLinkSurface === "hover-card" && isCoarse

  const optedLinkSurface: ResponsiveHoverCardSurface =
    explicitMdStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : explicitMdStage1.surface

  return (
    <div className="flex w-full flex-col divide-y divide-border rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
          <ResponsiveHoverCard>
            <ResponsiveHoverCardTrigger render={<Button variant="outline" />}>
              @ada_lovelace
            </ResponsiveHoverCardTrigger>
            <ResponsiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <ResponsiveHoverCardHeader>
                <ResponsiveHoverCardTitle>
                  Ada Lovelace
                </ResponsiveHoverCardTitle>
                <ResponsiveHoverCardDescription>
                  Analytical Engine researcher
                </ResponsiveHoverCardDescription>
              </ResponsiveHoverCardHeader>
              <ResponsiveHoverCardBody>
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">
                    Maintains core mathematical algorithms and notation
                    standards.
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
          <span className="text-xs text-muted-foreground">
            {getInteractionCue(entitySurface, false)}
          </span>
        </div>
        <Badge variant="secondary">
          {SURFACE_DISPLAY_LABELS[entitySurface]}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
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
            <ResponsiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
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
          <span className="text-xs text-muted-foreground">
            {getInteractionCue(nativeLinkSurface, isNativeLinkDirectTouch)}
          </span>
        </div>
        <Badge variant="outline">
          {isNativeLinkDirectTouch
            ? "Native link"
            : SURFACE_DISPLAY_LABELS[nativeLinkSurface]}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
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
            <ResponsiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <ResponsiveHoverCardHeader>
                <ResponsiveHoverCardTitle>shadcn/ui</ResponsiveHoverCardTitle>
                <ResponsiveHoverCardDescription>
                  Open-source component distribution system
                </ResponsiveHoverCardDescription>
              </ResponsiveHoverCardHeader>
              <ResponsiveHoverCardBody>
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-muted-foreground">
                    Opted into coarse touch preview: plain taps open this card
                    while Cmd/Ctrl-click opens a new tab.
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
          <span className="text-xs text-muted-foreground">
            {getInteractionCue(optedLinkSurface, false)}
          </span>
        </div>
        <Badge variant="secondary">
          {SURFACE_DISPLAY_LABELS[optedLinkSurface]}
        </Badge>
      </div>
    </div>
  )
}
