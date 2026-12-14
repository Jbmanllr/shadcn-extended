import { gridIntersectionCeilings } from "../../../scripts/quality/limits"

export interface GridIntersectionsCounts {
  /** GI1: Live ResizeObservers per enabled Grid (ceiling 1). */
  readonly liveResizeObservers?: number | undefined
  /** GI2: Observers owned by an individual cell (ceiling 0). */
  readonly cellOwnedObservers?: number | undefined
  /** GI3: Observers added by a duplicate detector (ceiling 0). */
  readonly duplicateObservers?: number | undefined
  /** GI3: Geometry reads added by a duplicate detector (ceiling 0). */
  readonly duplicateReads?: number | undefined
  /** GI3: Intersection calculations added by a duplicate detector (ceiling 0). */
  readonly duplicateCalculations?: number | undefined
  /** GI3: Automatic marks added by a duplicate detector (ceiling 0). */
  readonly duplicateMarks?: number | undefined
  /** GI4: Batched intersection calculations per Grid per animation frame (ceiling 1). */
  readonly calculationsPerFrame?: number | undefined
  /** GI5: Independent geometry calculations per mark (ceiling 0). */
  readonly perMarkGeometryReads?: number | undefined
  /** GI6: Geometry reads per affected cell per update (ceiling 1). */
  readonly affectedCellReads?: number | undefined
  /** GI7: Geometry reads per unaffected cell per update (ceiling 0). */
  readonly unaffectedCellReads?: number | undefined
  /** GI8: Intersection recalculations per color-only change (ceiling 0). */
  readonly colorRecalculations?: number | undefined
  /** GI9: Geometry reads per guide/frame opacity change (ceiling 0). */
  readonly opacityReads?: number | undefined
  /** GI10: Intersection recalculations per guide/frame opacity change (ceiling 0). */
  readonly opacityRecalculations?: number | undefined
  /** GI11: New observers per guide/frame opacity change (ceiling 0). */
  readonly opacityNewObservers?: number | undefined
  /** GI12: Geometry reads per mark appearance / finish / pattern change (ceiling 0). */
  readonly appearanceReads?: number | undefined
  /** GI13: Intersection recalculations per mark appearance / finish / pattern change (ceiling 0). */
  readonly appearanceRecalculations?: number | undefined
  /** GI14: New observers per mark appearance / finish / pattern change (ceiling 0). */
  readonly appearanceNewObservers?: number | undefined
  /** GI15: Geometry reads per mark priority change (ceiling 0). */
  readonly priorityReads?: number | undefined
  /** GI16: Intersection recalculations per mark priority change (ceiling 0). */
  readonly priorityRecalculations?: number | undefined
  /** GI17: New observers per mark priority change (ceiling 0). */
  readonly priorityNewObservers?: number | undefined
  /** GI18: Detector-triggered React updates for unchanged results (ceiling 0). */
  readonly unchangedReactUpdates?: number | undefined
  /** GI19: Live observers while disabled or after teardown (ceiling 0). */
  readonly disabledOrTeardownObservers?: number | undefined
  /** GI19: Geometry reads while disabled or after teardown (ceiling 0). */
  readonly disabledOrTeardownReads?: number | undefined
}

export interface GridIntersectionCounterRule {
  readonly id: keyof typeof gridIntersectionCeilings
  readonly field: keyof GridIntersectionsCounts
  readonly label: string
  readonly limit: number
}

export const GRID_INTERSECTION_COUNTER_RULES: readonly GridIntersectionCounterRule[] =
  [
    {
      id: "GI1",
      field: "liveResizeObservers",
      label: "GI1 liveResizeObservers",
      limit: gridIntersectionCeilings.GI1,
    },
    {
      id: "GI2",
      field: "cellOwnedObservers",
      label: "GI2 cellOwnedObservers",
      limit: gridIntersectionCeilings.GI2,
    },
    {
      id: "GI3",
      field: "duplicateObservers",
      label: "GI3 duplicateObservers",
      limit: gridIntersectionCeilings.GI3,
    },
    {
      id: "GI3",
      field: "duplicateReads",
      label: "GI3 duplicateReads",
      limit: gridIntersectionCeilings.GI3,
    },
    {
      id: "GI3",
      field: "duplicateCalculations",
      label: "GI3 duplicateCalculations",
      limit: gridIntersectionCeilings.GI3,
    },
    {
      id: "GI3",
      field: "duplicateMarks",
      label: "GI3 duplicateMarks",
      limit: gridIntersectionCeilings.GI3,
    },
    {
      id: "GI4",
      field: "calculationsPerFrame",
      label: "GI4 calculationsPerFrame",
      limit: gridIntersectionCeilings.GI4,
    },
    {
      id: "GI5",
      field: "perMarkGeometryReads",
      label: "GI5 perMarkGeometryReads",
      limit: gridIntersectionCeilings.GI5,
    },
    {
      id: "GI6",
      field: "affectedCellReads",
      label: "GI6 affectedCellReads",
      limit: gridIntersectionCeilings.GI6,
    },
    {
      id: "GI7",
      field: "unaffectedCellReads",
      label: "GI7 unaffectedCellReads",
      limit: gridIntersectionCeilings.GI7,
    },
    {
      id: "GI8",
      field: "colorRecalculations",
      label: "GI8 colorRecalculations",
      limit: gridIntersectionCeilings.GI8,
    },
    {
      id: "GI9",
      field: "opacityReads",
      label: "GI9 opacityReads",
      limit: gridIntersectionCeilings.GI9,
    },
    {
      id: "GI10",
      field: "opacityRecalculations",
      label: "GI10 opacityRecalculations",
      limit: gridIntersectionCeilings.GI10,
    },
    {
      id: "GI11",
      field: "opacityNewObservers",
      label: "GI11 opacityNewObservers",
      limit: gridIntersectionCeilings.GI11,
    },
    {
      id: "GI12",
      field: "appearanceReads",
      label: "GI12 appearanceReads",
      limit: gridIntersectionCeilings.GI12,
    },
    {
      id: "GI13",
      field: "appearanceRecalculations",
      label: "GI13 appearanceRecalculations",
      limit: gridIntersectionCeilings.GI13,
    },
    {
      id: "GI14",
      field: "appearanceNewObservers",
      label: "GI14 appearanceNewObservers",
      limit: gridIntersectionCeilings.GI14,
    },
    {
      id: "GI15",
      field: "priorityReads",
      label: "GI15 priorityReads",
      limit: gridIntersectionCeilings.GI15,
    },
    {
      id: "GI16",
      field: "priorityRecalculations",
      label: "GI16 priorityRecalculations",
      limit: gridIntersectionCeilings.GI16,
    },
    {
      id: "GI17",
      field: "priorityNewObservers",
      label: "GI17 priorityNewObservers",
      limit: gridIntersectionCeilings.GI17,
    },
    {
      id: "GI18",
      field: "unchangedReactUpdates",
      label: "GI18 unchangedReactUpdates",
      limit: gridIntersectionCeilings.GI18,
    },
    {
      id: "GI19",
      field: "disabledOrTeardownObservers",
      label: "GI19 disabledOrTeardownObservers",
      limit: gridIntersectionCeilings.GI19,
    },
    {
      id: "GI19",
      field: "disabledOrTeardownReads",
      label: "GI19 disabledOrTeardownReads",
      limit: gridIntersectionCeilings.GI19,
    },
  ]

/**
 * Deterministic ADR-0036 budget assertion shared by T1 unit negative controls
 * and T2 Chromium/WebKit browser checks. Throws on any violation above the
 * approved `gridIntersectionCeilings` value.
 */
export function checkGridIntersections(
  gridLabel: string,
  updateLabel: string,
  counts: GridIntersectionsCounts,
): Readonly<Record<string, number>> {
  const observed: Record<string, number> = {}
  for (let i = 0; i < GRID_INTERSECTION_COUNTER_RULES.length; i += 1) {
    const rule = GRID_INTERSECTION_COUNTER_RULES[i]
    const measured = counts[rule.field]
    if (measured === undefined) {
      continue
    }
    if (
      !Number.isSafeInteger(measured) ||
      measured < 0 ||
      measured > rule.limit
    ) {
      throw new Error(
        `${gridLabel} / ${updateLabel} / ${rule.label} measured ${measured}, permitted ${rule.limit}`,
      )
    }
    observed[rule.label] = measured
  }
  return observed
}
