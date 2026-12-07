"use client"

import { useId, useState } from "react"
import { cn } from "cn"
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
  useResponsiveInspector,
  type InspectorDismissBehavior,
  type ResponsiveInspectorSurface,
} from "@/components/ui/responsive-inspector"
import { Slider } from "@/components/ui/slider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

interface TelemetryEvent {
  readonly id: string
  readonly time: string
  readonly message: string
  readonly duration: string
}

interface WorkspaceNode {
  readonly id: string
  readonly name: string
  readonly status: string
  readonly region: string
  readonly throughput: string
  readonly latency: string
  readonly summary: string
  readonly routeTarget: string
  readonly healthChecks: readonly string[]
  readonly telemetryEvents: readonly TelemetryEvent[]
  readonly opacity: number
}

type DemoSurfaceSelection = "inherit" | "sheet"
type DemoPanelSide = "right" | "left"

const SURFACE_LABELS: Readonly<Record<ResponsiveInspectorSurface, string>> = {
  panel: "Panel",
  drawer: "Drawer",
  sheet: "Sheet",
}

const SHEET_SURFACE_RESPONSIVE = {
  base: { surface: "sheet", edge: "right" },
} as const

const INITIAL_NODES: readonly [WorkspaceNode, ...WorkspaceNode[]] = [
  {
    id: "node-gateway",
    name: "Edge Gateway",
    status: "Healthy",
    region: "eu-west-1",
    throughput: "14.2k req/s",
    latency: "p99 18ms",
    summary: "Primary ingress router balancing 3 availability zones.",
    routeTarget: "edge-eu-west.internal:443",
    healthChecks: [
      "TLS termination · 2.1ms",
      "Origin pool · 3/3 active",
      "Rate limiter · nominal",
    ],
    telemetryEvents: [
      {
        id: "gw-1",
        time: "14:22:18",
        message: "200 GET /v2/edge/health",
        duration: "12ms",
      },
      {
        id: "gw-2",
        time: "14:22:14",
        message: "200 POST /v2/tokens/verify",
        duration: "16ms",
      },
      {
        id: "gw-3",
        time: "14:22:09",
        message: "204 OPTIONS /v2/sessions",
        duration: "4ms",
      },
      {
        id: "gw-4",
        time: "14:22:02",
        message: "200 GET /v2/catalog/flags",
        duration: "18ms",
      },
      {
        id: "gw-5",
        time: "14:21:55",
        message: "200 POST /v2/events/batch",
        duration: "21ms",
      },
      {
        id: "gw-6",
        time: "14:21:48",
        message: "200 GET /v2/routes/manifest",
        duration: "14ms",
      },
      {
        id: "gw-7",
        time: "14:21:40",
        message: "304 GET /v2/config/regions",
        duration: "6ms",
      },
      {
        id: "gw-8",
        time: "14:21:33",
        message: "200 POST /v2/webhooks/sign",
        duration: "19ms",
      },
      {
        id: "gw-9",
        time: "14:21:25",
        message: "200 GET /v2/edge/metrics",
        duration: "11ms",
      },
      {
        id: "gw-10",
        time: "14:21:19",
        message: "200 GET /v2/edge/health",
        duration: "13ms",
      },
    ],
    opacity: 85,
  },
  {
    id: "node-cache",
    name: "Session Cache",
    status: "Healthy",
    region: "us-east-1",
    throughput: "99.4% hit",
    latency: "p99 4ms",
    summary: "Replicated key-value cluster serving active user sessions.",
    routeTarget: "cache-us-east.internal:6379",
    healthChecks: [
      "Primary replica · synced",
      "Memory usage · 62% of 32GB",
      "Eviction rate · 0/min",
    ],
    telemetryEvents: [
      {
        id: "ca-1",
        time: "14:22:19",
        message: "HIT session:usr_8412",
        duration: "2ms",
      },
      {
        id: "ca-2",
        time: "14:22:15",
        message: "SETEX rate:ip_9021 (60s)",
        duration: "3ms",
      },
      {
        id: "ca-3",
        time: "14:22:11",
        message: "HIT prefs:org_1104",
        duration: "2ms",
      },
      {
        id: "ca-4",
        time: "14:22:06",
        message: "MGET feature_flags (12 keys)",
        duration: "4ms",
      },
      {
        id: "ca-5",
        time: "14:21:58",
        message: "HIT session:usr_2290",
        duration: "2ms",
      },
      {
        id: "ca-6",
        time: "14:21:51",
        message: "REPLICA sync checkpoint #482",
        duration: "5ms",
      },
      {
        id: "ca-7",
        time: "14:21:44",
        message: "HIT session:usr_7731",
        duration: "2ms",
      },
      {
        id: "ca-8",
        time: "14:21:37",
        message: "DEL expired:csrf_192",
        duration: "3ms",
      },
      {
        id: "ca-9",
        time: "14:21:29",
        message: "HIT prefs:org_4409",
        duration: "2ms",
      },
      {
        id: "ca-10",
        time: "14:21:20",
        message: "PING cluster heartbeat",
        duration: "1ms",
      },
    ],
    opacity: 60,
  },
  {
    id: "node-worker",
    name: "Index Worker",
    status: "Healthy",
    region: "ap-northeast-1",
    throughput: "8 shards",
    latency: "p99 34ms",
    summary: "Background document indexer processing incremental updates.",
    routeTarget: "index-ap-ne1.internal:9200",
    healthChecks: [
      "Shard allocation · 8/8 green",
      "Queue depth · 14 docs",
      "Segment merge · idle",
    ],
    telemetryEvents: [
      {
        id: "wk-1",
        time: "14:22:17",
        message: "INDEX batch #918 (24 docs)",
        duration: "28ms",
      },
      {
        id: "wk-2",
        time: "14:22:10",
        message: "FLUSH shard-03 segment",
        duration: "34ms",
      },
      {
        id: "wk-3",
        time: "14:22:01",
        message: "INDEX batch #917 (18 docs)",
        duration: "24ms",
      },
      {
        id: "wk-4",
        time: "14:21:52",
        message: "REFRESH catalog alias",
        duration: "19ms",
      },
      {
        id: "wk-5",
        time: "14:21:43",
        message: "INDEX batch #916 (31 docs)",
        duration: "31ms",
      },
      {
        id: "wk-6",
        time: "14:21:35",
        message: "COMPACT shard-07 postings",
        duration: "38ms",
      },
      {
        id: "wk-7",
        time: "14:21:27",
        message: "INDEX batch #915 (12 docs)",
        duration: "17ms",
      },
      {
        id: "wk-8",
        time: "14:21:18",
        message: "SNAPSHOT incremental meta",
        duration: "26ms",
      },
      {
        id: "wk-9",
        time: "14:21:09",
        message: "INDEX batch #914 (20 docs)",
        duration: "25ms",
      },
      {
        id: "wk-10",
        time: "14:21:01",
        message: "HEALTH shard quorum check",
        duration: "9ms",
      },
    ],
    opacity: 45,
  },
]

function CanvasControlsToolbar({
  surfaceSelection,
  onSurfaceSelectionChange,
  panelSide,
  onPanelSideChange,
  keepMounted,
  onKeepMountedChange,
  dismissBehavior,
  onDismissBehaviorChange,
}: {
  readonly surfaceSelection: DemoSurfaceSelection
  readonly onSurfaceSelectionChange: (next: DemoSurfaceSelection) => void
  readonly panelSide: DemoPanelSide
  readonly onPanelSideChange: (next: DemoPanelSide) => void
  readonly keepMounted: boolean
  readonly onKeepMountedChange: (next: boolean) => void
  readonly dismissBehavior: InspectorDismissBehavior
  readonly onDismissBehaviorChange: (next: InspectorDismissBehavior) => void
}) {
  const { state } = useResponsiveInspector()
  const isDrawer = state.surface === "drawer"

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="secondary">
        Surface: {SURFACE_LABELS[state.surface]}
      </Badge>
      <ToggleGroup
        aria-label="Surface selection"
        variant="outline"
        size="sm"
        className="max-w-full flex-wrap"
        value={[surfaceSelection]}
        onValueChange={(nextValues) => {
          const selected = nextValues[0]
          if (selected === "inherit" || selected === "sheet") {
            onSurfaceSelectionChange(selected)
          }
        }}
      >
        <ToggleGroupItem value="inherit">Inherit</ToggleGroupItem>
        <ToggleGroupItem value="sheet">Sheet</ToggleGroupItem>
      </ToggleGroup>
      <ToggleGroup
        aria-label="Panel side"
        variant="outline"
        size="sm"
        className="max-w-full flex-wrap"
        value={[panelSide]}
        onValueChange={(nextValues) => {
          const selected = nextValues[0]
          if (selected === "right" || selected === "left") {
            onPanelSideChange(selected)
          }
        }}
      >
        <ToggleGroupItem value="right">Right</ToggleGroupItem>
        <ToggleGroupItem value="left">Left</ToggleGroupItem>
      </ToggleGroup>
      <Button
        variant="outline"
        size="sm"
        aria-pressed={keepMounted}
        onClick={() => onKeepMountedChange(!keepMounted)}
      >
        Keep mounted: {keepMounted ? "On" : "Off"}
      </Button>
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup
          aria-label="Dismiss behavior"
          variant="outline"
          size="sm"
          className="max-w-full flex-wrap"
          value={[dismissBehavior]}
          onValueChange={(nextValues) => {
            const selected = nextValues[0]
            if (selected === "dismissible" || selected === "peek-locked") {
              onDismissBehaviorChange(selected)
            }
          }}
        >
          <ToggleGroupItem value="dismissible">Dismissible</ToggleGroupItem>
          <ToggleGroupItem value="peek-locked">Peek-locked</ToggleGroupItem>
        </ToggleGroup>
        {!isDrawer ? (
          <span className="text-xs text-muted-foreground">
            Mobile Drawer only
          </span>
        ) : null}
      </div>
    </div>
  )
}

function InspectorPinnedHeader({ node }: { readonly node: WorkspaceNode }) {
  const { state, actions } = useResponsiveInspector()

  if (state.isVerticalSnapActive) {
    return (
      <ResponsiveInspectorHeader>
        <div className="flex items-center justify-between gap-2 text-start">
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <ResponsiveInspectorTitle render={<h4 />}>
                {node.name}
              </ResponsiveInspectorTitle>
              <Badge variant="secondary" className="shrink-0">
                {node.status} · {node.region}
              </Badge>
            </div>
            <ResponsiveInspectorDescription>
              Snap: {String(state.activeSnapPoint ?? "none")} ·{" "}
              {state.dismissBehavior}
            </ResponsiveInspectorDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            aria-expanded={state.isExpanded}
            onClick={() => actions.cycleSnapPoint()}
          >
            {state.isExpanded ? (
              <ChevronDownIcon data-icon="inline-start" aria-hidden="true" />
            ) : (
              <ChevronUpIcon data-icon="inline-start" aria-hidden="true" />
            )}
            {state.isExpanded ? "Collapse" : "Details"}
          </Button>
        </div>
      </ResponsiveInspectorHeader>
    )
  }

  return (
    <ResponsiveInspectorHeader>
      <div className="flex flex-wrap items-center gap-1.5">
        <ResponsiveInspectorTitle render={<h4 />}>
          {node.name}
        </ResponsiveInspectorTitle>
        <Badge variant="secondary">
          {node.status} · {node.region}
        </Badge>
      </div>
      <ResponsiveInspectorDescription>
        {node.summary}
      </ResponsiveInspectorDescription>
    </ResponsiveInspectorHeader>
  )
}

function NodeInspectorControls({
  node,
  onOpacityChange,
}: {
  readonly node: WorkspaceNode
  readonly onOpacityChange: (nodeId: string, nextOpacity: number) => void
}) {
  const { state } = useResponsiveInspector()
  const opacityLabelId = useId()

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-3 gap-2">
          <div className="flex flex-col gap-0.5 rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <span className="text-xs text-muted-foreground">Traffic</span>
            <span className="truncate text-xs font-semibold tabular-nums text-foreground">
              {node.throughput}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <span className="text-xs text-muted-foreground">Latency</span>
            <span className="truncate text-xs font-semibold tabular-nums text-foreground">
              {node.latency}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <span className="text-xs text-muted-foreground">Opacity</span>
            <span className="truncate text-xs font-semibold tabular-nums text-foreground">
              {node.opacity}%
            </span>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {node.summary}
        </p>
      </div>

      <div className="border-t border-border pt-4">
        <FieldGroup>
          <Field>
            <div className="flex items-center justify-between gap-2 text-sm">
              <FieldLabel id={opacityLabelId}>Layer opacity</FieldLabel>
              <span className="tabular-nums text-muted-foreground">
                {node.opacity}%
              </span>
            </div>
            {/* Remount Slider across surface/node changes so Base UI re-measures track width in the new portal. */}
            <Slider
              key={`${state.surface}-${node.id}`}
              aria-labelledby={opacityLabelId}
              data-base-ui-swipe-ignore=""
              value={[node.opacity]}
              min={0}
              max={100}
              onValueChange={(nextValue) => {
                const numeric = Array.isArray(nextValue)
                  ? nextValue[0]
                  : nextValue
                if (typeof numeric === "number") {
                  onOpacityChange(node.id, numeric)
                }
              }}
            />
          </Field>
        </FieldGroup>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/20 p-3">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p className="text-xs font-medium text-foreground">
            Routing &amp; health
          </p>
          <span className="font-mono text-xs text-muted-foreground">
            {node.routeTarget}
          </span>
        </div>
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {node.healthChecks.map((check) => (
            <li key={check}>{check}</li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-foreground">
          Recent telemetry events
        </p>
        <ul className="divide-y divide-border rounded-md border border-border text-xs">
          {node.telemetryEvents.map((event) => (
            <li
              key={event.id}
              className="flex items-center justify-between gap-2 px-2.5 py-2"
            >
              <div
                dir="ltr"
                className="flex min-w-0 items-baseline gap-2 text-foreground"
              >
                <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                  {event.time}
                </span>
                <span className="min-w-0 truncate">{event.message}</span>
              </div>
              <span
                dir="ltr"
                className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground"
              >
                {event.duration}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function InspectorAdaptiveFooter() {
  const { state } = useResponsiveInspector()

  if (state.isVerticalSnapActive) {
    return (
      <ResponsiveInspectorFooter>
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {state.isExpanded
              ? "Swipe down to collapse"
              : "Swipe up for controls"}
          </span>
          <ResponsiveInspectorClose
            render={<Button variant="outline" size="sm" />}
          >
            Close
          </ResponsiveInspectorClose>
        </div>
      </ResponsiveInspectorFooter>
    )
  }

  return (
    <ResponsiveInspectorFooter>
      <ResponsiveInspectorClose render={<Button variant="outline" />}>
        Close inspector
      </ResponsiveInspectorClose>
    </ResponsiveInspectorFooter>
  )
}

export function ResponsiveInspectorDemo() {
  const [nodes, setNodes] = useState<readonly WorkspaceNode[]>(INITIAL_NODES)
  const [surfaceSelection, setSurfaceSelection] =
    useState<DemoSurfaceSelection>("inherit")
  const [panelSide, setPanelSide] = useState<DemoPanelSide>("right")
  const [keepMounted, setKeepMounted] = useState(false)
  const [dismissBehavior, setDismissBehavior] =
    useState<InspectorDismissBehavior>("dismissible")
  const [inspectorHandle] = useState(() =>
    createResponsiveOverlayHandle<WorkspaceNode>(),
  )

  const handleOpacityChange = (nodeId: string, nextOpacity: number) => {
    setNodes((previous) =>
      previous.map((item) =>
        item.id === nodeId ? { ...item, opacity: nextOpacity } : item,
      ),
    )
  }

  const detachedNode =
    nodes.find((item) => item.id === "node-worker") ??
    nodes[0] ??
    INITIAL_NODES[0]

  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label="Detached Inspector Trigger"
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2"
      >
        <span className="text-xs text-muted-foreground">
          Outside-root detached handle trigger
        </span>
        <ResponsiveInspectorTrigger
          handle={inspectorHandle}
          id="detached-node-worker"
          payload={detachedNode}
          render={<Button variant="outline" size="sm" />}
        >
          Quick inspect {detachedNode.name}
        </ResponsiveInspectorTrigger>
      </section>

      <div
        className={cn(
          "flex min-h-96 overflow-hidden rounded-lg border border-border bg-background md:h-112",
          panelSide === "left" && "flex-row-reverse",
        )}
      >
        <ResponsiveInspector
          handle={inspectorHandle}
          responsive={
            surfaceSelection === "sheet" ? SHEET_SURFACE_RESPONSIVE : undefined
          }
          panelProps={{
            side: panelSide,
            keepMounted,
            className: "max-h-112",
          }}
          dismissBehavior={dismissBehavior}
        >
          {({ payload }) => {
            const activeNode =
              (payload !== undefined
                ? nodes.find((item) => item.id === payload.id)
                : undefined) ??
              nodes[0] ??
              INITIAL_NODES[0]

            return (
              <>
                <section
                  aria-label="Topology Canvas"
                  className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col gap-0.5">
                      <p className="font-heading text-base font-medium text-foreground">
                        Topology Canvas
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Select a node to inspect without blocking canvas
                        interaction.
                      </p>
                    </div>
                    <CanvasControlsToolbar
                      surfaceSelection={surfaceSelection}
                      onSurfaceSelectionChange={setSurfaceSelection}
                      panelSide={panelSide}
                      onPanelSideChange={setPanelSide}
                      keepMounted={keepMounted}
                      onKeepMountedChange={setKeepMounted}
                      dismissBehavior={dismissBehavior}
                      onDismissBehaviorChange={setDismissBehavior}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {nodes.map((node) => (
                      <div
                        key={node.id}
                        className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3"
                      >
                        <div className="flex flex-col gap-1">
                          <span className="text-sm font-medium text-foreground">
                            {node.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {node.region} · {node.opacity}%
                          </span>
                        </div>
                        <ResponsiveInspectorTrigger
                          handle={inspectorHandle}
                          id={node.id}
                          payload={node}
                          render={<Button variant="outline" size="sm" />}
                        >
                          Inspect {node.name}
                        </ResponsiveInspectorTrigger>
                      </div>
                    ))}
                  </div>
                </section>

                <ResponsiveInspectorContent>
                  <InspectorPinnedHeader node={activeNode} />
                  <ResponsiveInspectorBody>
                    <NodeInspectorControls
                      node={activeNode}
                      onOpacityChange={handleOpacityChange}
                    />
                  </ResponsiveInspectorBody>
                  <InspectorAdaptiveFooter />
                </ResponsiveInspectorContent>
              </>
            )
          }}
        </ResponsiveInspector>
      </div>
    </div>
  )
}
