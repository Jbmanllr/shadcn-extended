export type {
  SyncRootLlmsTxtOptions,
  SyncRootLlmsTxtResult,
} from "./lib/llms-catalog.mjs"
export { syncRootLlmsTxt } from "./lib/llms-catalog.mjs"

export interface ManifestEntry {
  readonly category: string
  readonly fullPath: string
  readonly item?: Record<string, unknown> | undefined
}

export interface AssembleRegistryOptions {
  readonly rootDir?: string | undefined
  readonly homepage?: string | undefined
  readonly manifestEntries?: readonly ManifestEntry[] | undefined
}

export interface BuiltRegistryFile {
  readonly path: string
  readonly type: string
  readonly target?: string | undefined
  readonly content?: string | undefined
}

export interface BuiltRegistryItem {
  readonly $schema?: string | undefined
  readonly name: string
  readonly type: string
  readonly title?: string | undefined
  readonly description?: string | undefined
  readonly categories?: readonly string[] | undefined
  readonly docs?: string | undefined
  readonly meta?: Record<string, unknown> | undefined
  readonly dependencies?: readonly string[] | undefined
  readonly devDependencies?: readonly string[] | undefined
  readonly registryDependencies?: readonly string[] | undefined
  readonly files?: readonly BuiltRegistryFile[] | undefined
  readonly cssVars?: Record<string, unknown> | undefined
  readonly css?: Record<string, unknown> | undefined
}

export function discoverManifestPaths(rootDir?: string): ManifestEntry[]
export function assembleRegistryObject(options?: AssembleRegistryOptions): {
  readonly $schema: string
  readonly name: string
  readonly homepage: string
  readonly items: readonly Record<string, unknown>[]
}
export function serializeRegistry(registryObj: unknown): string
export function validateRegistryJsonFreshness(
  scanRootDir?: string,
  options?: {
    readonly assembledRegistry?: unknown
    readonly registryPath?: string | undefined
  },
): string[]
export function createDependencyRewriter(
  prefix: string,
): (dep: string) => string
export function rewriteBuiltOutput(
  outputDir: string,
  prefix: string,
): Map<string, BuiltRegistryItem>
export interface BuildRegistryArgs {
  readonly syncOnly: boolean
  readonly noSync: boolean
  readonly outputDir: string
  readonly homepage?: string | undefined
}

export interface RunRegistryBuildCommandResult {
  readonly status: number | null
  readonly error?: Error | undefined
}

export interface RunRegistryBuildOptions {
  readonly serialized: string
  readonly outputDir: string
  readonly noSync?: boolean | undefined
  readonly depPrefix?: string | undefined
  readonly runCommand?:
    | ((
        command: string,
        args: readonly string[],
        options: { readonly cwd: string; readonly stdio: string },
      ) => RunRegistryBuildCommandResult)
    | undefined
}

export function parseBuildRegistryArgs(
  argv: readonly string[],
): BuildRegistryArgs
export function runRegistryBuild(options: RunRegistryBuildOptions): number
