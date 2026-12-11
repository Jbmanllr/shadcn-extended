import {
  ArrowRightIcon,
  BlocksIcon,
  CalendarClockIcon,
  FilterIcon,
  LayersIcon,
  PanelTopIcon,
} from "lucide-react"
import { Link } from "react-router"

import type { Route } from "./+types/playgrounds.index"
import { ShowcaseShell } from "../components/showcase-shell"
import { buildPageMeta } from "../lib/seo/seo"
import {
  PLAYGROUND_CATALOG,
  type PlaygroundSlug,
} from "../playgrounds/playground-catalog"

const PLAYGROUND_ICONS: Readonly<Record<PlaygroundSlug, typeof PanelTopIcon>> =
  {
    adaptive: BlocksIcon,
    navbar: PanelTopIcon,
    "time-pickers": CalendarClockIcon,
    "faceted-filter": FilterIcon,
    "resolution-cascade": LayersIcon,
  }

export function meta({
  loaderData: _loaderData,
}: Partial<Route.MetaArgs> = {}) {
  return buildPageMeta({
    title: "Playgrounds — Systheme",
    description:
      "Interactive multi-axis workbenches for Adaptive Composer Studio, Navbar, Time & DateTime Pickers, Faceted Filter, and Resolution Cascade.",
    pathname: "/playgrounds",
    pageType: "playground",
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Playgrounds", pathname: "/playgrounds" },
    ],
  })
}

export default function PlaygroundsIndexPage() {
  return (
    <ShowcaseShell
      activeNav="playgrounds"
      className="bg-muted/40 dark:bg-background"
      mainClassName="px-3 py-5 sm:px-6 sm:py-7"
    >
      <section
        aria-labelledby="playgrounds-heading"
        className="mx-auto max-w-[1280px] rounded-2xl border border-border bg-card p-4 shadow-xs sm:p-6"
      >
        <div className="border-b border-border pb-5">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Interactive Multi-Axis Workbenches
          </p>
          <h1
            id="playgrounds-heading"
            className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
          >
            Playgrounds
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Dedicated stress-test labs for Adaptive Composer Studio, Breakpoint
            Resolution Cascades, 4-edge navigation bars, temporal/DST pickers,
            and virtualized faceted filters with live Base UI style and theme
            switching.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          {PLAYGROUND_CATALOG.map((card) => {
            const Icon = PLAYGROUND_ICONS[card.slug]
            return (
              <article
                key={card.slug}
                data-playground-card={card.slug}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-background p-5 shadow-2xs transition-colors hover:border-ring/50"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                      <Icon aria-hidden="true" className="size-3.5" />
                      <span>{card.eyebrow}</span>
                    </span>
                    <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground/80">
                      /playgrounds/{card.slug}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-lg font-semibold tracking-tight text-foreground">
                      {card.cardTitle}
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {card.cardDescription}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {card.highlights.map((pill) => (
                      <span
                        key={pill}
                        className="rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                      >
                        {pill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="border-t border-border pt-3">
                  <Link
                    to={`/playgrounds/${card.slug}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-medium text-primary-foreground shadow-xs transition-[transform,background-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-primary/90"
                  >
                    <span>{card.ctaLabel}</span>
                    <ArrowRightIcon aria-hidden="true" className="size-3.5" />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      </section>
    </ShowcaseShell>
  )
}
