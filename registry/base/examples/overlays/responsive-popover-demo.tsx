"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

export function ResponsivePopoverDemo() {
  const [width, setWidth] = useState("100%")
  const [height, setHeight] = useState("25px")
  const id = useId()

  return (
    <ResponsivePopover responsive={THREE_WAY_RESPONSIVE}>
      <ResponsivePopoverTrigger render={<Button variant="outline" />}>
        Dimensions
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-80"
      >
        <ResponsivePopoverHeader>
          <ResponsivePopoverTitle>Dimensions</ResponsivePopoverTitle>
          <ResponsivePopoverDescription>
            Set the dimensions for the layer.
          </ResponsivePopoverDescription>
        </ResponsivePopoverHeader>
        <ResponsivePopoverBody>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-width`}>Width</FieldLabel>
              <Input
                id={`${id}-width`}
                name="width"
                autoComplete="off"
                spellCheck={false}
                value={width}
                onChange={(event) => setWidth(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-height`}>Height</FieldLabel>
              <Input
                id={`${id}-height`}
                name="height"
                autoComplete="off"
                spellCheck={false}
                value={height}
                onChange={(event) => setHeight(event.target.value)}
              />
            </Field>
          </FieldGroup>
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
