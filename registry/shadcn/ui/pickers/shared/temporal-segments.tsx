"use client"

import { createContext, use, useCallback, useState } from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import {
  DateFieldStateContext,
  DateInput,
  DateSegment,
} from "react-aria-components/DateField"
import { TimeFieldStateContext } from "react-aria-components/TimeField"

import { InputGroup } from "@/components/ui/input-group"

// Node and browsers can use different ICU spaces, notably before AM and PM.
export function normalizeTemporalSpaces(text: string) {
  return text.replace(/[\u00a0\u2009\u202f]/g, " ")
}

type RegisterIncomplete = (node: HTMLDivElement) => () => void
export const IncompleteFieldContext = createContext<RegisterIncomplete | null>(
  null,
)

/** Pickers validate all mounted fields together. A standalone field owns its validation. */
export function useIncompleteField() {
  const registerInPicker = use(IncompleteFieldContext)
  const [incomplete, setIncomplete] = useState(false)
  const registerLocal = useCallback(() => {
    setIncomplete(true)
    return () => setIncomplete(false)
  }, [])
  return { incomplete, registerIncomplete: registerInPicker ?? registerLocal }
}

interface TemporalSegmentsProps {
  focusKey?: string
  className?: string
  registerIncomplete: RegisterIncomplete
}

/** The same input frame and keyboard focus treatment for date and time fields. */
export function TemporalSegments({
  focusKey,
  className,
  registerIncomplete,
}: TemporalSegmentsProps) {
  const date = use(DateFieldStateContext)
  const time = use(TimeFieldStateContext)
  // React Aria retains the previous value while only some segments are filled.
  const editable =
    (date ?? time)?.segments.filter((segment) => segment.isEditable) ?? []
  const incomplete =
    editable.some((segment) => segment.isPlaceholder) &&
    editable.some((segment) => !segment.isPlaceholder)
  const frame = mergeProps<"div">(
    { className },
    {
      role: "presentation",
      className:
        "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 has-data-invalid:border-destructive has-data-invalid:ring-destructive/20 has-data-disabled:opacity-50",
    },
  )
  return (
    <InputGroup {...frame} ref={incomplete ? registerIncomplete : null}>
      <DateInput
        data-slot="input-group-control"
        className="flex h-full w-full items-center overflow-x-auto px-2.5 py-1 text-base tabular-nums md:text-sm any-pointer-coarse:text-base"
      >
        {(segment) => (
          <DateSegment
            segment={segment}
            data-adaptive-focus={
              segment.isEditable && focusKey
                ? `${focusKey}-${segment.type}`
                : undefined
            }
            className="rounded-sm outline-none data-placeholder:text-muted-foreground data-focused:bg-primary data-focused:text-primary-foreground data-[type=literal]:px-px"
          >
            {segment.type === "literal"
              ? normalizeTemporalSpaces(segment.text)
              : undefined}
          </DateSegment>
        )}
      </DateInput>
    </InputGroup>
  )
}
