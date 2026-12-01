export interface TargetRegistryItems {
  readonly overlays: readonly string[]
  readonly hooks: readonly string[]
  readonly demos: readonly string[]
  readonly allTargetNames: readonly string[]
}

export interface FixtureConfig {
  readonly componentsJson: {
    readonly $schema: string
    readonly style: string
    readonly rsc: boolean
    readonly tsx: boolean
    readonly tailwind: Record<string, unknown>
    readonly iconLibrary: string
    readonly rtl: boolean
    readonly aliases: {
      readonly components: string
      readonly utils: string
      readonly ui: string
      readonly lib: string
      readonly hooks: string
    }
    readonly menuColor: string
    readonly menuAccent: string
    readonly registries: Record<string, unknown>
  }
  readonly tsconfigJson: {
    readonly compilerOptions: {
      readonly paths: Record<string, string[]>
      readonly [key: string]: unknown
    }
    readonly include: string[]
  }
}

export interface AliasViolation {
  readonly file: string
  readonly specifier: string
}

export interface LoopbackRegistryServer {
  readonly port: number
  readonly urlPrefix: string
  readonly close: () => Promise<void>
}

export const PRECUSTOMIZED_HOST_PRIMITIVES: readonly string[]

export function collectTargetRegistryItems(registryObj: {
  readonly items: readonly Record<string, unknown>[]
}): TargetRegistryItems

export function createFixtureConfig(options: {
  readonly style: string
  readonly aliasMode: "standard" | "tilde"
}): FixtureConfig

export function findUnrewrittenAliasImports(
  srcDir: string,
  forbiddenPrefix?: string,
): AliasViolation[]

export function scaffoldPrecustomizedHostPrimitives(
  uiDir: string,
): Map<string, string>

export function verifyBuiltCapabilityIsolation(builtDir: string): void

export function startLoopbackRegistryServer(
  outputDir: string,
): Promise<LoopbackRegistryServer>
