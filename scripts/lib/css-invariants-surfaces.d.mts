import type ts from "typescript"

export declare function validateNonModalHasCssSync(
  overlayManifest: Record<string, unknown>,
  overlaySource: string,
  dialogSource: string,
  indexCssSource?: string,
  options?: {
    readonly manifestPath?: string | undefined
    readonly overlayPath?: string | undefined
    readonly dialogPath?: string | undefined
    readonly indexCssPath?: string | undefined
    readonly parsedOverlaySource?: ts.SourceFile | undefined
    readonly parsedDialogSource?: ts.SourceFile | undefined
  },
): string[]

export declare function validateSplitSurfaceCssGovernance(options?: {
  readonly drawerManifest?: Record<string, unknown> | undefined
  readonly sheetManifest?: Record<string, unknown> | undefined
  readonly dialogManifest?: Record<string, unknown> | undefined
  readonly alertDrawerManifest?: Record<string, unknown> | undefined
  readonly sheetSource?: string | undefined
  readonly dialogSource?: string | undefined
  readonly indexCssSource?: string | undefined
  readonly drawerManifestPath?: string | undefined
  readonly sheetManifestPath?: string | undefined
  readonly dialogManifestPath?: string | undefined
  readonly alertDrawerManifestPath?: string | undefined
  readonly sheetSourcePath?: string | undefined
  readonly dialogSourcePath?: string | undefined
  readonly indexCssPath?: string | undefined
  readonly parsedSheetSource?: ts.SourceFile | undefined
  readonly parsedDialogSource?: ts.SourceFile | undefined
}): string[]
