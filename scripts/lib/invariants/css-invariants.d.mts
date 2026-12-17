import type { SourceInspectionContext } from "./source-context.mjs"

export interface BarIndicatorManifestLike {
  readonly files?: readonly { readonly path?: string | undefined }[] | undefined
}

export declare function collectAdr0012BarIndicatorFiles(
  manifestByRelPath:
    | ReadonlyMap<string, BarIndicatorManifestLike | undefined>
    | ((relPath: string) => BarIndicatorManifestLike | undefined),
): Set<string>

export declare function checkNoBaseUiDataSelectedVariant(
  ctx: SourceInspectionContext,
): string[]

export declare function checkNoOverlayShellDataSlotOverride(
  ctx: SourceInspectionContext,
): string[]

export declare function checkVerticalSeparatorAlignment(
  ctx: SourceInspectionContext,
): string[]

export declare function checkOverflowClearance(
  ctx: SourceInspectionContext,
): string[]

export declare function checkBarAndIndicatorCssInvariants(
  ctx: SourceInspectionContext,
  barIndicatorFiles: ReadonlySet<string>,
): string[]

export declare function checkPickerZoneNoInsetOverride(
  ctx: SourceInspectionContext,
): string[]

export declare function checkNoMergePropsUndefinedKeys(
  ctx: SourceInspectionContext,
): string[]
