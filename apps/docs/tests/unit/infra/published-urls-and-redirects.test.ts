import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { deriveDefaultExpectedInventory } from "../../../scripts/lib/expected-routes.mjs"
import {
  checkPublishedUrlsGitBaseContinuity,
  diffPublishedUrls,
  extractAuthoredAnchorsByRoute,
  extractMdxHeadingAnchors,
  generatePublishedUrlsManifest,
  readPublishedUrlsManifest,
  serializePublishedUrlsManifest,
} from "../../../src/build/published-urls"
import {
  RECIPE_SECTIONS,
  recipeHref,
  recipes,
} from "../../../src/lib/catalog/recipes"
import {
  parseRedirectsFile,
  validateRedirects,
} from "../../../src/build/redirects-audit"
import {
  mdxFilePathToDocRoute,
  readHeadingAliases,
  rehypeHeadingAliases,
  validateHeadingAliases,
} from "../../../src/build/rehype-heading-aliases"
import { findDuplicateIds } from "./html-helpers"
import { makeTempDir } from "./temp-directory"

const DOCS_APP_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
)
const REPO_ROOT = path.resolve(DOCS_APP_DIR, "../..")

describe("Cloudflare _redirects parser & validator", () => {
  it("accepts comment-only files and valid permanent/temporary static and dynamic rules", () => {
    const content = [
      "# Permanent redirects for retired docs routes",
      "",
      "/docs/guides/old-guide /docs/learn/new-guide 301 # moved in Wave 3",
      "/docs/guides/old-section /docs/learn/new-guide#overview 308",
      "/docs/legacy-blog /docs/learn/new-guide 302",
      "/docs/external https://github.com/Jbmanllr/shadcn-extended 301",
      "/docs/old-prefix/* /docs/learn/:splat 301",
    ].join("\n")

    const parsed = parseRedirectsFile(content)
    expect(parsed.errors).toEqual([])
    expect(parsed.rules).toEqual([
      {
        from: "/docs/guides/old-guide",
        to: "/docs/learn/new-guide",
        targetRoute: "/docs/learn/new-guide",
        targetFragment: null,
        status: 301,
        isDynamic: false,
        isExternal: false,
        lineNumber: 3,
      },
      {
        from: "/docs/guides/old-section",
        to: "/docs/learn/new-guide#overview",
        targetRoute: "/docs/learn/new-guide",
        targetFragment: "overview",
        status: 308,
        isDynamic: false,
        isExternal: false,
        lineNumber: 4,
      },
      {
        from: "/docs/legacy-blog",
        to: "/docs/learn/new-guide",
        targetRoute: "/docs/learn/new-guide",
        targetFragment: null,
        status: 302,
        isDynamic: false,
        isExternal: false,
        lineNumber: 5,
      },
      {
        from: "/docs/external",
        to: "https://github.com/Jbmanllr/shadcn-extended",
        targetRoute: null,
        targetFragment: null,
        status: 301,
        isDynamic: false,
        isExternal: true,
        lineNumber: 6,
      },
      {
        from: "/docs/old-prefix/*",
        to: "/docs/learn/:splat",
        targetRoute: "/docs/learn/:splat",
        targetFragment: null,
        status: 301,
        isDynamic: true,
        isExternal: false,
        lineNumber: 7,
      },
    ])

    const validation = validateRedirects(content, [
      "/docs",
      "/docs/learn/new-guide",
    ])
    expect(validation.errors).toEqual([])
    expect(validation.ok).toBe(true)
  })

  it("rejects malformed syntax, invalid status codes, duplicate sources, self-redirects, redirect loops, dead targets, and shadowed live routes", () => {
    const content = [
      "/only-one-token",
      "/a /b 301 extra-token",
      "/bad-status /docs 200",
      "/bogus-status /docs 404",
      "https://example.com/abs /docs 301",
      "/query-from?a=1 /docs 301",
      "/hash-from#sec /docs 301",
      "/http-dest http://example.com/insecure 301",
      "/self /self 301",
      "/self-frag /self-frag#section 301",
      "/cycle-a /cycle-b 301",
      "/cycle-b /cycle-a 301",
      "/dead-target /docs/does-not-exist 301",
      "/dup /docs 301",
      "/dup /docs 308",
      "/docs /components 301",
      "/multi/*/* /docs 301",
      "/index-loop/* /index.html 301",
    ].join("\n")

    const validation = validateRedirects(content, ["/docs", "/components"])
    expect(validation.ok).toBe(false)
    expect(validation.errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/line 1.*2 or 3/),
        expect.stringMatching(/line 2.*2 or 3/),
        expect.stringMatching(/line 3.*status.*200/i),
        expect.stringMatching(/line 4.*status.*404/i),
        expect.stringMatching(/line 5.*relative/i),
        expect.stringMatching(/line 6.*query/i),
        expect.stringMatching(/line 7.*fragment/i),
        expect.stringMatching(/line 8.*https:\/\//i),
        expect.stringMatching(/line 9.*self-redirect/i),
        expect.stringMatching(/line 10.*self-redirect/i),
        expect.stringMatching(/loop.*\/cycle-a/i),
        expect.stringMatching(/line 13.*does-not-exist/i),
        expect.stringMatching(/line 15.*duplicate/i),
        expect.stringMatching(/line 16.*shadow|live published route/i),
        expect.stringMatching(/line 17.*wildcard/i),
        expect.stringMatching(/line 18.*infinite loop/i),
      ]),
    )
  })

  it("allows finite acyclic redirect chains terminating in a live published route and rejects broken chains", () => {
    const validChain = [
      "/docs/v1/old /docs/v2/mid 301",
      "/docs/v2/mid /docs/v3/live 301",
    ].join("\n")
    expect(validateRedirects(validChain, ["/docs/v3/live"]).errors).toEqual([])

    const brokenChain = [
      "/docs/v1/old /docs/v2/mid 301",
      "/docs/v2/mid /docs/v3/missing 301",
    ].join("\n")
    const broken = validateRedirects(brokenChain, ["/docs/v3/live"])
    expect(broken.ok).toBe(false)
    expect(broken.errors.some((e) => e.includes("/docs/v3/missing"))).toBe(true)
  })

  it("validates the committed apps/docs/public/_redirects file", () => {
    const redirectsPath = path.join(DOCS_APP_DIR, "public", "_redirects")
    expect(fs.existsSync(redirectsPath)).toBe(true)
    const content = fs.readFileSync(redirectsPath, "utf8")
    const parsed = parseRedirectsFile(content)
    expect(parsed.errors).toEqual([])
  })

  it("rejects protocol-relative //host open-redirect sources and destinations for both static and dynamic rules", () => {
    const content = [
      "/old/* //evil.example/:splat 301",
      "/old //docs/learn/styling 301",
      "//evil.example/old /docs 301",
      "//old/* /docs/:splat 301",
    ].join("\n")

    const parsed = parseRedirectsFile(content)
    expect(parsed.rules).toEqual([])
    expect(parsed.errors).toEqual([
      expect.stringMatching(/line 1.*protocol-relative/i),
      expect.stringMatching(/line 2.*protocol-relative/i),
      expect.stringMatching(/line 3.*protocol-relative/i),
      expect.stringMatching(/line 4.*protocol-relative/i),
    ])

    const validation = validateRedirects(content, [
      "/docs",
      "/docs/learn/styling",
    ])
    expect(validation.ok).toBe(false)
    expect(validation.errors).toHaveLength(4)
  })
})

describe("Heading aliases registry & rehype heading-alias plugin", () => {
  it("maps MDX file paths across current and Wave 3 sections to canonical /docs routes", () => {
    const docsDir = path.join(REPO_ROOT, "docs")
    expect(
      mdxFilePathToDocRoute(docsDir, path.join(docsDir, "index.mdx")),
    ).toBe("/docs")
    expect(
      mdxFilePathToDocRoute(
        docsDir,
        path.join(docsDir, "guides/installation.mdx"),
      ),
    ).toBe("/docs/guides/installation")
    expect(
      mdxFilePathToDocRoute(
        docsDir,
        path.join(docsDir, "components/navbar.mdx"),
      ),
    ).toBe("/docs/components/navbar")
    expect(
      mdxFilePathToDocRoute(
        docsDir,
        path.join(docsDir, "quick-start/react-vite.mdx"),
      ),
    ).toBe("/docs/quick-start/react-vite")
    expect(
      mdxFilePathToDocRoute(docsDir, path.join(docsDir, "learn/index.mdx")),
    ).toBe("/docs/learn")
    expect(
      mdxFilePathToDocRoute(docsDir, path.join(docsDir, "reference/hooks.mdx")),
    ).toBe("/docs/reference/hooks")
    expect(
      mdxFilePathToDocRoute(docsDir, path.join(REPO_ROOT, "README.md")),
    ).toBeNull()
  })

  it("validates committed apps/docs/heading-aliases.json and rejects invalid alias targets, collisions, self-aliases, and alias chains", () => {
    const committedAliases = readHeadingAliases()
    expect(
      validateHeadingAliases(committedAliases, extractAuthoredAnchorsByRoute()),
    ).toEqual({ ok: true, errors: [] })
    expect(
      committedAliases["/docs/reference/styles"]?.[
        "background-patterns-patterns"
      ],
    ).toBe("patterns")
    expect(committedAliases["/docs/learn/styling"]?.["patterns"]).toBe(
      "opt-in-functional-styles",
    )

    const validation = validateHeadingAliases(
      {
        "/docs/missing-page": { "old-a": "live" },
        "/docs/components/navbar": {
          "existing-heading": "live-heading",
          "self-alias": "self-alias",
          "dangling-alias": "does-not-exist",
          "chained-alias": "valid-alias",
          "valid-alias": "live-heading",
          "deleted-export": null,
          "#bad-leading-hash": "live-heading",
        },
      },
      {
        "/docs/components/navbar": ["existing-heading", "live-heading"],
      },
    )

    expect(validation.ok).toBe(false)
    expect(validation.errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/\/docs\/missing-page.*does not exist/i),
        expect.stringMatching(/existing-heading.*collides/i),
        expect.stringMatching(/self-alias.*itself/i),
        expect.stringMatching(/dangling-alias.*does-not-exist/i),
        expect.stringMatching(/chained-alias.*alias/i),
        expect.stringMatching(/#bad-leading-hash.*invalid/i),
      ]),
    )

    const valid = validateHeadingAliases(
      {
        "/docs/components/navbar": {
          "old-api": "api-reference",
          "removed-export": null,
        },
      },
      {
        "/docs/components/navbar": ["api-reference"],
      },
    )
    expect(valid.errors).toEqual([])
    expect(valid.ok).toBe(true)
  })

  it("injects accessible hidden spans on target headings and page root without duplicating existing IDs", () => {
    const docsDir = path.join(REPO_ROOT, "docs")
    const transform = rehypeHeadingAliases({
      docsDir,
      aliases: {
        "/docs/components/navbar": {
          "old-api-b": "api-reference",
          "old-api-a": "api-reference",
          "already-present": "api-reference",
          "removed-export": null,
        },
      },
    })

    const tree = {
      type: "root" as const,
      children: [
        {
          type: "mdxjsEsm" as const,
          value: "export const meta = {}",
        },
        {
          type: "element" as const,
          tagName: "h2",
          properties: { id: "api-reference" },
          children: [{ type: "text" as const, value: "API Reference" }],
        },
        {
          type: "element" as const,
          tagName: "div",
          properties: { id: "already-present" },
          children: [],
        },
      ],
    }

    const file = { path: path.join(docsDir, "components/navbar.mdx") }
    // Run twice to prove idempotency and zero duplicate IDs.
    transform(tree as never, file as never, () => undefined)
    transform(tree as never, file as never, () => undefined)

    // Page-root deleted-export alias inserted right after mdxjsEsm.
    expect(tree.children[0]).toMatchObject({ type: "mdxjsEsm" })
    expect(tree.children[1]).toEqual({
      type: "element",
      tagName: "span",
      properties: {
        id: "removed-export",
        ariaHidden: "true",
        className: ["sr-only", "scroll-m-28"],
      },
      children: [],
    })

    // Targeted heading receives deterministic sorted spans without colliding with #already-present.
    const heading = tree.children[2] as {
      readonly children: readonly unknown[]
    }
    expect(heading.children).toEqual([
      {
        type: "element",
        tagName: "span",
        properties: {
          id: "old-api-a",
          ariaHidden: "true",
          className: ["sr-only", "scroll-m-28"],
        },
        children: [],
      },
      {
        type: "element",
        tagName: "span",
        properties: {
          id: "old-api-b",
          ariaHidden: "true",
          className: ["sr-only", "scroll-m-28"],
        },
        children: [],
      },
      { type: "text", value: "API Reference" },
    ])
  })

  it("compiles real Fumadocs MDX with rehypeHeadingAliases: injects HTML alias spans without polluting TOC or processed markdown", async () => {
    const cacheRoot = path.join(DOCS_APP_DIR, ".cache")
    fs.mkdirSync(cacheRoot, { recursive: true })
    const tempDir = makeTempDir("rehype-heading-aliases-", cacheRoot)
    const fixtureDocsDir = path.join(tempDir, "docs")
    fs.mkdirSync(path.join(fixtureDocsDir, "guides"), { recursive: true })
    const fixtureMdxPath = path.join(fixtureDocsDir, "guides", "sample.mdx")
    fs.writeFileSync(
      fixtureMdxPath,
      [
        "---",
        "title: Sample Guide",
        "description: Fixture for rehype heading alias injection.",
        "---",
        "",
        "## Current Section",
        "",
        "Body copy under current section.",
        "",
        "### Custom Target [#custom-target]",
        "",
        "More content.",
        "",
      ].join("\n"),
      "utf8",
    )

    const macroEntryPath = path.join(tempDir, "entry.ts")
    fs.writeFileSync(
      macroEntryPath,
      [
        'import { loader } from "fumadocs-core/source"',
        'import { defineDocs } from "fumadocs-mdx/macro"',
        "",
        "const guidesDocs = defineDocs({",
        `  dir: ${JSON.stringify(path.join(fixtureDocsDir, "guides"))},`,
        "  docs: {",
        '    files: ["**/*.mdx"],',
        '    postprocess: { includeProcessedMarkdown: { output: "string" } },',
        "  },",
        "})",
        "",
        "export const testSource = loader({",
        '  baseUrl: "/docs",',
        "  source: {",
        '    guides: guidesDocs.toFumadocsSource({ baseDir: "guides" }),',
        "  },",
        "})",
        "",
      ].join("\n"),
      "utf8",
    )

    const [{ createServer }, { default: mdx }, { defineConfig }] =
      await Promise.all([
        import("vite"),
        import("fumadocs-mdx/vite"),
        import("fumadocs-mdx/config"),
      ])

    const fixtureConfig = {
      default: defineConfig({
        mdxOptions: {
          rehypePlugins: (defaultPlugins) => [
            ...defaultPlugins,
            () =>
              rehypeHeadingAliases({
                docsDir: fixtureDocsDir,
                aliases: {
                  "/docs/guides/sample": {
                    "legacy-section": "current-section",
                    "legacy-custom": "custom-target",
                    "deleted-anchor": null,
                  },
                },
              }),
          ],
        },
      }),
    }

    const server = await createServer({
      configFile: false,
      root: DOCS_APP_DIR,
      appType: "custom",
      logLevel: "silent",
      server: { middlewareMode: true, hmr: false, ws: false },
      optimizeDeps: { noDiscovery: true },
      resolve: {
        tsconfigPaths: true,
        dedupe: ["react", "fumadocs-core"],
      },
      ssr: { external: ["typescript"] },
      plugins: [
        mdx(fixtureConfig, {
          outDir: path.join(tempDir, ".source"),
          macro: { include: ["**/*.ts"] },
        }),
      ],
    })

    try {
      const mod = (await server.ssrLoadModule(macroEntryPath)) as {
        readonly testSource: {
          getPage(slugs: string[]): {
            readonly data: {
              load(): Promise<{
                readonly body: (
                  props: Record<string, unknown>,
                ) => React.ReactElement
                readonly toc: readonly {
                  readonly url: string
                  readonly title: unknown
                }[]
              }>
              getText(mode: "processed"): Promise<string>
            }
          } | null
        }
      }

      const page = mod.testSource.getPage(["guides", "sample"])
      expect(page).not.toBeNull()

      const loaded = await page!.data.load()
      const html = renderToStaticMarkup(createElement(loaded.body, {}))
      expect(html).toContain('id="current-section"')
      expect(html).toContain('id="legacy-section"')
      expect(html).toContain('id="legacy-custom"')
      expect(html).toContain('id="deleted-anchor"')
      expect(html).toMatch(
        /<span[^>]*id="legacy-section"[^>]*aria-hidden="true"[^>]*>/,
      )
      expect(findDuplicateIds(html)).toEqual([])

      // TOC keeps only canonical heading URLs, with no alias spans leaked into TOC titles.
      expect(loaded.toc.map((entry) => entry.url)).toEqual([
        "#current-section",
        "#custom-target",
      ])
      const tocHtml = renderToStaticMarkup(
        createElement(
          "div",
          null,
          ...loaded.toc.map((entry) => entry.title as React.ReactNode),
        ),
      )
      expect(tocHtml).not.toContain("legacy-section")
      expect(tocHtml).not.toContain("legacy-custom")

      // Processed markdown (.md / llms-full.txt) stays clean with zero injected alias spans.
      const processedMarkdown = await page!.data.getText("processed")
      expect(processedMarkdown).not.toContain("<span")
      expect(processedMarkdown).not.toContain("legacy-section")
      expect(processedMarkdown).not.toContain("deleted-anchor")
    } finally {
      await server.close()
    }
  }, 30_000)
})

describe("Published URL & heading-anchor manifest & diffPublishedUrls", () => {
  it("extracts H2-H6 heading anchors using github-slugger with [#custom-id] overrides and skips H1 and code fences", () => {
    const mdx = [
      "---",
      "title: Example",
      "---",
      "",
      "# Ignored H1",
      "",
      "## Overview",
      "",
      "### `useResponsiveSurface`",
      "",
      "### Custom Section [#explicit-id]",
      "",
      "#### Duplicate",
      "",
      "##### Duplicate",
      "",
      "###### Deep Heading",
      "",
      "```md",
      "## Heading inside fenced code block",
      "```",
      "",
    ].join("\n")

    expect(extractMdxHeadingAnchors(mdx)).toEqual([
      "deep-heading",
      "duplicate",
      "duplicate-1",
      "explicit-id",
      "overview",
      "useresponsivesurface",
    ])
  })

  it("extracts headings nested inside tight <Aside title=...> containers matching Fumadocs MDX compilation", () => {
    const mdx = [
      "---",
      "title: Aside Headings",
      "---",
      "",
      "## Top Section",
      "",
      '<Aside title="Deep dive">',
      "### Nested Inside Tight Aside",
      "",
      "Body text inside aside.",
      "</Aside>",
      "",
    ].join("\n")

    expect(extractMdxHeadingAnchors(mdx)).toEqual([
      "nested-inside-tight-aside",
      "top-section",
    ])
  })

  it("supports Wave 3 docs/{quick-start,learn,reference} MDX sections deterministically", () => {
    const tempRoot = makeTempDir("published-urls-wave3-")
    const write = (rel: string, content: string) => {
      const abs = path.join(tempRoot, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, content, "utf8")
    }

    write("docs/index.mdx", "---\ntitle: Docs\n---\n\n## Start\n")
    write(
      "docs/quick-start/react-vite.mdx",
      "---\ntitle: React\n---\n\n## Prerequisites\n",
    )
    write("docs/learn/index.mdx", "---\ntitle: Learn\n---\n\n## Mental Model\n")
    write(
      "docs/reference/hooks.mdx",
      "---\ntitle: Hooks\n---\n\n## `useAdaptiveOverlay` [#useadaptiveoverlay]\n",
    )

    const manifest = generatePublishedUrlsManifest({
      rootDir: tempRoot,
      headingAliases: {
        "/docs/reference/hooks": { "old-hook-anchor": "useadaptiveoverlay" },
      },
    })

    expect(manifest.routes["/docs"]).toEqual(["start"])
    expect(manifest.routes["/docs/quick-start/react-vite"]).toEqual([
      "prerequisites",
    ])
    expect(manifest.routes["/docs/learn"]).toEqual(["mental-model"])
    expect(manifest.routes["/docs/reference/hooks"]).toEqual([
      "old-hook-anchor",
      "useadaptiveoverlay",
    ])
  })

  it("fails when a published page leaves without a permanent redirect, passes with a 301/308 to a live page, and rejects temporary redirects, dead targets, and loops", () => {
    const committed = {
      routes: {
        "/docs": ["intro"],
        "/docs/guides/old": ["section-a", "section-b"],
        "/docs/learn/new": ["overview"],
      },
    }
    const current = {
      routes: {
        "/docs": ["intro"],
        "/docs/learn/new": ["overview"],
      },
    }

    const missingRedirect = diffPublishedUrls({
      committed,
      current,
      redirects: "",
      headingAliases: {},
    })
    expect(missingRedirect.ok).toBe(false)
    expect(
      missingRedirect.errors.some(
        (e) => e.includes("/docs/guides/old") && /redirect/i.test(e),
      ),
    ).toBe(true)

    const tempRedirect = diffPublishedUrls({
      committed,
      current,
      redirects: "/docs/guides/old /docs/learn/new 302\n",
      headingAliases: {},
    })
    expect(tempRedirect.ok).toBe(false)
    expect(
      tempRedirect.errors.some(
        (e) => e.includes("/docs/guides/old") && /permanent|301|308/i.test(e),
      ),
    ).toBe(true)

    const deadTarget = diffPublishedUrls({
      committed,
      current,
      redirects: "/docs/guides/old /docs/learn/does-not-exist 301\n",
      headingAliases: {},
    })
    expect(deadTarget.ok).toBe(false)
    expect(
      deadTarget.errors.some((e) => e.includes("/docs/learn/does-not-exist")),
    ).toBe(true)

    const loopRedirect = diffPublishedUrls({
      committed,
      current,
      redirects: [
        "/docs/guides/old /docs/guides/mid 301",
        "/docs/guides/mid /docs/guides/old 301",
      ].join("\n"),
      headingAliases: {},
    })
    expect(loopRedirect.ok).toBe(false)
    expect(loopRedirect.errors.some((e) => /loop/i.test(e))).toBe(true)

    const missingRedirectAnchors = diffPublishedUrls({
      committed,
      current,
      redirects: "/docs/guides/old /docs/learn/new 301\n",
      headingAliases: {},
    })
    expect(missingRedirectAnchors.ok).toBe(false)
    expect(missingRedirectAnchors.errors).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /\/docs\/guides\/old.*\/docs\/learn\/new.*#section-a/,
        ),
        expect.stringMatching(
          /\/docs\/guides\/old.*\/docs\/learn\/new.*#section-b/,
        ),
      ]),
    )

    const targetAliases = {
      "/docs/learn/new": {
        "section-a": "overview",
        "section-b": null,
      },
    }

    const valid301 = diffPublishedUrls({
      committed,
      current,
      redirects: "/docs/guides/old /docs/learn/new 301\n",
      headingAliases: targetAliases,
    })
    expect(valid301.errors).toEqual([])
    expect(valid301.ok).toBe(true)

    const validExplicitFragment301 = diffPublishedUrls({
      committed,
      current,
      redirects: "/docs/guides/old /docs/learn/new#overview 301\n",
      headingAliases: {},
    })
    expect(validExplicitFragment301.errors).toEqual([])
    expect(validExplicitFragment301.ok).toBe(true)

    const validChain308 = diffPublishedUrls({
      committed,
      current,
      redirects: [
        "/docs/guides/old /docs/guides/interim 301",
        "/docs/guides/interim /docs/learn/new 308",
      ].join("\n"),
      headingAliases: targetAliases,
    })
    expect(validChain308.errors).toEqual([])
    expect(validChain308.ok).toBe(true)
  })

  it("fails when a heading anchor leaves without an alias, passes with a valid heading alias or page-root null alias, and fails on stale committed manifest", () => {
    const committed = {
      routes: {
        "/docs/components/navbar": ["old-api", "deleted-prop", "api-reference"],
      },
    }
    const current = {
      routes: {
        "/docs/components/navbar": ["api-reference"],
      },
    }

    const missingAlias = diffPublishedUrls({
      committed,
      current,
      redirects: "",
      headingAliases: {},
    })
    expect(missingAlias.ok).toBe(false)
    expect(
      missingAlias.errors.some((e) =>
        e.includes("/docs/components/navbar#old-api"),
      ),
    ).toBe(true)
    expect(
      missingAlias.errors.some((e) =>
        e.includes("/docs/components/navbar#deleted-prop"),
      ),
    ).toBe(true)

    const danglingAlias = diffPublishedUrls({
      committed,
      current,
      redirects: "",
      headingAliases: {
        "/docs/components/navbar": {
          "old-api": "non-existent-heading",
          "deleted-prop": null,
        },
      },
    })
    expect(danglingAlias.ok).toBe(false)
    expect(
      danglingAlias.errors.some((e) => e.includes("non-existent-heading")),
    ).toBe(true)

    const validAliases = diffPublishedUrls({
      committed,
      current,
      redirects: "",
      headingAliases: {
        "/docs/components/navbar": {
          "old-api": "api-reference",
          "deleted-prop": null,
        },
      },
    })
    expect(validAliases.errors).toEqual([])
    expect(validAliases.ok).toBe(true)

    const staleManifest = diffPublishedUrls({
      committed: { routes: { "/docs": ["intro"] } },
      current: {
        routes: {
          "/docs": ["intro", "new-section"],
          "/docs/brand-new": [],
        },
      },
      redirects: "",
      headingAliases: {},
    })
    expect(staleManifest.ok).toBe(false)
    expect(
      staleManifest.errors.some((e) => e.includes("/docs#new-section")),
    ).toBe(true)
    expect(
      staleManifest.errors.some((e) => e.includes("/docs/brand-new")),
    ).toBe(true)
  })

  it("verifies committed apps/docs/published-urls.json, public/_redirects, and heading-aliases.json are fresh, valid, and match expected route inventory in CI", () => {
    const headingAliases = readHeadingAliases()
    const authoredAnchorsByRoute = extractAuthoredAnchorsByRoute(REPO_ROOT)
    const aliasCheck = validateHeadingAliases(
      headingAliases,
      authoredAnchorsByRoute,
    )
    expect(aliasCheck.errors).toEqual([])

    const current = generatePublishedUrlsManifest({
      rootDir: REPO_ROOT,
      headingAliases,
      authoredAnchorsByRoute,
    })
    const expectedInventory = deriveDefaultExpectedInventory(REPO_ROOT)
    expect(Object.keys(current.routes)).toEqual(
      expectedInventory.expectedRoutes,
    )

    const expectedRecipeAnchors = RECIPE_SECTIONS.map(
      (section) => section.id,
    ).sort((a, b) => a.localeCompare(b, "en"))
    let recipeAnchorCount = 0
    for (const recipe of recipes) {
      const route = recipeHref(recipe)
      expect(current.routes[route], route).toEqual(expectedRecipeAnchors)
      recipeAnchorCount += current.routes[route]?.length ?? 0
    }
    expect(recipeAnchorCount).toBe(recipes.length * RECIPE_SECTIONS.length)

    const committedPath = path.join(DOCS_APP_DIR, "published-urls.json")
    const committed = readPublishedUrlsManifest(committedPath)
    const redirectsContent = fs.readFileSync(
      path.join(DOCS_APP_DIR, "public", "_redirects"),
      "utf8",
    )

    const diff = diffPublishedUrls({
      committed,
      current,
      redirects: redirectsContent,
      headingAliases,
    })
    expect(diff.errors).toEqual([])
    expect(diff.ok).toBe(true)

    // Verify continuity against git merge-base when base predates or includes published-urls.json.
    const baseContinuity = checkPublishedUrlsGitBaseContinuity({
      repoRoot: REPO_ROOT,
      current,
      redirects: redirectsContent,
      headingAliases,
    })
    expect(baseContinuity.errors).toEqual([])
    expect(baseContinuity.ok).toBe(true)

    // Ensure the committed file matches deterministic serialized output byte-for-byte.
    const rawCommitted = fs.readFileSync(committedPath, "utf8")
    expect(rawCommitted).toBe(serializePublishedUrlsManifest(current))
  })

  it("enforces git base-ref continuity when a branch deletes a route or anchor and regenerates published-urls.json", () => {
    const tmpRepo = makeTempDir("published-urls-git-base-")
    const cleanEnv: NodeJS.ProcessEnv = { ...process.env }
    for (const key of [
      "GIT_DIR",
      "GIT_WORK_TREE",
      "GIT_COMMON_DIR",
      "GIT_INDEX_FILE",
      "GIT_OBJECT_DIRECTORY",
      "GIT_ALTERNATE_OBJECT_DIRECTORIES",
      "GIT_PREFIX",
    ]) {
      delete cleanEnv[key]
    }
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        cwd: tmpRepo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        env: cleanEnv,
      })

    git("init", "-b", "main")
    git("config", "user.name", "Test Author")
    git("config", "user.email", "test@example.com")

    // Before published-urls.json exists on base, base-ref continuity skips cleanly.
    fs.writeFileSync(path.join(tmpRepo, "README.md"), "# Base\n", "utf8")
    git("add", "README.md")
    git("commit", "-m", "initial commit without manifest")

    const beforeManifest = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: { routes: { "/docs": ["intro"] } },
      redirects: "",
      headingAliases: {},
    })
    expect(beforeManifest).toEqual({
      status: "skipped",
      reason: "missing-on-base",
      ok: true,
      errors: [],
    })

    // Commit a baseline published-urls.json on main.
    const manifestDir = path.join(tmpRepo, "apps", "docs")
    fs.mkdirSync(manifestDir, { recursive: true })
    const baseManifest = {
      routes: {
        "/docs": ["intro", "architecture"],
        "/docs/guides/legacy": ["legacy-setup"],
      },
    }
    fs.writeFileSync(
      path.join(manifestDir, "published-urls.json"),
      serializePublishedUrlsManifest(baseManifest),
      "utf8",
    )
    git("add", "apps/docs/published-urls.json")
    git("commit", "-m", "add published-urls baseline")

    git("checkout", "-b", "feat/docs-update")

    // 1. Adding a brand-new route while preserving all base routes & anchors passes.
    const additivePass = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: {
        routes: {
          ...baseManifest.routes,
          "/docs/learn/new-chapter": ["overview"],
        },
      },
      redirects: "",
      headingAliases: {},
    })
    expect(additivePass.status).toBe("checked")
    expect(additivePass.ok).toBe(true)
    expect(additivePass.errors).toEqual([])

    // 2. Deleting a published route and regenerating published-urls.json without a redirect fails.
    const deletedRouteFail = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: {
        routes: {
          "/docs": ["intro", "architecture"],
        },
      },
      redirects: "",
      headingAliases: {},
    })
    expect(deletedRouteFail.status).toBe("checked")
    expect(deletedRouteFail.ok).toBe(false)
    expect(
      deletedRouteFail.errors.some((e) => e.includes("/docs/guides/legacy")),
    ).toBe(true)

    // 3. Deleting a heading anchor on a live route and regenerating published-urls.json without an alias fails.
    const deletedAnchorFail = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: {
        routes: {
          "/docs": ["intro"],
          "/docs/guides/legacy": ["legacy-setup"],
        },
      },
      redirects: "",
      headingAliases: {},
    })
    expect(deletedAnchorFail.status).toBe("checked")
    expect(deletedAnchorFail.ok).toBe(false)
    expect(
      deletedAnchorFail.errors.some((e) => e.includes("/docs#architecture")),
    ).toBe(true)

    // 4. Redirecting a deleted route without preserving its old heading anchor fails; adding the alias passes.
    const unaliasedRedirectFail = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: {
        routes: {
          "/docs": ["intro", "architecture"],
        },
      },
      redirects: "/docs/guides/legacy /docs 301\n",
      headingAliases: {},
    })
    expect(unaliasedRedirectFail.status).toBe("checked")
    expect(unaliasedRedirectFail.ok).toBe(false)
    expect(
      unaliasedRedirectFail.errors.some((e) => e.includes("#legacy-setup")),
    ).toBe(true)

    const aliasedRedirectPass = checkPublishedUrlsGitBaseContinuity({
      repoRoot: tmpRepo,
      baseRef: "main",
      current: {
        routes: {
          "/docs": ["intro", "architecture", "legacy-setup"],
        },
      },
      redirects: "/docs/guides/legacy /docs 301\n",
      headingAliases: {
        "/docs": { "legacy-setup": "intro" },
      },
    })
    expect(aliasedRedirectPass.status).toBe("checked")
    expect(aliasedRedirectPass.ok).toBe(true)
    expect(aliasedRedirectPass.errors).toEqual([])
  })
})
