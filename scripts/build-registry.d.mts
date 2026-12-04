export interface ManifestEntry {
  readonly category: string
  readonly fullPath: string
}

export function discoverManifestPaths(): ManifestEntry[]
export function assembleRegistryObject(): {
  readonly $schema: string
  readonly name: string
  readonly homepage: string
  readonly items: readonly Record<string, unknown>[]
}
export function serializeRegistry(registryObj: unknown): string
export function rewriteDependency(dep: string, prefix: string): string
export interface BuildRegistryArgs {
  readonly syncOnly: boolean
  readonly noSync: boolean
  readonly outputDir: string
}

export interface RunRegistryBuildCommandResult {
  readonly status: number | null
  readonly error?: Error | undefined
}

export interface RunRegistryBuildOptions {
  readonly serialized: string
  readonly outputDir: string
  readonly noSync?: boolean | undefined
  readonly runCommand?:
    | ((
        command: string,
        args: readonly string[],
        options: { readonly cwd: string; readonly stdio: string },
      ) => RunRegistryBuildCommandResult)
    | undefined
}

export function cleanStaleRegistryOutputs(outputDir: string): string[]
export function parseBuildRegistryArgs(
  argv: readonly string[],
): BuildRegistryArgs
export function runRegistryBuild(options: RunRegistryBuildOptions): number
