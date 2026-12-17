"use client"

import { memo, useEffect, type ReactNode, type RefObject } from "react"
import {
  ArrowUpIcon,
  KeyboardIcon,
  LayersIcon,
  MenuIcon,
  SparklesIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  NavbarTrigger,
  useNavbarDisclosure,
  useNavbarLayout,
  useNavbarScroll,
} from "@/components/ui/shadcn-extended/navbar"
import { Separator } from "@/components/ui/separator"

import type {
  DomRenderCounter,
  ScrollContainerChoice,
  SectionId,
} from "./workbench-model"

/**
 * Production-safe commit counter for the `<Navbar>` subtree. Subscribes to the
 * same split Navbar contexts as `<Navbar>` so counts increment identically in
 * dev, test, and production builds (where React strips `<Profiler onRender>`).
 */
export const NavbarCommitProbe = memo(function NavbarCommitProbe({
  counter,
}: {
  readonly counter: DomRenderCounter
}) {
  useNavbarLayout()
  useNavbarDisclosure()
  useNavbarScroll()

  useEffect(() => {
    counter.increment()
  })

  return null
})

/**
 * Production-safe commit counter for the `<NavbarInset>` subtree. Subscribes
 * exclusively to `useNavbarLayout()` (mirroring `<NavbarInset>`) so scroll
 * transitions keep the inset render count flat while layout changes increment it.
 */
export const InsetCommitProbe = memo(function InsetCommitProbe({
  counter,
}: {
  readonly counter: DomRenderCounter
}) {
  useNavbarLayout()

  useEffect(() => {
    counter.increment()
  })

  return null
})

const HERO_HIGHLIGHTS = [
  {
    title: "4-Edge Zero-CLS Grid",
    description:
      "Constant DOM order (Navbar then NavbarInset) across top, bottom, left, and right edges.",
  },
  {
    title: "Split Context Isolation",
    description:
      "Layout, disclosure, actions, and discrete scroll contexts keep NavbarInset at zero scroll re-renders.",
  },
  {
    title: "Safari 26 & WCAG 2.4.11",
    description:
      "Post-transition hidden detaches off-screen glass backdrops while active-edge scroll-padding clears focus.",
  },
] as const

const FEATURE_CARDS = [
  {
    title: "6 Presets × Orthogonal Axes",
    tag: "Resolution Cascade",
    body: "Combine solid, glass, morph-pill, floating-pill, minimal, and rail presets with Breakpoint maps, Scroll Landmarks, thresholds, and directional visibility.",
  },
  {
    title: "Minimizable iOS 26 Pills",
    tag: "CSS :has()",
    body: "Bottom bars compact to the active item with first-child fallback, tap-to-expand without navigation reload, and inline NavbarAccessory collapse.",
  },
  {
    title: "Detached Handles & Dual Bars",
    tag: "createNavbarHandle()",
    body: "Cross-bar triggers stay mounted across SSR and hydration with zero scroll re-renders while nested providers merge --navbar-offset-* tokens.",
  },
  {
    title: "Zero-Coupling Stock Sidebar",
    tag: "Capability Isolated",
    body: "Pairs unmodified read-only stock Sidebar on desktop with mobile bottom pills, More Sheet triggers, or toggleable bars.",
  },
] as const

const PRICING_TIERS = [
  {
    name: "Leaf Primitives",
    price: "0 deps",
    cadence: "standalone",
    summary: "Capability-isolated bar hooks and contexts.",
    highlights: [
      "use-virtual-keyboard passive CSS vars",
      "use-scroll-state bound reveal() & retract()",
      "2D use-nav-indicator & LIFO Escape queue",
    ],
  },
  {
    name: "Unified Navbar",
    price: "4 edges",
    cadence: "single tree",
    summary: "Top mastheads, bottom pills, toggleable bars, and rails.",
    highlights: [
      "Single-tree bottom <-> left & bottom <-> top",
      "NavbarLabel, NavbarBadge, NavbarSeparator",
      "Automatic <nav> landmark deduplication",
    ],
  },
  {
    name: "Full Compositions",
    price: "14 scenes",
    cadence: "verified",
    summary: "Direct composition with menus, tooltips, and stock Sidebar.",
    highlights: [
      "NavList + NavigationMenu Retraction Lock",
      "Stock Tooltip along layout.popupSide",
      "3 zero-coupling stock Sidebar patterns",
    ],
  },
] as const

export interface PlaygroundPageSectionsProps {
  readonly asMain?: boolean
  readonly title?: string
  readonly subtitle?: string
  readonly headerSlot?: ReactNode
  readonly showAmbientTrigger?: boolean
  readonly heroRef?: RefObject<HTMLElement | null>
  readonly pricingRef?: RefObject<HTMLElement | null>
  readonly heroBadgeRef?: RefObject<HTMLSpanElement | null>
  readonly pricingBadgeRef?: RefObject<HTMLSpanElement | null>
  readonly externalInputRef?: RefObject<HTMLInputElement | null>
  readonly scrollContainer: ScrollContainerChoice
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export const PlaygroundPageSections = memo(function PlaygroundPageSections({
  asMain = true,
  title = "Unified 4-Edge Navbar Playground",
  subtitle = "Exercise all four Edge Directions, single-tree Breakpoint transitions, 6 presets, minimizable & toggleable lifecycles, Navigation Rails, virtual-keyboard behavior, and all 14 canonical scenarios.",
  headerSlot,
  showAmbientTrigger = false,
  heroRef,
  pricingRef,
  heroBadgeRef,
  pricingBadgeRef,
  externalInputRef,
  scrollContainer,
  onJumpToSection,
}: PlaygroundPageSectionsProps) {
  const sectionsContent = (
    <>
      <section
        ref={heroRef}
        id="hero"
        aria-labelledby="playground-hero-heading"
        className="relative flex min-h-144 flex-col justify-center border-b border-border bg-muted/40 px-6 pt-24 pb-20"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
          {headerSlot}
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">Scroll Landmark: hero</Badge>
            {heroBadgeRef !== undefined ? (
              <Badge variant="outline">
                Phase:{" "}
                <span
                  ref={heroBadgeRef}
                  data-testid="playground-hero-landmark-phase"
                >
                  visible
                </span>
              </Badge>
            ) : null}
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
              className="wrap-break-word text-3xl font-semibold tracking-tight text-foreground sm:text-5xl"
            >
              {title}
            </h1>
            <p className="text-base text-muted-foreground sm:text-lg">
              {subtitle}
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
            {showAmbientTrigger ? (
              <NavbarTrigger
                data-testid="playground-ambient-trigger"
                render={<Button type="button" variant="secondary" />}
              >
                <MenuIcon aria-hidden="true" data-icon="inline-start" />
                Toggle Navigation Bar
              </NavbarTrigger>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 pt-4 sm:grid-cols-3">
            {HERO_HIGHLIGHTS.map((item) => (
              <Card key={item.title}>
                <CardHeader>
                  <CardTitle>
                    <h2>{item.title}</h2>
                  </CardTitle>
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
        className="scroll-mt-(--navbar-offset-top,0px) border-b border-border px-6 py-24"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
          <div className="flex max-w-2xl flex-col gap-2">
            <Badge variant="outline" className="w-fit">
              Architecture & Keyboard Bench
            </Badge>
            <h2
              id="playground-features-heading"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Orthogonal 4-edge axes & virtual-keyboard test bench
            </h2>
            <p className="text-sm text-muted-foreground">
              Focus the external input below or use the Virtual Keyboard
              Simulator in the control dock to observe bottom keyboardBehavior
              (hide vs lift) and WCAG 2.2 SC 2.4.11 focus clearance.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>
                <h3 className="flex items-center gap-2">
                  <KeyboardIcon aria-hidden="true" className="size-4" />
                  External Editable Field (Virtual Keyboard Target)
                </h3>
              </CardTitle>
              <CardDescription>
                Focusing this external input while an on-screen keyboard is open
                hides a bottom Navbar under keyboardBehavior=&quot;hide&quot; or
                lifts it under keyboardBehavior=&quot;lift&quot;.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex max-w-md flex-col gap-2">
                <Input
                  ref={externalInputRef}
                  data-testid="playground-external-input"
                  aria-label="External page note"
                  placeholder="Type a note to test bottom keyboardBehavior…"
                />
              </div>
            </CardContent>
          </Card>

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
        className="min-h-144 scroll-mt-(--navbar-offset-top,0px) border-b border-border bg-muted/30 px-6 py-24"
      >
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">Scroll Landmark: pricing</Badge>
              {pricingBadgeRef !== undefined ? (
                <Badge variant="outline">
                  Phase:{" "}
                  <span
                    ref={pricingBadgeRef}
                    data-testid="playground-pricing-landmark-phase"
                  >
                    upcoming
                  </span>
                </Badge>
              ) : null}
            </div>
            <h2
              id="playground-pricing-heading"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Pricing Scroll Landmark Section
            </h2>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Scroll past this section to trigger Scroll Landmark chrome/fill
              morphing and declarative visibility transitions.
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
                      <span className="text-2xl font-semibold text-foreground">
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
    </>
  )

  const runwayContent = (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold text-foreground">
            End of Scroll Runway
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">
            Extra vertical runway ensures Scroll Landmarks reach the passed
            phase and verifies bottom clearance (--navbar-offset-bottom).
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
        shadcn-extended · Base UI Unified 4-Edge Navbar Playground
      </p>
    </div>
  )

  if (!asMain) {
    return (
      <div className="w-full">
        {sectionsContent}
        <section
          id="footer"
          aria-label="Scroll runway"
          className="min-h-dvh scroll-mt-(--navbar-offset-top,0px) bg-card px-6 py-20"
        >
          {runwayContent}
        </section>
      </div>
    )
  }

  return (
    <>
      <main className="w-full">{sectionsContent}</main>
      <footer
        id="footer"
        className="min-h-dvh scroll-mt-(--navbar-offset-top,0px) bg-card px-6 py-20"
      >
        {runwayContent}
      </footer>
    </>
  )
})
