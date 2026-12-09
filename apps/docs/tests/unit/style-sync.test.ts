import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import vm from "node:vm"
import { createElement, isValidElement, type ReactElement } from "react"
import { Links } from "react-router"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  DOCS_DIR,
  getPinnedShadcnVersion,
  ROOT_DIR,
  sha256,
  SUPPORTED_STYLES,
  syncStyles,
  transformUpstreamStyleCss,
  verifySyncedStyles,
} from "../../scripts/sync-styles.mjs"
import { buildAntiFoucBootScript } from "../../src/lib/boot-script"
import { Layout as RootLayout } from "../../src/root"
import {
  applyDocsScopeToDocument,
  applySidebarVariantToDocument,
  applyStyleAttributesToDocument,
  normalizeSidebarVariant,
  normalizeStyleName,
  normalizeThemePreference,
  prefetchStyle,
  resolveDocsScope,
  resolveInitialPreferences,
  SIDEBAR_VARIANT_STORAGE_KEY,
  STYLE_STORAGE_KEY,
  swapStyleSheet,
  syncActiveQueryParams,
  THEME_STORAGE_KEY,
} from "../../src/lib/style-preference"

const tempDirs: string[] = []

function makeTempDir(prefix = "docs-style-unit-"): string {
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

interface MockElement {
  tagName: string
  rel: string
  as: string
  href: string
  sheet: Record<string, unknown> | null
  attributes: Map<string, string>
  listeners: Map<string, Set<() => void>>
  classSet: Set<string>
  styleProps: Map<string, string>
  colorScheme: string
  onload: (() => void) | null
  children: MockElement[]
  parent: MockElement | null
  setAttribute(name: string, value: string): void
  getAttribute(name: string): string | null
  hasAttribute(name: string): boolean
  addEventListener(event: string, cb: () => void): void
  removeEventListener(event: string, cb: () => void): void
  dispatchLoad(): void
  dispatchError(): void
  appendChild(child: MockElement): MockElement
  remove(): void
  querySelector(selector: string): MockElement | null
  querySelectorAll(selector: string): MockElement[]
  classList: {
    add(name: string): void
    remove(...names: string[]): void
    contains(name: string): boolean
  }
  style: {
    colorScheme: string
    setProperty(name: string, value: string): void
    getPropertyValue(name: string): string
  }
}

function createMockDom(pathname = "/") {
  const allLinks = new Set<MockElement>()

  function createEl(tagName: string): MockElement {
    const attributes = new Map<string, string>()
    const listeners = new Map<string, Set<() => void>>()
    const classSet = new Set<string>()
    const styleProps = new Map<string, string>()

    const el: MockElement = {
      tagName: tagName.toUpperCase(),
      rel: "",
      as: "",
      href: "",
      sheet: null,
      attributes,
      listeners,
      classSet,
      styleProps,
      colorScheme: "",
      onload: null,
      children: [],
      parent: null,
      setAttribute(name, value) {
        attributes.set(name, value)
      },
      getAttribute(name) {
        return attributes.get(name) ?? null
      },
      hasAttribute(name) {
        return attributes.has(name)
      },
      addEventListener(event, cb) {
        let set = listeners.get(event)
        if (!set) {
          set = new Set()
          listeners.set(event, set)
        }
        set.add(cb)
      },
      removeEventListener(event, cb) {
        listeners.get(event)?.delete(cb)
      },
      dispatchLoad() {
        el.sheet = {}
        el.onload?.()
        for (const cb of [...(listeners.get("load") ?? [])]) {
          cb()
        }
      },
      dispatchError() {
        for (const cb of [...(listeners.get("error") ?? [])]) {
          cb()
        }
      },
      appendChild(child) {
        child.parent = el
        el.children.push(child)
        if (child.tagName === "LINK") {
          allLinks.add(child)
        }
        return child
      },
      remove() {
        if (el.parent) {
          el.parent.children = el.parent.children.filter((c) => c !== el)
          el.parent = null
        }
        allLinks.delete(el)
      },
      querySelector(selector) {
        return el.querySelectorAll(selector)[0] ?? null
      },
      querySelectorAll(selector) {
        const attrMatch = /^link\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector)
        if (!attrMatch) {
          return []
        }
        const [, attrName, attrValue] = attrMatch
        return [...allLinks].filter((link) => {
          if (!link.hasAttribute(attrName)) {
            return false
          }
          return attrValue === undefined
            ? true
            : link.getAttribute(attrName) === attrValue
        })
      },
      classList: {
        add(name) {
          classSet.add(name)
        },
        remove(...names) {
          for (const name of names) {
            classSet.delete(name)
          }
        },
        contains(name) {
          return classSet.has(name)
        },
      },
      style: {
        get colorScheme() {
          return el.colorScheme
        },
        set colorScheme(value: string) {
          el.colorScheme = value
        },
        setProperty(name, value) {
          styleProps.set(name, value)
        },
        getPropertyValue(name) {
          return styleProps.get(name) ?? ""
        },
      },
    }

    return el
  }

  const head = createEl("head")
  const documentElement = createEl("html")

  const doc = {
    head,
    documentElement,
    location: { pathname },
    createElement(tagName: string) {
      return createEl(tagName)
    },
  }

  return {
    doc: doc as unknown as Document,
    head,
    documentElement,
    getStyleLinks: () =>
      head.children.filter((el) => el.hasAttribute("data-docs-style-sheet")),
    getPrefetchLinks: () =>
      head.children.filter((el) => el.hasAttribute("data-docs-style-prefetch")),
  }
}

describe("offline style sync and manifest guard", () => {
  it("verifies pinned shadcn version, 63-filename parity, SHA-256 checksums, and CSS/TSX invariants offline", () => {
    const result = verifySyncedStyles({ rootDir: ROOT_DIR, docsDir: DOCS_DIR })
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
    expect(result.primitivesCount).toBe(63)
    expect(result.stylesCount).toBe(SUPPORTED_STYLES.length)
    expect(result.checkedFiles).toBe(63 + SUPPORTED_STYLES.length)
  })

  it("detects checksum drift and filename parity mismatch offline", () => {
    const tempRoot = makeTempDir()
    const tempStockDir = path.join(tempRoot, "src", "components", "ui")
    const tempStyledDir = path.join(
      tempRoot,
      "apps",
      "docs",
      "src",
      "styled-ui",
    )
    const tempStylesDir = path.join(tempRoot, "apps", "docs", "src", "styles")

    fs.mkdirSync(tempStockDir, { recursive: true })
    fs.mkdirSync(tempStyledDir, { recursive: true })
    fs.mkdirSync(tempStylesDir, { recursive: true })

    fs.copyFileSync(
      path.join(ROOT_DIR, "package.json"),
      path.join(tempRoot, "package.json"),
    )

    for (const file of fs.readdirSync(
      path.join(ROOT_DIR, "src", "components", "ui"),
    )) {
      if (file.endsWith(".tsx")) {
        fs.copyFileSync(
          path.join(ROOT_DIR, "src", "components", "ui", file),
          path.join(tempStockDir, file),
        )
      }
    }

    for (const file of fs.readdirSync(
      path.join(DOCS_DIR, "src", "styled-ui"),
    )) {
      fs.copyFileSync(
        path.join(DOCS_DIR, "src", "styled-ui", file),
        path.join(tempStyledDir, file),
      )
    }

    for (const styleName of SUPPORTED_STYLES) {
      fs.copyFileSync(
        path.join(DOCS_DIR, "src", "styles", `style-${styleName}.css`),
        path.join(tempStylesDir, `style-${styleName}.css`),
      )
    }

    const tempDocsDir = path.join(tempRoot, "apps", "docs")
    expect(
      verifySyncedStyles({ rootDir: tempRoot, docsDir: tempDocsDir }).ok,
    ).toBe(true)

    // Tamper with one synced file -> checksum mismatch
    fs.appendFileSync(
      path.join(tempStyledDir, "button.tsx"),
      "\n// drift\n",
      "utf8",
    )
    const tamperedResult = verifySyncedStyles({
      rootDir: tempRoot,
      docsDir: tempDocsDir,
    })
    expect(tamperedResult.ok).toBe(false)
    expect(tamperedResult.errors.some((e) => e.includes("button.tsx"))).toBe(
      true,
    )
  })

  it("prunes unused .cn-* rules, strips translucent menus, converts close right-* to end-*, and wraps in @layer base", () => {
    const sampleCss = `
.style-lyra {
  .cn-dialog-close {
    @apply absolute top-2 right-2;
  }
  .cn-sheet-close {
    @apply absolute top-3 right-3;
  }
  .cn-menu-translucent {
    @apply bg-popover/70;
  }
  .cn-unused-widget {
    @apply p-4;
  }
}
`
    const output = transformUpstreamStyleCss(sampleCss, {
      styleName: "lyra",
      usedCnClasses: new Set([
        "cn-dialog-close",
        "cn-sheet-close",
        "cn-menu-translucent",
      ]),
    })

    expect(output).toContain('@reference "./theme.css";')
    expect(output).toContain("@layer base {")
    expect(output).toContain(".style-lyra {")
    expect(output).toContain("end-2")
    expect(output).toContain("end-3")
    expect(output).not.toContain("right-2")
    expect(output).not.toContain("right-3")
    expect(output).not.toContain("cn-menu-translucent")
    expect(output).not.toContain("cn-unused-widget")
  })

  it("preserves live selectors inside grouped selector lists and conditional at-rules while pruning unused ones", () => {
    const sampleCss = `
.style-lyra {
  .cn-button,
  .cn-unused-widget {
    @apply px-3 py-1.5;
  }
  .cn-button:is(.cn-badge, .cn-button), .cn-unused-other {
    @apply font-medium;
  }
  @media (min-width: 768px) {
    .cn-dialog-close,
    .cn-unused-media {
      @apply right-4;
    }
    .cn-unused-only {
      @apply hidden;
    }
  }
  @supports (backdrop-filter: blur(4px)) {
    .cn-sheet-close {
      @apply right-2;
    }
  }
  @container (min-width: 320px) {
    .cn-button {
      @apply text-sm;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cn-unused-motion {
      @apply transition-none;
    }
  }
}
`
    const output = transformUpstreamStyleCss(sampleCss, {
      styleName: "lyra",
      usedCnClasses: new Set([
        "cn-button",
        "cn-badge",
        "cn-dialog-close",
        "cn-sheet-close",
      ]),
    })

    expect(output).toContain(".cn-button {")
    expect(output).toContain(".cn-button:is(.cn-badge, .cn-button)")
    expect(output).not.toContain(".cn-unused-widget")
    expect(output).not.toContain(".cn-unused-other")
    expect(output).toContain("@media (min-width: 768px) {")
    expect(output).toContain(".cn-dialog-close {")
    expect(output).toContain("end-4")
    expect(output).not.toContain("right-4")
    expect(output).not.toContain(".cn-unused-media")
    expect(output).not.toContain(".cn-unused-only")
    expect(output).toContain("@supports (backdrop-filter: blur(4px)) {")
    expect(output).toContain("end-2")
    expect(output).not.toContain("right-2")
    expect(output).toContain("@container (min-width: 320px) {")
    expect(output).not.toContain("prefers-reduced-motion")
    expect(output).not.toContain(".cn-unused-motion")
  })

  it("normalizes CRLF line endings before hashing so clean CRLF checkouts pass sync:styles --check", () => {
    expect(sha256("line1\r\nline2\r\n")).toBe(sha256("line1\nline2\n"))

    const tempRoot = makeTempDir("docs-style-crlf-")
    const tempStockDir = path.join(tempRoot, "src", "components", "ui")
    const tempStyledDir = path.join(
      tempRoot,
      "apps",
      "docs",
      "src",
      "styled-ui",
    )
    const tempStylesDir = path.join(tempRoot, "apps", "docs", "src", "styles")

    fs.mkdirSync(tempStockDir, { recursive: true })
    fs.mkdirSync(tempStyledDir, { recursive: true })
    fs.mkdirSync(tempStylesDir, { recursive: true })

    fs.copyFileSync(
      path.join(ROOT_DIR, "package.json"),
      path.join(tempRoot, "package.json"),
    )

    for (const file of fs.readdirSync(
      path.join(ROOT_DIR, "src", "components", "ui"),
    )) {
      if (file.endsWith(".tsx")) {
        fs.copyFileSync(
          path.join(ROOT_DIR, "src", "components", "ui", file),
          path.join(tempStockDir, file),
        )
      }
    }

    for (const file of fs.readdirSync(
      path.join(DOCS_DIR, "src", "styled-ui"),
    )) {
      const content = fs.readFileSync(
        path.join(DOCS_DIR, "src", "styled-ui", file),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tempStyledDir, file),
        content.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"),
        "utf8",
      )
    }

    for (const styleName of SUPPORTED_STYLES) {
      const content = fs.readFileSync(
        path.join(DOCS_DIR, "src", "styles", `style-${styleName}.css`),
        "utf8",
      )
      fs.writeFileSync(
        path.join(tempStylesDir, `style-${styleName}.css`),
        content.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"),
        "utf8",
      )
    }

    const result = verifySyncedStyles({
      rootDir: tempRoot,
      docsDir: path.join(tempRoot, "apps", "docs"),
    })
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
  })

  it("rejects range operators and installed version skew in getPinnedShadcnVersion", () => {
    for (const rangeVersion of [
      "^4.23.1",
      "~4.23.1",
      "=4.23.1",
      "*",
      ">=4.23.1",
    ]) {
      const tempRoot = makeTempDir("docs-shadcn-range-")
      fs.writeFileSync(
        path.join(tempRoot, "package.json"),
        JSON.stringify({ devDependencies: { shadcn: rangeVersion } }),
        "utf8",
      )
      expect(() => getPinnedShadcnVersion(tempRoot)).toThrow(
        /exact|Invalid pinned "shadcn"/i,
      )
    }

    const skewRoot = makeTempDir("docs-shadcn-skew-")
    fs.writeFileSync(
      path.join(skewRoot, "package.json"),
      JSON.stringify({ devDependencies: { shadcn: "4.99.0" } }),
      "utf8",
    )
    expect(() => getPinnedShadcnVersion(skewRoot)).toThrow(
      /does not match installed/i,
    )

    const localSkewRoot = makeTempDir("docs-shadcn-local-skew-")
    fs.writeFileSync(
      path.join(localSkewRoot, "package.json"),
      JSON.stringify({ devDependencies: { shadcn: "4.23.1" } }),
      "utf8",
    )
    fs.mkdirSync(path.join(localSkewRoot, "node_modules", "shadcn"), {
      recursive: true,
    })
    fs.writeFileSync(
      path.join(localSkewRoot, "node_modules", "shadcn", "package.json"),
      JSON.stringify({ name: "shadcn", version: "4.24.0" }),
      "utf8",
    )
    expect(() => getPinnedShadcnVersion(localSkewRoot)).toThrow(
      /does not match installed/i,
    )
  })

  it("validates TSX and CSS invariants in syncStyles before unlinking or overwriting tracked mirror files", async () => {
    const tempRoot = makeTempDir("docs-sync-atomic-")
    const tempStockDir = path.join(tempRoot, "src", "components", "ui")
    const tempDocsDir = path.join(tempRoot, "apps", "docs")
    const tempStyledDir = path.join(tempDocsDir, "src", "styled-ui")
    const tempStylesDir = path.join(tempDocsDir, "src", "styles")

    fs.mkdirSync(tempStockDir, { recursive: true })
    fs.mkdirSync(tempStyledDir, { recursive: true })
    fs.mkdirSync(tempStylesDir, { recursive: true })

    fs.copyFileSync(
      path.join(ROOT_DIR, "package.json"),
      path.join(tempRoot, "package.json"),
    )
    fs.writeFileSync(
      path.join(tempStockDir, "dialog.tsx"),
      "export function Dialog() { return null }\n",
      "utf8",
    )

    const originalDialog = "// pristine tracked dialog\n"
    const originalStale = "// pristine stale file that must not be unlinked\n"
    const originalStyle = "/* pristine tracked nova style */\n"
    const originalManifest = '{"shadcnVersion":"pristine"}\n'

    fs.writeFileSync(
      path.join(tempStyledDir, "dialog.tsx"),
      originalDialog,
      "utf8",
    )
    fs.writeFileSync(
      path.join(tempStyledDir, "stale.tsx"),
      originalStale,
      "utf8",
    )
    fs.writeFileSync(
      path.join(tempStylesDir, "style-nova.css"),
      originalStyle,
      "utf8",
    )
    fs.writeFileSync(
      path.join(tempStyledDir, ".sync-manifest.json"),
      originalManifest,
      "utf8",
    )

    const badFetch = async (url: string): Promise<string> => {
      if (url.endsWith("/dialog.tsx")) {
        return [
          'import * as DialogPrimitive from "@radix-ui/react-dialog"',
          'export function Dialog() { return <div className="cn-dialog-close cn-sheet-close">{String(Boolean(DialogPrimitive))}</div> }',
        ].join("\n")
      }
      const match = /style-([a-z]+)\.css$/.exec(url)
      const style = match?.[1] ?? "nova"
      return `.style-${style} {\n  .cn-dialog-close { @apply right-2; }\n  .cn-sheet-close { @apply right-2; }\n}\n`
    }

    await expect(
      syncStyles({
        rootDir: tempRoot,
        docsDir: tempDocsDir,
        fetchText: badFetch,
      }),
    ).rejects.toThrow(/@radix-ui/i)

    expect(
      fs.readFileSync(path.join(tempStyledDir, "dialog.tsx"), "utf8"),
    ).toBe(originalDialog)
    expect(fs.readFileSync(path.join(tempStyledDir, "stale.tsx"), "utf8")).toBe(
      originalStale,
    )
    expect(
      fs.readFileSync(path.join(tempStylesDir, "style-nova.css"), "utf8"),
    ).toBe(originalStyle)
    expect(
      fs.readFileSync(path.join(tempStyledDir, ".sync-manifest.json"), "utf8"),
    ).toBe(originalManifest)
  })

  it("declares --radius-sm through --radius-4xl runtime tokens in app.css across :root, preview surfaces, and root-scoped routes", () => {
    const appCss = fs.readFileSync(
      path.join(DOCS_DIR, "src", "app.css"),
      "utf8",
    )
    const radiusScale = [
      "--radius-sm: calc(var(--radius) * 0.6);",
      "--radius-md: calc(var(--radius) * 0.8);",
      "--radius-lg: var(--radius);",
      "--radius-xl: calc(var(--radius) * 1.4);",
      "--radius-2xl: calc(var(--radius) * 1.8);",
      "--radius-3xl: calc(var(--radius) * 2.2);",
      "--radius-4xl: calc(var(--radius) * 2.6);",
    ]

    for (const declaration of radiusScale) {
      const occurrences = appCss.split(declaration).length - 1
      expect(
        occurrences,
        `expected ${declaration} in :root, .docs-preview-surface, and html[data-docs-scope="root"]`,
      ).toBe(3)
    }
  })

  it("declares every custom property referenced without fallback in source style-*.css stylesheets", () => {
    const appCss = fs.readFileSync(
      path.join(DOCS_DIR, "src", "app.css"),
      "utf8",
    )
    const stripCssComments = (css: string): string =>
      css.replace(/\/\*[\s\S]*?\*\//g, "")

    const collectDeclaredVars = (css: string): Set<string> => {
      const declared = new Set<string>()
      const cleaned = stripCssComments(css)
      for (const m of cleaned.matchAll(
        /(?:^|[{;,\s[])(--[A-Za-z0-9_-]+)\s*:/g,
      )) {
        if (m[1]) declared.add(m[1])
      }
      for (const m of cleaned.matchAll(/@property\s+(--[A-Za-z0-9_-]+)\b/g)) {
        if (m[1]) declared.add(m[1])
      }
      return declared
    }

    const collectUnfallbackVars = (css: string): Set<string> => {
      const cleaned = stripCssComments(css)
      const referenced = new Set<string>()

      // 1. Balanced scan of var(--name) calls (including nested inner var() without fallback)
      for (const m of cleaned.matchAll(/\bvar\(\s*(--[A-Za-z0-9_-]+)/g)) {
        const name = m[1]
        if (!name || m.index === undefined) continue
        let depth = 1
        let hasTopLevelComma = false
        for (
          let i = m.index + m[0].length;
          i < cleaned.length && depth > 0;
          i += 1
        ) {
          const ch = cleaned[i]
          if (ch === "(") depth += 1
          else if (ch === ")") depth -= 1
          else if (ch === "," && depth === 1) {
            hasTopLevelComma = true
            break
          }
        }
        if (!hasTopLevelComma) {
          referenced.add(name)
        }
      }

      // 2. Tailwind v4 utility shorthand `(--custom-prop)` (e.g. `p-(--card-spacing)`)
      for (const m of cleaned.matchAll(
        /(?<![A-Za-z0-9_-])-\(\s*(--[A-Za-z0-9_-]+)\s*\)/g,
      )) {
        if (m[1]) referenced.add(m[1])
      }

      // 3. Tailwind v4 `--spacing(...)` function relies on runtime `--spacing`
      if (/--spacing\(/.test(cleaned)) {
        referenced.add("--spacing")
      }

      return referenced
    }

    // Base UI Positioner sets runtime CSS variables inline on positioned popups
    // (such as `--available-height` consumed by stock `.cn-combobox-list`).
    const BASE_UI_RUNTIME_POSITIONER_VARS = new Set(["--available-height"])

    const appDeclared = collectDeclaredVars(appCss)
    for (const styleName of SUPPORTED_STYLES) {
      const cssPath = path.join(
        DOCS_DIR,
        "src",
        "styles",
        `style-${styleName}.css`,
      )
      const styleCss = fs.readFileSync(cssPath, "utf8")
      const available = new Set([
        ...appDeclared,
        ...collectDeclaredVars(styleCss),
        ...BASE_UI_RUNTIME_POSITIONER_VARS,
      ])
      const undeclared = [...collectUnfallbackVars(styleCss)]
        .filter((name) => !available.has(name))
        .sort()
      expect(
        undeclared,
        `style-${styleName}.css references undeclared unfallback custom properties`,
      ).toEqual([])
    }
  })

  it("scans src/lib/highlighter.tsx in app.css for Shiki color utilities, WCAG AA code-block contrast, and Sonner portal scoping", async () => {
    interface TailwindCompileResult {
      sources: ReadonlyArray<{
        base: string
        pattern: string
        negated: boolean
      }>
      build(candidates: readonly string[]): string
    }
    interface TailwindNodeApi {
      compile(
        css: string,
        opts: {
          from: string
          base: string
          onDependency: (path: string) => void
        },
      ): Promise<TailwindCompileResult>
    }
    interface TailwindOxideApi {
      Scanner: new (opts: {
        sources: ReadonlyArray<{
          base: string
          pattern: string
          negated: boolean
        }>
      }) => { scan(): string[] }
    }

    const reqFromDocs = createRequire(path.join(DOCS_DIR, "package.json"))
    const reqFromTwVite = createRequire(
      reqFromDocs.resolve("@tailwindcss/vite"),
    )
    const twNode: TailwindNodeApi = await import(
      pathToFileURL(reqFromTwVite.resolve("@tailwindcss/node")).href
    )
    const twOxide: TailwindOxideApi = await import(
      pathToFileURL(reqFromTwVite.resolve("@tailwindcss/oxide")).href
    )

    const appCssPath = path.join(DOCS_DIR, "src", "app.css")
    const compiled = await twNode.compile(fs.readFileSync(appCssPath, "utf8"), {
      from: appCssPath,
      base: path.dirname(appCssPath),
      onDependency() {},
    })

    const scanner = new twOxide.Scanner({ sources: compiled.sources })
    const candidates = scanner.scan()

    expect(candidates).toContain("text-(--shiki-light)")
    expect(candidates).toContain("dark:text-(--shiki-dark)")

    const css = compiled.build(candidates)
    expect(css).toMatch(
      /\.text-\\\(--shiki-light\\\)\s*\{[^}]*color:\s*var\(--shiki-light\)/,
    )
    expect(css).toMatch(
      /\.dark\\:text-\\\(--shiki-dark\\\):is\(\.dark \*\)\s*\{[^}]*color:\s*var\(--shiki-dark\)/,
    )

    // WCAG AA contrast overrides apply to stock <CodeBlockContent> in both light and dark modes.
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#6A737D"\s+i\][\s\S]*?--shiki-light:\s*#57606a;\s*color:\s*#57606a;/,
    )
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#E36209"\s+i\][\s\S]*?--shiki-light:\s*#b34700;\s*color:\s*#b34700;/,
    )
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#22863A"\s+i\][\s\S]*?--shiki-light:\s*#1a7f37;\s*color:\s*#1a7f37;/,
    )
    expect(css).toMatch(
      /html\.dark\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#6A737D"\s+i\][\s\S]*?--shiki-dark:\s*#8b949e;\s*color:\s*#8b949e;/,
    )

    // Sonner toaster portals inherit active style typography and radius tokens.
    expect(css).toMatch(
      /\[data-sonner-toaster\][^{]*\{[^}]*--docs-active-font-sans:\s*var\(\s*--docs-style-font-sans[^}]*--radius:\s*var\(\s*--docs-style-radius[^}]*font-family:\s*var\(--docs-active-font-sans\)/,
    )
  })
})

describe("style and theme URL/storage resolution", () => {
  it("normalizes short and base-* style slugs and theme preferences", () => {
    expect(normalizeStyleName("nova")).toBe("nova")
    expect(normalizeStyleName("base-lyra")).toBe("lyra")
    expect(normalizeStyleName("  BASE-MAIA  ")).toBe("maia")
    expect(normalizeStyleName("unknown")).toBeNull()
    expect(normalizeStyleName(null)).toBeNull()

    expect(normalizeThemePreference("DARK")).toBe("dark")
    expect(normalizeThemePreference("light")).toBe("light")
    expect(normalizeThemePreference("system")).toBe("system")
    expect(normalizeThemePreference("midnight")).toBeNull()

    expect(normalizeSidebarVariant("sidebar")).toBe("sidebar")
    expect(normalizeSidebarVariant("  FLOATING ")).toBe("floating")
    expect(normalizeSidebarVariant("Inset")).toBe("inset")
    expect(normalizeSidebarVariant("dock")).toBeNull()
    expect(normalizeSidebarVariant(null)).toBeNull()
  })

  it("resolves URL -> localStorage -> default precedence and normalizes active query via history.replaceState", () => {
    const store = new Map<string, string>([
      [STYLE_STORAGE_KEY, "vega"],
      [THEME_STORAGE_KEY, "light"],
      [SIDEBAR_VARIANT_STORAGE_KEY, "floating"],
    ])
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    }

    expect(
      resolveInitialPreferences({
        search: "?style=base-lyra&theme=DARK&sidebar=INSET",
        storage,
      }),
    ).toMatchObject({
      style: "lyra",
      theme: "dark",
      sidebarVariant: "inset",
      styleFromQuery: true,
      themeFromQuery: true,
      sidebarVariantFromQuery: true,
    })

    expect(resolveInitialPreferences({ search: "", storage })).toMatchObject({
      style: "vega",
      theme: "light",
      sidebarVariant: "floating",
      styleFromQuery: false,
      themeFromQuery: false,
      sidebarVariantFromQuery: false,
    })

    expect(
      resolveInitialPreferences({ search: "", storage: null }),
    ).toMatchObject({
      style: "nova",
      theme: "system",
      sidebarVariant: "sidebar",
    })

    const replaceState = vi.fn()
    const changed = syncActiveQueryParams({
      style: "lyra",
      theme: "dark",
      sidebarVariant: "inset",
      location: {
        pathname: "/docs",
        search: "?style=base-lyra&theme=DARK&sidebar=FLOATING",
        hash: "#section",
      },
      history: { state: null, replaceState },
    })
    expect(changed).toBe(true)
    expect(replaceState).toHaveBeenCalledWith(
      null,
      "",
      "/docs?style=lyra&theme=dark&sidebar=inset#section",
    )

    const dom = createMockDom("/docs")
    applySidebarVariantToDocument("inset", { doc: dom.doc })
    expect(dom.documentElement.getAttribute("data-sidebar-variant")).toBe(
      "inset",
    )

    // /preview/* routes must not rewrite their URL query params
    const previewReplace = vi.fn()
    expect(
      syncActiveQueryParams({
        style: "lyra",
        location: { pathname: "/preview/dialog", search: "?style=base-lyra" },
        history: { state: null, replaceState: previewReplace },
      }),
    ).toBe(false)
    expect(previewReplace).not.toHaveBeenCalled()
  })

  it("resolves host vs root scope for docs, preview, and playground routes and updates scope without clobbering active style", () => {
    expect(resolveDocsScope("/")).toBe("host")
    expect(resolveDocsScope("/docs/components/adaptive-dialog")).toBe("host")
    expect(resolveDocsScope("/components")).toBe("host")
    expect(resolveDocsScope("/preview/adaptive-dialog-demo")).toBe("root")
    expect(resolveDocsScope("/playgrounds/navbar")).toBe("root")

    const dom = createMockDom("/playgrounds/navbar")
    applyStyleAttributesToDocument("vega", { doc: dom.doc, scope: "host" })
    applyDocsScopeToDocument("/playgrounds/navbar", { doc: dom.doc })
    expect(dom.documentElement.getAttribute("data-docs-scope")).toBe("root")
    expect(dom.documentElement.getAttribute("data-style")).toBe("vega")
    expect(dom.documentElement.classList.contains("style-vega")).toBe(true)

    applyDocsScopeToDocument("/docs/components/adaptive-dialog", {
      doc: dom.doc,
    })
    expect(dom.documentElement.getAttribute("data-docs-scope")).toBe("host")
    expect(dom.documentElement.getAttribute("data-style")).toBe("vega")
  })
})

describe("atomic stylesheet swap, prefetch, and anti-FOUC boot script", () => {
  const urls = {
    vega: "/assets/style-vega.css",
    maia: "/assets/style-maia.css",
    lyra: "/assets/style-lyra.css",
    mira: "/assets/style-mira.css",
  }

  it("prefetches lazy stylesheets idempotently and skips eager nova", () => {
    const dom = createMockDom("/")
    prefetchStyle("nova", urls, dom.doc)
    expect(dom.getPrefetchLinks()).toHaveLength(0)

    prefetchStyle("lyra", urls, dom.doc)
    prefetchStyle("lyra", urls, dom.doc)
    expect(dom.getPrefetchLinks()).toHaveLength(1)
    expect(dom.getPrefetchLinks()[0]?.href).toBe("/assets/style-lyra.css")
  })

  it("waits for onload before removing previous lazy stylesheet and prevents stale race overrides", async () => {
    const dom = createMockDom("/")

    const p1 = swapStyleSheet("vega", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("vega", { doc: dom.doc }),
    })
    expect(dom.getStyleLinks()).toHaveLength(1)
    dom.getStyleLinks()[0]?.dispatchLoad()
    await p1
    expect(dom.documentElement.classList.contains("style-vega")).toBe(true)

    // Start switching to maia, then immediately switch to lyra before maia loads
    const p2 = swapStyleSheet("maia", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("maia", { doc: dom.doc }),
    })
    const p3 = swapStyleSheet("lyra", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("lyra", { doc: dom.doc }),
    })

    // While maia and lyra are still loading, vega stylesheet remains mounted (zero unstyled flash)
    expect(
      dom.getStyleLinks().map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["vega", "maia", "lyra"])
    expect(dom.documentElement.classList.contains("style-vega")).toBe(true)

    // Maia loads late -> must be discarded without removing vega or switching to maia
    const maiaLink = dom
      .getStyleLinks()
      .find((l) => l.getAttribute("data-docs-style-sheet") === "maia")
    maiaLink?.dispatchLoad()
    await p2
    expect(dom.documentElement.classList.contains("style-maia")).toBe(false)

    // Lyra loads -> applies style-lyra and removes vega
    const lyraLink = dom
      .getStyleLinks()
      .find((l) => l.getAttribute("data-docs-style-sheet") === "lyra")
    lyraLink?.dispatchLoad()
    await p3

    expect(
      dom.getStyleLinks().map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["lyra"])
    expect(dom.documentElement.classList.contains("style-lyra")).toBe(true)
    expect(dom.documentElement.classList.contains("style-vega")).toBe(false)

    // Switching back to eager nova removes lazy link cleanly
    await swapStyleSheet("nova", urls, {
      doc: dom.doc,
      onBeforeRemovePrevious: () =>
        applyStyleAttributesToDocument("nova", { doc: dom.doc }),
    })
    expect(dom.getStyleLinks()).toHaveLength(0)
    expect(dom.documentElement.classList.contains("style-nova")).toBe(true)
  })

  it("runs inline anti-FOUC boot script before first paint on host and /preview/* routes", () => {
    const scriptSource = buildAntiFoucBootScript(urls)

    // Case 1: Host page with ?style=base-lyra&theme=dark&sidebar=INSET
    const hostDom = createMockDom("/docs/components/adaptive-dialog")
    const hostStorage = new Map<string, string>()
    const hostReplaceState = vi.fn()
    vm.runInNewContext(scriptSource, {
      document: hostDom.doc,
      window: {
        location: {
          pathname: "/docs/components/adaptive-dialog",
          search: "?style=base-lyra&theme=dark&sidebar=INSET",
          hash: "",
        },
        history: { state: null, replaceState: hostReplaceState },
        matchMedia: () => ({ matches: false }),
      },
      localStorage: {
        getItem: (k: string) => hostStorage.get(k) ?? null,
        setItem: (k: string, v: string) => hostStorage.set(k, v),
      },
      URLSearchParams,
    })

    expect(hostDom.documentElement.classList.contains("dark")).toBe(true)
    expect(hostDom.documentElement.style.colorScheme).toBe("dark")
    expect(hostDom.documentElement.classList.contains("style-lyra")).toBe(true)
    expect(hostDom.documentElement.getAttribute("data-style")).toBe("lyra")
    expect(hostDom.documentElement.getAttribute("data-sidebar-variant")).toBe(
      "inset",
    )
    expect(hostDom.documentElement.getAttribute("data-docs-scope")).toBe("host")
    expect(
      hostDom.documentElement.style.getPropertyValue("--docs-style-radius"),
    ).toBe("0rem")
    expect(hostStorage.get(STYLE_STORAGE_KEY)).toBe("lyra")
    expect(hostStorage.get(THEME_STORAGE_KEY)).toBe("dark")
    expect(hostStorage.get(SIDEBAR_VARIANT_STORAGE_KEY)).toBe("inset")
    expect(hostReplaceState).toHaveBeenCalledWith(
      null,
      "",
      "/docs/components/adaptive-dialog?style=lyra&theme=dark&sidebar=inset",
    )
    expect(
      hostDom
        .getStyleLinks()
        .map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["lyra"])

    // Case 2: /preview/* route with ?style=maia&theme=light&dir=rtl&sidebar=floating must not mutate host localStorage
    const previewDom = createMockDom("/preview/adaptive-dialog-demo")
    const previewStorage = new Map<string, string>([
      [STYLE_STORAGE_KEY, "nova"],
      [THEME_STORAGE_KEY, "dark"],
      [SIDEBAR_VARIANT_STORAGE_KEY, "sidebar"],
    ])
    const previewReplaceState = vi.fn()
    vm.runInNewContext(scriptSource, {
      document: previewDom.doc,
      window: {
        location: {
          pathname: "/preview/adaptive-dialog-demo",
          search: "?style=maia&theme=light&dir=rtl&sidebar=floating",
          hash: "",
        },
        history: { state: null, replaceState: previewReplaceState },
        matchMedia: () => ({ matches: true }),
      },
      localStorage: {
        getItem: (k: string) => previewStorage.get(k) ?? null,
        setItem: (k: string, v: string) => previewStorage.set(k, v),
      },
      URLSearchParams,
    })

    expect(previewDom.documentElement.classList.contains("light")).toBe(true)
    expect(previewDom.documentElement.style.colorScheme).toBe("light")
    expect(previewDom.documentElement.classList.contains("style-maia")).toBe(
      true,
    )
    expect(previewDom.documentElement.getAttribute("data-docs-scope")).toBe(
      "root",
    )
    expect(previewDom.documentElement.getAttribute("dir")).toBe("rtl")
    expect(previewStorage.get(STYLE_STORAGE_KEY)).toBe("nova")
    expect(previewStorage.get(THEME_STORAGE_KEY)).toBe("dark")
    expect(previewStorage.get(SIDEBAR_VARIANT_STORAGE_KEY)).toBe("sidebar")
    expect(previewReplaceState).not.toHaveBeenCalled()
    expect(
      previewDom
        .getStyleLinks()
        .map((l) => l.getAttribute("data-docs-style-sheet")),
    ).toEqual(["maia"])
  })

  it("places a blocking synchronous anti-FOUC inline <script> inside <head> before <Links /> and <body>", () => {
    const rootTree = RootLayout({
      children: createElement("main", null, "Docs"),
    }) as ReactElement<{ readonly children: unknown }>

    expect(isValidElement(rootTree)).toBe(true)
    expect(rootTree.type).toBe("html")

    const htmlChildren = (
      Array.isArray(rootTree.props.children)
        ? rootTree.props.children
        : [rootTree.props.children]
    ).filter((child): child is ReactElement<{ readonly children?: unknown }> =>
      isValidElement(child),
    )

    const headIdx = htmlChildren.findIndex((child) => child.type === "head")
    const bodyIdx = htmlChildren.findIndex((child) => child.type === "body")
    expect(headIdx).toBeGreaterThanOrEqual(0)
    expect(bodyIdx).toBeGreaterThan(headIdx)

    const headEl = htmlChildren[headIdx]!
    const headChildren = (
      Array.isArray(headEl.props.children)
        ? headEl.props.children
        : [headEl.props.children]
    ).filter((child): child is ReactElement<Record<string, unknown>> =>
      isValidElement(child),
    )

    const scriptIdx = headChildren.findIndex((child) => child.type === "script")
    const linksIdx = headChildren.findIndex((child) => child.type === Links)
    expect(scriptIdx).toBeGreaterThanOrEqual(0)
    expect(linksIdx).toBeGreaterThan(scriptIdx)

    const scriptEl = headChildren[scriptIdx]!
    expect(scriptEl.props.async).toBeUndefined()
    expect(scriptEl.props.defer).toBeUndefined()
    expect(scriptEl.props.type).toBeUndefined()
    expect(scriptEl.props.src).toBeUndefined()

    const inlineHtml = (
      scriptEl.props.dangerouslySetInnerHTML as
        { readonly __html?: string } | undefined
    )?.__html
    expect(typeof inlineHtml).toBe("string")
    expect(inlineHtml).toContain("data-style")
    expect(inlineHtml).toContain("style-")

    // Confirm the actual inline script rendered by Layout applies ?style=lyra&theme=dark before hydration.
    const dom = createMockDom("/")
    const storage = new Map<string, string>()
    vm.runInNewContext(inlineHtml!, {
      document: dom.doc,
      window: {
        location: {
          pathname: "/",
          search: "?style=lyra&theme=dark",
          hash: "",
        },
        history: { state: null, replaceState: vi.fn() },
        matchMedia: () => ({ matches: false }),
      },
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
      },
      URLSearchParams,
    })
    expect(dom.documentElement.classList.contains("dark")).toBe(true)
    expect(dom.documentElement.classList.contains("style-lyra")).toBe(true)
  })
})
