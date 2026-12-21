import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { makeTempDir } from "./temp-directory"
import { deriveDefaultExpectedInventory } from "../../../scripts/lib/expected-routes.mjs"
import { auditStaticBuild } from "../../../scripts/audit-static-build.mjs"
import {
  buildHtmlDocument,
  buildRealValidPng,
  createValidStaticClientFixture,
  DEFAULT_ANTI_FOUC_SCRIPT,
  VALID_HEADERS,
} from "./audit-fixture-helpers"

const PROD_ENV = {
  SITE_ENV: "production",
  SITE_URL: "https://shadcn-extended.dev",
} as const

describe("audit-static-build hardening invariants (F11-F17, F23, neon:F7)", () => {
  it("F11: rejects empty registry indexes, malformed /r/*.json items, missing required fields, and missing same-registry dependencies", () => {
    const emptyIndexDir = createValidStaticClientFixture()
    const emptyIndex = JSON.stringify({ name: "shadcn-extended", items: [] })
    fs.writeFileSync(path.join(emptyIndexDir, "registry.json"), emptyIndex)
    fs.writeFileSync(path.join(emptyIndexDir, "r", "registry.json"), emptyIndex)
    const emptyRes = auditStaticBuild({
      clientDir: emptyIndexDir,
      env: PROD_ENV,
    })
    expect(emptyRes.ok).toBe(false)
    expect(
      emptyRes.errors.some((e) => /registry\.json.*empty|non-empty/i.test(e)),
    ).toBe(true)

    const truncatedDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(truncatedDir, "r", "adaptive-dialog.json"),
      '{"name":"adaptive-dialog","files":[',
    )
    const truncatedRes = auditStaticBuild({
      clientDir: truncatedDir,
      env: PROD_ENV,
    })
    expect(truncatedRes.ok).toBe(false)
    expect(
      truncatedRes.errors.some(
        (e) => e.includes("r/adaptive-dialog.json") && /Invalid JSON/i.test(e),
      ),
    ).toBe(true)

    const schemaBadDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(schemaBadDir, "r", "adaptive-dialog.json"),
      JSON.stringify({ name: "adaptive-dialog" }),
    )
    const schemaBadRes = auditStaticBuild({
      clientDir: schemaBadDir,
      env: PROD_ENV,
    })
    expect(schemaBadRes.ok).toBe(false)
    expect(
      schemaBadRes.errors.some(
        (e) =>
          e.includes("r/adaptive-dialog.json") && /type|files|invalid/i.test(e),
      ),
    ).toBe(true)

    const missingDepDir = createValidStaticClientFixture()
    fs.rmSync(path.join(missingDepDir, "r", "responsive-overlay.json"))
    const singleItemRegistry = JSON.stringify({
      name: "shadcn-extended",
      homepage: "https://shadcn-extended.dev",
      items: [
        {
          name: "adaptive-dialog",
          type: "registry:ui",
          registryDependencies: [
            "dialog",
            "https://shadcn-extended.dev/r/responsive-overlay.json",
          ],
        },
      ],
    })
    fs.writeFileSync(
      path.join(missingDepDir, "registry.json"),
      singleItemRegistry,
    )
    fs.writeFileSync(
      path.join(missingDepDir, "r", "registry.json"),
      singleItemRegistry,
    )
    const missingDepRes = auditStaticBuild({
      clientDir: missingDepDir,
      env: PROD_ENV,
    })
    expect(missingDepRes.ok).toBe(false)
    expect(
      missingDepRes.errors.some(
        (e) =>
          e.includes("responsive-overlay") && /missing|unresolved/i.test(e),
      ),
    ).toBe(true)

    const missingNsDir = createValidStaticClientFixture()
    fs.rmSync(path.join(missingNsDir, "r", "responsive-overlay.json"))
    const nsRegistry = JSON.stringify({
      name: "shadcn-extended",
      homepage: "https://shadcn-extended.dev",
      items: [
        {
          name: "adaptive-dialog",
          type: "registry:ui",
          registryDependencies: ["@custom/missing-dep"],
        },
      ],
    })
    fs.writeFileSync(path.join(missingNsDir, "registry.json"), nsRegistry)
    fs.writeFileSync(path.join(missingNsDir, "r", "registry.json"), nsRegistry)
    fs.writeFileSync(
      path.join(missingNsDir, "r", "adaptive-dialog.json"),
      JSON.stringify({
        name: "adaptive-dialog",
        type: "registry:ui",
        registryDependencies: ["@custom/missing-dep"],
        files: [
          {
            path: "registry/shadcn/ui/overlays/adaptive-dialog.tsx",
            type: "registry:ui",
            content: "",
          },
        ],
      }),
    )
    const missingNsRes = auditStaticBuild({
      clientDir: missingNsDir,
      env: {
        ...PROD_ENV,
        REGISTRY_CLI_ADDRESSING: "namespace",
        REGISTRY_DEP_PREFIX: "@custom",
      },
    })
    expect(missingNsRes.ok).toBe(false)
    expect(missingNsRes.errors.some((e) => e.includes("missing-dep"))).toBe(
      true,
    )
  })

  it.each([undefined, "{", "{}", '{"items":[]}', '{"items":[{}]}'])(
    "requires a usable source registry for the default build inventory (%s)",
    (source) => {
      const root = makeTempDir("audit-inventory-")
      const file = path.join(root, "registry.json")
      if (source !== undefined) fs.writeFileSync(file, source)
      expect(() => deriveDefaultExpectedInventory(root)).toThrow(file)
    },
  )

  it.each([
    ["grid-demo", "registry:componnt"],
    ["grid-demo", "registry:component "],
    ["grid-demo", "registry:ui"],
    ["grid-demo ", "registry:component"],
  ])("rejects a malformed preview source %s (%s)", (name, type) => {
    const root = makeTempDir("audit-preview-")
    const file = path.join(root, "registry.json")
    fs.writeFileSync(file, JSON.stringify({ items: [{ name, type }] }))
    expect(() => deriveDefaultExpectedInventory(root)).toThrow(file)
  })

  it("rejects a repeated demo name before it can hide a missing preview", () => {
    const root = makeTempDir("audit-preview-")
    const file = path.join(root, "registry.json")
    const demo = { name: "grid-demo", type: "registry:component" }
    fs.writeFileSync(file, JSON.stringify({ items: [demo, demo] }))
    expect(() => deriveDefaultExpectedInventory(root)).toThrow(
      `${file} contains duplicate item "grid-demo"`,
    )
  })

  it("distinguishes malformed dependencies from JSON syntax errors in the index and hosted item", () => {
    const clientDir = createValidStaticClientFixture()
    const invalid = {
      name: "adaptive-dialog",
      type: "registry:ui",
      registryDependencies: {},
    }
    for (const file of ["registry.json", "r/registry.json"])
      fs.writeFileSync(
        path.join(clientDir, file),
        JSON.stringify({ items: [invalid] }),
      )
    fs.writeFileSync(
      path.join(clientDir, "r/adaptive-dialog.json"),
      JSON.stringify({
        ...invalid,
        files: [{ path: "dialog.tsx", type: "registry:ui" }],
      }),
    )
    const { errors } = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(errors).toContainEqual(
      expect.stringMatching(
        /registryDependencies.*registry\.json.*adaptive-dialog/,
      ),
    )
    expect(errors).toContainEqual(
      expect.stringMatching(/registryDependencies.*r\/adaptive-dialog\.json/),
    )
    expect(errors).not.toContainEqual(expect.stringMatching(/Invalid JSON/))
  })

  it("reports a missing Studio preview with the default preview inventory", () => {
    const { expectedPreviewRoutes } = deriveDefaultExpectedInventory(
      path.resolve(import.meta.dirname, "../../../../.."),
    )
    const result = auditStaticBuild({
      clientDir: createValidStaticClientFixture(),
      env: PROD_ENV,
      expectedPreviewRoutes,
    })
    expect(result.errors).toContain(
      "Missing required preview route /preview/adaptive-builder",
    )
  })

  it("F12: enforces independent expected routes, non-zero/expected previews, and non-empty per-page Markdown companions", () => {
    const missingRouteDir = createValidStaticClientFixture()
    fs.rmSync(path.join(missingRouteDir, "playgrounds", "index.html"))
    const routeRes = auditStaticBuild({
      clientDir: missingRouteDir,
      env: PROD_ENV,
      expectedRoutes: [
        "/",
        "/components",
        "/docs",
        "/docs/guides/getting-started",
        "/playgrounds",
      ],
      expectedPreviewRoutes: [
        "/preview/adaptive-dialog-demo",
        "/preview/landing-hero",
      ],
    })
    expect(routeRes.ok).toBe(false)
    expect(routeRes.errors.some((e) => e.includes("/playgrounds"))).toBe(true)
    expect(
      routeRes.errors.some((e) => e.includes("/docs/guides/getting-started")),
    ).toBe(true)
    expect(
      routeRes.errors.some((e) => e.includes("/preview/landing-hero")),
    ).toBe(true)

    const noPreviewsDir = createValidStaticClientFixture()
    fs.rmSync(path.join(noPreviewsDir, "preview"), {
      recursive: true,
      force: true,
    })
    const noPreviewsRes = auditStaticBuild({
      clientDir: noPreviewsDir,
      env: PROD_ENV,
    })
    expect(noPreviewsRes.ok).toBe(false)
    expect(noPreviewsRes.errors.some((e) => /preview/i.test(e))).toBe(true)

    const emptyMdDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(emptyMdDir, "docs", "components", "adaptive-dialog.md"),
      "   \n\t\n",
    )
    const emptyMdRes = auditStaticBuild({
      clientDir: emptyMdDir,
      env: PROD_ENV,
    })
    expect(emptyMdRes.ok).toBe(false)
    expect(
      emptyMdRes.errors.some(
        (e) =>
          e.includes("docs/components/adaptive-dialog.md") && /Empty/i.test(e),
      ),
    ).toBe(true)
  })

  it("F13: rejects null, empty object, legacy stub, or zero-doc /api/search.json payloads", () => {
    for (const payload of [
      "null",
      "{}",
      JSON.stringify({ indexes: [] }),
      JSON.stringify({
        type: "advanced",
        index: { indexes: {} },
        docs: { docs: {}, count: 0 },
      }),
      JSON.stringify({
        type: "unknown-engine",
        index: { indexes: {} },
        docs: { docs: { "1": { id: "a" } }, count: 1 },
      }),
    ]) {
      const clientDir = createValidStaticClientFixture()
      fs.writeFileSync(path.join(clientDir, "api", "search.json"), payload)
      const res = auditStaticBuild({ clientDir, env: PROD_ENV })
      expect(res.ok, `expected rejection for search.json=${payload}`).toBe(
        false,
      )
      expect(res.errors.some((e) => e.includes("/api/search.json"))).toBe(true)
    }
  })

  it("F14: rejects truncated 24-byte PNG headers, bad CRCs, missing IDAT, and missing IEND", () => {
    const stubDir = createValidStaticClientFixture()
    const truncated = new Uint8Array(24)
    truncated.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
    const view = new DataView(truncated.buffer)
    view.setUint32(8, 13, false)
    truncated.set([0x49, 0x48, 0x44, 0x52], 12)
    view.setUint32(16, 1200, false)
    view.setUint32(20, 630, false)
    fs.writeFileSync(path.join(stubDir, "og", "index.png"), truncated)
    const stubRes = auditStaticBuild({ clientDir: stubDir, env: PROD_ENV })
    expect(stubRes.ok).toBe(false)
    expect(stubRes.errors.some((e) => e.includes("og/index.png"))).toBe(true)

    const badCrcDir = createValidStaticClientFixture()
    const corrupted = new Uint8Array(buildRealValidPng())
    corrupted[29] = (corrupted[29]! ^ 0xff) & 0xff // flip IHDR CRC byte
    fs.writeFileSync(path.join(badCrcDir, "og", "index.png"), corrupted)
    const badCrcRes = auditStaticBuild({ clientDir: badCrcDir, env: PROD_ENV })
    expect(badCrcRes.ok).toBe(false)
    expect(badCrcRes.errors.some((e) => e.includes("og/index.png"))).toBe(true)

    const noIendDir = createValidStaticClientFixture()
    const fullPng = buildRealValidPng()
    fs.writeFileSync(
      path.join(noIendDir, "og", "index.png"),
      fullPng.subarray(0, fullPng.length - 12),
    )
    const noIendRes = auditStaticBuild({ clientDir: noIendDir, env: PROD_ENV })
    expect(noIendRes.ok).toBe(false)
    expect(noIendRes.errors.some((e) => e.includes("og/index.png"))).toBe(true)
  })

  it("requires the exact IEND bytes even when a lookalike chunk has a valid CRC", () => {
    const clientDir = createValidStaticClientFixture()
    const png = Buffer.from(buildRealValidPng())
    expect(png.subarray(-8).toString("hex")).toBe("49454e44ae426082")

    // 0xc9 followed by END, with its own CRC. ASCII decoding masks the high bit.
    png.write("c9454e44431bd6b9", png.length - 8, "hex")
    fs.writeFileSync(path.join(clientDir, "og", "index.png"), png)

    const result = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(result.ok).toBe(false)
    expect(result.errors).toContainEqual(
      expect.stringMatching(/og\/index\.png .*missing IEND chunk/),
    )
  })

  it("F15: enforces Access-Control-Allow-Origin and required CORS/Content-Type directives in _headers", () => {
    const clientDir = createValidStaticClientFixture()
    const headersWithoutCors = VALID_HEADERS.replaceAll(
      "  Access-Control-Allow-Origin: *\n",
      "",
    )
    fs.writeFileSync(path.join(clientDir, "_headers"), headersWithoutCors)
    const res = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(res.ok).toBe(false)
    for (const rulePath of [
      "/r/*",
      "/registry.json",
      "/llms.txt",
      "/llms-full.txt",
      "/*.md",
    ]) {
      expect(
        res.errors.some(
          (e) =>
            e.includes(rulePath) && e.includes("Access-Control-Allow-Origin"),
        ),
        `expected CORS error for ${rulePath}, got: ${res.errors.join("; ")}`,
      ).toBe(true)
    }
  })

  it("F16 & neon:F7: catches root-relative /assets/*.js imports, missing static chunks, missing isolation routes, and flat *.html routes", () => {
    const flatDir = createValidStaticClientFixture()
    const assetsDir = path.join(flatDir, "assets")
    fs.mkdirSync(assetsDir, { recursive: true })
    fs.rmSync(path.join(flatDir, "components"), {
      recursive: true,
      force: true,
    })
    fs.rmSync(path.join(flatDir, "playgrounds", "index.html"))

    fs.writeFileSync(
      path.join(assetsDir, "entry-root.js"),
      'import "/assets/charts-root.js"; export const ok = 1;',
    )
    fs.writeFileSync(
      path.join(assetsDir, "charts-root.js"),
      'export const cls = "recharts-wrapper";',
    )
    fs.writeFileSync(
      path.join(assetsDir, "playgrounds-root.js"),
      'import { hl } from "/assets/missing-transitive.js"; export const x = hl;',
    )

    fs.writeFileSync(
      path.join(flatDir, "components.html"),
      buildHtmlDocument({
        title: "Components",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/components",
        ogImage: "https://shadcn-extended.dev/og/components.png",
        jsonLdTypes: ["CollectionPage", "BreadcrumbList"],
        scripts: ["/assets/entry-root.js"],
      }),
    )
    fs.writeFileSync(
      path.join(flatDir, "playgrounds.html"),
      buildHtmlDocument({
        title: "Playgrounds",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/playgrounds",
        ogImage: "https://shadcn-extended.dev/og/playgrounds.png",
        jsonLdTypes: ["WebApplication", "BreadcrumbList"],
        scripts: ["/assets/playgrounds-root.js"],
      }),
    )
    fs.writeFileSync(
      path.join(flatDir, "index.html"),
      buildHtmlDocument({
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        scripts: ["/assets/missing-entry.js"],
      }),
    )

    const flatRes = auditStaticBuild({ clientDir: flatDir, env: PROD_ENV })
    expect(flatRes.ok).toBe(false)
    expect(
      flatRes.errors.some(
        (e) => e.includes("/components") && e.includes("recharts"),
      ),
    ).toBe(true)
    expect(
      flatRes.errors.some(
        (e) =>
          e.includes("/playgrounds") && e.includes("missing-transitive.js"),
      ),
    ).toBe(true)
    expect(
      flatRes.errors.some(
        (e) => e.includes("Route /") && e.includes("missing-entry.js"),
      ),
    ).toBe(true)

    const missingIsoDir = createValidStaticClientFixture()
    fs.rmSync(path.join(missingIsoDir, "components"), {
      recursive: true,
      force: true,
    })
    const missingIsoRes = auditStaticBuild({
      clientDir: missingIsoDir,
      env: PROD_ENV,
    })
    expect(missingIsoRes.ok).toBe(false)
    expect(missingIsoRes.errors.some((e) => e.includes("/components"))).toBe(
      true,
    )
  })

  it("F17: scopes CSS theme-token declarations so unrelated selectors and unlinked lazy CSS chunks cannot mask missing tokens", () => {
    const clientDir = createValidStaticClientFixture()
    const assetsDir = path.join(clientDir, "assets")
    fs.mkdirSync(assetsDir, { recursive: true })

    fs.writeFileSync(
      path.join(clientDir, "index.html"),
      buildHtmlDocument({
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        stylesheets: ["/assets/app-main.css"],
      }),
    )

    fs.writeFileSync(
      path.join(assetsDir, "app-main.css"),
      [
        ":root { --radius-md: 0.5rem; }",
        ".unrelated-widget { --radius-secret: 0.25rem; }",
        ".btn { border-radius: var(--radius-md); box-shadow: 0 0 0 var(--radius-secret); color: var(--color-lazy-only); }",
      ].join("\n"),
    )

    fs.writeFileSync(
      path.join(assetsDir, "lazy-route.css"),
      ":root { --color-lazy-only: #123456; }\n.lazy { color: var(--color-lazy-only); }\n",
    )

    const res = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(res.ok).toBe(false)
    expect(
      res.errors.some(
        (e) => e.includes("app-main.css") && e.includes("--radius-secret"),
      ),
    ).toBe(true)
    expect(
      res.errors.some(
        (e) => e.includes("app-main.css") && e.includes("--color-lazy-only"),
      ),
    ).toBe(true)
    expect(res.errors.some((e) => e.includes("lazy-route.css"))).toBe(false)

    // Unquoted HTML attributes on <link rel=stylesheet href=/assets/...> supply shared global
    // tokens (including inside nested wrapper at-rules), while rel=preload and scoped rules stay isolated
    const unquotedDir = createValidStaticClientFixture()
    const unquotedAssets = path.join(unquotedDir, "assets")
    fs.mkdirSync(unquotedAssets, { recursive: true })
    const rawIndexHtml = buildHtmlDocument({
      title: "shadcn-extended",
      robots: "index, follow",
      canonical: "https://shadcn-extended.dev/",
      ogImage: "https://shadcn-extended.dev/og/index.png",
      jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
      stylesheets: [],
    }).replace(
      "</head>",
      "<link rel=stylesheet href=/assets/app-unquoted.css crossorigin><link rel=preload href=/assets/preloaded-only.css as=style></head>",
    )
    fs.writeFileSync(path.join(unquotedDir, "index.html"), rawIndexHtml)
    fs.writeFileSync(
      path.join(unquotedAssets, "app-unquoted.css"),
      ":root { --color-shared-root: #111; @media (prefers-color-scheme: dark) { --color-shared-media: #eee; } }\n.local-only { --color-private: #999; }\n",
    )
    fs.writeFileSync(
      path.join(unquotedAssets, "preloaded-only.css"),
      ":root { --color-preloaded-only: #222; }\n",
    )
    fs.writeFileSync(
      path.join(unquotedAssets, "lazy-consumer.css"),
      ".consumer { color: var(--color-shared-root); background: var(--color-shared-media); border-color: var(--color-private); outline-color: var(--color-preloaded-only); }\n",
    )
    const unquotedRes = auditStaticBuild({
      clientDir: unquotedDir,
      env: PROD_ENV,
    })
    const lazyConsumerErrors = unquotedRes.errors.filter((e) =>
      e.includes("lazy-consumer.css"),
    )
    expect(
      lazyConsumerErrors.some((e) => e.includes("--color-shared-root")),
    ).toBe(false)
    expect(
      lazyConsumerErrors.some((e) => e.includes("--color-shared-media")),
    ).toBe(false)
    expect(lazyConsumerErrors.some((e) => e.includes("--color-private"))).toBe(
      true,
    )
    expect(
      lazyConsumerErrors.some((e) => e.includes("--color-preloaded-only")),
    ).toBe(true)
  })

  it("F23: requires blocking synchronous anti-FOUC inline <script> inside <head> before stylesheets", () => {
    const deferredDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(deferredDir, "index.html"),
      buildHtmlDocument({
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        stylesheets: ["/assets/app.css"],
        antiFoucScriptTag: DEFAULT_ANTI_FOUC_SCRIPT.replace(
          "<script>",
          "<script defer>",
        ),
      }),
    )
    const deferredRes = auditStaticBuild({
      clientDir: deferredDir,
      env: PROD_ENV,
    })
    expect(deferredRes.ok).toBe(false)
    expect(
      deferredRes.errors.some((e) =>
        /anti-FOUC|blocking inline <script>/i.test(e),
      ),
    ).toBe(true)

    const afterStyleDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(afterStyleDir, "index.html"),
      buildHtmlDocument({
        title: "shadcn-extended",
        robots: "index, follow",
        canonical: "https://shadcn-extended.dev/",
        ogImage: "https://shadcn-extended.dev/og/index.png",
        jsonLdTypes: ["WebSite", "SoftwareSourceCode"],
        stylesheets: ["/assets/app.css"],
        antiFoucAfterStylesheets: true,
      }),
    )
    const afterStyleRes = auditStaticBuild({
      clientDir: afterStyleDir,
      env: PROD_ENV,
    })
    expect(afterStyleRes.ok).toBe(false)
    expect(
      afterStyleRes.errors.some((e) => /anti-FOUC|before.*stylesheet/i.test(e)),
    ).toBe(true)
  })

  it("verifies _redirects fragment targets against built HTML element IDs and rejects missing anchors", () => {
    const clientDir = createValidStaticClientFixture()
    fs.writeFileSync(
      path.join(
        clientDir,
        "docs",
        "components",
        "adaptive-dialog",
        "index.html",
      ),
      buildHtmlDocument({
        title: "Adaptive Dialog",
        robots: "index, follow",
        canonical:
          "https://shadcn-extended.dev/docs/components/adaptive-dialog",
        markdownAlternate:
          "https://shadcn-extended.dev/docs/components/adaptive-dialog.md",
        ogImage:
          "https://shadcn-extended.dev/og/docs/components/adaptive-dialog.png",
        jsonLdTypes: ["TechArticle", "BreadcrumbList"],
        bodyHtml: '<h2 id="live-section">Live section</h2>',
      }),
    )

    fs.writeFileSync(
      path.join(clientDir, "_redirects"),
      "/docs/guides/old-section /docs/components/adaptive-dialog#missing-anchor 301\n",
    )
    const missingAnchorRes = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(missingAnchorRes.ok).toBe(false)
    expect(
      missingAnchorRes.errors.some(
        (e) =>
          e.includes("/docs/components/adaptive-dialog#missing-anchor") &&
          /missing anchor/i.test(e),
      ),
    ).toBe(true)

    fs.writeFileSync(
      path.join(clientDir, "_redirects"),
      "/docs/guides/old-section /docs/components/adaptive-dialog#live-section 301\n",
    )
    const validAnchorRes = auditStaticBuild({ clientDir, env: PROD_ENV })
    expect(validAnchorRes.errors).toEqual([])
    expect(validAnchorRes.ok).toBe(true)
  })
})
