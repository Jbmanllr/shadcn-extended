"use client"

import { useState } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
  FlameIcon,
  XCircleIcon,
} from "lucide-react"

import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterDescription,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterFooter,
  ResponsiveFacetedFilterHeader,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTitle,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
  type FacetOption,
} from "@/components/ui/responsive-faceted-filter"

const STATUS_OPTIONS: readonly FacetOption<string>[] = [
  { value: "backlog", label: "Backlog", count: 14, icon: <CircleDashedIcon /> },
  { value: "todo", label: "Todo", count: 9, icon: <CircleIcon /> },
  { value: "in-progress", label: "In Progress", count: 6, icon: <ClockIcon /> },
  { value: "done", label: "Done", count: 23, icon: <CheckCircle2Icon /> },
  { value: "canceled", label: "Canceled", count: 3, icon: <XCircleIcon /> },
  {
    value: "cafe-review",
    label: "Café Review",
    count: 2,
    icon: <FlameIcon />,
    keywords: ["triage", "coffee"],
  },
]

const STATUS_ITEMS = createFacetItems(STATUS_OPTIONS)

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

/**
 * Runnable demo showcasing standalone `ResponsiveFacetedFilter` with both a
 * searchable multi-select facet and a compact searchless single-select facet,
 * O(1) trigger badges, and mobile Staged Draft commits.
 */
export function ResponsiveFacetedFilterDemo() {
  const [statuses, setStatuses] = useState<string[]>(["todo", "in-progress"])
  const [priority, setPriority] = useState<string | null>("high")

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ResponsiveFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        value={statuses}
        onValueChange={setStatuses}
        responsive={THREE_WAY_RESPONSIVE}
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Filter by status
            </ResponsiveFacetedFilterTitle>
            <ResponsiveFacetedFilterDescription>
              Select one or more workflow statuses.
            </ResponsiveFacetedFilterDescription>
          </ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterInput placeholder="Filter status..." />
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem
                key={item.value}
                value={item.value}
                icon={item.icon}
                count={item.count}
              >
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
          <ResponsiveFacetedFilterEmpty>
            No matching statuses.
          </ResponsiveFacetedFilterEmpty>
          <ResponsiveFacetedFilterFooter />
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>

      <ResponsiveFacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        value={priority}
        onValueChange={setPriority}
        responsive={THREE_WAY_RESPONSIVE}
      >
        <ResponsiveFacetedFilterTrigger />
        <ResponsiveFacetedFilterContent>
          <ResponsiveFacetedFilterHeader>
            <ResponsiveFacetedFilterTitle>
              Filter by priority
            </ResponsiveFacetedFilterTitle>
          </ResponsiveFacetedFilterHeader>
          <ResponsiveFacetedFilterList>
            {(item) => (
              <ResponsiveFacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </ResponsiveFacetedFilterItem>
            )}
          </ResponsiveFacetedFilterList>
          <ResponsiveFacetedFilterFooter />
        </ResponsiveFacetedFilterContent>
      </ResponsiveFacetedFilter>
    </div>
  )
}
