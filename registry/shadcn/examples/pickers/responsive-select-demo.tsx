"use client"

import { Fragment, useId, useState } from "react"
import { Field as BaseField } from "@base-ui/react/field"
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

const FAILOVER_TIERS: Readonly<Record<string, string>> = {
  hot: "Hot standby (zero RPO)",
  warm: "Warm standby (sub-minute RTO)",
  cold: "Cold archive (on-demand restore)",
  pilot: "Pilot light (core database only)",
  regional: "Regional burst (auto-provisioned)",
  local: "Single-AZ local snapshot",
}

const FAILOVER_TIER_ENTRIES = Object.entries(FAILOVER_TIERS)

const CUSTOM_TRIGGER_BUTTON = <Button variant="secondary" size="sm" />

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
        const failover = String(formData.get("failover_tier") ?? "")
        const primaryLabel = REGION_LABELS[primary] ?? "None"
        const replicaSummary =
          replicas.length > 0
            ? replicas.map((entry) => REGION_LABELS[entry] ?? entry).join(", ")
            : "None"
        const failoverLabel = FAILOVER_TIERS[failover] ?? "None"
        setSubmittedSummary(
          `Primary: ${primaryLabel} · Replicas: ${replicaSummary} · Failover: ${failoverLabel}`,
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
            <ResponsiveSelectContent side="bottom">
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

        <BaseField.Root name="failover_tier" className="flex flex-col gap-2">
          <BaseField.Label className="text-sm leading-snug font-medium">
            Failover tier
          </BaseField.Label>
          <ResponsiveSelect
            responsive={THREE_WAY_RESPONSIVE}
            items={FAILOVER_TIERS}
            defaultValue="warm"
          >
            <ResponsiveSelectTrigger size="sm" className="w-full">
              <ResponsiveSelectValue placeholder="Choose failover tier" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent showCloseButton={false}>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle>Failover tier</ResponsiveSelectTitle>
                <ResponsiveSelectDescription>
                  Record-backed items with compact trigger and clean header.
                </ResponsiveSelectDescription>
              </ResponsiveSelectHeader>
              <ResponsiveSelectGroup>
                {FAILOVER_TIER_ENTRIES.map(([tierValue, tierLabel]) => (
                  <ResponsiveSelectItem
                    key={tierValue}
                    value={tierValue}
                    label={tierLabel}
                  >
                    {tierLabel}
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
        </BaseField.Root>

        <Field>
          <FieldLabel htmlFor={`${id}-custom-trigger-region`}>
            Canary routing (custom trigger)
          </FieldLabel>
          <ResponsiveSelect
            id={`${id}-custom-trigger-region`}
            responsive={THREE_WAY_RESPONSIVE}
            items={REGION_LABELS}
            defaultValue="us-east-1"
          >
            <ResponsiveSelectTrigger
              size="sm"
              render={CUSTOM_TRIGGER_BUTTON}
              className="w-full"
            >
              <ResponsiveSelectValue placeholder="Choose canary region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle>Canary region</ResponsiveSelectTitle>
              </ResponsiveSelectHeader>
              <ResponsiveSelectGroup>
                {REGIONS.map((region) => (
                  <ResponsiveSelectItem
                    key={region.value}
                    value={region.value}
                    label={region.label}
                  >
                    {region.label}
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${id}-readonly-region`}>
              Compliance lock (read-only)
            </FieldLabel>
            <ResponsiveSelect
              id={`${id}-readonly-region`}
              responsive={THREE_WAY_RESPONSIVE}
              items={REGION_LABELS}
              defaultValue="eu-central-1"
              readOnly
            >
              <ResponsiveSelectTrigger size="sm" className="w-full">
                <ResponsiveSelectValue placeholder="Locked region" />
              </ResponsiveSelectTrigger>
              <ResponsiveSelectContent>
                <ResponsiveSelectGroup>
                  <ResponsiveSelectItem value="eu-central-1">
                    EU Central (Frankfurt)
                  </ResponsiveSelectItem>
                </ResponsiveSelectGroup>
              </ResponsiveSelectContent>
            </ResponsiveSelect>
          </Field>

          <Field>
            <FieldLabel htmlFor={`${id}-disabled-region`}>
              Dedicated hardware (disabled)
            </FieldLabel>
            <ResponsiveSelect
              id={`${id}-disabled-region`}
              responsive={THREE_WAY_RESPONSIVE}
              items={REGION_LABELS}
              defaultValue="us-west-2"
              disabled
            >
              <ResponsiveSelectTrigger size="sm" className="w-full">
                <ResponsiveSelectValue placeholder="Unavailable" />
              </ResponsiveSelectTrigger>
              <ResponsiveSelectContent>
                <ResponsiveSelectGroup>
                  <ResponsiveSelectItem value="us-west-2">
                    US West (Oregon)
                  </ResponsiveSelectItem>
                </ResponsiveSelectGroup>
              </ResponsiveSelectContent>
            </ResponsiveSelect>
          </Field>
        </div>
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
