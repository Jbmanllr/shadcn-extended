import type {
  FixtureConfig,
  IsolatedCapabilityFixtureSpec,
  RequiredCssRuleSpec,
  TargetRegistryItems,
  ZeroDepBarHookSpec,
} from "../verify-cli-install.mjs"

export function createZeroDepBarHookSpecs(registryObj: {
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

export function buildContainerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildSectionSmokeSource(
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
  readonly registryObj: {
    readonly items: readonly Record<string, unknown>[]
  }
}): IsolatedCapabilityFixtureSpec[]
