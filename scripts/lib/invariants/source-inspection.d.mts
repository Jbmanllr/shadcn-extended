import type ts from "typescript"

import type { SourceInspectionResult } from "./source-context.mjs"

export type { SourceInspectionResult }
export { hasUseClientDirective } from "./source-context.mjs"

export interface RegistrySourceInspectionOptions {
  readonly barIndicatorFiles?: ReadonlySet<string> | undefined
  readonly parsedSourceFile?: ts.SourceFile | undefined
}

export interface PlaygroundSourceInspectionOptions {
  readonly parsedSourceFile?: ts.SourceFile | undefined
  readonly workspaceFiles?: readonly string[] | undefined
}

export declare function inspectRegistrySourceFile(
  source: string,
  relPath: string,
  options?: RegistrySourceInspectionOptions,
): SourceInspectionResult

export declare function inspectPlaygroundSourceFile(
  source: string,
  relPath: string,
  options?: PlaygroundSourceInspectionOptions,
): SourceInspectionResult
