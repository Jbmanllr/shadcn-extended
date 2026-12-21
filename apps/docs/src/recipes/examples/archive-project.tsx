// #fold
"use client"

import { useRef, useState } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/shadcn-extended/alert-drawer"
import { Button } from "@/components/ui/button"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
// #endfold

export function ArchiveProject({ project = "Atlas" }: { project?: string }) {
  const [archived, setArchived] = useState(false)
  const overlay = useAdaptiveOverlay()
  const cancel = useRef<HTMLButtonElement>(null)
  const trigger = (
    <Button variant="outline" className="min-h-11">
      Archive project
    </Button>
  )
  const question = "Archive " + project + "?"
  const description =
    "This removes the project from the active list. You can restore it later."
  const cancelProps = {
    ref: cancel,
    "data-adaptive-focus": "cancel",
    className: "min-h-11",
  }
  const archiveProps = {
    "data-adaptive-focus": "archive",
    variant: "destructive",
    className: "min-h-11",
    onClick() {
      setArchived(true)
      overlay.close()
    },
  } as const
  const content = { ...overlay.content, initialFocus: cancel }
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <output className="text-sm">
        {project} is {archived ? "archived" : "active"}
      </output>
      <Adaptive
        overlay={overlay}
        base={
          <AlertDrawer {...overlay.root}>
            <AlertDrawerTrigger
              {...overlay.trigger}
              data-surface="drawer"
              data-edge="bottom"
              render={trigger}
            />
            <AlertDrawerContent
              {...content}
              className="max-h-[calc(100dvh-1rem)]"
            >
              <AlertDrawerHeader className="shrink overflow-y-auto pb-4">
                <AlertDrawerTitle>{question}</AlertDrawerTitle>
                <AlertDrawerDescription>{description}</AlertDrawerDescription>
              </AlertDrawerHeader>
              <AlertDrawerFooter>
                <AlertDrawerCancel {...cancelProps}>Cancel</AlertDrawerCancel>
                <AlertDrawerAction {...archiveProps}>Archive</AlertDrawerAction>
              </AlertDrawerFooter>
            </AlertDrawerContent>
          </AlertDrawer>
        }
        md={
          <AlertDialog {...overlay.root}>
            <AlertDialogTrigger
              {...overlay.trigger}
              data-surface="alert-dialog"
              render={trigger}
            />
            <AlertDialogContent
              {...content}
              className="max-h-[90dvh] grid-rows-[minmax(0,1fr)_auto]"
            >
              <AlertDialogHeader className="overflow-y-auto">
                <AlertDialogTitle>{question}</AlertDialogTitle>
                <AlertDialogDescription>{description}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel {...cancelProps}>Cancel</AlertDialogCancel>
                <AlertDialogAction {...archiveProps}>Archive</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        }
      />
      {archived && (
        <Button
          variant="link"
          className="min-h-11"
          onClick={() => setArchived(false)}
        >
          Restore
        </Button>
      )}
    </div>
  )
}
