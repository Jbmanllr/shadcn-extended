export const CORE_PUBLIC_ROUTES: readonly string[]
export const RECIPE_DETAIL_ROUTES: readonly string[]

export function deriveExpectedPublicRoutes(rootDir: string): readonly string[]
export function deriveDefaultExpectedInventory(rootDir: string): {
  readonly expectedRoutes: readonly string[]
  readonly expectedPreviewRoutes: readonly string[]
  readonly expectedRegistryItems: readonly string[]
}
