import type { StylesheetRuleIndex } from "./lib/css-syntax.mjs"
import type {
  LoadedBuiltRegistryDirectory,
  RegistryItemLike,
  RegistryItemsInput,
} from "./lib/registry-scan.mjs"
import type {
  FixtureConfig,
  IsolatedCapabilityFixtureSpec,
  RequiredCssRuleSpec,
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

export interface ConsumerPackageManifest {
  readonly dependencies?: Readonly<Record<string, string>> | undefined
  readonly devDependencies?: Readonly<Record<string, string>> | undefined
}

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

export function assertNoUnrewrittenBuiltGithubDeps(
  built: Pick<LoadedBuiltRegistryDirectory, "files">,
): void

export function verifyBuiltCapabilityIsolation(
  builtDirOrItems: string | RegistryItemsInput,
  options?: {
    readonly strictRuleKeys?: boolean | undefined
    readonly allowedRegistryDepUrlPrefix?: string | null | undefined
  },
): number

export function verifyBuiltManualCssParity(options: {
  readonly itemNames: readonly string[]
  readonly itemLabel: string
  readonly consumerCss: string
  readonly consumerCssIndex: StylesheetRuleIndex
  readonly initialCss?: string | undefined
  readonly builtItemsByName: ReadonlyMap<string, RegistryItemLike>
  readonly requiredCssRules?: readonly RequiredCssRuleSpec[] | undefined
  readonly forbiddenCssSelectors?: readonly string[] | undefined
}): string[]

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
