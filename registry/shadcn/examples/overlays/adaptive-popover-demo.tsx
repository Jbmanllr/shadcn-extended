"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptivePopover,
  AdaptivePopoverBody,
  AdaptivePopoverClose,
  AdaptivePopoverContent,
  AdaptivePopoverDescription,
  AdaptivePopoverFooter,
  AdaptivePopoverHeader,
  AdaptivePopoverTitle,
  AdaptivePopoverTrigger,
} from "@/components/ui/adaptive-popover"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

export function AdaptivePopoverDemo() {
  const [width, setWidth] = useState("100%")
  const [height, setHeight] = useState("25px")
  const id = useId()

  return (
    <AdaptivePopover
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
    >
      <AdaptivePopoverTrigger render={<Button variant="outline" />}>
        Dimensions
      </AdaptivePopoverTrigger>
      <AdaptivePopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-80"
      >
        <AdaptivePopoverHeader>
          <AdaptivePopoverTitle>Dimensions</AdaptivePopoverTitle>
          <AdaptivePopoverDescription>
            Set the dimensions for the layer.
          </AdaptivePopoverDescription>
        </AdaptivePopoverHeader>
        <AdaptivePopoverBody>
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
        </AdaptivePopoverBody>
        <AdaptivePopoverFooter>
          <AdaptivePopoverClose render={<Button variant="outline" />}>
            Done
          </AdaptivePopoverClose>
        </AdaptivePopoverFooter>
      </AdaptivePopoverContent>
    </AdaptivePopover>
  )
}
