import type ts from "typescript"

export declare function validateSplitSurfaceCssGovernance(options?: {
  readonly drawerManifest?: Record<string, unknown> | undefined
  readonly sheetManifest?: Record<string, unknown> | undefined
  readonly drawerKeyboardShellManifest?: Record<string, unknown> | undefined
  readonly alertDrawerOverlayManifest?: Record<string, unknown> | undefined
  readonly sheetSource?: string | undefined
  readonly indexCssSource?: string | undefined
  readonly drawerManifestPath?: string | undefined
  readonly sheetManifestPath?: string | undefined
  readonly drawerKeyboardShellManifestPath?: string | undefined
  readonly alertDrawerOverlayManifestPath?: string | undefined
  readonly sheetSourcePath?: string | undefined
  readonly indexCssPath?: string | undefined
  readonly parsedSheetSource?: ts.SourceFile | undefined
}): string[]
