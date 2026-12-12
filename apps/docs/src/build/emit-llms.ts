import fsPromises from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  llms,
  type LoaderConfig,
  type LoaderOutput,
} from "fumadocs-core/source"

import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  collectLlmsCatalogInputs,
  renderLlmsCatalogAppendix,
} from "../../../../scripts/lib/llms-catalog.mjs"
import { recipes, recipeHref } from "../recipes/catalog.ts"
import { renderRecipeMarkdown } from "./recipe-markdown.ts"
import { getMarkdownPath } from "../lib/ai-handoff.ts"
import { resolveSiteConfig, type SiteConfig } from "../lib/site-config.ts"
import { assertNoUnexpandedCustomTags } from "./remark-expand-mdx.ts"

const REGISTERED_SOURCE_KEY = Symbol.for("systheme:docs-source")

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DEFAULT_DOCS_APP_DIR = path.resolve(BUILD_DIR, "../..")
export const DEFAULT_REPO_ROOT_DIR = path.resolve(DEFAULT_DOCS_APP_DIR, "../..")

export interface LlmsDocPageLike {
  readonly url: string
  readonly slugs: readonly string[]
  readonly data: {
    readonly title?: string | undefined
    readonly description?: string | undefined
    readonly getText: (type: "raw" | "processed") => Promise<string>
  }
}

export type LlmsSourceLike = LoaderOutput<LoaderConfig> & {
  getPages(language?: string): readonly LlmsDocPageLike[]
}

export interface EmitLlmsArtifactsOptions {
  readonly buildDirectory: string
  readonly rootDir?: string | undefined
  readonly docsDir?: string | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteEnv" | "siteUrl"> | undefined
  readonly source?: LlmsSourceLike | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}

export interface EmitLlmsArtifactsResult {
  readonly llmsTxtPath: string
  readonly llmsFullTxtPath: string
  readonly markdownFiles: readonly string[]
  readonly pageCount: number
}

export async function renderDocPageMarkdown(
  page: LlmsDocPageLike,
): Promise<string> {
  const processed = (await page.data.getText("processed")).trim()
  const title = page.data.title?.trim()
  const description = page.data.description?.trim()

  const lines: string[] = []
  const expectedHeading = title ? `# ${title}` : null
  const hasLeadingTitle =
    expectedHeading !== null &&
    (processed === expectedHeading ||
      processed.startsWith(`${expectedHeading}\n`) ||
      processed.startsWith(`${expectedHeading}\r\n`))

  if (!hasLeadingTitle && expectedHeading) {
    lines.push(expectedHeading)
    if (description && description.length > 0) {
      lines.push("", `> ${description}`)
    }
    if (processed.length > 0) {
      lines.push("", processed)
    }
  } else {
    if (processed.length > 0) {
      lines.push(processed)
    } else if (expectedHeading) {
      lines.push(expectedHeading)
      if (description && description.length > 0) {
        lines.push("", `> ${description}`)
      }
    }
  }

  return `${lines.join("\n").trimEnd()}\n`
}

async function loadSourceViaViteRunner(
  docsDir: string,
): Promise<LlmsSourceLike> {
  const registered = (globalThis as Record<symbol, unknown>)[
    REGISTERED_SOURCE_KEY
  ] as LlmsSourceLike | undefined
  if (registered) {
    return registered
  }

  const [{ runnerImport }, { default: mdx }, sourceConfig] = await Promise.all([
    import("vite"),
    import("fumadocs-mdx/vite"),
    import("../../source.config.ts"),
  ])

  const { module } = await runnerImport<{ readonly source: LlmsSourceLike }>(
    "./src/lib/source.ts",
    {
      root: docsDir,
      resolve: {
        tsconfigPaths: true,
        dedupe: ["react", "fumadocs-core"],
        external: ["typescript"],
      },
      plugins: [mdx(sourceConfig)],
    },
  )

  return module.source
}

async function removeMarkdownDataSidecars(dir: string): Promise<void> {
  let entries: import("node:fs").Dirent[]
  try {
    entries = await fsPromises.readdir(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      await removeMarkdownDataSidecars(fullPath)
      continue
    }
    if (entry.isFile() && entry.name.endsWith(".md.data")) {
      await fsPromises.rm(fullPath, { force: true })
    }
  }
}

export function findDocPageByMarkdownPath(
  source: LlmsSourceLike,
  mdPath: string,
): LlmsDocPageLike | undefined {
  for (const page of source.getPages()) {
    if (getMarkdownPath(page.url) === mdPath) {
      return page as unknown as LlmsDocPageLike
    }
  }
  return undefined
}

export async function renderSingleDocPageMarkdown(
  source: LlmsSourceLike,
  page: LlmsDocPageLike,
): Promise<string> {
  const llmsInstance = llms(source, {
    renderPage: (candidate) =>
      renderDocPageMarkdown(candidate as unknown as LlmsDocPageLike),
  })
  const mdPath = getMarkdownPath(page.url)
  const rendered = await llmsInstance.page(
    page as unknown as Parameters<typeof llmsInstance.page>[0],
  )
  assertNoUnexpandedCustomTags(rendered, mdPath)
  return rendered
}

export function renderLlmsIndexTxt(options: {
  readonly source: LlmsSourceLike
  readonly rootDir?: string | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteUrl"> | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}): string {
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const siteConfig = options.siteConfig ?? resolveSiteConfig()
  const assembleRegistry = options.assembleRegistry ?? assembleRegistryObject
  const collectInputs = options.collectCatalogInputs ?? collectLlmsCatalogInputs

  const llmsInstance = llms(options.source, {
    renderPage: (page) =>
      renderDocPageMarkdown(page as unknown as LlmsDocPageLike),
  })

  const llmsIndexRaw = llmsInstance.index().trimEnd()
  const registry = assembleRegistry()
  const catalogInputs = collectInputs({ rootDir, registry })
  const appendix = renderLlmsCatalogAppendix({
    ...catalogInputs,
    siteUrl: siteConfig.siteUrl,
  }).trimEnd()

  return `${llmsIndexRaw}\n\n${appendix}\n`
}

export async function renderLlmsFullTxt(
  source: LlmsSourceLike,
): Promise<string> {
  const pageRenderCache = new Map<string, Promise<string>>()
  const renderPageMemoized = (page: LlmsDocPageLike): Promise<string> => {
    const existing = pageRenderCache.get(page.url)
    if (existing) {
      return existing
    }
    const task = renderDocPageMarkdown(page)
    pageRenderCache.set(page.url, task)
    return task
  }

  const llmsInstance = llms(source, {
    renderPage: (page) =>
      renderPageMemoized(page as unknown as LlmsDocPageLike),
  })

  const llmsFullTxtRaw = await llmsInstance.full()
  const llmsFullTxt =
    llmsFullTxtRaw.trimEnd().length > 0
      ? `${llmsFullTxtRaw.trimEnd()}\n`
      : "# Systheme Documentation\n"
  assertNoUnexpandedCustomTags(llmsFullTxt, "/llms-full.txt")
  return llmsFullTxt
}

export async function renderLlmsBundle(options: {
  readonly source: LlmsSourceLike
  readonly rootDir?: string | undefined
  readonly siteConfig?: Pick<SiteConfig, "siteUrl"> | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}): Promise<{
  readonly llmsTxt: string
  readonly llmsFullTxt: string
  readonly markdownByPath: ReadonlyMap<string, string>
}> {
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const siteConfig = options.siteConfig ?? resolveSiteConfig()
  const assembleRegistry = options.assembleRegistry ?? assembleRegistryObject
  const collectInputs = options.collectCatalogInputs ?? collectLlmsCatalogInputs

  const pageRenderCache = new Map<string, Promise<string>>()
  const renderPageMemoized = (page: LlmsDocPageLike): Promise<string> => {
    const existing = pageRenderCache.get(page.url)
    if (existing) {
      return existing
    }
    const task = renderDocPageMarkdown(page)
    pageRenderCache.set(page.url, task)
    return task
  }

  const llmsInstance = llms(options.source, {
    renderPage: (page) =>
      renderPageMemoized(page as unknown as LlmsDocPageLike),
  })

  const pages = options.source.getPages()
  const markdownByPath = new Map<string, string>()

  for (const page of pages) {
    const mdPath = getMarkdownPath(page.url)
    const rendered = await llmsInstance.page(
      page as unknown as Parameters<typeof llmsInstance.page>[0],
    )
    assertNoUnexpandedCustomTags(rendered, mdPath)
    markdownByPath.set(mdPath, rendered)
  }

  const llmsFullTxtRaw = await llmsInstance.full()
  const llmsFullTxt =
    llmsFullTxtRaw.trimEnd().length > 0
      ? `${llmsFullTxtRaw.trimEnd()}\n`
      : "# Systheme Documentation\n"
  assertNoUnexpandedCustomTags(llmsFullTxt, "/llms-full.txt")

  const llmsIndexRaw = llmsInstance.index().trimEnd()
  const registry = assembleRegistry()
  const catalogInputs = collectInputs({ rootDir, registry })
  const appendix = renderLlmsCatalogAppendix({
    ...catalogInputs,
    siteUrl: siteConfig.siteUrl,
  }).trimEnd()

  const llmsTxt = `${llmsIndexRaw}\n\n${appendix}\n`

  for (const recipe of recipes) {
    markdownByPath.set(
      `${recipeHref(recipe)}.md`,
      await renderRecipeMarkdown(recipe),
    )
  }

  if (!markdownByPath.has("/docs.md")) {
    markdownByPath.set("/docs.md", llmsTxt)
  }

  return {
    llmsTxt,
    llmsFullTxt,
    markdownByPath,
  }
}

export async function emitLlmsArtifacts(
  options: EmitLlmsArtifactsOptions,
): Promise<EmitLlmsArtifactsResult> {
  const docsDir = options.docsDir ?? DEFAULT_DOCS_APP_DIR
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const siteConfig = options.siteConfig ?? resolveSiteConfig()
  const clientDir = path.join(options.buildDirectory, "client")

  const source = options.source ?? (await loadSourceViaViteRunner(docsDir))

  const bundle = await renderLlmsBundle({
    source,
    rootDir,
    siteConfig,
    assembleRegistry: options.assembleRegistry,
    collectCatalogInputs: options.collectCatalogInputs,
  })

  await fsPromises.mkdir(clientDir, { recursive: true })

  const llmsTxtPath = path.join(clientDir, "llms.txt")
  await fsPromises.writeFile(llmsTxtPath, bundle.llmsTxt, "utf8")

  const llmsFullTxtPath = path.join(clientDir, "llms-full.txt")
  await fsPromises.writeFile(llmsFullTxtPath, bundle.llmsFullTxt, "utf8")

  const markdownFiles: string[] = []
  for (const [mdPath, content] of bundle.markdownByPath.entries()) {
    const targetPath = path.join(clientDir, mdPath.slice(1))
    await fsPromises.mkdir(path.dirname(targetPath), { recursive: true })
    await fsPromises.writeFile(targetPath, content, "utf8")
    markdownFiles.push(targetPath)
  }

  await removeMarkdownDataSidecars(path.join(clientDir, "docs"))
  await fsPromises.rm(path.join(clientDir, "docs.md.data"), { force: true })

  return {
    llmsTxtPath,
    llmsFullTxtPath,
    markdownFiles,
    pageCount: source.getPages().length,
  }
}
