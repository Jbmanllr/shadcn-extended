import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToReadableStream, renderToStaticMarkup } from "react-dom/server"
import { MemoryRouter } from "react-router"
import ts from "typescript"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  CATALOG_COMPONENTS,
  CATALOG_STATS,
  CATALOG_COMPONENTS_BY_NAME,
  type PrimaryCategory,
} from "../../src/.generated/catalog"
import {
  ComponentCard,
  getComponentCliCommand,
} from "../../src/components/component-card"
import {
  observeVignettePreload,
  LiveVignette,
  VignetteFrame,
} from "../../src/components/vignettes"
import { CONTROL_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/controls"
import { LAYOUT_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/layout"
import { MENU_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/menus"
import { NAVIGATION_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/navigation"
import { OVERLAY_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/overlays"
import { PICKER_VIGNETTE_SLUGS } from "../../src/components/vignettes/extended/pickers"
import { copyTextToClipboard } from "../../src/shared/clipboard"
import {
  BOOKMARKS_STORAGE_KEY,
  createBookmarksStore,
  PM_STORAGE_KEY,
  readStoredPackageManager,
  type StorageEventLike,
  type StorageEventTargetLike,
  type StorageLike,
} from "../../src/lib/preferences"
import {
  DEFAULT_CATALOG_FILTER,
  filterCatalogComponents,
  hasActiveCatalogFilters,
  meta as componentsCatalogMeta,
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
const FORBIDDEN_IMPORT_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^recharts(?:\/|$)/, "recharts"],
  [/^shiki(?:\/|$)/, "shiki"],
  [/^embla-carousel-react(?:\/|$)/, "embla-carousel-react"],
  [/^react-resizable-panels(?:\/|$)/, "react-resizable-panels"],
  [/^@base-ui\/react(?:\/|$)/, "@base-ui/react"],
  [/^sonner(?:\/|$)/, "sonner"],
  [/^@\/components\/ui(?:\/|$)/, "@/components/ui"],
]

function collectFilesRecursive(dir: string, rootDir: string = dir): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, rootDir))
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(path.relative(rootDir, fullPath).split(path.sep).join("/"))
    }
  }
  return results.sort()
}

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

    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const specifier = node.moduleSpecifier.text
      for (const [pattern, label] of FORBIDDEN_IMPORT_PATTERNS) {
        if (pattern.test(specifier)) {
          violations.push({
            file: fileName,
            kind: "forbidden-import",
            detail: `${label} (${specifier})`,
          })
        }
      }
    }

    if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const isAllTypeOnlySpecifiers =
        node.exportClause !== undefined &&
        ts.isNamedExports(node.exportClause) &&
        node.exportClause.elements.length > 0 &&
        node.exportClause.elements.every((spec) => spec.isTypeOnly)
      if (!isAllTypeOnlySpecifiers) {
        const specifier = node.moduleSpecifier.text
        for (const [pattern, label] of FORBIDDEN_IMPORT_PATTERNS) {
          if (pattern.test(specifier)) {
            violations.push({
              file: fileName,
              kind: "forbidden-import",
              detail: `${label} (${specifier})`,
            })
          }
        }
      }
    }

    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0
    ) {
      const firstArg = node.arguments[0]
      if (firstArg) {
        const resolved = resolveStaticValue(firstArg, scopes)
        if (typeof resolved === "string") {
          for (const [pattern, label] of FORBIDDEN_IMPORT_PATTERNS) {
            if (pattern.test(resolved)) {
              violations.push({
                file: fileName,
                kind: "forbidden-import",
                detail: `${label} (${resolved})`,
              })
            }
          }
        }
      }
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
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("Registry component catalog", () => {
  it("matches public registry counts and CollectionPage metadata", () => {
    expect(CATALOG_STATS.publicComponents).toBe(28)
    expect(CATALOG_COMPONENTS).toHaveLength(28)
    expect(CATALOG_STATS.categories).toEqual({
      overlays: 3,
      menus: 1,
      navigation: 7,
      layout: 7,
      pickers: 9,
      controls: 1,
    })

    const metaTags = componentsCatalogMeta({
      loaderData: undefined,
      params: {},
      matches: [],
      location: {
        pathname: "/components",
        search: "",
        hash: "",
        state: null,
        key: "",
      },
    } as never)
    const collectionLd = metaTags.find(
      (entry): entry is { "script:ld+json": Record<string, unknown> } =>
        typeof entry === "object" &&
        entry !== null &&
        "script:ld+json" in entry &&
        (entry["script:ld+json"] as Record<string, unknown>)["@type"] ===
          "CollectionPage",
    )
    expect(collectionLd?.["script:ld+json"]).toMatchObject({
      "@type": "CollectionPage",
      mainEntity: expect.objectContaining({ numberOfItems: 28 }),
    })
  })

  it("maps each public registry component to exactly one vignette in its category", () => {
    const manifestByCategory: Record<PrimaryCategory, string[]> = {
      overlays: [],
      menus: [],
      navigation: [],
      layout: [],
      pickers: [],
      controls: [],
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
    expect([...LAYOUT_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.layout.sort(),
    )
    expect([...PICKER_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.pickers.sort(),
    )
    expect([...CONTROL_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.controls.sort(),
    )
  })
})

describe("catalog filters", () => {
  const ordered = sortCatalogComponents(CATALOG_COMPONENTS)

  it("places alert-drawer at the top of default view and filters by category, tier, adaptation, bookmarks, and search query", () => {
    expect(hasActiveCatalogFilters(DEFAULT_CATALOG_FILTER)).toBe(false)
    const defaultResults = filterCatalogComponents(
      ordered,
      DEFAULT_CATALOG_FILTER,
      new Set(),
    )
    expect(defaultResults).toHaveLength(28)
    expect(
      defaultResults.slice(0, 6).some((c) => c.name === "alert-drawer"),
    ).toBe(true)

    const overlays = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, category: "overlays" },
      new Set(),
    )
    expect(overlays).toHaveLength(3)

    const tier1 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 1 },
      new Set(),
    )
    expect(tier1).toHaveLength(17)
    expect(tier1.every((c) => c.tier === 1)).toBe(true)

    const tier2 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 2 },
      new Set(),
    )
    expect(tier2).toHaveLength(9)

    const tier3 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 3 },
      new Set(),
    )
    expect(tier3).toHaveLength(2)

    const hybrid = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, adaptation: "hybrid" },
      new Set(),
    )
    expect(hybrid.map((c) => c.name).sort()).toEqual(["by-input"])

    const standalone = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, adaptation: "standalone" },
      new Set(),
    )
    expect(standalone).toHaveLength(25)

    const saved = new Set(["menu-list", "navbar", "time-picker", "code-block"])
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

    const savedResults = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, bookmarkedOnly: true },
      saved,
    )
    expect(savedResults.map((c) => c.name).sort()).toEqual([
      "menu-list",
      "navbar",
      "time-picker",
    ])

    const dstSearch = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "  DST  " },
      new Set(),
    )
    expect(dstSearch.length).toBeGreaterThanOrEqual(1)
    expect(dstSearch.map((c) => c.name)).toContain("date-time-picker")
    expect(dstSearch.every((c) => c.primaryCategory === "pickers")).toBe(true)

    const shikiSearch = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "shiki" },
      new Set(),
    )
    expect(shikiSearch.map((c) => c.name)).toEqual([])

    expect(
      hasActiveCatalogFilters({ ...DEFAULT_CATALOG_FILTER, query: "dst" }),
    ).toBe(true)
  })

  it("matches space-separated multi-token search queries across intervening words in live catalog filtering", () => {
    const pairItems = [
      CATALOG_COMPONENTS_BY_NAME["action-bar"]!,
      CATALOG_COMPONENTS_BY_NAME["time-picker"]!,
    ]

    expect(
      filterCatalogComponents(
        pairItems,
        { ...DEFAULT_CATALOG_FILTER, query: "floating toolbar" },
        new Set(),
      ).map((c) => c.name),
    ).toEqual(["action-bar"])

    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "floating toolbar" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("action-bar")
    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "action bar" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("action-bar")
    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "command panel" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("command-panel")
    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "by-input" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("by-input")

    expect(
      filterCatalogComponents(
        pairItems,
        { ...DEFAULT_CATALOG_FILTER, query: "  roving   keyboard " },
        new Set(),
      ).map((c) => c.name),
    ).toEqual(["action-bar"])

    expect(
      filterCatalogComponents(
        pairItems,
        { ...DEFAULT_CATALOG_FILTER, query: "floating nonexistent" },
        new Set(),
      ),
    ).toEqual([])

    const liveMultiToken = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "shiki code" },
      new Set(),
    )
    expect(liveMultiToken.map((c) => c.name)).toEqual([])
  })
})

describe("localStorage bookmarks store and PM-aware CLI copy", () => {
  it("persists, deduplicates, toggles, clears, and recovers from corrupt storage", () => {
    const storage = createMemoryStorage()
    const storageListeners = new Set<(event: StorageEventLike) => void>()
    const eventTarget: StorageEventTargetLike = {
      addEventListener(_type, fn) {
        storageListeners.add(fn)
      },
      removeEventListener(_type, fn) {
        storageListeners.delete(fn)
      },
    }
    const emitStorage = (event: StorageEventLike) => {
      for (const handle of storageListeners) {
        handle(event)
      }
    }

    const emptyStore = createBookmarksStore({ getStorage: () => storage })
    expect(emptyStore.getServerSnapshot()).toEqual([])
    expect(emptyStore.getSnapshot()).toEqual([])

    for (const corrupt of ["not-json", '{"bad":true}']) {
      const corruptStore = createBookmarksStore({
        getStorage: () =>
          createMemoryStorage({ [BOOKMARKS_STORAGE_KEY]: corrupt }),
      })
      expect(corruptStore.getSnapshot()).toEqual([])
    }

    const dedupeStorage = createMemoryStorage({
      [BOOKMARKS_STORAGE_KEY]:
        '["alert-drawer", 42, "", "alert-drawer", " navbar "]',
    })
    const store = createBookmarksStore({
      getStorage: () => dedupeStorage,
      getEventTarget: () => eventTarget,
    })
    expect(store.getSnapshot()).toEqual(["alert-drawer", "navbar"])

    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    expect(store.toggle("   ")).toBe(false)
    expect(listener).not.toHaveBeenCalled()

    expect(store.toggle("drilldown")).toBe(true)
    expect(store.getSnapshot()).toEqual(["alert-drawer", "navbar", "drilldown"])
    expect(dedupeStorage.map.get(BOOKMARKS_STORAGE_KEY)).toBe(
      '["alert-drawer","navbar","drilldown"]',
    )
    expect(listener).toHaveBeenCalledTimes(1)

    expect(store.toggle("navbar")).toBe(false)
    expect(store.getSnapshot()).toEqual(["alert-drawer", "drilldown"])
    expect(listener).toHaveBeenCalledTimes(2)

    emitStorage({ key: "unrelated-key", newValue: '["ignored"]' })
    expect(store.getSnapshot()).toEqual(["alert-drawer", "drilldown"])
    expect(listener).toHaveBeenCalledTimes(2)

    emitStorage({ key: BOOKMARKS_STORAGE_KEY, newValue: '["by-input"]' })
    expect(store.getSnapshot()).toEqual(["by-input"])
    expect(listener).toHaveBeenCalledTimes(3)

    store.clear()
    expect(store.getSnapshot()).toEqual([])
    expect(dedupeStorage.map.get(BOOKMARKS_STORAGE_KEY)).toBe("[]")
    expect(listener).toHaveBeenCalledTimes(4)

    unsubscribe()
    expect(storageListeners.size).toBe(0)
  })

  it("formats Copy CLI commands using persisted shadcn-extended:pm preference", () => {
    expect(readStoredPackageManager(createMemoryStorage())).toBe("pnpm")
    expect(
      readStoredPackageManager(
        createMemoryStorage({ [PM_STORAGE_KEY]: "invalid" }),
      ),
    ).toBe("pnpm")

    expect(
      getComponentCliCommand(
        "alert-drawer",
        createMemoryStorage({ [PM_STORAGE_KEY]: "pnpm" }),
      ),
    ).toMatch(/^pnpm dlx shadcn@latest add .*\/r\/alert-drawer\.json$/)

    expect(
      getComponentCliCommand(
        "alert-drawer",
        createMemoryStorage({ [PM_STORAGE_KEY]: "npm" }),
      ),
    ).toMatch(/^npx shadcn@latest add .*\/r\/alert-drawer\.json$/)

    expect(
      getComponentCliCommand(
        "alert-drawer",
        createMemoryStorage({ [PM_STORAGE_KEY]: "yarn" }),
      ),
    ).toMatch(/^yarn dlx shadcn@latest add .*\/r\/alert-drawer\.json$/)

    expect(
      getComponentCliCommand(
        "alert-drawer",
        createMemoryStorage({ [PM_STORAGE_KEY]: "bun" }),
      ),
    ).toMatch(/^bunx --bun shadcn@latest add .*\/r\/alert-drawer\.json$/)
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
    const activate = vi.fn()
    const detach1 = observeVignettePreload(el1, "overlays", activate)
    const detach2 = observeVignettePreload(el2, "pickers", vi.fn())
    try {
      expect(captured.constructedCount).toBe(1)
      expect(captured.options).toEqual({ rootMargin: "300px 0px" })
      expect(observe).toHaveBeenCalledTimes(2)

      captured.callback?.([{ isIntersecting: false, target: el1 }])
      expect(activate).not.toHaveBeenCalled()
      captured.callback?.([{ isIntersecting: true, target: el1 }])
      expect(activate).toHaveBeenCalledTimes(1)
      expect(unobserve).toHaveBeenCalledWith(el1)

      detach1()
      expect(disconnect).not.toHaveBeenCalled()
      detach2()
      expect(disconnect).toHaveBeenCalledTimes(1)
    } finally {
      detach1()
      detach2()
    }
  })

  it("disconnects and clears the shared observer immediately when the last target intersects and isolates stale detaches", () => {
    const observe = vi.fn()
    const unobserve = vi.fn()
    const disconnect = vi.fn()
    type MockObserverCallback = (
      entries: ReadonlyArray<{ isIntersecting: boolean; target: Element }>,
    ) => void
    const captured: {
      callback: MockObserverCallback | null
      constructedCount: number
    } = {
      callback: null,
      constructedCount: 0,
    }

    class MockIntersectionObserver {
      constructor(cb: MockObserverCallback) {
        captured.constructedCount += 1
        captured.callback = cb
      }
      observe = observe
      unobserve = unobserve
      disconnect = disconnect
    }

    vi.stubGlobal("window", {})
    vi.stubGlobal("IntersectionObserver", MockIntersectionObserver)

    const el = {} as Element
    const first = vi.fn()
    const second = vi.fn()
    const detachFirst = observeVignettePreload(el, "overlays", first)
    const detachSecond = observeVignettePreload(el, "pickers", second)
    try {
      // Stale detach from overwritten registration must not unobserve or disconnect
      detachFirst()
      expect(unobserve).not.toHaveBeenCalled()
      expect(disconnect).not.toHaveBeenCalled()

      // When the last remaining target intersects, the observer disconnects immediately
      captured.callback?.([{ isIntersecting: true, target: el }])
      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledTimes(1)
      expect(unobserve).toHaveBeenCalledTimes(1)
      expect(disconnect).toHaveBeenCalledTimes(1)
    } finally {
      detachFirst()
      detachSecond()
    }
    expect(disconnect).toHaveBeenCalledTimes(1)

    // Subsequent observation creates a fresh observer because the previous one was nulled
    const nextEl = {} as Element
    const detachNext = observeVignettePreload(nextEl, "menus", vi.fn())
    try {
      expect(captured.constructedCount).toBe(2)
    } finally {
      detachNext()
    }
    expect(disconnect).toHaveBeenCalledTimes(2)
  })

  it("renders all registry vignettes inside inert, aria-hidden, aspect-[16/10] frames without landmarks, headings, or interactive elements", async () => {
    const empty = renderToStaticMarkup(createElement(VignetteFrame))
    for (const component of CATALOG_COMPONENTS) {
      const stream = await renderToReadableStream(
        createElement(LiveVignette, { name: component.name, eager: true }),
      )
      await stream.allReady
      const html = await new Response(stream).text()
      expect(html, component.name).not.toContain(
        'data-slot="vignette-skeleton"',
      )
      expect(html.replace(/<!--.*?-->/gs, ""), component.name).not.toBe(empty)
      expect(html, `vignette ${component.name}`).toContain("aspect-[16/10]")
      expect(html, `vignette ${component.name}`).toContain(
        "content-visibility:auto",
      )
      expect(html, `vignette ${component.name}`).toContain(
        'data-slot="vignette-frame"',
      )
      expect(html, `vignette ${component.name}`).toContain('aria-hidden="true"')
      expect(html, `vignette ${component.name}`).toContain("inert")
      expect(html, `vignette ${component.name}`).toContain(
        "pointer-events-none",
      )
      expect(html, `vignette ${component.name}`).toContain("select-none")
      expect(html, `vignette ${component.name}`).toContain("overflow-hidden")
      expect(html, `vignette ${component.name}`).toContain(
        "[contain:layout_style_paint]",
      )

      expect(html, `vignette ${component.name}`).not.toMatch(
        /<(header|nav|main|aside|footer)\b/i,
      )
      expect(html, `vignette ${component.name}`).not.toMatch(/<h[1-6]\b/i)
      expect(html, `vignette ${component.name}`).not.toMatch(
        /<(button|a|input|select|textarea)\b/i,
      )
      expect(html, `vignette ${component.name}`).not.toMatch(/tabindex=/i)
      expect(html, `vignette ${component.name}`).not.toMatch(
        /role="(navigation|banner|main|complementary|contentinfo|region|heading)"/i,
      )
    }
  })

  it("keeps Menu List docs, related recipes, bookmark and installation separate", () => {
    const sample = CATALOG_COMPONENTS_BY_NAME["menu-list"]!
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
    expect(links).toHaveLength(2)
    expect(buttons).toHaveLength(2)
    expect(links[0]).toContain('href="/docs/components/menu-list"')
    expect(links[1]).toContain('href="/recipes"')
    expect(links[1]).toContain('aria-label="Recipes for Menu List"')
    for (const link of links) expect(link).not.toMatch(/<button\b/i)
    expect(html).toContain('data-component-card="menu-list"')
    expect(html).toContain("<h2 ")
    expect(html).toContain("Tier 1")
    expect(html).toContain('aria-live="polite"')
  })

  it("copyTextToClipboard resolves false when clipboard APIs are unavailable or fail and true on writeText success", async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      "navigator",
    )
    try {
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: undefined,
      })
      expect(
        await copyTextToClipboard("pnpm dlx shadcn@latest add badge"),
      ).toBe(false)

      const failingWriteText = vi
        .fn()
        .mockRejectedValue(new Error("Permission denied"))
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: { clipboard: { writeText: failingWriteText } },
      })
      expect(
        await copyTextToClipboard("pnpm dlx shadcn@latest add badge"),
      ).toBe(false)
      expect(failingWriteText).toHaveBeenCalledTimes(1)

      const okWriteText = vi.fn().mockResolvedValue(undefined)
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: { clipboard: { writeText: okWriteText } },
      })
      expect(
        await copyTextToClipboard("pnpm dlx shadcn@latest add badge"),
      ).toBe(true)
      expect(okWriteText).toHaveBeenCalledWith(
        "pnpm dlx shadcn@latest add badge",
      )
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, "navigator", originalDescriptor)
      } else {
        Reflect.deleteProperty(globalThis, "navigator")
      }
    }
  })
})

describe("static AST vignette isolation guard", () => {
  it("recursively verifies zero landmarks, headings, portals, focusable elements, listeners, or heavy runtime imports across all vignette files", () => {
    const files = collectFilesRecursive(VIGNETTES_DIR)

    const entry = path.join(VIGNETTES_DIR, "index.ts")
    expect(files).toContain("index.ts")
    const imports = ts.preProcessFile(
      fs.readFileSync(entry, "utf8"),
    ).importedFiles
    const local = imports.filter(({ fileName }) => fileName.startsWith("./"))
    expect(local.length).toBeGreaterThan(0)
    for (const { fileName } of local) {
      const target = ts.resolveModuleName(
        fileName,
        entry,
        {},
        ts.sys,
      ).resolvedModule
      if (!target) throw new Error(`Missing vignette module ${fileName}`)
      const relative = path
        .relative(VIGNETTES_DIR, target.resolvedFileName)
        .split(path.sep)
        .join("/")
      expect(files).toContain(relative)
    }

    const allViolations: AstViolation[] = []
    for (const file of files) {
      const text = fs.readFileSync(path.join(VIGNETTES_DIR, file), "utf8")
      allViolations.push(...scanVignetteAst(file, text))
    }

    expect(allViolations).toEqual([])

    const catalogFiles = [
      path.resolve(TEST_DIR, "../../src/routes/components.tsx"),
      path.resolve(TEST_DIR, "../../src/components/component-card.tsx"),
    ]
    for (const filePath of catalogFiles) {
      const sourceText = fs.readFileSync(filePath, "utf8")
      expect(sourceText, path.basename(filePath)).not.toMatch(
        /from\s+["'](?:recharts|shiki|embla-carousel-react|react-resizable-panels)(?:\/|["'])/,
      )
    }
  })

  it("detects lexical const bindings, hoisted JSX variables, portals, listeners, forbidden imports, and ignores shadowed params", () => {
    const maliciousSource = `
      import { ResponsiveContainer } from "recharts"
      import { codeToHtml } from "shiki"
      import { Button } from "@/components/ui/button"
      export { Button as ReExportedButton } from "@/components/ui/button"
      export * from "recharts"
      export type { ComponentProps } from "@/components/ui/button"
      export { type ReactNode } from "recharts"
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
            <ResponsiveContainer /><Button />{codeToHtml}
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
    expect(kinds.has("forbidden-import")).toBe(true)

    const importViolations = violations.filter(
      (v) => v.kind === "forbidden-import",
    )
    expect(importViolations).toHaveLength(5)

    const roleViolations = violations.filter((v) => v.kind === "landmark-role")
    expect(roleViolations).toHaveLength(2)
    expect(roleViolations.map((v) => v.detail).sort()).toEqual([
      'role="banner"',
      'role="navigation"',
    ])
  })
})
