"use client"

import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveHoverCard,
  AdaptiveHoverCardBody,
  AdaptiveHoverCardClose,
  AdaptiveHoverCardContent,
  AdaptiveHoverCardDescription,
  AdaptiveHoverCardFooter,
  AdaptiveHoverCardHeader,
  AdaptiveHoverCardTitle,
  AdaptiveHoverCardTrigger,
  AdaptiveLinkHoverCard,
  type AdaptiveHoverCardSurface,
} from "@/components/ui/adaptive-hover-card"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

interface TeamMemberPayload {
  readonly handle: string
  readonly name: string
  readonly role: string
}

const TEAM_MEMBERS: readonly TeamMemberPayload[] = [
  {
    handle: "@grace_hopper",
    name: "Grace Hopper",
    role: "Compiler architecture & COBOL pioneer",
  },
  {
    handle: "@alan_turing",
    name: "Alan Turing",
    role: "Foundations of computation & cryptography",
  },
]

const SURFACE_DISPLAY_LABELS: Readonly<
  Record<AdaptiveHoverCardSurface, string>
> = {
  "hover-card": "HoverCard",
  popover: "Popover",
  drawer: "Drawer",
  sheet: "Sheet",
}

function getInteractionCue(
  surface: AdaptiveHoverCardSurface,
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

export function AdaptiveHoverCardDemo() {
  const [teamHandle] = useState(() =>
    createAdaptiveOverlayHandle<TeamMemberPayload>(),
  )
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

  const entitySurface: AdaptiveHoverCardSurface =
    inheritedStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : inheritedStage1.surface

  const nativeLinkSurface: AdaptiveHoverCardSurface = "hover-card"
  const isNativeLinkDirectTouch = isCoarse

  const optedLinkSurface: AdaptiveHoverCardSurface =
    explicitMdStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : explicitMdStage1.surface

  return (
    <div className="flex w-full flex-col divide-y divide-border rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
          <AdaptiveHoverCard>
            <AdaptiveHoverCardTrigger render={<Button variant="outline" />}>
              @ada_lovelace
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <AdaptiveHoverCardHeader>
                <AdaptiveHoverCardTitle>Ada Lovelace</AdaptiveHoverCardTitle>
                <AdaptiveHoverCardDescription>
                  Analytical Engine researcher
                </AdaptiveHoverCardDescription>
              </AdaptiveHoverCardHeader>
              <AdaptiveHoverCardBody>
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
              </AdaptiveHoverCardBody>
              <AdaptiveHoverCardFooter>
                <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                  Close
                </AdaptiveHoverCardClose>
              </AdaptiveHoverCardFooter>
            </AdaptiveHoverCardContent>
          </AdaptiveHoverCard>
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
          <AdaptiveLinkHoverCard>
            <AdaptiveHoverCardTrigger
              href="https://base-ui.com"
              target="_blank"
              rel="noreferrer"
            >
              <span className="text-sm font-medium text-foreground underline underline-offset-4">
                Base UI Docs (native touch)
              </span>
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <AdaptiveHoverCardHeader>
                <AdaptiveHoverCardTitle>Base UI</AdaptiveHoverCardTitle>
                <AdaptiveHoverCardDescription>
                  Unstyled accessible React primitives
                </AdaptiveHoverCardDescription>
              </AdaptiveHoverCardHeader>
              <AdaptiveHoverCardBody>
                <p className="text-sm text-muted-foreground">
                  Hover on desktop to preview; coarse touch taps follow the link
                  directly without a double-tap trap.
                </p>
              </AdaptiveHoverCardBody>
            </AdaptiveHoverCardContent>
          </AdaptiveLinkHoverCard>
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
          <AdaptiveLinkHoverCard responsive="md" coarseSurface="popover">
            <AdaptiveHoverCardTrigger
              href="https://ui.shadcn.com"
              target="_blank"
              rel="noreferrer"
            >
              <span className="text-sm font-medium text-foreground underline underline-offset-4">
                shadcn/ui Docs (touch preview)
              </span>
            </AdaptiveHoverCardTrigger>
            <AdaptiveHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <AdaptiveHoverCardHeader>
                <AdaptiveHoverCardTitle>shadcn/ui</AdaptiveHoverCardTitle>
                <AdaptiveHoverCardDescription>
                  Open-source component distribution system
                </AdaptiveHoverCardDescription>
              </AdaptiveHoverCardHeader>
              <AdaptiveHoverCardBody>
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
              </AdaptiveHoverCardBody>
              <AdaptiveHoverCardFooter>
                <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                  Close
                </AdaptiveHoverCardClose>
              </AdaptiveHoverCardFooter>
            </AdaptiveHoverCardContent>
          </AdaptiveLinkHoverCard>
          <span className="text-xs text-muted-foreground">
            {getInteractionCue(optedLinkSurface, false)}
          </span>
        </div>
        <Badge variant="secondary">
          {SURFACE_DISPLAY_LABELS[optedLinkSurface]}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            {TEAM_MEMBERS.map((member) => (
              <AdaptiveHoverCardTrigger
                key={member.handle}
                handle={teamHandle}
                id={`hover-member-${member.handle.slice(1)}`}
                payload={member}
                render={<Button variant="outline" size="sm" />}
              >
                {member.handle}
              </AdaptiveHoverCardTrigger>
            ))}
          </div>
          <AdaptiveHoverCard
            handle={teamHandle}
            sheetSurface={sheetSurface}
            responsive={{ base: "drawer", sm: "sheet", md: "hover-card" }}
            coarseSurface="popover"
            modal={{ popover: true, drawer: true, sheet: true }}
          >
            {({ payload }) => (
              <AdaptiveHoverCardContent
                side="top"
                showCloseButton={{ drawer: false, sheet: true }}
                className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
              >
                <AdaptiveHoverCardHeader>
                  <AdaptiveHoverCardTitle>
                    {payload?.name ?? "Team member"}
                  </AdaptiveHoverCardTitle>
                  <AdaptiveHoverCardDescription>
                    {payload?.role ?? "Detached handle preview"}
                  </AdaptiveHoverCardDescription>
                </AdaptiveHoverCardHeader>
                <AdaptiveHoverCardBody>
                  <p className="text-sm text-muted-foreground">
                    Shared detached handle with explicit modal Popover and
                    per-Surface close button control.
                  </p>
                </AdaptiveHoverCardBody>
                <AdaptiveHoverCardFooter>
                  <AdaptiveHoverCardClose render={<Button variant="outline" />}>
                    Close
                  </AdaptiveHoverCardClose>
                </AdaptiveHoverCardFooter>
              </AdaptiveHoverCardContent>
            )}
          </AdaptiveHoverCard>
          <span className="text-xs text-muted-foreground">
            Detached handle (modal Popover on coarse, Drawer/Sheet on narrow)
          </span>
        </div>
        <Badge variant="outline">Detached</Badge>
      </div>
    </div>
  )
}
