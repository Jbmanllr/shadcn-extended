"use client"

import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeHoverCard,
  SysthemeHoverCardBody,
  SysthemeHoverCardClose,
  SysthemeHoverCardContent,
  SysthemeHoverCardDescription,
  SysthemeHoverCardFooter,
  SysthemeHoverCardHeader,
  SysthemeHoverCardTitle,
  SysthemeHoverCardTrigger,
  SysthemeLinkHoverCard,
  type SysthemeHoverCardSurface,
} from "@/components/ui/systheme-hover-card"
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
  Record<SysthemeHoverCardSurface, string>
> = {
  "hover-card": "HoverCard",
  popover: "Popover",
  drawer: "Drawer",
  sheet: "Sheet",
}

function getInteractionCue(
  surface: SysthemeHoverCardSurface,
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

export function SysthemeHoverCardDemo() {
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

  const entitySurface: SysthemeHoverCardSurface =
    inheritedStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : inheritedStage1.surface

  const nativeLinkSurface: SysthemeHoverCardSurface = "hover-card"
  const isNativeLinkDirectTouch = isCoarse

  const optedLinkSurface: SysthemeHoverCardSurface =
    explicitMdStage1.surface === "hover-card" && isCoarse
      ? "popover"
      : explicitMdStage1.surface

  return (
    <div className="flex w-full flex-col divide-y divide-border rounded-lg border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex flex-col gap-1">
          <SysthemeHoverCard>
            <SysthemeHoverCardTrigger render={<Button variant="outline" />}>
              @ada_lovelace
            </SysthemeHoverCardTrigger>
            <SysthemeHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <SysthemeHoverCardHeader>
                <SysthemeHoverCardTitle>Ada Lovelace</SysthemeHoverCardTitle>
                <SysthemeHoverCardDescription>
                  Analytical Engine researcher
                </SysthemeHoverCardDescription>
              </SysthemeHoverCardHeader>
              <SysthemeHoverCardBody>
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
              </SysthemeHoverCardBody>
              <SysthemeHoverCardFooter>
                <SysthemeHoverCardClose render={<Button variant="outline" />}>
                  Close
                </SysthemeHoverCardClose>
              </SysthemeHoverCardFooter>
            </SysthemeHoverCardContent>
          </SysthemeHoverCard>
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
          <SysthemeLinkHoverCard>
            <SysthemeHoverCardTrigger
              href="https://base-ui.com"
              target="_blank"
              rel="noreferrer"
            >
              <span className="text-sm font-medium text-foreground underline underline-offset-4">
                Base UI Docs (native touch)
              </span>
            </SysthemeHoverCardTrigger>
            <SysthemeHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <SysthemeHoverCardHeader>
                <SysthemeHoverCardTitle>Base UI</SysthemeHoverCardTitle>
                <SysthemeHoverCardDescription>
                  Unstyled accessible React primitives
                </SysthemeHoverCardDescription>
              </SysthemeHoverCardHeader>
              <SysthemeHoverCardBody>
                <p className="text-sm text-muted-foreground">
                  Hover on desktop to preview; coarse touch taps follow the link
                  directly without a double-tap trap.
                </p>
              </SysthemeHoverCardBody>
            </SysthemeHoverCardContent>
          </SysthemeLinkHoverCard>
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
          <SysthemeLinkHoverCard responsive="md" coarseSurface="popover">
            <SysthemeHoverCardTrigger
              href="https://ui.shadcn.com"
              target="_blank"
              rel="noreferrer"
            >
              <span className="text-sm font-medium text-foreground underline underline-offset-4">
                shadcn/ui Docs (touch preview)
              </span>
            </SysthemeHoverCardTrigger>
            <SysthemeHoverCardContent
              side="top"
              className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
            >
              <SysthemeHoverCardHeader>
                <SysthemeHoverCardTitle>shadcn/ui</SysthemeHoverCardTitle>
                <SysthemeHoverCardDescription>
                  Open-source component distribution system
                </SysthemeHoverCardDescription>
              </SysthemeHoverCardHeader>
              <SysthemeHoverCardBody>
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
              </SysthemeHoverCardBody>
              <SysthemeHoverCardFooter>
                <SysthemeHoverCardClose render={<Button variant="outline" />}>
                  Close
                </SysthemeHoverCardClose>
              </SysthemeHoverCardFooter>
            </SysthemeHoverCardContent>
          </SysthemeLinkHoverCard>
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
              <SysthemeHoverCardTrigger
                key={member.handle}
                handle={teamHandle}
                id={`hover-member-${member.handle.slice(1)}`}
                payload={member}
                render={<Button variant="outline" size="sm" />}
              >
                {member.handle}
              </SysthemeHoverCardTrigger>
            ))}
          </div>
          <SysthemeHoverCard
            handle={teamHandle}
            sheetSurface={sheetSurface}
            responsive={{ base: "drawer", sm: "sheet", md: "hover-card" }}
            coarseSurface="popover"
            modal={{ popover: true, drawer: true, sheet: true }}
          >
            {({ payload }) => (
              <SysthemeHoverCardContent
                side="top"
                showCloseButton={{ drawer: false, sheet: true }}
                className="data-[surface=hover-card]:w-80 data-[surface=popover]:w-80"
              >
                <SysthemeHoverCardHeader>
                  <SysthemeHoverCardTitle>
                    {payload?.name ?? "Team member"}
                  </SysthemeHoverCardTitle>
                  <SysthemeHoverCardDescription>
                    {payload?.role ?? "Detached handle preview"}
                  </SysthemeHoverCardDescription>
                </SysthemeHoverCardHeader>
                <SysthemeHoverCardBody>
                  <p className="text-sm text-muted-foreground">
                    Shared detached handle with explicit modal Popover and
                    per-Surface close button control.
                  </p>
                </SysthemeHoverCardBody>
                <SysthemeHoverCardFooter>
                  <SysthemeHoverCardClose render={<Button variant="outline" />}>
                    Close
                  </SysthemeHoverCardClose>
                </SysthemeHoverCardFooter>
              </SysthemeHoverCardContent>
            )}
          </SysthemeHoverCard>
          <span className="text-xs text-muted-foreground">
            Detached handle (modal Popover on coarse, Drawer/Sheet on narrow)
          </span>
        </div>
        <Badge variant="outline">Detached</Badge>
      </div>
    </div>
  )
}
