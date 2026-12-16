import type { ImportCollector } from "../adaptive-builder-imports"
import {
  CONTENT_STATE_KEY,
  STUDIO_SEEDS,
  pairUsesNativeStaging,
  type EffectiveBuilderPair,
  type ResolvedBuilderTier,
  type StagedStateKey,
} from "../adaptive-builder-model"
import { indent } from "./format"
import type { surfaceProps } from "./surface-props"

interface StateSpec {
  readonly stateVar: string
  readonly setVar: string
  readonly tsType: string
  readonly init: string
  readonly extType?: readonly [string, ...string[]]
}

const formatTupleArgs = (values: readonly number[]) => values.join(", ")

export const STATE_SPECS: Readonly<Record<StagedStateKey, StateSpec>> =
  Object.freeze({
    "faceted-filter": {
      stateVar: "selectedFacets",
      setVar: "setSelectedFacets",
      tsType: "string[]",
      init: JSON.stringify(STUDIO_SEEDS["faceted-filter"]),
    },
    framework: {
      stateVar: "framework",
      setVar: "setFramework",
      tsType: "string | null",
      init: JSON.stringify(STUDIO_SEEDS.framework),
    },
    calendar: {
      stateVar: "date",
      setVar: "setDate",
      tsType: "Date | undefined",
      init: `() => new Date(${JSON.stringify(STUDIO_SEEDS.calendar)})`,
    },
    "calendar-range": {
      stateVar: "dateRange",
      setVar: "setDateRange",
      tsType: "DateRange | undefined",
      init: `() => ({ from: new Date(${JSON.stringify(STUDIO_SEEDS["calendar-range"].from)}), to: new Date(${JSON.stringify(STUDIO_SEEDS["calendar-range"].to)}) })`,
      extType: ["react-day-picker", "type DateRange"],
    },
    "date-picker": {
      stateVar: "date",
      setVar: "setDate",
      tsType: "CalendarDate | null",
      init: `() => new CalendarDate(${formatTupleArgs(STUDIO_SEEDS["date-picker"])})`,
      extType: ["@internationalized/date", "CalendarDate"],
    },
    "date-range-picker": {
      stateVar: "dateRange",
      setVar: "setDateRange",
      tsType: "{ start: CalendarDate; end: CalendarDate } | null",
      init: `() => ({ start: new CalendarDate(${formatTupleArgs(STUDIO_SEEDS["date-range-picker"].start)}), end: new CalendarDate(${formatTupleArgs(STUDIO_SEEDS["date-range-picker"].end)}) })`,
      extType: ["@internationalized/date", "CalendarDate"],
    },
    "time-picker": {
      stateVar: "time",
      setVar: "setTime",
      tsType: "Time | null",
      init: `() => new Time(${formatTupleArgs(STUDIO_SEEDS["time-picker"])})`,
      extType: ["@internationalized/date", "Time"],
    },
    "time-range-picker": {
      stateVar: "timeRange",
      setVar: "setTimeRange",
      tsType: "{ start: Time; end: Time } | null",
      init: `() => ({ start: new Time(${formatTupleArgs(STUDIO_SEEDS["time-range-picker"].start)}), end: new Time(${formatTupleArgs(STUDIO_SEEDS["time-range-picker"].end)}) })`,
      extType: ["@internationalized/date", "Time"],
    },
    "date-time-picker": {
      stateVar: "dateTime",
      setVar: "setDateTime",
      tsType: "ZonedDateTime | null",
      init: `() => parseZonedDateTime(${JSON.stringify(STUDIO_SEEDS["date-time-picker"])})`,
      extType: [
        "@internationalized/date",
        "Time",
        "type ZonedDateTime",
        "parseZonedDateTime",
      ],
    },
  })

export type GenericOverlayId =
  | "drawer"
  | "drawer-keyboard-shell"
  | "sheet"
  | "dialog"
  | "popover"
  | "hover-card"

export type HelperId =
  | "facet-items"
  | "confirm-delete"
  | "save-count"
  | "local-picker"
  | "range-panel"
  | "frameworks"
  | "framework-search"
  | "project-form"
  | "command"
  | "drilldown-hook"
  | "drilldown-body"
  | "selection"
  | "projects"
  | "split"
  | "menu-items"
  | "secondary-menus"
  | "nav-items"
  | "bulk-rows"
  | "breadcrumb-trail"
  | "breadcrumb-overlay"
  | "reading-chapters"
  | "reading-navbar"
  | "scroll-ref"
  | "calendar-props"
  | "date-format"
  | "date-range-format"
  | "date-time-format"

export interface ValueBinding {
  readonly valueExpr: string
  readonly onChangeExpr: string
  readonly triggerReadExpr: string
  readonly stagedVar: string | null
  readonly useHookStaging: boolean
  readonly useNativeStaging: boolean
}

export interface CodegenContext {
  readonly props: ReturnType<typeof surfaceProps>
  readonly sharedRange: boolean
  readonly tiers: readonly ResolvedBuilderTier[]
  readonly localTiers: string
  readonly commitDefaults: string
  readonly syncOverlay: boolean
  readonly imports: ImportCollector
  readonly stagedKey: StagedStateKey | undefined
  readonly usedStateKeys: Set<StagedStateKey>
  readonly helpers: Set<HelperId>
  readonly breadcrumbCollapseRule: string
}

export const ui = (ctx: CodegenContext, pkg: string, names: string) =>
  ctx.imports.addUi(pkg, ...names.split(" "))

export const uiP = (
  ctx: CodegenContext,
  pkg: string,
  prefix: string,
  parts: string,
) =>
  ctx.imports.addUi(
    pkg,
    ...parts.split(" ").map((p) => (p === "." ? prefix : `${prefix}${p}`)),
  )

export function addCalendar(ctx: CodegenContext) {
  ui(ctx, "calendar", "Calendar CalendarDayButton")
  ctx.imports.add("react", "type ComponentProps")
  ctx.helpers.add("calendar-props")
}

const EMPTY_BINDING: ValueBinding = Object.freeze({
  valueExpr: "",
  onChangeExpr: "",
  triggerReadExpr: "",
  stagedVar: null,
  useHookStaging: false,
  useNativeStaging: false,
})

export function resolveBinding(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): ValueBinding {
  const key = CONTENT_STATE_KEY[pair.content.id]
  if (key === undefined) return EMPTY_BINDING
  ctx.usedStateKeys.add(key)
  const spec = STATE_SPECS[key]
  const sv = ctx.stagedKey === key ? "staged" : null
  if (sv !== null) {
    const session = ctx.syncOverlay && pair.container.id !== "inline"
    return {
      valueExpr: session
        ? `(isStaged ? ${sv}.draft : ${sv}.committed)`
        : pair.staged
          ? `(localPicker.open ? ${sv}.draft : ${sv}.committed)`
          : `${sv}.committed`,
      onChangeExpr: session
        ? `(isStaged ? ${sv}.setDraft : ${sv}.commit)`
        : pair.staged
          ? `${sv}.setDraft`
          : `${sv}.commit`,
      triggerReadExpr: `${sv}.committed`,
      stagedVar: sv,
      useHookStaging: session || pair.staged,
      useNativeStaging: false,
    }
  }
  return {
    valueExpr: spec.stateVar,
    onChangeExpr: spec.setVar,
    triggerReadExpr: spec.stateVar,
    stagedVar: null,
    useHookStaging: false,
    useNativeStaging: pairUsesNativeStaging(pair),
  }
}

export function stagedButtons(
  sv: string,
  sync: boolean,
  sizeAttr: string,
  wrapStaged = sync,
): string[] {
  const c = sync ? "; overlay.close()" : "; setOpenedAt(null)"
  return [
    ...(wrapStaged ? ["{isStaged && (<>"] : []),
    `<Button variant="outline"${sizeAttr} onClick={() => { ${sv}.discard()${c} }}>Cancel</Button>`,
    `<Button${sizeAttr} onClick={() => { ${sv}.commit()${c} }}>Apply</Button>`,
    ...(wrapStaged ? ["</>)}"] : []),
  ]
}

export function popupStagedFooter(
  b: ValueBinding,
  ctx: CodegenContext,
): string[] {
  if (!b.useHookStaging || b.stagedVar === null) return []
  ui(ctx, "button", "Button")
  return [
    '    <div className="flex justify-end gap-2 border-t p-2">',
    ...indent(
      stagedButtons(b.stagedVar, ctx.syncOverlay, ' size="sm"'),
      "      ",
    ),
    "    </div>",
  ]
}
