import type ts from "typescript"

export declare const ROOT_DIR: string
export declare const INTERNAL_GITHUB_PREFIX: string
export declare const BARREL_FILENAMES: ReadonlySet<string>
export declare const SOURCE_EXTENSIONS_RE: RegExp
export declare const FORBIDDEN_PACKAGES: readonly string[]

export declare function isPackageMatch(
  specifier: string,
  packagePattern: string,
): boolean

export declare function getNpmPackageName(specifier: string): string

export declare function walkFiles(dir: string): string[]

export declare function getScriptKind(fileName: string): ts.ScriptKind

export declare function extractImportSpecifiers(
  source: string,
  fileName?: string,
): string[]
