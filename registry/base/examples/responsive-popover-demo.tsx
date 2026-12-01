"use client"

import { useState } from "react"
import { Field } from "@base-ui/react/field"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverFooter,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover"

/**
 * Runnable demo showcasing 3-way `ResponsivePopover` adaptation:
 * Drawer (`< sm`), Sheet (`sm` to `< lg`), and Popover Native Surface (`>= lg`).
 */
export function ResponsivePopoverDemo() {
  const [width, setWidth] = useState("100%")
  const [height, setHeight] = useState("25px")

  return (
    <ResponsivePopover
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
    >
      <ResponsivePopoverTrigger render={<Button variant="outline" />}>
        Dimensions
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent align="start" sideOffset={6}>
        <ResponsivePopoverHeader>
          <ResponsivePopoverTitle>Dimensions</ResponsivePopoverTitle>
          <ResponsivePopoverDescription>
            Set the dimensions for the layer.
          </ResponsivePopoverDescription>
        </ResponsivePopoverHeader>
        <ResponsivePopoverBody>
          <div className="flex flex-col gap-3">
            <Field.Root className="flex flex-col gap-1.5">
              <Field.Label className="text-sm font-medium text-foreground">
                Width
              </Field.Label>
              <Input
                value={width}
                onChange={(event) => setWidth(event.target.value)}
              />
            </Field.Root>
            <Field.Root className="flex flex-col gap-1.5">
              <Field.Label className="text-sm font-medium text-foreground">
                Height
              </Field.Label>
              <Input
                value={height}
                onChange={(event) => setHeight(event.target.value)}
              />
            </Field.Root>
          </div>
        </ResponsivePopoverBody>
        <ResponsivePopoverFooter>
          <ResponsivePopoverClose render={<Button variant="outline" />}>
            Done
          </ResponsivePopoverClose>
        </ResponsivePopoverFooter>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  )
}
