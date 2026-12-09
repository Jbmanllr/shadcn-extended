import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { auditStaticBuild } from "../../scripts/audit-static-build.mjs"

const tempDirs: string[] = []

function makeTempDir(prefix = "docs-audit-test-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
})

function buildMinimalValidPng(
  width = 1200,
  height = 630,
  extraBytes = 0,
): Uint8Array {
  const header = new Uint8Array(24 + extraBytes)
  // PNG signature
  header.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  // IHDR chunk length = 13
  const view = new DataView(header.buffer)
  view.setUint32(8, 13, false)
  header.set([0x49, 0x48, 0x44, 0x52], 12) // "IHDR"
  view.setUint32(16, width, false)
  view.setUint32(20, height, false)
  return header
}

const VALID_HEADERS = `/assets/*
  Cache-Control: public, max-age=31536000, immutable

/r/*
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  Content-Type: application/json; charset=utf-8
  Cache-Control: public, max-age=300, stale-while-revalidate=86400

/r/registry.json
  ! Cache-Control
  Cache-Control: public, max-age=60, stale-while-revalidate=3600

/registry.json
  Access-Control-Allow-Origin: *
  Access-Control-Allow-Methods: GET, HEAD, OPTIONS
  Content-Type: application/json; charset=utf-8
  Cache-Control: public, max-age=60, stale-while-revalidate=3600

/llms.txt
  Access-Control-Allow-Origin: *
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=300, stale-while-revalidate=86400

/llms-full.txt
  Access-Control-Allow-Origin: *
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=300, stale-while-revalidate=86400

/docs/*.md
  Access-Control-Allow-Origin: *
  Content-Type: text/markdown; charset=utf-8
  Cache-Control: public, max-age=300, stale-while-revalidate=86400

/api/search.json
  Content-Type: application/json; charset=utf-8
  Cache-Control: public, max-age=300, stale-while-revalidate=86400

/og/*
  Content-Type: image/png
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

/sitemap.xml
  Content-Type: application/xml; charset=utf-8
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/robots.txt
  Content-Type: text/plain; charset=utf-8
  Cache-Control: public, max-age=3600, stale-while-revalidate=86400

/preview/*
  X-Robots-Tag: noindex, nofollow
  X-Frame-Options: SAMEORIGIN
  Content-Security-Policy: frame-ancestors 'self'
`

function buildHtmlDocument(options: {
  readonly title: string
  readonly robots: string
  readonly canonical?: string | undefined
  readonly ogImage?: string | undefined
  readonly markdownAlternate?: string | undefined
  readonly jsonLdTypes?: readonly string[] | undefined
  readonly htmlAttrs?: string | undefined
  readonly modulePreloads?: readonly string[] | undefined
  readonly scripts?: readonly string[] | undefined
}): string {
  const tags = [
    `<title>${options.title}</title>`,
    `<meta name="robots" content="${options.robots}">`,
  ]
  if (options.canonical) {
    tags.push(`<link rel="canonical" href="${options.canonical}">`)
  }
  if (options.markdownAlternate) {
    tags.push(
      `<link rel="alternate" type="text/markdown" href="${options.markdownAlternate}">`,
    )
  }
  if (options.ogImage) {
    tags.push(`<meta property="og:image" content="${options.ogImage}">`)
    tags.push(`<meta property="og:image:width" content="1200">`)
    tags.push(`<meta property="og:image:height" content="630">`)
  }
  for (const href of options.modulePreloads ?? []) {
    tags.push(`<link rel="modulepreload" href="${href}">`)
  }
  for (const type of options.jsonLdTypes ?? []) {
    tags.push(
      `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": type })}</script>`,
    )
  }
  const bodyScripts = (options.scripts ?? [])
    .map((src) => `<script type="module" src="${src}"></script>`)
    .join("")
  const attrs = options.htmlAttrs ? ` ${options.htmlAttrs}` : ""
  return `<!doctype html><html lang="en"${attrs}><head>${tags.join("")}</head><body><main><h1>${options.title}</h1></main>${bodyScripts}</body></html>`
}

const ALL_FAMILY_SLUGS = [
  "overlays",
  "menus",
  "navigation",
  "layout",
  "pickers",
  "forms",
  "data-display",
  "feedback",
  "ai",
] as const

function createValidStaticClientFixture(
  siteUrl = "https://systheme.dev",
  siteEnv: "production" | "preview" | "development" = "production",
): string {
  const clientDir = makeTempDir("audit-client-")
  const isProd = siteEnv === "production" && !siteUrl.includes("localhost")
  const robotsContent = isProd ? "index, follow" : "noindex, nofollow"

  const write = (rel: string, content: string | Uint8Array) => {
    const abs = path.join(clientDir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content)
  }

  write("_headers", VALID_HEADERS)
  write(
    "robots.txt",
    isProd
      ? `User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`
      : "User-agent: *\nDisallow: /\n",
  )

  const registryJson = JSON.stringify({
    name: "systheme",
    homepage: siteUrl,
    items: [
      {
        name: "systheme-dialog",
        type: "registry:ui",
        registryDependencies: [
          "dialog",
          `${siteUrl}/r/responsive-overlay.json`,
        ],
      },
    ],
  })
  write("registry.json", registryJson)
  write("r/registry.json", registryJson)
  write(
    "r/systheme-dialog.json",
    JSON.stringify({
      name: "systheme-dialog",
      registryDependencies: [`${siteUrl}/r/responsive-overlay.json`],
    }),
  )

  write("api/search.json", JSON.stringify({ indexes: [] }))
  write(
    "llms.txt",
    [
      "# Systheme",
      "",
      "- [Systheme Dialog](/docs/components/systheme-dialog.md)",
      "",
      "## Domain Glossary & Architecture Decisions",
      "",
      "- [Glossary](https://github.com/Jbmanllr/systheme/blob/main/GLOSSARY.md)",
      "- [ADR-0017](https://github.com/Jbmanllr/systheme/blob/main/docs/adr/0017-systheme-modular-architecture-and-rebrand.md)",
      "",
    ].join("\n"),
  )
  write(
    "llms-full.txt",
    '# Systheme Dialog\n\n```tsx\n<ComponentPreview name="systheme-dialog-demo" />\n```\n',
  )
  write("docs.md", "# Documentation\n")
  write(
    "docs/components/systheme-dialog.md",
    "# Systheme Dialog\n\nUsage docs. See [repository](https://github.com/Jbmanllr/systheme/blob/main/README.md).\n",
  )

  const png = buildMinimalValidPng()
  write("og/index.png", png)
  write("og/components.png", png)
  write("og/families.png", png)
  for (const slug of ALL_FAMILY_SLUGS) {
    write(`og/families/${slug}.png`, png)
  }
  write("og/docs.png", png)
  write("og/docs/components/systheme-dialog.png", png)
  write("og/playgrounds.png", png)
  write("og/playgrounds/navbar.png", png)

  write(
    "index.html",
    buildHtmlDocument({
      title: "Systheme",
      robots: robotsContent,
      canonical: `${siteUrl}/`,
      ogImage: `${siteUrl}/og/index.png`,
      jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
    }),
  )
  write(
    "components/index.html",
    buildHtmlDocument({
      title: "Components",
      robots: robotsContent,
      canonical: `${siteUrl}/components`,
      ogImage: `${siteUrl}/og/components.png`,
      jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
    }),
  )
  write(
    "families/index.html",
    buildHtmlDocument({
      title: "Component Families",
      robots: robotsContent,
      canonical: `${siteUrl}/families`,
      ogImage: `${siteUrl}/og/families.png`,
      jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
    }),
  )
  for (const slug of ALL_FAMILY_SLUGS) {
    write(
      `families/${slug}/index.html`,
      buildHtmlDocument({
        title: `${slug} — Component Families`,
        robots: robotsContent,
        canonical: `${siteUrl}/families/${slug}`,
        ogImage: `${siteUrl}/og/families/${slug}.png`,
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
      }),
    )
  }
  write(
    "docs/index.html",
    buildHtmlDocument({
      title: "Documentation",
      robots: robotsContent,
      canonical: `${siteUrl}/docs`,
      markdownAlternate: `${siteUrl}/docs.md`,
      ogImage: `${siteUrl}/og/docs.png`,
      jsonLdTypes: ["TechArticle", "BreadcrumbList"],
    }),
  )
  write(
    "docs/components/systheme-dialog/index.html",
    buildHtmlDocument({
      title: "Systheme Dialog",
      robots: robotsContent,
      canonical: `${siteUrl}/docs/components/systheme-dialog`,
      markdownAlternate: `${siteUrl}/docs/components/systheme-dialog.md`,
      ogImage: `${siteUrl}/og/docs/components/systheme-dialog.png`,
      jsonLdTypes: ["TechArticle", "BreadcrumbList"],
    }),
  )
  write(
    "playgrounds/index.html",
    buildHtmlDocument({
      title: "Playgrounds",
      robots: robotsContent,
      canonical: `${siteUrl}/playgrounds`,
      ogImage: `${siteUrl}/og/playgrounds.png`,
      jsonLdTypes: ["WebApplication", "BreadcrumbList"],
    }),
  )
  write(
    "playgrounds/navbar/index.html",
    buildHtmlDocument({
      title: "Navbar Playground",
      robots: robotsContent,
      canonical: `${siteUrl}/playgrounds/navbar`,
      ogImage: `${siteUrl}/og/playgrounds/navbar.png`,
      jsonLdTypes: ["WebApplication", "BreadcrumbList"],
    }),
  )
  write(
    "preview/systheme-dialog-demo/index.html",
    buildHtmlDocument({
      title: "Systheme Dialog Preview",
      robots: "noindex, nofollow",
    }),
  )
  write(
    "404.html",
    buildHtmlDocument({
      title: "404 — Page not found",
      robots: "noindex, nofollow",
      htmlAttrs: 'data-static-404="true"',
    }),
  )

  const sitemapUrls = [
    `${siteUrl}/`,
    `${siteUrl}/components`,
    `${siteUrl}/families`,
    ...ALL_FAMILY_SLUGS.map((slug) => `${siteUrl}/families/${slug}`),
    `${siteUrl}/docs`,
    `${siteUrl}/docs/components/systheme-dialog`,
    `${siteUrl}/playgrounds`,
    `${siteUrl}/playgrounds/navbar`,
  ]
  write(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls
      .map((u) => `  <url>\n    <loc>${u}</loc>\n  </url>`)
      .join("\n")}\n</urlset>\n`,
  )

  return clientDir
}

describe("audit-static-build", () => {
  it("passes cleanly on a compliant static build/client fixture with legitimate LLM appendix repo links and normalizes SITE_URL query/hash/path to origin", () => {
    const clientDir = createValidStaticClientFixture()
    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev/docs?utm=1#top",
      },
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.stats.ogCount).toBe(16)
    expect(result.stats.sitemapUrls).toBe(16)
    expect(result.stats.familyRoutes).toBe(10)
  })

  it("rejects static builds missing any of the 10 required family routes", () => {
    const clientDir = createValidStaticClientFixture()
    fs.rmSync(path.join(clientDir, "families", "ai"), {
      recursive: true,
      force: true,
    })

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/families/ai") && e.includes("Missing"),
      ),
    ).toBe(true)
  })

  it("enforces CollectionPage + BreadcrumbList JSON-LD and zero .data sidecars for /families and /families/*", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(clientDir, "families", "index.html"),
      buildHtmlDocument({
        title: "Component Families",
        robots: "index, follow",
        canonical: "https://systheme.dev/families",
        ogImage: "https://systheme.dev/og/families.png",
        jsonLdTypes: ["WebSite"],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "families", "overlays", "index.html"),
      buildHtmlDocument({
        title: "Overlays",
        robots: "index, follow",
        canonical: "https://systheme.dev/families/overlays",
        ogImage: "https://systheme.dev/og/families/overlays.png",
        jsonLdTypes: ["CollectionPage"],
      }),
    )
    fs.writeFileSync(path.join(clientDir, "families.data"), "unexpected")
    fs.writeFileSync(
      path.join(clientDir, "families", "overlays.data"),
      "unexpected",
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/families") && e.includes("CollectionPage"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("/families/overlays") && e.includes("BreadcrumbList"),
      ),
    ).toBe(true)
    expect(result.errors.some((e) => e.includes("families.data"))).toBe(true)
    expect(
      result.errors.some((e) => e.includes("families/overlays.data")),
    ).toBe(true)
  })

  it("rejects .md.data / .png.data sidecars, leftover 404/ dir, and __spa-fallback.html", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(path.join(clientDir, "docs.md.data"), "sidecar")
    fs.writeFileSync(path.join(clientDir, "og", "index.png.data"), "sidecar")
    fs.mkdirSync(path.join(clientDir, "404"), { recursive: true })
    fs.writeFileSync(path.join(clientDir, "404", "index.html"), "stray")
    fs.writeFileSync(path.join(clientDir, "__spa-fallback.html"), "spa")

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(result.errors.some((e) => e.includes("docs.md.data"))).toBe(true)
    expect(result.errors.some((e) => e.includes("index.png.data"))).toBe(true)
    expect(result.errors.some((e) => e.includes("404/"))).toBe(true)
    expect(result.errors.some((e) => e.includes("__spa-fallback.html"))).toBe(
      true,
    )
  })

  it("rejects /registry.json mismatch and both legacy and new GitHub raw prefixes unconditionally in hosted JSON", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(clientDir, "registry.json"),
      JSON.stringify({
        name: "systheme",
        homepage: "https://github.com/Jbmanllr/systheme/tree/main",
        items: [],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "r", "systheme-dialog.json"),
      JSON.stringify({
        name: "systheme-dialog",
        registryDependencies: [
          "Jbmanllr/shadcn-extended/responsive-overlay",
          "Jbmanllr/systheme/responsive-engine",
        ],
      }),
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(result.errors.some((e) => e.includes("byte-identical"))).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("/registry.json") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/r/systheme-dialog.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/r/systheme-dialog.json") &&
          e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
  })

  it("rejects legacy GitHub prefix unconditionally and non-link new CLI leaks in hosted Markdown and LLM outputs while allowing github.com repo links", () => {
    const clientDir = createValidStaticClientFixture()
    fs.appendFileSync(
      path.join(clientDir, "llms.txt"),
      "\n- Legacy link: https://github.com/Jbmanllr/shadcn-extended/blob/main/GLOSSARY.md\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "llms-full.txt"),
      "\n```bash\npnpm dlx shadcn@latest add Jbmanllr/systheme/systheme-dialog\n```\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "docs.md"),
      "\nLegacy: Jbmanllr/shadcn-extended/responsive-dialog\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "docs", "components", "systheme-dialog.md"),
      "\nCLI leak: pnpm dlx shadcn@latest add Jbmanllr/systheme/systheme-dialog-demo\n",
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/llms.txt") && e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("/llms.txt") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/llms-full.txt") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/docs.md") && e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(result.errors.filter((e) => e.includes("/docs.md")).length).toBe(1)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/docs/components/systheme-dialog.md") &&
          e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
  })

  it("audits /api/search.json for legacy GitHub prefixes and bare CLI leaks while allowing github.com repo links", () => {
    const validClientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(validClientDir, "api", "search.json"),
      JSON.stringify({
        indexes: [
          {
            id: "docs/systheme-dialog",
            content:
              "See https://github.com/Jbmanllr/systheme/blob/main/README.md for source.",
          },
        ],
      }),
    )

    const validResult = auditStaticBuild({
      clientDir: validClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(validResult.errors).toEqual([])
    expect(validResult.ok).toBe(true)

    const legacyLeakDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(legacyLeakDir, "api", "search.json"),
      JSON.stringify({
        indexes: [
          {
            id: "docs/legacy",
            content:
              "See https://github.com/Jbmanllr/systheme/blob/main/README.md and https://github.com/Jbmanllr/shadcn-extended/blob/main/GLOSSARY.md",
          },
        ],
      }),
    )

    const legacyLeakResult = auditStaticBuild({
      clientDir: legacyLeakDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(legacyLeakResult.ok).toBe(false)
    expect(
      legacyLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      legacyLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(false)

    const cliLeakDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(cliLeakDir, "api", "search.json"),
      JSON.stringify({
        indexes: [
          {
            id: "docs/cli-leak",
            content:
              "See https://github.com/Jbmanllr/systheme/blob/main/README.md or run pnpm dlx shadcn@latest add Jbmanllr/systheme/systheme-dialog",
          },
        ],
      }),
    )

    const cliLeakResult = auditStaticBuild({
      clientDir: cliLeakDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(cliLeakResult.ok).toBe(false)
    expect(
      cliLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      cliLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(false)
  })

  it("rejects unexpanded MDX tags outside fenced/inline code in .md and /llms-full.txt", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(clientDir, "docs", "components", "systheme-dialog.md"),
      '# Systheme Dialog\n\n<ComponentPreview name="systheme-dialog-demo" />\n',
    )
    fs.appendFileSync(
      path.join(clientDir, "llms-full.txt"),
      '\n<auto-type-table path="foo.ts" name="Bar" />\n',
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) =>
          e.includes("systheme-dialog.md") && e.includes("ComponentPreview"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("llms-full.txt") && e.includes("auto-type-table"),
      ),
    ).toBe(true)
  })

  it("rejects sitemap mismatch, oversized OG PNGs, preview canonical leaks, robots mismatch, and invalid _headers", () => {
    const clientDir = createValidStaticClientFixture()
    // Break sitemap parity
    fs.writeFileSync(
      path.join(clientDir, "sitemap.xml"),
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://systheme.dev/</loc></url></urlset>',
    )
    // Oversize OG image (> 100 KiB)
    fs.writeFileSync(
      path.join(clientDir, "og", "index.png"),
      buildMinimalValidPng(1200, 630, 110 * 1024),
    )
    // Preview canonical leak
    fs.writeFileSync(
      path.join(clientDir, "preview", "systheme-dialog-demo", "index.html"),
      buildHtmlDocument({
        title: "Preview",
        robots: "index, follow",
        canonical: "https://systheme.dev/preview/systheme-dialog-demo",
      }),
    )
    // Bad robots.txt
    fs.writeFileSync(
      path.join(clientDir, "robots.txt"),
      "User-agent: *\nDisallow: /\n",
    )
    // Missing ! Cache-Control in _headers
    fs.writeFileSync(
      path.join(clientDir, "_headers"),
      "/assets/*\n  Cache-Control: public\n",
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(result.errors.some((e) => e.includes("sitemap.xml"))).toBe(true)
    expect(result.errors.some((e) => e.includes("100 KiB"))).toBe(true)
    expect(
      result.errors.some((e) => e.includes("preview/systheme-dialog-demo")),
    ).toBe(true)
    expect(result.errors.some((e) => e.includes("robots.txt"))).toBe(true)
    expect(result.errors.some((e) => e.includes("_headers"))).toBe(true)
  })

  it("audits built assets/*.css for undeclared unfallback Tailwind theme-token var(--*) references while ignoring runtime vars", () => {
    const validClientDir = createValidStaticClientFixture()
    fs.mkdirSync(path.join(validClientDir, "assets"), { recursive: true })
    fs.writeFileSync(
      path.join(validClientDir, "assets", "app-valid.css"),
      [
        ":root { --radius-md: 0.5rem; --text-2xl: 1.5rem; --color-popover: #fff; }",
        "@property --spacing { syntax: '<length>'; inherits: true; initial-value: 0.25rem; }",
        "@supports (backdrop-filter: var(--tw)) { .x { width: var(--anchor-width); color: var(--shiki-dark); } }",
        ".chart-swatch { background-color: var(--color-bg); border-color: var(--color-border); }",
        ".btn { border-radius: min(var(--radius-md), 10px); font-size: calc(var(--text-2xl) * 1); background: var(--drawer-bleed-background, var(--color-popover)); padding: calc(var(--spacing) * 2); font-family: var(--font-unknown, sans-serif); }",
      ].join("\n"),
    )

    const validResult = auditStaticBuild({
      clientDir: validClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(validResult.ok, validResult.errors.join("\n")).toBe(true)

    const brokenClientDir = createValidStaticClientFixture()
    fs.mkdirSync(path.join(brokenClientDir, "assets"), { recursive: true })
    fs.writeFileSync(
      path.join(brokenClientDir, "assets", "app-broken.css"),
      [
        ":root { --radius: 0.625rem; }",
        ".btn { border-radius: min(var(--radius-md), 10px); background: var(--drawer-bleed-background, var(--color-popover)); }",
        ".prose h1 { font-size: calc(var(--text-2xl) * var(--tw-prose-size)); }",
      ].join("\n"),
    )

    const brokenResult = auditStaticBuild({
      clientDir: brokenClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(brokenResult.ok).toBe(false)
    expect(brokenResult.errors.some((e) => e.includes("--radius-md"))).toBe(
      true,
    )
    expect(brokenResult.errors.some((e) => e.includes("--color-popover"))).toBe(
      true,
    )
    expect(brokenResult.errors.some((e) => e.includes("--text-2xl"))).toBe(true)
    expect(brokenResult.errors.some((e) => e.includes("--tw-prose-size"))).toBe(
      false,
    )
  })

  it("enforces lazy chunk isolation so /, /components, and /families never eagerly load recharts or shiki", () => {
    const validClientDir = createValidStaticClientFixture()
    const validAssets = path.join(validClientDir, "assets")
    fs.mkdirSync(validAssets, { recursive: true })
    fs.writeFileSync(
      path.join(validAssets, "entry-111.js"),
      'import { helper } from "./shared-222.js"; export const lazyAi = () => import("./ai-999.js"); helper();',
    )
    fs.writeFileSync(
      path.join(validAssets, "shared-222.js"),
      'export function helper() { return "clean"; }',
    )
    fs.writeFileSync(
      path.join(validAssets, "data-display-888.js"),
      'export const cls = "recharts-wrapper";',
    )
    fs.writeFileSync(
      path.join(validAssets, "ai-999.js"),
      "export function boot() { return createHighlighterCore({}); }",
    )
    for (const [rel, canonical, og, title, jsonLd] of [
      [
        "index.html",
        "https://systheme.dev/",
        "https://systheme.dev/og/index.png",
        "Systheme",
        ["WebSite", "SoftwareSourceCode"],
      ],
      [
        "components/index.html",
        "https://systheme.dev/components",
        "https://systheme.dev/og/components.png",
        "Components",
        ["CollectionPage", "BreadcrumbList"],
      ],
      [
        "families/index.html",
        "https://systheme.dev/families",
        "https://systheme.dev/og/families.png",
        "Component Families",
        ["CollectionPage", "BreadcrumbList"],
      ],
    ] as const) {
      fs.writeFileSync(
        path.join(validClientDir, rel),
        buildHtmlDocument({
          title,
          robots: "index, follow",
          canonical,
          ogImage: og,
          jsonLdTypes: jsonLd,
          modulePreloads: ["/assets/shared-222.js"],
          scripts: ["/assets/entry-111.js"],
        }),
      )
    }

    const validResult = auditStaticBuild({
      clientDir: validClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(validResult.ok, validResult.errors.join("\n")).toBe(true)

    const brokenClientDir = createValidStaticClientFixture()
    const brokenAssets = path.join(brokenClientDir, "assets")
    fs.mkdirSync(brokenAssets, { recursive: true })
    fs.writeFileSync(
      path.join(brokenAssets, "recharts-vendor.js"),
      'export const name = "recharts-surface";',
    )
    fs.writeFileSync(
      path.join(brokenAssets, "data-display-leak.js"),
      'export const cls = "recharts-wrapper";',
    )
    fs.writeFileSync(
      path.join(brokenAssets, "families-entry.js"),
      'import { hl } from "./shiki-transitive.js"; hl();',
    )
    fs.writeFileSync(
      path.join(brokenAssets, "shiki-transitive.js"),
      "export function hl() { return createJavaScriptRegexEngine({}); }",
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "index.html"),
      buildHtmlDocument({
        title: "Systheme",
        robots: "index, follow",
        canonical: "https://systheme.dev/",
        ogImage: "https://systheme.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        scripts: ["/assets/recharts-vendor.js"],
      }),
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "components", "index.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://systheme.dev/components",
        ogImage: "https://systheme.dev/og/components.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        modulePreloads: ["/assets/data-display-leak.js"],
      }),
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "families", "index.html"),
      buildHtmlDocument({
        title: "Component Families",
        robots: "index, follow",
        canonical: "https://systheme.dev/families",
        ogImage: "https://systheme.dev/og/families.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        scripts: ["/assets/families-entry.js"],
      }),
    )

    const brokenResult = auditStaticBuild({
      clientDir: brokenClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(brokenResult.ok).toBe(false)
    expect(
      brokenResult.errors.some(
        (e) => e.includes("Route / ") && e.includes("recharts"),
      ),
    ).toBe(true)
    expect(
      brokenResult.errors.some(
        (e) => e.includes("/components") && e.includes("recharts"),
      ),
    ).toBe(true)
    expect(
      brokenResult.errors.some(
        (e) => e.includes("/families") && e.includes("shiki"),
      ),
    ).toBe(true)
  })

  it("catches transitive recharts and shiki leaks across minified Rolldown ESM import/export syntax while ignoring dynamic import()", () => {
    const clientDir = createValidStaticClientFixture()
    const assetsDir = path.join(clientDir, "assets")
    fs.mkdirSync(assetsDir, { recursive: true })

    // Route /: minified named import -> minified namespace import -> recharts chunk
    fs.writeFileSync(
      path.join(assetsDir, "home-entry.js"),
      'import{a}from"./bridge-a.js";const lazy=()=>import("./ignored-lazy.js");console.log(a,lazy);',
    )
    fs.writeFileSync(
      path.join(assetsDir, "bridge-a.js"),
      'import*as r from"./charts-min.js";export const a=r;',
    )
    fs.writeFileSync(
      path.join(assetsDir, "charts-min.js"),
      'export const cls="recharts-wrapper";',
    )

    // Route /components: minified export*from -> minified export{a as b}from -> shiki chunk
    fs.writeFileSync(
      path.join(assetsDir, "components-entry.js"),
      'export*from"./bridge-b.js";',
    )
    fs.writeFileSync(
      path.join(assetsDir, "bridge-b.js"),
      'export{a as b}from"./shiki-min.js";',
    )
    fs.writeFileSync(
      path.join(assetsDir, "shiki-min.js"),
      "export function a(){return createHighlighterCore({});}",
    )

    // Route /families: minified side-effect import (no whitespace) -> recharts chunk
    fs.writeFileSync(
      path.join(assetsDir, "families-min.js"),
      'import"./side-effect-recharts.js";export const ok=1;',
    )
    fs.writeFileSync(
      path.join(assetsDir, "side-effect-recharts.js"),
      'globalThis.__x="recharts-cartesian-grid";',
    )

    // Unreachable dynamic-only chunk should not trigger false positives
    fs.writeFileSync(
      path.join(assetsDir, "ignored-lazy.js"),
      "export function x(){return ShikiError;}",
    )

    fs.writeFileSync(
      path.join(clientDir, "index.html"),
      buildHtmlDocument({
        title: "Systheme",
        robots: "index, follow",
        canonical: "https://systheme.dev/",
        ogImage: "https://systheme.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        scripts: ["/assets/home-entry.js"],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "components", "index.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://systheme.dev/components",
        ogImage: "https://systheme.dev/og/components.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        scripts: ["/assets/components-entry.js"],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "families", "index.html"),
      buildHtmlDocument({
        title: "Component Families",
        robots: "index, follow",
        canonical: "https://systheme.dev/families",
        ogImage: "https://systheme.dev/og/families.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        scripts: ["/assets/families-min.js"],
      }),
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://systheme.dev",
      },
    })
    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("Route / ") && e.includes("recharts"),
      ),
    ).toBe(true)
    expect(
      result.errors.some((e) => e.includes("Route / ") && e.includes("shiki")),
    ).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/components") && e.includes("shiki"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("/families") && e.includes("recharts"),
      ),
    ).toBe(true)
  })
})
