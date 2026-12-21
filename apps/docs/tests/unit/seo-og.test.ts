import { execFileSync } from "node:child_process"
import fs from "node:fs"
import fsPromises from "node:fs/promises"
import path from "node:path"
import type { MetaDescriptor } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import { stripGitRepoEnv } from "../../../../scripts/lib/process-group.mjs"

import { makeTempDir } from "./infra/temp-directory"

import { createMockHttp } from "./infra/mock-http"
import {
  handleDevSeoRequest,
  seoArtifacts,
} from "../../src/build/seo-artifacts"

import {
  createOgGenerator,
  OG_TEMPLATE_VERSION,
  type OgCardSpec,
  resolveOgSpecForPathname,
} from "../../src/lib/seo/og-image"
import {
  OG_HEIGHT,
  OG_MAX_BYTES_PER_IMAGE,
  OG_WIDTH,
} from "../../src/lib/seo/og-constants"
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
  normalizePathname,
  ogImagePath,
  parseOgImagePath,
  stripMarkdown,
} from "../../src/lib/seo/seo"
import {
  buildRobotsTxt,
  buildSitemapXml,
  isPublicSitemapRoute,
  resolveGitLastmodMap,
  routeToCandidateSourcePaths,
} from "../../src/lib/seo/sitemap-robots"

afterEach(() => {
  vi.restoreAllMocks()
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
    const origin = "https://shadcn-extended.dev/"
    expect(canonicalUrl("/", origin)).toBe("https://shadcn-extended.dev/")
    expect(canonicalUrl("/?theme=dark#hero", origin)).toBe(
      "https://shadcn-extended.dev/",
    )
    expect(canonicalUrl("/components/", origin)).toBe(
      "https://shadcn-extended.dev/components",
    )
    expect(
      canonicalUrl(
        "/docs/components/adaptive-dialog///?theme=dark#api",
        origin,
      ),
    ).toBe("https://shadcn-extended.dev/docs/components/adaptive-dialog")
    expect(
      canonicalUrl("https://other.example.com/playgrounds/navbar/", origin),
    ).toBe("https://shadcn-extended.dev/playgrounds/navbar")
    expect(
      canonicalUrl("/docs", "https://shadcn-extended.dev/docs?utm=1#top"),
    ).toBe("https://shadcn-extended.dev/docs")
    expect(() => canonicalUrl("/docs", "ftp://bad.example")).toThrow(
      /http: or https:/,
    )
  })

  it("maps route pathnames to deterministic /og/*.png paths and exports OG_TEMPLATE_VERSION === 4", () => {
    expect(OG_TEMPLATE_VERSION).toBe(4)
    expect(resolveOgSpecForPathname("/").title).toBe("shadcn-extended")
    expect(resolveOgSpecForPathname("/docs").description).toContain(
      "shadcn-extended",
    )
    expect(resolveOgSpecForPathname("/unknown-route")).toMatchObject({
      eyebrow: "SHADCN-EXTENDED",
      title: "shadcn-extended",
    })
    expect(ogImagePath("/")).toBe("/og/index.png")
    expect(ogImagePath("/components/")).toBe("/og/components.png")
    expect(ogImagePath("/components/adaptive-dialog")).toBe(
      "/og/components/adaptive-dialog.png",
    )
    expect(ogImagePath("/docs/components/navbar?theme=light#top")).toBe(
      "/og/docs/components/navbar.png",
    )
    expect(ogImagePath("/playgrounds/navbar")).toBe(
      "/og/playgrounds/navbar.png",
    )

    for (const route of [
      "/",
      "/components",
      "/docs",
      "/docs/components/navbar",
      "/playgrounds/navbar",
    ]) {
      expect(parseOgImagePath(ogImagePath(route))).toBe(route)
    }
    for (const invalid of [
      "/og/.png",
      "/og//components.png",
      "/og/components/.png",
      "/og/docs/../components.png",
      "/og/components",
      "/components",
    ]) {
      expect(parseOgImagePath(invalid)).toBeNull()
    }
  })

  it("rejects backslash, control-char, query, and hash OG paths cleanly without throwing", () => {
    for (const malformed of [
      "/og/\\[::1.png",
      "/og/\\foo:99999.png",
      "/og/\t/[::1.png",
      "/og/\r/[::1.png",
      "/og/\n/[::1.png",
      "/og/docs?foo=1.png",
      "/og/docs#section.png",
    ]) {
      expect(() => parseOgImagePath(malformed)).not.toThrow()
      expect(parseOgImagePath(malformed)).toBeNull()
    }

    expect(normalizePathname("/\\[::1")).toBe("/[::1")
    expect(normalizePathname("/\\foo:99999")).toBe("/foo:99999")
    expect(normalizePathname("/\t/[::1")).toBe("/[::1")
  })

  it("resolves OG card specs and sitemap source paths for the component catalog", () => {
    const componentsSpec = resolveOgSpecForPathname("/components")
    expect(componentsSpec.pathname).toBe("/components")
    expect(componentsSpec.eyebrow).toBe("CATALOG")
    expect(componentsSpec.title).toBe("Component Catalog")
    expect(componentsSpec.description).toBe(
      "28 shadcn-extended components across 6 Base UI categories.",
    )
    expect(componentsSpec.pills).toEqual([
      "28 Components",
      "6 Categories",
      "Base Nova",
    ])

    expect(routeToCandidateSourcePaths("/components")).toContain(
      "apps/docs/src/routes/components.tsx",
    )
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
        siteUrl: "https://shadcn-extended.dev",
      }),
    ).toBe(true)
    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "https://shadcn-extended-docs.team.workers.dev",
      }),
    ).toBe(true)

    expect(
      isIndexable({
        siteEnv: "production",
        siteUrl: "https://pr-42-shadcn-extended-docs.team.workers.dev",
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
        siteUrl: "https://shadcn-extended.dev",
      }),
    ).toBe(false)
    expect(
      isIndexable({
        siteEnv: "development",
        siteUrl: "https://shadcn-extended.dev",
      }),
    ).toBe(false)
  })

  it("builds JSON-LD schemas for WebSite, SoftwareSourceCode, CollectionPage, TechArticle, WebApplication, and BreadcrumbList", () => {
    const siteUrl = "https://shadcn-extended.dev"

    expect(
      buildWebSiteJsonLd({
        siteUrl,
        name: "shadcn-extended",
        description: "Adaptive Base UI components.",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebSite",
      url: "https://shadcn-extended.dev/",
    })

    expect(
      buildSoftwareSourceCodeJsonLd({
        siteUrl,
        name: "shadcn-extended",
        description: "Adaptive Base UI components.",
      }),
    ).toMatchObject({
      "@context": "https://schema.org",
      "@type": "SoftwareSourceCode",
      url: "https://shadcn-extended.dev/",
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
      url: "https://shadcn-extended.dev/components",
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
      url: "https://shadcn-extended.dev/docs/components/navbar",
      image: "https://shadcn-extended.dev/og/docs/components/navbar.png",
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
      url: "https://shadcn-extended.dev/playgrounds/navbar",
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
          item: "https://shadcn-extended.dev/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Docs",
          item: "https://shadcn-extended.dev/docs",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Navbar",
          item: "https://shadcn-extended.dev/docs/components/navbar",
        },
      ],
    })
  })

  it("synthesizes page meta with canonical, OG 1200x630 PNG, Twitter card, markdown alternate, JSON-LD, and preview/404 noindex rules", () => {
    const prodConfig = {
      siteEnv: "production" as const,
      siteUrl: "https://shadcn-extended.dev",
    }

    const homeMeta = buildPageMeta({
      title: "shadcn-extended",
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
      href: "https://shadcn-extended.dev/",
    })
    expect(homeMeta).toContainEqual({
      property: "og:image",
      content: "https://shadcn-extended.dev/og/index.png",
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
      href: "https://shadcn-extended.dev/docs/components/navbar.md",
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
        siteUrl: "https://pr-123-shadcn-extended-docs.team.workers.dev",
      },
    })
    expect(prPreviewMeta).toContainEqual({
      name: "robots",
      content: "noindex, nofollow",
    })
  })

  it("emits text/markdown alternate links for /recipes and /recipes/<slug> without leaking them onto non-markdown routes", () => {
    const prodConfig = {
      siteEnv: "production" as const,
      siteUrl: "https://shadcn-extended.dev",
    }

    const recipesIndexMeta = buildPageMeta({
      title: "Recipes — shadcn-extended",
      description: "Runnable adaptive component recipes.",
      pathname: "/recipes/",
      pageType: "components",
      numberOfItems: 18,
      siteConfig: prodConfig,
    })
    expect(recipesIndexMeta).toContainEqual({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: "https://shadcn-extended.dev/recipes.md",
    })
    expect(
      extractJsonLd(recipesIndexMeta).map(
        (schema) => (schema as { "@type": string })["@type"],
      ),
    ).toEqual(["CollectionPage", "BreadcrumbList"])

    const recipeDetailMeta = buildPageMeta({
      title: "Edit a profile — Dialog recipe — shadcn-extended",
      description: "Start editing in a responsive Dialog.",
      pathname: "/recipes/edit-profile/",
      pageType: "docs",
      articleSection: "Recipes",
      siteConfig: prodConfig,
    })
    expect(recipeDetailMeta).toContainEqual({
      tagName: "link",
      rel: "alternate",
      type: "text/markdown",
      href: "https://shadcn-extended.dev/recipes/edit-profile.md",
    })
    expect(
      extractJsonLd(recipeDetailMeta).map(
        (schema) => (schema as { "@type": string })["@type"],
      ),
    ).toEqual(["TechArticle", "BreadcrumbList"])

    for (const pathname of ["/", "/components", "/playgrounds/navbar"]) {
      const meta = buildPageMeta({
        title: "Non-markdown page",
        description: "No companion markdown file.",
        pathname,
        pageType: "website",
        siteConfig: prodConfig,
      })
      expect(
        meta.some(
          (entry) =>
            "rel" in entry &&
            entry.rel === "alternate" &&
            "type" in entry &&
            entry.type === "text/markdown",
        ),
        `Unexpected markdown alternate link on ${pathname}`,
      ).toBe(false)
    }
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
        title: "shadcn-extended",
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
        "/components?theme=dark",
        "/docs",
      ],
      {
        siteUrl: "https://shadcn-extended.dev/",
        lastmodByRoute: new Map([
          ["/", "2026-12-08T01:00:00Z"],
          ["/docs/components/navbar", "2026-12-07T12:00:00Z"],
        ]),
      },
    )

    expect(xml).toContain('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"')
    expect(xml).toContain("<loc>https://shadcn-extended.dev/</loc>")
    expect(xml).toContain("<lastmod>2026-12-08T01:00:00Z</lastmod>")
    expect(xml).toContain("<loc>https://shadcn-extended.dev/components</loc>")
    expect(xml).toContain("<loc>https://shadcn-extended.dev/docs</loc>")
    expect(xml).toContain(
      "<loc>https://shadcn-extended.dev/docs/components/navbar</loc>",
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
      siteUrl: "https://shadcn-extended.dev",
      cwd: "/repo",
      execGit: shallowExec,
    })
    expect(shallowXml).not.toContain("<lastmod>")
  })

  it("strips inherited GIT_* environment variables when executing git in resolveGitLastmodMap", () => {
    const tempRepo = makeTempDir("sitemap-git-env-")
    const trackedPath = "apps/docs/src/lib/seo/sitemap-robots.ts"
    const fullTrackedPath = path.join(tempRepo, trackedPath)
    fs.mkdirSync(path.dirname(fullTrackedPath), { recursive: true })
    fs.writeFileSync(fullTrackedPath, "export {}\n", "utf8")

    const fixtureEnv = stripGitRepoEnv(process.env)
    const runFixtureGit = (args: readonly string[]): void => {
      execFileSync("git", [...args], {
        cwd: tempRepo,
        env: {
          ...fixtureEnv,
          GIT_AUTHOR_DATE: "2026-12-10T12:00:00Z",
          GIT_COMMITTER_DATE: "2026-12-10T12:00:00Z",
        },
        stdio: "ignore",
      })
    }
    runFixtureGit(["init", "-q"])
    runFixtureGit(["add", trackedPath])
    runFixtureGit([
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "-q",
      "-m",
      "init",
    ])

    const previousGitDir = process.env.GIT_DIR
    const previousWorkTree = process.env.GIT_WORK_TREE
    process.env.GIT_DIR = "/nonexistent"
    process.env.GIT_WORK_TREE = "/nonexistent"
    try {
      const dates = resolveGitLastmodMap({ cwd: tempRepo })
      expect(dates.size).toBeGreaterThan(0)
      expect(dates.has("apps/docs/src/lib/seo/sitemap-robots.ts")).toBe(true)
      expect(Date.parse(dates.get(trackedPath) ?? "")).toBe(
        Date.parse("2026-12-10T12:00:00Z"),
      )
    } finally {
      if (previousGitDir === undefined) {
        delete process.env.GIT_DIR
      } else {
        process.env.GIT_DIR = previousGitDir
      }
      if (previousWorkTree === undefined) {
        delete process.env.GIT_WORK_TREE
      } else {
        process.env.GIT_WORK_TREE = previousWorkTree
      }
    }
  })

  it.each([
    "codegen/declarations.ts",
    "codegen/content.ts",
    "menus-nav/reading-chapters.tsx",
    "menus-nav/reading-navbar.tsx",
  ])(
    "dates Studio from %s, all playgrounds from OptionGroup, and only keyboard-simulating playgrounds from useSimulatedVirtualKeyboard",
    (file) => {
      const siteUrl = "https://shadcn-extended.dev"
      const optionDate = "2026-12-10T00:00:00Z"
      const studioDate = "2026-12-11T00:00:00Z"
      const keyboardDate = "2026-12-11T12:00:00Z"
      const workbenches = [
        "navbar",
        "time-pickers",
        "faceted-filter",
        "resolution-cascade",
      ]
      const xml = buildSitemapXml(
        ["adaptive", ...workbenches].map((slug) => `/playgrounds/${slug}`),
        {
          siteUrl,
          cwd: "/repo",
          execGit: ([command]) =>
            command === "rev-parse"
              ? "false"
              : [
                  "COMMIT:2026-12-12T00:00:00Z",
                  "apps/docs/src/playgrounds/adaptive-builder/experimental-session-portal.ts",
                  "COMMIT:" + keyboardDate,
                  "apps/docs/src/playgrounds/use-simulated-virtual-keyboard.ts",
                  "COMMIT:" + studioDate,
                  "apps/docs/src/playgrounds/adaptive-builder/" + file,
                  "COMMIT:" + optionDate,
                  "apps/docs/src/playgrounds/option-group.tsx",
                ].join("\n"),
        },
      )
      expect(xml).toContain(
        `<loc>${siteUrl}/playgrounds/adaptive</loc>\n    <lastmod>${studioDate}</lastmod>`,
      )
      for (const slug of ["navbar", "time-pickers"]) {
        expect(xml).toContain(
          `<loc>${siteUrl}/playgrounds/${slug}</loc>\n    <lastmod>${keyboardDate}</lastmod>`,
        )
      }
      for (const slug of ["faceted-filter", "resolution-cascade"]) {
        expect(xml).toContain(
          `<loc>${siteUrl}/playgrounds/${slug}</loc>\n    <lastmod>${optionDate}</lastmod>`,
        )
      }

      const optionOnlyXml = buildSitemapXml(
        ["adaptive", ...workbenches].map((slug) => `/playgrounds/${slug}`),
        {
          siteUrl,
          cwd: "/repo",
          execGit: ([command]) =>
            command === "rev-parse"
              ? "false"
              : [
                  "COMMIT:" + optionDate,
                  "apps/docs/src/playgrounds/option-group.tsx",
                ].join("\n"),
        },
      )
      for (const slug of ["adaptive", ...workbenches]) {
        expect(optionOnlyXml).toContain(
          `<loc>${siteUrl}/playgrounds/${slug}</loc>\n    <lastmod>${optionDate}</lastmod>`,
        )
      }
    },
  )

  it("picks the latest <lastmod> across all candidate source paths for each page", () => {
    const multiCandidateExec = vi.fn((args: readonly string[]) => {
      if (args[0] === "rev-parse") {
        return "false\n"
      }
      if (args[0] === "log") {
        return [
          "COMMIT:2026-12-09T09:00:00+01:00",
          "apps/docs/src/lib/catalog/playgrounds.ts",
          "",
          "COMMIT:2026-12-08T18:00:00+01:00",
          "apps/docs/src/lib/catalog/recipes.ts",
          "",
          "COMMIT:2026-12-08T12:00:00+01:00",
          "apps/docs/src/routes/playgrounds.index.tsx",
          "apps/docs/src/routes/recipes.index.tsx",
        ].join("\n")
      }
      return ""
    })

    const xml = buildSitemapXml(["/playgrounds", "/recipes"], {
      siteUrl: "https://shadcn-extended.dev",
      cwd: "/repo",
      execGit: multiCandidateExec,
    })

    expect(multiCandidateExec).toHaveBeenCalledTimes(2)
    expect(xml).toContain(
      "<loc>https://shadcn-extended.dev/playgrounds</loc>\n    <lastmod>2026-12-09T09:00:00+01:00</lastmod>",
    )
    expect(xml).toContain(
      "<loc>https://shadcn-extended.dev/recipes</loc>\n    <lastmod>2026-12-08T18:00:00+01:00</lastmod>",
    )
  })

  it("emits Allow + Sitemap in /robots.txt only when indexable, and Disallow: / otherwise", () => {
    expect(
      buildRobotsTxt({
        siteEnv: "production",
        siteUrl: "https://shadcn-extended.dev",
      }),
    ).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://shadcn-extended.dev/sitemap.xml\n",
    )

    expect(
      buildRobotsTxt({
        siteEnv: "production",
        siteUrl: "https://pr-77-shadcn-extended-docs.team.workers.dev",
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
        siteUrl: "https://shadcn-extended.dev",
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
    const result = await seoArtifacts.emitStatic({
      buildDirectory: buildDir,
      siteConfig: {
        siteEnv: "production",
        siteUrl: "https://shadcn-extended.dev",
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
    expect(sitemap).toContain("<loc>https://shadcn-extended.dev/</loc>")
    expect(sitemap).toContain(
      "<loc>https://shadcn-extended.dev/docs/components/navbar</loc>",
    )
    expect(sitemap).not.toContain("/preview/")
    expect(sitemap).not.toContain("/404")

    const robots = fs.readFileSync(path.join(clientDir, "robots.txt"), "utf8")
    expect(robots).toBe(
      "User-agent: *\nAllow: /\n\nSitemap: https://shadcn-extended.dev/sitemap.xml\n",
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
      const { req, res, getResult } = createMockHttp(url)
      const next = vi.fn()
      await handleDevSeoRequest(req, res, next, { siteConfig, ogGenerator })
      return { ...getResult(), nextCalled: next.mock.calls.length > 0 }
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
    expect(sitemapBody).not.toContain("/families")
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/docs/quick-start/vite</loc>",
    )
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/docs/learn/date-and-time</loc>",
    )
    expect(sitemapBody).toContain(
      "<loc>http://localhost:5173/docs/reference/hooks</loc>",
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

    for (const imagePath of ["/og/components.png", "/og/playgrounds.png"]) {
      const imageResponse = await invoke(imagePath)
      expect(imageResponse.ended).toBe(true)
      expect(imageResponse.statusCode).toBe(200)
      expect(imageResponse.headers.get("content-type")).toBe("image/png")
      const imageDimensions = readPngDimensions(
        imageResponse.body ?? new Uint8Array(),
      )
      expect(imageDimensions.signatureValid).toBe(true)
      expect(imageDimensions.width).toBe(OG_WIDTH)
      expect(imageDimensions.height).toBe(OG_HEIGHT)
    }

    const passThrough = await invoke("/docs/components/navbar")
    expect(passThrough.nextCalled).toBe(true)
    expect(passThrough.ended).toBe(false)
  })
})
