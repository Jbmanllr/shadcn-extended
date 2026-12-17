import type { RegistryItemLike } from "./lib/registry-scan.mjs"

export interface StockUiSourceEntry {
  readonly fullPath: string
  readonly uiName: string
}

export interface StockUiInventory {
  readonly basenames: string[]
  readonly stockUiNames: Set<string>
  readonly sources: StockUiSourceEntry[]
}

export interface InstallationGraphEdge {
  readonly internal: Set<string>
  readonly host: Set<string>
  readonly packages: Set<string>
}

export interface InstallationGraphResult<
  T extends RegistryItemLike = RegistryItemLike,
> {
  readonly itemByName: Map<string, T>
  readonly edges: Map<string, InstallationGraphEdge>
  readonly errors: string[]
}

export declare function stockUiInventory(rootDir: string): StockUiInventory

export declare function buildInstallationGraph<
  T extends RegistryItemLike = RegistryItemLike,
>(
  items: readonly T[],
  stockUiNames: ReadonlySet<string>,
): InstallationGraphResult<T>
