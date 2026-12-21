import type * as PageTree from "fumadocs-core/page-tree"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { EditOnGitHub } from "fumadocs-ui/layouts/docs/page"
import { SidebarTrigger } from "fumadocs-ui/layouts/docs/slots/sidebar"
import { ExternalLinkIcon, FileTextIcon, PanelLeftIcon } from "lucide-react"
import { type CSSProperties, Fragment, type ReactNode } from "react"
import { Link } from "react-router"

import {
  Breadcrumb,
  BreadcrumbItem as UiBreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"

import type { BreadcrumbItem } from "../lib/seo/seo"
import { SiteHeader, type ShowcaseNavRoute } from "./showcase-shell"
import { SiteSearchTrigger } from "./site-search"

const DOCS_LAYOUT_GRID_STYLE: CSSProperties & Record<`--${string}`, string> = {
  gridTemplate: `"header header header header header"
"sidebar sidebar toc-popover toc toc"
"sidebar sidebar tabs toc toc"
"sidebar sidebar main toc toc" 1fr / minmax(0, 1fr) var(--fd-sidebar-col) minmax(0, calc(var(--fd-layout-width,97rem) - var(--fd-sidebar-width) - var(--fd-toc-width))) var(--fd-toc-width) minmax(0, 1fr)`,
  "--fd-banner-height": "56px",
}

const DOCS_LAYOUT_CONTAINER_PROPS = {
  className: "[--fd-header-height:0px] xl:layout:[--fd-toc-width:224px]",
  style: DOCS_LAYOUT_GRID_STYLE,
} as const

function renderSidebarTrigger() {
  return (
    <SidebarTrigger
      aria-label="Toggle documentation navigation"
      className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-background text-foreground transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none md:hidden"
    >
      <PanelLeftIcon aria-hidden="true" className="size-4" />
    </SidebarTrigger>
  )
}

function DocsTopBar() {
  return (
    <SiteHeader activeNav="docs" navigationTrigger={renderSidebarTrigger()} />
  )
}

function RecipesTopBar() {
  return (
    <SiteHeader
      activeNav="recipes"
      navigationTrigger={renderSidebarTrigger()}
    />
  )
}

export function DocsShellLayout({
  tree,
  activeNav = "docs",
  children,
}: {
  readonly tree: PageTree.Root
  readonly activeNav?: Extract<ShowcaseNavRoute, "docs" | "recipes"> | undefined
  readonly children: ReactNode
}) {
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
        header: activeNav === "recipes" ? RecipesTopBar : DocsTopBar,
      }}
      containerProps={DOCS_LAYOUT_CONTAINER_PROPS}
    >
      {children}
    </DocsLayout>
  )
}

export function DocsBreadcrumbBar({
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

export function DocsTocFooter({
  markdownPath,
  editOnGitHubUrl,
}: {
  readonly markdownPath: string
  readonly editOnGitHubUrl: string
}) {
  return (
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
}
