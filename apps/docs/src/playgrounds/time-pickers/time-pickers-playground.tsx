"use client"

import { useEffect, useState } from "react"
import { ArrowLeftIcon, KeyboardIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { useInputCapability } from "@/hooks/use-input-capability"
import { useCompiledBreakpointValue } from "@/hooks/use-responsive-surface"
import type {
  Breakpoint,
  CompiledBreakpointTable,
} from "@/lib/responsive-engine"

import { OptionGroup, type OptionGroupItem } from "../option-group"
import {
  AdaptiveDrawerCompositionSection,
  type VirtualKeyboardInsetChoice,
} from "./time-pickers-playground-adaptive"
import { DateTimeWorkbenchSection } from "./time-pickers-playground-datetime"
import { TimeWorkbenchSection } from "./time-pickers-playground-time"

const OSK_OPTIONS: readonly OptionGroupItem<VirtualKeyboardInsetChoice>[] = [
  { value: "0", label: "OSK Closed (0px)" },
  { value: "280", label: "Simulate OSK (280px)" },
  { value: "320", label: "iPhone OSK (320px)" },
]

const BREAKPOINT_TABLE: CompiledBreakpointTable<Breakpoint> = {
  table: {
    base: "base",
    sm: "sm",
    md: "md",
    lg: "lg",
    xl: "xl",
    "2xl": "2xl",
  },
  transitions: ["sm", "md", "lg", "xl", "2xl"],
}

function parseInsetPx(choice: VirtualKeyboardInsetChoice): number {
  switch (choice) {
    case "0":
      return 0
    case "280":
      return 280
    case "320":
      return 320
  }
}

export interface TimePickersPlaygroundProps {
  readonly onBackToShowcase: () => void
  readonly backLabel?: string
  readonly asMain?: boolean
}

export function TimePickersPlayground({
  onBackToShowcase,
  backLabel = "Back to Showcase",
  asMain = true,
}: TimePickersPlaygroundProps) {
  const breakpoint = useCompiledBreakpointValue(BREAKPOINT_TABLE)
  const inputCapability = useInputCapability()
  const [oskChoice, setOskChoice] = useState<VirtualKeyboardInsetChoice>("0")
  const oskInsetPx = parseInsetPx(oskChoice)

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return
    }
    const root = document.documentElement
    const previousDescriptor = Object.getOwnPropertyDescriptor(
      window.navigator,
      "virtualKeyboard",
    )

    if (oskInsetPx === 0) {
      delete root.dataset.playgroundOskActive
      root.style.removeProperty("--drawer-keyboard-inset")
      return
    }

    root.dataset.playgroundOskActive = "true"
    root.style.setProperty("--drawer-keyboard-inset", `${oskInsetPx}px`)
    const styleEl = document.createElement("style")
    styleEl.dataset.playgroundOskStyle = ""
    styleEl.textContent = `[data-playground-osk-active="true"] [data-slot="drawer-popup"], [data-playground-osk-active="true"] [data-slot="drawer-content"] { --drawer-keyboard-inset: ${oskInsetPx}px !important; }`
    document.head.appendChild(styleEl)
    Object.defineProperty(window.navigator, "virtualKeyboard", {
      configurable: true,
      value: { boundingRect: { height: oskInsetPx } },
    })
    window.dispatchEvent(new Event("resize"))

    return () => {
      styleEl.remove()
      delete root.dataset.playgroundOskActive
      root.style.removeProperty("--drawer-keyboard-inset")
      if (previousDescriptor !== undefined) {
        Object.defineProperty(
          window.navigator,
          "virtualKeyboard",
          previousDescriptor,
        )
      } else {
        Reflect.deleteProperty(window.navigator, "virtualKeyboard")
      }
      window.dispatchEvent(new Event("resize"))
    }
  }, [oskInsetPx])

  const headerContent = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onBackToShowcase}
        >
          <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
          {backLabel}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" data-testid="time-playground-breakpoint">
            Breakpoint: {breakpoint}
          </Badge>
          <Badge
            variant="outline"
            data-testid="time-playground-input-capability"
          >
            Input Capability: {inputCapability}
          </Badge>
          <Badge
            variant={oskInsetPx > 0 ? "default" : "secondary"}
            data-testid="time-playground-osk-badge"
          >
            VirtualKeyboardProvider inset: {oskInsetPx}px
          </Badge>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Time Pickers &amp; DateTime/DST Playground
        </h1>
        <p className="text-sm text-muted-foreground">
          Interactive harness for Pass 1 and Pass 2 real-iPhone Safari
          verification and desktop testing across Wall Time, Time Range,
          DateTime, DST Disambiguation, and VirtualKeyboardProvider Drawer
          clearance.
        </p>
      </div>
    </>
  )

  const bodyContent = (
    <>
      <section
        aria-label="Time Pickers Playground — VirtualKeyboardProvider simulator"
        className="flex flex-col gap-3"
      >
        <Card>
          <CardHeader>
            <CardTitle>
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <KeyboardIcon className="size-4" aria-hidden="true" />
                VirtualKeyboardProvider Simulator
              </h2>
            </CardTitle>
            <CardDescription>
              DrawerKeyboardShell wraps DrawerContent in
              Drawer.VirtualKeyboardProvider. Simulate --drawer-keyboard-inset
              on desktop for the Adaptive Drawer Composition section below, or
              tap the coarse-safe input on iPhone Safari to verify native bottom
              clearance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-4">
              <OptionGroup
                ariaLabel="Time Pickers Playground virtual keyboard simulator"
                value={oskChoice}
                options={OSK_OPTIONS}
                wrap
                onValueChange={setOskChoice}
              />
              <Input
                type="text"
                aria-label="Time Pickers Playground Safari OSK probe input"
                placeholder="Tap to test native Safari OSK (>= 16 px coarse)"
                className="w-72 max-w-full"
              />
            </div>
          </CardContent>
        </Card>
      </section>

      <Separator />

      <AdaptiveDrawerCompositionSection
        oskChoice={oskChoice}
        oskInsetPx={oskInsetPx}
        onOskChoiceChange={setOskChoice}
      />

      <Separator />

      <TimeWorkbenchSection />

      <Separator />

      <DateTimeWorkbenchSection />
    </>
  )

  return (
    <div
      data-testid="time-pickers-playground-root"
      className="min-h-dvh bg-background text-foreground"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
        {asMain ? (
          <header className="flex flex-col gap-3">{headerContent}</header>
        ) : (
          <div className="flex flex-col gap-3">{headerContent}</div>
        )}

        {asMain ? (
          <main
            aria-label="Time Pickers Playground"
            className="flex flex-col gap-6"
          >
            {bodyContent}
          </main>
        ) : (
          <div className="flex flex-col gap-6">{bodyContent}</div>
        )}
      </div>
    </div>
  )
}
