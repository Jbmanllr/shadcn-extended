"use client"

import { cn } from "cn"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

export interface OptionGroupItem<TValue extends string> {
  readonly value: TValue
  readonly label: string
}

export interface OptionGroupProps<TValue extends string> {
  readonly ariaLabel: string
  readonly value: TValue
  readonly options: readonly OptionGroupItem<TValue>[]
  readonly disabled?: boolean
  readonly wrap?: boolean
  readonly onValueChange: (next: TValue) => void
}

export function OptionGroup<TValue extends string>({
  ariaLabel,
  value,
  options,
  disabled = false,
  wrap = false,
  onValueChange,
}: OptionGroupProps<TValue>) {
  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      spacing={wrap ? 1 : 0}
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn(wrap && "max-w-full flex-wrap")}
      value={[value]}
      onValueChange={(next) => {
        const picked = next[0]
        const matched = options.find((opt) => opt.value === picked)
        if (matched !== undefined) {
          onValueChange(matched.value)
        }
      }}
    >
      {options.map((opt) => (
        <ToggleGroupItem key={opt.value} value={opt.value}>
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
