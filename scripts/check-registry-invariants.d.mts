import type ts from "typescript"
import type { ManifestEntry } from "./build-registry.mjs"
import type { RegistryItemLike } from "./lib/capability-isolation.mjs"

export declare function validateManifestItemMetadata(
  item: Record<string, unknown>,
  relManifest: string,
): string[]

export declare function validateImportSpecifier(
  specifier: string,
  relPath: string,
): string | null

export declare function validateLayerImport(
  importerRelPath: string,
  specifier: string,
  options?: {
    readonly foundationUiNames?: ReadonlySet<string> | undefined
    readonly stockUiNames?: ReadonlySet<string> | undefined
  },
): string | null

export declare function validateManifestRegistryDependency(
  regDep: string,
  relManifest: string,
): string | null

export declare function validateManifestFilesCoverage(
  manifestEntries: readonly ManifestEntry[],
  registryFiles: readonly string[],
  scanRootDir?: string,
): string[]

export declare function validateManifestDependencySync(
  items: readonly RegistryItemLike[],
  options?: {
    readonly rootDir?: string | undefined
    readonly stockUiNames?: ReadonlySet<string> | undefined
  },
): string[]

export declare function validateNoBaseUiDataSelectedVariant(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoOverlayShellDataSlotOverride(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateVerticalSeparatorAlignment(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateOverflowYAutoHorizontalClearance(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare const ADR_0012_BAR_INDICATOR_FILES: ReadonlySet<string>

export declare function validateBarAndIndicatorCssInvariants(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]
