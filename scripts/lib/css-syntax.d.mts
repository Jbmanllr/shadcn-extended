export interface CssRuleBlock {
  readonly prelude: string
  readonly directDecls: string
  readonly atRules: readonly string[]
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
