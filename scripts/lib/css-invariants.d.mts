import type ts from "typescript"

export declare const ADR_0012_BAR_INDICATOR_FILES: ReadonlySet<string>
export declare const SINGLE_INSET_SHELL_OWNERS: ReadonlyMap<
  string,
  readonly string[]
>

export declare function isOverlayShellTagName(tagName: string): boolean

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

export declare function validateOverflowXAutoClearance(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateBarAndIndicatorCssInvariants(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateSingleInsetPaddingOwner(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validatePickerZoneNoInsetOverride(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoMergePropsUndefinedKeys(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateSplitSurfaceCssGovernance(options?: {
  readonly drawerManifest?: Record<string, unknown> | undefined
  readonly sheetManifest?: Record<string, unknown> | undefined
  readonly dialogManifest?: Record<string, unknown> | undefined
  readonly popoverManifest?: Record<string, unknown> | undefined
  readonly alertDrawerManifest?: Record<string, unknown> | undefined
  readonly drawerKeyboardShellManifest?: Record<string, unknown> | undefined
  readonly alertDrawerOverlayManifest?: Record<string, unknown> | undefined
  readonly sheetSource?: string | undefined
  readonly dialogSource?: string | undefined
  readonly indexCssSource?: string | undefined
  readonly drawerManifestPath?: string | undefined
  readonly sheetManifestPath?: string | undefined
  readonly dialogManifestPath?: string | undefined
  readonly popoverManifestPath?: string | undefined
  readonly alertDrawerManifestPath?: string | undefined
  readonly drawerKeyboardShellManifestPath?: string | undefined
  readonly alertDrawerOverlayManifestPath?: string | undefined
  readonly sheetSourcePath?: string | undefined
  readonly dialogSourcePath?: string | undefined
  readonly indexCssPath?: string | undefined
  readonly parsedSheetSource?: ts.SourceFile | undefined
  readonly parsedDialogSource?: ts.SourceFile | undefined
}): string[]
