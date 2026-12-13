"use client"

import type { ComponentProps, ReactElement } from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { MinusIcon } from "lucide-react"

import { Checkbox as StockCheckbox } from "@/components/ui/checkbox"

export type CheckboxProps = ComponentProps<typeof StockCheckbox>

function CheckboxRoot({
  render,
  ...props
}: ComponentProps<"span"> & { render?: ReactElement }) {
  return useRender({ defaultTagName: "span", render, props })
}

/** A stock Checkbox with a distinct indicator for partial selections. */
export function Checkbox({ render, className, ...props }: CheckboxProps) {
  return (
    <StockCheckbox
      {...props}
      render={(root, state) => {
        const merged = {
          ...root,
          className: cn(
            root.className,
            typeof className === "function" ? className(state) : className,
          ),
          children: state.indeterminate ? (
            <MinusIcon
              aria-hidden="true"
              className="size-3.5 text-foreground"
            />
          ) : (
            root.children
          ),
        }
        return typeof render === "function" ? (
          render(merged, state)
        ) : (
          <CheckboxRoot {...merged} render={render} />
        )
      }}
    />
  )
}
