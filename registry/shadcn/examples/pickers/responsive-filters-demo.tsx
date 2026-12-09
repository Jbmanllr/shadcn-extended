"use client"

import { useId, useRef, useState, type HTMLAttributes } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleIcon,
  ClockIcon,
  GaugeIcon,
  SignalHighIcon,
  SlidersHorizontalIcon,
  TagIcon,
  XCircleIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldTitle } from "@/components/ui/field"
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
  useResponsiveFilters,
  type ResponsiveFiltersActions,
} from "@/components/ui/responsive-filters"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface IssueFilters {
  readonly status: string[]
  readonly priority: string | null
  readonly minScore: number | null
}

interface ReleaseFilters {
  readonly channel: string | null
}

const EMPTY_ISSUE_FILTERS: IssueFilters = {
  status: [],
  priority: null,
  minScore: null,
}

const EMPTY_RELEASE_FILTERS: ReleaseFilters = {
  channel: null,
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

const CHANNEL_ITEMS = createFacetItems([
  { value: "stable", label: "Stable", count: 12 },
  { value: "beta", label: "Beta", count: 4 },
  { value: "canary", label: "Canary", count: 2 },
])

const SCORE_THRESHOLDS = [50, 80, 95] as const

const STATUS_FACET_ICON = <CircleDotIcon />
const PRIORITY_FACET_ICON = <SignalHighIcon />
const SCORE_FACET_ICON = <GaugeIcon />
const CHANNEL_FACET_ICON = <TagIcon />
const CUSTOM_RELEASE_TRIGGER = <Button variant="secondary" size="sm" />

function renderReleaseHubTitle(props: HTMLAttributes<HTMLHeadingElement>) {
  return <h4 {...props} id="release-filters-demo-title" />
}

function isIssueDraftValid(draft: IssueFilters): boolean {
  if (draft.priority === "urgent" && draft.status.length === 0) {
    return false
  }
  return true
}

function HubFacetJumpControls() {
  const { state, actions } = useResponsiveFilters<IssueFilters>()

  if (state.surface === "bar") {
    return null
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => actions.openFacet("status")}
    >
      Status Facet
    </Button>
  )
}

function MinScoreFilterSlice() {
  const { state, actions, meta } = useResponsiveFilterSlice<number | null>()
  const labelId = useId()
  const isAdapted = meta.activeSurface !== "native"
  const isDrawer = meta.activeSurface === "drawer"

  return (
    <Field orientation="horizontal" className="w-auto flex-wrap">
      {!isAdapted ? (
        <FieldTitle id={labelId} className="flex-none">
          Min score
        </FieldTitle>
      ) : null}
      <ToggleGroup
        aria-label={isAdapted ? "Minimum quality score" : undefined}
        aria-labelledby={!isAdapted ? labelId : undefined}
        variant="outline"
        size={isAdapted ? "lg" : "sm"}
        className="max-w-full flex-wrap"
        value={state.value !== null ? [String(state.value)] : []}
        onValueChange={(nextValues) => {
          const selected = nextValues[0]
          const parsed = selected !== undefined ? Number(selected) : null
          actions.select(
            parsed !== null && !Number.isNaN(parsed) ? parsed : null,
          )
        }}
      >
        {SCORE_THRESHOLDS.map((threshold) => (
          <ToggleGroupItem
            key={threshold}
            value={String(threshold)}
            className={
              isDrawer
                ? "min-h-11 min-w-11"
                : "any-pointer-coarse:min-h-11 any-pointer-coarse:min-w-11"
            }
          >
            {`${threshold}+`}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}

const INITIAL_ISSUE_FILTERS: IssueFilters = {
  status: ["todo", "in-progress"],
  priority: "high",
  minScore: null,
}

export function ResponsiveFiltersDemo() {
  const [filters, setFilters] = useState<IssueFilters>(INITIAL_ISSUE_FILTERS)
  const [activeFacet, setActiveFacet] = useState<string | null>(null)
  const [releaseFilters, setReleaseFilters] = useState<ReleaseFilters>({
    channel: "stable",
  })
  const hubActionsRef = useRef<ResponsiveFiltersActions | null>(null)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ResponsiveFilters<IssueFilters>
          value={filters}
          resetValue={INITIAL_ISSUE_FILTERS}
          emptyValue={EMPTY_ISSUE_FILTERS}
          isDraftValid={isIssueDraftValid}
          actionsRef={hubActionsRef}
          onActiveFacetChange={setActiveFacet}
          onValueChange={setFilters}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveFiltersTrigger />
          <HubFacetJumpControls />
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
                icon={STATUS_FACET_ICON}
                items={STATUS_ITEMS}
              >
                <ResponsiveFacetedFilterTrigger />
                <ResponsiveFacetedFilterContent>
                  <ResponsiveFacetedFilterInput placeholder="Filter status…" />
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
                icon={PRIORITY_FACET_ICON}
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
                icon={SCORE_FACET_ICON}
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
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => hubActionsRef.current?.close()}
              >
                Close via ref
              </Button>
              <ResponsiveFiltersApply>
                <span>Apply</span>
                <ResponsiveFiltersCount scope="draft" />
              </ResponsiveFiltersApply>
            </ResponsiveFiltersFooter>
          </ResponsiveFiltersContent>
        </ResponsiveFilters>

        <ResponsiveFilters<ReleaseFilters>
          value={releaseFilters}
          emptyValue={EMPTY_RELEASE_FILTERS}
          onValueChange={setReleaseFilters}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveFiltersTrigger render={CUSTOM_RELEASE_TRIGGER}>
            <SlidersHorizontalIcon
              aria-hidden="true"
              data-icon="inline-start"
            />
            <span>Channel</span>
            <ResponsiveFiltersCount scope="committed" />
          </ResponsiveFiltersTrigger>
          <ResponsiveFiltersContent
            aria-label="Release channel filters"
            showCloseButton={false}
          >
            <ResponsiveFiltersHeader>
              <ResponsiveFiltersTitle render={renderReleaseHubTitle}>
                Release channel
              </ResponsiveFiltersTitle>
            </ResponsiveFiltersHeader>
            <ResponsiveFiltersList>
              <ResponsiveFacetedFilter
                name="channel"
                title="Channel"
                icon={CHANNEL_FACET_ICON}
                selectionMode="single"
                items={CHANNEL_ITEMS}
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
            </ResponsiveFiltersList>
            <ResponsiveFiltersFooter>
              <ResponsiveFiltersClear />
              <ResponsiveFiltersApply />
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
        {activeFacet !== null ? (
          <Badge variant="secondary">{`Active: ${activeFacet}`}</Badge>
        ) : null}
      </div>
    </div>
  )
}
