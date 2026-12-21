import fsPromises from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { llms } from "fumadocs-core/source"
import type { Plugin } from "vite"

import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import {
  collectLlmsCatalogInputs,
  renderLlmsCatalogAppendix,
} from "../../../../scripts/lib/llms-catalog.mjs"
import { getMarkdownPath } from "../lib/seo/seo.ts"
import {
  recipeCount,
  recipeGroups,
  recipeHref,
  recipes,
  recipeSourcePath,
  recipeSummary,
  studioLink,
  type Recipe,
} from "../lib/catalog/recipes.ts"
import {
  readDocsSource,
  type LlmsDocPageLike,
  type LlmsSourceLike,
} from "../lib/docs-source.ts"
import {
  resolveSiteConfig,
  SITE_CONFIG,
  type SiteConfig,
} from "../lib/site-config.ts"
import {
  directComposition,
  recipeInstallation,
  recipeParts,
} from "../lib/catalog/recipe-dependencies.ts"
import { parseCodeFolds } from "../shared/code-folds.ts"
import {
  createDevArtifactPlugin,
  removeDataSidecars,
  serveDevArtifactRequest,
  type DevArtifactResolution,
  type StaticArtifactDomain,
} from "./build-artifacts.ts"
import { assertNoUnexpandedCustomTags } from "./custom-mdx-tags.mjs"
import { formatFencedCodeBlock } from "./markdown.ts"

const BUILD_DIR = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DOCS_APP_DIR = path.resolve(BUILD_DIR, "../..")
const DEFAULT_REPO_ROOT_DIR = path.resolve(DEFAULT_DOCS_APP_DIR, "../..")

export type { LlmsDocPageLike, LlmsSourceLike }

export type LlmsSiteConfigOverride = Pick<SiteConfig, "siteUrl"> &
  Partial<Omit<SiteConfig, "siteUrl">>

export interface LlmsArtifactRequestOptions {
  readonly rootDir?: string | undefined
  readonly siteConfig?: LlmsSiteConfigOverride | undefined
  readonly getSource?: (() => Promise<LlmsSourceLike>) | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}

export interface EmitLlmsArtifactsOptions {
  readonly buildDirectory: string
  readonly rootDir?: string | undefined
  readonly docsDir?: string | undefined
  readonly siteConfig?: LlmsSiteConfigOverride | undefined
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

function resolveFullSiteConfig(partial?: LlmsSiteConfigOverride): SiteConfig {
  return partial ? { ...resolveSiteConfig(), ...partial } : resolveSiteConfig()
}

export async function renderRecipeMarkdown(
  recipe: Recipe,
  config: SiteConfig = SITE_CONFIG,
): Promise<string> {
  const file = new URL(`../${recipeSourcePath(recipe)}`, import.meta.url)
  const { text, command } = recipeInstallation(recipe, "pnpm", config)
  const studio = studioLink(recipe)
  const source = parseCodeFolds(
    await fsPromises.readFile(file, "utf8"),
  ).cleanCode
  const parts = recipeParts(recipe).map(
    (part) => `[${part.title}](${new URL(part.href, config.siteUrl).href})`,
  )
  const assumes = recipe.assumes.map(
    (item) =>
      `- [${item.label}](${new URL(item.href, config.siteUrl).href}) — ${item.summary}`,
  )
  const walkthrough = recipe.steps.map(
    (step, index) => `${index + 1}. **${step.title}.** ${step.body}`,
  )
  const markdown = [
    `# ${recipe.title}`,
    recipe.guideTitle,
    `[${recipe.surface} recipe](${config.siteUrl}${recipeHref(recipe)})`,
    recipe.description,
    recipe.instructions,
    ...(studio ? [`[${studio.label}](${config.siteUrl}${studio.href})`] : []),
    "## What it assumes",
    assumes.join("\n"),
    "## Install dependencies",
    text,
    formatFencedCodeBlock(command, "bash"),
    parts.join(", "),
    "## Walkthrough",
    walkthrough.join("\n"),
    "## Copy recipe",
    `Save the TSX as \`${recipe.slug}.tsx\` and render \`<${recipe.component} />\`.`,
    directComposition,
    formatFencedCodeBlock(source, "tsx") + "\n",
  ].join("\n\n")
  assertNoUnexpandedCustomTags(markdown, `${recipeHref(recipe)}.md`)
  return markdown
}

export function renderRecipeIndex(siteUrl: string, level = 1): string {
  const h = "#".repeat(level)
  const markdown =
    [
      h + " Recipes",
      recipeCount + " · " + recipeSummary,
      ...recipeGroups.map(({ surface, entries }) =>
        [
          h + "# " + surface,
          ...entries.map(
            (recipe) =>
              "- [" +
              recipe.title +
              "](" +
              siteUrl +
              recipeHref(recipe) +
              ".md) — " +
              recipe.description,
          ),
        ].join("\n"),
      ),
    ].join("\n\n") + "\n"
  assertNoUnexpandedCustomTags(markdown, "/recipes.md")
  return markdown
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
  }
  if (processed) {
    if (lines.length) lines.push("")
    lines.push(processed)
  }

  return `${lines.join("\n").trimEnd()}\n`
}

async function loadSourceViaViteRunner(
  docsDir: string,
): Promise<LlmsSourceLike> {
  const registered = readDocsSource()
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

function findDocPageByMarkdownPath(
  source: LlmsSourceLike,
  mdPath: string,
): LlmsSourceLike["$inferPage"] | undefined {
  for (const page of source.getPages()) {
    if (getMarkdownPath(page.url) === mdPath) {
      return page
    }
  }
  return undefined
}

async function renderSingleDocPageMarkdown(
  source: LlmsSourceLike,
  page: LlmsSourceLike["$inferPage"],
): Promise<string> {
  const llmsInstance = llms(source, {
    renderPage: (candidate) => renderDocPageMarkdown(candidate),
  })
  const mdPath = getMarkdownPath(page.url)
  const rendered = await llmsInstance.page(page)
  assertNoUnexpandedCustomTags(rendered, mdPath)
  return rendered
}

function renderLlmsIndexTxt(options: {
  readonly source: LlmsSourceLike
  readonly rootDir?: string | undefined
  readonly siteConfig?: LlmsSiteConfigOverride | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}): string {
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const siteConfig = resolveFullSiteConfig(options.siteConfig)
  const assembleRegistry = options.assembleRegistry ?? assembleRegistryObject
  const collectInputs = options.collectCatalogInputs ?? collectLlmsCatalogInputs

  const llmsInstance = llms(options.source, {
    renderPage: (page) => renderDocPageMarkdown(page),
  })

  const llmsIndexRaw = llmsInstance.index().trimEnd()
  const registry = assembleRegistry()
  const catalogInputs = collectInputs({ rootDir, registry })
  const appendix = renderLlmsCatalogAppendix({
    ...catalogInputs,
    siteUrl: siteConfig.siteUrl,
  }).trimEnd()

  const llmsTxt =
    [
      llmsIndexRaw,
      renderRecipeIndex(siteConfig.siteUrl, 2).trimEnd(),
      appendix,
    ].join("\n\n") + "\n"
  assertNoUnexpandedCustomTags(llmsTxt, "/llms.txt")
  return llmsTxt
}

async function renderDocsFullMarkdown(
  source: LlmsSourceLike,
  markdownByPath?: Map<string, string>,
): Promise<string> {
  const llmsInstance = llms(source, {
    renderPage: async (page) => {
      const mdPath = getMarkdownPath(page.url)
      const cached = markdownByPath?.get(mdPath)
      if (cached !== undefined) {
        return cached
      }
      const rendered = await renderDocPageMarkdown(page)
      assertNoUnexpandedCustomTags(rendered, mdPath)
      markdownByPath?.set(mdPath, rendered)
      return rendered
    },
  })
  return (
    (await llmsInstance.full()).trimEnd() || "# shadcn-extended Documentation"
  )
}

async function renderFullTextArtifacts(
  source: LlmsSourceLike,
  config: SiteConfig,
  markdownByPath?: Map<string, string>,
): Promise<string> {
  const [docs, examples] = await Promise.all([
    renderDocsFullMarkdown(source, markdownByPath),
    Promise.all(recipes.map((recipe) => renderRecipeMarkdown(recipe, config))),
  ])
  if (markdownByPath) {
    for (const [i, recipe] of recipes.entries()) {
      const example = examples[i]
      if (example !== undefined) {
        markdownByPath.set(getMarkdownPath(recipeHref(recipe)), example)
      }
    }
  }
  const llmsFullTxt = [docs, ...examples].join("\n\n")
  assertNoUnexpandedCustomTags(llmsFullTxt, "/llms-full.txt")
  return llmsFullTxt
}

export async function renderLlmsFullTxt(
  source: LlmsSourceLike,
  siteConfig?: LlmsSiteConfigOverride,
): Promise<string> {
  return renderFullTextArtifacts(source, resolveFullSiteConfig(siteConfig))
}

async function renderLlmsBundle(options: {
  readonly source: LlmsSourceLike
  readonly rootDir?: string | undefined
  readonly siteConfig?: LlmsSiteConfigOverride | undefined
  readonly assembleRegistry?: typeof assembleRegistryObject | undefined
  readonly collectCatalogInputs?: typeof collectLlmsCatalogInputs | undefined
}): Promise<{
  readonly llmsTxt: string
  readonly llmsFullTxt: string
  readonly markdownByPath: ReadonlyMap<string, string>
}> {
  const config = resolveFullSiteConfig(options.siteConfig)
  const markdownByPath = new Map<string, string>()

  const llmsFullTxt = await renderFullTextArtifacts(
    options.source,
    config,
    markdownByPath,
  )
  markdownByPath.set("/recipes.md", renderRecipeIndex(config.siteUrl))

  const llmsTxt = renderLlmsIndexTxt({
    source: options.source,
    rootDir: options.rootDir,
    siteConfig: config,
    assembleRegistry: options.assembleRegistry,
    collectCatalogInputs: options.collectCatalogInputs,
  })
  if (!markdownByPath.has("/docs.md")) {
    markdownByPath.set("/docs.md", llmsTxt)
  }

  return {
    llmsTxt,
    llmsFullTxt,
    markdownByPath,
  }
}

function isHandledDocsOrLlmsPath(pathname: string): boolean {
  return (
    pathname === "/llms.txt" ||
    pathname === "/llms-full.txt" ||
    pathname === "/docs.md" ||
    (pathname.startsWith("/docs/") && pathname.endsWith(".md"))
  )
}

async function resolveLlmsArtifactRequest(
  pathname: string,
  options: LlmsArtifactRequestOptions = {},
): Promise<DevArtifactResolution> {
  const siteConfig = resolveFullSiteConfig(options.siteConfig)

  if (pathname === "/recipes.md") {
    return {
      kind: "ok",
      contentType: "text/markdown; charset=utf-8",
      renderBody: () => renderRecipeIndex(siteConfig.siteUrl),
    }
  }

  if (pathname.startsWith("/recipes/") && pathname.endsWith(".md")) {
    const recipe = recipes.find(
      (entry) => `${recipeHref(entry)}.md` === pathname,
    )
    if (!recipe) {
      return { kind: "not-found" }
    }
    return {
      kind: "ok",
      contentType: "text/markdown; charset=utf-8",
      renderBody: () => renderRecipeMarkdown(recipe, siteConfig),
    }
  }

  if (!isHandledDocsOrLlmsPath(pathname) || !options.getSource) {
    return { kind: "pass" }
  }

  const source = await options.getSource()
  const renderIndex = () =>
    renderLlmsIndexTxt({
      source,
      rootDir: options.rootDir,
      siteConfig,
      assembleRegistry: options.assembleRegistry,
      collectCatalogInputs: options.collectCatalogInputs,
    })

  if (pathname === "/llms.txt") {
    return {
      kind: "ok",
      contentType: "text/plain; charset=utf-8",
      renderBody: renderIndex,
    }
  }

  if (pathname === "/llms-full.txt") {
    return {
      kind: "ok",
      contentType: "text/plain; charset=utf-8",
      renderBody: () => renderLlmsFullTxt(source, siteConfig),
    }
  }

  const matchingPage = findDocPageByMarkdownPath(source, pathname)
  if (!matchingPage && pathname !== "/docs.md") {
    return { kind: "not-found" }
  }

  return {
    kind: "ok",
    contentType: "text/markdown; charset=utf-8",
    renderBody: () =>
      matchingPage
        ? renderSingleDocPageMarkdown(source, matchingPage)
        : renderIndex(),
  }
}

async function emitLlmsStatic(
  options: EmitLlmsArtifactsOptions,
): Promise<EmitLlmsArtifactsResult> {
  const docsDir = options.docsDir ?? DEFAULT_DOCS_APP_DIR
  const rootDir = options.rootDir ?? DEFAULT_REPO_ROOT_DIR
  const siteConfig = resolveFullSiteConfig(options.siteConfig)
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

  for (const section of ["docs", "recipes"]) {
    await removeDataSidecars(path.join(clientDir, section), ".md.data")
    await fsPromises.rm(path.join(clientDir, section + ".md.data"), {
      force: true,
    })
  }

  return {
    llmsTxtPath,
    llmsFullTxtPath,
    markdownFiles,
    pageCount: source.getPages().length,
  }
}

export const llmsArtifacts = {
  resolveRequest: resolveLlmsArtifactRequest,
  emitStatic: emitLlmsStatic,
} satisfies StaticArtifactDomain<
  LlmsArtifactRequestOptions,
  EmitLlmsArtifactsOptions,
  EmitLlmsArtifactsResult
>

export function handleDevLlmsRequest(
  req: IncomingMessage,
  res: ServerResponse,
  next: (error?: unknown) => void,
  options: LlmsArtifactRequestOptions = {},
): Promise<void> {
  return serveDevArtifactRequest(req, res, next, (pathname) =>
    llmsArtifacts.resolveRequest(pathname, options),
  )
}

export function devLlmsMiddleware(
  options: LlmsArtifactRequestOptions = {},
): Plugin {
  return createDevArtifactPlugin("shadcn-extended-dev-llms", (server) => {
    const getSource =
      options.getSource ??
      (async () => {
        const mod = (await server.ssrLoadModule("/src/lib/source.ts")) as {
          readonly source: LlmsSourceLike
        }
        return mod.source
      })
    const requestOptions: LlmsArtifactRequestOptions = {
      ...options,
      getSource,
    }
    return (pathname) => llmsArtifacts.resolveRequest(pathname, requestOptions)
  })
}
