import type { SmokeSourceFactory } from "./verify-cli-fixtures.mjs"

export function buildPatternsSmokeSource(): string
export const buildSectionSmokeSource: SmokeSourceFactory
export const buildGridSmokeSource: SmokeSourceFactory
export const buildGridIntersectionsSmokeSource: SmokeSourceFactory
export const buildCornerContainerGridSmokeSource: SmokeSourceFactory
export const buildAdaptiveDialogSheetCssSmokeSource: SmokeSourceFactory
export const buildDrawerKeyboardShellSmokeSource: SmokeSourceFactory
export const buildNavbarSmokeSource: SmokeSourceFactory
export const buildMenuListSmokeSource: SmokeSourceFactory
export const buildBreadcrumbOverflowSmokeSource: SmokeSourceFactory
export const buildNavEntriesSmokeSource: SmokeSourceFactory
export const buildNavigationOverflowSmokeSource: SmokeSourceFactory
export const buildNavListSmokeSource: SmokeSourceFactory
export const buildNavbarNavListSmokeSource: SmokeSourceFactory
export const buildTimePickerSmokeSource: SmokeSourceFactory
export const buildTimeRangePickerSmokeSource: SmokeSourceFactory
export const buildActionBarSmokeSource: SmokeSourceFactory
export const buildContainerSmokeSource: SmokeSourceFactory
export const buildCornerMarksSmokeSource: SmokeSourceFactory
export const buildDateTimePickerSmokeSource: SmokeSourceFactory
export const buildFacetedFilterSmokeSource: SmokeSourceFactory
export const FIELD_AND_DATE_FIXTURES: Readonly<
  Record<
    "time-field" | "date-field" | "date-picker" | "date-range-picker",
    SmokeSourceFactory
  >
>
