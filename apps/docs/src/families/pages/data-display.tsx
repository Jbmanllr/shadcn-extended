import {
  AlertCircleIcon,
  CheckIcon,
  DatabaseIcon,
  FolderGit2Icon,
  LayersIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"

import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Carousel,
  type CarouselApi,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel"
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "@/components/ui/item"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { FamilySection, FamilyShowcaseCard } from "../family-section"
import { getFamilySummary } from "../unified-catalog"

interface CarouselSlide {
  readonly id: string
  readonly badge: string
  readonly title: string
  readonly description: string
  readonly metric: string
}

const CAROUSEL_SLIDES: readonly CarouselSlide[] = [
  {
    id: "styles",
    badge: "Visual Styles",
    title: "5 Base UI Styles Live",
    description:
      "Switch Nova, Vega, Maia, Lyra, and Mira tokens without reloading the page.",
    metric: "63 synced stock primitives",
  },
  {
    id: "surfaces",
    badge: "Adaptive",
    title: "Native, Drawer, and Sheet",
    description:
      "Responsive wrappers preserve Base UI semantics across every Breakpoint.",
    metric: "30 extended components",
  },
  {
    id: "a11y",
    badge: "Accessibility",
    title: "WCAG AA Contrast Verified",
    description:
      "Semantic color tokens maintain legible contrast in both light and dark modes.",
    metric: "0 axe-core violations",
  },
  {
    id: "bundle",
    badge: "Performance",
    title: "Lazy-Loaded Family Chunks",
    description:
      "Heavy visualization and code modules stay isolated to their family routes.",
    metric: "9 canonical families",
  },
] as const

type ChartInterval = "monthly" | "quarterly"

interface ChartDatum {
  readonly period: string
  readonly desktop: number
  readonly mobile: number
}

const CHART_DATASETS: Readonly<Record<ChartInterval, readonly ChartDatum[]>> = {
  monthly: [
    { period: "Jan", desktop: 186, mobile: 92 },
    { period: "Feb", desktop: 240, mobile: 138 },
    { period: "Mar", desktop: 215, mobile: 124 },
    { period: "Apr", desktop: 290, mobile: 175 },
    { period: "May", desktop: 264, mobile: 162 },
    { period: "Jun", desktop: 318, mobile: 204 },
  ],
  quarterly: [
    { period: "Q1", desktop: 641, mobile: 354 },
    { period: "Q2", desktop: 872, mobile: 541 },
    { period: "Q3", desktop: 936, mobile: 618 },
    { period: "Q4", desktop: 1120, mobile: 745 },
  ],
}

const CHART_CONFIG = {
  desktop: {
    label: "Desktop",
    color: "var(--chart-1)",
  },
  mobile: {
    label: "Mobile",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig

interface WorkspaceItemEntry {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly icon: typeof DatabaseIcon
}

const WORKSPACE_ITEMS: readonly WorkspaceItemEntry[] = [
  {
    id: "registry-sync",
    title: "Registry Manifest Sync",
    description: "Validates Base UI primitive parity across all 5 styles.",
    icon: FolderGit2Icon,
  },
  {
    id: "edge-cache",
    title: "Static Asset Cache",
    description: "Serves prerendered routes and JSON schemas at the edge.",
    icon: DatabaseIcon,
  },
  {
    id: "a11y-gate",
    title: "Accessibility Gate",
    description: "Audits landmarks, headings, and contrast in light and dark.",
    icon: ShieldCheckIcon,
  },
] as const

interface ShortcutEntry {
  readonly label: string
  readonly keys: readonly string[]
}

const KEYBOARD_SHORTCUTS: readonly ShortcutEntry[] = [
  { label: "Open command search", keys: ["⌘", "K"] },
  { label: "Switch style preset", keys: ["⇧", "⌘", "P"] },
  { label: "Toggle color theme", keys: ["D"] },
  { label: "Dismiss active overlay", keys: ["Esc"] },
] as const

interface UsageTableRow {
  readonly component: string
  readonly family: string
  readonly status: "Stable" | "Synced" | "Verified"
  readonly variant: "default" | "secondary" | "outline"
  readonly primitives: number
}

const USAGE_ROWS: readonly UsageTableRow[] = [
  {
    component: "Overlays",
    family: "overlays",
    status: "Verified",
    variant: "default",
    primitives: 13,
  },
  {
    component: "Forms & Inputs",
    family: "forms",
    status: "Synced",
    variant: "secondary",
    primitives: 14,
  },
  {
    component: "Data Display",
    family: "data-display",
    status: "Stable",
    variant: "outline",
    primitives: 7,
  },
  {
    component: "Feedback",
    family: "feedback",
    status: "Stable",
    variant: "outline",
    primitives: 7,
  },
] as const

const USAGE_TOTAL = USAGE_ROWS.reduce((sum, row) => sum + row.primitives, 0)

function isChartInterval(value: unknown): value is ChartInterval {
  return value === "monthly" || value === "quarterly"
}

function AvatarShowcase() {
  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <div className="flex flex-col items-center gap-1.5">
          <Avatar size="sm">
            <AvatarFallback className="text-foreground/80">AL</AvatarFallback>
          </Avatar>
          <span className="font-mono text-[11px] text-muted-foreground">
            sm
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <Avatar size="default">
            <AvatarFallback className="text-foreground/80">JM</AvatarFallback>
          </Avatar>
          <span className="font-mono text-[11px] text-muted-foreground">
            default
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <Avatar size="lg">
            <AvatarFallback className="text-foreground/80">SK</AvatarFallback>
            <AvatarBadge aria-hidden="true">
              <CheckIcon aria-hidden="true" />
            </AvatarBadge>
          </Avatar>
          <span className="font-mono text-[11px] text-muted-foreground">
            lg + badge
          </span>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <AvatarGroup>
          <Avatar>
            <AvatarFallback className="text-foreground/80">AL</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback className="text-foreground/80">JM</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback className="text-foreground/80">TR</AvatarFallback>
          </Avatar>
          <AvatarGroupCount className="text-foreground/80">+4</AvatarGroupCount>
        </AvatarGroup>
        <span className="text-xs text-muted-foreground">
          Stacked AvatarGroup with overflow count
        </span>
      </div>
    </div>
  )
}

function BadgeShowcase() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge variant="default">Default</Badge>
        <Badge variant="secondary">Secondary</Badge>
        <Badge variant="destructive">Destructive</Badge>
        <Badge variant="outline">Outline</Badge>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge variant="default">
          <CheckIcon aria-hidden="true" data-icon="inline-start" />
          Verified
        </Badge>
        <Badge variant="secondary">
          <SparklesIcon aria-hidden="true" data-icon="inline-start" />
          Base UI
        </Badge>
        <Badge variant="destructive">
          <AlertCircleIcon aria-hidden="true" data-icon="inline-start" />
          Deprecated
        </Badge>
        <Badge variant="outline">
          <LayersIcon aria-hidden="true" data-icon="inline-start" />5 Styles
        </Badge>
      </div>
    </div>
  )
}

function CarouselShowcase() {
  const [api, setApi] = useState<CarouselApi>()
  const [currentSlide, setCurrentSlide] = useState(1)

  useEffect(() => {
    if (!api) {
      return
    }
    const handleSelect = () => {
      setCurrentSlide(api.selectedScrollSnap() + 1)
    }
    handleSelect()
    api.on("select", handleSelect)
    api.on("reInit", handleSelect)
    return () => {
      api.off("select", handleSelect)
      api.off("reInit", handleSelect)
    }
  }, [api])

  return (
    <div className="flex w-full flex-col items-center gap-3">
      {/* Reserve 48px horizontal clearance (px-12) so -left-12/-right-12 controls never overflow 390px viewports. */}
      <div data-carousel-frame="true" className="mx-auto w-full max-w-md px-12">
        <Carousel
          aria-label="Design system highlights"
          setApi={setApi}
          className="w-full"
        >
          <CarouselContent>
            {CAROUSEL_SLIDES.map((slide) => (
              <CarouselItem key={slide.id}>
                <Card size="sm">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="secondary">{slide.badge}</Badge>
                    </div>
                    <CardTitle>{slide.title}</CardTitle>
                    <CardDescription>{slide.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="font-mono text-xs text-muted-foreground">
                      {slide.metric}
                    </p>
                  </CardContent>
                </Card>
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious />
          <CarouselNext />
        </Carousel>
      </div>
      <p className="text-xs text-muted-foreground tabular-nums">
        Slide {currentSlide} of {CAROUSEL_SLIDES.length}
      </p>
    </div>
  )
}

function ChartShowcase() {
  const [interval, setInterval] = useState<ChartInterval>("monthly")
  const chartData = [...CHART_DATASETS[interval]]

  return (
    <div className="flex w-full min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h4 className="text-sm font-medium text-foreground">
            Interactive Preview Traffic
          </h4>
          <p className="text-xs text-muted-foreground">
            Desktop vs. mobile sessions rendered with semantic chart tokens.
          </p>
        </div>

        <ToggleGroup
          aria-label="Chart interval"
          variant="outline"
          size="sm"
          spacing={0}
          value={[interval]}
          onValueChange={(values) => {
            const next = values[0]
            if (isChartInterval(next)) {
              setInterval(next)
            }
          }}
        >
          <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
          <ToggleGroupItem value="quarterly">Quarterly</ToggleGroupItem>
        </ToggleGroup>
      </div>

      <ChartContainer
        config={CHART_CONFIG}
        className="min-h-[220px] max-h-[300px] w-full"
      >
        <BarChart accessibilityLayer data={chartData}>
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="period"
            tickLine={false}
            tickMargin={10}
            axisLine={false}
          />
          <ChartTooltip content={<ChartTooltipContent />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="desktop" fill="var(--color-desktop)" radius={4} />
          <Bar dataKey="mobile" fill="var(--color-mobile)" radius={4} />
        </BarChart>
      </ChartContainer>
    </div>
  )
}

function ItemShowcase() {
  const [enabledIds, setEnabledIds] = useState<ReadonlySet<string>>(
    () => new Set(["registry-sync", "a11y-gate"]),
  )

  const toggleItem = (id: string) => {
    setEnabledIds((current) => {
      const next = new Set(current)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  return (
    <div className="w-full max-w-md rounded-lg border border-border bg-card p-2">
      <ItemGroup aria-label="Workspace checks">
        {WORKSPACE_ITEMS.map((entry, index) => {
          const Icon = entry.icon
          const isEnabled = enabledIds.has(entry.id)
          return (
            <div key={entry.id} role="listitem" className="flex flex-col">
              <Item variant={isEnabled ? "outline" : "default"} size="sm">
                <ItemMedia variant="icon">
                  <Icon aria-hidden="true" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{entry.title}</ItemTitle>
                  <ItemDescription>{entry.description}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <Button
                    type="button"
                    size="xs"
                    variant={isEnabled ? "secondary" : "outline"}
                    onClick={() => toggleItem(entry.id)}
                  >
                    {isEnabled ? "Active" : "Enable"}
                  </Button>
                </ItemActions>
              </Item>
              {index < WORKSPACE_ITEMS.length - 1 && (
                <ItemSeparator role="none" />
              )}
            </div>
          )
        })}
      </ItemGroup>
    </div>
  )
}

function KbdShowcase() {
  return (
    <div className="flex w-full max-w-sm flex-col gap-2.5">
      {KEYBOARD_SHORTCUTS.map((shortcut) => (
        <div
          key={shortcut.label}
          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 text-xs"
        >
          <span className="text-foreground">{shortcut.label}</span>
          {shortcut.keys.length > 1 ? (
            <KbdGroup>
              {shortcut.keys.map((keyLabel) => (
                <Kbd key={keyLabel} className="text-foreground/80">
                  {keyLabel}
                </Kbd>
              ))}
            </KbdGroup>
          ) : (
            <Kbd className="text-foreground/80">{shortcut.keys[0]}</Kbd>
          )}
        </div>
      ))}
    </div>
  )
}

function TableShowcase() {
  return (
    <div className="w-full min-w-0">
      <Table>
        <TableCaption>
          Sample family coverage across responsive and stock Base UI primitives.
        </TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Family</TableHead>
            <TableHead>Slug</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-end">Components</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {USAGE_ROWS.map((row) => (
            <TableRow key={row.family}>
              <TableCell className="font-medium">{row.component}</TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">
                {row.family}
              </TableCell>
              <TableCell>
                <Badge variant={row.variant}>{row.status}</Badge>
              </TableCell>
              <TableCell className="text-end tabular-nums">
                {row.primitives}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Sample subtotal</TableCell>
            <TableCell className="text-end tabular-nums">
              {USAGE_TOTAL}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}

export default function DataDisplayFamilyPage() {
  const summary = getFamilySummary("data-display")

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={summary.stockCount}
        description="Official @shadcn Base UI data-display primitives rendered live across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="avatar">
          <AvatarShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="badge">
          <BadgeShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="carousel" fullWidth>
          <CarouselShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="chart" fullWidth>
          <ChartShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="item">
          <ItemShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="kbd">
          <KbdShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="table" fullWidth>
          <TableShowcase />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
