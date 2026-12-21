import fs from "node:fs"
import fsPromises from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"

import { buildRealValidPng } from "../infra/audit-fixture-helpers"
import { makeTempDir } from "../infra/temp-directory"

import { findUnexpandedCustomTags } from "../../../src/build/custom-mdx-tags.mjs"
import { createMockHttp } from "../infra/mock-http"
import { deriveExpectedPublicRoutes } from "../../../scripts/lib/expected-routes.mjs"
import { getPublicPrerenderRoutes } from "../../../src/build/docs-routes"
import {
  handleDevLlmsRequest,
  llmsArtifacts,
  type LlmsDocPageLike,
  type LlmsSourceLike,
} from "../../../src/build/llms-artifacts"
import {
  handleDevSeoRequest,
  seoArtifacts,
} from "../../../src/build/seo-artifacts"
import { createFilteredTypeTablePipeline } from "../../../src/lib/filtered-type-table"
import {
  createSharedShikiService,
  SHARED_SHIKI_THEMES,
} from "../../../src/lib/shiki-highlight"
import {
  computeOgContentHash,
  createOgGenerator,
  pruneStaleCacheEntries,
  resolveOgSpecForPathname,
  type OgCardSpec,
} from "../../../src/lib/seo/og-image"
import {
  OG_MAX_BYTES_PER_IMAGE,
  OG_MAX_TOTAL_BYTES,
} from "../../../src/lib/seo/og-constants"
import { routeToCandidateSourcePaths } from "../../../src/lib/seo/sitemap-robots"
import { PLAYGROUND_CATALOG } from "../../../src/lib/catalog/playgrounds"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")
const repoRoot = path.resolve(docsRoot, "../..")

afterEach(() => {
  vi.restoreAllMocks()
})

describe("dev asset requests", () => {
  it.each([
    { handler: handleDevSeoRequest, path: "/robots.txt" },
    { handler: handleDevLlmsRequest, path: "/recipes.md" },
  ])(
    "passes through unsupported requests and serves HEAD without a body for $path",
    async ({ handler, path }) => {
      for (const [url, method] of [
        [path, "POST"],
        ["http://[", "GET"],
        ["/unrelated", "GET"],
      ] as const) {
        const pair = createMockHttp(url, method)
        const next = vi.fn()
        await handler(pair.req, pair.res, next)
        expect(next).toHaveBeenCalledExactlyOnceWith()
        expect(pair.getResult().ended).toBe(false)
      }
      const next = vi.fn()
      const pair = createMockHttp(`${path}?uncached`, "head")
      await handler(pair.req, pair.res, next)
      expect(next).not.toHaveBeenCalled()
      expect(pair.getResult()).toMatchObject({
        ended: true,
        statusCode: 200,
        body: undefined,
      })
    },
  )

  it("passes routing and source failures to Vite without ending the response", async () => {
    const failure = new Error("Cannot read routes")
    const next = vi.fn()
    const sitemap = createMockHttp("/sitemap.xml")
    const markdown = createMockHttp("/llms.txt")
    await handleDevSeoRequest(sitemap.req, sitemap.res, next, {
      getRoutes() {
        throw failure
      },
    })
    expect(next).toHaveBeenCalledExactlyOnceWith(failure)
    expect(sitemap.getResult().ended).toBe(false)
    next.mockClear()
    await handleDevLlmsRequest(markdown.req, markdown.res, next, {
      getSource: async () => {
        throw failure
      },
    })
    expect(next).toHaveBeenCalledExactlyOnceWith(failure)
    expect(markdown.getResult().ended).toBe(false)
  })
})

describe("astra:F23 — Dev SEO routes, 404 on unknown OG PNGs, and playground OG lookup", () => {
  it("includes the date and time guide, /playgrounds, and /playgrounds/resolution-cascade in dev sitemap and returns 404 for unknown /og/*.png", async () => {
    const routes = getPublicPrerenderRoutes()
    expect(routes).toContain("/docs/quick-start/vite")
    expect(routes).toContain("/docs/learn/date-and-time")
    expect(routes).toContain("/docs/reference/hooks")
    expect(routes).toContain("/docs/guides")
    expect(routes).toContain("/playgrounds")
    expect(routes).toContain("/playgrounds/resolution-cascade")

    const sitemapPair = createMockHttp("/sitemap.xml")
    await handleDevSeoRequest(sitemapPair.req, sitemapPair.res, vi.fn())
    const sitemapXml = sitemapPair.getResult().body?.toString("utf8") ?? ""
    expect(sitemapXml).toContain("/docs/quick-start/vite</loc>")
    expect(sitemapXml).toContain("/docs/learn/date-and-time</loc>")
    expect(sitemapXml).toContain("/docs/reference/hooks</loc>")
    expect(sitemapXml).toContain("/playgrounds</loc>")
    expect(sitemapXml).toContain("/playgrounds/resolution-cascade</loc>")

    const renderCard = vi.fn()
    const fakeGen = { renderCard } as unknown as ReturnType<
      typeof createOgGenerator
    >
    const unknownPair = createMockHttp("/og/does-not-exist.png")
    await handleDevSeoRequest(unknownPair.req, unknownPair.res, vi.fn(), {
      ogGenerator: fakeGen,
    })
    expect(unknownPair.getResult().statusCode).toBe(404)
    expect(renderCard).not.toHaveBeenCalled()

    const wrongPathPair = createMockHttp("/og/components/navbar.png")
    await handleDevSeoRequest(wrongPathPair.req, wrongPathPair.res, vi.fn(), {
      ogGenerator: fakeGen,
    })
    expect(wrongPathPair.getResult().statusCode).toBe(404)
    expect(renderCard).not.toHaveBeenCalled()

    const nonCanonicalPair = createMockHttp("/og//components.png")
    await handleDevSeoRequest(
      nonCanonicalPair.req,
      nonCanonicalPair.res,
      vi.fn(),
      {
        ogGenerator: fakeGen,
      },
    )
    expect(nonCanonicalPair.getResult().statusCode).toBe(404)
    expect(nonCanonicalPair.getResult().headers.get("content-type")).toBe(
      "text/plain; charset=utf-8",
    )
    expect(nonCanonicalPair.getResult().headers.get("cache-control")).toBe(
      "no-cache",
    )
    expect(renderCard).not.toHaveBeenCalled()

    const headOgPair = createMockHttp("/og/docs/components/navbar.png", "HEAD")
    await handleDevSeoRequest(headOgPair.req, headOgPair.res, vi.fn(), {
      ogGenerator: fakeGen,
    })
    expect(headOgPair.getResult()).toMatchObject({
      ended: true,
      statusCode: 200,
      body: undefined,
    })
    expect(headOgPair.getResult().headers.get("content-type")).toBe("image/png")
    expect(headOgPair.getResult().headers.get("cache-control")).toBe("no-cache")
    expect(renderCard).not.toHaveBeenCalled()
  })

  it("resolves /playgrounds and /playgrounds/<slug> OG metadata from the playground catalog", () => {
    const indexSpec = resolveOgSpecForPathname("/playgrounds")
    expect(indexSpec.eyebrow).toBe("PLAYGROUNDS")
    expect(indexSpec.title).toContain("Playground")

    const timeSpec = resolveOgSpecForPathname("/playgrounds/time-pickers")
    expect(timeSpec.title).toBe("Date & Time Playground")
    expect(timeSpec.title).not.toContain("time-pickers")

    const cascadeSpec = resolveOgSpecForPathname(
      "/playgrounds/resolution-cascade",
    )
    expect(cascadeSpec.title).toBe("Resolution Cascade Workbench")
    expect(cascadeSpec.title).not.toContain("resolution-cascade")
  })
})

describe("astra:F24 — Dev LLMs middleware renders lazily per request", () => {
  it("renders only the requested single page on GET /docs/*.md, zero pages on HEAD or 404, and zero pages on /llms.txt", async () => {
    const page1GetText = vi.fn(async () => "Page 1 prose")
    const page2GetText = vi.fn(async () => "Page 2 prose")
    const pages: readonly LlmsDocPageLike[] = [
      {
        url: "/docs/guides/getting-started",
        slugs: ["guides", "getting-started"],
        data: {
          title: "Getting Started",
          description: "Quick start",
          getText: page1GetText,
        },
      },
      {
        url: "/docs/components/navbar",
        slugs: ["components", "navbar"],
        data: {
          title: "Navbar",
          description: "Adaptive bar",
          getText: page2GetText,
        },
      },
    ]

    const fakeSource = {
      getPages: () => pages,
      getPage: () => undefined,
      getPageByHref: () => undefined,
      getNodeMeta: () => undefined,
      getNodePage: () => undefined,
      generateParams: () => [],
      pageTree: { name: "Docs", children: [] },
      getPageTree: () => ({ name: "Docs", children: [] }),
    } as unknown as LlmsSourceLike

    const getSource = async () => fakeSource

    const notFoundPair = createMockHttp("/docs/nonexistent.md", "GET")
    await handleDevLlmsRequest(notFoundPair.req, notFoundPair.res, vi.fn(), {
      getSource,
    })
    expect(notFoundPair.getResult().statusCode).toBe(404)
    expect(page1GetText).not.toHaveBeenCalled()
    expect(page2GetText).not.toHaveBeenCalled()

    const headPair = createMockHttp("/docs/components/navbar.md", "HEAD")
    await handleDevLlmsRequest(headPair.req, headPair.res, vi.fn(), {
      getSource,
    })
    expect(headPair.getResult().statusCode).toBe(200)
    expect(headPair.getResult().body).toBeUndefined()
    expect(page1GetText).not.toHaveBeenCalled()
    expect(page2GetText).not.toHaveBeenCalled()

    const singlePair = createMockHttp("/docs/components/navbar.md", "GET")
    await handleDevLlmsRequest(singlePair.req, singlePair.res, vi.fn(), {
      getSource,
    })
    expect(singlePair.getResult().statusCode).toBe(200)
    expect(singlePair.getResult().body?.toString("utf8")).toContain(
      "Page 2 prose",
    )
    expect(page2GetText).toHaveBeenCalledTimes(1)
    expect(page1GetText).not.toHaveBeenCalled()

    page2GetText.mockClear()
    const indexPair = createMockHttp("/llms.txt", "GET")
    await handleDevLlmsRequest(indexPair.req, indexPair.res, vi.fn(), {
      getSource,
    })
    expect(indexPair.getResult().statusCode).toBe(200)
    expect(indexPair.getResult().body?.toString("utf8")).toContain(
      "/recipes/edit-profile.md",
    )

    const fullHead = createMockHttp("/llms-full.txt", "HEAD")
    await handleDevLlmsRequest(fullHead.req, fullHead.res, vi.fn(), {
      getSource,
    })
    expect(fullHead.getResult()).toMatchObject({
      statusCode: 200,
      ended: true,
      body: undefined,
    })
    expect(page1GetText).not.toHaveBeenCalled()
    expect(page2GetText).not.toHaveBeenCalled()
  })

  it("sets Cache-Control: no-cache on recipe markdown and serves text/plain 404s consistently", async () => {
    const fakeSource = {
      getPages: () => [],
      getPage: () => undefined,
      getPageByHref: () => undefined,
      getNodeMeta: () => undefined,
      getNodePage: () => undefined,
      generateParams: () => [],
      pageTree: { name: "Docs", children: [] },
      getPageTree: () => ({ name: "Docs", children: [] }),
    } as unknown as LlmsSourceLike
    const getSource = async () => fakeSource

    const recipeIndex = createMockHttp("/recipes.md", "GET")
    await handleDevLlmsRequest(recipeIndex.req, recipeIndex.res, vi.fn())
    expect(recipeIndex.getResult().statusCode).toBe(200)
    expect(recipeIndex.getResult().headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    )
    expect(recipeIndex.getResult().headers.get("cache-control")).toBe(
      "no-cache",
    )

    const recipeDetail = createMockHttp("/recipes/edit-profile.md", "GET")
    await handleDevLlmsRequest(recipeDetail.req, recipeDetail.res, vi.fn())
    expect(recipeDetail.getResult().statusCode).toBe(200)
    expect(recipeDetail.getResult().headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    )
    expect(recipeDetail.getResult().headers.get("cache-control")).toBe(
      "no-cache",
    )

    const readFileSpy = vi.spyOn(fsPromises, "readFile")
    const recipeHead = createMockHttp("/recipes/edit-profile.md", "HEAD")
    await handleDevLlmsRequest(recipeHead.req, recipeHead.res, vi.fn())
    expect(recipeHead.getResult()).toMatchObject({
      ended: true,
      statusCode: 200,
      body: undefined,
    })
    expect(recipeHead.getResult().headers.get("cache-control")).toBe("no-cache")
    expect(readFileSpy).not.toHaveBeenCalled()

    for (const missingPath of [
      "/recipes/does-not-exist.md",
      "/docs/does-not-exist.md",
    ]) {
      const missing = createMockHttp(missingPath, "GET")
      await handleDevLlmsRequest(missing.req, missing.res, vi.fn(), {
        getSource,
      })
      expect(missing.getResult().statusCode).toBe(404)
      expect(missing.getResult().headers.get("content-type")).toBe(
        "text/plain; charset=utf-8",
      )
      expect(missing.getResult().headers.get("cache-control")).toBe("no-cache")
    }

    const lazyLlms = await llmsArtifacts.resolveRequest("/recipes.md")
    expect(lazyLlms.kind).toBe("ok")
    const lazySeo = seoArtifacts.resolveRequest("/robots.txt")
    expect(lazySeo.kind).toBe("ok")
  })
})

describe("astra:F25 — disk API-table cache invalidates when imported declaration files change", () => {
  it("changes workspace fingerprint when an imported registry declaration file changes and includes it in cache keys", () => {
    const fakeRoot = makeTempDir("type-table-fp-")
    const regDir = path.join(fakeRoot, "registry", "shadcn", "ui")
    fs.mkdirSync(regDir, { recursive: true })
    fs.writeFileSync(path.join(fakeRoot, "tsconfig.json"), "{}", "utf8")
    const entryFile = path.join(regDir, "navbar.tsx")
    const importedFile = path.join(regDir, "navbar-core.tsx")
    fs.writeFileSync(
      entryFile,
      'export type { NavbarProps } from "./navbar-core"\n',
      "utf8",
    )
    fs.writeFileSync(
      importedFile,
      "export interface NavbarProps { edge?: string }\n",
      "utf8",
    )

    const readCacheKey = () => {
      const readKeys: string[] = []
      const pipeline = createFilteredTypeTablePipeline({
        rootDir: fakeRoot,
        tsconfigPath: path.join(fakeRoot, "tsconfig.json"),
        createCacheFn: () => ({
          read: (key: string) => {
            readKeys.push(key)
            return undefined
          },
          write: () => {},
        }),
        createGeneratorFn: (options) => {
          if (options?.cache && typeof options.cache === "object") {
            options.cache.read("entry-hash")
          }
          return {
            generateDocumentation: async () => [],
            generateTypeTable: async () => [],
          }
        },
      })
      pipeline.getGenerator()
      return readKeys[0]
    }

    const key1 = readCacheKey()
    expect(key1).toMatch(/^dom-filter-v1-[0-9a-f]{16}-entry-hash$/)

    // Edit only the imported declaration file (entryFile is unchanged)
    fs.writeFileSync(
      importedFile,
      "export interface NavbarProps { edge?: string; density?: string }\n",
      "utf8",
    )
    const key2 = readCacheKey()
    expect(key2).toMatch(/^dom-filter-v1-[0-9a-f]{16}-entry-hash$/)
    expect(key2).not.toBe(key1)
    expect(readCacheKey()).toBe(key2)
  })

  it("isolates shared Shiki highlighting from fumadocs-typescript and Node fs/crypto with lazy singleton init", async () => {
    const shikiSource = fs.readFileSync(
      path.join(docsRoot, "src/lib/shiki-highlight.ts"),
      "utf8",
    )
    expect(shikiSource).not.toMatch(/from\s+["']fumadocs-typescript["']/)
    expect(shikiSource).not.toMatch(/from\s+["']node:(?:fs|crypto)["']/)
    expect(SHARED_SHIKI_THEMES).toEqual({
      light: "github-light",
      dark: "github-dark",
    })

    const loadLanguage = vi.fn(async () => {})
    const codeToHtml = vi.fn(
      (code: string, opts: { lang: string }) =>
        `<pre data-lang="${opts.lang}"><code>${code}</code></pre>`,
    )
    const getOrInit = vi.fn(async () => ({
      getLoadedLanguages: () => ["tsx"],
      codeToHtml,
    }))
    const createHighlighterFn = vi.fn(() => ({
      loadLanguage,
      highlight: vi.fn(async () => []),
    }))

    const shiki = createSharedShikiService({
      createHighlighterFn: createHighlighterFn as never,
      getOrInitHighlighter: getOrInit as never,
    })

    expect(shiki.getHighlighter()).toBe(shiki.getHighlighter())
    expect(createHighlighterFn).toHaveBeenCalledTimes(1)

    const tsxHtml = await shiki.highlightCodeToHtml("const x = 1", "tsx")
    const fallbackHtml = await shiki.highlightCodeToHtml("hello", "unknownlang")
    expect(tsxHtml).toBe('<pre data-lang="tsx"><code>const x = 1</code></pre>')
    expect(fallbackHtml).toBe(
      '<pre data-lang="plaintext"><code>hello</code></pre>',
    )
    expect(loadLanguage).toHaveBeenCalledWith("tsx")
    expect(loadLanguage).toHaveBeenCalledWith("unknownlang")
    expect(createHighlighterFn).toHaveBeenCalledTimes(1)
  })
})

describe("astra:F26 — CommonMark-compliant findUnexpandedCustomTags", () => {
  it("does not treat 4-space indented backticks as a fence and handles multiline exact-length inline code spans", () => {
    // 4-space indented ``` must NOT open a fence and hide subsequent unexpanded tag
    const indentedFenceDoc = [
      "# Example",
      "",
      "    ```",
      "",
      '<ComponentPreview name="adaptive-dialog" />',
    ].join("\n")
    expect(findUnexpandedCustomTags(indentedFenceDoc)).toEqual([
      "line 5: <ComponentPreview>",
    ])

    const multilineInlineCode = [
      "# Docs",
      "",
      "Use `example",
      "<ComponentPreview />` inside text.",
    ].join("\n")
    expect(findUnexpandedCustomTags(multilineInlineCode)).toEqual([])

    // Exact backtick delimiter run length (double backticks containing a single backtick + tag)
    const doubleTickInlineCode =
      'Refer to ``foo ` bar <InstallTabs name="navbar" /> baz`` here.'
    expect(findUnexpandedCustomTags(doubleTickInlineCode)).toEqual([])

    // Unclosed backtick in paragraph 1 must NOT hide a real unexpanded tag in paragraph 2
    const unclosedBacktick = [
      "Stray ` backtick in paragraph 1",
      "",
      '<InstallTabs name="navbar" />',
    ].join("\n")
    expect(findUnexpandedCustomTags(unclosedBacktick)).toEqual([
      "line 3: <InstallTabs>",
    ])
  })
})

describe("astra:F28 — OG cache pruning preserves active concurrent .tmp- files", () => {
  it("does not unlink live or fresh .tmp- files while still pruning stale dead-PID .tmp- files and stale .png entries", async () => {
    const cacheDir = makeTempDir("og-prune-")

    const liveTmp = path.join(
      cacheDir,
      `card.png.tmp-${process.pid}-active-uuid`,
    )
    await fsPromises.writeFile(liveTmp, "in-flight")

    const freshOtherTmp = path.join(cacheDir, "other.png.tmp-999999-fresh-uuid")
    await fsPromises.writeFile(freshOtherTmp, "fresh-in-flight")

    const staleTmp = path.join(cacheDir, "old.png.tmp-999999-stale-uuid")
    await fsPromises.writeFile(staleTmp, "abandoned")
    const twentyMinutesAgo = new Date(Date.now() - 20 * 60 * 1000)
    await fsPromises.utimes(staleTmp, twentyMinutesAgo, twentyMinutesAgo)

    const activePng = path.join(cacheDir, "active-hash.png")
    const stalePng = path.join(cacheDir, "stale-hash.png")
    await fsPromises.writeFile(activePng, "png")
    await fsPromises.writeFile(stalePng, "png")

    const pruned = await pruneStaleCacheEntries(
      cacheDir,
      new Set(["active-hash"]),
    )

    expect(pruned).toBe(1)
    expect(fs.existsSync(liveTmp)).toBe(true)
    expect(fs.existsSync(freshOtherTmp)).toBe(true)
    expect(fs.existsSync(staleTmp)).toBe(false)
    expect(fs.existsSync(activePng)).toBe(true)
    expect(fs.existsSync(stalePng)).toBe(false)
  })

  it("reuses a valid 1200x630 PNG strictly below the 100 KiB cap and rejects exact-cap, oversized, or wrong-dimension buffers", async () => {
    const cacheDir = makeTempDir("og-cache-policy-")
    const spec = { pathname: "/", title: "Home", description: "Registry" }
    const generator = createOgGenerator({ cacheDir })
    const cacheFile = path.join(cacheDir, `${computeOgContentHash(spec)}.png`)
    async function cacheHit(png: Uint8Array) {
      await fsPromises.writeFile(cacheFile, png)
      return (await generator.renderCard(spec)).cacheHit
    }

    // The padding chunk adds 12 bytes for its length, type and CRC.
    const exactCapPadding =
      OG_MAX_BYTES_PER_IMAGE - buildRealValidPng().byteLength - 12
    const underLimit = buildRealValidPng(1200, 630, exactCapPadding - 1)
    const atLimit = buildRealValidPng(1200, 630, exactCapPadding)
    expect(underLimit.byteLength).toBe(OG_MAX_BYTES_PER_IMAGE - 1)
    expect(atLimit.byteLength).toBe(OG_MAX_BYTES_PER_IMAGE)
    expect(await cacheHit(underLimit)).toBe(true)
    expect(await cacheHit(atLimit)).toBe(false)
    expect(
      await cacheHit(buildRealValidPng(1200, 630, exactCapPadding + 1)),
    ).toBe(false)
    expect(await cacheHit(buildRealValidPng(1199, 630))).toBe(false)
    expect(await cacheHit(buildRealValidPng(1200, 629))).toBe(false)
  })

  it("enforces strict < 100 KiB per-image and < 3 MiB total OG caps at exact boundaries", async () => {
    const singleCacheDir = makeTempDir("og-single-boundary-")
    const dummyRenderer = {} as never
    const baseAdapters = {
      readFontFile: async () => new Uint8Array([1]),
      createRenderer: async () => dummyRenderer,
    }

    const exactImageGen = createOgGenerator({
      cacheDir: singleCacheDir,
      ...baseAdapters,
      renderNode: async () => new Uint8Array(OG_MAX_BYTES_PER_IMAGE),
    })
    await expect(
      exactImageGen.renderCard({
        pathname: "/exact-cap",
        title: "Exact Cap",
        description: "Rejects exact 100 KiB buffer.",
      }),
    ).rejects.toThrow(/100 KiB/)

    const underImageGen = createOgGenerator({
      cacheDir: singleCacheDir,
      ...baseAdapters,
      renderNode: async () => new Uint8Array(OG_MAX_BYTES_PER_IMAGE - 1),
    })
    const underSingle = await underImageGen.renderCard({
      pathname: "/under-cap",
      title: "Under Cap",
      description: "Accepts 100 KiB minus 1 byte.",
    })
    expect(underSingle.buffer.byteLength).toBe(OG_MAX_BYTES_PER_IMAGE - 1)

    // 32 images * 96 KiB = exact 3 MiB (OG_MAX_TOTAL_BYTES); each image is < 100 KiB.
    const chunkBytes = 96 * 1024
    const count = OG_MAX_TOTAL_BYTES / chunkBytes
    expect(Number.isInteger(count)).toBe(true)
    expect(chunkBytes).toBeLessThan(OG_MAX_BYTES_PER_IMAGE)

    const batchSpecs: OgCardSpec[] = Array.from({ length: count }, (_, i) => ({
      pathname: `/batch-item-${i}`,
      title: `Batch Item ${i}`,
      description: "Exact total boundary check.",
    }))

    const exactTotalGen = createOgGenerator({
      cacheDir: makeTempDir("og-total-exact-"),
      ...baseAdapters,
      renderNode: async () => new Uint8Array(chunkBytes),
    })
    await expect(exactTotalGen.generateBatch(batchSpecs)).rejects.toThrow(
      /3 MiB/,
    )

    let renderedIndex = 0
    const underTotalGen = createOgGenerator({
      cacheDir: makeTempDir("og-total-under-"),
      concurrency: 1,
      ...baseAdapters,
      renderNode: async () => {
        renderedIndex += 1
        return new Uint8Array(
          renderedIndex === count ? chunkBytes - 1 : chunkBytes,
        )
      },
    })
    const underBatch = await underTotalGen.generateBatch(batchSpecs)
    expect(underBatch.totalBytes).toBe(OG_MAX_TOTAL_BYTES - 1)
  })

  it("extracts fallback title and description via inspectHtmlDocument across multiline and reordered meta attributes", async () => {
    const buildDir = makeTempDir("seo-multiline-meta-")
    const clientDir = path.join(buildDir, "client")
    fs.mkdirSync(path.join(clientDir, "custom-page"), { recursive: true })
    fs.writeFileSync(
      path.join(clientDir, "custom-page", "index.html"),
      [
        "<!doctype html>",
        '<html lang="en">',
        "<head>",
        '  <!-- <meta name="description" content="Commented description"> -->',
        "  <title>  Custom &amp; Page  </title>",
        "  <meta",
        '    content="Adapts &amp; preserves &#39;multiline&#39; order"',
        '    name="description"',
        "  />",
        "</head>",
        "<body>",
        "  <main><svg><title>Body SVG Title</title></svg></main>",
        '  <meta name="description" content="Body description leak">',
        "</body>",
        "</html>",
      ].join("\n"),
      "utf8",
    )

    const capturedSpecs: OgCardSpec[] = []
    const stubPng = buildRealValidPng()
    const ogGenerator = {
      cacheDir: buildDir,
      internals: {
        readFontFile: async () => new Uint8Array(),
        createRenderer: async () => ({}) as never,
        renderNode: async () => stubPng,
      },
      renderCard: async (spec: OgCardSpec) => ({
        spec,
        ogPath: `/og${spec.pathname}.png`,
        hash: "stub",
        cacheHit: false,
        buffer: stubPng,
      }),
      generateBatch: async (specs: readonly OgCardSpec[]) => {
        capturedSpecs.push(...specs)
        return {
          items: specs.map((spec) => ({
            spec,
            ogPath: `/og${spec.pathname}.png`,
            hash: "stub",
            cacheHit: false,
            buffer: stubPng,
          })),
          totalBytes: stubPng.byteLength * specs.length,
          cacheHits: 0,
          renderedCount: specs.length,
          prunedCount: 0,
        }
      },
    }

    await seoArtifacts.emitStatic({
      buildDirectory: buildDir,
      ogGenerator,
      siteConfig: {
        siteEnv: "production",
        siteUrl: "https://shadcn-extended.dev",
      },
    })

    expect(capturedSpecs).toHaveLength(1)
    expect(capturedSpecs[0]).toMatchObject({
      pathname: "/custom-page",
      title: "Custom & Page",
      description: "Adapts & preserves 'multiline' order",
    })
  })

  it("re-renders when a cached OG PNG is truncated, has a bad CRC32, or exceeds OG_MAX_BYTES_PER_IMAGE", async () => {
    const cacheDir = makeTempDir("og-corrupt-cache-")
    const spec: OgCardSpec = {
      pathname: "/docs/components/navbar",
      eyebrow: "NAVIGATION",
      title: "Navbar",
      description: "Adaptive 4-edge navigation bar.",
      pills: ["Breakpoint"],
    }
    const hash = computeOgContentHash(spec)
    const cacheFile = path.join(cacheDir, `${hash}.png`)

    const defaultGen = createOgGenerator({ cacheDir })
    const renderNodeSpy = vi.fn(defaultGen.internals.renderNode)
    const generator = createOgGenerator({
      cacheDir,
      renderNode: renderNodeSpy,
    })

    const validFirst = await generator.renderCard(spec)
    expect(validFirst.cacheHit).toBe(false)
    expect(renderNodeSpy).toHaveBeenCalledTimes(1)

    const warmHit = await generator.renderCard(spec)
    expect(warmHit.cacheHit).toBe(true)
    expect(renderNodeSpy).toHaveBeenCalledTimes(1)

    await fsPromises.writeFile(cacheFile, Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const afterTruncated = await generator.renderCard(spec)
    expect(afterTruncated.cacheHit).toBe(false)
    expect(renderNodeSpy).toHaveBeenCalledTimes(2)
    expect(afterTruncated.buffer.byteLength).toBe(validFirst.buffer.byteLength)

    const badCrc = Uint8Array.from(validFirst.buffer)
    badCrc[29] = (badCrc[29]! ^ 0xff) & 0xff
    await fsPromises.writeFile(cacheFile, badCrc)
    const afterBadCrc = await generator.renderCard(spec)
    expect(afterBadCrc.cacheHit).toBe(false)
    expect(renderNodeSpy).toHaveBeenCalledTimes(3)

    const oversized = Buffer.alloc(OG_MAX_BYTES_PER_IMAGE + 16, 0)
    validFirst.buffer.forEach((b, idx) => {
      oversized[idx] = b
    })
    await fsPromises.writeFile(cacheFile, oversized)
    const afterOversized = await generator.renderCard(spec)
    expect(afterOversized.cacheHit).toBe(false)
    expect(renderNodeSpy).toHaveBeenCalledTimes(4)
  })
})

it("discovers nested MDX index and detail routes without a registry", () => {
  const root = makeTempDir("mdx-inventory-")
  const docs = path.join(root, "docs")
  const section = path.join(docs, "guides", "layout")
  fs.mkdirSync(section, { recursive: true })
  for (const file of ["index.mdx", "grid.mdx", "ignored.md"]) {
    fs.writeFileSync(path.join(section, file), "")
  }
  for (const routes of [
    deriveExpectedPublicRoutes(root),
    getPublicPrerenderRoutes(docs),
  ]) {
    expect(routes.filter((route) => route.startsWith("/docs/guides"))).toEqual([
      "/docs/guides/layout",
      "/docs/guides/layout/grid",
    ])
  }
})

describe("astra:F29 — sitemap routeToCandidateSourcePaths resolves existing files for every public prerender route", () => {
  it("maps /docs, /docs/guides/date-and-time, /playgrounds, and all /playgrounds/<slug> routes to real source files on disk", () => {
    expect(routeToCandidateSourcePaths("/docs")).toContain("docs/index.mdx")
    expect(routeToCandidateSourcePaths("/docs/learn/date-and-time")).toContain(
      "docs/learn/date-and-time.mdx",
    )
    expect(routeToCandidateSourcePaths("/playgrounds")).toEqual(
      expect.arrayContaining([
        "apps/docs/src/routes/playgrounds.index.tsx",
        "apps/docs/src/lib/catalog/playgrounds.ts",
      ]),
    )

    for (const entry of PLAYGROUND_CATALOG) {
      const candidates = routeToCandidateSourcePaths(
        `/playgrounds/${entry.slug}`,
      )
      expect(
        candidates.some((rel) => fs.existsSync(path.join(repoRoot, rel))),
        `Expected /playgrounds/${entry.slug} candidates to include an existing file`,
      ).toBe(true)
      const implFiles = candidates.filter((rel) =>
        rel.startsWith("apps/docs/src/playgrounds/"),
      )
      expect(implFiles.length).toBeGreaterThan(0)
      for (const rel of implFiles) {
        expect(
          fs.existsSync(path.join(repoRoot, rel)),
          `Expected playground source ${rel} to exist`,
        ).toBe(true)
      }
    }

    for (const route of getPublicPrerenderRoutes()) {
      const candidates = routeToCandidateSourcePaths(route)
      expect(
        candidates.some((rel) => fs.existsSync(path.join(repoRoot, rel))),
        `Expected public route "${route}" to map to at least one existing source file (got ${JSON.stringify(candidates)})`,
      ).toBe(true)
    }
  })
})
