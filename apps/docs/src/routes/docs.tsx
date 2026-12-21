import { RelatedRecipes } from "../components/related-recipes"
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
  ExternalLinkIcon,
  FileTextIcon,
  FlaskConicalIcon,
  PanelLeftIcon,
} from "lucide-react"
import { type CSSProperties, Fragment, useMemo } from "react"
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
  CATALOG_COMPONENTS_BY_NAME,
  type CatalogComponentEntry,
  type ComponentDocStatus,
} from "../.generated/catalog"
import { AIHandoffMenu } from "../components/ai-handoff-menu"
import {
  extractPlainText,
  getMdxComponents,
  MdxPageContext,
} from "../components/mdx-components"
import { SiteHeader } from "../components/showcase-shell"
import { SiteSearchTrigger } from "../components/site-search"
import { ADAPTATION_LABELS, CATEGORY_LABELS } from "../shared/catalog"
import { getGitHubDocEditUrl } from "../lib/ai-handoff"
import {
  type BreadcrumbItem,
  buildPageMeta,
  getMarkdownPath,
} from "../lib/seo/seo"
import { REPOSITORY_URL } from "../lib/site-config"
import { source } from "../lib/source"

interface SerializableTocItem {
  readonly title: string
  readonly url: string
  readonly depth: number
}

interface DocsLoaderData {
  readonly kind: "mdx"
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

export function serializeToc(
  toc: readonly TOCItemType[] | undefined,
): SerializableTocItem[] {
  if (!toc || toc.length === 0) {
    return []
  }
  return toc.map((item) => ({
    title: extractPlainText(item.title),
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

  if (section === "quick-start") {
    articleSection = "Quick Starts"
    if (slugs.length > 1) {
      breadcrumbs.push({ name: "Quick Starts", pathname: "/docs" })
    }
  } else if (section === "learn") {
    articleSection = "Learn"
    if (slugs.length > 1) {
      breadcrumbs.push({ name: "Learn", pathname: "/docs" })
    }
  } else if (section === "guides") {
    articleSection = "Guides"
    if (slugs.length > 1) {
      breadcrumbs.push({ name: "Guides", pathname: "/docs/guides" })
    }
  } else if (section === "reference") {
    articleSection = "Reference"
    if (slugs.length > 1) {
      breadcrumbs.push({ name: "Reference", pathname: "/docs" })
    }
  } else if (section === "components") {
    articleSection = catalogEntry
      ? CATEGORY_LABELS[catalogEntry.primaryCategory]
      : "Components"
    breadcrumbs.push({ name: "Components", pathname: "/components" })
  }

  const pathname = `/docs/${slugs.join("/")}`
  breadcrumbs.push({ name: title, pathname })

  return { breadcrumbs, articleSection }
}

async function resolveDocsData(
  slugs: readonly string[],
): Promise<DocsLoaderData | null> {
  const page = source.getPage([...slugs])
  if (!page) {
    return null
  }
  const tree = await source.serializePageTree(source.getPageTree())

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
    "Documentation for shadcn-extended responsive Base UI components."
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
  const page = source.getPage(slugs)
  const [loaderData] = await Promise.all([serverLoader(), page?.data.preload()])
  return loaderData
}
clientLoader.hydrate = true as const

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) {
    return buildPageMeta({
      title: "Documentation not found — shadcn-extended",
      description: "The requested documentation page could not be found.",
      pathname: "/404.html",
      pageType: "notFound",
      noindex: true,
    })
  }

  return buildPageMeta({
    title:
      loaderData.pathname === "/docs"
        ? "Documentation — shadcn-extended"
        : `${loaderData.title} — shadcn-extended`,
    description: loaderData.description,
    pathname: loaderData.pathname,
    pageType: "docs",
    articleSection: loaderData.articleSection,
    breadcrumbs: loaderData.breadcrumbs,
  })
}

function DocsTopBar() {
  return (
    <SiteHeader
      activeNav="docs"
      navigationTrigger={
        <SidebarTrigger
          aria-label="Toggle documentation navigation"
          className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none md:hidden"
        >
          <PanelLeftIcon aria-hidden="true" className="size-4" />
        </SidebarTrigger>
      }
    />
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

const DOCS_LAYOUT_GRID_STYLE: CSSProperties & Record<`--${string}`, string> = {
  gridTemplate: `"header header header header header"
"sidebar sidebar toc-popover toc toc"
"sidebar sidebar tabs toc toc"
"sidebar sidebar main toc toc" 1fr / minmax(0, 1fr) var(--fd-sidebar-col) minmax(0, calc(var(--fd-layout-width,97rem) - var(--fd-sidebar-width) - var(--fd-toc-width))) var(--fd-toc-width) minmax(0, 1fr)`,
  "--fd-banner-height": "56px",
}

export default function DocsRoute({ loaderData }: Route.ComponentProps) {
  const { tree } = useFumadocsLoader({ tree: loaderData.tree })
  const mdxComponents = useMemo(() => getMdxComponents(), [])
  const containerProps = {
    className: "[--fd-header-height:0px] xl:layout:[--fd-toc-width:224px]",
    style: DOCS_LAYOUT_GRID_STYLE,
  }

  const catalogEntry = loaderData.componentSlug
    ? CATALOG_COMPONENTS_BY_NAME[loaderData.componentSlug]
    : undefined

  const mdxPage = source.getPage([...loaderData.slugs])

  const markdownPath = getMarkdownPath(loaderData.pathname)
  const editOnGitHubUrl = loaderData.filePath
    ? getGitHubDocEditUrl(loaderData.filePath)
    : REPOSITORY_URL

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
      sidebar={{ defaultOpenLevel: 0 }}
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
          ) : null}
        </DocsBody>
      </DocsPage>
    </DocsLayout>
  )
}
