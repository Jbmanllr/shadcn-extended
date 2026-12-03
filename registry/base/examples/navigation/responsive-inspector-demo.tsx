"use client"

import { useId, useState } from "react"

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
} from "@/components/ui/responsive-inspector"
import { Slider } from "@/components/ui/slider"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

interface WorkspaceNode {
  readonly id: string
  readonly name: string
  readonly region: string
  readonly summary: string
  readonly opacity: number
}

const INITIAL_NODES: readonly [WorkspaceNode, ...WorkspaceNode[]] = [
  {
    id: "node-gateway",
    name: "Edge Gateway",
    region: "eu-west-1",
    summary: "Primary ingress router handling 14.2k req/s.",
    opacity: 85,
  },
  {
    id: "node-cache",
    name: "Session Cache",
    region: "us-east-1",
    summary: "Replicated key-value store with 99.4% hit rate.",
    opacity: 60,
  },
  {
    id: "node-worker",
    name: "Index Worker",
    region: "ap-northeast-1",
    summary: "Background document indexer running 8 shards.",
    opacity: 45,
  },
]

function InspectorSnapToolbar() {
  const { state, actions } = useResponsiveInspector()

  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
      <div className="flex flex-col gap-0.5">
        <span className="font-medium text-foreground">
          Surface: {state.surface}
        </span>
        <span className="text-muted-foreground">
          Snap: {String(state.activeSnapPoint ?? "none")} ·{" "}
          {state.dismissBehavior}
        </span>
      </div>
      {state.isVerticalSnapActive ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => actions.cycleSnapPoint()}
        >
          {state.isExpanded ? "Collapse" : "Expand"}
        </Button>
      ) : null}
    </div>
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
    <div className="flex flex-col gap-4">
      <InspectorSnapToolbar />

      <div className="flex flex-col gap-1 rounded-md border border-border bg-background p-3 text-sm">
        <span className="font-medium text-foreground">{node.region}</span>
        <p className="text-muted-foreground">{node.summary}</p>
      </div>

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
  )
}

export function ResponsiveInspectorDemo() {
  const [nodes, setNodes] = useState<readonly WorkspaceNode[]>(INITIAL_NODES)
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

  return (
    <div className="flex min-h-96 overflow-hidden rounded-lg border border-border bg-background">
      <ResponsiveInspector
        handle={inspectorHandle}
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
                className="flex min-w-0 flex-1 flex-col gap-4 p-4"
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
                  <ToggleGroup
                    aria-label="Dismiss behavior"
                    variant="outline"
                    size="sm"
                    value={[dismissBehavior]}
                    onValueChange={(nextValues) => {
                      const selected = nextValues[0]
                      if (
                        selected === "dismissible" ||
                        selected === "peek-locked"
                      ) {
                        setDismissBehavior(selected)
                      }
                    }}
                  >
                    <ToggleGroupItem value="dismissible">
                      Dismissible
                    </ToggleGroupItem>
                    <ToggleGroupItem value="peek-locked">
                      Peek-locked
                    </ToggleGroupItem>
                  </ToggleGroup>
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
                <ResponsiveInspectorHeader>
                  <ResponsiveInspectorTitle>
                    {activeNode.name}
                  </ResponsiveInspectorTitle>
                  <ResponsiveInspectorDescription>
                    Persistent companion inspector for {activeNode.region}.
                  </ResponsiveInspectorDescription>
                </ResponsiveInspectorHeader>
                <ResponsiveInspectorBody>
                  <NodeInspectorControls
                    node={activeNode}
                    onOpacityChange={handleOpacityChange}
                  />
                </ResponsiveInspectorBody>
                <ResponsiveInspectorFooter>
                  <ResponsiveInspectorClose
                    render={<Button variant="outline" />}
                  >
                    Close inspector
                  </ResponsiveInspectorClose>
                </ResponsiveInspectorFooter>
              </ResponsiveInspectorContent>
            </>
          )
        }}
      </ResponsiveInspector>
    </div>
  )
}
