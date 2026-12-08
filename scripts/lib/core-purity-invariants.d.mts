import type ts from "typescript"

export declare function validateCoreTargetAgnosticPurity(
  source: string,
  relPath: string,
  parsedSourceFile?: ts.SourceFile,
): string[]
