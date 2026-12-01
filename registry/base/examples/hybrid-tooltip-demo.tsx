"use client"

import { useState, type ComponentProps } from "react"
import { ArchiveIcon, ExternalLinkIcon, InfoIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"

function DemoActionLink(props: ComponentProps<"a">) {
  return (
    <a
      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-sm font-medium text-foreground transition hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      {...props}
    />
  )
}

/**
 * Runnable demo showcasing `HybridTooltip` (`surface="auto"` and
 * `surface="popover"`), `HybridActionTooltip` on an action button and
 * `<a href>` link, and `HybridTooltipProvider` warmup/delay interop.
 */
export function HybridTooltipDemo() {
  const [archiveCount, setArchiveCount] = useState(0)

  return (
    <HybridTooltipProvider delay={200} closeDelay={0}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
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
                />
              }
            >
              <InfoIcon />
            </HybridTooltipTrigger>
            <HybridTooltipContent>
              Invoices renew on the first day of each billing period.
            </HybridTooltipContent>
          </HybridTooltip>
        </div>

        <HybridTooltip surface="popover">
          <HybridTooltipTrigger render={<Button variant="outline" size="sm" />}>
            <InfoIcon data-icon="inline-start" />
            Essential info
          </HybridTooltipTrigger>
          <HybridTooltipContent>
            Opens on both hover and tap across fine and coarse pointers.
          </HybridTooltipContent>
        </HybridTooltip>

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
            <ArchiveIcon data-icon="inline-start" />
            {`Archive (${archiveCount})`}
          </HybridTooltipTrigger>
          <HybridTooltipContent>
            Move selected items to the archive
          </HybridTooltipContent>
        </HybridActionTooltip>

        <HybridActionTooltip>
          <HybridTooltipTrigger
            nativeButton={false}
            render={<DemoActionLink href="#hybrid-tooltip-docs" />}
          >
            Documentation
            <ExternalLinkIcon className="size-3.5" aria-hidden="true" />
          </HybridTooltipTrigger>
          <HybridTooltipContent>
            Open the hybrid tooltip reference
          </HybridTooltipContent>
        </HybridActionTooltip>
      </div>
    </HybridTooltipProvider>
  )
}
