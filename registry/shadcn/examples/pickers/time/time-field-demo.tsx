"use client"

import { useId, useState } from "react"
import { Time } from "@internationalized/date"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldTitle } from "@/components/ui/field"
import { TimeField } from "@/components/ui/shadcn-extended/time-field"

export function TimeFieldDemo() {
  const id = useId()
  const [submitted, setSubmitted] = useState("")
  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4"
      onReset={() => setSubmitted("")}
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        setSubmitted(
          `Delivery ${data.get("delivery")} · Dispatch ${data.get("dispatch")}`,
        )
      }}
    >
      <Field>
        <FieldTitle id={`${id}-delivery`}>Delivery time</FieldTitle>
        <TimeField
          aria-labelledby={`${id}-delivery`}
          aria-describedby={`${id}-hours`}
          name="delivery"
          locale="en-US"
          defaultValue={new Time(15, 30)}
          minValue={new Time(9)}
          maxValue={new Time(18)}
          isRequired
        />
        <FieldDescription id={`${id}-hours`}>
          Choose a time between 9 AM and 6 PM.
        </FieldDescription>
      </Field>
      <Field>
        <FieldTitle id={`${id}-dispatch`}>Dispatch time</FieldTitle>
        <TimeField
          aria-labelledby={`${id}-dispatch`}
          name="dispatch"
          defaultValue={new Time(14, 15, 30)}
          hourCycle={24}
          granularity="second"
          isRequired
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Save times</Button>
        <Button type="reset" variant="outline">
          Reset
        </Button>
      </div>
      {submitted && (
        <output className="text-sm tabular-nums">{submitted}</output>
      )}
    </form>
  )
}
