"use client"

import { useId, useState } from "react"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/shadcn-extended/drilldown"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"

type SettingsView = "root" | "notifications" | "quiet-hours" | "security"

export function DrilldownDemo() {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dialog",
    responsive: { base: "drawer", sm: "sheet", lg: "dialog" },
  })
  const drilldown = useDrilldown<SettingsView>({ defaultView: "root" })
  const [pushEnabled, setPushEnabled] = useState(true)
  const [quietEnabled, setQuietEnabled] = useState(true)
  const [urgentBypass, setUrgentBypass] = useState(false)
  const [passkeyRequired, setPasskeyRequired] = useState(true)

  const pushSwitchId = useId()
  const quietSwitchId = useId()
  const urgentSwitchId = useId()
  const passkeySwitchId = useId()

  const rootProps = drilldown.bindOverlay(overlay.root)

  const drilldownBody = (
    <Drilldown controller={drilldown}>
      <DrilldownView id="root">
        <div className="flex flex-col gap-1">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
          <DrilldownTrigger to="security">Security</DrilldownTrigger>
        </div>
      </DrilldownView>

      <DrilldownView
        id="notifications"
        title="Notifications"
        description="Choose how alerts reach your devices."
        backLabel="Settings"
      >
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex min-h-11 items-center justify-between gap-3 px-3">
            <Label htmlFor={pushSwitchId}>Push alerts</Label>
            <Switch
              id={pushSwitchId}
              data-adaptive-focus={pushSwitchId}
              checked={pushEnabled}
              onCheckedChange={setPushEnabled}
            />
          </div>
          <DrilldownTrigger to="quiet-hours">Quiet Hours</DrilldownTrigger>
        </div>
      </DrilldownView>

      <DrilldownView
        id="quiet-hours"
        title="Quiet Hours"
        description="Silence non-urgent notifications overnight."
        backLabel="Notifications"
      >
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex min-h-11 items-center justify-between gap-3 px-3">
            <Label htmlFor={quietSwitchId}>Mute after 22:00</Label>
            <Switch
              id={quietSwitchId}
              data-adaptive-focus={quietSwitchId}
              checked={quietEnabled}
              onCheckedChange={setQuietEnabled}
            />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-3 px-3">
            <Label htmlFor={urgentSwitchId}>Allow urgent mentions</Label>
            <Switch
              id={urgentSwitchId}
              data-adaptive-focus={urgentSwitchId}
              checked={urgentBypass}
              onCheckedChange={setUrgentBypass}
            />
          </div>
        </div>
      </DrilldownView>

      <DrilldownView
        id="security"
        title="Security"
        description="Sign-in protection and passkey requirements."
        backLabel="Settings"
      >
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex min-h-11 items-center justify-between gap-3 px-3">
            <Label htmlFor={passkeySwitchId}>Require passkey</Label>
            <Switch
              id={passkeySwitchId}
              data-adaptive-focus={passkeySwitchId}
              checked={passkeyRequired}
              onCheckedChange={setPasskeyRequired}
            />
          </div>
        </div>
      </DrilldownView>
    </Drilldown>
  )

  return (
    <section
      aria-label="Drilldown settings demo"
      className="flex flex-col items-start gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <h4 className="text-sm font-medium text-foreground">
          Adaptive settings stack
        </h4>
        <p className="text-xs text-muted-foreground">
          Press Escape to pop one level at a time; resize across Drawer, Sheet,
          and Dialog while keeping the active sub-view.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Adaptive
          overlay={overlay}
          base={
            <Drawer
              {...rootProps}
              swipeDirection={overlay.drawerSwipeDirection}
              showSwipeHandle
            >
              <DrawerTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open settings
              </DrawerTrigger>
              <DrawerContent {...overlay.content}>
                <DrawerHeader>
                  <DrawerTitle>Settings</DrawerTitle>
                  <DrawerDescription>
                    Manage notifications, quiet hours, and security.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="p-4 pt-2">{drilldownBody}</div>
              </DrawerContent>
            </Drawer>
          }
          sm={
            <Sheet {...rootProps}>
              <SheetTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open settings
              </SheetTrigger>
              <SheetContent {...overlay.content} side={overlay.edge ?? "right"}>
                <SheetHeader>
                  <SheetTitle>Settings</SheetTitle>
                  <SheetDescription>
                    Manage notifications, quiet hours, and security.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 pb-4">{drilldownBody}</div>
              </SheetContent>
            </Sheet>
          }
          lg={
            <Dialog {...rootProps}>
              <DialogTrigger
                {...overlay.trigger}
                render={<Button variant="outline" />}
              >
                Open settings
              </DialogTrigger>
              <DialogContent {...overlay.content}>
                <DialogHeader>
                  <DialogTitle>Settings</DialogTitle>
                  <DialogDescription>
                    Manage notifications, quiet hours, and security.
                  </DialogDescription>
                </DialogHeader>
                {drilldownBody}
              </DialogContent>
            </Dialog>
          }
        />

        <Badge variant="outline">
          {overlay.surface} · {drilldown.currentView}
        </Badge>
      </div>
    </section>
  )
}
