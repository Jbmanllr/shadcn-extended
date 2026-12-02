"use client"

import { Fragment, useId, useState } from "react"
import {
  CloudIcon,
  GlobeIcon,
  RotateCcwIcon,
  ServerIcon,
  ShieldCheckIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  ResponsiveSelect,
  ResponsiveSelectApply,
  ResponsiveSelectCancel,
  ResponsiveSelectClear,
  ResponsiveSelectContent,
  ResponsiveSelectDescription,
  ResponsiveSelectFooter,
  ResponsiveSelectGroup,
  ResponsiveSelectHeader,
  ResponsiveSelectItem,
  ResponsiveSelectItemContent,
  ResponsiveSelectItemDescription,
  ResponsiveSelectItemMedia,
  ResponsiveSelectItemTitle,
  ResponsiveSelectLabel,
  ResponsiveSelectReset,
  ResponsiveSelectSeparator,
  ResponsiveSelectTitle,
  ResponsiveSelectTrigger,
  ResponsiveSelectValue,
} from "@/components/ui/responsive-select"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "select",
} as const

interface RegionOption {
  readonly value: string
  readonly label: string
  readonly subtitle: string
  readonly group: "Americas" | "Europe" | "Asia Pacific"
}

const REGIONS: readonly RegionOption[] = [
  {
    value: "us-east-1",
    label: "US East (N. Virginia)",
    subtitle: "Lowest latency for East Coast traffic",
    group: "Americas",
  },
  {
    value: "us-west-2",
    label: "US West (Oregon)",
    subtitle: "Carbon-aware Pacific Northwest cluster",
    group: "Americas",
  },
  {
    value: "ca-central-1",
    label: "Canada (Montreal)",
    subtitle: "Canadian data residency compliant",
    group: "Americas",
  },
  {
    value: "eu-west-1",
    label: "EU West (Dublin)",
    subtitle: "Primary GDPR multi-AZ region",
    group: "Europe",
  },
  {
    value: "eu-central-1",
    label: "EU Central (Frankfurt)",
    subtitle: "Low-latency DACH & Central Europe hub",
    group: "Europe",
  },
  {
    value: "ap-northeast-1",
    label: "Asia Pacific (Tokyo)",
    subtitle: "East Asia edge replica",
    group: "Asia Pacific",
  },
  {
    value: "ap-southeast-1",
    label: "Asia Pacific (Singapore)",
    subtitle: "Southeast Asia routing hub",
    group: "Asia Pacific",
  },
]

const REGION_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  REGIONS.map((region) => [region.value, region.label]),
)

const REGION_GROUPS = ["Americas", "Europe", "Asia Pacific"] as const

function renderRegionIcon(group: RegionOption["group"]) {
  if (group === "Americas") {
    return <CloudIcon />
  }
  if (group === "Europe") {
    return <ShieldCheckIcon />
  }
  return <GlobeIcon />
}

/**
 * Runnable demo showcasing `ResponsiveSelect` for long-list rich rows
 * (icon + subtitle), single and `multiple` selection (staged on Drawer/Sheet),
 * and native HTML `<form>` submission + reset integration.
 */
export function ResponsiveSelectDemo() {
  const [submittedSummary, setSubmittedSummary] = useState<string | null>(null)
  const id = useId()

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        const primary = String(formData.get("primary_region") ?? "")
        const replicas = formData.getAll("replica_regions").map(String)
        const primaryLabel = REGION_LABELS[primary] ?? "None"
        const replicaSummary =
          replicas.length > 0
            ? replicas.map((id) => REGION_LABELS[id] ?? id).join(", ")
            : "None"
        setSubmittedSummary(
          `Primary: ${primaryLabel} · Replicas: ${replicaSummary}`,
        )
      }}
      onReset={() => {
        setSubmittedSummary(null)
      }}
      className="flex w-full max-w-md flex-col gap-4"
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${id}-primary-region`}>
            Primary deployment region
          </FieldLabel>
          <ResponsiveSelect
            id={`${id}-primary-region`}
            name="primary_region"
            required
            responsive={THREE_WAY_RESPONSIVE}
            items={REGIONS}
            defaultValue="eu-west-1"
          >
            <ResponsiveSelectTrigger className="w-full">
              <ResponsiveSelectValue placeholder="Choose a primary region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle>Primary region</ResponsiveSelectTitle>
                <ResponsiveSelectDescription>
                  Select the primary cluster for write workloads.
                </ResponsiveSelectDescription>
              </ResponsiveSelectHeader>
              {REGION_GROUPS.map((group, groupIndex) => (
                <Fragment key={group}>
                  {groupIndex > 0 ? <ResponsiveSelectSeparator /> : null}
                  <ResponsiveSelectGroup>
                    <ResponsiveSelectLabel>{group}</ResponsiveSelectLabel>
                    {REGIONS.filter((item) => item.group === group).map(
                      (region) => (
                        <ResponsiveSelectItem
                          key={region.value}
                          value={region.value}
                          label={region.label}
                        >
                          <ResponsiveSelectItemMedia>
                            {renderRegionIcon(region.group)}
                          </ResponsiveSelectItemMedia>
                          <ResponsiveSelectItemContent>
                            <ResponsiveSelectItemTitle>
                              {region.label}
                            </ResponsiveSelectItemTitle>
                            <ResponsiveSelectItemDescription>
                              {region.subtitle}
                            </ResponsiveSelectItemDescription>
                          </ResponsiveSelectItemContent>
                        </ResponsiveSelectItem>
                      ),
                    )}
                  </ResponsiveSelectGroup>
                </Fragment>
              ))}
            </ResponsiveSelectContent>
          </ResponsiveSelect>
        </Field>

        <Field>
          <FieldLabel htmlFor={`${id}-replica-regions`}>
            Read replica regions
          </FieldLabel>
          <ResponsiveSelect
            id={`${id}-replica-regions`}
            name="replica_regions"
            multiple
            responsive={THREE_WAY_RESPONSIVE}
            items={REGIONS}
            defaultValue={["us-east-1", "ap-northeast-1"]}
          >
            <ResponsiveSelectTrigger className="w-full">
              <ResponsiveSelectValue placeholder="Select read replicas" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle>Read replicas</ResponsiveSelectTitle>
                <ResponsiveSelectDescription>
                  Choose one or more edge regions to replicate reads.
                </ResponsiveSelectDescription>
              </ResponsiveSelectHeader>
              <ResponsiveSelectGroup>
                <ResponsiveSelectLabel>
                  Available clusters
                </ResponsiveSelectLabel>
                {REGIONS.map((region) => (
                  <ResponsiveSelectItem
                    key={region.value}
                    value={region.value}
                    label={region.label}
                  >
                    <ResponsiveSelectItemMedia>
                      <ServerIcon />
                    </ResponsiveSelectItemMedia>
                    <ResponsiveSelectItemContent>
                      <ResponsiveSelectItemTitle>
                        {region.label}
                      </ResponsiveSelectItemTitle>
                      <ResponsiveSelectItemDescription>
                        {region.subtitle}
                      </ResponsiveSelectItemDescription>
                    </ResponsiveSelectItemContent>
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
              <ResponsiveSelectFooter>
                <ResponsiveSelectClear />
                <ResponsiveSelectReset />
                <ResponsiveSelectCancel />
                <ResponsiveSelectApply />
              </ResponsiveSelectFooter>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
        </Field>
      </FieldGroup>

      <div className="flex items-center gap-2">
        <Button type="submit">Save topology</Button>
        <Button type="reset" variant="outline">
          <RotateCcwIcon data-icon="inline-start" />
          Reset
        </Button>
      </div>

      <output
        aria-live="polite"
        data-testid="select-demo-summary"
        className={
          submittedSummary !== null
            ? "text-xs text-muted-foreground"
            : "sr-only"
        }
      >
        {submittedSummary !== null ? submittedSummary : null}
      </output>
    </form>
  )
}
