import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import zlib from "node:zlib"

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length, false)
  for (let i = 0; i < 4; i += 1) {
    chunk[4 + i] = type.charCodeAt(i)
  }
  chunk.set(data, 8)
  view.setUint32(
    8 + data.length,
    crc32(chunk.subarray(4, 8 + data.length)),
    false,
  )
  return chunk
}

export function buildRealValidPng(
  width = 1200,
  height = 630,
  extraBytes = 0,
): Uint8Array {
  const signature = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ])

  const ihdrData = new Uint8Array(13)
  const ihdrView = new DataView(ihdrData.buffer)
  ihdrView.setUint32(0, width, false)
  ihdrView.setUint32(4, height, false)
  ihdrData[8] = 1 // bit depth = 1
  ihdrData[9] = 0 // grayscale
  ihdrData[10] = 0 // compression
  ihdrData[11] = 0 // filter
  ihdrData[12] = 0 // interlace
  const ihdrChunk = makePngChunk("IHDR", ihdrData)

  // 1-bit grayscale scanlines: 1 filter byte + ceil(width / 8) zero bytes per row.
  const rowBytes = 1 + Math.ceil(width / 8)
  const rawImage = new Uint8Array(rowBytes * height)
  const compressed = zlib.deflateSync(rawImage)
  const idatChunk = makePngChunk("IDAT", new Uint8Array(compressed))

  const chunks: Uint8Array[] = [signature, ihdrChunk, idatChunk]
  if (extraBytes > 0) {
    const padData = new Uint8Array(extraBytes)
    padData.fill(0x41)
    chunks.push(makePngChunk("tEXt", padData))
  }
  chunks.push(makePngChunk("IEND", new Uint8Array(0)))

  const totalLength = chunks.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(totalLength)
  let offset = 0
  for (const part of chunks) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export function buildValidSearchIndexJson(
  entries: ReadonlyArray<{
    readonly id: string
    readonly url: string
    readonly content: string
  }> = [
    {
      id: "docs/adaptive-dialog",
      url: "/docs/components/adaptive-dialog",
      content: "Adaptive Dialog adaptive overlay component.",
    },
  ],
): string {
  const docsMap: Record<
    string,
    {
      readonly id: string
      readonly page_id: string
      readonly type: string
      readonly url: string
      readonly content: string
      readonly tags: readonly string[]
    }
  > = {}
  entries.forEach((entry, idx) => {
    docsMap[String(idx + 1)] = {
      id: entry.id,
      page_id: entry.id,
      type: "page",
      url: entry.url,
      content: entry.content,
      tags: [],
    }
  })

  return JSON.stringify({
    type: "advanced",
    internalDocumentIDStore: { internalIdToId: {} },
    index: {
      indexes: {
        content: { node: {} },
      },
      searchableProperties: ["content"],
    },
    docs: {
      docs: docsMap,
      count: entries.length,
    },
    sorting: { enabled: false },
    pinning: { rules: [] },
    language: "english",
    store: { exclude: [], vectors: [] },
  })
}

export const VALID_HEADERS = `/assets/*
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

export const ALL_FAMILY_SLUGS = [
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

const DEFAULT_ANTI_FOUC_SCRIPT =
  '<script>(function(){var r=document.documentElement;r.setAttribute("data-style","nova");r.classList.add("style-nova");})();</script>'

export function buildHtmlDocument(options: {
  readonly title: string
  readonly robots: string
  readonly canonical?: string | undefined
  readonly ogImage?: string | undefined
  readonly markdownAlternate?: string | undefined
  readonly jsonLdTypes?: readonly string[] | undefined
  readonly htmlAttrs?: string | undefined
  readonly stylesheets?: readonly string[] | undefined
  readonly modulePreloads?: readonly string[] | undefined
  readonly scripts?: readonly string[] | undefined
  readonly antiFoucScriptTag?: string | null | undefined
  readonly antiFoucAfterStylesheets?: boolean | undefined
}): string {
  const tags = [`<title>${options.title}</title>`]
  const antiFouc =
    options.antiFoucScriptTag === null
      ? null
      : (options.antiFoucScriptTag ?? DEFAULT_ANTI_FOUC_SCRIPT)

  if (antiFouc && !options.antiFoucAfterStylesheets) {
    tags.push(antiFouc)
  }

  tags.push(`<meta name="robots" content="${options.robots}">`)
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
  for (const href of options.stylesheets ?? []) {
    tags.push(`<link rel="stylesheet" href="${href}">`)
  }
  if (antiFouc && options.antiFoucAfterStylesheets) {
    tags.push(antiFouc)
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

export function createValidStaticClientFixture(
  tempDirs: string[],
  siteUrl = "https://systheme.dev",
  siteEnv: "production" | "preview" | "development" = "production",
): string {
  const clientDir = fs.mkdtempSync(path.join(os.tmpdir(), "audit-client-"))
  tempDirs.push(clientDir)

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
        name: "adaptive-dialog",
        type: "registry:ui",
        registryDependencies: [
          "dialog",
          `${siteUrl}/r/responsive-overlay.json`,
        ],
      },
      {
        name: "responsive-overlay",
        type: "registry:ui",
        registryDependencies: ["drawer", "sheet"],
      },
    ],
  })
  write("registry.json", registryJson)
  write("r/registry.json", registryJson)
  write(
    "r/adaptive-dialog.json",
    JSON.stringify({
      name: "adaptive-dialog",
      type: "registry:ui",
      registryDependencies: ["dialog", `${siteUrl}/r/responsive-overlay.json`],
      files: [
        {
          path: "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
          type: "registry:ui",
          content: "export function AdaptiveDialog() { return null }\n",
        },
      ],
    }),
  )
  write(
    "r/responsive-overlay.json",
    JSON.stringify({
      name: "responsive-overlay",
      type: "registry:ui",
      registryDependencies: ["drawer", "sheet"],
      files: [
        {
          path: "registry/shadcn/ui/foundation/responsive-overlay.tsx",
          type: "registry:ui",
          content: "export function ResponsiveOverlay() { return null }\n",
        },
      ],
    }),
  )

  write("api/search.json", buildValidSearchIndexJson())
  write(
    "llms.txt",
    [
      "# Systheme",
      "",
      "- [Adaptive Dialog](/docs/components/adaptive-dialog.md)",
      "",
      "## Domain Glossary & Architecture Decisions",
      "",
      "- [Glossary](https://github.com/Jbmanllr/shadcn-extended/blob/main/GLOSSARY.md)",
      "- [ADR-0017](https://github.com/Jbmanllr/shadcn-extended/blob/main/docs/adr/0017-systheme-modular-architecture-and-rebrand.md)",
      "",
    ].join("\n"),
  )
  write(
    "llms-full.txt",
    '# Adaptive Dialog\n\n```tsx\n<ComponentPreview name="adaptive-dialog-demo" />\n```\n',
  )
  write("docs.md", "# Documentation\n")
  write(
    "docs/components/adaptive-dialog.md",
    "# Adaptive Dialog\n\nUsage docs. See [repository](https://github.com/Jbmanllr/shadcn-extended/blob/main/README.md).\n",
  )

  const png = buildRealValidPng()
  write("og/index.png", png)
  write("og/components.png", png)
  write("og/families.png", png)
  for (const slug of ALL_FAMILY_SLUGS) {
    write(`og/families/${slug}.png`, png)
  }
  write("og/docs.png", png)
  write("og/docs/components/adaptive-dialog.png", png)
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
    "docs/components/adaptive-dialog/index.html",
    buildHtmlDocument({
      title: "Adaptive Dialog",
      robots: robotsContent,
      canonical: `${siteUrl}/docs/components/adaptive-dialog`,
      markdownAlternate: `${siteUrl}/docs/components/adaptive-dialog.md`,
      ogImage: `${siteUrl}/og/docs/components/adaptive-dialog.png`,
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
    "preview/adaptive-dialog-demo/index.html",
    buildHtmlDocument({
      title: "Adaptive Dialog Preview",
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
    `${siteUrl}/docs/components/adaptive-dialog`,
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
