import type { MetaDescriptor } from "react-router"

import { isPreviewRoute } from "../preferences.ts"
import { REPOSITORY_URL, SITE_CONFIG, type SiteConfig } from "../site-config.ts"
import { isIndexableSite, normalizeOrigin } from "../site-config-core.mjs"
import { OG_HEIGHT, OG_WIDTH } from "./og-constants.ts"

export type PageType =
  | "website"
  | "home"
  | "components"
  | "docs"
  | "playground"
  | "preview"
  | "notFound"

export interface BreadcrumbItem {
  readonly name: string
  readonly pathname: string
}

export type JsonLdPrimitive = string | number | boolean | null
export type JsonLdValue = JsonLdPrimitive | JsonLdObject | JsonLdValue[]
export type JsonLdObject = { [key: string]: JsonLdValue }

export interface BuildPageMetaInput {
  readonly title: string
  readonly description: string
  readonly pathname: string
  readonly pageType?: PageType | undefined
  readonly ogImage?: string | undefined
  readonly ogImageAlt?: string | undefined
  readonly markdownAlternatePath?: string | undefined
  readonly noindex?: boolean | undefined
  readonly breadcrumbs?: readonly BreadcrumbItem[] | undefined
  readonly articleSection?: string | undefined
  readonly numberOfItems?: number | undefined
  readonly jsonLd?: JsonLdObject | readonly JsonLdObject[] | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteEnv" | "siteUrl"> | undefined
}

const SITE_NAME = "shadcn-extended"

function stripAsciiControlChars(value: string): string {
  let result = ""
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code >= 0x20 && code !== 0x7f) {
      result += value[i]
    }
  }
  return result
}

export function normalizePathname(rawPath: string): string {
  const trimmed = stripAsciiControlChars(rawPath).trim()
  if (trimmed.length === 0) {
    return "/"
  }

  let pathname: string
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(trimmed)) {
    pathname = new URL(trimmed).pathname
  } else {
    const withoutLeadingProtocolSlash = trimmed.replace(/^[/\\]+/, "/")
    const withLeadingSlash = withoutLeadingProtocolSlash.startsWith("/")
      ? withoutLeadingProtocolSlash
      : `/${withoutLeadingProtocolSlash}`
    pathname = new URL(withLeadingSlash, "http://canonical.local").pathname
  }

  const collapsed = pathname.replace(/\/{2,}/g, "/")
  if (collapsed.length > 1) {
    return collapsed.replace(/\/+$/, "") || "/"
  }
  return collapsed || "/"
}

export function canonicalUrl(
  pathname: string,
  siteUrl: string = SITE_CONFIG.siteUrl,
): string {
  const origin = normalizeOrigin(siteUrl)
  const normalizedPath = normalizePathname(pathname)
  return `${origin}${normalizedPath}`
}

const OG_IMAGE_PREFIX = "/og/"
const OG_IMAGE_SUFFIX = ".png"

export function ogImagePath(pathname: string): string {
  const normalized = normalizePathname(pathname)
  if (normalized === "/") {
    return `${OG_IMAGE_PREFIX}index${OG_IMAGE_SUFFIX}`
  }
  return `/og${normalized}${OG_IMAGE_SUFFIX}`
}

export function parseOgImagePath(pathname: string): string | null {
  if (
    !pathname.startsWith(OG_IMAGE_PREFIX) ||
    !pathname.endsWith(OG_IMAGE_SUFFIX)
  ) {
    return null
  }
  const inner = pathname.slice(OG_IMAGE_PREFIX.length, -OG_IMAGE_SUFFIX.length)
  if (inner.length === 0 || /[\\\t\r\n?#]/.test(inner)) {
    return null
  }
  try {
    const candidate = inner === "index" ? "/" : normalizePathname(`/${inner}`)
    return ogImagePath(candidate) === pathname ? candidate : null
  } catch {
    return null
  }
}

function ogImageUrl(
  pathname: string,
  siteUrl: string = SITE_CONFIG.siteUrl,
): string {
  return `${normalizeOrigin(siteUrl)}${ogImagePath(pathname)}`
}

export function stripMarkdown(markdown: string): string {
  return markdown
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function isIndexable(
  config: Pick<SiteConfig, "siteEnv" | "siteUrl"> = SITE_CONFIG,
): boolean {
  return isIndexableSite(config)
}

export interface WebSiteJsonLdInput {
  readonly siteUrl?: string | undefined
  readonly name: string
  readonly description: string
}

export function buildWebSiteJsonLd(input: WebSiteJsonLdInput): JsonLdObject {
  const siteUrl = input.siteUrl ?? SITE_CONFIG.siteUrl
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: input.name,
    description: input.description,
    url: canonicalUrl("/", siteUrl),
  }
}

export interface SoftwareSourceCodeJsonLdInput {
  readonly siteUrl?: string | undefined
  readonly name: string
  readonly description: string
  readonly repositoryUrl?: string | undefined
}

export function buildSoftwareSourceCodeJsonLd(
  input: SoftwareSourceCodeJsonLdInput,
): JsonLdObject {
  const siteUrl = input.siteUrl ?? SITE_CONFIG.siteUrl
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareSourceCode",
    name: input.name,
    description: input.description,
    url: canonicalUrl("/", siteUrl),
    codeRepository: input.repositoryUrl ?? REPOSITORY_URL,
    programmingLanguage: "TypeScript",
    runtimePlatform: "React / Base UI",
    license: "https://opensource.org/licenses/MIT",
  }
}

export function buildBreadcrumbListJsonLd(
  items: readonly BreadcrumbItem[],
  siteUrl: string = SITE_CONFIG.siteUrl,
): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: canonicalUrl(entry.pathname, siteUrl),
    })),
  }
}

export interface CollectionPageJsonLdInput {
  readonly pathname: string
  readonly title: string
  readonly description: string
  readonly siteUrl?: string | undefined
  readonly numberOfItems?: number | undefined
}

export function buildCollectionPageJsonLd(
  input: CollectionPageJsonLdInput,
): JsonLdObject {
  const siteUrl = input.siteUrl ?? SITE_CONFIG.siteUrl
  const schema: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.title,
    description: input.description,
    url: canonicalUrl(input.pathname, siteUrl),
  }
  if (input.numberOfItems !== undefined) {
    schema.mainEntity = {
      "@type": "ItemList",
      numberOfItems: input.numberOfItems,
    }
  }
  return schema
}

export interface TechArticleJsonLdInput {
  readonly pathname: string
  readonly title: string
  readonly description: string
  readonly siteUrl?: string | undefined
  readonly image?: string | undefined
  readonly articleSection?: string | undefined
}

export function buildTechArticleJsonLd(
  input: TechArticleJsonLdInput,
): JsonLdObject {
  const siteUrl = input.siteUrl ?? SITE_CONFIG.siteUrl
  const schema: JsonLdObject = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: input.title,
    description: input.description,
    url: canonicalUrl(input.pathname, siteUrl),
    image: input.image ?? ogImageUrl(input.pathname, siteUrl),
    author: {
      "@type": "Person",
      name: "Jean-Baptiste Manillier",
    },
  }
  if (input.articleSection) {
    schema.articleSection = input.articleSection
  }
  return schema
}

export interface WebApplicationJsonLdInput {
  readonly pathname: string
  readonly title: string
  readonly description: string
  readonly siteUrl?: string | undefined
  readonly image?: string | undefined
}

export function buildWebApplicationJsonLd(
  input: WebApplicationJsonLdInput,
): JsonLdObject {
  const siteUrl = input.siteUrl ?? SITE_CONFIG.siteUrl
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: input.title,
    description: input.description,
    url: canonicalUrl(input.pathname, siteUrl),
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Any",
    image: input.image ?? ogImageUrl(input.pathname, siteUrl),
  }
}

function defaultBreadcrumbs(
  normalizedPath: string,
  title: string,
): readonly BreadcrumbItem[] {
  const items: BreadcrumbItem[] = [{ name: "Home", pathname: "/" }]
  if (normalizedPath === "/") {
    return items
  }
  const segments = normalizedPath.split("/").filter(Boolean)
  let acc = ""
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i]
    acc += `/${segment}`
    const isLast = i === segments.length - 1
    const label = isLast
      ? title
      : segment.charAt(0).toUpperCase() + segment.slice(1)
    items.push({ name: label, pathname: acc })
  }
  return items
}

function resolveDefaultJsonLd(
  pageType: PageType,
  normalizedPath: string,
  title: string,
  description: string,
  absoluteOgImage: string,
  siteUrl: string,
  breadcrumbs?: readonly BreadcrumbItem[],
  articleSection?: string,
  numberOfItems?: number,
): readonly JsonLdObject[] {
  switch (pageType) {
    case "home":
      return [
        buildWebSiteJsonLd({ siteUrl, name: SITE_NAME, description }),
        buildSoftwareSourceCodeJsonLd({
          siteUrl,
          name: SITE_NAME,
          description,
        }),
      ]
    case "components":
      return [
        buildCollectionPageJsonLd({
          pathname: normalizedPath,
          title,
          description,
          siteUrl,
          numberOfItems,
        }),
        buildBreadcrumbListJsonLd(
          breadcrumbs ?? defaultBreadcrumbs(normalizedPath, title),
          siteUrl,
        ),
      ]
    case "docs":
      return [
        buildTechArticleJsonLd({
          pathname: normalizedPath,
          title,
          description,
          siteUrl,
          image: absoluteOgImage,
          articleSection,
        }),
        buildBreadcrumbListJsonLd(
          breadcrumbs ?? defaultBreadcrumbs(normalizedPath, title),
          siteUrl,
        ),
      ]
    case "playground":
      return [
        buildWebApplicationJsonLd({
          pathname: normalizedPath,
          title,
          description,
          siteUrl,
          image: absoluteOgImage,
        }),
        buildBreadcrumbListJsonLd(
          breadcrumbs ?? defaultBreadcrumbs(normalizedPath, title),
          siteUrl,
        ),
      ]
    case "website":
      return [buildWebSiteJsonLd({ siteUrl, name: title, description })]
    case "preview":
    case "notFound":
      return []
  }
}

function resolveAbsoluteUrl(value: string, siteUrl: string): string {
  if (/^https?:\/\//i.test(value)) {
    return value
  }
  const normalized = value.startsWith("/") ? value : `/${value}`
  return `${normalizeOrigin(siteUrl)}${normalized}`
}

export function getMarkdownPath(pathname: string): string {
  const normalized = normalizePathname(pathname)
  if (normalized === "/") {
    return "/index.md"
  }
  return `${normalized}.md`
}

export function hasCompanionMarkdownPath(normalizedPath: string): boolean {
  return (
    normalizedPath === "/docs" ||
    normalizedPath.startsWith("/docs/") ||
    normalizedPath === "/recipes" ||
    normalizedPath.startsWith("/recipes/")
  )
}

export function isNotFoundPath(normalizedPath: string): boolean {
  return normalizedPath === "/404" || normalizedPath === "/404.html"
}

export function buildPageMeta(input: BuildPageMetaInput): MetaDescriptor[] {
  const siteConfig = input.siteConfig ?? SITE_CONFIG
  const siteUrl = normalizeOrigin(siteConfig.siteUrl)
  const normalizedPath = normalizePathname(input.pathname)
  const pageType: PageType = input.pageType ?? "website"

  const suppressCanonical =
    pageType === "preview" ||
    pageType === "notFound" ||
    isPreviewRoute(normalizedPath) ||
    isNotFoundPath(normalizedPath)

  const indexable =
    !suppressCanonical && !input.noindex && isIndexable(siteConfig)
  const cleanDescription = stripMarkdown(input.description)
  const canonical = canonicalUrl(normalizedPath, siteUrl)
  const absoluteOgImage = resolveAbsoluteUrl(
    input.ogImage ?? ogImagePath(normalizedPath),
    siteUrl,
  )
  const ogImageAlt = input.ogImageAlt ?? input.title

  const descriptors: MetaDescriptor[] = [
    { title: input.title },
    { name: "description", content: cleanDescription },
    {
      name: "robots",
      content: indexable ? "index, follow" : "noindex, nofollow",
    },
  ]

  if (!suppressCanonical) {
    descriptors.push({ tagName: "link", rel: "canonical", href: canonical })

    if (
      hasCompanionMarkdownPath(normalizedPath) ||
      input.markdownAlternatePath
    ) {
      const mdPath =
        input.markdownAlternatePath ?? getMarkdownPath(normalizedPath)
      descriptors.push({
        tagName: "link",
        rel: "alternate",
        type: "text/markdown",
        href: resolveAbsoluteUrl(mdPath, siteUrl),
      })
    }

    descriptors.push(
      {
        property: "og:type",
        content: pageType === "docs" ? "article" : "website",
      },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:title", content: input.title },
      { property: "og:description", content: cleanDescription },
      { property: "og:url", content: canonical },
      { property: "og:image", content: absoluteOgImage },
      { property: "og:image:width", content: String(OG_WIDTH) },
      { property: "og:image:height", content: String(OG_HEIGHT) },
      { property: "og:image:type", content: "image/png" },
      { property: "og:image:alt", content: ogImageAlt },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: input.title },
      { name: "twitter:description", content: cleanDescription },
      { name: "twitter:image", content: absoluteOgImage },
    )

    const schemas = input.jsonLd
      ? Array.isArray(input.jsonLd)
        ? input.jsonLd
        : [input.jsonLd]
      : resolveDefaultJsonLd(
          pageType,
          normalizedPath,
          input.title,
          cleanDescription,
          absoluteOgImage,
          siteUrl,
          input.breadcrumbs,
          input.articleSection,
          input.numberOfItems,
        )

    for (const schema of schemas) {
      descriptors.push({
        "script:ld+json": schema,
      })
    }
  }

  return descriptors
}
