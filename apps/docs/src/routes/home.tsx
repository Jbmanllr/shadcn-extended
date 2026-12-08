import { Link } from "react-router"

import type { Route } from "./+types/home"
import { CATALOG_STATS } from "../.generated/catalog"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import { formatRegistryAddCommand } from "../lib/cli-command"
import { buildPageMeta } from "../lib/seo"

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "shadcn-extended — Responsive Base UI Registry",
    description:
      "Open-source responsive component registry for shadcn/ui targeting @base-ui/react.",
    pathname: "/",
    pageType: "home",
  })
}

export default function HomePage() {
  const sampleInstall = formatRegistryAddCommand("responsive-dialog", "pnpm")

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-16">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          @shadcn-extended/docs
        </p>
        <div className="flex items-center gap-2">
          <StyleSwitcher />
          <ThemeToggle />
        </div>
      </div>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight text-foreground">
        Responsive components for Base UI
      </h1>
      <p className="mt-4 max-w-2xl text-base text-muted-foreground">
        {CATALOG_STATS.publicComponents} adaptive components,{" "}
        {CATALOG_STATS.hooks} standalone hooks, and {CATALOG_STATS.totalItems}{" "}
        total registry items served statically with zero Radix UI dependencies.
      </p>
      <pre className="mt-6 overflow-x-auto rounded-lg border border-border bg-muted px-4 py-3 font-mono text-sm text-foreground">
        <code>{sampleInstall}</code>
      </pre>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          to="/docs"
          className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Documentation
        </Link>
        <a
          href="/registry.json"
          className="inline-flex h-9 items-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          Registry JSON
        </a>
      </div>
    </main>
  )
}
