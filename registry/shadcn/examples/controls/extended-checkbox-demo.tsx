"use client"

import { useId, useState } from "react"

import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Checkbox } from "@/components/ui/shadcn-extended/checkbox"

const reports = ["Weekly summary", "Monthly review", "Quarterly trends"]

export function ExtendedCheckboxDemo() {
  const id = useId()
  const [selected, setSelected] = useState([reports[0]])
  const all = selected.length === reports.length

  return (
    <FieldSet className="w-full max-w-xs">
      <FieldLegend>Email reports</FieldLegend>
      <FieldGroup>
        <Field orientation="horizontal">
          <Checkbox
            id={id}
            aria-labelledby={`${id}-label`}
            checked={all}
            indeterminate={!all && selected.length > 0}
            onCheckedChange={(checked) => setSelected(checked ? reports : [])}
          />
          <FieldLabel id={`${id}-label`} htmlFor={id}>
            All reports
          </FieldLabel>
        </Field>
        <div className="ps-7">
          <FieldGroup>
            {reports.map((report, index) => (
              <Field key={report} orientation="horizontal">
                <Checkbox
                  id={`${id}-${index}`}
                  aria-labelledby={`${id}-${index}-label`}
                  checked={selected.includes(report)}
                  onCheckedChange={(checked) =>
                    setSelected((current) =>
                      checked
                        ? [...current, report]
                        : current.filter((entry) => entry !== report),
                    )
                  }
                />
                <FieldLabel
                  id={`${id}-${index}-label`}
                  htmlFor={`${id}-${index}`}
                >
                  {report}
                </FieldLabel>
              </Field>
            ))}
          </FieldGroup>
        </div>
      </FieldGroup>
    </FieldSet>
  )
}
