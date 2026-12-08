import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import ts from "typescript"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  CATALOG_COMPONENTS,
  CATALOG_STATS,
  type PrimaryCategory,
} from "../../src/.generated/catalog"
import {
  ComponentCard,
  getComponentCliCommand,
  readPersistedPackageManager,
} from "../../src/components/component-card"
import {
  ALL_VIGNETTE_SLUGS,
  observeVignettePreload,
  resetVignettePreloadForTest,
  VIGNETTE_SLUGS_BY_CATEGORY,
  VignetteFrame,
} from "../../src/components/vignettes"
import {
  MENU_VIGNETTE_SLUGS,
  MenuVignette,
} from "../../src/components/vignettes/menus"
import {
  NAVIGATION_VIGNETTE_SLUGS,
  NavigationVignette,
} from "../../src/components/vignettes/navigation"
import {
  OVERLAY_VIGNETTE_SLUGS,
  OverlayVignette,
} from "../../src/components/vignettes/overlays"
import {
  PICKER_VIGNETTE_SLUGS,
  PickerVignette,
} from "../../src/components/vignettes/pickers"
import {
  applyBookmarksStorageEvent,
  clearBookmarks,
  getBookmarksSnapshot,
  getServerBookmarksSnapshot,
  parseBookmarksJson,
  readBookmarks,
  resetBookmarksStoreForTest,
  subscribeBookmarks,
  toggleBookmark,
  toggleBookmarkInList,
  writeBookmarks,
} from "../../src/lib/bookmarks"
import {
  BOOKMARKS_STORAGE_KEY,
  PM_STORAGE_KEY,
  type StorageLike,
} from "../../src/lib/style-preference"
import {
  buildCategoryPills,
  DEFAULT_CATALOG_FILTER,
  filterCatalogComponents,
  getCategoryCounts,
  hasActiveCatalogFilters,
  sortCatalogComponents,
} from "../../src/routes/components"

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url))
const VIGNETTES_DIR = path.resolve(TEST_DIR, "../../src/components/vignettes")

const FORBIDDEN_LANDMARK_TAGS = new Set([
  "header",
  "nav",
  "main",
  "aside",
  "footer",
])
const FORBIDDEN_HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"])
const FORBIDDEN_INTERACTIVE_TAGS = new Set([
  "button",
  "a",
  "input",
  "select",
  "textarea",
])
const FORBIDDEN_LANDMARK_ROLES = new Set([
  "navigation",
  "banner",
  "main",
  "complementary",
  "contentinfo",
  "region",
  "heading",
])
const FORBIDDEN_IDENTIFIERS = new Set([
  "createPortal",
  "NavbarProvider",
  "ResponsiveProvider",
  "KeyboardShortcutProvider",
  "useKeyboardShortcut",
  "registerShortcut",
  "useMediaQuery",
  "matchMedia",
])
const FORBIDDEN_MEMBER_PROPERTIES = new Set(["Portal", "addEventListener"])

interface AstViolation {
  readonly file: string
  readonly kind: string
  readonly detail: string
}

function unwrapExpression(node: ts.Expression): ts.Expression {
  let current = node
  while (true) {
    if (
      ts.isParenthesizedExpression(current) ||
      ts.isAsExpression(current) ||
      ts.isTypeAssertionExpression(current) ||
      ts.isSatisfiesExpression(current) ||
      ts.isNonNullExpression(current)
    ) {
      current = current.expression
      continue
    }
    return current
  }
}

function collectParamNames(node: ts.Node): string[] {
  const names: string[] = []
  if (
    ts.isFunctionLike(node) &&
    "parameters" in node &&
    Array.isArray(node.parameters)
  ) {
    for (const param of node.parameters) {
      const walkBinding = (binding: ts.BindingName) => {
        if (ts.isIdentifier(binding)) {
          names.push(binding.text)
        } else if (
          ts.isObjectBindingPattern(binding) ||
          ts.isArrayBindingPattern(binding)
        ) {
          for (const el of binding.elements) {
            if (ts.isBindingElement(el)) {
              walkBinding(el.name)
            }
          }
        }
      }
      walkBinding(param.name)
    }
  }
  return names
}

function resolveStaticValue(
  expr: ts.Expression,
  scopes: Array<Map<string, ts.Expression | null>>,
): string | number | null {
  const unwrapped = unwrapExpression(expr)
  if (
    ts.isStringLiteral(unwrapped) ||
    ts.isNoSubstitutionTemplateLiteral(unwrapped)
  ) {
    return unwrapped.text
  }
  if (ts.isNumericLiteral(unwrapped)) {
    return Number(unwrapped.text)
  }
  if (ts.isPrefixUnaryExpression(unwrapped)) {
    const inner = resolveStaticValue(unwrapped.operand, scopes)
    if (
      typeof inner === "number" &&
      unwrapped.operator === ts.SyntaxKind.MinusToken
    ) {
      return -inner
    }
  }
  if (ts.isIdentifier(unwrapped)) {
    for (let i = scopes.length - 1; i >= 0; i -= 1) {
      const scope = scopes[i]
      if (scope?.has(unwrapped.text)) {
        const bound = scope.get(unwrapped.text)
        if (!bound) {
          return null
        }
        return resolveStaticValue(bound, scopes.slice(0, i + 1))
      }
    }
  }
  if (ts.isElementAccessExpression(unwrapped) && unwrapped.argumentExpression) {
    const target = unwrapExpression(unwrapped.expression)
    const index = resolveStaticValue(unwrapped.argumentExpression, scopes)
    if (
      ts.isArrayLiteralExpression(target) &&
      typeof index === "number" &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < target.elements.length
    ) {
      const el = target.elements[index]
      if (el && !ts.isSpreadElement(el)) {
        return resolveStaticValue(el, scopes)
      }
    }
  }
  return null
}

function getJsxTagName(tagName: ts.JsxTagNameExpression): string {
  if (ts.isIdentifier(tagName)) {
    return tagName.text
  }
  if (ts.isPropertyAccessExpression(tagName)) {
    return `${getJsxTagName(tagName.expression)}.${tagName.name.text}`
  }
  return tagName.getText()
}

function scanVignetteAst(
  fileName: string,
  sourceText: string,
): readonly AstViolation[] {
  const scriptKind = fileName.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(
    fileName,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    scriptKind,
  )

  const violations: AstViolation[] = []
  const scopes: Array<Map<string, ts.Expression | null>> = [new Map()]

  const recordDeclarations = (
    container: ts.Node,
    scope: Map<string, ts.Expression | null>,
  ) => {
    const visitLocal = (node: ts.Node) => {
      if (node !== container && (ts.isBlock(node) || ts.isFunctionLike(node))) {
        return
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        scope.set(node.name.text, node.initializer ?? null)
      }
      ts.forEachChild(node, visitLocal)
    }
    ts.forEachChild(container, visitLocal)
  }

  recordDeclarations(sourceFile, scopes[0]!)

  const visit = (node: ts.Node) => {
    const isScopeBoundary =
      node !== sourceFile && (ts.isBlock(node) || ts.isFunctionLike(node))

    if (isScopeBoundary) {
      const nextScope = new Map<string, ts.Expression | null>()
      for (const paramName of collectParamNames(node)) {
        nextScope.set(paramName, null)
      }
      recordDeclarations(node, nextScope)
      scopes.push(nextScope)
    }

    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = getJsxTagName(node.tagName)
      const lowerTag = tag.toLowerCase()

      if (FORBIDDEN_LANDMARK_TAGS.has(lowerTag)) {
        violations.push({
          file: fileName,
          kind: "landmark-tag",
          detail: `<${tag}>`,
        })
      }
      if (FORBIDDEN_HEADING_TAGS.has(lowerTag)) {
        violations.push({
          file: fileName,
          kind: "heading-tag",
          detail: `<${tag}>`,
        })
      }
      if (FORBIDDEN_INTERACTIVE_TAGS.has(lowerTag)) {
        violations.push({
          file: fileName,
          kind: "interactive-tag",
          detail: `<${tag}>`,
        })
      }
      if (tag === "Portal" || tag.endsWith(".Portal")) {
        violations.push({
          file: fileName,
          kind: "portal",
          detail: `<${tag}>`,
        })
      }
      if (FORBIDDEN_IDENTIFIERS.has(tag)) {
        violations.push({
          file: fileName,
          kind: "forbidden-provider",
          detail: `<${tag}>`,
        })
      }

      for (const attr of node.attributes.properties) {
        if (!ts.isJsxAttribute(attr) || !ts.isIdentifier(attr.name)) {
          continue
        }
        const attrName = attr.name.text
        if (attrName === "onKeyDown" || attrName === "onKeyUp") {
          violations.push({
            file: fileName,
            kind: "keyboard-listener",
            detail: attrName,
          })
        }

        if (attrName === "role" && attr.initializer) {
          let roleValue: string | number | null = null
          if (ts.isStringLiteral(attr.initializer)) {
            roleValue = attr.initializer.text
          } else if (
            ts.isJsxExpression(attr.initializer) &&
            attr.initializer.expression
          ) {
            roleValue = resolveStaticValue(attr.initializer.expression, scopes)
          }
          if (
            typeof roleValue === "string" &&
            FORBIDDEN_LANDMARK_ROLES.has(roleValue.toLowerCase())
          ) {
            violations.push({
              file: fileName,
              kind: "landmark-role",
              detail: `role="${roleValue}"`,
            })
          }
        }

        if (attrName === "tabIndex" && attr.initializer) {
          let tabVal: string | number | null = null
          if (ts.isStringLiteral(attr.initializer)) {
            tabVal = Number(attr.initializer.text)
          } else if (
            ts.isJsxExpression(attr.initializer) &&
            attr.initializer.expression
          ) {
            tabVal = resolveStaticValue(attr.initializer.expression, scopes)
          }
          if (
            typeof tabVal === "number" &&
            !Number.isNaN(tabVal) &&
            tabVal >= 0
          ) {
            violations.push({
              file: fileName,
              kind: "focusable-tabindex",
              detail: `tabIndex=${tabVal}`,
            })
          }
        }
      }
    }

    if (ts.isIdentifier(node) && FORBIDDEN_IDENTIFIERS.has(node.text)) {
      const parent = node.parent
      const isPropertyKey =
        ts.isPropertyAssignment(parent) && parent.name === node
      const isParam = ts.isParameter(parent) && parent.name === node
      const isJsxTag =
        (ts.isJsxOpeningElement(parent) ||
          ts.isJsxSelfClosingElement(parent)) &&
        parent.tagName === node
      if (!isPropertyKey && !isParam && !isJsxTag) {
        violations.push({
          file: fileName,
          kind: "forbidden-identifier",
          detail: node.text,
        })
      }
    }

    if (
      ts.isPropertyAccessExpression(node) &&
      FORBIDDEN_MEMBER_PROPERTIES.has(node.name.text)
    ) {
      violations.push({
        file: fileName,
        kind: "forbidden-member",
        detail: node.name.text,
      })
    }

    ts.forEachChild(node, visit)

    if (isScopeBoundary) {
      scopes.pop()
    }
  }

  visit(sourceFile)
  return violations
}

function createMemoryStorage(
  initial: Readonly<Record<string, string>> = {},
): StorageLike & { readonly map: Map<string, string> } {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    map,
    getItem(key: string) {
      return map.get(key) ?? null
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

afterEach(() => {
  resetBookmarksStoreForTest()
  resetVignettePreloadForTest()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("catalog metadata and category partition (6 / 3 / 6 / 15)", () => {
  it("matches exact live manifest counts across all 4 categories", () => {
    expect(CATALOG_STATS.publicComponents).toBe(30)
    expect(CATALOG_COMPONENTS).toHaveLength(30)
    expect(CATALOG_STATS.categories).toEqual({
      overlays: 6,
      menus: 3,
      navigation: 6,
      pickers: 15,
    })

    const counts = getCategoryCounts(CATALOG_COMPONENTS)
    expect(counts).toEqual({
      all: 30,
      overlays: 6,
      menus: 3,
      navigation: 6,
      pickers: 15,
    })

    const pills = buildCategoryPills(CATALOG_COMPONENTS)
    expect(pills.map((p) => `${p.label} ${p.count}`)).toEqual([
      "All 30",
      "Overlays 6",
      "Menus 3",
      "Navigation 6",
      "Pickers 15",
    ])
  })

  it("maps all 30 public components 1:1 to category-split vignettes", () => {
    const manifestSlugs = CATALOG_COMPONENTS.map((c) => c.name).sort()
    const vignetteSlugs = [...ALL_VIGNETTE_SLUGS].sort()

    expect(vignetteSlugs).toHaveLength(30)
    expect(vignetteSlugs).toEqual(manifestSlugs)

    const manifestByCategory: Record<PrimaryCategory, string[]> = {
      overlays: [],
      menus: [],
      navigation: [],
      pickers: [],
    }
    for (const component of CATALOG_COMPONENTS) {
      manifestByCategory[component.primaryCategory].push(component.name)
    }

    expect([...OVERLAY_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.overlays.sort(),
    )
    expect([...MENU_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.menus.sort(),
    )
    expect([...NAVIGATION_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.navigation.sort(),
    )
    expect([...PICKER_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.pickers.sort(),
    )

    expect([...VIGNETTE_SLUGS_BY_CATEGORY.overlays].sort()).toEqual(
      [...OVERLAY_VIGNETTE_SLUGS].sort(),
    )
    expect([...VIGNETTE_SLUGS_BY_CATEGORY.menus].sort()).toEqual(
      [...MENU_VIGNETTE_SLUGS].sort(),
    )
    expect([...VIGNETTE_SLUGS_BY_CATEGORY.navigation].sort()).toEqual(
      [...NAVIGATION_VIGNETTE_SLUGS].sort(),
    )
    expect([...VIGNETTE_SLUGS_BY_CATEGORY.pickers].sort()).toEqual(
      [...PICKER_VIGNETTE_SLUGS].sort(),
    )
  })
})

describe("catalog multi-axis filtering", () => {
  const ordered = sortCatalogComponents(CATALOG_COMPONENTS)

  it("filters by category, tier, adaptation, bookmarks, and search query", () => {
    expect(hasActiveCatalogFilters(DEFAULT_CATALOG_FILTER)).toBe(false)
    expect(
      filterCatalogComponents(ordered, DEFAULT_CATALOG_FILTER, new Set()),
    ).toHaveLength(30)

    const overlays = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, category: "overlays" },
      new Set(),
    )
    expect(overlays).toHaveLength(6)

    const tier1 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 1 },
      new Set(),
    )
    expect(tier1).toHaveLength(4)

    const tier2 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 2 },
      new Set(),
    )
    expect(tier2).toHaveLength(16)

    const tier3 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 3 },
      new Set(),
    )
    expect(tier3).toHaveLength(10)

    const hybrid = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, adaptation: "hybrid" },
      new Set(),
    )
    expect(hybrid.map((c) => c.name)).toEqual(["hybrid-tooltip"])

    const standalone = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, adaptation: "standalone" },
      new Set(),
    )
    expect(standalone).toHaveLength(6)

    const saved = new Set(["responsive-dialog", "navbar", "time-picker"])
    const bookmarkedPickers = filterCatalogComponents(
      ordered,
      {
        ...DEFAULT_CATALOG_FILTER,
        category: "pickers",
        bookmarkedOnly: true,
      },
      saved,
    )
    expect(bookmarkedPickers.map((c) => c.name)).toEqual(["time-picker"])

    const searchResult = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "  DST  " },
      new Set(),
    )
    expect(searchResult.length).toBeGreaterThanOrEqual(2)
    expect(searchResult.every((c) => c.primaryCategory === "pickers")).toBe(
      true,
    )
    expect(
      hasActiveCatalogFilters({ ...DEFAULT_CATALOG_FILTER, query: "dst" }),
    ).toBe(true)
  })
})

describe("localStorage bookmarks store and PM-aware CLI copy", () => {
  it("persists, deduplicates, toggles, clears, and recovers from corrupt storage", () => {
    const storage = createMemoryStorage()

    expect(getServerBookmarksSnapshot()).toEqual([])
    expect(readBookmarks(storage)).toEqual([])
    expect(parseBookmarksJson("not-json")).toEqual([])
    expect(parseBookmarksJson('{"bad":true}')).toEqual([])
    expect(
      parseBookmarksJson('["responsive-dialog", 42, "", "responsive-dialog"]'),
    ).toEqual(["responsive-dialog"])

    const added = toggleBookmarkInList([], "responsive-dialog")
    expect(added).toEqual({
      bookmarks: ["responsive-dialog"],
      bookmarked: true,
    })

    writeBookmarks(["responsive-dialog", "navbar"], storage)
    expect(storage.map.get(BOOKMARKS_STORAGE_KEY)).toBe(
      '["responsive-dialog","navbar"]',
    )
    expect(readBookmarks(storage)).toEqual(["responsive-dialog", "navbar"])

    const listener = vi.fn()
    const unsubscribe = subscribeBookmarks(listener)

    expect(toggleBookmark("responsive-sheet", storage)).toBe(true)
    expect(getBookmarksSnapshot()).toEqual([
      "responsive-dialog",
      "navbar",
      "responsive-sheet",
    ])
    expect(listener).toHaveBeenCalledTimes(1)

    expect(toggleBookmark("navbar", storage)).toBe(false)
    expect(getBookmarksSnapshot()).toEqual([
      "responsive-dialog",
      "responsive-sheet",
    ])
    expect(listener).toHaveBeenCalledTimes(2)

    // Cross-tab storage event updates subscribers cleanly
    expect(
      applyBookmarksStorageEvent({
        key: "unrelated-key",
        newValue: '["ignored"]',
      }),
    ).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    expect(
      applyBookmarksStorageEvent({
        key: BOOKMARKS_STORAGE_KEY,
        newValue: '["hybrid-tooltip"]',
      }),
    ).toBe(true)
    expect(getBookmarksSnapshot()).toEqual(["hybrid-tooltip"])
    expect(listener).toHaveBeenCalledTimes(3)

    clearBookmarks(storage)
    expect(getBookmarksSnapshot()).toEqual([])
    expect(storage.map.get(BOOKMARKS_STORAGE_KEY)).toBe("[]")
    unsubscribe()
  })

  it("formats Copy CLI commands using persisted shadcn-extended:pm preference", () => {
    expect(readPersistedPackageManager(createMemoryStorage())).toBe("pnpm")
    expect(
      readPersistedPackageManager(
        createMemoryStorage({ [PM_STORAGE_KEY]: "invalid" }),
      ),
    ).toBe("pnpm")

    expect(
      getComponentCliCommand(
        "responsive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "pnpm" }),
      ),
    ).toMatch(/^pnpm dlx shadcn@latest add .*\/r\/responsive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "responsive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "npm" }),
      ),
    ).toMatch(/^npx shadcn@latest add .*\/r\/responsive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "responsive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "yarn" }),
      ),
    ).toMatch(/^yarn dlx shadcn@latest add .*\/r\/responsive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "responsive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "bun" }),
      ),
    ).toMatch(/^bunx --bun shadcn@latest add .*\/r\/responsive-dialog\.json$/)
  })
})

describe("vignette IntersectionObserver preloader and rendered isolation", () => {
  it("uses one shared IntersectionObserver with rootMargin 300px 0px and preloads lazily", async () => {
    const observe = vi.fn()
    const unobserve = vi.fn()
    const disconnect = vi.fn()
    type MockObserverCallback = (
      entries: ReadonlyArray<{ isIntersecting: boolean; target: Element }>,
    ) => void
    const captured: {
      callback: MockObserverCallback | null
      options: IntersectionObserverInit | undefined
      constructedCount: number
    } = {
      callback: null,
      options: undefined,
      constructedCount: 0,
    }

    class MockIntersectionObserver {
      constructor(
        cb: MockObserverCallback,
        public readonly options?: IntersectionObserverInit,
      ) {
        captured.constructedCount += 1
        captured.callback = cb
        captured.options = options
      }
      observe = observe
      unobserve = unobserve
      disconnect = disconnect
    }

    vi.stubGlobal("window", {})
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)

    const el1 = {} as Element
    const el2 = {} as Element
    const detach1 = observeVignettePreload(el1, "overlays")
    const detach2 = observeVignettePreload(el2, "menus")

    expect(captured.constructedCount).toBe(1)
    expect(captured.options).toEqual({ rootMargin: "300px 0px" })
    expect(observe).toHaveBeenCalledTimes(2)

    captured.callback?.([{ isIntersecting: true, target: el1 }])
    expect(unobserve).toHaveBeenCalledWith(el1)

    detach1()
    expect(disconnect).not.toHaveBeenCalled()
    detach2()
    expect(disconnect).toHaveBeenCalledTimes(1)
  })

  it("renders all 30 vignettes inside inert, aria-hidden, aspect-[16/10] frames without landmarks, headings, or interactive elements", () => {
    const renderCategoryVignette = (
      category: PrimaryCategory,
      slug: string,
    ): string => {
      const node =
        category === "overlays"
          ? createElement(OverlayVignette, {
              name: slug as (typeof OVERLAY_VIGNETTE_SLUGS)[number],
            })
          : category === "menus"
            ? createElement(MenuVignette, {
                name: slug as (typeof MENU_VIGNETTE_SLUGS)[number],
              })
            : category === "navigation"
              ? createElement(NavigationVignette, {
                  name: slug as (typeof NAVIGATION_VIGNETTE_SLUGS)[number],
                })
              : createElement(PickerVignette, {
                  name: slug as (typeof PICKER_VIGNETTE_SLUGS)[number],
                })

      return renderToStaticMarkup(createElement(VignetteFrame, null, node))
    }

    for (const component of CATALOG_COMPONENTS) {
      const html = renderCategoryVignette(
        component.primaryCategory,
        component.name,
      )
      expect(html).toContain("aspect-[16/10]")
      expect(html).toContain("content-visibility:auto")
      expect(html).toContain("docs-preview-surface")
      expect(html).toContain('aria-hidden="true"')
      expect(html).toContain("inert")
      expect(html).toContain("pointer-events-none")
      expect(html).toContain("select-none")
      expect(html).toContain("overflow-hidden")
      expect(html).toContain("[contain:layout_style_paint]")

      expect(html).not.toMatch(/<(header|nav|main|aside|footer)\b/i)
      expect(html).not.toMatch(/<h[1-6]\b/i)
      expect(html).not.toMatch(/<(button|a|input|select|textarea)\b/i)
      expect(html).not.toMatch(/tabindex=/i)
      expect(html).not.toMatch(
        /role="(navigation|banner|main|complementary|contentinfo|region|heading)"/i,
      )
    }
  })

  it("renders ComponentCard with strictly 3 interactive stops and zero nested interactive controls inside links", () => {
    const sample = CATALOG_COMPONENTS.find(
      (c) => c.name === "responsive-dialog",
    )!
    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ComponentCard, {
          component: sample,
          headingLevel: "h2",
          isBookmarked: false,
          onToggleBookmark: () => {},
        }),
      ),
    )

    const links = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) ?? []
    const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []
    expect(links).toHaveLength(1)
    expect(buttons).toHaveLength(2)
    expect(links[0]).toContain('href="/docs/components/responsive-dialog"')
    expect(links[0]).not.toMatch(/<button\b/i)
    expect(html).toContain("<h2 ")
    expect(html).toContain('aria-live="polite"')
  })
})

describe("static AST vignette isolation guard", () => {
  it("verifies zero landmarks, headings, portals, focusable elements, or global listeners across all vignette files", () => {
    const files = fs
      .readdirSync(VIGNETTES_DIR)
      .filter((file) => file.endsWith(".ts") || file.endsWith(".tsx"))
      .sort()

    expect(files).toEqual([
      "index.ts",
      "menus.tsx",
      "navigation.tsx",
      "overlays.tsx",
      "pickers.tsx",
      "vignette-frame.tsx",
    ])

    const allViolations: AstViolation[] = []
    for (const file of files) {
      const text = fs.readFileSync(path.join(VIGNETTES_DIR, file), "utf8")
      allViolations.push(...scanVignetteAst(file, text))
    }

    expect(allViolations).toEqual([])
  })

  it("detects lexical const bindings, hoisted JSX variables, portals, listeners, and ignores shadowed params", () => {
    const maliciousSource = `
      const roleVal = ("navigation" as const) satisfies string
      const hoistedHeading = <h3>Forbidden Heading</h3>
      function SafeShadowedHelper(roleVal: string) {
        return <div role={roleVal} />
      }
      export function BadVignette() {
        window.addEventListener("keydown", () => {})
        const inner = <div role={roleVal} tabIndex={0} />
        return (
          <NavbarProvider>
            <nav>{hoistedHeading}</nav>
            <Dialog.Portal>{inner}{SafeShadowedHelper("presentation")}</Dialog.Portal>
            <div role={["banner"][0]} />
            <button type="button">Bad</button>
          </NavbarProvider>
        )
      }
    `

    const violations = scanVignetteAst("bad.tsx", maliciousSource)
    const kinds = new Set(violations.map((v) => v.kind))

    expect(kinds.has("heading-tag")).toBe(true)
    expect(kinds.has("landmark-tag")).toBe(true)
    expect(kinds.has("landmark-role")).toBe(true)
    expect(kinds.has("focusable-tabindex")).toBe(true)
    expect(kinds.has("portal")).toBe(true)
    expect(kinds.has("forbidden-provider")).toBe(true)
    expect(kinds.has("forbidden-member")).toBe(true)
    expect(kinds.has("interactive-tag")).toBe(true)

    const roleViolations = violations.filter((v) => v.kind === "landmark-role")
    expect(roleViolations).toHaveLength(2)
    expect(roleViolations.map((v) => v.detail).sort()).toEqual([
      'role="banner"',
      'role="navigation"',
    ])
  })
})
