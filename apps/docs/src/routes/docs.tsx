import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Link } from "react-router"

import type { Route } from "./+types/docs"
import { CATALOG_COMPONENTS, CATALOG_STATS } from "../.generated/catalog"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import { buildPageMeta } from "../lib/seo"

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "Documentation — shadcn-extended",
    description:
      "Documentation and API reference for @shadcn-extended/docs responsive Base UI components.",
    pathname: "/docs",
    pageType: "docs",
  })
}

export default function DocsSmokePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Documentation
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            shadcn-extended Registry Reference
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StyleSwitcher />
          <ThemeToggle />
          <Link
            to="/"
            className="inline-flex h-9 items-center rounded-md border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Home
          </Link>
        </div>
      </div>
      <section className="docs-preview-surface mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 text-card-foreground">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">Live Style Surface</Badge>
          <span className="text-sm text-muted-foreground">
            Host primitives compile via @/components/ui/* into cn-* classes.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm">Primary</Button>
          <Button size="sm" variant="outline">
            Outline
          </Button>
        </div>
      </section>
      <section className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">Overlays</div>
          <div className="mt-1 text-2xl font-semibold">
            {CATALOG_STATS.categories.overlays}
          </div>
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">Menus</div>
          <div className="mt-1 text-2xl font-semibold">
            {CATALOG_STATS.categories.menus}
          </div>
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">Navigation</div>
          <div className="mt-1 text-2xl font-semibold">
            {CATALOG_STATS.categories.navigation}
          </div>
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="text-xs text-muted-foreground">Pickers</div>
          <div className="mt-1 text-2xl font-semibold">
            {CATALOG_STATS.categories.pickers}
          </div>
        </div>
      </section>
      <section className="mt-8">
        <h2 className="text-lg font-semibold text-foreground">
          Public Components ({CATALOG_COMPONENTS.length})
        </h2>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {CATALOG_COMPONENTS.map((component) => (
            <li
              key={component.name}
              className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"
            >
              <span className="font-medium text-foreground">
                {component.title}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {component.primaryCategory}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
