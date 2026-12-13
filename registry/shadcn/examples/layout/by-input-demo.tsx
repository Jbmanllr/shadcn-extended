"use client"

import { MousePointerIcon, SmartphoneIcon } from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import { Kbd } from "@/components/ui/kbd"

export function ByInputDemo() {
  const [savedCount, setSavedCount] = useState(0)

  return (
    <div className="flex w-full max-w-xl flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-sm font-medium text-foreground">
            Pointer-aware toolbar
          </h4>
          <p className="text-xs text-muted-foreground">
            Branches strictly by Input Capability with zero Breakpoint engine
            code.
          </p>
        </div>

        <ByInput
          fine={
            <Badge variant="outline">
              <MousePointerIcon data-icon="inline-start" aria-hidden="true" />
              Fine pointer
            </Badge>
          }
          coarse={
            <Badge variant="secondary">
              <SmartphoneIcon data-icon="inline-start" aria-hidden="true" />
              Coarse pointer
            </Badge>
          }
        />
      </div>

      <ByInput
        fine={
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-xs text-foreground/75">
            <span>Compact desktop controls with keyboard hints</span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSavedCount((n) => n + 1)}
              >
                Save draft
                <Kbd className="ml-1">
                  <span className="text-foreground">⌘S</span>
                </Kbd>
              </Button>
            </div>
          </div>
        }
        coarse={
          <div className="flex flex-col gap-2 rounded-md bg-muted p-3 text-xs text-foreground/75">
            <span>
              Touch-friendly 44 px tap target with no hidden hover actions
            </span>
            <Button
              type="button"
              className="min-h-11 w-full"
              onClick={() => setSavedCount((n) => n + 1)}
            >
              Tap to save draft
            </Button>
          </div>
        }
      />

      <p className="text-xs text-muted-foreground">
        {savedCount > 0
          ? `Draft saved ${savedCount} time${savedCount === 1 ? "" : "s"}.`
          : "Toggle Input Capability in the preview toolbar or test on a touch device."}
      </p>
    </div>
  )
}
