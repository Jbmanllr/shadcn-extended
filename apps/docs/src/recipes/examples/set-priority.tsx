"use client"

import { useState, type Ref } from "react"
import { Adaptive } from "@/components/ui/adaptive"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const priorities = ["Low", "Normal", "High"].map((value) => ({
  value,
  label: value,
}))

export function SetPriority({
  label = "Priority",
  ref,
}: {
  label?: string
  ref?: Ref<HTMLButtonElement>
}) {
  const [priority, setPriority] = useState("Normal")
  const overlay = useAdaptiveOverlay({
    nativeSurface: "select",
    responsive: { base: "drawer", md: "select" },
    commitMode: "immediate",
  })

  return (
    <form
      className="flex flex-wrap items-center gap-3"
      data-surface={overlay.surface}
    >
      <span className="text-sm font-medium">{label}</span>
      <Select
        {...overlay.getNativeRootProps()}
        name="priority"
        items={priorities}
        value={priority}
        onValueChange={(next) => {
          if (next) setPriority(next)
        }}
      >
        <SelectTrigger
          aria-label={label}
          className="min-h-11 w-40"
          ref={ref}
          render={(props, state) => (
            <button {...props} data-open={state.open || undefined} />
          )}
        >
          <SelectValue />
        </SelectTrigger>
        <Adaptive
          overlay={overlay}
          base={null}
          md={
            <SelectContent {...overlay.content} alignItemWithTrigger={false}>
              {priorities.map(({ value: option }) => (
                <SelectItem
                  key={option}
                  value={option}
                  data-adaptive-focus={option}
                >
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          }
        />
      </Select>
      <Adaptive
        overlay={overlay}
        base={
          <Drawer
            {...overlay.root}
            swipeDirection={overlay.drawerSwipeDirection}
            showSwipeHandle
          >
            <DrawerContent {...overlay.content}>
              <DrawerHeader>
                <DrawerTitle>{label}</DrawerTitle>
              </DrawerHeader>
              <RadioGroup
                aria-label={label}
                className="min-h-0 overflow-auto p-4"
                value={priority}
                onValueChange={(next) => {
                  setPriority(next)
                  overlay.close()
                }}
              >
                {priorities.map(({ value: option }) => (
                  <label
                    key={option}
                    className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
                  >
                    <RadioGroupItem
                      aria-label={option}
                      value={option}
                      data-adaptive-focus={option}
                    />
                    {option}
                  </label>
                ))}
              </RadioGroup>
            </DrawerContent>
          </Drawer>
        }
        md={null}
      />
    </form>
  )
}
