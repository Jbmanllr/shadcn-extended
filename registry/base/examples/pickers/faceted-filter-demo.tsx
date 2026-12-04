"use client"

import { Fragment, useState } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
  LayersIcon,
  TagIcon,
  XCircleIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"

import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterCollection,
  FacetedFilterContent,
  FacetedFilterDescription,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterGroup,
  FacetedFilterGroupLabel,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterReset,
  FacetedFilterSelectAll,
  FacetedFilterSeparator,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerBadges,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
  useFacetedFilter,
  type FacetGroup,
  type FacetOption,
} from "@/components/ui/faceted-filter"

const STATUS_GROUPS: readonly FacetGroup<FacetOption<string>>[] = [
  {
    value: "active",
    label: "Active",
    items: [
      {
        value: "backlog",
        label: "Backlog",
        count: 14,
        icon: <CircleDashedIcon />,
      },
      { value: "todo", label: "Todo", count: 9, icon: <CircleIcon /> },
      {
        value: "in-progress",
        label: "In Progress",
        count: 6,
        icon: <ClockIcon />,
      },
    ],
  },
  {
    value: "closed",
    label: "Closed",
    items: [
      { value: "done", label: "Done", count: 23, icon: <CheckCircle2Icon /> },
      {
        value: "canceled",
        label: "Canceled",
        count: 0,
        icon: <XCircleIcon />,
      },
    ],
  },
]

const STATUS_ITEMS = createFacetItems(STATUS_GROUPS)

const DEFAULT_STATUSES: readonly string[] = ["todo"]

const LABEL_ITEMS = createFacetItems([
  { value: "bug", label: "Bug", count: 12 },
  { value: "feature", label: "Feature", count: 19 },
  { value: "docs", label: "Documentation", count: 4 },
  { value: "perf", label: "Performance", count: 0 },
])

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

const ENVIRONMENT_ITEMS = createFacetItems([
  { value: "production", label: "Production", count: 16 },
  { value: "staging", label: "Staging", count: 5 },
  { value: "preview", label: "Preview", count: 0 },
  { value: "local", label: "Local", count: 3 },
])

const DEFAULT_ENVIRONMENTS: readonly string[] = ["production"]

function CustomLabelTrigger() {
  const { state } = useFacetedFilter()

  return (
    <FacetedFilterTrigger render={<Button variant="outline" size="sm" />}>
      <TagIcon aria-hidden="true" data-icon="inline-start" />
      <span>{state.title}</span>
      <FacetedFilterTriggerBadges maxBadges={1} />
    </FacetedFilterTrigger>
  )
}

export function FacetedFilterDemo() {
  const [statuses, setStatuses] = useState<string[]>(["todo", "in-progress"])
  const [labels, setLabels] = useState<string[]>(["feature"])
  const [priority, setPriority] = useState<string | null>("medium")
  const [environments, setEnvironments] = useState<string[]>([
    "production",
    "staging",
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <FacetedFilter
          title="Status"
          items={STATUS_ITEMS}
          value={statuses}
          onValueChange={setStatuses}
          resetValue={DEFAULT_STATUSES}
          maxSelection={3}
          selectedOrder="pinned-on-open"
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger maxBadges={2} />
            <FacetedFilterTriggerClear aria-label="Clear Status" />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent className="w-72">
            <FacetedFilterHeader>
              <FacetedFilterTitle>Filter by status</FacetedFilterTitle>
              <FacetedFilterDescription>
                Grouped multi-select (max 3) with pinned-on-open ordering.
              </FacetedFilterDescription>
            </FacetedFilterHeader>
            <FacetedFilterInput placeholder="Filter status..." />
            <FacetedFilterSelectAll />
            <FacetedFilterList>
              {(group: FacetGroup<FacetOption<string>>, index: number) => (
                <Fragment key={group.value}>
                  {index > 0 ? <FacetedFilterSeparator /> : null}
                  <FacetedFilterGroup items={group.items}>
                    <FacetedFilterGroupLabel>
                      {group.label}
                    </FacetedFilterGroupLabel>
                    <FacetedFilterCollection>
                      {(item: FacetOption<string>) => (
                        <FacetedFilterItem
                          key={item.value}
                          value={item.value}
                          icon={item.icon}
                          count={item.count}
                        >
                          {item.label}
                        </FacetedFilterItem>
                      )}
                    </FacetedFilterCollection>
                  </FacetedFilterGroup>
                </Fragment>
              )}
            </FacetedFilterList>
            <FacetedFilterEmpty>No matching statuses.</FacetedFilterEmpty>
            <FacetedFilterFooter>
              <FacetedFilterClear />
              <FacetedFilterReset>Reset to default</FacetedFilterReset>
            </FacetedFilterFooter>
          </FacetedFilterContent>
        </FacetedFilter>

        <FacetedFilter
          title="Labels"
          items={LABEL_ITEMS}
          value={labels}
          onValueChange={setLabels}
        >
          <CustomLabelTrigger />
          <FacetedFilterContent className="w-64">
            <FacetedFilterInput placeholder="Filter labels..." />
            <FacetedFilterSelectAll />
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem
                  key={item.value}
                  value={item.value}
                  count={item.count}
                >
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterEmpty>No matching labels.</FacetedFilterEmpty>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>

        <FacetedFilter
          title="Priority"
          selectionMode="single"
          minSelection={1}
          items={PRIORITY_ITEMS}
          value={priority}
          onValueChange={setPriority}
          resetValue="medium"
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent className="w-60">
            <FacetedFilterHeader>
              <FacetedFilterTitle>Priority</FacetedFilterTitle>
              <FacetedFilterDescription>
                Searchless single-select requiring 1 active value.
              </FacetedFilterDescription>
            </FacetedFilterHeader>
            <FacetedFilterList>
              {(item) => (
                <FacetedFilterItem
                  key={item.value}
                  value={item.value}
                  count={item.count}
                >
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
            <FacetedFilterFooter />
          </FacetedFilterContent>
        </FacetedFilter>
      </div>

      <div className="max-w-xs">
        <FacetedFilterInline
          title="Environment"
          icon={<LayersIcon aria-hidden="true" />}
          items={ENVIRONMENT_ITEMS}
          value={environments}
          onValueChange={setEnvironments}
          resetValue={DEFAULT_ENVIRONMENTS}
        >
          <FacetedFilterHeader>
            <FacetedFilterTitle render={<h4 />}>
              Embedded Environment Filter
            </FacetedFilterTitle>
            <FacetedFilterDescription>
              Always-visible FacetedFilterInline with zero Popover wrapper.
            </FacetedFilterDescription>
          </FacetedFilterHeader>
          <FacetedFilterInput placeholder="Filter environment..." />
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterEmpty>No matching environments.</FacetedFilterEmpty>
          <FacetedFilterFooter>
            <FacetedFilterClear />
            <FacetedFilterReset>Reset</FacetedFilterReset>
          </FacetedFilterFooter>
        </FacetedFilterInline>
      </div>
    </div>
  )
}
