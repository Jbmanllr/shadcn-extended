"use client"

import { memo, type RefObject } from "react"
import { ArrowUpIcon, LayersIcon, SparklesIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"

export type SectionId = "hero" | "features" | "pricing" | "footer"
export type ScrollContainerChoice = "window" | "custom"

export interface SectionLinkItem {
  readonly value: SectionId
  readonly label: string
}

export const SECTION_LINKS: readonly SectionLinkItem[] = [
  { value: "hero", label: "Overview" },
  { value: "features", label: "Architecture" },
  { value: "pricing", label: "Pricing" },
  { value: "footer", label: "Footer" },
]

const HERO_HIGHLIGHTS = [
  {
    title: "Zero-CLS Shell",
    description:
      "Opacity-only backdrop layer with constant blur radius on glass tiers.",
  },
  {
    title: "0 Per-Pixel Renders",
    description:
      "Discrete scroll transitions keep header renders bounded and inset renders at zero.",
  },
  {
    title: "Local Anchor Offset",
    description:
      "Sections below use --header-scroll-padding-top without mutating the root html element.",
  },
] as const

const FEATURE_CARDS = [
  {
    title: "Zero-CLS Morphing Shell",
    tag: "Double-Layer",
    body: "Outer <header> stays free of transform, backdrop-filter, and will-change while the inner bar animates bounded width, radius, and translate3d.",
  },
  {
    title: "Dual-Context Render Isolation",
    tag: "0 Inset Re-renders",
    body: "Layout metadata and discrete scroll state live in separate contexts so ResponsiveHeaderInset stays completely untouched during scroll.",
  },
  {
    title: "Opt-In Header Density",
    tag: "Local CSS Tokens",
    body: "Container className height and width changes never alter typography or icons unless Header Density (xs, sm, md, lg) is opted into.",
  },
  {
    title: "Retraction Lock & Fixed Portals",
    tag: "Base UI Native",
    body: "Opening a ResponsiveNavigationMenu popup, Drawer, or Sheet automatically acquires a Retraction Lock and uses fixed positioning inside sticky headers.",
  },
] as const

const PRICING_TIERS = [
  {
    name: "Starter",
    price: "$0",
    cadence: "forever",
    summary: "Standalone hooks and flat Base UI components for personal sites.",
    highlights: [
      "use-scroll-state with pooled observers",
      "use-nav-indicator zero-runtime CSS engine",
      "Keyboard and prefers-reduced-motion parity",
    ],
  },
  {
    name: "Studio",
    price: "$29",
    cadence: "per workspace",
    summary: "Morphing marketing headers with Breakpoint × Scroll matrices.",
    highlights: [
      "All 5 presets plus orthogonal visual axes",
      "Scroll Landmark crossing transitions",
      "Opt-in --header-scroll-progress custom properties",
    ],
  },
  {
    name: "Enterprise",
    price: "$99",
    cadence: "per organization",
    summary:
      "Composable ResponsiveNavigationMenu with Drawer and Sheet parity.",
    highlights: [
      "Automatic Retraction Lock across portaled overlays",
      "Deterministic SSR with zero hydration mismatches",
      "Hermetic CLI registry isolation across aliases",
    ],
  },
] as const

export interface PlaygroundPageSectionsProps {
  readonly heroRef: RefObject<HTMLElement | null>
  readonly pricingRef: RefObject<HTMLElement | null>
  readonly heroBadgeRef: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef: RefObject<HTMLSpanElement | null>
  readonly scrollContainer: ScrollContainerChoice
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export const PlaygroundPageSections = memo(function PlaygroundPageSections({
  heroRef,
  pricingRef,
  heroBadgeRef,
  pricingBadgeRef,
  scrollContainer,
  onJumpToSection,
}: PlaygroundPageSectionsProps) {
  return (
    <>
      <main className="w-full">
        <section
          ref={heroRef}
          id="hero"
          aria-labelledby="playground-hero-heading"
          className="relative flex min-h-144 flex-col justify-center border-b border-border bg-muted/40 px-6 pt-28 pb-20"
        >
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Scroll Landmark: hero</Badge>
              <Badge variant="outline">
                Phase:{" "}
                <span
                  ref={heroBadgeRef}
                  data-testid="playground-hero-landmark-phase"
                >
                  visible
                </span>
              </Badge>
              <Badge variant="outline">
                Container:{" "}
                {scrollContainer === "window"
                  ? "window"
                  : "overflow-y: auto container"}
              </Badge>
            </div>

            <div className="flex max-w-3xl flex-col gap-3">
              <h1
                id="playground-hero-heading"
                className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl"
              >
                ResponsiveHeader Fullscreen Playground
              </h1>
              <p className="text-base text-muted-foreground sm:text-lg">
                Scroll to exercise presets, Breakpoint × Scroll overrides,
                Header Flow transitions, opt-in Header Density, Scroll Landmark
                crossing, Nav Indicator policies, and ResponsiveNavigationMenu
                Retraction Lock with zero competing outer chrome.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={() => onJumpToSection("features")}>
                <SparklesIcon aria-hidden="true" data-icon="inline-start" />
                Explore Architecture
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => onJumpToSection("pricing")}
              >
                Jump to Pricing Landmark
              </Button>
            </div>

            <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3">
              {HERO_HIGHLIGHTS.map((item) => (
                <Card key={item.title}>
                  <CardHeader>
                    <CardTitle>{item.title}</CardTitle>
                    <CardDescription>{item.description}</CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section
          id="features"
          aria-labelledby="playground-features-heading"
          className="scroll-mt-(--header-scroll-padding-top) border-b border-border px-6 py-24"
        >
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
            <div className="flex max-w-2xl flex-col gap-2">
              <Badge variant="outline" className="w-fit">
                Architecture
              </Badge>
              <h2
                id="playground-features-heading"
                className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
              >
                Orthogonal axes built on the Resolution Cascade
              </h2>
              <p className="text-sm text-muted-foreground">
                Header Behavior and Header Flow remain scroll-invariant while
                Header Chrome, Header Fill, border, shadow, top offset, and
                opt-in Header Density adapt across Breakpoints, scroll state,
                and Scroll Landmarks.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {FEATURE_CARDS.map((card) => (
                <Card key={card.title}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>
                        <h3>{card.title}</h3>
                      </CardTitle>
                      <Badge variant="secondary">{card.tag}</Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{card.body}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section
          ref={pricingRef}
          id="pricing"
          aria-labelledby="playground-pricing-heading"
          className="min-h-144 scroll-mt-(--header-scroll-padding-top) border-b border-border bg-muted/30 px-6 py-24"
        >
          <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">Scroll Landmark: pricing</Badge>
                <Badge variant="outline">
                  Phase:{" "}
                  <span
                    ref={pricingBadgeRef}
                    data-testid="playground-pricing-landmark-phase"
                  >
                    upcoming
                  </span>
                </Badge>
              </div>
              <h2
                id="playground-pricing-heading"
                className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
              >
                Pricing Scroll Landmark Section
              </h2>
              <p className="max-w-2xl text-sm text-muted-foreground">
                Scroll this section into and past the viewport top to observe
                the pricing Scroll Landmark transition from upcoming to visible
                to passed, and enable Pricing Scroll Landmark shift in the dock
                to morph Header Chrome and Header Fill on crossing.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {PRICING_TIERS.map((tier) => (
                <Card key={tier.name} className="justify-between">
                  <CardHeader>
                    <CardTitle>
                      <h3>{tier.name}</h3>
                    </CardTitle>
                    <CardDescription>{tier.summary}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex flex-col gap-4">
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-semibold text-foreground">
                          {tier.price}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          / {tier.cadence}
                        </span>
                      </div>
                      <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
                        {tier.highlights.map((item) => (
                          <li key={item} className="flex items-start gap-2">
                            <LayersIcon
                              aria-hidden="true"
                              className="mt-0.5 size-3.5 shrink-0 text-primary"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer
        id="footer"
        className="min-h-112 scroll-mt-(--header-scroll-padding-top) bg-card px-6 py-20"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-semibold text-foreground">
                End of Scroll Runway
              </h2>
              <p className="max-w-xl text-sm text-muted-foreground">
                Extra vertical runway guarantees both hero and pricing Scroll
                Landmarks reach the passed phase on tall viewports and lets you
                scroll back up to inspect retractable Header Behavior.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onJumpToSection("hero")}
            >
              <ArrowUpIcon aria-hidden="true" data-icon="inline-start" />
              Back to Top
            </Button>
          </div>
          <Separator />
          <p className="text-xs text-muted-foreground">
            shadcn-extended · Base UI ResponsiveHeader Playground
          </p>
        </div>
      </footer>
    </>
  )
})
