import type {
  FixtureConfig,
  TargetRegistryItems,
} from "./lib/verify-cli-fixtures.mjs"

export interface AliasViolation {
  readonly file: string
  readonly specifier: string
}

export interface LoopbackRegistryServer {
  readonly port: number
  readonly urlPrefix: string
  readonly close: () => Promise<void>
}

export function collectPrecustomizedHostPrimitives(
  registryObj?: {
    readonly items: readonly Record<string, unknown>[]
  },
  targets?: Pick<TargetRegistryItems, "allTargetNames">,
): readonly string[]

export interface VerifyCliOptions {
  readonly mode: "t2" | "multi-style"
  readonly tier: number | undefined
  readonly fixtures: readonly string[]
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
  primitives?: readonly string[],
): Map<string, string>

export function runCommandOrThrow(
  command: string,
  args: readonly string[],
  options?: {
    readonly cwd?: string | undefined
    readonly env?: NodeJS.ProcessEnv | undefined
    readonly timeout?: number | undefined
    readonly stdinFeed?: string | undefined
  },
): Promise<CommandRunResult>

export interface CommandRunResult {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
}

export function verifyBuiltCapabilityIsolation(
  builtDir: string,
  options?: {
    readonly strictRuleKeys?: boolean | undefined
    readonly allowedRegistryDepUrlPrefix?: string | null | undefined
  },
): number

export interface ForbiddenInstalledPackageHit {
  readonly installedDep: string
  readonly forbiddenPkg: string
}

export function collectAllowedHostExtendedBasenames(
  itemNames: readonly string[],
  registryObj?: {
    readonly items: readonly Record<string, unknown>[]
  },
): Set<string>

export function indexInstalledFilesByBasename(options: {
  readonly installedFiles: readonly string[]
  readonly uiDir: string
  readonly itemLabel: string
  readonly allowedHostExtendedBasenames?: ReadonlySet<string> | undefined
}): Map<string, string[]>

export function findForbiddenInstalledPackages(
  installedDeps: Iterable<string>,
  forbidPackageJsonDeps: readonly string[],
): ForbiddenInstalledPackageHit[]

export function startLoopbackRegistryServer(
  outputDir: string,
): Promise<LoopbackRegistryServer>
