"use client"

import { useRef, useState } from "react"
import { Adaptive } from "@/components/ui/adaptive"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
  AlertDialogDescription,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawer,
  AlertDrawerContent,
  AlertDrawerTitle,
  AlertDrawerTrigger,
  AlertDrawerDescription,
} from "@/components/ui/alert-drawer"
import { Button } from "@/components/ui/button"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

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
  const actions = (
    <div className="flex flex-wrap justify-end gap-2">
      <Button
        ref={cancel}
        data-adaptive-focus="cancel"
        className="min-h-11"
        variant="outline"
        onClick={() => overlay.close()}
      >
        Cancel
      </Button>
      <Button
        className="min-h-11"
        data-adaptive-focus="archive"
        variant="destructive"
        onClick={() => {
          setArchived(true)
          overlay.close()
        }}
      >
        Archive
      </Button>
    </div>
  )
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
            <AlertDrawerContent {...content}>
              <div className="flex min-h-0 flex-col gap-4 overflow-auto p-5">
                <AlertDrawerTitle>{question}</AlertDrawerTitle>
                <AlertDrawerDescription>{description}</AlertDrawerDescription>
                {actions}
              </div>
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
              className="max-h-[90dvh] overflow-auto"
            >
              <AlertDialogTitle>{question}</AlertDialogTitle>
              <AlertDialogDescription>{description}</AlertDialogDescription>
              {actions}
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
