"use client"

import { useState } from "react"
import { parseDate } from "@internationalized/date"

import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldTitle } from "@/components/ui/field"
import { DateField } from "@/components/ui/shadcn-extended/date-field"

export function DateFieldDemo() {
  const [submitted, setSubmitted] = useState("")
  return (
    <form
      className="flex w-full max-w-xs flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(String(new FormData(event.currentTarget).get("birthday")))
      }}
      onReset={() => setSubmitted("")}
    >
      <Field>
        <FieldTitle>Birthday</FieldTitle>
        <DateField
          aria-label="Birthday"
          locale="en-GB"
          name="birthday"
          isRequired
          defaultValue={parseDate("1996-02-29")}
        />
        <FieldDescription>
          Type each part or use the arrow keys to change it.
        </FieldDescription>
      </Field>
      <div className="flex items-center gap-2">
        <Button type="submit">Save date</Button>
        <Button type="reset" variant="outline">
          Reset
        </Button>
        <output className="ms-auto text-sm tabular-nums">{submitted}</output>
      </div>
    </form>
  )
}
