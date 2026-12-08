import { canonicalUrl, normalizePathname } from "./seo.ts"
import { SITE_CONFIG, type SiteConfig } from "./site-config.ts"

export const REPOSITORY_BASE_URL = "https://github.com/Jbmanllr/shadcn-extended"

export type AiHandoffProvider = "claude" | "chatgpt" | "cursor" | "v0"

export interface AiHandoffInput {
  readonly title: string
  readonly pathname: string
  readonly componentSlug?: string | undefined
  readonly siteConfig?:
    Pick<SiteConfig, "siteUrl" | "registryOrigin"> | undefined
}

export interface AiHandoffLinks {
  readonly pageUrl: string
  readonly markdownPath: string
  readonly markdownUrl: string
  readonly registryJsonUrl?: string | undefined
  readonly claudeUrl: string
  readonly chatgptUrl: string
  readonly cursorUrl: string
  readonly v0Url: string
}

export function getMarkdownPath(pathname: string): string {
  const normalized = normalizePathname(pathname)
  if (normalized === "/") {
    return "/index.md"
  }
  return `${normalized}.md`
}

export function getRegistryItemJsonUrl(
  slug: string,
  registryOrigin: string = SITE_CONFIG.registryOrigin,
): string {
  const cleanOrigin = registryOrigin.trim().replace(/\/+$/, "")
  const cleanSlug = slug.trim().replace(/\.json$/, "")
  return `${cleanOrigin}/r/${cleanSlug}.json`
}

function normalizeRepoFilePath(rawPath: string): string {
  return rawPath
    .replaceAll("\\", "/")
    .replace(/^(?:\.\.\/)+/, "")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "")
}

export function getGitHubDocEditUrl(relativeRepoFilePath: string): string {
  const cleanPath = normalizeRepoFilePath(relativeRepoFilePath)
  return `${REPOSITORY_BASE_URL}/edit/main/${cleanPath}`
}

export function getGitHubDocViewUrl(relativeRepoFilePath: string): string {
  const cleanPath = normalizeRepoFilePath(relativeRepoFilePath)
  return `${REPOSITORY_BASE_URL}/blob/main/${cleanPath}`
}

export function buildAiHandoffPrompt(input: {
  readonly title: string
  readonly markdownUrl: string
  readonly registryJsonUrl?: string | undefined
}): string {
  if (input.registryJsonUrl) {
    return `Read ${input.markdownUrl} (registry item: ${input.registryJsonUrl}) and help me integrate ${input.title} from shadcn-extended.`
  }
  return `Read ${input.markdownUrl} and help me with ${input.title} from shadcn-extended.`
}

export function buildAiHandoffLinks(input: AiHandoffInput): AiHandoffLinks {
  const config = input.siteConfig ?? SITE_CONFIG
  const pageUrl = canonicalUrl(input.pathname, config.siteUrl)
  const markdownPath = getMarkdownPath(input.pathname)
  const markdownUrl = canonicalUrl(markdownPath, config.siteUrl)
  const registryJsonUrl = input.componentSlug
    ? getRegistryItemJsonUrl(input.componentSlug, config.registryOrigin)
    : undefined

  const prompt = buildAiHandoffPrompt({
    title: input.title,
    markdownUrl,
    registryJsonUrl,
  })

  const claudeUrl = `https://claude.ai/new?${new URLSearchParams({ q: prompt }).toString()}`
  const chatgptUrl = `https://chatgpt.com/?${new URLSearchParams({ prompt, hints: "search" }).toString()}`
  const cursorUrl = `https://cursor.com/link/prompt?${new URLSearchParams({ text: prompt }).toString()}`
  const v0Url = registryJsonUrl
    ? `https://v0.app/chat/api/open?${new URLSearchParams({ url: registryJsonUrl }).toString()}`
    : `https://v0.app/chat?${new URLSearchParams({ q: prompt }).toString()}`

  return {
    pageUrl,
    markdownPath,
    markdownUrl,
    ...(registryJsonUrl ? { registryJsonUrl } : {}),
    claudeUrl,
    chatgptUrl,
    cursorUrl,
    v0Url,
  }
}

export function buildMcpConfigSnippet(
  siteConfig: Pick<SiteConfig, "registryOrigin"> = SITE_CONFIG,
): string {
  const origin = siteConfig.registryOrigin.trim().replace(/\/+$/, "")
  return JSON.stringify(
    {
      registries: {
        "@shadcn-extended": `${origin}/r/{name}.json`,
      },
      mcpServers: {
        shadcn: {
          command: "npx",
          args: ["shadcn@latest", "mcp"],
        },
      },
    },
    null,
    2,
  )
}
