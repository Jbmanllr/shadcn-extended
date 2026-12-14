export interface TargetRegistryItems {
  readonly overlays: readonly string[]
  readonly hooks: readonly string[]
  readonly demos: readonly string[]
  readonly styles: readonly string[]
  readonly allTargetNames: readonly string[]
}

export interface RequiredCssRuleSpec {
  readonly atRules?: readonly string[] | undefined
  readonly selector: string
  readonly declarations?: Readonly<Record<string, string>> | undefined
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

export interface IsolatedCapabilityFixtureSpec {
  readonly name: string
  readonly itemName?: string | undefined
  readonly itemNames?: readonly string[] | undefined
  readonly sequentialSteps?: boolean | undefined
  readonly installSteps?: readonly (readonly string[])[] | undefined
  readonly itemKind?: "ui" | "hook" | "style" | undefined
  readonly style?: string | undefined
  readonly aliasMode?: "standard" | "tilde" | undefined
  readonly requiredBasenames: readonly string[]
  readonly forbiddenBasenames: readonly string[]
  readonly forbidIconImportsInBasenames?: readonly string[] | undefined
  readonly requiredPackageJsonDeps?: readonly string[] | undefined
  readonly forbidPackageJsonDeps?: readonly string[] | undefined
  readonly requiredCssRules?: readonly RequiredCssRuleSpec[] | undefined
  readonly forbiddenCssSelectors?: readonly string[] | undefined
  readonly includeBaseShadcnDeps?: boolean | undefined
  readonly initialCss?: string | undefined
  readonly expectZeroNewFiles?: boolean | undefined
  readonly expectUnchangedPackages?: boolean | undefined
  readonly expectManualCssParity?: boolean | undefined
  readonly installHostIconLibraryForTypecheck?: boolean | undefined
  readonly smokeSourceFactory?:
    ((componentsJson: FixtureConfig["componentsJson"]) => string) | undefined
}

export interface ZeroDepBarHookSpec {
  readonly itemName: string
  readonly files: readonly string[]
  readonly peerFiles: readonly string[]
}

export function getZeroDepBarHookSpecs(registryObj?: {
  readonly items: readonly Record<string, unknown>[]
}): readonly ZeroDepBarHookSpec[]

export function buildAdaptiveDialogSheetCssSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildDrawerKeyboardShellSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function validateInstalledConsumerCss(
  cssSource: string,
  options?: {
    readonly requiredCssRules?: readonly RequiredCssRuleSpec[] | undefined
    readonly forbiddenCssSelectors?: readonly string[] | undefined
  },
): string[]

export function buildMenuListSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildNavListSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildPatternsSmokeSource(): string

export function buildNavbarSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildNavbarNavListSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildTimeRangePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildActionBarSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildCornerMarksSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildGridSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildGridIntersectionsSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildDateTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildIsolatedCapabilityFixtures(options: {
  readonly targets: Omit<TargetRegistryItems, "styles"> & {
    readonly styles?: readonly string[] | undefined
  }
  readonly mode: "t2" | "multi-style"
  readonly tier?: number | undefined
  readonly registryObj?:
    | {
        readonly items: readonly Record<string, unknown>[]
      }
    | undefined
}): IsolatedCapabilityFixtureSpec[]

export function startLoopbackRegistryServer(
  outputDir: string,
): Promise<LoopbackRegistryServer>
