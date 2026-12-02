"use client"

import { useState } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
  GaugeIcon,
  SignalHighIcon,
  XCircleIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import {
  ResponsiveFacetedFilter,
  ResponsiveFacetedFilterContent,
  ResponsiveFacetedFilterEmpty,
  ResponsiveFacetedFilterInput,
  ResponsiveFacetedFilterItem,
  ResponsiveFacetedFilterList,
  ResponsiveFacetedFilterTrigger,
  createFacetItems,
  type FacetOption,
} from "@/components/ui/responsive-faceted-filter"
import {
  ResponsiveFilters,
  ResponsiveFiltersApply,
  ResponsiveFiltersCancel,
  ResponsiveFiltersClear,
  ResponsiveFiltersContent,
  ResponsiveFiltersCount,
  ResponsiveFiltersDescription,
  ResponsiveFiltersFooter,
  ResponsiveFiltersHeader,
  ResponsiveFiltersItem,
  ResponsiveFiltersList,
  ResponsiveFiltersReset,
  ResponsiveFiltersTitle,
  ResponsiveFiltersTrigger,
  useResponsiveFilterSlice,
} from "@/components/ui/responsive-filters"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface IssueFilters {
  readonly status: string[]
  readonly priority: string | null
  readonly minScore: number | null
}

const EMPTY_ISSUE_FILTERS: IssueFilters = {
  status: [],
  priority: null,
  minScore: null,
}

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "bar",
} as const

const STATUS_OPTIONS: readonly FacetOption<string>[] = [
  { value: "backlog", label: "Backlog", count: 14, icon: <CircleDashedIcon /> },
  { value: "todo", label: "Todo", count: 9, icon: <CircleIcon /> },
  { value: "in-progress", label: "In Progress", count: 6, icon: <ClockIcon /> },
  { value: "done", label: "Done", count: 23, icon: <CheckCircle2Icon /> },
  { value: "canceled", label: "Canceled", count: 3, icon: <XCircleIcon /> },
]

const STATUS_ITEMS = createFacetItems(STATUS_OPTIONS)

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

const SCORE_THRESHOLDS = [50, 80, 95] as const

function MinScoreFilterSlice() {
  const { state, actions } = useResponsiveFilterSlice<number | null>()

  return (
    <ToggleGroup
      aria-label="Minimum quality score"
      variant="outline"
      size="sm"
      value={state.value !== null ? [String(state.value)] : []}
      onValueChange={(nextValues) => {
        const selected = nextValues[0]
        const parsed = selected !== undefined ? Number(selected) : null
        actions.select(parsed !== null && !Number.isNaN(parsed) ? parsed : null)
      }}
    >
      {SCORE_THRESHOLDS.map((threshold) => (
        <ToggleGroupItem key={threshold} value={String(threshold)}>
          {`${threshold}+`}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/**
 * Runnable multi-facet SaaS filter toolbar demo composing two
 * `ResponsiveFacetedFilter` facets and a custom `ResponsiveFiltersItem` facet
 * adapting across inline `"bar"`, nested Base UI Drawers, and single-portal
 * Sheet drill-down.
 */
export function ResponsiveFiltersDemo() {
  const [filters, setFilters] = useState<IssueFilters>({
    status: ["todo", "in-progress"],
    priority: "high",
    minScore: null,
  })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ResponsiveFilters<IssueFilters>
          value={filters}
          emptyValue={EMPTY_ISSUE_FILTERS}
          onValueChange={setFilters}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveFiltersTrigger />
          <ResponsiveFiltersContent>
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle>Filters</ResponsiveFiltersTitle>
              <ResponsiveFiltersDescription>
                Refine issues across status, priority, and quality score.
              </ResponsiveFiltersDescription>
            </ResponsiveFiltersHeader>

            <ResponsiveFiltersList>
              <ResponsiveFacetedFilter
                name="status"
                title="Status"
                items={STATUS_ITEMS}
              >
                <ResponsiveFacetedFilterTrigger />
                <ResponsiveFacetedFilterContent>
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
                </ResponsiveFacetedFilterContent>
              </ResponsiveFacetedFilter>

              <ResponsiveFacetedFilter
                name="priority"
                title="Priority"
                icon={<SignalHighIcon />}
                selectionMode="single"
                items={PRIORITY_ITEMS}
              >
                <ResponsiveFacetedFilterTrigger />
                <ResponsiveFacetedFilterContent>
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
                </ResponsiveFacetedFilterContent>
              </ResponsiveFacetedFilter>

              <ResponsiveFiltersItem<IssueFilters, "minScore">
                name="minScore"
                title="Min Score"
                icon={<GaugeIcon />}
                emptyValue={null}
                summary={(value) =>
                  value !== null ? `Score ${value}+` : undefined
                }
              >
                <MinScoreFilterSlice />
              </ResponsiveFiltersItem>
            </ResponsiveFiltersList>

            <ResponsiveFiltersFooter>
              <ResponsiveFiltersClear />
              <ResponsiveFiltersReset />
              <ResponsiveFiltersCancel />
              <ResponsiveFiltersApply>
                <span>Apply</span>
                <ResponsiveFiltersCount scope="draft" />
              </ResponsiveFiltersApply>
            </ResponsiveFiltersFooter>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span>Committed:</span>
        <Badge variant="outline">
          {filters.status.length > 0
            ? `Status: ${filters.status.map((s) => STATUS_ITEMS.getLabel(s)).join(", ")}`
            : "Status: Any"}
        </Badge>
        <Badge variant="outline">
          {filters.priority !== null
            ? `Priority: ${PRIORITY_ITEMS.getLabel(filters.priority)}`
            : "Priority: Any"}
        </Badge>
        <Badge variant="outline">
          {filters.minScore !== null
            ? `Score: ${filters.minScore}+`
            : "Score: Any"}
        </Badge>
      </div>
    </div>
  )
}
