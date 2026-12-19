import type { StylesheetRuleIndex } from "../css-syntax.mjs"

export interface ManifestCssEntry {
  readonly relPath: string
  readonly item: {
    readonly name?: string | undefined
    readonly css?: Record<string, unknown> | undefined
  }
}

export interface ManifestCssMirrorTarget {
  readonly source: string | StylesheetRuleIndex
  readonly indexCssPath: string
}

export declare function validateManifestCssMirrors(
  manifestEntries: readonly ManifestCssEntry[],
  targets: readonly ManifestCssMirrorTarget[],
): string[]

export declare function validateManifestCssMirrorSync(
  manifestEntries: readonly ManifestCssEntry[],
  indexCssSource: string | StylesheetRuleIndex,
  options?: {
    readonly indexCssPath?: string | undefined
  },
): string[]

export declare function readOverlayManifests<T>(read: (relPath: string) => T): {
  readonly adaptiveOverlayCssManifest: T
  readonly drawerKeyboardShellManifest: T
  readonly alertDrawerOverlayManifest: T
}

export declare function validateSplitSurfaceCssGovernance(options?: {
  readonly adaptiveOverlayCssManifest?: Record<string, unknown> | undefined
  readonly drawerKeyboardShellManifest?: Record<string, unknown> | undefined
  readonly alertDrawerOverlayManifest?: Record<string, unknown> | undefined
  readonly indexCssSource?: string | StylesheetRuleIndex | undefined
  readonly adaptiveOverlayCssManifestPath?: string | undefined
  readonly drawerKeyboardShellManifestPath?: string | undefined
  readonly alertDrawerOverlayManifestPath?: string | undefined
  readonly indexCssPath?: string | undefined
}): string[]
