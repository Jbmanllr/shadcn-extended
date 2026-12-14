import type { CSSProperties, ReactNode } from "react"

import {
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"

type GuideLineStyle = CSSProperties & {
  "--_g-line": string
}

export interface GridGuidesLayerProps {
  readonly verticalLineCount: number
  readonly horizontalLineCount: number
  readonly cornerMarks: CornerMarksFinish | undefined
}

/**
 * Renders the shared gutter anchor (only when at least one guide exists),
 * continuous interior vertical/horizontal guide boundaries, and optional
 * `CornerMarks` via the shared `corner-marks` renderer.
 */
export function GridGuidesLayer({
  verticalLineCount,
  horizontalLineCount,
  cornerMarks,
}: GridGuidesLayerProps): ReactNode {
  const needsGutter = verticalLineCount > 0 || horizontalLineCount > 0
  if (!needsGutter && cornerMarks === undefined) {
    return null
  }

  const guides: ReactNode[] = []

  if (needsGutter) {
    guides.push(
      <span key="grid-gutter" aria-hidden="true" data-grid-gutter="" />,
    )
  }

  for (let line = 2; line <= verticalLineCount + 1; line += 1) {
    const lineStyle: GuideLineStyle = { "--_g-line": String(line) }
    guides.push(
      <span
        key={`v-${line}`}
        aria-hidden="true"
        data-slot="grid-guide"
        data-axis="vertical"
        data-line={line}
        style={lineStyle}
      />,
    )
  }

  for (let line = 2; line <= horizontalLineCount + 1; line += 1) {
    const lineStyle: GuideLineStyle = { "--_g-line": String(line) }
    guides.push(
      <span
        key={`h-${line}`}
        aria-hidden="true"
        data-slot="grid-guide"
        data-axis="horizontal"
        data-line={line}
        style={lineStyle}
      />,
    )
  }

  if (cornerMarks !== undefined) {
    guides.push(<CornerMarks key="grid-corners" finish={cornerMarks} />)
  }

  return guides
}
