"use client"

import { useRef, useState } from "react"
import { ArrowUpIcon } from "lucide-react"

import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
  type ScrollProgressEdge,
} from "@/components/ui/scroll-progress"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

const EDGES: readonly ScrollProgressEdge[] = ["top", "bottom", "left", "right"]

const DEMO_CHAPTERS = [
  {
    title: "1. Shared rAF Store",
    body: "A single ScrollProgress provider shares one passive scroll subscription across linear bars, rings, segments, and percentage readouts with zero React re-renders per pixel.",
  },
  {
    title: "2. Four Edge Directions",
    body: "Anchor ScrollProgressBar or ScrollProgressSegments to top, bottom, left, or right in sticky, fixed, or static layout flow.",
  },
  {
    title: "3. Circular SVG Ring",
    body: "ScrollProgressRing uses normalized pathLength={100} stroke-dashoffset so any size fills smoothly clockwise from 12 o'clock while composing ScrollProgressValue or a Back-to-Top button.",
  },
  {
    title: "4. Segmented Track",
    body: "ScrollProgressSegments splits continuous scroll progress into crisp stepped slices with GPU scale transforms and full Base UI useRender parity.",
  },
] as const

export function ScrollProgressDemo() {
  const [edge, setEdge] = useState<ScrollProgressEdge>("top")
  const containerRef = useRef<HTMLDivElement | null>(null)
  const isVertical = edge === "left" || edge === "right"

  const scrollToTop = () => {
    containerRef.current?.scrollTo({ top: 0, behavior: "smooth" })
  }

  return (
    <ScrollProgress container={containerRef}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ToggleGroup
            variant="outline"
            size="sm"
            aria-label="Scroll progress edge"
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
              <ScrollProgressValue />
            </ScrollProgressRing>
            <ScrollProgressRing
              size="sm"
              aria-label="Scroll preview to top"
              render={<button type="button" onClick={scrollToTop} />}
            >
              <ArrowUpIcon aria-hidden="true" className="size-3.5" />
            </ScrollProgressRing>
          </div>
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
              className={
                edge === "left"
                  ? "absolute inset-y-0 left-0 z-10"
                  : "absolute inset-y-0 right-0 z-10"
              }
              aria-label="Vertical reading progress"
            />
          ) : null}

          <div
            ref={containerRef}
            tabIndex={0}
            aria-label="Scrollable reading preview"
            data-testid="scroll-progress-demo-container"
            className="relative h-48 overflow-y-auto focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {edge === "top" ? (
              <ScrollProgressBar
                edge="top"
                position="sticky"
                size="sm"
                aria-label="Top sticky reading progress"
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
                aria-label="Bottom sticky reading progress"
              />
            ) : null}
          </div>
        </div>
      </div>
    </ScrollProgress>
  )
}
