"use client"

import type { ComponentProps } from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DialogContent } from "@/components/ui/dialog"
import {
  DrawerClose,
  DrawerContent,
  DrawerFooter,
} from "@/components/ui/drawer"
import {
  AlertDrawerContent,
  AlertDrawerFooter,
  AlertDrawerHeader,
} from "@/components/ui/shadcn-extended/alert-drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import { SheetContent, SheetFooter } from "@/components/ui/sheet"

export function StudioDrawerCornerClose() {
  return (
    <DrawerClose
      render={
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 end-3"
        />
      }
    >
      <XIcon aria-hidden="true" />
      <span className="sr-only">Close</span>
    </DrawerClose>
  )
}

export function StudioDrawerShellContent(
  props: Omit<ComponentProps<typeof DrawerContent>, "className">,
) {
  return (
    <DrawerContent
      {...props}
      className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
    />
  )
}

export function StudioDrawerKeyboardShellContent(
  props: Omit<ComponentProps<typeof DrawerKeyboardShell>, "className">,
) {
  return (
    <DrawerKeyboardShell
      {...props}
      className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
    />
  )
}

export function StudioDrawerShellKeyboardBody(
  props: Omit<ComponentProps<typeof DrawerKeyboardShellBody>, "className">,
) {
  return (
    <DrawerKeyboardShellBody {...props} className="flex flex-col scroll-py-4" />
  )
}

export function StudioDrawerShellFooter({
  isForm,
  ...props
}: Omit<ComponentProps<typeof DrawerFooter>, "className"> & {
  readonly isForm: boolean
}) {
  return (
    <DrawerFooter
      {...props}
      className={
        isForm
          ? "shrink-0 *:min-h-11 [@media(max-height:24rem)]:flex-row [@media(max-height:24rem)]:flex-wrap [@media(max-height:24rem)]:*:flex-auto"
          : "shrink-0 *:min-h-11"
      }
    />
  )
}

export function StudioSheetShellContent(
  props: Omit<ComponentProps<typeof SheetContent>, "className">,
) {
  return <SheetContent {...props} className="max-h-dvh" />
}

export function StudioSheetShellFooter(
  props: Omit<ComponentProps<typeof SheetFooter>, "className">,
) {
  return <SheetFooter {...props} className="shrink-0 *:min-h-11" />
}

export function StudioDialogShellContent(
  props: Omit<ComponentProps<typeof DialogContent>, "className">,
) {
  return (
    <DialogContent
      {...props}
      className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]"
    />
  )
}

export function StudioAlertDrawerShellContent(
  props: Omit<ComponentProps<typeof AlertDrawerContent>, "className">,
) {
  return (
    <AlertDrawerContent
      {...props}
      className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
    />
  )
}

export function StudioAlertDrawerShellHeader(
  props: Omit<ComponentProps<typeof AlertDrawerHeader>, "className">,
) {
  return (
    <AlertDrawerHeader {...props} className="mb-4 shrink overflow-y-auto" />
  )
}

export function StudioAlertDrawerShellFooter(
  props: Omit<ComponentProps<typeof AlertDrawerFooter>, "className">,
) {
  return <AlertDrawerFooter {...props} className="*:min-h-11" />
}
