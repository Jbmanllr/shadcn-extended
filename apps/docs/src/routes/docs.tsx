import { recipes } from "../lib/catalog/recipes"
import { RelatedRecipes } from "../recipes/related"
import { cn } from "cn"
import type { TOCItemType } from "fumadocs-core/toc"
import { useFumadocsLoader } from "fumadocs-core/source/client"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
} from "fumadocs-ui/layouts/docs/page"
import { SidebarTrigger } from "fumadocs-ui/layouts/docs/slots/sidebar"
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  FileTextIcon,
  FlaskConicalIcon,
  PanelLeftIcon,
} from "lucide-react"
import {
  type CSSProperties,
  Fragment,
  type HTMLAttributes,
  isValidElement,
  type ReactNode,
  useMemo,
  useSyncExternalStore,
} from "react"
import { data, Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbItem as UiBreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

import type { Route } from "./+types/docs"
import {
  type AdaptationKind,
  CATALOG_COMPONENTS,
  CATALOG_COMPONENTS_BY_NAME,
  CATALOG_STATS,
  type CatalogComponentEntry,
  type ComponentDocStatus,
} from "../.generated/catalog"
import { AIHandoffMenu } from "../components/ai-handoff-menu"
import { getMdxComponents, MdxPageContext } from "../components/mdx-components"
import { SHOWCASE_GITHUB_URL } from "../components/showcase-shell"
import { SidebarVariantSwitcher } from "../components/sidebar-variant-switcher"
import { SiteSearchTrigger } from "../components/site-search"
import { StyleSwitcher } from "../components/style-switcher"
import { ThemeToggle } from "../components/theme-toggle"
import {
  EXTENDED_CATEGORY_LABELS,
  EXTENDED_CATEGORY_ORDER,
  FAMILY_ORDER,
} from "../families/taxonomy"
import { UNIFIED_COUNTS } from "../families/unified-catalog"
import { getGitHubDocEditUrl, getMarkdownPath } from "../lib/ai-handoff"
import { type BreadcrumbItem, buildPageMeta } from "../lib/seo/seo"
import { type DocsPageRecord, source } from "../lib/source"
import {
  getActiveSidebarVariantSnapshot,
  getServerSidebarVariantSnapshot,
  type SidebarVariant,
  subscribeSidebarVariant,
} from "../lib/style-preference"

const ADAPTATION_LABELS: Readonly<Record<AdaptationKind, string>> = {
  breakpoint: "Breakpoint-Adaptive",
  hybrid: "Hybrid Component",
  standalone: "Standalone",
}

const DOCS_TOP_LINKS = [
  { label: "Showcase", to: "/" },
  {
    label: "Components",
    to: "/components",
    badge: UNIFIED_COUNTS.total,
  },
  { label: "Recipes", to: "/recipes", badge: recipes.length },
  {
    label: "Families",
    to: "/families",
    badge: FAMILY_ORDER.length,
  },
  { label: "Docs", to: "/docs", active: true },
  { label: "Playgrounds", to: "/playgrounds" },
] as const

type DocsPageKind = "mdx" | "overview"

interface SerializableTocItem {
  readonly title: string
  readonly url: string
  readonly depth: number
}

interface DocsLoaderData {
  readonly kind: DocsPageKind
  readonly pathname: string
  readonly slugs: readonly string[]
  readonly title: string
  readonly description: string
  readonly componentSlug?: string | undefined
  readonly status?: ComponentDocStatus | undefined
  readonly playground?: string | undefined
  readonly related?: readonly string[] | undefined
  readonly filePath?: string | undefined
  readonly toc: readonly SerializableTocItem[]
  readonly breadcrumbs: readonly BreadcrumbItem[]
  readonly articleSection: string
  readonly tree: Awaited<ReturnType<typeof source.serializePageTree>>
}

function extractTocText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractTocText).join("")
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractTocText(node.props.children)
  }
  return ""
}

export function serializeToc(
  toc: readonly TOCItemType[] | undefined,
): SerializableTocItem[] {
  if (!toc || toc.length === 0) {
    return []
  }
  return toc.map((item) => ({
    title: extractTocText(item.title),
    url: item.url,
    depth: item.depth,
  }))
}

function parseDocsSlugs(splat: string | undefined): string[] {
  if (!splat) {
    return []
  }
  return splat
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
}

function buildSectionBreadcrumbs(
  slugs: readonly string[],
  title: string,
  catalogEntry: CatalogComponentEntry | undefined,
): {
  readonly breadcrumbs: readonly BreadcrumbItem[]
  readonly articleSection: string
} {
  const breadcrumbs: BreadcrumbItem[] = [
    { name: "Home", pathname: "/" },
    { name: "Docs", pathname: "/docs" },
  ]

  if (slugs.length === 0) {
    return {
      breadcrumbs,
      articleSection: "Documentation",
    }
  }

  const section = slugs[0]
  let articleSection = "Documentation"

  if (section === "guides") {
    articleSection = "Guides"
    breadcrumbs.push({ name: "Guides", pathname: "/docs" })
  } else if (section === "packages") {
    articleSection = "Packages"
    breadcrumbs.push({ name: "Packages", pathname: "/docs" })
    if (slugs[1] === "time" && slugs.length > 2) {
      breadcrumbs.push({
        name: "@systheme/time",
        pathname: "/docs/packages/time",
      })
    }
  } else if (section === "components") {
    articleSection = catalogEntry
      ? EXTENDED_CATEGORY_LABELS[catalogEntry.primaryCategory]
      : "Components"
    breadcrumbs.push({ name: "Components", pathname: "/components" })
  }

  const pathname = `/docs/${slugs.join("/")}`
  breadcrumbs.push({ name: title, pathname })

  return { breadcrumbs, articleSection }
}

async function resolveDocsData(
  slugs: readonly string[],
  serializedTree?: Awaited<ReturnType<typeof source.serializePageTree>>,
): Promise<DocsLoaderData | null> {
  const tree =
    serializedTree ?? (await source.serializePageTree(source.getPageTree()))

  const page = source.getPage([...slugs]) as DocsPageRecord | undefined
  if (page) {
    await page.data.preload()
    const loaded = await page.data.load()
    const frontmatterSlug =
      page.data.component ??
      (slugs[0] === "components" && slugs.length === 2 ? slugs[1] : undefined)
    const catalogEntry = frontmatterSlug
      ? CATALOG_COMPONENTS_BY_NAME[frontmatterSlug]
      : undefined
    const title = page.data.title ?? catalogEntry?.title ?? "Documentation"
    const description =
      page.data.description ??
      catalogEntry?.description ??
      "Documentation for Systheme responsive Base UI components."
    const { breadcrumbs, articleSection } = buildSectionBreadcrumbs(
      slugs,
      title,
      catalogEntry,
    )

    return {
      kind: "mdx",
      pathname: page.url,
      slugs,
      title,
      description,
      componentSlug: catalogEntry?.name ?? frontmatterSlug,
      status: page.data.status ?? catalogEntry?.status,
      playground: page.data.playground ?? catalogEntry?.playground,
      related:
        page.data.related && page.data.related.length > 0
          ? page.data.related
          : catalogEntry?.related,
      filePath: page.data.info.fullPath,
      toc: serializeToc(loaded.toc),
      breadcrumbs,
      articleSection,
      tree,
    }
  }

  if (slugs.length === 0) {
    return {
      kind: "overview",
      pathname: "/docs",
      slugs: [],
      title: "Documentation",
      description: `Guides, @systheme/time API reference, and ${CATALOG_STATS.publicComponents} adaptive Base UI components.`,
      toc: [],
      breadcrumbs: [
        { name: "Home", pathname: "/" },
        { name: "Docs", pathname: "/docs" },
      ],
      articleSection: "Documentation",
      tree,
    }
  }

  return null
}

export async function loader({ params }: Route.LoaderArgs) {
  const slugs = parseDocsSlugs(params["*"])
  const resolved = await resolveDocsData(slugs)
  if (!resolved) {
    throw data("Documentation page not found", { status: 404 })
  }
  return resolved
}

export async function clientLoader({
  params,
  serverLoader,
}: Route.ClientLoaderArgs) {
  const slugs = parseDocsSlugs(params["*"])
  const page = source.getPage(slugs) as DocsPageRecord | undefined
  await page?.data.preload()
  return await serverLoader()
}
clientLoader.hydrate = true as const

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: "Documentation not found — Systheme",
      description: "The requested documentation page could not be found.",
      pathname: "/404.html",
      pageType: "notFound",
      noindex: true,
    })
  }

  return buildPageMeta({
    title:
      loaderData.pathname === "/docs"
        ? "Documentation — Systheme"
        : `${loaderData.title} — Systheme`,
    description: loaderData.description,
    pathname: loaderData.pathname,
    pageType: "docs",
    articleSection: loaderData.articleSection,
    breadcrumbs: loaderData.breadcrumbs,
  })
}

function DocsTopBar() {
  return (
    <header
      data-slot="docs-topbar"
      className="sticky top-0 z-40 col-span-full flex h-[52px] w-full items-center justify-between gap-3 border-b border-border bg-background/90 px-3 backdrop-blur-md sm:px-5"
    >
      <div className="flex min-w-0 items-center gap-2.5 lg:gap-4">
        <div className="flex items-center gap-2">
          <SidebarTrigger
            aria-label="Toggle documentation navigation"
            className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none md:hidden"
          >
            <PanelLeftIcon aria-hidden="true" className="size-4" />
          </SidebarTrigger>

          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 rounded-md text-sm font-semibold tracking-tight text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <span
              aria-hidden="true"
              className="inline-flex size-6 items-center justify-center rounded-md bg-primary font-mono text-[11px] font-bold text-primary-foreground"
            >
              sy
            </span>
            <span className="truncate">Systheme</span>
          </Link>
        </div>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-0.5 lg:flex xl:gap-1"
        >
          {DOCS_TOP_LINKS.map((item) => {
            const isActive = "active" in item && item.active
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  isActive
                    ? "bg-accent text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                )}
              >
                <span>{item.label}</span>
                {"badge" in item && item.badge !== undefined && (
                  <span className="hidden rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-foreground/80 2xl:inline-flex">
                    {item.badge}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <SiteSearchTrigger compact />
        <StyleSwitcher className="hidden sm:inline-flex" />
        <SidebarVariantSwitcher
          mode="select"
          className="hidden xl:inline-flex"
        />
        <ThemeToggle />
        <a
          href={SHOWCASE_GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub repository"
          title="GitHub repository"
          className="hidden size-8 items-center justify-center rounded-lg border border-border bg-background/80 text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 lg:inline-flex"
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
            className="size-4"
          >
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
          </svg>
        </a>
      </div>
    </header>
  )
}

function DocsBreadcrumbBar({
  breadcrumbs,
}: {
  readonly breadcrumbs: readonly BreadcrumbItem[]
}) {
  const segments = breadcrumbs.filter((entry) => entry.pathname !== "/")

  if (segments.length === 0) {
    return null
  }

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {segments.map((entry, idx) => {
          const isLast = idx === segments.length - 1
          const key = `${entry.pathname}:${entry.name}`
          return (
            <Fragment key={key}>
              {idx > 0 && <BreadcrumbSeparator />}
              <UiBreadcrumbItem>
                {isLast ? (
                  <BreadcrumbPage>{entry.name}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link to={entry.pathname} />}>
                    {entry.name}
                  </BreadcrumbLink>
                )}
              </UiBreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

function ComponentMetadataBadges({
  entry,
  status,
  playground,
}: {
  readonly entry: CatalogComponentEntry
  readonly status?: ComponentDocStatus | undefined
  readonly playground?: string | undefined
}) {
  const resolvedPlayground = playground ?? entry.playground
  const resolvedStatus = status ?? entry.status

  return (
    <div
      data-slot="docs-component-badges"
      className="flex flex-wrap items-center gap-1.5"
    >
      <Badge variant="secondary">Tier {entry.tier}</Badge>
      <Badge variant="outline">{ADAPTATION_LABELS[entry.adaptation]}</Badge>
      {entry.usesInputCapability && (
        <Badge variant="outline">Input Capability</Badge>
      )}
      {resolvedStatus && resolvedStatus !== "stable" && (
        <Badge variant="default" className="capitalize">
          {resolvedStatus}
        </Badge>
      )}
      <Badge variant="outline" className="font-mono text-[11px]">
        @base-ui/react
      </Badge>
      {entry.hostDependencies.map((host) => (
        <Badge key={host} variant="secondary" className="font-mono text-[11px]">
          host:{host}
        </Badge>
      ))}
      {resolvedPlayground && (
        <Link
          to={resolvedPlayground}
          className="inline-flex h-5 items-center gap-1 rounded-full border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
        >
          <FlaskConicalIcon aria-hidden="true" className="size-3" />
          <span>Playground</span>
        </Link>
      )}
    </div>
  )
}

function DocsOverviewFallback() {
  return (
    <div className="not-prose mt-4 flex flex-col gap-8">
      <section className="grid gap-3 sm:grid-cols-3">
        <Link
          to="/components"
          className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25 hover:bg-accent/30"
        >
          <div>
            <div className="text-sm font-semibold text-foreground">
              Visual Component Catalog
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Inspect all {UNIFIED_COUNTS.total} components across{" "}
              {FAMILY_ORDER.length} families and 5 Base UI styles.
            </p>
          </div>
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </Link>

        <Link
          to="/families"
          className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25 hover:bg-accent/30"
        >
          <div>
            <div className="text-sm font-semibold text-foreground">
              Component Families
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Explore {FAMILY_ORDER.length} interactive family showcases uniting
              extended and stock Base UI primitives.
            </p>
          </div>
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </Link>

        <Link
          to="/playgrounds"
          className="group flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25 hover:bg-accent/30"
        >
          <div>
            <div className="text-sm font-semibold text-foreground">
              Interactive Playgrounds
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Experiment with Adaptive Composer Studio, 4-edge Navbar, Time
              Pickers, Faceted Filter, and Resolution Cascade.
            </p>
          </div>
          <ArrowRightIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          />
        </Link>
      </section>

      {EXTENDED_CATEGORY_ORDER.map((category) => {
        const items = CATALOG_COMPONENTS.filter(
          (item) => item.primaryCategory === category,
        ).sort((a, b) => a.title.localeCompare(b.title, "en"))
        return (
          <section key={category}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {EXTENDED_CATEGORY_LABELS[category]}
              </h2>
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs text-foreground/80">
                {items.length}
              </span>
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {items.map((item) => (
                <li key={item.name}>
                  <Link
                    to={`/docs/components/${item.name}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs transition-colors hover:border-foreground/25 hover:bg-accent/30"
                  >
                    <span className="font-medium text-foreground">
                      {item.title}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Tier {item.tier}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

const DOCS_LAYOUT_GRID_STYLE: CSSProperties = {
  gridTemplate: `"header header header header header"
"sidebar sidebar toc-popover toc toc"
"sidebar sidebar tabs toc toc"
"sidebar sidebar main toc toc" 1fr / minmax(0, 1fr) var(--fd-sidebar-col) minmax(0, calc(var(--fd-layout-width,97rem) - var(--fd-sidebar-width) - var(--fd-toc-width))) var(--fd-toc-width) minmax(0, 1fr)`,
  ["--fd-banner-height" as string]: "52px",
}

interface DocsContainerProps extends HTMLAttributes<HTMLDivElement> {
  "data-sidebar-variant"?: SidebarVariant | undefined
}

export default function DocsRoute({ loaderData }: Route.ComponentProps) {
  const { tree } = useFumadocsLoader({ tree: loaderData.tree })
  const mdxComponents = useMemo(() => getMdxComponents(), [])
  const sidebarVariant = useSyncExternalStore(
    subscribeSidebarVariant,
    getActiveSidebarVariantSnapshot,
    getServerSidebarVariantSnapshot,
  )
  const containerProps: DocsContainerProps = {
    "data-sidebar-variant": sidebarVariant,
    className: "[--fd-header-height:0px] xl:layout:[--fd-toc-width:224px]",
    style: DOCS_LAYOUT_GRID_STYLE,
  }

  const catalogEntry = loaderData.componentSlug
    ? CATALOG_COMPONENTS_BY_NAME[loaderData.componentSlug]
    : undefined

  const mdxPage =
    loaderData.kind === "mdx"
      ? (source.getPage([...loaderData.slugs]) as DocsPageRecord | undefined)
      : undefined

  const markdownPath = getMarkdownPath(loaderData.pathname)
  const editOnGitHubUrl = loaderData.filePath
    ? getGitHubDocEditUrl(loaderData.filePath)
    : SHOWCASE_GITHUB_URL

  const tocFooter = (
    <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3 text-xs">
      <a
        href={markdownPath}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-muted-foreground transition-colors hover:text-foreground"
      >
        <FileTextIcon aria-hidden="true" className="size-3.5" />
        <span>View as Markdown</span>
        <ExternalLinkIcon aria-hidden="true" className="ms-auto size-3" />
      </a>
      <EditOnGitHub href={editOnGitHubUrl} className="w-full justify-start" />
    </div>
  )

  return (
    <DocsLayout
      tree={tree}
      nav={{
        enabled: true,
        title: "Documentation",
        url: "/docs",
      }}
      searchToggle={{
        enabled: true,
        components: {
          lg: <SiteSearchTrigger className="w-full" />,
          sm: <SiteSearchTrigger compact />,
        },
      }}
      themeSwitch={{ enabled: false }}
      sidebar={{
        defaultOpenLevel: 1,
        footer: (
          <div className="flex flex-col gap-2">
            <div className="hidden flex-col gap-1.5 border-t border-sidebar-border/80 pt-3 md:flex">
              <span className="text-[11px] font-medium tracking-wide text-sidebar-foreground/75 uppercase">
                Sidebar Layout
              </span>
              <SidebarVariantSwitcher mode="segmented" />
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 sm:hidden">
              <span className="text-xs font-medium text-muted-foreground">
                Style
              </span>
              <StyleSwitcher />
            </div>
          </div>
        ),
      }}
      slots={{
        header: DocsTopBar,
      }}
      containerProps={containerProps}
    >
      <DocsPage
        toc={[...loaderData.toc] as TOCItemType[]}
        breadcrumb={{
          enabled: true,
          component: <DocsBreadcrumbBar breadcrumbs={loaderData.breadcrumbs} />,
        }}
        tableOfContent={{
          enabled: true,
          container: {
            role: "navigation",
            "aria-label": "On this page",
            className: "xl:layout:[--fd-toc-width:224px]",
          },
          footer: tocFooter,
        }}
        tableOfContentPopover={{
          enabled: loaderData.toc.length > 0,
        }}
      >
        <div className="flex flex-col gap-3 border-b border-border pb-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <DocsTitle className="min-w-0 flex-1 text-3xl font-semibold tracking-tight text-foreground">
              {loaderData.title}
            </DocsTitle>
            <AIHandoffMenu
              title={loaderData.title}
              pathname={loaderData.pathname}
              componentSlug={loaderData.componentSlug}
            />
          </div>

          <DocsDescription className="mb-0 text-base text-muted-foreground">
            {loaderData.description}
          </DocsDescription>

          {catalogEntry && (
            <ComponentMetadataBadges
              entry={catalogEntry}
              status={loaderData.status}
              playground={loaderData.playground}
            />
          )}
          {catalogEntry && <RelatedRecipes slug={catalogEntry.name} />}
        </div>

        <DocsBody>
          {mdxPage ? (
            <MdxPageContext value={{ related: loaderData.related }}>
              <mdxPage.data.body components={mdxComponents} />
            </MdxPageContext>
          ) : (
            <DocsOverviewFallback />
          )}
        </DocsBody>
      </DocsPage>
    </DocsLayout>
  )
}
