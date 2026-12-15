import type { SmokeSourceFactory } from "./verify-cli-fixtures.mjs"

export function buildPatternsSmokeSource(): string
export const PatternsSmoke: SmokeSourceFactory
export const buildSectionSmokeSource: SmokeSourceFactory
export const SectionSmoke: SmokeSourceFactory
export const buildGridSmokeSource: SmokeSourceFactory
export const GridSmoke: SmokeSourceFactory
export const buildGridIntersectionsSmokeSource: SmokeSourceFactory
export const GridIntersectionsSmoke: SmokeSourceFactory
export const buildCornerContainerGridSmokeSource: SmokeSourceFactory
export const CornerContainerGridSmoke: SmokeSourceFactory
export const buildAdaptiveDialogSheetCssSmokeSource: SmokeSourceFactory
export const AdaptiveDialogSheetCssSmoke: SmokeSourceFactory
export const buildDrawerKeyboardShellSmokeSource: SmokeSourceFactory
export const DrawerKeyboardShellSmoke: SmokeSourceFactory
export const buildNavbarSmokeSource: SmokeSourceFactory
export const NavbarSmoke: SmokeSourceFactory
export const buildMenuListSmokeSource: SmokeSourceFactory
export const MenuListSmoke: SmokeSourceFactory
export const buildBreadcrumbOverflowSmokeSource: SmokeSourceFactory
export const BreadcrumbOverflowSmoke: SmokeSourceFactory
export const buildNavEntriesSmokeSource: SmokeSourceFactory
export const NavEntriesSmoke: SmokeSourceFactory
export const buildNavigationOverflowSmokeSource: SmokeSourceFactory
export const Resources: SmokeSourceFactory
export const buildNavListSmokeSource: SmokeSourceFactory
export const NavListSmoke: SmokeSourceFactory
export const buildNavbarNavListSmokeSource: SmokeSourceFactory
export const NavbarNavListSmoke: SmokeSourceFactory
export const buildTimePickerSmokeSource: SmokeSourceFactory
export const buildTimeRangePickerSmokeSource: SmokeSourceFactory
export const buildActionBarSmokeSource: SmokeSourceFactory
export const ActionBarSmoke: SmokeSourceFactory
export const buildContainerSmokeSource: SmokeSourceFactory
export const ContainerSmoke: SmokeSourceFactory
export const buildCornerMarksSmokeSource: SmokeSourceFactory
export const CornerMarksSmoke: SmokeSourceFactory
export const buildDateTimePickerSmokeSource: SmokeSourceFactory
export const FIELD_AND_DATE_FIXTURES: Readonly<
  Record<
    "time-field" | "date-field" | "date-picker" | "date-range-picker",
    SmokeSourceFactory
  >
>
