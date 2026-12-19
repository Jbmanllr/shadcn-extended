import { Button } from "@/components/ui/button"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"

const FINISH_SAMPLE_META: Record<
  CornerMarksFinish,
  { readonly label: string; readonly note: string }
> = {
  crosshair: { label: "Crosshair", note: "Default centered plus" },
  dots: { label: "Dots", note: "6px filled circles" },
  brackets: { label: "Brackets", note: "Inward L corners" },
  extend: { label: "Extend", note: "Two outward arms" },
  crop: { label: "Crop", note: "Outward arms with 4px gap" },
}

export function CornerMarksDemo() {
  return (
    <div className="flex w-full max-w-2xl flex-col gap-6 p-3">
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-medium text-foreground">
          Positioned stock Button, link, and borderless panel
        </h4>
        <div className="flex flex-wrap items-center gap-4">
          <Button variant="outline" className="relative">
            Deploy release
            <CornerMarks />
          </Button>

          <a
            href="#corner-marks-usage"
            className="relative inline-flex h-9 items-center border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Read styling guide
            <CornerMarks finish="brackets" />
          </a>

          <div className="relative bg-muted/60 px-3.5 py-2 text-xs text-primary [--corner-border-width:0px]">
            <span className="text-foreground">Borderless panel</span>
            <CornerMarks finish="dots" />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-medium text-foreground">
          All five finishes ({CORNER_MARKS_FINISHES.length})
        </h4>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
          {CORNER_MARKS_FINISHES.map((finish) => {
            const sample = FINISH_SAMPLE_META[finish]
            return (
              <div
                key={finish}
                className="relative border border-border bg-card px-3 py-2.5"
              >
                <p className="text-xs font-medium text-foreground">
                  {sample.label}
                </p>
                <p className="text-xs text-muted-foreground">{sample.note}</p>
                <CornerMarks finish={finish} />
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-medium text-foreground">
          Single group frame & logical corner suppression
        </h4>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="relative flex items-center justify-between gap-2 border border-border bg-card px-3 py-2.5">
            <span className="text-xs text-foreground">
              One CornerMarks on a group
            </span>
            <Button size="sm" variant="outline">
              Action
            </Button>
            <CornerMarks finish="crosshair" />
          </div>

          <div className="grid grid-cols-2">
            <div className="relative border border-border bg-card px-3 py-2.5 text-xs text-foreground">
              Start box
              <CornerMarks className="[--corner-start-end:transparent] [--corner-end-end:transparent]" />
            </div>
            <div className="relative -ms-px border border-border bg-card px-3 py-2.5 text-xs text-foreground">
              End box
              <CornerMarks />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
