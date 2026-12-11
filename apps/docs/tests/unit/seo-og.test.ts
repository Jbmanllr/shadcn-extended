import { EventEmitter } from "node:events"
import fs from "node:fs"
import fsPromises from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import type { IncomingMessage, ServerResponse } from "node:http"
import type { MetaDescriptor } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import { handleDevSeoRequest } from "../../src/build/dev-seo-middleware"
import { emitSeoArtifacts } from "../../src/build/emit-seo-artifacts"
import { FAMILY_META, FAMILY_ORDER } from "../../src/families/taxonomy"
import { getFamilySummary } from "../../src/families/unified-catalog"

import {
  createOgGenerator,
  OG_HEIGHT,
  OG_MAX_BYTES_PER_IMAGE,
  OG_TEMPLATE_VERSION,
  OG_WIDTH,
  type OgCardSpec,
  resolveOgSpecForPathname,
} from "../../src/lib/seo/og-image"
import {
  buildBreadcrumbListJsonLd,
  buildCollectionPageJsonLd,
  buildPageMeta,
  buildSoftwareSourceCodeJsonLd,
  buildTechArticleJsonLd,
  buildWebApplicationJsonLd,
  buildWebSiteJsonLd,
  canonicalUrl,
  isIndexable,
  ogImagePath,
  stripMarkdown,
} from "../../src/lib/seo/seo"
import {
  buildRobotsTxt,
  buildSitemapXml,
  isPublicSitemapRoute,
  resolveGitLastmodMap,
  routeToCandidateSourcePaths,
} from "../../src/lib/seo/sitemap-robots"

const tempDirs: string[] = []

function makeTempDir(prefix = "docs-seo-og-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  vi.restoreAllMocks()
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

function extractJsonLd(descriptors: readonly MetaDescriptor[]): unknown[] {
  const results: unknown[] = []
  for (const entry of descriptors) {
    if ("script:ld+json" in entry) {
      results.push(entry["script:ld+json"])
    }
  }
  return results
}

function readPngDimensions(buffer: Uint8Array): {
  readonly width: number
  readonly height: number
  readonly signatureValid: boolean
} {
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  const signatureValid =
    buffer.byteLength >= 24 && pngSig.every((byte, idx) => buffer[idx] === byte)
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  return {
    signatureValid,
    width: signatureValid ? view.getUint32(16, false) : 0,
    height: signatureValid ? view.getUint32(20, false) : 0,
  }
}

describe("seo helpers", () => {
  it("normalizes canonical URLs identically by stripping queries, hashes, and non-root trailing slashes", () => {
    const origin = "https://systheme.dev/"
    expect(canonicalUrl("/", origin)).toBe("https://systheme.dev/")
    expect(canonicalUrl("/?style=lyra#hero", origin)).toBe(
      "https://systheme.dev/",
    )
    expect(canonicalUrl("/components/", origin)).toBe(
      "https://systheme.dev/components",
    )
    expect(
      canonicalUrl(
        "/docs/components/adaptive-dialog///?theme=dark#api",
        origin,
      ),
    ).toBe("https://systheme.dev/docs/components/adaptive-dialog")
    expect(
      canonicalUrl("https://other.example.com/playgrounds/navbar/", origin),
    ).toBe("https://systheme.dev/playgrounds/navbar")
    expect(canonicalUrl("/docs", "https://systheme.dev/docs?utm=1#top")).toBe(
      "https://systheme.dev/docs",
    )
    expect(() => canonicalUrl("/docs", "ftp://bad.example")).toThrow(
      /http: or https:/,
    )
  })

  it("maps route pathnames to deterministic /og/*.png paths and exports OG_TEMPLATE_VERSION === 3", () => {
    expect(OG_TEMPLATE_VERSION).toBe(3)
    expect(resolveOgSpecForPathname("/").title).toBe("Systheme")
    expect(resolveOgSpecForPathname("/docs").description).toContain("Systheme")
    expect(resolveOgSpecForPathname("/unknown-route")).toMatchObject({
      eyebrow: "SYSTHEME",
      title: "Systheme",
    })
    expect(ogImagePath("/")).toBe("/og/index.png")
    expect(ogImagePath("/components/")).toBe("/og/components.png")
    expect(ogImagePath("/components/adaptive-dialog")).toBe(
      "/og/components/adaptive-dialog.png",
    )
    expect(ogImagePath("/docs/components/navbar?style=nova#top")).toBe(
      "/og/docs/components/navbar.png",
    )
    expect(ogImagePath("/playgrounds/navbar")).toBe(
      "/og/playgrounds/navbar.png",
    )
    expect(ogImagePath("/families")).toBe("/og/families.png")
    expect(ogImagePath("/families/ai")).toBe("/og/families/ai.png")
  })

  it("resolves OG card specs and sitemap source paths for /components, /families, and all 9 /families/<slug> routes", () => {
    const componentsSpec = resolveOgSpecForPathname("/components")
    expect(componentsSpec.pathname).toBe("/components")
    expect(componentsSpec.eyebrow).toBe("CATALOG")
    expect(componentsSpec.title).toBe("Component Catalog")
    expect(componentsSpec.description).toBe(
      "78 components (15 extended + 63 stock) across 9 Base UI families.",
    )
    expect(componentsSpec.pills).toEqual([
      "78 Components",
      "9 Families",
      "5 Base UI Styles",
    ])

    const indexSpec = resolveOgSpecForPathname("/families")
    expect(indexSpec.pathname).toBe("/families")
    expect(indexSpec.eyebrow).toBe("FAMILIES")
    expect(indexSpec.title).toContain("Families")
    expect(indexSpec.description).toContain("78")
    expect(indexSpec.pills).toContain("9 Families")
    expect(indexSpec.pills).toContain("15 Extended")
    expect(indexSpec.pills).toContain("63 Stock")

    for (const slug of FAMILY_ORDER) {
      const summary = getFamilySummary(slug)
      const spec = resolveOgSpecForPathname(`/families/${slug}`)
      expect(spec.pathname).toBe(`/families/${slug}`)
      expect(spec.eyebrow).toBe("FAMILY")
      expect(spec.title).toBe(FAMILY_META[slug].label)
      expect(spec.description).toBe(FAMILY_META[slug].description)
      if (summary.extendedCount > 0) {
        expect(spec.pills).toContain(`${summary.extendedCount} Extended`)
      }
      expect(spec.pills).toContain(`${summary.stockCount} Stock`)
      expect(spec.pills).toContain(`${summary.total} Components`)
    }

    expect(routeToCandidateSourcePaths("/families")).toContain(
      "apps/docs/src/routes/families.index.tsx",
    )
    expect(routeToCandidateSourcePaths("/families/overlays")).toEqual([
      "apps/docs/src/families/pages/overlays.tsx",
      "apps/docs/src/routes/families.$family.tsx",
      "apps/docs/src/families/taxonomy.ts",
    ])
    expect(routeToCandidateSourcePaths("/families/ai")).toEqual([
      "apps/docs/src/families/pages/ai",
      "apps/docs/src/routes/families.$family.tsx",
      "apps/docs/src/families/taxonomy.ts",
    ])
  })

  it("strips markdown syntax cleanly into single-line plain text", () => {
    const md = [
      "---",
      "title: Adaptive Dialog",
      "---",
      "",
      "# Adaptive Dialog",
      "",
      "Adapts **Native Surface** into a [Drawer](/docs/drawer) or `Sheet` across `Breakpoints`.",
      "",
      "```tsx",
      "<AdaptiveDialog />",
      "```",
      "",
      "> Accessible _by default_ with ![icon](https://example.com/a.png) support.",
    ].join("\n")

    expect(stripMarkdown(md)).toBe(
      "Adaptive Dialog Adapts Native Surface into a Drawer or Sheet across Breakpoints. Accessible by default with icon support.",
    )
  })

  it("enforces isIndexable strictly for production non-PR non-loopback hosts", () => {
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "https://systheme.dev",
      }),
    ).toBe(true)
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "https://systheme-docs.team.workers.dev",
      }),
    ).toBe(true)

    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "https://pr-42-systheme-docs.team.workers.dev",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "http://localhost:5173",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "http://127.0.0.1:8787",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "http://[::1]:5173",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "preview",
        siteUrl: "https://systheme.dev",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "development",
        siteUrl: "https://systheme.dev",
      }),
    ).toBe(false)
  })

  it("builds JSON-LD schemas for WebSite, SoftwareSourceCode, CollectionPage, TechArticle, WebApplication, and BreadcrumbList", () => {
    const siteUrl = "https://systheme.dev"

    expect(
      buildWebSiteJsonLd({
        siteUrl,
        name: "Systheme",
        description: "Adaptive Base UI components.",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebSite",
      url: "https://systheme.dev/",
    })

    expect(
      buildSoftwareSourceCodeJsonLd({
        siteUrl,
        name: "Systheme",
        description: "Adaptive Base UI components.",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "SoftwareSourceCode",
      url: "https://systheme.dev/",
      codeRepository: "https://github.com/Jbmanllr/shadcn-extended",
    })

    expect(
      buildCollectionPageJsonLd({
        siteUrl,
        pathname: "/components/",
        title: "Components",
        description: "30 adaptive components",
        numberOfItems: 30,
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      url: "https://systheme.dev/components",
    })

    expect(
      buildTechArticleJsonLd({
        siteUrl,
        pathname: "/docs/components/navbar",
        title: "Navbar",
        description: "Adaptive 4-edge navbar",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "TechArticle",
      url: "https://systheme.dev/docs/components/navbar",
      image: "https://systheme.dev/og/docs/components/navbar.png",
    })

    expect(
      buildWebApplicationJsonLd({
        siteUrl,
        pathname: "/playgrounds/navbar",
        title: "Navbar Playground",
        description: "Interactive navbar simulator",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebApplication",
      url: "https://systheme.dev/playgrounds/navbar",
    })

    expect(
      buildBreadcrumbListJsonLd(
        [
          { name: "Home", pathname: "/" },
          { name: "Docs", pathname: "/docs" },
          { name: "Navbar", pathname: "/docs/components/navbar/" },
        ],
        siteUrl,
      ),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://systheme.dev/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Docs",
          item: "https://systheme.dev/docs",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Navbar",
          item: "https://systheme.dev/docs/components/navbar",
        },
      ],
    })
  })

  it("synthesizes page meta with canonical, OG 1200x630 PNG, Twitter card, markdown alternate, JSON-LD, and preview/404 noindex rules", () => {
    const prodConfig = {
      siteEnv: "production" as const,
      siteUrl: "https://systheme.dev",
    }

    const homeMeta = buildPageMeta({
      title: "Systheme",
      description: "**Responsive** Base UI registry.",
      pathname: "/",
      pageType: "home",
      siteConfig: prodConfig,
    })
    expect(homeMeta).toContainEqual({
      name: "robots",
      content: "index, follow",
    })
    expect(homeMeta).toContainEqual({
      tagName: "link",
      rel: "canonical",
      href: "https://systheme.dev/",
    })
    expect(homeMeta).toContainEqual({
      property: "og:image",
      content: "https://systheme.dev/og/index.png",
    })
    expect(homeMeta).toContainEqual({
      property: "og:image:width",
      content: "1200",
    })
    expect(homeMeta).toContainEqual({
      property: "og:image:height",
      content: "630",
    })
    expect(homeMeta).toContainEqual({
      name: "twitter:card",
      content: "summary_large_image",
    })
    const homeLd = extractJsonLd(homeMeta)
    expect(homeLd).toHaveLength(2)
    expect(homeLd.map((s) => (s as { "@type": string })["@type"])).toEqual([
      "WebSite",
      "SoftwareSourceCode",
    ])

    const docsMeta = buildPageMeta({
      title: "Navbar",
      description: "Adaptive 4-edge navbar",
      pathname: "/docs/components/navbar/",
      pageType: "docs",
      siteConfig: prodConfig,
    })
    expect(docsMeta).toContainEqual({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: "https://systheme.dev/docs/components/navbar.md",
    })
    const docsLd = extractJsonLd(docsMeta)
    expect(docsLd.map((s) => (s as { "@type": string })["@type"])).toEqual([
      "TechArticle",
      "BreadcrumbList",
    ])

    const previewMeta = buildPageMeta({
      title: "Preview",
      description: "Preview frame",
      pathname: "/preview/navbar-demo",
      pageType: "preview",
      siteConfig: prodConfig,
    })
    expect(previewMeta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    })
    expect(
      previewMeta.some((entry) => "rel" in entry && entry.rel === "canonical"),
    ).toBe(false)

    const notFoundMeta = buildPageMeta({
      title: "404",
      description: "Not found",
      pathname: "/404.html",
      pageType: "notFound",
      siteConfig: prodConfig,
    })
    expect(notFoundMeta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    })
    expect(
      notFoundMeta.some((entry) => "rel" in entry && entry.rel === "canonical"),
    ).toBe(false)

    const prPreviewMeta = buildPageMeta({
      title: "Home",
      description: "PR preview",
      pathname: "/",
      pageType: "home",
      siteConfig: {
        siteEnv: "production",
        siteUrl: "https://pr-123-systheme-docs.team.workers.dev",
      },
    })
    expect(prPreviewMeta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    })
  })
})

describe("takumi-js static OG image pipeline (system-qualities)", () => {
  it("loads 2 fonts and 1 renderer once across >=3 routes, hits disk cache (0 renders), re-renders 1 on mutation, prunes stale cache, and makes zero network calls", async () => {
    const cacheDir = makeTempDir("og-cache-")
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(
        new Error("Network access is forbidden during OG rendering"),
      )

    const readFontSpy = vi.fn((fontPath: string) =>
      fsPromises.readFile(fontPath),
    )

    const defaultGen = createOgGenerator({ cacheDir })
    const createRendererSpy = vi.fn(defaultGen.internals.createRenderer)
    const renderNodeSpy = vi.fn(defaultGen.internals.renderNode)

    const generator = createOgGenerator({
      cacheDir,
      concurrency: 4,
      readFontFile: readFontSpy,
      createRenderer: createRendererSpy,
      renderNode: renderNodeSpy,
    })

    const routes: OgCardSpec[] = [
      {
        pathname: "/",
        eyebrow: "REGISTRY",
        title: "Systheme",
        description:
          "Open-source responsive component registry for shadcn/ui targeting @base-ui/react.",
        pills: [
          "Native Surface · Drawer · Sheet",
          "Input Capability",
          "Zero Radix",
        ],
      },
      {
        pathname: "/components",
        eyebrow: "CATALOG",
        title: "30 Adaptive Components",
        description:
          "Overlays, menus, navigation, and pickers adapting across Breakpoints.",
        pills: ["Breakpoint", "Hybrid Component", "Pickers"],
      },
      {
        pathname: "/docs/components/navbar",
        eyebrow: "NAVIGATION",
        title: "Navbar",
        description:
          "Adaptive 4-edge navigation bar with Bar Behavior and Retraction Lock.",
        pills: ["Native Surface · Drawer · Sheet", "Tier 3"],
      },
      {
        pathname: "/playgrounds/navbar",
        eyebrow: "PLAYGROUND",
        title: "Navbar Simulator",
        description:
          "Interactive playground for Edge Direction, Bar Chrome, and Bar Density.",
        pills: ["Breakpoint", "Input Capability"],
      },
    ]

    // Cold batch: 4 routes -> 2 font reads, 1 renderer init, 4 renders
    const firstPass = await generator.generateBatch(routes)
    expect(firstPass.items).toHaveLength(4)
    expect(readFontSpy).toHaveBeenCalledTimes(2)
    expect(createRendererSpy).toHaveBeenCalledTimes(1)
    expect(renderNodeSpy).toHaveBeenCalledTimes(4)
    expect(fetchSpy).not.toHaveBeenCalled()

    for (const item of firstPass.items) {
      const dims = readPngDimensions(item.buffer)
      expect(dims.signatureValid).toBe(true)
      expect(dims.width).toBe(OG_WIDTH)
      expect(dims.height).toBe(OG_HEIGHT)
      expect(item.buffer.byteLength).toBeLessThan(OG_MAX_BYTES_PER_IMAGE)
    }
    expect(firstPass.totalBytes).toBeLessThan(3 * 1024 * 1024)

    // Warm batch (exact cache hit): 0 new font reads, 0 renderer inits, 0 renders
    renderNodeSpy.mockClear()
    const secondPass = await generator.generateBatch(routes)
    expect(secondPass.items).toHaveLength(4)
    expect(readFontSpy).toHaveBeenCalledTimes(2)
    expect(createRendererSpy).toHaveBeenCalledTimes(1)
    expect(renderNodeSpy).toHaveBeenCalledTimes(0)

    // Mutate 1 route + drop 1 route -> exactly 1 render, stale cache entry pruned
    const mutatedRoutes: OgCardSpec[] = [
      routes[0],
      routes[1],
      {
        ...routes[2],
        description:
          "Adaptive 4-edge navigation bar with updated Navigation Rail modes.",
      },
    ]
    const thirdPass = await generator.generateBatch(mutatedRoutes)
    expect(thirdPass.items).toHaveLength(3)
    expect(readFontSpy).toHaveBeenCalledTimes(2)
    expect(createRendererSpy).toHaveBeenCalledTimes(1)
    expect(renderNodeSpy).toHaveBeenCalledTimes(1)

    const cachedPngFiles = fs
      .readdirSync(cacheDir)
      .filter((name) => name.endsWith(".png"))
    expect(cachedPngFiles).toHaveLength(3)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("memoizes renderer version and font byte hashes once per process in computeOgContentHash and invalidates cache on renderer or font upgrades", async () => {
    const sampleSpec: OgCardSpec = {
      pathname: "/docs/components/navbar",
      eyebrow: "NAVIGATION",
      title: "Navbar",
      description: "Adaptive 4-edge navigation bar.",
      pills: ["Breakpoint"],
    }

    const loadFreshOgModule = async () => {
      vi.resetModules()
      return await import("../../src/lib/seo/og-image.ts")
    }

    // 1. Baseline fresh module: computes renderer + font fingerprint once and memoizes it
    const realReadFileSync = fs.readFileSync
    const readPaths: string[] = []
    const countSpy = vi
      .spyOn(fs, "readFileSync")
      .mockImplementation((filePath, ...rest) => {
        readPaths.push(String(filePath))
        return (
          realReadFileSync as (
            ...args: unknown[]
          ) => ReturnType<typeof fs.readFileSync>
        )(filePath, ...rest)
      })
    let baselineHash: string
    try {
      const modA = await loadFreshOgModule()
      baselineHash = modA.computeOgContentHash(sampleSpec)
      const readsAfterFirst = readPaths.length
      expect(readsAfterFirst).toBeGreaterThanOrEqual(3)

      for (let i = 0; i < 8; i += 1) {
        expect(modA.computeOgContentHash(sampleSpec)).toBe(baselineHash)
      }
      expect(readPaths.length).toBe(readsAfterFirst)
    } finally {
      countSpy.mockRestore()
    }

    // 2. Renderer package upgrade changes computeOgContentHash
    const rendererSpy = vi
      .spyOn(fs, "readFileSync")
      .mockImplementation((filePath, ...rest) => {
        const target = String(filePath)
        const raw = (
          realReadFileSync as (
            ...args: unknown[]
          ) => ReturnType<typeof fs.readFileSync>
        )(filePath, ...rest)
        if (
          target.endsWith("package.json") &&
          (target.includes("takumi-js") || target.includes("@takumi-rs"))
        ) {
          const parsed = JSON.parse(String(raw)) as Record<string, unknown>
          return JSON.stringify({ ...parsed, version: "99.0.0-upgrade" })
        }
        return raw
      })
    let upgradedRendererHash: string
    try {
      const modB = await loadFreshOgModule()
      upgradedRendererHash = modB.computeOgContentHash(sampleSpec)
    } finally {
      rendererSpy.mockRestore()
    }
    expect(upgradedRendererHash).not.toBe(baselineHash)

    // 3. Font file byte change changes computeOgContentHash
    const fontSpy = vi
      .spyOn(fs, "readFileSync")
      .mockImplementation((filePath, ...rest) => {
        const target = String(filePath)
        const raw = (
          realReadFileSync as (
            ...args: unknown[]
          ) => ReturnType<typeof fs.readFileSync>
        )(filePath, ...rest)
        if (target.endsWith("geist-latin-wght-normal.woff2")) {
          const bytes = Buffer.isBuffer(raw)
            ? Buffer.from(raw)
            : Buffer.from(String(raw))
          bytes[0] = (bytes[0] ?? 0) ^ 0xff
          return bytes
        }
        return raw
      })
    let upgradedFontHash: string
    try {
      const modC = await loadFreshOgModule()
      upgradedFontHash = modC.computeOgContentHash(sampleSpec)
    } finally {
      fontSpy.mockRestore()
    }
    expect(upgradedFontHash).not.toBe(baselineHash)
    expect(upgradedFontHash).not.toBe(upgradedRendererHash)
  })
})

describe("sitemap.xml and robots.txt generation", () => {
  it("filters out /preview/*, /404*, /api/*, /r/*, /og/*, and .md routes and emits deterministic Sitemaps 0.9 XML", () => {
    expect(isPublicSitemapRoute("/")).toBe(true)
    expect(isPublicSitemapRoute("/components")).toBe(true)
    expect(isPublicSitemapRoute("/docs/components/navbar")).toBe(true)
    expect(isPublicSitemapRoute("/playgrounds/navbar")).toBe(true)

    expect(isPublicSitemapRoute("/preview/navbar-demo")).toBe(false)
    expect(isPublicSitemapRoute("/404")).toBe(false)
    expect(isPublicSitemapRoute("/404.html")).toBe(false)
    expect(isPublicSitemapRoute("/api/search.json")).toBe(false)
    expect(isPublicSitemapRoute("/r/navbar.json")).toBe(false)
    expect(isPublicSitemapRoute("/og/index.png")).toBe(false)
    expect(isPublicSitemapRoute("/docs/components/navbar.md")).toBe(false)

    const xml = buildSitemapXml(
      [
        "/docs/components/navbar/",
        "/",
        "/preview/navbar-demo",
        "/404.html",
        "/api/search.json",
        "/r/registry.json",
        "/og/index.png",
        "/docs/components/navbar.md",
        "/components?style=lyra",
        "/docs",
      ],
      {
        siteUrl: "https://systheme.dev/",
        lastmodByRoute: new Map([
          ["/", "2026-12-08T01:00:00Z"],
          ["/docs/components/navbar", "2026-12-07T12:00:00Z"],
        ]),
      },
    )

    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect(xml).toContain("<loc>https://systheme.dev/</loc>")
    expect(xml).toContain("<lastmod>2026-12-08T01:00:00Z</lastmod>")
    expect(xml).toContain("<loc>https://systheme.dev/components</loc>")
    expect(xml).toContain("<loc>https://systheme.dev/docs</loc>")
    expect(xml).toContain(
      "<loc>https://systheme.dev/docs/components/navbar</loc>",
    )
    expect(xml).not.toContain("/preview/")
    expect(xml).not.toContain("/404")
    expect(xml).not.toContain("/api/")
    expect(xml).not.toContain("/r/")
    expect(xml).not.toContain("/og/")
    expect(xml).not.toContain(".md</loc>")
  })

  it("computes <lastmod> via a single batched git log on full clones and omits it cleanly on shallow clones", () => {
    const fullCloneExec = vi.fn((args: readonly string[]) => {
      if (args[0] === "rev-parse") {
        return "false\n"
      }
      if (args[0] === "log") {
        return [
          "COMMIT:2026-12-08T02:00:00+01:00",
          "apps/docs/src/routes/home.tsx",
          "docs/components/navbar.mdx",
          "",
          "COMMIT:2026-12-01T10:00:00+01:00",
          "apps/docs/src/routes/home.tsx",
        ].join("\n")
      }
      return ""
    })

    const fullDates = resolveGitLastmodMap({
      cwd: "/repo",
      execGit: fullCloneExec,
    })
    expect(fullCloneExec).toHaveBeenCalledTimes(2)
    expect(fullDates.get("apps/docs/src/routes/home.tsx")).toBe(
      "2026-12-08T02:00:00+01:00",
    )

    const shallowExec = vi.fn((args: readonly string[]) => {
      if (args[0] === "rev-parse") {
        return "true\n"
      }
      throw new Error("git log must not be called on shallow clones")
    })

    const shallowDates = resolveGitLastmodMap({
      cwd: "/repo",
      execGit: shallowExec,
    })
    expect(shallowExec).toHaveBeenCalledTimes(1)
    expect(shallowDates.size).toBe(0)

    const shallowXml = buildSitemapXml(["/", "/docs"], {
      siteUrl: "https://systheme.dev",
      cwd: "/repo",
      execGit: shallowExec,
    })
    expect(shallowXml).not.toContain("<lastmod>")
  })

  it("tracks the entire /families/ai directory and picks the latest <lastmod> across all candidate source paths", () => {
    const multiCandidateExec = vi.fn((args: readonly string[]) => {
      if (args[0] === "rev-parse") {
        return "false\n"
      }
      if (args[0] === "log") {
        return [
          "COMMIT:2026-12-09T09:00:00+01:00",
          "apps/docs/src/families/pages/ai/ai-elements-chat.tsx",
          "",
          "COMMIT:2026-12-08T18:00:00+01:00",
          "apps/docs/src/families/taxonomy.ts",
          "",
          "COMMIT:2026-12-08T12:00:00+01:00",
          "apps/docs/src/routes/families.$family.tsx",
          "apps/docs/src/families/pages/overlays.tsx",
          "apps/docs/src/families/pages/ai/index.tsx",
        ].join("\n")
      }
      return ""
    })

    const xml = buildSitemapXml(["/families/ai", "/families/overlays"], {
      siteUrl: "https://systheme.dev",
      cwd: "/repo",
      execGit: multiCandidateExec,
    })

    expect(multiCandidateExec).toHaveBeenCalledTimes(2)
    expect(xml).toContain(
      "<loc>https://systheme.dev/families/ai</loc>\n    <lastmod>2026-12-09T09:00:00+01:00</lastmod>",
    )
    expect(xml).toContain(
      "<loc>https://systheme.dev/families/overlays</loc>\n    <lastmod>2026-12-08T18:00:00+01:00</lastmod>",
    )
  })

  it("emits Allow + Sitemap in /robots.txt only when indexable, and Disallow: / otherwise", () => {
    expect(
      buildRobotsTxt({
        siteEnv: "production",
        siteUrl: "https://systheme.dev",
      }),
    ).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://systheme.dev/sitemap.xml\n",
    )

    expect(
      buildRobotsTxt({
        siteEnv: "production",
        siteUrl: "https://pr-77-systheme-docs.team.workers.dev",
      }),
    ).toBe("User-agent: *\nDisallow: /\n")

    expect(
      buildRobotsTxt({
        siteEnv: "production",
        siteUrl: "http://localhost:5173",
      }),
    ).toBe("User-agent: *\nDisallow: /\n")

    expect(
      buildRobotsTxt({
        siteEnv: "preview",
        siteUrl: "https://systheme.dev",
      }),
    ).toBe("User-agent: *\nDisallow: /\n")
  })
})

describe("emit-seo-artifacts and dev-seo-middleware", () => {
  it("emits /og/*.png, /sitemap.xml, and /robots.txt in build/client with zero .png.data sidecars", async () => {
    const buildDir = makeTempDir("docs-build-")
    const cacheDir = makeTempDir("docs-build-og-cache-")
    const clientDir = path.join(buildDir, "client")

    fs.mkdirSync(path.join(clientDir, "docs", "components", "navbar"), {
      recursive: true,
    })
    fs.mkdirSync(path.join(clientDir, "preview", "navbar-demo"), {
      recursive: true,
    })
    fs.mkdirSync(path.join(clientDir, "og"), { recursive: true })

    fs.writeFileSync(
      path.join(clientDir, "index.html"),
      "<!doctype html><html><head><title>Home</title></head><body></body></html>",
      "utf8",
    )
    fs.writeFileSync(
      path.join(clientDir, "docs", "index.html"),
      "<!doctype html><html><head><title>Docs</title></head><body></body></html>",
      "utf8",
    )
    fs.writeFileSync(
      path.join(clientDir, "docs", "components", "navbar", "index.html"),
      "<!doctype html><html><head><title>Navbar</title></head><body></body></html>",
      "utf8",
    )
    fs.writeFileSync(
      path.join(clientDir, "preview", "navbar-demo", "index.html"),
      "<!doctype html><html><head><title>Preview</title></head><body></body></html>",
      "utf8",
    )
    fs.writeFileSync(path.join(clientDir, "404.html"), "404", "utf8")
    // Stray sidecar that must not survive buildEnd
    fs.writeFileSync(
      path.join(clientDir, "og", "index.png.data"),
      "stray",
      "utf8",
    )

    const ogGenerator = createOgGenerator({ cacheDir })
    const result = await emitSeoArtifacts({
      buildDirectory: buildDir,
      siteConfig: {
        siteEnv: "production",
        siteUrl: "https://systheme.dev",
      },
      ogGenerator,
    })

    expect(result.routes).toEqual(["/", "/docs", "/docs/components/navbar"])
    expect(fs.existsSync(path.join(clientDir, "og", "index.png"))).toBe(true)
    expect(fs.existsSync(path.join(clientDir, "og", "docs.png"))).toBe(true)
    expect(
      fs.existsSync(
        path.join(clientDir, "og", "docs", "components", "navbar.png"),
      ),
    ).toBe(true)
    expect(fs.existsSync(path.join(clientDir, "og", "index.png.data"))).toBe(
      false,
    )
    expect(
      fs.existsSync(path.join(clientDir, "og", "preview", "navbar-demo.png")),
    ).toBe(false)

    const sitemap = fs.readFileSync(path.join(clientDir, "sitemap.xml"), "utf8")
    expect(sitemap).toContain("<loc>https://systheme.dev/</loc>")
    expect(sitemap).toContain(
      "<loc>https://systheme.dev/docs/components/navbar</loc>",
    )
    expect(sitemap).not.toContain("/preview/")
    expect(sitemap).not.toContain("/404")

    const robots = fs.readFileSync(path.join(clientDir, "robots.txt"), "utf8")
    expect(robots).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://systheme.dev/sitemap.xml\n",
    )
  })

  it("serves /og/*.png, /sitemap.xml, and /robots.txt in dev middleware parity", async () => {
    const cacheDir = makeTempDir("docs-dev-og-cache-")
    const ogGenerator = createOgGenerator({ cacheDir })
    const siteConfig = {
      siteEnv: "development" as const,
      siteUrl: "http://localhost:5173",
    }

    async function invoke(url: string) {
      const headers = new Map<string, string>()
      let body: Buffer | undefined
      let ended = false
      let nextCalled = false

      const req = Object.assign(new EventEmitter(), {
        method: "GET",
        url,
      }) as IncomingMessage

      const res = {
        statusCode: 0,
        setHeader(key: string, value: string) {
          headers.set(key.toLowerCase(), value)
        },
        end(chunk?: unknown) {
          if (chunk !== undefined) {
            body = Buffer.isBuffer(chunk)
              ? chunk
              : Buffer.from(String(chunk), "utf8")
          }
          ended = true
        },
      } as unknown as ServerResponse

      await handleDevSeoRequest(
        req,
        res,
        () => {
          nextCalled = true
        },
        { siteConfig, ogGenerator },
      )

      return { statusCode: res.statusCode, headers, body, ended, nextCalled }
    }

    const robotsRes = await invoke("/robots.txt")
    expect(robotsRes.ended).toBe(true)
    expect(robotsRes.statusCode).toBe(200)
    expect(robotsRes.headers.get("content-type")).toContain("text/plain")
    expect(robotsRes.body?.toString("utf8")).toBe(
      "User-agent: *\nDisallow: /\n",
    )

    const sitemapRes = await invoke("/sitemap.xml")
    expect(sitemapRes.ended).toBe(true)
    expect(sitemapRes.statusCode).toBe(200)
    expect(sitemapRes.headers.get("content-type")).toContain("application/xml")
    const sitemapBody = sitemapRes.body?.toString("utf8") ?? ""
    expect(sitemapBody).toContain("<loc>http://localhost:5173/</loc>")
    expect(sitemapBody).toContain("<loc>http://localhost:5173/families</loc>")
    for (const slug of FAMILY_ORDER) {
      expect(sitemapBody).toContain(
        `<loc>http://localhost:5173/families/${slug}</loc>`,
      )
    }
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/docs/guides/getting-started</loc>",
    )
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/docs/packages/time</loc>",
    )
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/playgrounds</loc>",
    )

    const ogRes = await invoke("/og/docs/components/navbar.png")
    expect(ogRes.ended).toBe(true)
    expect(ogRes.statusCode).toBe(200)
    expect(ogRes.headers.get("content-type")).toBe("image/png")
    expect(ogRes.body).toBeDefined()
    const dims = readPngDimensions(ogRes.body ?? new Uint8Array())
    expect(dims.signatureValid).toBe(true)
    expect(dims.width).toBe(OG_WIDTH)
    expect(dims.height).toBe(OG_HEIGHT)

    // Nonexistent production OG path must be rejected (HTTP 404), never rendered as 200.
    const unknownOgRes = await invoke("/og/components/navbar.png")
    expect(unknownOgRes.ended).toBe(true)
    expect(unknownOgRes.nextCalled).toBe(false)
    expect(unknownOgRes.statusCode).toBe(404)

    for (const familyOgPath of ["/og/families.png", "/og/families/ai.png"]) {
      const famOgRes = await invoke(familyOgPath)
      expect(famOgRes.ended).toBe(true)
      expect(famOgRes.statusCode).toBe(200)
      expect(famOgRes.headers.get("content-type")).toBe("image/png")
      const famDims = readPngDimensions(famOgRes.body ?? new Uint8Array())
      expect(famDims.signatureValid).toBe(true)
      expect(famDims.width).toBe(OG_WIDTH)
      expect(famDims.height).toBe(OG_HEIGHT)
    }

    const passThrough = await invoke("/docs/components/navbar")
    expect(passThrough.nextCalled).toBe(true)
    expect(passThrough.ended).toBe(false)
  })
})
