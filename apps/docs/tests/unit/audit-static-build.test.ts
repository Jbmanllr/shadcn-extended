import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { auditStaticBuild } from "../../scripts/audit-static-build.mjs"
import { recipeHref, recipes } from "../../src/lib/catalog/recipes"
import {
  buildHtmlDocument,
  buildRealValidPng,
  buildValidSearchIndexJson,
  createValidStaticClientFixture,
} from "./infra/audit-fixture-helpers"

describe("audit-static-build", () => {
  it("passes cleanly on a compliant static build/client fixture with legitimate LLM appendix repo links and normalizes SITE_URL query/hash/path to origin", () => {
    const clientDir = createValidStaticClientFixture()
    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev/docs?utm=1#top",
      },
    })

    expect(result.errors).toEqual([])
    expect(result.ok).toBe(true)
    expect(result.stats.ogCount).toBe(6)
    expect(result.stats.sitemapUrls).toBe(6)
  })

  it("requires nonempty loader data paired with the HTML of each recipe detail", () => {
    const clientDir = createValidStaticClientFixture()
    const siteUrl = "https://shadcn-extended.dev"
    const expectedRoutes = recipes.map(recipeHref)
    const audit = () =>
      auditStaticBuild({
        clientDir,
        expectedRoutes,
        env: { SITE_ENV: "production", SITE_URL: siteUrl },
      })
    fs.mkdirSync(path.join(clientDir, "og/recipes"))
    const png = buildRealValidPng()
    for (const route of expectedRoutes) {
      const file = path.join(clientDir, route)
      fs.mkdirSync(file, { recursive: true })
      fs.writeFileSync(file + ".data", "loader data")
      fs.writeFileSync(path.join(clientDir, "og", route + ".png"), png)
      fs.writeFileSync(
        path.join(file, "index.html"),
        buildHtmlDocument({
          title: route,
          robots: "index, follow",
          canonical: siteUrl + route,
          ogImage: siteUrl + "/og" + route + ".png",
          jsonLdTypes: ["TechArticle", "BreadcrumbList"],
        }),
      )
    }
    const sitemap = path.join(clientDir, "sitemap.xml")
    const urls = expectedRoutes
      .map((route) => `<url><loc>${siteUrl}${route}</loc></url>`)
      .join("")
    fs.writeFileSync(
      sitemap,
      fs.readFileSync(sitemap, "utf8").replace("</urlset>", urls + "</urlset>"),
    )
    expect(audit().errors).toEqual([])

    fs.rmSync(path.join(clientDir, "recipes/edit-profile.data"))
    fs.writeFileSync(path.join(clientDir, "recipes/browse-site.data"), "")
    fs.rmSync(path.join(clientDir, "recipes/choose-time/index.html"))
    const result = audit()
    expect(result.ok).toBe(false)
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/Missing.*recipes\/edit-profile\.data/),
        expect.stringMatching(/Empty.*recipes\/browse-site\.data/),
        expect.stringMatching(/Missing required route \/recipes\/choose-time/),
      ]),
    )
  })

  it("rejects data for the recipe index, Markdown, previews, and unlisted recipes", () => {
    const clientDir = createValidStaticClientFixture()
    const files = [
      "recipes.data",
      "recipes/edit-profile.md.data",
      "recipes/edit-profile/index.data",
      "recipes/unknown.data",
      "preview/edit-profile.data",
    ]
    for (const file of files) {
      const dest = path.join(clientDir, file)
      fs.mkdirSync(path.dirname(dest), { recursive: true })
      fs.writeFileSync(dest, "unexpected")
    }
    const result = auditStaticBuild({
      clientDir,
      expectedRoutes: ["/recipes", "/recipes/edit-profile", "/recipes/unknown"],
      env: { SITE_ENV: "production", SITE_URL: "https://shadcn-extended.dev" },
    })
    for (const file of files) {
      expect(result.errors).toContain(
        `Unexpected .data sidecar emitted: ${file}`,
      )
    }
  })

  it("rejects static builds missing the catalog", () => {
    const clientDir = createValidStaticClientFixture()
    fs.rmSync(path.join(clientDir, "components"), {
      recursive: true,
      force: true,
    })

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/components") && e.includes("Missing"),
      ),
    ).toBe(true)
  })

  it("enforces CollectionPage + BreadcrumbList JSON-LD and zero .data sidecars for /components", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(clientDir, "components", "index.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/components",
        ogImage: "https://shadcn-extended.dev/og/components.png",
        jsonLdTypes: ["WebSite"],
      }),
    )
    fs.writeFileSync(path.join(clientDir, "components.data"), "unexpected")

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/components") && e.includes("CollectionPage"),
      ),
    ).toBe(true)
    expect(result.errors.some((e) => e.includes("components.data"))).toBe(true)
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
        SITE_URL: "https://shadcn-extended.dev",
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
        name: "shadcn-extended",
        homepage: "https://github.com/Jbmanllr/shadcn-extended/tree/main",
        items: [],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "r", "adaptive-dialog.json"),
      JSON.stringify({
        name: "adaptive-dialog",
        registryDependencies: [
          "Jbmanllr/systheme/responsive-overlay",
          "Jbmanllr/shadcn-extended/responsive-engine",
        ],
      }),
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(result.errors.some((e) => e.includes("byte-identical"))).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/registry.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/r/adaptive-dialog.json") &&
          e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/r/adaptive-dialog.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
  })

  it("rejects legacy GitHub prefix unconditionally and non-link new CLI leaks in hosted Markdown and LLM outputs while allowing github.com repo links", () => {
    const clientDir = createValidStaticClientFixture()
    fs.appendFileSync(
      path.join(clientDir, "llms.txt"),
      "\n- Legacy link: https://github.com/Jbmanllr/systheme/blob/main/GLOSSARY.md\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "llms-full.txt"),
      "\n```bash\npnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/adaptive-dialog\n```\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "docs.md"),
      "\nLegacy: Jbmanllr/systheme/responsive-dialog\n",
    )
    fs.appendFileSync(
      path.join(clientDir, "docs", "components", "adaptive-dialog.md"),
      "\nCLI leak: pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/adaptive-dialog-demo\n",
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("/llms.txt") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/llms.txt") && e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(false)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/llms-full.txt") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("/docs.md") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(result.errors.filter((e) => e.includes("/docs.md")).length).toBe(1)
    expect(
      result.errors.some(
        (e) =>
          e.includes("/docs/components/adaptive-dialog.md") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
  })

  it("audits /api/search.json for legacy GitHub prefixes and bare CLI leaks while allowing github.com repo links", () => {
    const validClientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(validClientDir, "api", "search.json"),
      buildValidSearchIndexJson([
        {
          id: "docs/adaptive-dialog",
          url: "/docs/components/adaptive-dialog",
          content:
            "See https://github.com/Jbmanllr/shadcn-extended/blob/main/README.md for source.",
        },
      ]),
    )

    const validResult = auditStaticBuild({
      clientDir: validClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })
    expect(validResult.errors).toEqual([])
    expect(validResult.ok).toBe(true)

    const legacyLeakDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(legacyLeakDir, "api", "search.json"),
      buildValidSearchIndexJson([
        {
          id: "docs/legacy",
          url: "/docs/legacy",
          content:
            "See https://github.com/Jbmanllr/shadcn-extended/blob/main/README.md and https://github.com/Jbmanllr/systheme/blob/main/GLOSSARY.md",
        },
      ]),
    )

    const legacyLeakResult = auditStaticBuild({
      clientDir: legacyLeakDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })
    expect(legacyLeakResult.ok).toBe(false)
    expect(
      legacyLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(true)
    expect(
      legacyLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(false)

    const cliLeakDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(cliLeakDir, "api", "search.json"),
      buildValidSearchIndexJson([
        {
          id: "docs/cli-leak",
          url: "/docs/cli-leak",
          content:
            "See https://github.com/Jbmanllr/shadcn-extended/blob/main/README.md or run pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/adaptive-dialog",
        },
      ]),
    )

    const cliLeakResult = auditStaticBuild({
      clientDir: cliLeakDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })
    expect(cliLeakResult.ok).toBe(false)
    expect(
      cliLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") &&
          e.includes("Jbmanllr/shadcn-extended/"),
      ),
    ).toBe(true)
    expect(
      cliLeakResult.errors.some(
        (e) =>
          e.includes("/api/search.json") && e.includes("Jbmanllr/systheme/"),
      ),
    ).toBe(false)
  })

  it("blocks stale systheme-* component slug leaks across markdown, HTML, search, sitemap, and registry artifacts", () => {
    const clientDir = createValidStaticClientFixture()
    const legacyDialogSlug = ["systheme", "dialog"].join("-")
    const legacyCommandSlug = ["systheme", "command"].join("-")
    fs.appendFileSync(
      path.join(clientDir, "llms.txt"),
      `\n- Legacy link: /docs/components/${legacyDialogSlug}\n`,
    )
    fs.appendFileSync(
      path.join(clientDir, "docs", "components", "adaptive-dialog.md"),
      `\nInstall \`${legacyCommandSlug}\`.\n`,
    )
    const searchPath = path.join(clientDir, "api", "search.json")
    fs.writeFileSync(
      searchPath,
      fs
        .readFileSync(searchPath, "utf8")
        .replace("adaptive-dialog", legacyDialogSlug),
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) => e.includes("llms.txt") && e.includes(legacyDialogSlug),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) =>
          e.includes("adaptive-dialog.md") && e.includes(legacyCommandSlug),
      ),
    ).toBe(true)
    expect(
      result.errors.some(
        (e) => e.includes("api/search.json") && e.includes(legacyDialogSlug),
      ),
    ).toBe(true)
  })

  it("rejects unexpanded MDX tags outside fenced/inline code in .md and /llms-full.txt", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(clientDir, "docs", "components", "adaptive-dialog.md"),
      '# Adaptive Dialog\n\n<ComponentPreview name="adaptive-dialog-demo" />\n',
    )
    fs.appendFileSync(
      path.join(clientDir, "llms-full.txt"),
      '\n<auto-type-table path="foo.ts" name="Bar" />\n',
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(
      result.errors.some(
        (e) =>
          e.includes("adaptive-dialog.md") && e.includes("ComponentPreview"),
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
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://shadcn-extended.dev/</loc></url></urlset>',
    )
    // Oversize OG image (> 100 KiB)
    fs.writeFileSync(
      path.join(clientDir, "og", "index.png"),
      buildRealValidPng(1200, 630, 110 * 1024),
    )
    // Preview canonical leak
    fs.writeFileSync(
      path.join(clientDir, "preview", "adaptive-dialog-demo", "index.html"),
      buildHtmlDocument({
        title: "Preview",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/preview/adaptive-dialog-demo",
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
        SITE_URL: "https://shadcn-extended.dev",
      },
    })

    expect(result.ok).toBe(false)
    expect(result.errors.some((e) => e.includes("sitemap.xml"))).toBe(true)
    expect(result.errors.some((e) => e.includes("100 KiB"))).toBe(true)
    expect(
      result.errors.some((e) => e.includes("preview/adaptive-dialog-demo")),
    ).toBe(true)
    expect(result.errors.some((e) => e.includes("robots.txt"))).toBe(true)
    expect(result.errors.some((e) => e.includes("_headers"))).toBe(true)
  })

  it("keeps quoted comment markers and example text out of CSS token analysis", () => {
    const clientDir = createValidStaticClientFixture()
    const assets = path.join(clientDir, "assets")
    fs.mkdirSync(assets, { recursive: true })
    fs.writeFileSync(
      path.join(assets, "literals.css"),
      [
        '.example::before { content: "var(--color-example) /*"; }',
        ".example { color: var(--color-missing); }",
        ".example::after { content: '*/'; }",
        "/* .comment { color: var(--color-in-comment); } */",
        '.label { content: "var(--color-literal)"; }',
      ].join("\n"),
    )
    const result = auditStaticBuild({
      clientDir,
      env: { SITE_ENV: "production", SITE_URL: "https://shadcn-extended.dev" },
    })
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]).toContain("--color-missing")
    expect(result.errors[0]).not.toMatch(/--color-(example|literal|in-comment)/)
  })

  it.each([
    [String.raw`.x\{ { --color-local: red; }`, "--color-local"],
    [String.raw`:root { --color-a\+b: red; }`, "--color-a_b"],
  ])("keeps %s distinct from the missing theme token %s", (rule, token) => {
    const clientDir = createValidStaticClientFixture()
    const assets = path.join(clientDir, "assets")
    fs.mkdirSync(assets, { recursive: true })
    fs.writeFileSync(
      path.join(assets, "escaped.css"),
      `${rule} .outside { color: var(${token}); }`,
    )
    const result = auditStaticBuild({
      clientDir,
      env: { SITE_ENV: "production", SITE_URL: "https://shadcn-extended.dev" },
    })
    expect(result.errors).toEqual([expect.stringContaining(token)])
  })

  it("audits built assets/*.css for undeclared unfallback Tailwind theme-token var(--*) references while ignoring runtime vars", () => {
    const validClientDir = createValidStaticClientFixture()
    fs.mkdirSync(path.join(validClientDir, "assets"), { recursive: true })
    fs.writeFileSync(
      path.join(validClientDir, "assets", "app-valid.css"),
      [
        ":root { --radius-md: 0.5rem; --text-2xl: 1.5rem; --color-popover: #fff; }",
        ':root/**/[data-theme="dark"] { --color-ink: black; }',
        String.raw`.foo\',:root { --color-paper: white; }`,
        ".label { color: var(--color-ink); background: var(--color-paper); }",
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
        SITE_URL: "https://shadcn-extended.dev",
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
        SITE_URL: "https://shadcn-extended.dev",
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

  it("enforces lazy chunk isolation so /, /components, and /playgrounds never eagerly load recharts or shiki", () => {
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
        "https://shadcn-extended.dev/",
        "https://shadcn-extended.dev/og/index.png",
        "shadcn-extended",
        ["WebSite", "SoftwareSourceCode"],
      ],
      [
        "components/index.html",
        "https://shadcn-extended.dev/components",
        "https://shadcn-extended.dev/og/components.png",
        "Components",
        ["CollectionPage", "BreadcrumbList"],
      ],
      [
        "playgrounds/index.html",
        "https://shadcn-extended.dev/playgrounds",
        "https://shadcn-extended.dev/og/playgrounds.png",
        "Playgrounds",
        ["WebApplication", "BreadcrumbList"],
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
        SITE_URL: "https://shadcn-extended.dev",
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
      path.join(brokenAssets, "playgrounds-entry.js"),
      'import { hl } from "./shiki-transitive.js"; hl();',
    )
    fs.writeFileSync(
      path.join(brokenAssets, "shiki-transitive.js"),
      "export function hl() { return createJavaScriptRegexEngine({}); }",
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "index.html"),
      buildHtmlDocument({
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        scripts: ["/assets/recharts-vendor.js"],
      }),
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "components", "index.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/components",
        ogImage: "https://shadcn-extended.dev/og/components.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        modulePreloads: ["/assets/data-display-leak.js"],
      }),
    )
    fs.writeFileSync(
      path.join(brokenClientDir, "playgrounds", "index.html"),
      buildHtmlDocument({
        title: "Playgrounds",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/playgrounds",
        ogImage: "https://shadcn-extended.dev/og/playgrounds.png",
        jsonLdTypes: ["WebApplication", "BreadcrumbList"],
        scripts: ["/assets/playgrounds-entry.js"],
      }),
    )

    const brokenResult = auditStaticBuild({
      clientDir: brokenClientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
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
        (e) => e.includes("/playgrounds") && e.includes("shiki"),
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

    // Route /playgrounds: minified side-effect import (no whitespace) -> recharts chunk
    fs.writeFileSync(
      path.join(assetsDir, "playgrounds-min.js"),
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
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        scripts: ["/assets/home-entry.js"],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "components", "index.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/components",
        ogImage: "https://shadcn-extended.dev/og/components.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        scripts: ["/assets/components-entry.js"],
      }),
    )
    fs.writeFileSync(
      path.join(clientDir, "playgrounds", "index.html"),
      buildHtmlDocument({
        title: "Playgrounds",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/playgrounds",
        ogImage: "https://shadcn-extended.dev/og/playgrounds.png",
        jsonLdTypes: ["WebApplication", "BreadcrumbList"],
        scripts: ["/assets/playgrounds-min.js"],
      }),
    )

    const result = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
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
        (e) => e.includes("/playgrounds") && e.includes("recharts"),
      ),
    ).toBe(true)
  })

  it("accepts zero-file registry:style JSON payloads with non-empty css and rejects empty css or non-empty files", () => {
    const clientDir = createValidStaticClientFixture()
    const registryJsonPath = path.join(clientDir, "registry.json")
    const rRegistryJsonPath = path.join(clientDir, "r", "registry.json")
    const registry = JSON.parse(fs.readFileSync(registryJsonPath, "utf8")) as {
      items: Array<Record<string, unknown>>
    }

    const styleItem = {
      name: "adaptive-overlay-css",
      type: "registry:style",
      css: {
        "[data-adaptive-swapped][data-open]": { animation: "none" },
      },
    }
    registry.items.push(styleItem)
    const serialized = `${JSON.stringify(registry, null, 2)}\n`
    fs.writeFileSync(registryJsonPath, serialized)
    fs.writeFileSync(rRegistryJsonPath, serialized)
    fs.writeFileSync(
      path.join(clientDir, "r", "adaptive-overlay-css.json"),
      JSON.stringify(styleItem),
    )

    const passResult = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })
    expect(passResult.errors).toEqual([])
    expect(passResult.ok).toBe(true)

    // Invalid: registry:style with non-empty files and empty css
    fs.writeFileSync(
      path.join(clientDir, "r", "adaptive-overlay-css.json"),
      JSON.stringify({
        name: "adaptive-overlay-css",
        type: "registry:style",
        files: [{ path: "registry/shadcn/foo.tsx", type: "registry:ui" }],
        css: {},
      }),
    )
    const failResult = auditStaticBuild({
      clientDir,
      env: {
        SITE_ENV: "production",
        SITE_URL: "https://shadcn-extended.dev",
      },
    })
    expect(failResult.ok).toBe(false)
    expect(
      failResult.errors.some((e) => e.includes('must not declare "files"')),
    ).toBe(true)
    expect(
      failResult.errors.some((e) => e.includes('non-empty "css" object')),
    ).toBe(true)
  })
})
