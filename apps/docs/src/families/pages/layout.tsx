import { ArrowRightIcon, ChevronsUpDownIcon } from "lucide-react"
import { Fragment, useId, useState } from "react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { AspectRatio } from "@/components/ui/aspect-ratio"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { DirectionProvider, useDirection } from "@/components/ui/direction"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../family-section"

interface AspectPreset {
  readonly id: "wide" | "classic" | "square"
  readonly label: string
  readonly ratio: number
  readonly caption: string
}

const ASPECT_PRESETS: readonly AspectPreset[] = [
  {
    id: "wide",
    label: "16:9",
    ratio: 16 / 9,
    caption: "Widescreen preview container",
  },
  {
    id: "classic",
    label: "4:3",
    ratio: 4 / 3,
    caption: "Standard media viewport",
  },
  {
    id: "square",
    label: "1:1",
    ratio: 1,
    caption: "Balanced thumbnail frame",
  },
] as const

const SCROLL_AREA_RELEASES = [
  { version: "v0.9.4", summary: "Multi-style Base UI token parity" },
  { version: "v0.9.3", summary: "Resizable split-panel handle states" },
  { version: "v0.9.2", summary: "DirectionProvider RTL logical utilities" },
  { version: "v0.9.1", summary: "ScrollArea overlay thumb transitions" },
  { version: "v0.9.0", summary: "Unified 9-family catalog routes" },
  { version: "v0.8.8", summary: "Adaptive Drawer and Sheet surfaces" },
  { version: "v0.8.7", summary: "HybridTooltip Input Capability detection" },
  { version: "v0.8.6", summary: "Wall Time and DST Disambiguation" },
  { version: "v0.8.5", summary: "Staged Draft Selection Commit controls" },
  { version: "v0.8.4", summary: "Action Sheet nested drill-down views" },
] as const

const COLLAPSIBLE_FILES = [
  "src/components/ui/collapsible.tsx",
  "src/components/ui/resizable.tsx",
] as const

function AccordionShowcase() {
  return (
    <Accordion defaultValue={["adaptive-surfaces"]} className="w-full max-w-md">
      <AccordionItem value="adaptive-surfaces">
        <AccordionTrigger>How do adaptive surfaces resolve?</AccordionTrigger>
        <AccordionContent>
          Each component resolves its active Surface—Native Surface, Drawer, or
          Sheet—using a mobile-first Resolution Cascade across Breakpoints.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="visual-styles">
        <AccordionTrigger>Are all five visual styles synced?</AccordionTrigger>
        <AccordionContent>
          Every stock primitive is mirrored across Nova, Vega, Maia, Lyra, and
          Mira so switching styles in the header updates all cards live.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="locked-spec" disabled>
        <AccordionTrigger className="data-disabled:pointer-events-none data-disabled:opacity-50">
          Archived layout contract (disabled)
        </AccordionTrigger>
        <AccordionContent>
          This section is disabled to demonstrate native Base UI disabled state
          styling.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

function AspectRatioShowcase() {
  const [presetId, setPresetId] = useState<AspectPreset["id"]>("wide")
  const activePreset =
    ASPECT_PRESETS.find((preset) => preset.id === presetId) ?? ASPECT_PRESETS[0]

  return (
    <div className="flex w-full max-w-xs flex-col items-center gap-3">
      <ToggleGroup
        aria-label="Aspect ratio preset"
        variant="outline"
        size="sm"
        spacing={0}
        value={[presetId]}
        onValueChange={(values) => {
          const next = values[0]
          if (next === "wide" || next === "classic" || next === "square") {
            setPresetId(next)
          }
        }}
      >
        {ASPECT_PRESETS.map((preset) => (
          <ToggleGroupItem key={preset.id} value={preset.id}>
            {preset.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="w-full">
        <AspectRatio
          ratio={activePreset.ratio}
          className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-border bg-muted px-4 text-center"
        >
          <Badge variant="outline">{activePreset.label}</Badge>
          <p className="text-xs text-foreground/75">{activePreset.caption}</p>
        </AspectRatio>
      </div>
    </div>
  )
}

function CardShowcase() {
  const [published, setPublished] = useState(false)

  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>Release Checklist</CardTitle>
        <CardDescription>
          Confirm synced styles and layout checks before tagging.
        </CardDescription>
        <CardAction>
          <Badge variant={published ? "default" : "secondary"}>
            {published ? "Published" : "Draft"}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Synced primitives</span>
            <span className="font-mono text-xs text-foreground">63 / 63</span>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Primitive runtime</span>
            <span className="font-mono text-xs text-foreground">
              @base-ui/react
            </span>
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <div className="flex w-full items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setPublished(false)}
          >
            Reset
          </Button>
          <Button type="button" size="sm" onClick={() => setPublished(true)}>
            {published ? "Published" : "Publish"}
          </Button>
        </div>
      </CardFooter>
    </Card>
  )
}

function CollapsibleShowcase() {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="flex w-full max-w-sm flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3 px-1">
        <span className="text-sm font-medium text-foreground">
          3 synced layout files
        </span>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={open ? "Hide synced files" : "Show synced files"}
            />
          }
          className="data-disabled:pointer-events-none data-disabled:opacity-50"
        >
          <ChevronsUpDownIcon aria-hidden="true" />
        </CollapsibleTrigger>
      </div>
      <div className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-foreground">
        src/components/ui/accordion.tsx
      </div>
      <CollapsibleContent className="flex flex-col gap-2">
        {COLLAPSIBLE_FILES.map((filePath) => (
          <div
            key={filePath}
            className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-foreground"
          >
            {filePath}
          </div>
        ))}
      </CollapsibleContent>
    </Collapsible>
  )
}

function DirectionSampleSurface() {
  const activeDirection = useDirection()
  const inputId = useId()
  const [workspaceName, setWorkspaceName] = useState("")
  const isRtl = activeDirection === "rtl"

  return (
    <div
      dir={activeDirection}
      data-direction-surface={activeDirection}
      className="flex w-full flex-col gap-3 rounded-lg border border-border bg-card p-3 text-start"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">
          {isRtl
            ? "معاينة الاتجاه من اليمين إلى اليسار"
            : "Directional surface"}
        </span>
        <Badge variant="outline">{activeDirection.toUpperCase()}</Badge>
      </div>

      <Field>
        <FieldLabel htmlFor={inputId}>
          {isRtl ? "اسم مساحة العمل" : "Workspace name"}
        </FieldLabel>
        <div className="flex items-center gap-2">
          <Input
            id={inputId}
            value={workspaceName}
            onChange={(event) => setWorkspaceName(event.target.value)}
            placeholder={isRtl ? "نظام التصميم" : "Design System"}
          />
          <Button type="button" size="sm">
            {isRtl ? "متابعة" : "Continue"}
            <ArrowRightIcon
              aria-hidden="true"
              data-icon="inline-end"
              className="rtl:rotate-180"
            />
          </Button>
        </div>
      </Field>
    </div>
  )
}

export interface DirectionShowcaseProps {
  readonly defaultDirection?: "ltr" | "rtl" | undefined
}

export function DirectionShowcase({
  defaultDirection = "ltr",
}: DirectionShowcaseProps) {
  const [direction, setDirection] = useState<"ltr" | "rtl">(defaultDirection)

  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">Reading direction</span>
        <ToggleGroup
          aria-label="Reading direction"
          variant="outline"
          size="sm"
          spacing={0}
          value={[direction]}
          onValueChange={(values) => {
            const next = values[0]
            if (next === "ltr" || next === "rtl") {
              setDirection(next)
            }
          }}
        >
          <ToggleGroupItem value="ltr">LTR</ToggleGroupItem>
          <ToggleGroupItem value="rtl">RTL</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <DirectionProvider direction={direction}>
        <DirectionSampleSurface />
      </DirectionProvider>
    </div>
  )
}

function ResizableShowcase() {
  return (
    <div className="h-52 w-full max-w-lg overflow-hidden rounded-lg border border-border bg-card">
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel defaultSize="38%" minSize="25%">
          <div className="flex h-full flex-col items-center justify-center gap-1 bg-muted/40 p-3 text-center">
            <span className="text-xs font-medium text-foreground">Sidebar</span>
            <span className="text-xs text-foreground/75">Drag handle</span>
          </div>
        </ResizablePanel>
        <ResizableHandle
          withHandle
          aria-label="Resize sidebar and workspace panels"
        />
        <ResizablePanel defaultSize="62%" minSize="30%">
          <ResizablePanelGroup orientation="vertical">
            <ResizablePanel defaultSize="55%" minSize="30%">
              <div className="flex h-full flex-col items-center justify-center gap-1 bg-card p-3 text-center">
                <span className="text-xs font-medium text-foreground">
                  Editor
                </span>
                <span className="text-xs text-muted-foreground">
                  Primary pane
                </span>
              </div>
            </ResizablePanel>
            <ResizableHandle
              withHandle
              aria-label="Resize editor and console panels"
            />
            <ResizablePanel defaultSize="45%" minSize="25%">
              <div className="flex h-full flex-col items-center justify-center gap-1 bg-muted/30 p-3 text-center">
                <span className="text-xs font-medium text-foreground">
                  Console
                </span>
                <span className="text-xs text-foreground/75">Build logs</span>
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}

function ScrollAreaShowcase() {
  return (
    <ScrollArea className="h-48 w-full max-w-sm rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-2 p-3">
        <p className="text-xs font-medium text-foreground">Recent snapshots</p>
        {SCROLL_AREA_RELEASES.map((entry, index) => (
          <Fragment key={entry.version}>
            {index > 0 ? <Separator /> : null}
            <div className="flex items-center justify-between gap-3 py-0.5 text-xs">
              <span className="font-mono font-medium text-foreground">
                {entry.version}
              </span>
              <span className="truncate text-muted-foreground">
                {entry.summary}
              </span>
            </div>
          </Fragment>
        ))}
      </div>
    </ScrollArea>
  )
}

function SeparatorShowcase() {
  return (
    <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-foreground">
          Base UI Primitives
        </p>
        <p className="text-xs text-muted-foreground">
          Accessible structural dividers styled with semantic tokens.
        </p>
      </div>
      <Separator />
      <div className="flex h-5 items-center gap-3 text-xs font-medium text-foreground">
        <span>Layout</span>
        <Separator orientation="vertical" />
        <span>Forms</span>
        <Separator orientation="vertical" />
        <span>Pickers</span>
      </div>
    </div>
  )
}

export default function LayoutFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="extended"
        title="Extended Components"
        count={2}
        description="Pure style-agnostic core layout branch primitives adapting across Breakpoints and Input Capabilities with zero wrapper DOM elements."
      >
        <FamilyShowcaseCard slug="adaptive" fullWidth>
          <ExtendedDemoCanvas
            name="adaptive"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="by-input" fullWidth>
          <ExtendedDemoCanvas
            name="by-input"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>
      </FamilySection>

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={8}
        description="Official @shadcn Base UI layout primitives synced across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="accordion">
          <AccordionShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="aspect-ratio">
          <AspectRatioShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="card">
          <CardShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="collapsible">
          <CollapsibleShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="direction">
          <DirectionShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="resizable" fullWidth>
          <ResizableShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="scroll-area">
          <ScrollAreaShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="separator">
          <SeparatorShowcase />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
