export interface CssRuleBlock {
  readonly prelude: string
  readonly directDecls: string
  readonly atRules: readonly string[]
}

export interface FlattenedManifestCssRule {
  readonly atRules: readonly string[]
  readonly rawSelector: string
  readonly normalizedSelector: string
  readonly declarations: ReadonlyMap<string, string>
}

export interface ForbiddenThemeSelectorHit {
  readonly token: string
  readonly selector: string
  readonly atRules: readonly string[]
}

export interface ForbiddenThemeTokenHit {
  readonly kind: "at-rule" | "token"
  readonly token: string
  readonly selector: string
  readonly atRules: readonly string[]
}

export type StylesheetMatchMode = "strict" | "consumer"

export interface IndexedStylesheetRule {
  readonly ruleKey: string
  readonly atRules: readonly string[]
  readonly atKey: string
  readonly selector: string
  readonly count: number
  readonly declarations: ReadonlyMap<string, string>
}

export interface StylesheetRuleIndex {
  readonly matchMode: StylesheetMatchMode
  readonly strippedCss: string
  readonly entries: ReadonlyMap<string, IndexedStylesheetRule>
  readonly selectorCounts: ReadonlyMap<string, number>
}

export interface ExpectedCssRule {
  readonly atRules?: readonly string[] | undefined
  readonly selector?: string | undefined
  readonly rawSelector?: string | undefined
  readonly declarations?:
    | ReadonlyMap<string, string>
    | Readonly<Record<string, string | number>>
    | undefined
}

export type StylesheetRuleIssue =
  | {
      readonly kind: "missing"
      readonly selector: string
      readonly atRules: readonly string[]
      readonly atKey: string
    }
  | {
      readonly kind: "duplicate"
      readonly selector: string
      readonly atRules: readonly string[]
      readonly atKey: string
      readonly copyCount: number
    }
  | {
      readonly kind: "declaration"
      readonly selector: string
      readonly atRules: readonly string[]
      readonly atKey: string
      readonly property: string
      readonly expected: string
      readonly actual: string | undefined
    }

export declare function stripCssComments(cssSource: string): string
export declare function maskCssLiterals(cssSource: string): string
export declare function normalizeCssFragment(fragment: string): string
export declare function normalizeCssDeclarationValue(value: unknown): string
export declare function parseCssDeclarationMap(
  directDecls: string,
): Map<string, string>
export declare function splitTopLevelCssSelectors(
  selectorList: string,
): string[]
export declare function splitCssBlock(css: string): {
  readonly directText: string
  readonly blocks: readonly {
    readonly prelude: string
    readonly body: string
  }[]
}
export declare function extractCssRuleBlocks(
  strippedCss: string,
  atRules?: readonly string[],
): CssRuleBlock[]
export declare function serializeManifestCssTree(
  css: unknown,
  indent?: string,
): string
export declare function flattenManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
): FlattenedManifestCssRule[]
export declare function collectManifestCssSelectors(css: unknown): string[]
export declare function findForbiddenThemeSelectorsInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
): ForbiddenThemeSelectorHit[]
export declare function findForbiddenThemeTokensInManifestCss(
  cssObj: unknown,
  atRules?: readonly string[],
  parentSelector?: string,
): ForbiddenThemeTokenHit[]
export declare function isStylesheetRuleIndex(
  value: unknown,
): value is StylesheetRuleIndex
export declare function indexStylesheetRules(
  source: string | StylesheetRuleIndex,
  options?: {
    readonly matchMode?: StylesheetMatchMode | undefined
  },
): StylesheetRuleIndex
export declare function verifyStylesheetRule(
  index: StylesheetRuleIndex,
  rule: ExpectedCssRule,
): StylesheetRuleIssue[]
export declare function hasIndexedCssSelector(
  index: StylesheetRuleIndex,
  selector: string,
): boolean
export declare function countCssSelectorOccurrences(
  cssSource: string | StylesheetRuleIndex,
  expectedSelectors: Iterable<string>,
): Map<string, number>
