import type {
  RunRegistryBuildOptions,
  RunRegistryBuildResult,
} from "./build-registry.mjs"
import type { RegistryItemLike } from "./lib/registry-scan.mjs"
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

export interface VerifyCliOptions {
  readonly mode: "t2" | "multi-style"
  readonly tier: number | undefined
  readonly fixtures: readonly string[]
}

export interface RunCliVerificationOptions {
  readonly mode?: "t2" | "multi-style" | undefined
  readonly tier?: number | undefined
  readonly fixtures?: readonly string[] | undefined
}

export interface RunCommandOptions {
  readonly cwd?: string | undefined
  readonly env?: NodeJS.ProcessEnv | undefined
  readonly timeout?: number | undefined
  readonly stdinFeed?: string | undefined
}

export interface CommandRunResult {
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
}

export interface RunCliVerificationAdapters {
  readonly rootDir?: string | undefined
  readonly runCommand?:
    | ((
        command: string,
        args: readonly string[],
        options?: RunCommandOptions,
      ) => Promise<CommandRunResult>)
    | undefined
  readonly buildRegistry?:
    | ((
        options: RunRegistryBuildOptions,
      ) => RunRegistryBuildResult | Promise<RunRegistryBuildResult>)
    | undefined
  readonly startServer?:
    ((outputDir: string) => Promise<LoopbackRegistryServer>) | undefined
}

export interface RunCliVerificationResult {
  readonly mode: "t2" | "multi-style"
  readonly tier: number | undefined
  readonly scenariosRun: readonly string[]
  readonly isolatedFixturesRun: readonly string[]
  readonly verifiedBuiltCount: number
  readonly targetCount: number
}

export interface ConsumerPackageManifest {
  readonly dependencies?: Readonly<Record<string, string>> | undefined
  readonly devDependencies?: Readonly<Record<string, string>> | undefined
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

export function verifyIsolatedInstallOutcome(options: {
  readonly fixture: IsolatedCapabilityFixtureSpec
  readonly fixtureDir: string
  readonly componentsJson: {
    readonly aliases: Pick<FixtureConfig["componentsJson"]["aliases"], "ui">
  }
  readonly beforeSrcFiles?: readonly string[] | undefined
  readonly beforePkg?: ConsumerPackageManifest | undefined
  readonly builtItemsByName?: ReadonlyMap<string, RegistryItemLike> | undefined
}): void

export function verifyConsumerSources(options: {
  readonly srcDir: string
  readonly aliasMode: "standard" | "tilde"
}): void

export function verifyIsolatedConsumerSources(options: {
  readonly srcDir: string
  readonly uiDir: string
  readonly fixture: IsolatedCapabilityFixtureSpec
  readonly beforeSrcFiles: readonly string[]
}): void

export function runCommandOrThrow(
  command: string,
  args: readonly string[],
  options?: RunCommandOptions,
): Promise<CommandRunResult>

export function runCliVerification(
  options?: RunCliVerificationOptions,
  adapters?: RunCliVerificationAdapters,
): Promise<RunCliVerificationResult>
