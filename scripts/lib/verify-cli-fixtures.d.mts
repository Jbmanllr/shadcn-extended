import type {
  FixtureConfig,
  IsolatedCapabilityFixtureSpec,
  TargetRegistryItems,
  ZeroDepBarHookSpec,
} from "../verify-cli-install.mjs"

export function createZeroDepBarHookSpecs(registryObj: {
  readonly items: readonly Record<string, unknown>[]
}): readonly ZeroDepBarHookSpec[]

export function buildNavbarSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildNavbarNavigationMenuSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildTimeRangePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildResponsiveTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildDateTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildResponsiveDateTimePickerSmokeSource(
  componentsJson: FixtureConfig["componentsJson"],
): string

export function buildIsolatedCapabilityFixtures(options: {
  readonly targets: TargetRegistryItems
  readonly mode: "t2" | "multi-style"
  readonly tier?: number | undefined
  readonly authoredBasenames?: readonly string[] | undefined
  readonly registryObj: {
    readonly items: readonly Record<string, unknown>[]
  }
}): IsolatedCapabilityFixtureSpec[]
