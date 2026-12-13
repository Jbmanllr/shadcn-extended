"use client"

import { useCallback, useRef, useState } from "react"
import { cn } from "cn"
import { ArrowUpIcon } from "lucide-react"

import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
  type ScrollProgressEdge,
  type ScrollProgressProps,
} from "@/components/ui/shadcn-extended/scroll-progress"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const EDGES: readonly ScrollProgressEdge[] = ["top", "bottom", "left", "right"]

type DemoSemanticsMode = "progressbar" | "decorative"
type DemoRangeMode = "full" | "intro"
type DemoFormatMode = "percent" | "chapters"

const INTRO_RANGE = Object.freeze({ start: 0, end: 160 })

const DEMO_CHAPTERS = [
  {
    title: "1. Synchronized Scroll Tracking",
    body: "One ScrollProgress container updates the linear bar, circular rings, segmented track, and live percentage readout together as you scroll.",
  },
  {
    title: "2. Four Edge Directions",
    body: "Switch between top, bottom, left, and right above to anchor the progress bar along any edge of the reading container.",
  },
  {
    title: "3. Circular Progress Ring",
    body: "ScrollProgressRing fills clockwise from 12 o'clock and can wrap either a live percentage readout or a scroll-to-top button.",
  },
  {
    title: "4. Segmented Track",
    body: "ScrollProgressSegments splits continuous reading progress into discrete chapter slices that fill smoothly in sequence.",
  },
] as const

function formatChapterProgress(progress: number): string {
  return `${Math.round(progress * DEMO_CHAPTERS.length)}/${DEMO_CHAPTERS.length}`
}

export function ScrollProgressDemo() {
  const [edge, setEdge] = useState<ScrollProgressEdge>("top")
  const [semantics, setSemantics] = useState<DemoSemanticsMode>("progressbar")
  const [rangeMode, setRangeMode] = useState<DemoRangeMode>("full")
  const [formatMode, setFormatMode] = useState<DemoFormatMode>("percent")
  const containerRef = useRef<HTMLDivElement | null>(null)
  const telemetryRef = useRef<HTMLSpanElement | null>(null)
  const isVertical = edge === "left" || edge === "right"
  const isDecorative = semantics === "decorative"

  const scrollToTop = () => {
    containerRef.current?.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleProgress = useCallback<
    NonNullable<ScrollProgressProps["onProgress"]>
  >((metrics) => {
    const el = telemetryRef.current
    if (el !== null) {
      el.textContent = `y: ${Math.round(metrics.y)}px · ${Math.round(metrics.progress * 100)}%`
    }
  }, [])

  const barSemanticsProps = isDecorative
    ? ({ role: "presentation", "aria-hidden": true } as const)
    : ({
        role: "progressbar",
        "aria-label": isVertical
          ? "Vertical reading progress"
          : edge === "top"
            ? "Top sticky reading progress"
            : "Bottom sticky reading progress",
      } as const)

  return (
    <ScrollProgress
      container={containerRef}
      range={rangeMode === "intro" ? INTRO_RANGE : undefined}
      onProgress={handleProgress}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="Scroll progress edge"
            className="max-w-full flex-wrap"
            value={[edge]}
            onValueChange={(next) => {
              const picked = EDGES.find((dir) => dir === next[0])
              if (picked !== undefined) {
                setEdge(picked)
              }
            }}
          >
            {EDGES.map((dir) => (
              <ToggleGroupItem key={dir} value={dir}>
                {dir}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <div className="flex items-center gap-2">
            <ScrollProgressRing size="sm" aria-label="Container reading ring">
              <ScrollProgressValue
                format={
                  formatMode === "chapters" ? formatChapterProgress : undefined
                }
              />
            </ScrollProgressRing>
            <ScrollProgressRing
              size="sm"
              aria-label="Scroll preview to top"
              onClick={scrollToTop}
            >
              <ArrowUpIcon aria-hidden="true" />
            </ScrollProgressRing>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              variant="outline"
              size="sm"
              aria-label="Scroll progress semantics"
              className="max-w-full flex-wrap"
              value={[semantics]}
              onValueChange={(next) => {
                const picked = next[0]
                if (picked === "progressbar" || picked === "decorative") {
                  setSemantics(picked)
                }
              }}
            >
              <ToggleGroupItem value="progressbar">Progressbar</ToggleGroupItem>
              <ToggleGroupItem value="decorative">Decorative</ToggleGroupItem>
            </ToggleGroup>

            <ToggleGroup
              variant="outline"
              size="sm"
              aria-label="Scroll progress range"
              className="max-w-full flex-wrap"
              value={[rangeMode]}
              onValueChange={(next) => {
                const picked = next[0]
                if (picked === "full" || picked === "intro") {
                  setRangeMode(picked)
                }
              }}
            >
              <ToggleGroupItem value="full">Full range</ToggleGroupItem>
              <ToggleGroupItem value="intro">0–160px</ToggleGroupItem>
            </ToggleGroup>

            <ToggleGroup
              variant="outline"
              size="sm"
              aria-label="Scroll progress format"
              className="max-w-full flex-wrap"
              value={[formatMode]}
              onValueChange={(next) => {
                const picked = next[0]
                if (picked === "percent" || picked === "chapters") {
                  setFormatMode(picked)
                }
              }}
            >
              <ToggleGroupItem value="percent">Percent</ToggleGroupItem>
              <ToggleGroupItem value="chapters">Chapters</ToggleGroupItem>
            </ToggleGroup>
          </div>

          <span
            ref={telemetryRef}
            data-slot="scroll-progress-demo-telemetry"
            className="font-mono text-xs text-muted-foreground tabular-nums"
          >
            y: 0px · 0%
          </span>
        </div>

        <ScrollProgressSegments
          segments={4}
          position="static"
          size="sm"
          aria-label="Chapter progress"
        />

        <div className="relative overflow-hidden rounded-lg border border-border bg-card">
          {isVertical ? (
            <ScrollProgressBar
              edge={edge}
              position="static"
              size="sm"
              className={cn(
                "absolute inset-y-0 z-10",
                edge === "left" ? "left-0" : "right-0",
              )}
              {...barSemanticsProps}
            />
          ) : null}

          <div
            ref={containerRef}
            role="region"
            tabIndex={0}
            aria-label="Scrollable reading preview"
            className="relative h-48 overflow-y-auto focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {edge === "top" ? (
              <ScrollProgressBar
                edge="top"
                position="sticky"
                size="sm"
                {...barSemanticsProps}
              />
            ) : null}

            <div className="flex flex-col gap-3 p-4">
              {DEMO_CHAPTERS.map((chapter) => (
                <section
                  key={chapter.title}
                  className="rounded-md border border-border/70 bg-muted/30 p-3"
                >
                  <h4 className="text-xs font-semibold text-foreground">
                    {chapter.title}
                  </h4>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {chapter.body}
                  </p>
                </section>
              ))}
            </div>

            {edge === "bottom" ? (
              <ScrollProgressBar
                edge="bottom"
                position="sticky"
                size="sm"
                {...barSemanticsProps}
              />
            ) : null}
          </div>
        </div>
      </div>
    </ScrollProgress>
  )
}
