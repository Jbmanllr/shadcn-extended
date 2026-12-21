import { describe, expect, it } from "vitest"

import {
  htmlRelPathToRoutePath,
  inspectHtmlDocument,
} from "../../../src/build/html-document-inspector.mjs"
import { EXCLUDED_PUBLIC_HTML_TOP_DIRS } from "../../../src/lib/site-config-core.mjs"
import { DEFAULT_ANTI_FOUC_SCRIPT } from "./audit-fixture-helpers"

describe("inspectHtmlDocument (single-pass HTML inspector)", () => {
  it("extracts head metadata, links, JSON-LD types, linked CSS, eager JS chunks, html attrs, and anti-FOUC ordering in one pass", () => {
    const html = [
      "<!doctype html>",
      '<html lang="en" data-static-404="true">',
      "<head>",
      "  <title>  Edit a profile — shadcn-extended  </title>",
      `  ${DEFAULT_ANTI_FOUC_SCRIPT}`,
      '  <meta name="description" content="Adapts Dialog > Sheet > Drawer cleanly.">',
      '  <meta name="robots" content="index, follow">',
      '  <meta property="og:title" content="Edit a profile">',
      '  <meta property="og:description" content="Responsive profile dialog">',
      '  <meta property="og:image" content="https://shadcn-extended.dev/og/recipes/edit-profile.png">',
      '  <meta property="og:image:width" content="1200">',
      '  <link rel="canonical" href="https://shadcn-extended.dev/recipes/edit-profile">',
      '  <link rel="alternate" type="application/rss+xml" href="https://shadcn-extended.dev/rss.xml">',
      '  <link rel="alternate" type="text/markdown" href="https://shadcn-extended.dev/recipes/edit-profile.md">',
      '  <link rel="stylesheet" href="/assets/app-abc.css">',
      '  <link rel="modulepreload" href="/assets/shared-123.js">',
      '  <link rel="modulepreload" href="/assets/shared-123.js">',
      '  <script type="application/ld+json">{"@context":"https://schema.org","@type":"TechArticle"}</script>',
      '  <script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList"}</script>',
      "</head>",
      "<body>",
      "  <main><svg><title>Body SVG Title</title></svg></main>",
      '  <script type="module" src="/assets/entry-456.js"></script>',
      '  <script type="module" src="https://cdn.example/external.js"></script>',
      "</body>",
      "</html>",
    ].join("\n")

    const result = inspectHtmlDocument(html)

    expect(result.htmlAttrs).toEqual({
      lang: "en",
      "data-static-404": "true",
    })
    expect(result.head.title).toBe("Edit a profile — shadcn-extended")
    expect(result.head.description).toBe(
      "Adapts Dialog > Sheet > Drawer cleanly.",
    )
    expect(result.head.robots).toBe("index, follow")
    expect(result.head.canonical).toBe(
      "https://shadcn-extended.dev/recipes/edit-profile",
    )
    expect(result.head.markdownAlternate).toBe(
      "https://shadcn-extended.dev/recipes/edit-profile.md",
    )
    expect(result.head.og).toEqual({
      "og:title": "Edit a profile",
      "og:description": "Responsive profile dialog",
      "og:image": "https://shadcn-extended.dev/og/recipes/edit-profile.png",
      "og:image:width": "1200",
    })
    expect([...result.jsonLdTypes]).toEqual(["TechArticle", "BreadcrumbList"])
    expect([...result.linkedAssetStylesheets]).toEqual(["assets/app-abc.css"])
    expect(result.eagerAssetScripts).toEqual(["shared-123.js", "entry-456.js"])
    expect(result.antiFouc).toEqual({
      present: true,
      beforeStylesheets: true,
    })
  })

  it("handles unquoted attributes, uppercase tags, comments, and style blocks without false positives", () => {
    const html = [
      "<!doctype html>",
      "<html>",
      "<HEAD>",
      '  <!-- <link rel="stylesheet" href="/assets/commented.css"><meta name="robots" content="noindex"> -->',
      '  <style>.x::before { content: "<link rel=stylesheet href=/assets/in-style.css>"; }</style>',
      `  ${DEFAULT_ANTI_FOUC_SCRIPT}`,
      "  <META NAME=ROBOTS CONTENT='index, follow'>",
      "  <LINK REL=stylesheet HREF=/assets/app-unquoted.css crossorigin>",
      "  <link rel=preload href=/assets/preloaded.css as=style>",
      "  <link rel=stylesheet href=https://fonts.example/external.css>",
      "</HEAD>",
      "<body>",
      '  <meta name="description" content="Body leak">',
      '  <link rel="canonical" href="https://shadcn-extended.dev/body-leak">',
      '  <script type="application/ld+json">{"@type":"BodySchema"}</script>',
      '  <link rel="stylesheet" href="/assets/body-sheet.css">',
      "</body>",
      "</html>",
    ].join("\n")

    const result = inspectHtmlDocument(html)

    expect(result.head.robots).toBe("index, follow")
    expect(result.head.description).toBeNull()
    expect(result.head.canonical).toBeNull()
    expect([...result.jsonLdTypes]).toEqual([])
    expect([...result.linkedAssetStylesheets]).toEqual([
      "assets/app-unquoted.css",
      "assets/body-sheet.css",
    ])
    expect(result.antiFouc).toEqual({
      present: true,
      beforeStylesheets: true,
    })
  })

  it("detects anti-FOUC placement after stylesheets and rejects non-blocking or body-only boot scripts", () => {
    const afterStylesheet = inspectHtmlDocument(
      `<html><head><link rel="stylesheet" href="/assets/app.css">${DEFAULT_ANTI_FOUC_SCRIPT}</head><body></body></html>`,
    )
    expect(afterStylesheet.antiFouc).toEqual({
      present: true,
      beforeStylesheets: false,
    })

    const noStylesheets = inspectHtmlDocument(
      `<html><head>${DEFAULT_ANTI_FOUC_SCRIPT}</head><body></body></html>`,
    )
    expect(noStylesheets.antiFouc).toEqual({
      present: true,
      beforeStylesheets: true,
    })

    for (const invalidScript of [
      DEFAULT_ANTI_FOUC_SCRIPT.replace("<script>", "<script defer>"),
      DEFAULT_ANTI_FOUC_SCRIPT.replace("<script>", "<script async>"),
      DEFAULT_ANTI_FOUC_SCRIPT.replace("<script>", '<script type="module">'),
      DEFAULT_ANTI_FOUC_SCRIPT.replace(
        "<script>",
        '<script src="/assets/boot.js">',
      ),
    ]) {
      const inspected = inspectHtmlDocument(
        `<html><head>${invalidScript}</head><body></body></html>`,
      )
      expect(inspected.antiFouc).toEqual({
        present: false,
        beforeStylesheets: false,
      })
    }

    const bodyOnly = inspectHtmlDocument(
      `<html><head></head><body>${DEFAULT_ANTI_FOUC_SCRIPT}</body></html>`,
    )
    expect(bodyOnly.antiFouc).toEqual({
      present: false,
      beforeStylesheets: false,
    })
  })

  it("ignores malformed JSON-LD while preserving valid sibling JSON-LD blocks", () => {
    const html = [
      "<html><head>",
      '<script type="application/ld+json">{broken json</script>',
      '<script type="application/ld+json">{"@type": 123}</script>',
      '<script type="application/ld+json">{"@context":"https://schema.org","@type":"CollectionPage"}</script>',
      "</head><body></body></html>",
    ].join("")

    const result = inspectHtmlDocument(html)
    expect([...result.jsonLdTypes]).toEqual(["CollectionPage"])
  })

  it("maps relative HTML paths to canonical route paths and excludes non-public top-level directories", () => {
    expect(htmlRelPathToRoutePath("index.html")).toBe("/")
    expect(htmlRelPathToRoutePath("docs/index.html")).toBe("/docs")
    expect(htmlRelPathToRoutePath("docs/guides/hooks/index.html")).toBe(
      "/docs/guides/hooks",
    )
    expect(htmlRelPathToRoutePath("preview/alert-drawer.html")).toBe(
      "/preview/alert-drawer",
    )
    expect(htmlRelPathToRoutePath("assets/app.js")).toBeNull()
    expect([...EXCLUDED_PUBLIC_HTML_TOP_DIRS]).toEqual([
      "assets",
      "r",
      "og",
      "api",
      "preview",
      "404",
    ])
  })

  it("extracts internal <a href> targets and element id attributes across quoted, unquoted, multiline, and entity-encoded tags", () => {
    const html = [
      "<!doctype html>",
      '<html lang="en" id="doc-root">',
      "<head><title>Links</title></head>",
      '<body id="top">',
      '  <main id="main-content" data-id="ignored-data-id">',
      '    <h2 data-note="x > y" id="stock-overlays">Stock Overlays</h2>',
      '    <span id="legacy-alias" aria-hidden="true" />',
      '    <a title="a > b" href="/docs/components/adaptive#stock-overlays">Adaptive</a>',
      "    <A HREF='/playgrounds/adaptive?preset=a&amp;mode=b#stage'>Studio</A>",
      "    <a\n      id=inline-anchor\n      href=#stock-overlays\n    >Jump</a>",
      '    <a href="/docs/components/adaptive#stock-overlays">Duplicate link</a>',
      '    <a href="/llms.txt">LLMs</a>',
      '    <a href="relative/path">Relative</a>',
      '    <a id="no-href-anchor">No href</a>',
      '    <div id="">Empty id</div>',
      '    <a href="https://github.com/Jbmanllr/shadcn-extended">External</a>',
      '    <a href="http://example.com/foo">HTTP</a>',
      '    <a href="mailto:hi@example.com">Mail</a>',
      '    <a href="tel:+123456">Tel</a>',
      '    <a href="javascript:void(0)">JS</a>',
      '    <a href="//cdn.example/file">Protocol relative</a>',
      "  </main>",
      "</body>",
      "</html>",
    ].join("\n")

    const result = inspectHtmlDocument(html)

    expect(result.internalLinks).toEqual([
      "/docs/components/adaptive#stock-overlays",
      "/playgrounds/adaptive?preset=a&mode=b#stage",
      "#stock-overlays",
      "/llms.txt",
      "relative/path",
    ])
    expect([...result.elementIds]).toEqual([
      "doc-root",
      "top",
      "main-content",
      "stock-overlays",
      "legacy-alias",
      "inline-anchor",
      "no-href-anchor",
    ])
    expect(result.elementIds.has("ignored-data-id")).toBe(false)
    expect(result.elementIds.has("")).toBe(false)
  })

  it("ignores <a href> and id attributes inside comments, <script>, <style>, <textarea>, and nested <template> blocks", () => {
    const html = [
      "<!doctype html>",
      "<html>",
      "<head>",
      "  <title><a href='/in-title' id='id-in-title'>Title</a></title>",
      '  <style>.x::after { content: "<a href=/in-style id=id-in-style></a>"; }</style>',
      "</head>",
      "<body>",
      '  <!-- <a href="/in-comment" id="id-in-comment">comment</a> -->',
      '  <script>const html = "<a href=\\"/in-script\\" id=\\"id-in-script\\"></a><template>";</script>',
      '  <textarea><a href="/in-textarea" id="id-in-textarea">raw</a></textarea>',
      '  <template id="id-on-template">',
      '    <a href="/in-template-1" id="id-in-template-1">One</a>',
      "    <template>",
      '      <a href="/in-nested-template" id="id-in-nested-template">Nested</a>',
      '      <script>const decoy = "</template>";</script>',
      "    </template>",
      '    <a href="/in-template-2" id="id-in-template-2">Two</a>',
      "  </template>",
      '  <main id="real-main"><a href="/docs#real-main">Real</a></main>',
      "</body>",
      "</html>",
    ].join("\n")

    const result = inspectHtmlDocument(html)

    expect(result.internalLinks).toEqual(["/docs#real-main"])
    expect([...result.elementIds]).toEqual(["real-main"])
  })
})
