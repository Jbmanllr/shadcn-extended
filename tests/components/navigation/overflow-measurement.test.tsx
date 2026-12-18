import { useLayoutEffect, useRef, useState } from "react"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"

import {
  createOverflowMeasurement,
  SCROLLABLE_OVERFLOW,
  type OverflowPolicy,
} from "@/lib/overflow-measurement"
import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"
import { checkOverflow } from "../../setup/overflow/budget"
import { trackOverflowReads, unmeasured } from "../../setup/overflow/reads"
import { nextFrames, withHydratedRoot } from "../../setup/browser-helpers"

const suffix: OverflowPolicy = function* (count) {
  for (let start = count - 1; start >= 0; start--) {
    yield { start, end: count }
  }
}

const links = [
  { id: "home", label: "Home", size: "50.25px" },
  { id: "docs", label: "Docs", size: "40px" },
  { id: "api", label: "API", size: "30px" },
]

function Row({
  id,
  entries = links,
  width = 125.25,
}: {
  id: string
  entries?: typeof links
  width?: number
}) {
  const [layout, setLayout] = useState(SCROLLABLE_OVERFLOW)
  const ref = useRef<HTMLDivElement>(null)
  const observer = useRef<ReturnType<typeof createOverflowMeasurement> | null>(
    null,
  )

  useLayoutEffect(() => {
    const current = createOverflowMeasurement(ref.current!, setLayout)
    observer.current = current
    return () => current.disconnect()
  }, [])
  useLayoutEffect(() => {
    const row = ref.current!
    observer.current!.update({
      entries: [...row.querySelectorAll("[data-size]")],
      trigger: row.querySelector("[data-trigger]")!,
      gapProbe: row.querySelector("[data-gap]")!,
      policy: suffix,
    })
  })

  return (
    <div
      id={id}
      ref={ref}
      style={{
        display: "flex",
        position: "relative",
        columnGap: "2.5px",
        inlineSize: width,
        overflowX: layout.scrollable ? "auto" : "visible",
        whiteSpace: "nowrap",
      }}
    >
      {entries.map(({ id: key, label, size }, index) =>
        index >= layout.start && index < layout.end ? (
          index === layout.start ? (
            <button
              type="button"
              key="more"
              style={{ flex: "none", inlineSize: 20, padding: 0 }}
            >
              …
            </button>
          ) : null
        ) : (
          <a
            href={`#${key}`}
            id={`${id}-${key}`}
            key={key}
            style={{ flex: "none", inlineSize: size }}
          >
            {label}
          </a>
        ),
      )}
      <div
        inert
        aria-hidden="true"
        style={{
          position: "absolute",
          visibility: "hidden",
          overflow: "hidden",
          inset: 0,
          columnGap: "inherit",
        }}
      >
        <span
          data-gap=""
          style={{
            display: "flex",
            columnGap: "inherit",
            inlineSize: "max-content",
            blockSize: 1,
          }}
        >
          <span />
          <span />
        </span>
        {entries.map(({ id: key, label, size }) => (
          <div
            data-size={key}
            key={key}
            style={{ display: "flex", inlineSize: "max-content" }}
          >
            <span style={{ inlineSize: size }}>{label}</span>
          </div>
        ))}
        <div data-trigger="" style={{ inlineSize: "max-content" }}>
          <div style={{ inlineSize: 20 }} />
        </div>
      </div>
    </div>
  )
}

function visible(row: HTMLElement) {
  return [...row.querySelectorAll("a, button")].map((link) => link.textContent)
}

function CountOnly() {
  const { head } = useBreadcrumbCollapse(links, 4)
  return <div id="count-only">{head.length}</div>
}

describe("Core overflow measurement", () => {
  it("fits each allocation independently and recovers after the minimum stops fitting", async () => {
    const reads = trackOverflowReads()
    const { unmount } = await render(
      <>
        <Row id="a" />
        <Row id="b" />
      </>,
    )
    const row = document.getElementById("a")!
    const sibling = document.getElementById("b")!
    await nextFrames()
    for (const list of [row, sibling]) {
      const initial = reads.counts(list)
      expect(initial.observers).toBe(1)
      expect(initial.boxes.size).toBe(4)
      expect(initial.styles.get(list)).toBe(1)
      checkOverflow(list.id, "initial", initial)
    }
    expect(visible(row)).toEqual(["Home", "Docs", "API"])
    expect(row.style.overflowX).toBe("visible")
    for (const [width, expected] of [
      [125, ["Home", "Docs", "…"]],
      [115, ["Home", "…"]],
      [125.25, ["Home", "Docs", "API"]],
      [20, ["…"]],
      [19.75, ["Home", "Docs", "API"]],
      [100, ["Home", "…"]],
    ] as const) {
      reads.reset()
      row.style.inlineSize = `${width}px`
      await nextFrames()
      for (const list of [row, sibling]) {
        checkOverflow(list.id, `allocate ${width}`, {
          ...reads.counts(list),
          widthOnly: true,
        })
      }
      expect(visible(row)).toEqual(expected)
      expect(row.style.overflowX).toBe(width === 19.75 ? "auto" : "visible")
      if (width === 19.75)
        expect(row.scrollWidth).toBeGreaterThan(row.clientWidth)
      expect(visible(sibling)).toEqual(["Home", "Docs", "API"])
    }
    reads.reset()
    await unmount()
    for (const list of [row, sibling]) {
      checkOverflow(list.id, "teardown", { remaining: reads.remaining(list) })
    }
  })
  it("keeps the full row through server rendering and leaves count-only Breadcrumb Collapse unobserved", async () => {
    const reads = trackOverflowReads()
    await withHydratedRoot(
      <>
        <Row id="hydrate" width={100} />
        <CountOnly />
      </>,
      async () => {
        const row = document.getElementById("hydrate")!
        expect(visible(row)).toEqual(["Home", "…"])
        expect(reads.counts(row).observers).toBe(1)
        const count = document.getElementById("count-only")!
        expect(count.textContent).toBe("3")
        expect(reads.counts(count).observers).toBe(0)
        expect(reads.counts(count)).toEqual(unmeasured)
      },
      {
        beforeHydrate() {
          const row = document.getElementById("hydrate")!
          expect(reads.counts(row)).toEqual(unmeasured)
          expect(visible(row)).toEqual(["Home", "Docs", "API"])
          expect(row.style.overflowX).toBe("auto")
          expect(reads.counts(row).observers).toBe(0)
        },
      },
    )
  })

  it("refreshes only changed probes across visible and hidden edits, spacing, fonts and reorder", async () => {
    const reads = trackOverflowReads()
    const entries = links.map((entry) => ({ ...entry, size: "max-content" }))
    const { rerender, unmount } = await render(
      <Row id="edit" entries={entries} />,
    )
    const row = document.getElementById("edit")!
    row.style.font = "10px monospace"
    row.style.inlineSize = "94px"
    await nextFrames()
    expect(visible(row)).toEqual(["Home", "Docs", "API"])
    async function check(
      update: string,
      affected: string[],
      expected: string[],
    ) {
      await nextFrames()
      const counts = reads.counts(row)
      checkOverflow(row.id, update, {
        ...counts,
        affectedBoxes: new Set(
          affected.map((key) => row.querySelector(`[data-size="${key}"]`)),
        ),
        spacingChanged: update === "gap",
        affectedStyles: new Set(update === "gap" ? [row] : []),
      })
      expect(counts.boxes.size).toBe(affected.length)
      expect(visible(row)).toEqual(expected)
      reads.reset()
    }
    reads.reset()
    const long = { ...entries[0], label: "Dashboard" }
    await rerender(<Row id="edit" entries={[long, entries[1], entries[2]]} />)
    await check("visible", ["home"], ["Dashboard", "…"])
    const short = { ...entries[1], label: "D" }
    await rerender(<Row id="edit" entries={[long, short, entries[2]]} />)
    await check("hidden", ["docs"], ["Dashboard", "D", "API"])
    row.style.columnGap = "10px"
    await check("gap", [], ["Dashboard", "…"])
    row.style.fontSize = "20px"
    await check("font", ["home", "docs", "api"], ["…"])
    await rerender(<Row id="edit" entries={[short, entries[2], long]} />)
    await check("order", [], ["D", "API", "…"])
    row.style.zoom = "1.25"
    await nextFrames()
    expect(visible(row)).toEqual(["D", "API", "…"])
    checkOverflow(row.id, "zoom", reads.counts(row))
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth)
    expect(row.querySelectorAll("a")).toHaveLength(2)
    expect(row.querySelectorAll("[inert] :is(a,button,[id])")).toHaveLength(0)
    await unmount()
  })
})
