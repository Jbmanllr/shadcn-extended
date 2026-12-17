import type ts from "typescript"
import type { SourceInspectionContext } from "./governance-invariants.mjs"

export interface BarIndicatorManifestLike {
  readonly files?: readonly { readonly path?: string | undefined }[] | undefined
}

export declare const ADR_0012_BAR_INDICATOR_MANIFESTS: readonly string[]

export declare function collectAdr0012BarIndicatorFiles(
  manifestByRelPath:
    | ReadonlyMap<string, BarIndicatorManifestLike | undefined>
    | ((relPath: string) => BarIndicatorManifestLike | undefined),
): Set<string>

export declare function isOverlayShellTagName(tagName: string): boolean
export declare function hasHorizontalPadding(classText: string): boolean
export declare function hasVerticalPadding(classText: string): boolean

export declare function validateNoBaseUiDataSelectedVariant(
  context: SourceInspectionContext,
): string[]
export declare function validateNoBaseUiDataSelectedVariant(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoOverlayShellDataSlotOverride(
  context: SourceInspectionContext,
): string[]
export declare function validateNoOverlayShellDataSlotOverride(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateVerticalSeparatorAlignment(
  context: SourceInspectionContext,
): string[]
export declare function validateVerticalSeparatorAlignment(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateOverflowClearance(
  context: SourceInspectionContext,
): string[]
export declare function validateOverflowClearance(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export interface BarAndIndicatorCssOptions {
  readonly barIndicatorFiles?: ReadonlySet<string> | undefined
  readonly parsedSourceFile?: ts.SourceFile | undefined
}

export declare function validateBarAndIndicatorCssInvariants(
  context: SourceInspectionContext,
  options?: {
    readonly barIndicatorFiles?: ReadonlySet<string> | undefined
  },
): string[]
export declare function validateBarAndIndicatorCssInvariants(
  source: string,
  relPath: string,
  options?: BarAndIndicatorCssOptions,
): string[]

export declare function validatePickerZoneNoInsetOverride(
  context: SourceInspectionContext,
): string[]
export declare function validatePickerZoneNoInsetOverride(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]

export declare function validateNoMergePropsUndefinedKeys(
  context: SourceInspectionContext,
): string[]
export declare function validateNoMergePropsUndefinedKeys(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]
