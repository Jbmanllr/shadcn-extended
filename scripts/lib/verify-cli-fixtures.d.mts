import type { StylesheetRuleIndex } from "./css-syntax.mjs"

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

type InstallBatch = readonly [string, ...string[]]

export interface IsolatedCapabilityFixtureSpec {
  readonly name: string
  readonly installSteps: readonly [InstallBatch, ...InstallBatch[]]
  readonly itemKind?: "ui" | "hook" | "style" | undefined
  readonly style?: string | undefined
  readonly aliasMode?: "standard" | "tilde" | undefined
  readonly pairedBasenames: ReadonlySet<string>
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
  readonly smokeSourceFactory?: SmokeSourceFactory | undefined
}

export type SmokeSourceFactory = (
  componentsJson: FixtureConfig["componentsJson"],
) => string

export function validateInstalledConsumerCss(
  cssSource: string | StylesheetRuleIndex,
  options?: {
    readonly requiredCssRules?: readonly RequiredCssRuleSpec[] | undefined
    readonly forbiddenCssSelectors?: readonly string[] | undefined
  },
): string[]

type IsolatedFixtureDefinition = Omit<
  IsolatedCapabilityFixtureSpec,
  | "pairedBasenames"
  | "requiredBasenames"
  | "forbiddenBasenames"
  | "forbidIconImportsInBasenames"
> & {
  readonly basenameRoots?: readonly string[]
  readonly includeUtilsWhenZeroDep?: boolean
  readonly forbidIconImportsInBasenames?: "required" | readonly string[]
}

export function planIsolatedFixtures(options: {
  readonly available: readonly IsolatedFixtureDefinition[]
  readonly itemsByName: ReadonlyMap<string, Record<string, unknown>>
  readonly requested?: readonly string[]
}): IsolatedCapabilityFixtureSpec[]

export function buildIsolatedCapabilityFixtures(options: {
  readonly targets: Omit<TargetRegistryItems, "styles"> & {
    readonly styles?: readonly string[] | undefined
  }
  readonly mode: "t2" | "multi-style"
  readonly fixtures?: readonly string[]
  readonly tier?: number | undefined
  readonly registryObj: {
    readonly items: readonly Record<string, unknown>[]
  }
}): IsolatedCapabilityFixtureSpec[]

export function verifyInstalledFiles(options: {
  readonly fixture: IsolatedCapabilityFixtureSpec
  readonly installedFiles: readonly string[]
  readonly uiDir: string
}): Map<string, string[]>
