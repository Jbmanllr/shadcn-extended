import type ts from "typescript"

export declare const ADR_0012_BAR_INDICATOR_FILES: ReadonlySet<string>

export declare function isOverlayShellTagName(tagName: string): boolean
export declare function hasHorizontalPadding(classText: string): boolean
export declare function hasVerticalPadding(classText: string): boolean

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

export declare function validateOverflowClearance(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateBarAndIndicatorCssInvariants(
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
