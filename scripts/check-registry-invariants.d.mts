import type { ManifestEntry } from "./build-registry.mjs"
import type { RegistryItemLike } from "./lib/capability-isolation.mjs"

export {
  ADR_0012_BAR_INDICATOR_FILES,
  isOverlayShellTagName,
  validateBarAndIndicatorCssInvariants,
  validateNoBaseUiDataSelectedVariant,
  validateNoMergePropsUndefinedKeys,
  validateNonModalHasCssSync,
  validateNoOverlayShellDataSlotOverride,
  validateOverflowXAutoClearance,
  validateOverflowYAutoHorizontalClearance,
  validatePickerZoneNoInsetOverride,
  validateSingleInsetPaddingOwner,
  validateVerticalSeparatorAlignment,
} from "./lib/css-invariants.mjs"
export {
  validateNoAsNever,
  validateNoDirectMatchMedia,
  validateNoStaticJsxInspection,
  validateNoTestId,
} from "./lib/governance-invariants.mjs"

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

export declare function discoverWorkspacePackageJsonPaths(
  scanRootDir?: string,
): string[]

export declare function validateWorkspaceManifests(
  scanRootDir?: string,
): string[]

export declare function extractLockfileResolvedPackageKeys(
  lockfileContent: string,
): { readonly section: string; readonly rawKey: string }[]

export declare function validateLockfileForbiddenPackages(
  targetLockfilePath?: string,
): string[]
