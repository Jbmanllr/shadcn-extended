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
} from "../../src/components/component-card"
import {
  ALL_VIGNETTE_SLUGS,
  EXTENDED_VIGNETTE_SLUGS,
  EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY,
  observeVignettePreload,
  resetVignettePreloadForTest,
  STOCK_VIGNETTE_SLUGS,
  STOCK_VIGNETTE_SLUGS_BY_FAMILY,
  VIGNETTE_SLUGS_BY_FAMILY,
  VignetteFrame,
} from "../../src/components/vignettes"
import {
  LAYOUT_VIGNETTE_SLUGS,
  LayoutVignette,
} from "../../src/components/vignettes/extended/layout"
import {
  MENU_VIGNETTE_SLUGS,
  MenuVignette,
} from "../../src/components/vignettes/extended/menus"
import {
  NAVIGATION_VIGNETTE_SLUGS,
  NavigationVignette,
} from "../../src/components/vignettes/extended/navigation"
import {
  OVERLAY_VIGNETTE_SLUGS,
  OverlayVignette,
} from "../../src/components/vignettes/extended/overlays"
import {
  PICKER_VIGNETTE_SLUGS,
  PickerVignette,
} from "../../src/components/vignettes/extended/pickers"
import {
  STOCK_AI_VIGNETTE_SLUGS,
  StockAiVignette,
} from "../../src/components/vignettes/stock/ai"
import {
  STOCK_DATA_DISPLAY_VIGNETTE_SLUGS,
  StockDataDisplayVignette,
} from "../../src/components/vignettes/stock/data-display"
import {
  STOCK_FEEDBACK_VIGNETTE_SLUGS,
  StockFeedbackVignette,
} from "../../src/components/vignettes/stock/feedback"
import {
  STOCK_FORMS_VIGNETTE_SLUGS,
  StockFormsVignette,
} from "../../src/components/vignettes/stock/forms"
import {
  STOCK_LAYOUT_VIGNETTE_SLUGS,
  StockLayoutVignette,
} from "../../src/components/vignettes/stock/layout"
import {
  STOCK_MENUS_VIGNETTE_SLUGS,
  StockMenusVignette,
} from "../../src/components/vignettes/stock/menus"
import {
  STOCK_NAVIGATION_VIGNETTE_SLUGS,
  StockNavigationVignette,
} from "../../src/components/vignettes/stock/navigation"
import {
  STOCK_OVERLAYS_VIGNETTE_SLUGS,
  StockOverlaysVignette,
} from "../../src/components/vignettes/stock/overlays"
import {
  STOCK_PICKERS_VIGNETTE_SLUGS,
  StockPickersVignette,
} from "../../src/components/vignettes/stock/pickers"
import { copyTextToClipboard } from "../../src/families/clipboard"
import { STOCK_COMPONENTS } from "../../src/families/stock-catalog"
import { FAMILY_ORDER, type FamilySlug } from "../../src/families/taxonomy"
import {
  UNIFIED_COMPONENT_MAP,
  UNIFIED_COMPONENTS,
  type UnifiedCatalogItem,
} from "../../src/families/unified-catalog"
import * as bookmarksModule from "../../src/lib/bookmarks"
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
import { readStoredPackageManager } from "../../src/lib/cli-command"
import {
  BOOKMARKS_STORAGE_KEY,
  PM_STORAGE_KEY,
  type StorageLike,
} from "../../src/lib/style-preference"
import {
  applySourceFilterChange,
  buildFamilyPills,
  buildSourcePills,
  DEFAULT_CATALOG_FILTER,
  filterCatalogComponents,
  getFamilyCounts,
  getSourceCounts,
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
  resetBookmarksStoreForTest()
  resetVignettePreloadForTest()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("catalog metadata and unified 9-family partition (27 extended + 63 stock = 90)", () => {
  it("matches exact live manifest counts and 9-family unified source/family pills", () => {
    expect(CATALOG_STATS.publicComponents).toBe(27)
    expect(CATALOG_COMPONENTS).toHaveLength(27)
    expect(CATALOG_STATS.categories).toEqual({
      overlays: 3,
      menus: 3,
      navigation: 4,
      layout: 2,
      pickers: 15,
    })

    const sourceCounts = getSourceCounts(UNIFIED_COMPONENTS)
    expect(sourceCounts).toEqual({
      all: 90,
      extended: 27,
      stock: 63,
    })

    const sourcePills = buildSourcePills(UNIFIED_COMPONENTS)
    expect(sourcePills.map((p) => `${p.label} ${p.count}`)).toEqual([
      "All 90",
      "Extended 27",
      "Stock 63",
    ])

    const familyCounts = getFamilyCounts(UNIFIED_COMPONENTS)
    expect(familyCounts).toEqual({
      all: 90,
      overlays: 10,
      menus: 6,
      navigation: 9,
      layout: 10,
      pickers: 19,
      forms: 14,
      "data-display": 7,
      feedback: 7,
      ai: 8,
    })

    const familyPills = buildFamilyPills(UNIFIED_COMPONENTS)
    expect(familyPills.map((p) => `${p.label} ${p.count}`)).toEqual([
      "All 90",
      "Overlays 10",
      "Menus 6",
      "Navigation 9",
      "Layout 10",
      "Pickers 19",
      "Forms 14",
      "Data Display 7",
      "Feedback 7",
      "AI, Chat & Code 8",
    ])

    // Dynamic family pills scoped to Extended (27) vs Stock (63)
    const extendedOnlyPills = buildFamilyPills(
      UNIFIED_COMPONENTS.filter((item) => item.source === "extended"),
    )
    expect(extendedOnlyPills.map((p) => `${p.label} ${p.count}`)).toEqual([
      "All 27",
      "Overlays 3",
      "Menus 3",
      "Navigation 4",
      "Layout 2",
      "Pickers 15",
      "Forms 0",
      "Data Display 0",
      "Feedback 0",
      "AI, Chat & Code 0",
    ])

    // Route meta reports 90 total items in CollectionPage JSON-LD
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
      mainEntity: expect.objectContaining({ numberOfItems: 90 }),
    })
  })

  it("maps all 90 unified components (27 extended + 63 stock) 1:1 to subdirectory-split vignettes", () => {
    const unifiedSlugs = UNIFIED_COMPONENTS.map((c) => c.name).sort()
    const vignetteSlugs = [...ALL_VIGNETTE_SLUGS].sort()

    expect(vignetteSlugs).toHaveLength(90)
    expect(vignetteSlugs).toEqual(unifiedSlugs)

    const extendedManifestSlugs = CATALOG_COMPONENTS.map((c) => c.name).sort()
    expect([...EXTENDED_VIGNETTE_SLUGS].sort()).toHaveLength(27)
    expect([...EXTENDED_VIGNETTE_SLUGS].sort()).toEqual(extendedManifestSlugs)

    const stockCatalogSlugs = STOCK_COMPONENTS.map((c) => c.name).sort()
    expect([...STOCK_VIGNETTE_SLUGS].sort()).toHaveLength(63)
    expect([...STOCK_VIGNETTE_SLUGS].sort()).toEqual(stockCatalogSlugs)

    const manifestByCategory: Record<PrimaryCategory, string[]> = {
      overlays: [],
      menus: [],
      navigation: [],
      layout: [],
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
    expect([...LAYOUT_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.layout.sort(),
    )
    expect([...PICKER_VIGNETTE_SLUGS].sort()).toEqual(
      manifestByCategory.pickers.sort(),
    )

    expect([...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.overlays].sort()).toEqual(
      [...OVERLAY_VIGNETTE_SLUGS].sort(),
    )
    expect([...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.menus].sort()).toEqual(
      [...MENU_VIGNETTE_SLUGS].sort(),
    )
    expect([...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.navigation].sort()).toEqual(
      [...NAVIGATION_VIGNETTE_SLUGS].sort(),
    )
    expect([...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.layout].sort()).toEqual(
      [...LAYOUT_VIGNETTE_SLUGS].sort(),
    )
    expect([...EXTENDED_VIGNETTE_SLUGS_BY_CATEGORY.pickers].sort()).toEqual(
      [...PICKER_VIGNETTE_SLUGS].sort(),
    )

    const stockByFamily: Record<FamilySlug, string[]> = {
      overlays: [],
      menus: [],
      navigation: [],
      layout: [],
      pickers: [],
      forms: [],
      "data-display": [],
      feedback: [],
      ai: [],
    }
    for (const stock of STOCK_COMPONENTS) {
      stockByFamily[stock.family].push(stock.name)
    }

    const stockModuleSlugs: Record<FamilySlug, readonly string[]> = {
      overlays: STOCK_OVERLAYS_VIGNETTE_SLUGS,
      menus: STOCK_MENUS_VIGNETTE_SLUGS,
      navigation: STOCK_NAVIGATION_VIGNETTE_SLUGS,
      layout: STOCK_LAYOUT_VIGNETTE_SLUGS,
      pickers: STOCK_PICKERS_VIGNETTE_SLUGS,
      forms: STOCK_FORMS_VIGNETTE_SLUGS,
      "data-display": STOCK_DATA_DISPLAY_VIGNETTE_SLUGS,
      feedback: STOCK_FEEDBACK_VIGNETTE_SLUGS,
      ai: STOCK_AI_VIGNETTE_SLUGS,
    }

    for (const family of FAMILY_ORDER) {
      expect([...stockModuleSlugs[family]].sort()).toEqual(
        stockByFamily[family].sort(),
      )
      expect([...STOCK_VIGNETTE_SLUGS_BY_FAMILY[family]].sort()).toEqual(
        stockByFamily[family].sort(),
      )
      const unifiedInFamily = UNIFIED_COMPONENTS.filter(
        (item) => item.family === family,
      )
        .map((item) => item.name)
        .sort()
      expect([...VIGNETTE_SLUGS_BY_FAMILY[family]].sort()).toEqual(
        unifiedInFamily,
      )
    }
  })
})

describe("catalog multi-axis filtering across 90 unified items", () => {
  const ordered = sortCatalogComponents(UNIFIED_COMPONENTS)

  it("places alert-drawer at the top of default view and filters by source, family, tier, adaptation, bookmarks, and search query", () => {
    expect(hasActiveCatalogFilters(DEFAULT_CATALOG_FILTER)).toBe(false)
    const defaultResults = filterCatalogComponents(
      ordered,
      DEFAULT_CATALOG_FILTER,
      new Set(),
    )
    expect(defaultResults).toHaveLength(90)
    // alert-drawer stays visible in the top cards of the default catalog view
    expect(
      defaultResults.slice(0, 6).some((c) => c.name === "alert-drawer"),
    ).toBe(true)

    const extendedOnly = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, source: "extended" },
      new Set(),
    )
    expect(extendedOnly).toHaveLength(27)
    expect(extendedOnly.every((c) => c.source === "extended")).toBe(true)
    expect(
      hasActiveCatalogFilters({
        ...DEFAULT_CATALOG_FILTER,
        source: "extended",
      }),
    ).toBe(true)

    const stockOnly = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, source: "stock" },
      new Set(),
    )
    expect(stockOnly).toHaveLength(63)
    expect(stockOnly.every((c) => c.source === "stock")).toBe(true)

    const overlays = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, family: "overlays" },
      new Set(),
    )
    expect(overlays).toHaveLength(10)

    const aiFamily = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, family: "ai" },
      new Set(),
    )
    expect(aiFamily).toHaveLength(8)
    expect(aiFamily.every((c) => c.source === "stock")).toBe(true)

    const tier1 = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, tier: 1 },
      new Set(),
    )
    expect(tier1).toHaveLength(6)
    expect(tier1.every((c) => c.source === "extended")).toBe(true)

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
    expect(tier3).toHaveLength(5)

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
    expect(standalone).toHaveLength(9)

    // Switching to Stock clears extended-only tier/adaptation filters cleanly
    const switchedToStock = applySourceFilterChange(
      { ...DEFAULT_CATALOG_FILTER, tier: 1, adaptation: "breakpoint" },
      "stock",
    )
    expect(switchedToStock).toEqual({
      ...DEFAULT_CATALOG_FILTER,
      source: "stock",
      tier: "all",
      adaptation: "all",
    })

    const saved = new Set([
      "adaptive-dropdown-menu",
      "navbar",
      "time-picker",
      "code-block",
    ])
    const bookmarkedPickers = filterCatalogComponents(
      ordered,
      {
        ...DEFAULT_CATALOG_FILTER,
        family: "pickers",
        bookmarkedOnly: true,
      },
      saved,
    )
    expect(bookmarkedPickers.map((c) => c.name)).toEqual(["time-picker"])

    const bookmarkedStock = filterCatalogComponents(
      ordered,
      {
        ...DEFAULT_CATALOG_FILTER,
        source: "stock",
        bookmarkedOnly: true,
      },
      saved,
    )
    expect(bookmarkedStock.map((c) => c.name)).toEqual(["code-block"])

    const dstSearch = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "  DST  " },
      new Set(),
    )
    expect(dstSearch.length).toBeGreaterThanOrEqual(2)
    expect(dstSearch.every((c) => c.family === "pickers")).toBe(true)

    const shikiSearch = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "shiki" },
      new Set(),
    )
    expect(shikiSearch.map((c) => c.name)).toEqual(["code-block"])

    expect(
      hasActiveCatalogFilters({ ...DEFAULT_CATALOG_FILTER, query: "dst" }),
    ).toBe(true)
  })

  it("matches space-separated multi-token search queries across intervening words in live catalog filtering", () => {
    const adaptiveSelect = UNIFIED_COMPONENT_MAP.get("adaptive-select")!
    const stockSelect = UNIFIED_COMPONENT_MAP.get("select")!
    if (adaptiveSelect.source !== "extended") {
      throw new Error("Expected adaptive-select to be an extended catalog item")
    }
    const pairItems: readonly UnifiedCatalogItem[] = [
      adaptiveSelect,
      stockSelect,
    ]

    expect(
      filterCatalogComponents(
        pairItems,
        { ...DEFAULT_CATALOG_FILTER, query: "responsive select" },
        new Set(),
      ).map((c) => c.name),
    ).toEqual(["adaptive-select"])

    // Live 89-item catalog multi-token matches for v2 taxonomy queries
    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "responsive select" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("adaptive-select")
    expect(
      filterCatalogComponents(
        ordered,
        { ...DEFAULT_CATALOG_FILTER, query: "adaptive select" },
        new Set(),
      ).map((c) => c.name),
    ).toContain("adaptive-select")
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
        { ...DEFAULT_CATALOG_FILTER, query: "  adaptive   drawer " },
        new Set(),
      ).map((c) => c.name),
    ).toEqual(["adaptive-select"])

    expect(
      filterCatalogComponents(
        pairItems,
        { ...DEFAULT_CATALOG_FILTER, query: "responsive nonexistent" },
        new Set(),
      ),
    ).toEqual([])

    const liveMultiToken = filterCatalogComponents(
      ordered,
      { ...DEFAULT_CATALOG_FILTER, query: "shiki code" },
      new Set(),
    )
    expect(liveMultiToken.map((c) => c.name)).toEqual(["code-block"])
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
      parseBookmarksJson('["adaptive-dialog", 42, "", "adaptive-dialog"]'),
    ).toEqual(["adaptive-dialog"])

    const added = toggleBookmarkInList([], "adaptive-dialog")
    expect(added).toEqual({
      bookmarks: ["adaptive-dialog"],
      bookmarked: true,
    })

    writeBookmarks(["adaptive-dialog", "navbar"], storage)
    expect(storage.map.get(BOOKMARKS_STORAGE_KEY)).toBe(
      '["adaptive-dialog","navbar"]',
    )
    expect(readBookmarks(storage)).toEqual(["adaptive-dialog", "navbar"])

    const listener = vi.fn()
    const unsubscribe = subscribeBookmarks(listener)

    expect(toggleBookmark("adaptive-sheet", storage)).toBe(true)
    expect(getBookmarksSnapshot()).toEqual([
      "adaptive-dialog",
      "navbar",
      "adaptive-sheet",
    ])
    expect(listener).toHaveBeenCalledTimes(1)

    expect(toggleBookmark("navbar", storage)).toBe(false)
    expect(getBookmarksSnapshot()).toEqual([
      "adaptive-dialog",
      "adaptive-sheet",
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

  it("formats Copy CLI commands using persisted systheme:pm preference", () => {
    expect(readStoredPackageManager(createMemoryStorage())).toBe("pnpm")
    expect(
      readStoredPackageManager(
        createMemoryStorage({ [PM_STORAGE_KEY]: "invalid" }),
      ),
    ).toBe("pnpm")

    expect(
      getComponentCliCommand(
        "adaptive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "pnpm" }),
      ),
    ).toMatch(/^pnpm dlx shadcn@latest add .*\/r\/adaptive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "adaptive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "npm" }),
      ),
    ).toMatch(/^npx shadcn@latest add .*\/r\/adaptive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "adaptive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "yarn" }),
      ),
    ).toMatch(/^yarn dlx shadcn@latest add .*\/r\/adaptive-dialog\.json$/)

    expect(
      getComponentCliCommand(
        "adaptive-dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "bun" }),
      ),
    ).toMatch(/^bunx --bun shadcn@latest add .*\/r\/adaptive-dialog\.json$/)

    // Stock items use official upstream shadcn@latest add <slug> without hosted /r/ URL
    const stockCodeBlock = UNIFIED_COMPONENT_MAP.get("code-block")!
    expect(
      getComponentCliCommand(
        stockCodeBlock,
        createMemoryStorage({ [PM_STORAGE_KEY]: "pnpm" }),
      ),
    ).toBe("pnpm dlx shadcn@latest add code-block")
    expect(
      getComponentCliCommand(
        stockCodeBlock,
        createMemoryStorage({ [PM_STORAGE_KEY]: "npm" }),
      ),
    ).toBe("npx shadcn@latest add code-block")
    expect(
      getComponentCliCommand(
        "dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "yarn" }),
      ),
    ).toBe("yarn dlx shadcn@latest add dialog")
    expect(
      getComponentCliCommand(
        "dialog",
        createMemoryStorage({ [PM_STORAGE_KEY]: "bun" }),
      ),
    ).toBe("bunx --bun shadcn@latest add dialog")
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
    const detach1 = observeVignettePreload(el1, "extended:overlays")
    const detach2 = observeVignettePreload(el2, "stock:ai")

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

  it("renders all 90 vignettes inside inert, aria-hidden, aspect-[16/10] frames without landmarks, headings, or interactive elements", () => {
    const renderUnifiedVignette = (item: UnifiedCatalogItem): string => {
      let node: React.ReactElement
      if (item.source === "extended") {
        switch (item.entry.primaryCategory) {
          case "overlays":
            node = createElement(OverlayVignette, {
              name: item.name as (typeof OVERLAY_VIGNETTE_SLUGS)[number],
            })
            break
          case "menus":
            node = createElement(MenuVignette, {
              name: item.name as (typeof MENU_VIGNETTE_SLUGS)[number],
            })
            break
          case "navigation":
            node = createElement(NavigationVignette, {
              name: item.name as (typeof NAVIGATION_VIGNETTE_SLUGS)[number],
            })
            break
          case "layout":
            node = createElement(LayoutVignette, {
              name: item.name as (typeof LAYOUT_VIGNETTE_SLUGS)[number],
            })
            break
          case "pickers":
            node = createElement(PickerVignette, {
              name: item.name as (typeof PICKER_VIGNETTE_SLUGS)[number],
            })
            break
        }
      } else {
        switch (item.family) {
          case "overlays":
            node = createElement(StockOverlaysVignette, {
              name: item.name as (typeof STOCK_OVERLAYS_VIGNETTE_SLUGS)[number],
            })
            break
          case "menus":
            node = createElement(StockMenusVignette, {
              name: item.name as (typeof STOCK_MENUS_VIGNETTE_SLUGS)[number],
            })
            break
          case "navigation":
            node = createElement(StockNavigationVignette, {
              name: item.name as (typeof STOCK_NAVIGATION_VIGNETTE_SLUGS)[number],
            })
            break
          case "layout":
            node = createElement(StockLayoutVignette, {
              name: item.name as (typeof STOCK_LAYOUT_VIGNETTE_SLUGS)[number],
            })
            break
          case "pickers":
            node = createElement(StockPickersVignette, {
              name: item.name as (typeof STOCK_PICKERS_VIGNETTE_SLUGS)[number],
            })
            break
          case "forms":
            node = createElement(StockFormsVignette, {
              name: item.name as (typeof STOCK_FORMS_VIGNETTE_SLUGS)[number],
            })
            break
          case "data-display":
            node = createElement(StockDataDisplayVignette, {
              name: item.name as (typeof STOCK_DATA_DISPLAY_VIGNETTE_SLUGS)[number],
            })
            break
          case "feedback":
            node = createElement(StockFeedbackVignette, {
              name: item.name as (typeof STOCK_FEEDBACK_VIGNETTE_SLUGS)[number],
            })
            break
          case "ai":
            node = createElement(StockAiVignette, {
              name: item.name as (typeof STOCK_AI_VIGNETTE_SLUGS)[number],
            })
            break
        }
      }

      return renderToStaticMarkup(createElement(VignetteFrame, null, node))
    }

    for (const component of UNIFIED_COMPONENTS) {
      const html = renderUnifiedVignette(component)
      expect(html, `vignette ${component.name}`).toContain("aspect-[16/10]")
      expect(html, `vignette ${component.name}`).toContain(
        "content-visibility:auto",
      )
      expect(html, `vignette ${component.name}`).toContain(
        "docs-preview-surface",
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

  it("renders extended ComponentCard (from both CatalogComponentEntry and UnifiedCatalogItem) with strictly 3 interactive stops and zero nested controls", () => {
    const legacyEntry = CATALOG_COMPONENTS.find(
      (c) => c.name === "adaptive-dropdown-menu",
    )!
    const unifiedEntry = UNIFIED_COMPONENT_MAP.get("adaptive-dropdown-menu")!

    for (const sample of [legacyEntry, unifiedEntry]) {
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
      expect(links[0]).toContain(
        'href="/docs/components/adaptive-dropdown-menu"',
      )
      expect(links[0]).not.toMatch(/<button\b/i)
      expect(html).toContain('data-component-card="adaptive-dropdown-menu"')
      expect(html).toContain('data-source="extended"')
      expect(html).toContain("<h2 ")
      expect(html).toContain("Tier 1")
      expect(html).toContain('aria-live="polite"')
    }
  })

  it("renders stock ComponentCard with Stock badge, /families/<family>#<slug> link, external ui.shadcn.com link, and zero nested interactive controls", () => {
    const codeBlock = UNIFIED_COMPONENT_MAP.get("code-block")!
    const sonner = UNIFIED_COMPONENT_MAP.get("sonner")!

    const html = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ComponentCard, {
          component: codeBlock,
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
    expect(links[0]).toContain('href="/families/ai#code-block"')
    expect(links[0]).not.toMatch(/<button\b/i)
    expect(links[1]).toContain(
      'href="https://ui.shadcn.com/docs/components/base/code-block"',
    )
    expect(links[1]).toContain('target="_blank"')
    expect(links[1]).toContain('rel="noopener noreferrer"')
    expect(links[1]).not.toMatch(/<button\b/i)
    expect(html).toContain('data-component-card="code-block"')
    expect(html).toContain('data-source="stock"')
    expect(html).toContain(">Stock<")
    expect(html).toContain("<h2 ")
    expect(html).toContain('aria-live="polite"')

    const sonnerHtml = renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ComponentCard, {
          component: sonner,
          headingLevel: "h2",
        }),
      ),
    )
    expect(sonnerHtml).toContain('href="/families/feedback#sonner"')
    expect(sonnerHtml).toContain(
      'href="https://ui.shadcn.com/docs/components/radix/sonner"',
    )
  })

  it("skips useBookmarks() when ComponentCard receives controlled bookmark props and subscribes only when uncontrolled", () => {
    const menuItem = UNIFIED_COMPONENT_MAP.get("adaptive-dropdown-menu")!
    const useBookmarksSpy = vi.spyOn(bookmarksModule, "useBookmarks")

    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ComponentCard, {
          component: menuItem,
          isBookmarked: true,
          onToggleBookmark: () => {},
        }),
      ),
    )
    expect(useBookmarksSpy).not.toHaveBeenCalled()

    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        null,
        createElement(ComponentCard, {
          component: menuItem,
        }),
      ),
    )
    expect(useBookmarksSpy).toHaveBeenCalledTimes(1)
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

    expect(files).toEqual([
      "extended/layout.tsx",
      "extended/menus.tsx",
      "extended/navigation.tsx",
      "extended/overlays.tsx",
      "extended/pickers.tsx",
      "index.ts",
      "stock/ai.tsx",
      "stock/data-display.tsx",
      "stock/feedback.tsx",
      "stock/forms.tsx",
      "stock/layout.tsx",
      "stock/menus.tsx",
      "stock/navigation.tsx",
      "stock/overlays.tsx",
      "stock/pickers.tsx",
      "vignette-frame.tsx",
    ])

    const allViolations: AstViolation[] = []
    for (const file of files) {
      const text = fs.readFileSync(path.join(VIGNETTES_DIR, file), "utf8")
      allViolations.push(...scanVignetteAst(file, text))
    }

    expect(allViolations).toEqual([])

    // Catalog route and card stay free of eager heavy vendor runtimes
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
