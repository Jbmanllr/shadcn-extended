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

export declare const PRECUSTOMIZED_HOST_PRIMITIVES: readonly string[]

export interface VerifyCliOptions {
  readonly mode: "t2" | "multi-style"
  readonly tier: number | undefined
}

export function parseVerifyCliArgs(argv: readonly string[]): VerifyCliOptions

export function collectTargetRegistryItems(
  registryObj: {
    readonly items: readonly Record<string, unknown>[]
  },
  options?: {
    readonly tier?: number | undefined
  },
): TargetRegistryItems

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

export function verifyBuiltCapabilityIsolation(builtDir: string): number

export interface VerifyIsolatedCapabilityInstallOptions {
  readonly name: string
  readonly itemName?: string | undefined
  readonly itemNames?: readonly string[] | undefined
  readonly itemKind?: "ui" | "hook" | undefined
  readonly style?: string | undefined
  readonly aliasMode?: "standard" | "tilde" | undefined
  readonly urlPrefix: string
  readonly shadcnBin: string
  readonly tscBin: string
  readonly requiredBasenames: readonly string[]
  readonly forbiddenBasenames: readonly string[]
  readonly forbidIconImportsInBasenames?: readonly string[] | undefined
  readonly forbidPackageJsonDeps?: readonly string[] | undefined
  readonly includeBaseShadcnDeps?: boolean | undefined
  readonly installHostIconLibraryForTypecheck?: boolean | undefined
  readonly smokeSourceFactory?:
    ((componentsJson: FixtureConfig["componentsJson"]) => string) | undefined
}

export type IsolatedCapabilityFixtureSpec = Omit<
  VerifyIsolatedCapabilityInstallOptions,
  "urlPrefix" | "shadcnBin" | "tscBin"
>

export function buildResponsiveHeaderSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildResponsiveHeaderNavigationMenuSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildIsolatedCapabilityFixtures(options: {
  readonly targets: TargetRegistryItems
  readonly mode: "t2" | "multi-style"
  readonly authoredBasenames?: readonly string[] | undefined
}): IsolatedCapabilityFixtureSpec[]

export function verifyIsolatedCapabilityInstall(
  options: VerifyIsolatedCapabilityInstallOptions,
): Promise<void>

export function startLoopbackRegistryServer(
  outputDir: string,
): Promise<LoopbackRegistryServer>
