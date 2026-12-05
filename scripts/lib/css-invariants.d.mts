import type ts from "typescript"

export declare const ADR_0012_BAR_INDICATOR_FILES: ReadonlySet<string>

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

export declare function validateNoStaticJsxInspection(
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

export declare function validateNoDirectMatchMedia(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoAsNever(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoTestId(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoMergePropsUndefinedKeys(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateActionSheetRowClassSync(
  coreSource: string,
  sheetSource: string,
  options?: {
    readonly corePath?: string | undefined
    readonly sheetPath?: string | undefined
  },
): string[]

export declare function validateNonModalSheetClassSync(
  stockSheetSource: string,
  overlaySource: string,
  options?: {
    readonly stockSheetPath?: string | undefined
    readonly overlayPath?: string | undefined
  },
): string[]
