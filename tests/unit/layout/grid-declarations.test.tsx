import { Children, Fragment, isValidElement, type ReactElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { Grid, GridCell, GridMark } from "@/components/ui/shadcn-extended/grid"
import { collectGridDeclarations } from "@/components/ui/shadcn-extended/grid-declarations"
import * as responsive from "@/components/ui/shadcn-extended/grid-responsive"
import * as guides from "@/components/ui/shadcn-extended/grid-guides"

import { gridRenderLimits } from "../../../scripts/quality/limits"

function Group() {
  return (
    <>
      <GridCell />
      <GridCell />
    </>
  )
}

const cell = <GridCell key="cell" />
const mark = <GridMark key="mark" x={2} y={2} />
const clip = <GridCell key="clip" solid colStart={1} rowStart={1} colSpan={2} />

type Phase = "collection" | "application"
type ExtraVisit = "inspect" | "read" | "walk"

// Count array reads and React element inspections independently. Singleton
// arrays keep React's static sibling key validation outside the observations.
// Stop before React renders the returned tree.
function visits(
  nodes: readonly ReactElement[],
  extra?: { phase: Phase; visit: ExtraVisit },
) {
  let phase: Phase = "collection"
  const counts = nodes.map(() => ({
    reads: { collection: 0, application: 0 },
    inspections: { collection: 0, application: 0 },
  }))
  const occurrences = nodes.map(
    (node, i) =>
      new Proxy(node, {
        get(target, key, receiver) {
          if (key === "$$typeof") counts[i].inspections[phase]++
          return Reflect.get(target, key, receiver)
        },
      }),
  )
  const children = occurrences.map(
    (node, i) =>
      new Proxy([node], {
        get(target, key, receiver) {
          if (key === "0") counts[i].reads[phase]++
          // A shallow copy for the output inspects no child.
          if (key === "slice") return target.slice.bind(target)
          return Reflect.get(target, key, receiver)
        },
      }),
  )
  const plan = guides.planGridGuides
  const planning = vi
    .spyOn(guides, "planGridGuides")
    .mockImplementation((inputs) => {
      if (extra) {
        phase = extra.phase
        if (extra.visit === "inspect") isValidElement(occurrences[0])
        if (extra.visit === "read") Reflect.get(children[0], "0")
        if (extra.visit === "walk") Children.count(children)
      }
      phase = "application"
      return plan(inputs)
    })
  try {
    Grid({ columns: 3, rows: 2, children: <Fragment>{children}</Fragment> })
    return counts.flatMap(({ reads, inspections }) => [reads, inspections])
  } finally {
    planning.mockRestore()
  }
}

function checkVisits(counts: ReturnType<typeof visits>, changes: boolean) {
  for (const { collection, application } of counts) {
    expect(collection, "GR16").toBe(gridRenderLimits.GR16)
    expect(application, changes ? "GR17" : "GR18").toBe(
      changes ? gridRenderLimits.GR17 : gridRenderLimits.GR18,
    )
  }
}

function arrayChildren(node: unknown): readonly unknown[] {
  const children = isValidElement<{ children: unknown }>(node)
    ? node.props.children
    : node
  if (!Array.isArray(children))
    throw Error("Expected an array of Grid children")
  return children
}

describe("Grid Declaration Order", () => {
  it.each([
    ["plain cells", [cell, cell], false],
    ["opaque group alone", [<Group key="group" />], false],
    ["unbound mark", [mark], false],
    ["clipping", [cell, clip], true],
    ["mixed fallback guides", [<Group key="group" />, cell], true],
    ["competing marks", [mark, mark], true],
    [
      "clipping, placement and priority",
      [cell, mark, clip, <GridCell key="release" colStart={4} />, mark],
      true,
    ],
  ] as const)(
    "collects once and applies changes only when needed for %s",
    (_, nodes, changes) => {
      checkVisits(visits(nodes), changes)
    },
  )

  it("reuses placement and untouched branches when clipping and binding repeated marks together", () => {
    const stable = <Fragment key="stable">{[[cell, mark]]}</Fragment>
    const changed = <Fragment key="changed">{[[cell, clip, mark]]}</Fragment>
    const starts = vi.spyOn(responsive, "resolveResponsiveStart")
    const spans = vi.spyOn(responsive, "resolveResponsiveSpan")
    try {
      const grid = Grid({ columns: 3, rows: 2, children: [[stable, changed]] })
      // One resolution per axis for each direct cell, before rendering the cells.
      expect(starts).toHaveBeenCalledTimes(6)
      expect(spans).toHaveBeenCalledTimes(6)
      const content = arrayChildren(grid).find(
        (child: unknown) => isValidElement(child) && child.type === Fragment,
      )
      const [first, second] = arrayChildren(arrayChildren(content)[0])
      expect(first).toBe(stable)
      expect(second).not.toBe(changed)
      expect(isValidElement(second) && second.key).toBe(changed.key)
      const [unchanged, clipped, bound] = arrayChildren(
        arrayChildren(second)[0],
      )
      expect(unchanged).toBe(cell)
      expect(clipped).not.toBe(clip)
      expect(bound).not.toBe(mark)
    } finally {
      starts.mockRestore()
      spans.mockRestore()
    }
  })

  it.each(["inspect", "read", "walk"] as const)(
    "detects extra work for GR16, GR17 and GR18 (%s)",
    (visit) => {
      expect(() =>
        checkVisits(
          visits([cell, cell], { phase: "collection", visit }),
          false,
        ),
      ).toThrow("GR16")
      expect(() =>
        checkVisits(
          visits([mark, mark], { phase: "application", visit }),
          true,
        ),
      ).toThrow("GR17")
      expect(() =>
        checkVisits(
          visits([cell, cell], { phase: "application", visit }),
          false,
        ),
      ).toThrow("GR18")
    },
  )

  it("normalizes style.display with trim and lowercase identically for hasConditionalCells and cell.hidden (L-6)", () => {
    const resolvedCols = responsive.resolveResponsiveColumns(2, "container")
    const resolvedRows = responsive.resolveResponsiveRows(
      undefined,
      "container",
    )

    for (const display of ["none", " NONE ", "\tNone\n"]) {
      const decl = collectGridDeclarations(
        [
          <GridCell key="hidden" style={{ display }} colSpan={2} />,
          <GridCell key="visible" />,
        ],
        "container",
        resolvedCols,
        resolvedRows,
      )
      expect(decl.hasConditionalCells).toBe(true)
      expect(decl.cells[0]?.hidden).toBe(true)
      expect(decl.cells[1]?.hidden).toBe(false)
    }

    const blockDecl = collectGridDeclarations(
      [<GridCell key="visible" style={{ display: " BLOCK " }} />],
      "container",
      resolvedCols,
      resolvedRows,
    )
    expect(blockDecl.hasConditionalCells).toBe(false)
    expect(blockDecl.cells[0]?.hidden).toBe(false)
  })
})
