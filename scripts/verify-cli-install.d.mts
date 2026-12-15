import type {
  FixtureConfig,
  IsolatedCapabilityFixtureSpec,
  TargetRegistryItems,
} from "./lib/verify-cli-fixtures.mjs"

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

export function verifyConsumerSources(
  options:
    | { readonly srcDir: string; readonly aliasMode: "standard" | "tilde" }
    | {
        readonly srcDir: string
        readonly uiDir: string
        readonly fixture: IsolatedCapabilityFixtureSpec
        readonly beforeSrcFiles: readonly string[]
      },
): void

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

export function findForbiddenInstalledPackages(
  installedDeps: Iterable<string>,
  forbidPackageJsonDeps: readonly string[],
): ForbiddenInstalledPackageHit[]

export function startLoopbackRegistryServer(
  outputDir: string,
): Promise<LoopbackRegistryServer>
