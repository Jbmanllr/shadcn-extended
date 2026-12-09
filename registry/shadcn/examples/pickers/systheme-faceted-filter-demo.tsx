"use client"

import { useRef, useState, type CSSProperties } from "react"
import {
  CheckCircle2Icon,
  CircleDashedIcon,
  CircleIcon,
  ClockIcon,
  FlameIcon,
  GlobeIcon,
  ServerIcon,
  SignalHighIcon,
  XCircleIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  SysthemeFacetedFilter,
  SysthemeFacetedFilterApply,
  SysthemeFacetedFilterCancel,
  SysthemeFacetedFilterContent,
  SysthemeFacetedFilterDescription,
  SysthemeFacetedFilterEmpty,
  SysthemeFacetedFilterFooter,
  SysthemeFacetedFilterHeader,
  SysthemeFacetedFilterInput,
  SysthemeFacetedFilterItem,
  SysthemeFacetedFilterList,
  SysthemeFacetedFilterReset,
  SysthemeFacetedFilterSelectAll,
  SysthemeFacetedFilterTitle,
  SysthemeFacetedFilterTrigger,
  SysthemeFacetedFilterTriggerBadges,
  SysthemeFacetedFilterTriggerClear,
  SysthemeFacetedFilterTriggerGroup,
  SysthemeFacetedFilterViewport,
  createFacetItems,
  useFacetedFilter,
  useFacetedFilterFilteredItems,
  useFacetedFilterVirtualSync,
  type FacetOption,
  type SysthemeFacetedFilterActions,
} from "@/components/ui/systheme-faceted-filter"
import { useVirtualFacetList } from "@/hooks/use-virtual-facet-list"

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
const DEFAULT_STATUSES: readonly string[] = ["todo", "in-progress"]

const PRIORITY_ITEMS = createFacetItems([
  { value: "low", label: "Low", count: 11 },
  { value: "medium", label: "Medium", count: 18 },
  { value: "high", label: "High", count: 7 },
  { value: "urgent", label: "Urgent", count: 2 },
])

const SERVICE_ITEMS = createFacetItems(
  Array.from({ length: 120 }, (_, index) => ({
    value: `svc-${index + 1}`,
    label: `Service ${String(index + 1).padStart(3, "0")}`,
    count: (index * 7) % 31,
  })),
)

const REGION_ITEMS = createFacetItems([
  { value: "us-east", label: "US East", count: 14 },
  { value: "eu-west", label: "EU West", count: 8 },
])

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "popover",
} as const

const CUSTOM_PRIORITY_TRIGGER = <Button variant="outline" size="sm" />
const CUSTOM_PRIORITY_TITLE = <h4 />
const SERVICE_ICON = <ServerIcon aria-hidden="true" />
const REGION_ICON = <GlobeIcon aria-hidden="true" />

type VirtualTokenStyle = CSSProperties & {
  readonly "--virtual-total-size"?: string
  readonly "--virtual-row-size"?: string
  readonly "--virtual-row-start"?: string
}

function VirtualServicesBody() {
  const { meta } = useFacetedFilter()
  const filteredItems = useFacetedFilterFilteredItems()
  const virtual = useVirtualFacetList({
    items: filteredItems,
    getScrollElement: meta.getScrollElement,
    overscan: 6,
  })

  useFacetedFilterVirtualSync(virtual)

  const totalSizeStyle: VirtualTokenStyle = {
    "--virtual-total-size": `${virtual.totalSize}px`,
  }

  return (
    <SysthemeFacetedFilterViewport className="max-h-60">
      <SysthemeFacetedFilterList className="block">
        <div
          role="presentation"
          className="relative w-full h-(--virtual-total-size)"
          style={totalSizeStyle}
        >
          {virtual.virtualRows.map((entry) => {
            if (entry.row.kind !== "item") {
              return null
            }
            const rowStyle: VirtualTokenStyle = {
              "--virtual-row-size": `${entry.size}px`,
              "--virtual-row-start": `${entry.start}px`,
            }
            return (
              <div
                key={entry.key}
                role="presentation"
                className="absolute inset-x-0 top-0 h-(--virtual-row-size) translate-y-(--virtual-row-start) px-1"
                style={rowStyle}
              >
                <SysthemeFacetedFilterItem
                  value={entry.row.item.value}
                  index={entry.row.leafIndex}
                  count={entry.row.item.count}
                >
                  {entry.row.item.label}
                </SysthemeFacetedFilterItem>
              </div>
            )
          })}
        </div>
      </SysthemeFacetedFilterList>
      <SysthemeFacetedFilterEmpty>
        No matching services.
      </SysthemeFacetedFilterEmpty>
    </SysthemeFacetedFilterViewport>
  )
}

export function SysthemeFacetedFilterDemo() {
  const [statuses, setStatuses] = useState<string[]>([...DEFAULT_STATUSES])
  const [priority, setPriority] = useState<string | null>("high")
  const [services, setServices] = useState<string[]>(["svc-1", "svc-12"])
  const statusActionsRef = useRef<SysthemeFacetedFilterActions | null>(null)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <SysthemeFacetedFilter
        title="Status"
        items={STATUS_ITEMS}
        value={statuses}
        resetValue={DEFAULT_STATUSES}
        minSelection={1}
        maxSelection={4}
        actionsRef={statusActionsRef}
        onValueChange={setStatuses}
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
      >
        <SysthemeFacetedFilterTriggerGroup>
          <SysthemeFacetedFilterTrigger />
          <SysthemeFacetedFilterTriggerClear aria-label="Clear Status" />
        </SysthemeFacetedFilterTriggerGroup>
        <SysthemeFacetedFilterContent side="bottom" className="lg:w-72">
          <SysthemeFacetedFilterHeader>
            <SysthemeFacetedFilterTitle>
              Filter by status
            </SysthemeFacetedFilterTitle>
            <SysthemeFacetedFilterDescription>
              Select 1 to 4 workflow statuses.
            </SysthemeFacetedFilterDescription>
          </SysthemeFacetedFilterHeader>
          <SysthemeFacetedFilterInput placeholder="Filter status…" />
          <SysthemeFacetedFilterSelectAll />
          <SysthemeFacetedFilterList>
            {(item) => (
              <SysthemeFacetedFilterItem
                key={item.value}
                value={item.value}
                icon={item.icon}
                count={item.count}
              >
                {item.label}
              </SysthemeFacetedFilterItem>
            )}
          </SysthemeFacetedFilterList>
          <SysthemeFacetedFilterEmpty>
            No matching statuses.
          </SysthemeFacetedFilterEmpty>
          <SysthemeFacetedFilterFooter>
            <SysthemeFacetedFilterReset className="me-auto flex-none" />
            <SysthemeFacetedFilterCancel />
            <SysthemeFacetedFilterApply />
          </SysthemeFacetedFilterFooter>
        </SysthemeFacetedFilterContent>
      </SysthemeFacetedFilter>

      <SysthemeFacetedFilter
        title="Priority"
        selectionMode="single"
        items={PRIORITY_ITEMS}
        value={priority}
        onValueChange={setPriority}
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
      >
        <SysthemeFacetedFilterTrigger render={CUSTOM_PRIORITY_TRIGGER}>
          <SignalHighIcon aria-hidden="true" data-icon="inline-start" />
          <span>Priority</span>
          <SysthemeFacetedFilterTriggerBadges maxBadges={1} />
        </SysthemeFacetedFilterTrigger>
        <SysthemeFacetedFilterContent showCloseButton={false}>
          <SysthemeFacetedFilterHeader>
            <SysthemeFacetedFilterTitle render={CUSTOM_PRIORITY_TITLE}>
              Filter by priority
            </SysthemeFacetedFilterTitle>
          </SysthemeFacetedFilterHeader>
          <SysthemeFacetedFilterList>
            {(item) => (
              <SysthemeFacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </SysthemeFacetedFilterItem>
            )}
          </SysthemeFacetedFilterList>
          <SysthemeFacetedFilterFooter />
        </SysthemeFacetedFilterContent>
      </SysthemeFacetedFilter>

      <SysthemeFacetedFilter
        title="Services"
        icon={SERVICE_ICON}
        items={SERVICE_ITEMS}
        value={services}
        onValueChange={setServices}
        virtualized
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
      >
        <SysthemeFacetedFilterTriggerGroup>
          <SysthemeFacetedFilterTrigger maxBadges={1} />
          <SysthemeFacetedFilterTriggerClear aria-label="Clear Services" />
        </SysthemeFacetedFilterTriggerGroup>
        <SysthemeFacetedFilterContent className="lg:w-72">
          <SysthemeFacetedFilterHeader>
            <SysthemeFacetedFilterTitle>
              Filter services
            </SysthemeFacetedFilterTitle>
            <SysthemeFacetedFilterDescription>
              Virtualized 120-item facet list.
            </SysthemeFacetedFilterDescription>
          </SysthemeFacetedFilterHeader>
          <SysthemeFacetedFilterInput placeholder="Filter 120 services…" />
          <VirtualServicesBody />
          <SysthemeFacetedFilterFooter />
        </SysthemeFacetedFilterContent>
      </SysthemeFacetedFilter>

      <SysthemeFacetedFilter
        title="Region"
        icon={REGION_ICON}
        items={REGION_ITEMS}
        defaultValue={["us-east"]}
        disabled
        responsive={THREE_WAY_RESPONSIVE}
        sheetSurface={sheetSurface}
      >
        <SysthemeFacetedFilterTriggerGroup>
          <SysthemeFacetedFilterTrigger />
          <SysthemeFacetedFilterTriggerClear aria-label="Clear Region" />
        </SysthemeFacetedFilterTriggerGroup>
        <SysthemeFacetedFilterContent>
          <SysthemeFacetedFilterList>
            {(item) => (
              <SysthemeFacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </SysthemeFacetedFilterItem>
            )}
          </SysthemeFacetedFilterList>
        </SysthemeFacetedFilterContent>
      </SysthemeFacetedFilter>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => statusActionsRef.current?.open()}
      >
        Open Status
      </Button>
    </div>
  )
}
