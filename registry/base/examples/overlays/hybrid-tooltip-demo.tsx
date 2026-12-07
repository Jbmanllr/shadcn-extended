"use client"

import { useState } from "react"
import { cn } from "cn"
import { ArchiveIcon, ExternalLinkIcon, InfoIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import { useInputCapability } from "@/hooks/use-input-capability"

const DOCS_ACTION_LINK = (
  <a
    href="#hybrid-tooltip-docs"
    className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
  />
)

export function HybridTooltipDemo() {
  const [archiveCount, setArchiveCount] = useState(0)
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  return (
    <HybridTooltipProvider delay={200} closeDelay={0}>
      <div className="flex w-full flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-foreground">
              Input Capability:
            </span>
            <Badge variant={isCoarse ? "default" : "secondary"}>
              {isCoarse ? "coarse (touch)" : "fine (hover)"}
            </Badge>
          </div>
          <span className="text-muted-foreground">
            Responds to pointer capability, not viewport width — switch to
            Coarse Pointer above to compare.
          </span>
        </div>

        <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
          <div className="flex flex-col gap-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-foreground">
                  Billing cycle
                </span>
                <HybridTooltip>
                  <HybridTooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label="Billing cycle details"
                        className={cn(
                          "any-pointer-coarse:size-11",
                          isCoarse && "size-11",
                        )}
                      />
                    }
                  >
                    <InfoIcon aria-hidden="true" />
                  </HybridTooltipTrigger>
                  <HybridTooltipContent>
                    Invoices renew on the first day of each billing period.
                  </HybridTooltipContent>
                </HybridTooltip>
              </div>
              <Badge variant={isCoarse ? "default" : "secondary"}>
                {isCoarse ? "Popover" : "Tooltip"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Dedicated infotip (<code>HybridTooltip</code>, auto): hover or
              focus on mouse; becomes a tap-to-toggle Popover on touch since
              touchscreens lack hover.
            </p>
          </div>

          <div className="flex flex-col gap-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <HybridTooltip surface="popover">
                <HybridTooltipTrigger
                  render={<Button variant="outline" size="sm" />}
                >
                  <InfoIcon data-icon="inline-start" aria-hidden="true" />
                  Essential info
                </HybridTooltipTrigger>
                <HybridTooltipContent>
                  Opens on both hover and tap across fine and coarse pointers.
                </HybridTooltipContent>
              </HybridTooltip>
              <Badge variant="secondary">Popover</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Always dual-modality (<code>surface=&quot;popover&quot;</code>):
              opens on hover and click/tap on every device; dismisses on outside
              tap or Escape.
            </p>
          </div>

          <div className="flex flex-col gap-2 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <HybridActionTooltip>
                  <HybridTooltipTrigger
                    render={
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setArchiveCount((count) => count + 1)}
                      />
                    }
                  >
                    <ArchiveIcon data-icon="inline-start" aria-hidden="true" />
                    {`Archive (${archiveCount})`}
                  </HybridTooltipTrigger>
                  <HybridTooltipContent>
                    Move selected items to the archive
                  </HybridTooltipContent>
                </HybridActionTooltip>

                <HybridActionTooltip>
                  <HybridTooltipTrigger
                    nativeButton={false}
                    render={DOCS_ACTION_LINK}
                  >
                    Documentation
                    <ExternalLinkIcon
                      data-icon="inline-end"
                      aria-hidden="true"
                    />
                  </HybridTooltipTrigger>
                  <HybridTooltipContent>
                    Open the hybrid tooltip reference
                  </HybridTooltipContent>
                </HybridActionTooltip>
              </div>
              <Badge variant="outline">Tooltip (locked)</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Tap-safe actions (<code>HybridActionTooltip</code>): stays a
              Tooltip on touch so tapping immediately triggers the action or
              link instead of opening a popup.
            </p>
          </div>
        </div>
      </div>
    </HybridTooltipProvider>
  )
}
