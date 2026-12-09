"use client"

import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemePopover,
  SysthemePopoverBody,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverFooter,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
} from "@/components/ui/systheme-popover"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

export function SysthemePopoverDemo() {
  const [width, setWidth] = useState("100%")
  const [height, setHeight] = useState("25px")
  const id = useId()

  return (
    <SysthemePopover
      responsive={THREE_WAY_RESPONSIVE}
      sheetSurface={sheetSurface}
    >
      <SysthemePopoverTrigger render={<Button variant="outline" />}>
        Dimensions
      </SysthemePopoverTrigger>
      <SysthemePopoverContent
        align="start"
        side="bottom"
        sideOffset={6}
        className="lg:w-80"
      >
        <SysthemePopoverHeader>
          <SysthemePopoverTitle>Dimensions</SysthemePopoverTitle>
          <SysthemePopoverDescription>
            Set the dimensions for the layer.
          </SysthemePopoverDescription>
        </SysthemePopoverHeader>
        <SysthemePopoverBody>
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
        </SysthemePopoverBody>
        <SysthemePopoverFooter>
          <SysthemePopoverClose render={<Button variant="outline" />}>
            Done
          </SysthemePopoverClose>
        </SysthemePopoverFooter>
      </SysthemePopoverContent>
    </SysthemePopover>
  )
}
