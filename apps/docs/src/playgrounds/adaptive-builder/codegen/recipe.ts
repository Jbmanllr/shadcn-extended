import { surfaceClasses } from "../../../recipes/surface-classes"
import { projectLayout, sectionLayout } from "./layouts"
import {
  FACET_INNER,
  searchState,
  facetSearch,
  frameworkSearch,
} from "../adaptive-builder-search"
import { generateOverflowRecipe } from "../menus-nav/overflow/codegen"
import { readingLines } from "../menus-nav/reading"
import { PREVIEW_CHAPTERS } from "../menus-nav/reading-chapters"
import chaptersSource from "../menus-nav/reading-chapters.tsx?raw"
import navbarSource from "../menus-nav/reading-navbar.tsx?raw"
import calendarSource from "../../../recipes/examples/choose-date.tsx?raw"
import menuSource from "../menus-nav/adaptive-builder-menu-items.tsx?raw"
import navigationSource from "../menus-nav/adaptive-builder-nav-items.tsx?raw"
import {
  sharesTimeRangePicker,
  TEMPORAL_SPECS,
  STUDIO_TIMES,
  temporalAttributes,
  type TemporalContentId,
} from "../adaptive-builder-temporal"
import { bulkRows, commandPalette, drilldownStack } from "./examples"
import { ImportCollector } from "../adaptive-builder-imports"
import { surfaceProps, whenVisible } from "./surface-props"
import {
  indent,
  splitBlock,
  formatBranchProp,
  formatCollapseRule,
} from "./format"
import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"

import {
  persistentHostDeclarations,
  renderPersistentHostReturnLines,
} from "./persistent"
import {
  BUILDER_CONTENT_BY_ID,
  FRAMEWORK_OPTIONS,
  STATUS_OPTIONS,
  INITIAL_PROJECT,
  SAMPLE_PROJECTS,
  WORKSPACE_SECTIONS,
  configUsesBreadcrumbCollapse,
  configUsesOverlay,
  isLayoutContainer,
  isPanel,
  getEffectiveBreadcrumbCollapseMap,
  groupSurfaceTiers,
  pairUsesNativeStaging,
  pairUsesStagedValueHook,
  resolveBuilderCascade,
  resolvePersistentTriggerHost,
  type AdaptiveBuilderConfig,
  type BuilderContentId,
  type EffectiveBuilderPair,
  type ResolvedBuilderTier,
} from "../adaptive-builder-model"

type StagedStateKey =
  | "faceted-filter"
  | "framework"
  | "calendar"
  | "calendar-range"
  | "time-picker"
  | "time-range-picker"
  | "date-time-picker"

type GenericOverlayId =
  | "drawer"
  | "drawer-keyboard-shell"
  | "sheet"
  | "dialog"
  | "popover"
  | "hover-card"

type HelperId =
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

interface StateSpec {
  readonly stateVar: string
  readonly setVar: string
  readonly multiVar: string
  readonly tsType: string
  readonly init: string
  readonly extType?: readonly [string, string]
}

const STATE_SPECS: Readonly<Record<StagedStateKey, StateSpec>> = Object.freeze({
  "faceted-filter": {
    stateVar: "selectedFacets",
    setVar: "setSelectedFacets",
    multiVar: "stagedFacets",
    tsType: "string[]",
    init: '["todo"]',
  },
  framework: {
    stateVar: "framework",
    setVar: "setFramework",
    multiVar: "stagedFramework",
    tsType: "string | null",
    init: '"React Router"',
  },
  calendar: {
    stateVar: "date",
    setVar: "setDate",
    multiVar: "stagedDate",
    tsType: "Date | undefined",
    init: '() => new Date("2026-06-15T12:00:00.000Z")',
  },
  "calendar-range": {
    stateVar: "dateRange",
    setVar: "setDateRange",
    multiVar: "stagedDateRange",
    tsType: "DateRange | undefined",
    init: '() => ({ from: new Date("2026-06-15T12:00:00.000Z"), to: new Date("2026-06-18T12:00:00.000Z") })',
    extType: ["react-day-picker", "type DateRange"],
  },
  "time-picker": {
    stateVar: "time",
    setVar: "setTime",
    multiVar: "stagedTime",
    tsType: "string | null",
    init: '"09:30"',
  },
  "time-range-picker": {
    stateVar: "timeRange",
    setVar: "setTimeRange",
    multiVar: "stagedTimeRange",
    tsType: "{ readonly from: string; readonly to: string } | null",
    init: '{ from: "09:00", to: "10:30" }',
  },
  "date-time-picker": {
    stateVar: "dateTime",
    setVar: "setDateTime",
    multiVar: "stagedDateTime",
    tsType: "Date | undefined",
    init: '() => new Date("2026-06-15T14:30:00.000Z")',
  },
})

const CONTENT_STATE_KEY: Readonly<
  Partial<Record<BuilderContentId, StagedStateKey>>
> = Object.freeze({
  "faceted-filter": "faceted-filter",
  combobox: "framework",
  select: "framework",
  calendar: "calendar",
  "calendar-range": "calendar-range",
  "time-picker": "time-picker",
  "time-range-picker": "time-range-picker",
  "date-time-picker": "date-time-picker",
})

const isTemporal = (id: BuilderContentId): id is TemporalContentId =>
  id === "time-picker" ||
  id === "time-range-picker" ||
  id === "date-time-picker"

interface ValueBinding {
  readonly valueExpr: string
  readonly onChangeExpr: string
  readonly triggerReadExpr: string
  readonly stagedVar: string | null
  readonly useHookStaging: boolean
  readonly useNativeStaging: boolean
}

interface CodegenContext {
  readonly props: ReturnType<typeof surfaceProps>
  readonly sharedRange: boolean
  readonly tiers: readonly ResolvedBuilderTier[]
  readonly localTiers: string
  readonly commitDefaults: string
  readonly syncOverlay: boolean
  readonly imports: ImportCollector
  readonly stagedHookVars: ReadonlyMap<StagedStateKey, string>
  readonly stagedHookOrder: readonly StagedStateKey[]
  readonly usedStateKeys: Set<StagedStateKey>
  readonly helpers: Set<HelperId>
  readonly breadcrumbCollapseRule: string
}

const ui = (ctx: CodegenContext, pkg: string, names: string) =>
  ctx.imports.add(`@/components/ui/${pkg}`, ...names.split(" "))

const uiP = (ctx: CodegenContext, pkg: string, prefix: string, parts: string) =>
  ctx.imports.add(
    `@/components/ui/${pkg}`,
    ...parts.split(" ").map((p) => (p === "." ? prefix : `${prefix}${p}`)),
  )

const EMPTY_BINDING: ValueBinding = Object.freeze({
  valueExpr: "",
  onChangeExpr: "",
  triggerReadExpr: "",
  stagedVar: null,
  useHookStaging: false,
  useNativeStaging: false,
})

function resolveBinding(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): ValueBinding {
  const key = CONTENT_STATE_KEY[pair.content.id]
  if (key === undefined) return EMPTY_BINDING
  ctx.usedStateKeys.add(key)
  const spec = STATE_SPECS[key]
  const sv = ctx.stagedHookVars.get(key) ?? null
  if (!ctx.syncOverlay && pair.container.id !== "inline")
    ctx.helpers.add("local-picker")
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

function stagedButtons(sv: string, sync: boolean, sizeAttr: string): string[] {
  const c = sync ? "; overlay.close()" : "; setOpenedAt(null)"
  return [
    ...(sync ? ["{isStaged && (<>"] : []),
    `<Button variant="outline"${sizeAttr} onClick={() => { ${sv}.discard()${c} }}>Cancel</Button>`,
    `<Button${sizeAttr} onClick={() => { ${sv}.commit()${c} }}>Apply</Button>`,
    ...(sync ? ["</>)}"] : []),
  ]
}

function popupStagedFooter(b: ValueBinding, ctx: CodegenContext): string[] {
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

const dateRangeLabel = (r: string) =>
  `{${r}?.from ? (${r}.to ? \`\${MONTH_DAY_FORMATTER.format(${r}.from)} – \${MONTH_DAY_FORMATTER.format(${r}.to)}\` : MONTH_DAY_FORMATTER.format(${r}.from)) : "Pick date range"}`

function facetedInlineLines(b: ValueBinding, ctx: CodegenContext): string[] {
  ctx.helpers.add("facet-items")
  uiP(
    ctx,
    "faceted-filter",
    "FacetedFilter",
    "Clear Empty Footer Inline Input Item List SelectAll",
  )
  return [
    `<FacetedFilterInline title="Status" items={FACET_ITEMS}${facetSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
    ...indent(FACET_INNER, "  "),
    "  <FacetedFilterFooter><FacetedFilterClear /></FacetedFilterFooter>",
    "</FacetedFilterInline>",
  ]
}

function comboboxInlineLines(
  b: ValueBinding,
  closeOnSelect: boolean,
  panel: boolean,
  ctx: CodegenContext,
): string[] {
  ctx.helpers.add("frameworks")
  ctx.helpers.add("framework-search")
  uiP(ctx, "combobox", "Combobox", ". Empty Input Item List")
  const onChange = closeOnSelect
    ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? "if (!isStaged) overlay.close()" : "overlay.close()"} }`
    : b.onChangeExpr
  return [
    `<Combobox inline open items={FRAMEWORK_OPTIONS}${frameworkSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${onChange}}>`,
    `  <ComboboxInput aria-label="Target framework" data-adaptive-focus="framework" data-adaptive-inline="" showTrigger={false} placeholder="Search frameworks…" className="${panel ? surfaceClasses.comboboxInput : "w-full"}" />`,
    '  <ComboboxEmpty className="flex empty:hidden">No frameworks found.</ComboboxEmpty>',
    `  <ComboboxList className="${panel ? surfaceClasses.comboboxList : "max-h-40"}">`,
    `    {(item: string) => <ComboboxItem key={item} value={item}${panel ? ' className="min-h-11"' : ""}>{item}</ComboboxItem>}`,
    "  </ComboboxList>",
    "</Combobox>",
  ]
}

function selectListLines(
  b: ValueBinding,
  closeOnSelect: boolean,
  panel: boolean,
  ctx: CodegenContext,
): string[] {
  ctx.helpers.add("frameworks")
  ui(ctx, "radio-group", "RadioGroup RadioGroupItem")
  const c = closeOnSelect
    ? !ctx.syncOverlay
      ? "; setOpenedAt(null)"
      : b.useHookStaging
        ? "; if (!isStaged) overlay.close()"
        : "; overlay.close()"
    : ""
  return [
    `<RadioGroup aria-label="Target framework" value={${b.valueExpr} ?? FRAMEWORK_OPTIONS[0]} onValueChange={(next) => { if (typeof next === "string") { ${b.onChangeExpr}(next)${c} } }}>`,
    "  {FRAMEWORK_OPTIONS.map((option) => (",
    `    <label key={option} className="${panel ? surfaceClasses.choice : "flex items-center gap-2"}"><RadioGroupItem aria-label={option} value={option} />{option}</label>`,
    "  ))}",
    "</RadioGroup>",
  ]
}

function bulkButtonLines(closeOverlay: boolean, ctx: CodegenContext): string[] {
  ui(ctx, "button", "Button")
  const c = !closeOverlay
    ? ""
    : ctx.syncOverlay
      ? "; overlay.close()"
      : "; setOpenedAt(null)"
  return [
    closeOverlay
      ? '<div className="@container"><div className="grid grid-cols-2 gap-2 *:min-h-11 @max-[15rem]:grid-cols-1 @min-[31rem]:grid-cols-4">'
      : '<div className="flex flex-wrap gap-2">',
    `  <Button size="sm" variant="outline" onClick={() => { runBulkAction("Archived")${c} }}>Archive ({selectedCount})</Button>`,
    `  <Button size="sm" variant="outline" onClick={() => { runBulkAction("Exported")${c} }}>Export</Button>`,
    `  <Button size="sm" variant="destructive" onClick={() => { runBulkAction("Deleted")${c} }}>Delete</Button>`,
    `  <Button size="sm" variant="ghost" onClick={() => { clearSelection()${c} }}>Clear</Button>`,
    closeOverlay ? "</div></div>" : "</div>",
  ]
}

function temporalPanelLines(
  kind: TemporalContentId,
  b: ValueBinding,
  ctx: CodegenContext,
  inline = false,
): string[] {
  const s = TEMPORAL_SPECS[kind]
  const P = s.prefix
  uiP(ctx, kind, P, s.panelParts)
  return [
    `<${P} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}${temporalAttributes(kind)}>`,
    `  <${P}Panel${inline ? ' className="w-full"' : ""}>`,
    ...s.panelBody(inline),
    `  </${P}Panel>`,
    `</${P}>`,
  ]
}

function menuOrNavLine(
  pair: EffectiveBuilderPair,
  isMenu: boolean,
  inOverlay: boolean,
  ctx: CodegenContext,
): string {
  if (isMenu) {
    ctx.helpers.add("menu-items")
    ui(ctx, "menu-list", "MenuList")
    if (inOverlay && ctx.syncOverlay) return "<MenuList {...menu.list} />"
    if (inOverlay) ctx.helpers.add("local-picker")
    const c = inOverlay ? " onClose={() => setOpenedAt(null)}" : ""
    return `<MenuList subMode="${pair.content.menuSubMode ?? "drilldown"}"${c}>{menuItems}</MenuList>`
  }
  ctx.helpers.add("nav-items")
  ui(ctx, "nav-list", "NavList")
  if (inOverlay && ctx.syncOverlay) return "<NavList {...nav.list} />"
  if (inOverlay) ctx.helpers.add("local-picker")
  const n = inOverlay ? " onNavigate={() => setOpenedAt(null)}" : ""
  return `<NavList mode="${pair.content.navMode ?? "drilldown"}"${n}>{navItems}</NavList>`
}

function renderInlineContentLines(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): string[] {
  const { content } = pair
  const b = resolveBinding(pair, ctx)

  switch (content.id) {
    case "form":
      ctx.helpers.add("project-form")
      uiP(ctx, "card", "Card", ". Content Description Footer Header Title")
      ui(ctx, "button", "Button")
      return splitBlock(`<Card size="sm">
  <CardHeader>
    <CardTitle>Inline workspace settings</CardTitle>
    <CardDescription>Rendered inline with 0 B overlay.</CardDescription>
  </CardHeader>
  <CardContent>{projectForm}</CardContent>
  <CardFooter>
    <Button size="sm" variant="outline" onClick={() => setProjectName(${JSON.stringify(INITIAL_PROJECT.projectName)})}>Reset</Button>
    <Button size="sm" type="submit" form={formId}>Save changes</Button>
  </CardFooter>
</Card>`)

    case "drilldown":
      ctx.helpers.add("drilldown-hook")
      ctx.helpers.add("drilldown-body")
      return ['<div className="rounded-lg border p-3">{drilldownContent}</div>']

    case "command-panel":
      ctx.helpers.add("command")
      return [
        '<div className="rounded-xl border bg-card">{commandPalette}</div>',
      ]

    case "alert-confirm":
      uiP(ctx, "card", "Card", ". Description Footer Header Title")
      ui(ctx, "button", "Button")
      return splitBlock(`<Card size="sm">
  <CardHeader>
    <CardTitle>Delete project?</CardTitle>
    <CardDescription>This action cannot be undone.</CardDescription>
  </CardHeader>
  <CardFooter><Button variant="destructive" size="sm" onClick={confirmDelete}>Delete</Button></CardFooter>
</Card>`)

    case "faceted-filter":
      return facetedInlineLines(b, ctx)

    case "combobox":
      return [
        '<div className="rounded-lg border p-3">',
        ...indent(comboboxInlineLines(b, false, false, ctx), "  "),
        "</div>",
      ]

    case "select":
      return [
        '<div className="rounded-lg border p-2">',
        ...indent(selectListLines(b, false, false, ctx), "  "),
        "</div>",
      ]

    case "calendar":
    case "calendar-range":
      addCalendar(ctx)
      return [
        `<Calendar {...calendar} {...calendarProps(false)} mode="${content.id === "calendar-range" ? "range" : "single"}" selected={${b.valueExpr}} onSelect={${b.onChangeExpr}} className="rounded-lg border" />`,
      ]

    case "time-picker":
    case "time-range-picker":
    case "date-time-picker":
      return temporalPanelLines(content.id, b, ctx, true)

    case "menu-list":
      return [menuOrNavLine(pair, true, false, ctx)]

    case "nav-list":
      return [menuOrNavLine(pair, false, false, ctx)]

    case "breadcrumb":
      ctx.helpers.add("breadcrumb-trail")
      return ["renderBreadcrumbTrail()"]

    case "bulk-actions":
      ctx.helpers.add("bulk-rows")
      return [
        '<div className="space-y-3">',
        "  {selectableRows}",
        '  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5">',
        '    <span className="text-sm font-medium">{selectedCount} selected</span>',
        ...indent(bulkButtonLines(false, ctx), "    "),
        "  </div>",
        "</div>",
      ]

    case "accordion":
    case "tabs": {
      ctx.helpers.add("selection")
      const vertical = content.orientation === "vertical"
      if (content.id === "tabs") {
        ctx.imports.add("@base-ui/react/tabs", "Tabs as TabsPrimitive")
        uiP(ctx, "tabs", "Tabs", "Content List Trigger")
      } else {
        uiP(ctx, "accordion", "Accordion", ". Content Item Trigger")
      }
      return splitBlock(
        sectionLayout(content.id, vertical, isPanel(pair.container)),
      )
    }

    case "card-list":
    case "data-table":
    case "split-workbench":
      ctx.helpers.add("projects")
      ui(ctx, "button", "Button")
      ui(ctx, "badge", "Badge")
      if (content.id === "data-table") {
        uiP(ctx, "table", "Table", ". Header Body Row Head Cell")
      } else {
        uiP(ctx, "card", "Card", ". Description Footer Header Title")
        if (content.id === "split-workbench") ctx.helpers.add("split")
      }
      return splitBlock(
        projectLayout(content.id, pair.container.id === "inline"),
      )

    case "navbar":
    case "scroll-progress":
      ctx.helpers.add("reading-chapters")
      ctx.helpers.add(content.id === "navbar" ? "reading-navbar" : "scroll-ref")
      return readingLines(ctx.imports, content.id, content.scrollProgressEdge)

    case "by-input":
      ui(ctx, "by-input", "ByInput")
      ui(ctx, "button", "Button")
      ctx.helpers.add("save-count")
      return splitBlock(`<div className="flex flex-col gap-3">
  <ByInput
    fine={<Button type="button" onClick={saveDraft} variant="outline" size="sm">Save draft</Button>}
    coarse={<Button type="button" onClick={saveDraft} className="min-h-11 w-full">Tap to save draft</Button>}
  />
  <p role="status">{saveCount > 0 && "Saved " + saveCount + (saveCount === 1 ? " time." : " times.")}</p>
</div>`)

    default: {
      const _exhaustive: never = content.id
      return _exhaustive
    }
  }
}

function renderNativePopupLines(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): string[] {
  const { content } = pair
  const placement = ctx.props.popup(pair)
  const b = resolveBinding(pair, ctx)
  const rootS = ctx.syncOverlay ? " {...overlay.root}" : " {...localPicker}"
  const choiceRoot =
    ctx.syncOverlay && b.useHookStaging
      ? rootS +
        ` onOpenChange={(open, details) => {
    if (!open && isStaged && details.reason === "item-press") details.cancel()
    else overlay.root.onOpenChange(open, details)
  }}`
      : rootS
  const trigS = ctx.syncOverlay ? " {...overlay.trigger}" : ""
  const contS = ctx.syncOverlay ? " {...overlay.content}" : ""

  if (content.id === "faceted-filter") {
    ctx.helpers.add("facet-items")
    uiP(
      ctx,
      "faceted-filter",
      "FacetedFilter",
      ". Clear Content Empty Footer Input Item List SelectAll Trigger",
    )
    const acts =
      b.useHookStaging && b.stagedVar !== null
        ? (ui(ctx, "button", "Button"),
          stagedButtons(b.stagedVar, ctx.syncOverlay, ' size="sm"'))
        : []
    return [
      `<FacetedFilter${rootS} title="Status" items={FACET_ITEMS}${facetSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
      `  <FacetedFilterTrigger${trigS} />`,
      `  <FacetedFilterContent${contS}${placement} className="w-64">`,
      ...indent(FACET_INNER, "    "),
      ...(acts.length > 0
        ? [
            "    <FacetedFilterFooter>",
            '      <FacetedFilterClear className="me-auto" />',
            ...indent(acts, "      "),
            "    </FacetedFilterFooter>",
          ]
        : [
            "    <FacetedFilterFooter><FacetedFilterClear /></FacetedFilterFooter>",
          ]),
      "  </FacetedFilterContent>",
      "</FacetedFilter>",
    ]
  }

  if (content.id === "combobox") {
    ctx.helpers.add("frameworks")
    ctx.helpers.add("framework-search")
    uiP(ctx, "combobox", "Combobox", ". Content Empty Input Item List")
    return [
      `<Combobox${choiceRoot} modal={false} items={FRAMEWORK_OPTIONS}${frameworkSearch(ctx.syncOverlay, b.triggerReadExpr)} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
      `  <ComboboxInput${trigS} aria-label="Target framework" data-adaptive-focus="framework" placeholder="Search frameworks…" className="w-64" />`,
      `  <ComboboxContent${contS}${placement}>`,
      "    <ComboboxEmpty>No framework found.</ComboboxEmpty>",
      "    <ComboboxList>{(item) => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList>",
      ...popupStagedFooter(b, ctx),
      "  </ComboboxContent>",
      "</Combobox>",
    ]
  }

  if (content.id === "select") {
    ctx.helpers.add("frameworks")
    uiP(ctx, "select", "Select", ". Content Item Trigger Value")
    const modal = ctx.syncOverlay ? " modal={overlay.modal === true}" : ""
    return [
      `<Select${choiceRoot}${modal} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
      `  <SelectTrigger${trigS} aria-label="Target framework" className="w-56"><SelectValue placeholder="Choose framework" /></SelectTrigger>`,
      `  <SelectContent alignItemWithTrigger={false}${contS}${placement}>`,
      "    {FRAMEWORK_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}",
      ...popupStagedFooter(b, ctx),
      "  </SelectContent>",
      "</Select>",
    ]
  }

  if (isTemporal(content.id)) {
    const s = TEMPORAL_SPECS[content.id]
    const P = s.prefix
    uiP(ctx, content.id, P, s.popupParts)
    const commitAttr = b.useNativeStaging
      ? ' commitMode="staged"'
      : b.useHookStaging
        ? ctx.syncOverlay
          ? " closeOnSelect={!isStaged}"
          : " closeOnSelect={false}"
        : ""
    let acts: string[] = []
    if (b.useNativeStaging) {
      uiP(ctx, content.id, P, "Apply Cancel")
      acts = [`<${P}Cancel />`, `<${P}Apply />`]
    } else if (b.useHookStaging && b.stagedVar !== null) {
      ui(ctx, "button", "Button")
      acts = stagedButtons(b.stagedVar, ctx.syncOverlay, ' size="sm"')
    }
    return [
      `<${P}${rootS}${commitAttr} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}${temporalAttributes(content.id)}>`,
      `  <${P}Trigger${trigS} className="${s.triggerW}"><${P}Value placeholder="${s.placeholder}" /></${P}Trigger>`,
      `  <${P}Content${contS}${placement}>`,
      ...s.popupBody,
      ...(acts.length > 0
        ? [
            `    <${P}Footer visibility="always">`,
            `      ${s.lead}`,
            ...indent(acts, "      "),
            `    </${P}Footer>`,
          ]
        : [`    <${P}Footer visibility="always">${s.leadSingle}</${P}Footer>`]),
      `  </${P}Content>`,
      `</${P}>`,
    ]
  }

  return renderOverlayShellLines(pair, "popover", ctx)
}

interface OverlayDesc {
  readonly triggerLabel: string
  readonly triggerRender: string
  readonly title: string
  readonly description: string
  readonly bodyLines: readonly string[]
  readonly primaryAction?: "save" | "delete"
  readonly omitFooter?: boolean
  readonly binding: ValueBinding
}

function describeOverlay(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): OverlayDesc {
  const { content } = pair
  const b = resolveBinding(pair, ctx)
  const closeImm = ctx.syncOverlay || !pair.staged
  const outline = 'render={<Button variant="outline" />}'
  if (content.id !== "breadcrumb") ui(ctx, "button", "Button")

  const mk = (
    triggerLabel: string,
    title: string,
    description: string,
    bodyLines: readonly string[],
    extra?: Partial<OverlayDesc>,
  ): OverlayDesc => ({
    triggerLabel,
    triggerRender: outline,
    title,
    description,
    bodyLines,
    binding: b,
    ...extra,
  })

  switch (content.id) {
    case "form": {
      ctx.helpers.add("project-form")
      return mk(
        "Edit project",
        "Edit project",
        BUILDER_CONTENT_BY_ID.form.description,
        ["{projectForm}"],
        { primaryAction: "save" },
      )
    }

    case "drilldown":
      ctx.helpers.add("drilldown-hook")
      ctx.helpers.add("drilldown-body")
      return mk(
        "Workspace settings",
        "Workspace settings",
        "Drilldown stack persists across breakpoints.",
        ["{drilldownContent}"],
      )

    case "command-panel":
      ctx.helpers.add("command")
      return mk(
        "Command palette",
        "Command palette",
        "Search workspace actions.",
        ["{commandPalette}"],
      )

    case "alert-confirm":
      return mk(
        "Delete project",
        "Delete project?",
        "This action cannot be undone.",
        [],
        {
          triggerRender: 'render={<Button variant="destructive" />}',
          primaryAction: "delete",
        },
      )

    case "faceted-filter":
      return mk(
        `Status ({${b.triggerReadExpr}.length})`,
        "Filter status",
        "Choose matching statuses.",
        facetedInlineLines(b, ctx),
      )

    case "combobox":
      return mk(
        `{${b.triggerReadExpr} ?? "Select framework"}`,
        "Select framework",
        "Search and select a framework.",
        comboboxInlineLines(b, closeImm, isPanel(pair.container), ctx),
      )

    case "select":
      return mk(
        `{${b.triggerReadExpr} ?? "Choose framework"}`,
        "Choose framework",
        "Pick one framework.",
        selectListLines(b, closeImm, isPanel(pair.container), ctx),
      )

    case "calendar":
    case "calendar-range": {
      const isRange = content.id === "calendar-range"
      ctx.helpers.add(isRange ? "date-range-format" : "date-format")
      addCalendar(ctx)
      const onSel =
        !isRange && closeImm
          ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? "if (!isStaged) overlay.close()" : "overlay.close()"} }`
          : b.onChangeExpr
      return mk(
        isRange
          ? dateRangeLabel(b.triggerReadExpr)
          : `{${b.triggerReadExpr} ? DATE_FORMATTER.format(${b.triggerReadExpr}) : "Pick a date"}`,
        isRange ? "Pick date range" : "Pick a date",
        isRange ? "Choose start and end dates." : "Choose a calendar date.",
        [
          '<div className="flex justify-center">',
          `  <Calendar {...calendar} {...calendarProps(${isPanel(pair.container)})} mode="${isRange ? "range" : "single"}" selected={${b.valueExpr}} onSelect={${onSel}} />`,
          "</div>",
        ],
      )
    }

    case "time-picker":
    case "time-range-picker":
    case "date-time-picker": {
      const r = b.triggerReadExpr
      if (ctx.sharedRange || b.useNativeStaging) {
        ctx.helpers.add("range-panel")
        uiP(
          ctx,
          "time-range-picker",
          "TimeRangePicker",
          ". Apply Cancel Duration Footer Panel Slots Value",
        )
        return mk(
          '<TimeRangePickerValue placeholder="Pick range" />',
          "Focus block",
          "Select a start and end time.",
          ["{rangePanel}"],
        )
      }
      if (content.id === "date-time-picker") {
        ctx.helpers.add("date-time-format")
      }
      const label =
        content.id === "time-picker"
          ? `{${r} ?? "Pick time"}`
          : content.id === "time-range-picker"
            ? `{${r} ? \`\${${r}.from} – \${${r}.to}\` : "Pick time range"}`
            : `{${r} ? DATE_TIME_FORMATTER.format(${r}) : "Pick date & time"}`
      return mk(
        label,
        TEMPORAL_SPECS[content.id].title,
        "Select a value.",
        temporalPanelLines(content.id, b, ctx),
      )
    }

    case "menu-list":
      return mk(
        "Document actions",
        "Document actions",
        BUILDER_CONTENT_BY_ID[content.id].description,
        [menuOrNavLine(pair, true, true, ctx)],
      )

    case "nav-list":
      return mk(
        "Navigation menu",
        "Workspace navigation",
        BUILDER_CONTENT_BY_ID[content.id].description,
        [menuOrNavLine(pair, false, true, ctx)],
      )

    case "breadcrumb":
      ctx.helpers.add("breadcrumb-trail")
      ctx.helpers.add("breadcrumb-overlay")
      ui(ctx, "menu-list", "MenuList")
      return mk(
        "<BreadcrumbEllipsis />",
        "Navigate to",
        "Choose a collapsed breadcrumb level.",
        [
          `<MenuList${ctx.syncOverlay ? " onClose={overlay.close}" : ""}>{collapsedItems}</MenuList>`,
        ],
        {
          triggerRender:
            'render={<button type="button" aria-label="Show collapsed breadcrumbs" />}',
          omitFooter: true,
        },
      )

    case "bulk-actions":
      ctx.helpers.add("bulk-rows")
      if (!ctx.syncOverlay) ctx.helpers.add("local-picker")
      return mk(
        "Actions ({selectedCount})",
        "Bulk actions",
        "{selectedCount} documents selected.",
        bulkButtonLines(true, ctx),
        {
          triggerRender:
            'render={<Button variant="outline" disabled={selectedCount === 0} />}',
        },
      )

    default:
      return mk(
        "Open panel",
        "Workspace panel",
        "Rendered inside the active overlay.",
        renderInlineContentLines(pair, ctx),
      )
  }
}

function addCalendar(ctx: CodegenContext) {
  ui(ctx, "calendar", "Calendar CalendarDayButton")
  ctx.imports.add("react", "type ComponentProps")
  ctx.helpers.add("calendar-props")
}

function renderPopoverCalendar(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): string[] {
  const { content } = pair
  const b = resolveBinding(pair, ctx)
  const isRange = content.id === "calendar-range"
  ctx.helpers.add(isRange ? "date-range-format" : "date-format")
  ui(ctx, "button", "Button")
  addCalendar(ctx)
  uiP(ctx, "popover", "Popover", ". Content Trigger")

  const label = isRange
    ? dateRangeLabel(b.triggerReadExpr)
    : `{${b.triggerReadExpr} ? DATE_FORMATTER.format(${b.triggerReadExpr}) : "Pick a date"}`
  const onSel =
    !isRange && ctx.syncOverlay
      ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? "if (!isStaged) overlay.close()" : "overlay.close()"} }`
      : b.onChangeExpr

  return [
    `<Popover${ctx.syncOverlay ? " {...overlay.root}" : " {...localPicker}"}>`,
    `  <PopoverTrigger${ctx.syncOverlay ? " {...overlay.trigger}" : ""} render={<Button variant="outline" />}>${label}</PopoverTrigger>`,
    `  <PopoverContent${ctx.syncOverlay ? " {...overlay.content}" : ""}${ctx.props.popup(pair)} className="w-auto p-0">`,
    `    <Calendar {...calendar} {...calendarProps(${isPanel(pair.container)})} mode="${isRange ? "range" : "single"}" selected={${b.valueExpr}} onSelect={${onSel}} />`,
    ...popupStagedFooter(b, ctx),
    "  </PopoverContent>",
    "</Popover>",
  ]
}

const SHELL_PKG: Readonly<
  Record<Exclude<GenericOverlayId, "hover-card">, readonly [string, string]>
> = Object.freeze({
  drawer: ["drawer", "Drawer"],
  "drawer-keyboard-shell": ["drawer", "Drawer"],
  sheet: ["sheet", "Sheet"],
  dialog: ["dialog", "Dialog"],
  popover: ["popover", "Popover"],
})

function buildOverlayFooter(
  pair: EffectiveBuilderPair,
  cid: Exclude<GenericOverlayId, "hover-card">,
  desc: OverlayDesc,
  ctx: CodegenContext,
): string[] {
  if (desc.omitFooter) return []
  const { binding: b, primaryAction } = desc
  const [pkg, P] = SHELL_PKG[cid]
  const isPop = cid === "popover"
  // Keep the focused field in view when a short Drawer has two actions.
  const footerClass =
    P === "Drawer" && primaryAction === "save"
      ? ' className="shrink-0 *:min-h-11 [@media(max-height:24rem)]:flex-row [@media(max-height:24rem)]:flex-wrap [@media(max-height:24rem)]:*:flex-auto"'
      : isPanel(pair.container)
        ? ' className="shrink-0 *:min-h-11"'
        : ""

  if (ctx.sharedRange || b.useNativeStaging) {
    if (isPop)
      return ["<TimeRangePickerFooter>{rangeActions}</TimeRangePickerFooter>"]
    uiP(ctx, pkg, P, "Footer")
    const footer = `<${P}Footer${footerClass}>{rangeActions}</${P}Footer>`
    return [ctx.sharedRange ? `{isStaged && ${footer}}` : footer]
  }

  if (b.useHookStaging && b.stagedVar !== null) {
    ui(ctx, "button", "Button")
    const btns = stagedButtons(
      b.stagedVar,
      ctx.syncOverlay,
      isPop ? ' size="sm"' : "",
    )
    if (isPop) {
      return [
        '<div className="mt-2 flex justify-end gap-2 border-t pt-2">',
        ...indent(btns, "  "),
        "</div>",
      ]
    }
    const close =
      ctx.syncOverlay && ctx.props.visibility(pair, "showFooterClose")
    if (close) {
      uiP(ctx, pkg, P, "Close")
      btns.push(
        `{!isStaged && ${close === true ? "" : close + " && "}<${P}Close data-adaptive-focus="close" render={<Button variant="outline" />}>Close</${P}Close>}`,
      )
    }
    uiP(ctx, pkg, P, "Footer")
    return [
      `<${P}Footer${footerClass}>`,
      ...indent(btns, "  "),
      `</${P}Footer>`,
    ]
  }

  const wantsClose =
    primaryAction === "delete" ||
    ((!isPop || ctx.syncOverlay) &&
      ctx.props.visibility(pair, "showFooterClose"))
  if (!wantsClose && !primaryAction) return []

  const size = isPop ? ' size="sm"' : ""
  const primary =
    primaryAction === "save"
      ? `<Button data-adaptive-focus="save" type="submit" form={formId}${size}>Save changes</Button>`
      : primaryAction === "delete"
        ? `<Button data-adaptive-focus="delete" variant="destructive" onClick={confirmDelete}${size}>Delete</Button>`
        : null
  const closeLabel = primaryAction === "delete" ? "Cancel" : "Close"

  if (!isPop) uiP(ctx, pkg, P, "Footer")
  const items: string[] = []
  if (wantsClose) {
    if (!isPop) uiP(ctx, pkg, P, "Close")
    ui(ctx, "button", "Button")
    const close = isPop
      ? `<Button data-adaptive-focus="${closeLabel.toLowerCase()}" variant="outline" size="sm" onClick={${ctx.syncOverlay ? "overlay.close" : "() => setOpenedAt(null)"}}>${closeLabel}</Button>`
      : `<${P}Close data-adaptive-focus="${closeLabel.toLowerCase()}" render={<Button variant="outline" />}>${closeLabel}</${P}Close>`
    items.push(primary ? whenVisible(wantsClose, close) : close)
  }
  if (primary) items.push(primary)
  const footer = [
    isPop
      ? '<div className="mt-2 flex justify-end gap-2 border-t pt-2">'
      : `<${P}Footer${footerClass}>`,
    ...indent(items, "  "),
    isPop ? "</div>" : `</${P}Footer>`,
  ]
  return !primary && typeof wantsClose === "string"
    ? [`{${wantsClose} && (`, ...indent(footer, "  "), ")}"]
    : footer
}

function renderOverlayShellLines(
  pair: EffectiveBuilderPair,
  cid: GenericOverlayId,
  ctx: CodegenContext,
  options?: {
    readonly omitTrigger?: boolean | undefined
    readonly titleOverride?: string | undefined
    readonly bodyLinesOverride?: readonly string[] | undefined
  },
): string[] {
  const { content } = pair
  if (
    cid === "popover" &&
    (content.id === "calendar" || content.id === "calendar-range")
  ) {
    return renderPopoverCalendar(pair, ctx)
  }

  const baseDesc = describeOverlay(pair, ctx)
  const desc: OverlayDesc =
    options?.titleOverride !== undefined ||
    options?.bodyLinesOverride !== undefined
      ? {
          ...baseDesc,
          ...(options.titleOverride !== undefined
            ? { title: options.titleOverride }
            : {}),
          ...(options.bodyLinesOverride !== undefined
            ? { bodyLines: options.bodyLinesOverride }
            : {}),
        }
      : baseDesc
  const session =
    content.id === "nav-list"
      ? "nav"
      : content.id === "menu-list"
        ? "menu"
        : "overlay"
  const bindDrill = content.id === "drilldown" && cid !== "hover-card"
  if (bindDrill) ctx.helpers.add("drilldown-hook")

  const rootS = bindDrill
    ? ctx.syncOverlay
      ? " {...drilldown.bindOverlay(overlay.root)}"
      : " {...drilldown.bindOverlay({})}"
    : ctx.syncOverlay
      ? ` {...${session}.root}`
      : session !== "overlay" ||
          CONTENT_STATE_KEY[content.id] ||
          content.id === "bulk-actions"
        ? " {...localPicker}"
        : ""
  const trigS = ctx.syncOverlay ? " {...overlay.trigger}" : ""
  const contS =
    content.id === "bulk-actions" && cid !== "hover-card"
      ? ctx.syncOverlay
        ? " {...(selectedCount ? overlay.content : overlay.getContentProps({ finalFocus: selectAllRef }))}"
        : " finalFocus={selectedCount ? undefined : selectAllRef}"
      : ctx.syncOverlay
        ? ` {...${session}.content}`
        : ""

  let shell: string[]

  if (cid === "hover-card") {
    const hcS = ctx.syncOverlay ? " {...overlay.hoverCardContent}" : ""
    uiP(ctx, "hover-card", "HoverCard", ". Content Trigger")
    shell = [
      `<HoverCard${rootS}>`,
      `  <HoverCardTrigger${trigS} ${desc.triggerRender}>${desc.triggerLabel}</HoverCardTrigger>`,
      `  <HoverCardContent${hcS}${ctx.props.popup(pair)}>`,
      ...indent(desc.bodyLines, "    "),
      "  </HoverCardContent>",
      "</HoverCard>",
    ]
  } else {
    const footer = buildOverlayFooter(pair, cid, desc, ctx)
    const [pkg, P] = SHELL_PKG[cid]
    const isDrawer = pkg === "drawer"
    const isKb = cid === "drawer-keyboard-shell"
    const omitTrigger = options?.omitTrigger === true
    uiP(
      ctx,
      pkg,
      P,
      `. Description Header Title${omitTrigger ? "" : " Trigger"}${isKb ? "" : " Content"}`,
    )

    const rootExtra = isDrawer
      ? ctx.props.attribute(pair, "swipeDirection", (c) =>
          edgeToDrawerSwipeDirection(c.edge),
        ) +
        ctx.props.attribute(
          pair,
          "showSwipeHandle",
          (c) => c.showSwipeHandle ?? true,
          false,
        )
      : ""
    const cornerClose =
      isDrawer && ctx.props.visibility(pair, "showCloseButton")
    if (cornerClose) {
      ui(ctx, "drawer", "DrawerClose")
      ui(ctx, "button", "Button")
      ctx.imports.add("lucide-react", "XIcon")
    }
    if (isKb) uiP(ctx, "drawer-keyboard-shell", "DrawerKeyboardShell", ". Body")

    const cTag = isKb ? "DrawerKeyboardShell" : `${P}Content`
    const closeButton =
      cid === "sheet" || cid === "dialog"
        ? ctx.props.attribute(
            pair,
            "showCloseButton",
            (c) => c.showCloseButton ?? true,
            true,
          )
        : ""
    const cExtra = isKb
      ? ctx.props.attribute(pair, "edge", (c) => c.edge ?? "bottom")
      : cid === "sheet"
        ? ctx.props.attribute(pair, "side", (c) => c.edge ?? "right") +
          closeButton
        : cid === "popover"
          ? ctx.props.popup(pair)
          : closeButton
    const sizing = isDrawer
      ? ' className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"'
      : cid === "sheet"
        ? ' className="max-h-dvh"'
        : cid === "dialog"
          ? ' className="max-h-[90dvh] grid-rows-[auto_minmax(0,1fr)_auto]"'
          : ""
    const pad =
      cid === "dialog"
        ? "-m-1 min-w-0 p-1"
        : cid === "sheet"
          ? "px-4 py-1"
          : "px-4 pt-2 pb-4"
    const body = isKb
      ? [
          '    <DrawerKeyboardShellBody className="flex flex-col scroll-py-4">',
          ...indent(
            desc.bodyLines.length > 0
              ? desc.bodyLines
              : [
                  '<p className="text-sm text-muted-foreground">Keyboard-safe content</p>',
                ],
            "      ",
          ),
          "    </DrawerKeyboardShellBody>",
        ]
      : desc.bodyLines.length === 0
        ? []
        : cid === "popover"
          ? indent(desc.bodyLines, "    ")
          : [
              `    <div className="flex min-h-0 flex-col scroll-py-4 overflow-y-auto overscroll-contain ${pad}">`,
              ...indent(desc.bodyLines, "      "),
              "    </div>",
            ]

    shell = [
      `<${P}${rootS}${rootExtra}>`,
      ...(omitTrigger
        ? []
        : [
            `  <${P}Trigger${trigS} ${desc.triggerRender}>`,
            `    ${desc.triggerLabel}`,
            `  </${P}Trigger>`,
          ]),
      `  <${cTag}${contS}${cExtra}${sizing}>`,
      ...(cornerClose
        ? [
            "    " +
              whenVisible(
                cornerClose,
                '<DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}><XIcon /><span className="sr-only">Close</span></DrawerClose>',
              ),
          ]
        : []),
      `    <${P}Header>`,
      `      <${P}Title>${desc.title}</${P}Title>`,
      `      <${P}Description>${desc.description}</${P}Description>`,
      `    </${P}Header>`,
      ...body,
      ...indent(footer, "    "),
      `  </${cTag}>`,
      `</${P}>`,
    ]
  }

  if (
    content.id === "time-range-picker" &&
    !ctx.sharedRange &&
    desc.binding.useNativeStaging
  ) {
    const session = ctx.syncOverlay
      ? "open={overlay.open} onOpenChange={(open) => { if (!open) overlay.close() }}"
      : "{...localPicker}"
    return [
      `<TimeRangePicker value={timeRange} onValueChange={setTimeRange}${temporalAttributes("time-range-picker")} ${session} commitMode="staged">`,
      ...indent(shell, "  "),
      "</TimeRangePicker>",
    ]
  }
  if (content.id === "breadcrumb") {
    return ["renderBreadcrumbTrail(", ...indent(shell, "  "), ")"]
  }
  if (content.id === "bulk-actions") {
    return [
      '<div className="space-y-3">',
      "  {selectableRows}",
      ...indent(shell, "  "),
      "</div>",
    ]
  }
  return shell
}

function renderAlertLines(
  pair: EffectiveBuilderPair,
  isDrawer: boolean,
  ctx: CodegenContext,
): string[] {
  const P = isDrawer ? "AlertDrawer" : "AlertDialog"
  const edge = isDrawer
    ? ctx.props.attribute(pair, "edge", (c) => c.edge ?? "bottom")
    : ""
  const rootS = ctx.syncOverlay ? " {...overlay.root}" : " {...localPicker}"
  const trigS = ctx.syncOverlay ? " {...overlay.trigger}" : ""
  const contS = ctx.syncOverlay ? " {...overlay.content}" : ""
  ui(ctx, "button", "Button")
  uiP(
    ctx,
    isDrawer ? "alert-drawer" : "alert-dialog",
    P,
    ". Action Cancel Content Description Footer Header Title Trigger",
  )
  return splitBlock(`<${P}${rootS}${edge}>
  <${P}Trigger${trigS} render={<Button variant="destructive" />}>Delete project</${P}Trigger>
  <${P}Content${contS}${edge}>
    <${P}Header${isDrawer ? ' className="mb-4"' : ""}>
      <${P}Title>Delete project?</${P}Title>
      <${P}Description>This action cannot be undone.</${P}Description>
    </${P}Header>
    <${P}Footer${isDrawer ? ' className="*:min-h-11"' : ""}>
      <${P}Cancel data-adaptive-focus="cancel">Cancel</${P}Cancel>
      <${P}Action data-adaptive-focus="delete" variant="destructive" onClick={confirmDelete}>Delete</${P}Action>
    </${P}Footer>
  </${P}Content>
</${P}>`)
}

function renderPairLines(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): string[] {
  const { container, content } = pair
  if (content.id === "alert-confirm") {
    ctx.helpers.add("confirm-delete")
    if (!ctx.syncOverlay && container.id !== "inline")
      ctx.helpers.add("local-picker")
  }
  if (container.id === "inline") return renderInlineContentLines(pair, ctx)
  if (pair.usesNativePopup && !ctx.sharedRange)
    return renderNativePopupLines(pair, ctx)

  const rootS = ctx.syncOverlay ? " {...overlay.root}" : ""
  const trigS = ctx.syncOverlay ? " {...overlay.trigger}" : ""
  const contS = ctx.syncOverlay ? " {...overlay.content}" : ""

  switch (container.id) {
    case "drawer":
    case "drawer-keyboard-shell":
    case "sheet":
    case "dialog":
    case "popover":
    case "hover-card":
      return renderOverlayShellLines(pair, container.id, ctx)

    case "alert-drawer":
    case "alert-dialog":
      return renderAlertLines(pair, container.id === "alert-drawer", ctx)

    case "dropdown-menu": {
      const modal = ctx.syncOverlay ? " modal={overlay.modal === true}" : ""
      uiP(ctx, "dropdown-menu", "DropdownMenu", ". Content Trigger")
      if (content.id === "breadcrumb") {
        ctx.helpers.add("breadcrumb-trail")
        ctx.helpers.add("breadcrumb-overlay")
        return splitBlock(`renderBreadcrumbTrail(
  <DropdownMenu${rootS}${modal}>
    <DropdownMenuTrigger${trigS} render={<button type="button" aria-label="Show collapsed breadcrumbs" />}>
      <BreadcrumbEllipsis />
    </DropdownMenuTrigger>
    <DropdownMenuContent${contS} align="start">{collapsedItems}</DropdownMenuContent>
  </DropdownMenu>
)`)
      }
      ctx.helpers.add("menu-items")
      ui(ctx, "button", "Button")
      return splitBlock(`<DropdownMenu${rootS}${modal}>
  <DropdownMenuTrigger${trigS} render={<Button variant="outline" />}>Document actions</DropdownMenuTrigger>
  <DropdownMenuContent${ctx.syncOverlay ? " {...menu.nativeContent}" : ""} align="start" className="w-56">{${ctx.syncOverlay ? "menu.nativeItems" : "menuItems"}}</DropdownMenuContent>
</DropdownMenu>`)
    }

    case "context-menu":
      ctx.helpers.add("menu-items")
      uiP(ctx, "context-menu", "ContextMenu", ". Content Trigger")
      return splitBlock(`<ContextMenu>
  <ContextMenuTrigger>
    <div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Right-click here</div>
  </ContextMenuTrigger>
  <ContextMenuContent className="w-56">{menuItems}</ContextMenuContent>
</ContextMenu>`)

    case "menubar":
      ctx.helpers.add("secondary-menus")
      ctx.helpers.add("menu-items")
      uiP(ctx, "menubar", "Menubar", ". Content Menu Trigger")
      return splitBlock(`<Menubar>
  <MenubarMenu><MenubarTrigger>File</MenubarTrigger><MenubarContent>{menuItems}</MenubarContent></MenubarMenu>
  <MenubarMenu><MenubarTrigger>Edit</MenubarTrigger><MenubarContent>{editItems}</MenubarContent></MenubarMenu>
  <MenubarMenu><MenubarTrigger>View</MenubarTrigger><MenubarContent>{viewItems}</MenubarContent></MenubarMenu>
</Menubar>`)

    case "navigation-menu":
      ctx.helpers.add("nav-items")
      uiP(ctx, "navigation-menu", "NavigationMenu", ". List")
      if (ctx.syncOverlay)
        return splitBlock(`nav.native && (
  <NavigationMenu {...nav.native} aria-label="Workspace navigation">
    <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
  </NavigationMenu>
)`)
      return splitBlock(`<NavigationMenu aria-label="Workspace navigation">
  <NavigationMenuList>{navItems}</NavigationMenuList>
</NavigationMenu>`)

    case "action-bar": {
      const pos = ctx.props.attribute(
        pair,
        "position",
        (c) => c.actionBarPosition ?? "bottom",
      )
      const anchor = ctx.props.attribute(
        pair,
        "anchor",
        (c) => c.actionBarAnchor ?? "center",
      )
      ctx.helpers.add("bulk-rows")
      uiP(
        ctx,
        "action-bar",
        "ActionBar",
        ". Action Clear Content Count Group Separator",
      )
      return splitBlock(`<div className="space-y-3">
  {selectableRows}
  <ActionBar open={selectedCount > 0} onOpenChange={(open) => { if (!open) clearSelection() }}${pos}${anchor}>
    <ActionBarContent aria-label="Selection actions">
      <ActionBarCount count={selectedCount}>{selectedCount} selected</ActionBarCount>
      <ActionBarSeparator />
      <ActionBarGroup>
        <ActionBarAction onClick={() => runBulkAction("Archived")}>Archive</ActionBarAction>
        <ActionBarAction onClick={() => runBulkAction("Deleted")}>Delete</ActionBarAction>
      </ActionBarGroup>
      <ActionBarSeparator />
      <ActionBarClear />
    </ActionBarContent>
  </ActionBar>
</div>`)
    }

    case "none":
      return ["null"]

    default: {
      const _exhaustive: never = container.id
      return _exhaustive
    }
  }
}

function listMode(ctx: CodegenContext, key: "navMode" | "menuSubMode") {
  const values = ctx.tiers.map(
    (tier) =>
      [
        tier.breakpoint,
        tier.effectivePair?.content[key] ?? "drilldown",
      ] as const,
  )
  const first = values[0]?.[1]
  if (values.every(([, value]) => value === first)) return JSON.stringify(first)
  ctx.imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
  return `useBreakpointValue(${JSON.stringify(Object.fromEntries(values))} as const)`
}

function buildDeclarations(ctx: CodegenContext): string[] {
  const out: string[] = []
  const has = (id: HelperId) => ctx.helpers.has(id)

  if (has("facet-items")) {
    ui(ctx, "faceted-filter", "createFacetItems")
    out.push(
      `  const FACET_ITEMS = createFacetItems(${JSON.stringify(STATUS_OPTIONS)})`,
    )
  }
  if (has("project-form") || has("drilldown-body")) {
    ctx.imports.add("react", "useId", "useState")
    ui(ctx, "input", "Input")
    ui(ctx, "label", "Label")
    out.push(`  const formId = useId()
  const [projectName, setProjectName] = useState(${JSON.stringify(INITIAL_PROJECT.projectName)})
  const [projectRole, setProjectRole] = useState(${JSON.stringify(INITIAL_PROJECT.projectRole)})
  const [savedCount, setSavedCount] = useState(0)
  const projectForm = (
    <form id={formId} data-adaptive-scroll="project" className="${surfaceClasses.projectForm}" onSubmit={(event) => {
      event.preventDefault()
      setSavedCount(count => count + 1)
    }}>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={formId + "-name"}>Project name</Label>
        <Input id={formId + "-name"} name="projectName" value={projectName} onChange={(event) => setProjectName(event.target.value)} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={formId + "-role"}>Owner role</Label>
        <Input id={formId + "-role"} name="projectRole" value={projectRole} onChange={(event) => setProjectRole(event.target.value)} />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {savedCount > 0 ? "Saved (" + savedCount + ")" : "Press Enter to save changes."}
      </p>
    </form>
  )`)
  }
  if (has("frameworks")) {
    out.push(`  const FRAMEWORK_OPTIONS = ${JSON.stringify(FRAMEWORK_OPTIONS)}`)
  }
  if (has("scroll-ref")) {
    out.push("  const scrollContainerRef = useRef<HTMLDivElement>(null)")
  }

  for (const key of ctx.usedStateKeys) {
    const s = STATE_SPECS[key]
    if (s.extType) ctx.imports.add(s.extType[0], s.extType[1])
    ctx.imports.add("react", "useState")
    out.push(
      `  const [${s.stateVar}, ${s.setVar}] = useState<${s.tsType}>(${s.init})`,
    )
    const sv = ctx.stagedHookVars.get(key)
    if (sv !== undefined) {
      ctx.imports.add("@/hooks/use-staged-value", "useStagedValue")
      out.push(
        `  const ${sv} = useStagedValue({ value: ${s.stateVar}, onValueChange: ${s.setVar}${key === "faceted-filter" ? ", isEqual: (a, b) => a.length === b.length && a.every((v, i) => v === b[i])" : ""} })`,
      )
    }
  }

  if (has("local-picker")) {
    ctx.imports.add("react", "useState")
    ctx.imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
    const discard = [...ctx.stagedHookVars.values()]
      .map((name) => `      if (next) ${name}.discard()`)
      .join("\n")
    out.push(`  const current = useBreakpointValue(${ctx.localTiers})
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  if (openedAt !== null && openedAt !== current.tier) setOpenedAt(null)
  const localPicker = {
    open: current.tier === openedAt,
    onOpenChange(next: boolean, details?: { reason: string; cancel(): void }) {
      if (!next && current.staged && details?.reason === "item-press") {
        details.cancel()
        return
      }
${discard}
      setOpenedAt(next ? current.tier : null)
    },
  }`)
  }
  if (ctx.syncOverlay) {
    ctx.imports.add("@/hooks/use-adaptive-overlay", "useAdaptiveOverlay")
    const search = searchState(has)
    if (search.declarations.length) ctx.imports.add("react", "useState")
    out.push(...search.declarations)
    const options: string[] = []
    if (ctx.stagedHookOrder.length || ctx.sharedRange) {
      ctx.imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
      out.push(
        `  const defaultMode = useBreakpointValue<"immediate" | "staged">(${ctx.commitDefaults})`,
      )
      options.push("commitMode: defaultMode")
    }
    if (search.reset) options.push(search.reset)
    let expr = options.length
      ? `useAdaptiveOverlay({ ${options.join(", ")} })`
      : "useAdaptiveOverlay()"
    for (const key of ctx.stagedHookOrder) {
      const sv = ctx.stagedHookVars.get(key)
      if (sv !== undefined) expr = `${sv}.bindOverlay(${expr})`
    }
    out.push(`  const overlay = ${expr}`)
    if (ctx.stagedHookOrder.length || ctx.sharedRange)
      out.push('  const isStaged = overlay.commitMode === "staged"')
  }

  if (has("confirm-delete")) {
    ctx.imports.add("react", "useState")
    const close = ctx.syncOverlay
      ? "overlay.close()"
      : has("local-picker")
        ? "setOpenedAt(null)"
        : ""
    out.push(`  const [confirmedCount, setConfirmedCount] = useState(0)
  function confirmDelete() {
    setConfirmedCount(count => count + 1)
    ${close}
  }`)
  }

  if (has("save-count")) {
    ctx.imports.add("react", "useState")
    out.push(
      "  const [saveCount, setSaveCount] = useState(0)",
      "  const saveDraft = () => setSaveCount(count => count + 1)",
    )
  }

  if (has("projects")) {
    ctx.imports.add("react", "useState")
    out.push(`  const projects = ${JSON.stringify(SAMPLE_PROJECTS)} as const
  const [selectedProject, selectProject] = useState<string>(projects[0].id)`)
    if (has("split"))
      out.push(`  const activeProject = projects.find(item => item.id === selectedProject)!
  const [projectSaves, setProjectSaves] = useState(0)`)
  }
  if (has("selection")) {
    ctx.imports.add("@/hooks/use-adaptive-selection", "useAdaptiveSelection")
    ui(ctx, "button", "Button")
    out.push(`  const sections = ${JSON.stringify(WORKSPACE_SECTIONS)} as const
  const section = useAdaptiveSelection<string>("overview")
  const advance = () => {
    const index = sections.findIndex(([value]) => value === section.value)
    section.setValue(sections[(index + 1) % sections.length]![0])
  }`)
  }
  if (has("drilldown-hook")) {
    ctx.imports.add("@/hooks/use-drilldown", "useDrilldown")
    out.push("  const drilldown = useDrilldown()")
  }

  if (has("bulk-rows")) {
    ctx.imports.add("react", "useState", "useRef")
    ui(ctx, "button", "Button")
    ui(ctx, "checkbox", "Checkbox")
    ui(ctx, "label", "Label")
    out.push(bulkRows)
  }

  if (has("menu-items")) {
    ctx.imports.add("react", "useState")
    uiP(
      ctx,
      "menu-list",
      "Menu",
      "CheckboxItem Group Item Label RadioGroup RadioItem Separator Shortcut Sub SubContent SubTrigger",
    )
    out.push(`  const [lastAction, setLastAction] = useState("None")
  const [showGrid, setShowGrid] = useState(true)
  const [density, setDensity] = useState("comfortable")
  const menuItems = documentItems(showGrid, setShowGrid, density, setDensity, setLastAction)
  const menuStatus = <p role="status" className="text-sm">Last: {lastAction} · {density}{showGrid ? " · grid" : ""}</p>`)
    if (has("secondary-menus")) {
      out.push(`  const commands = (labels:string[]) => labels.map(label => (
    <MenuItem key={label} onClick={() => setLastAction(label)}>{label}</MenuItem>
  ))
  const editItems = commands(["Undo", "Redo"])
  const viewItems = commands(["Zoom in", "Reset zoom"])`)
    }
    if (ctx.syncOverlay) {
      ui(ctx, "menu-list", "useMenuListSession")
      out.push(
        `  const menu = useMenuListSession(overlay, menuItems, ${listMode(ctx, "menuSubMode")})`,
      )
    }
  }

  if (has("nav-items")) {
    ctx.imports.add("react", "useState")
    ui(ctx, "nav-list", "NavLink NavSection")
    ctx.imports.add("@/lib/dom-utils", "isNavLinkActivation")
    out.push(
      '  const [activePath, setActivePath] = useState("#analytics")',
      "  const navItems = navigationItems(activePath, setActivePath)",
    )
    if (ctx.syncOverlay) {
      ui(ctx, "nav-list", "useNavListSession")
      const mode = listMode(ctx, "navMode")
      out.push(
        `  const nav = useNavListSession(overlay, navItems, { entry: "menu", mode: ${mode} })`,
      )
    }
  }

  if (has("drilldown-body")) {
    uiP(ctx, "drilldown", "Drilldown", ". Trigger View")
    ui(ctx, "switch", "Switch")
    out.push(drilldownStack)
  }

  if (has("command")) {
    uiP(
      ctx,
      "command-panel",
      "CommandPanel",
      ". Collection Empty Input Item List",
    )
    ctx.imports.add("react", "useState")
    out.push(commandPalette(ctx.syncOverlay))
  }

  if (has("breadcrumb-trail")) {
    const withOverlay = has("breadcrumb-overlay")
    ctx.imports.add("react", "Fragment", "useState")
    uiP(
      ctx,
      "breadcrumb",
      "Breadcrumb",
      ". Ellipsis Item Link List Page Separator",
    )
    ctx.imports.add("@/hooks/use-breadcrumb-collapse", "useBreadcrumbCollapse")
    const fields = withOverlay
      ? "{ head, collapsed, tail, isCollapsed }"
      : "{ head, tail, isCollapsed }"
    out.push(`  const BREADCRUMB_ITEMS = [
    { id: "home", label: "Home", href: "/" },
    { id: "workspace", label: "Workspace", href: "/workspace" },
    { id: "design-system", label: "Design System", href: "/workspace/design-system" },
    { id: "components", label: "Components", href: "/workspace/design-system/components" },
    { id: "breadcrumb", label: "Breadcrumb", href: "/workspace/design-system/components/breadcrumb" },
  ] as const
  const [activeCrumb, setActiveCrumb] = useState("breadcrumb")
  const ${fields} = useBreadcrumbCollapse(BREADCRUMB_ITEMS, ${ctx.breadcrumbCollapseRule})`)
    if (withOverlay) {
      ctx.imports.add("react", "type ReactNode")
      ui(ctx, "menu-list", "MenuItem")
      out.push(`  const collapsedItems = collapsed.map((item) => (
    <MenuItem key={item.id} onClick={() => { setActiveCrumb(item.id)${ctx.syncOverlay ? "; overlay.close()" : ""} }}>{item.label}</MenuItem>
  ))`)
    }
    const crumbItem =
      "{item.id === activeCrumb ? <BreadcrumbPage>{item.label}</BreadcrumbPage> : <BreadcrumbLink href={item.href} onClick={(event) => { event.preventDefault(); setActiveCrumb(item.id) }}>{item.label}</BreadcrumbLink>}"
    out.push(`  const renderBreadcrumbTrail = (${withOverlay ? "ellipsisOverlay?: ReactNode" : ""}) => (
    <Breadcrumb>
      <BreadcrumbList>
        {head.map((item, idx) => (
          <Fragment key={item.id}>
            <BreadcrumbItem>${crumbItem}</BreadcrumbItem>
            {isCollapsed || idx < head.length - 1 ? <BreadcrumbSeparator /> : null}
          </Fragment>
        ))}
        {isCollapsed ? (
          <>
            <BreadcrumbItem>{${withOverlay ? "ellipsisOverlay ?? <BreadcrumbEllipsis />" : "<BreadcrumbEllipsis />"}}</BreadcrumbItem>
            {tail.length > 0 ? <BreadcrumbSeparator /> : null}
          </>
        ) : null}
        {tail.map((item, idx) => (
          <Fragment key={item.id}>
            <BreadcrumbItem>${crumbItem}</BreadcrumbItem>
            {idx < tail.length - 1 ? <BreadcrumbSeparator /> : null}
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )`)
  }

  return out
}

function collectStagedPlan(tiers: readonly ResolvedBuilderTier[]) {
  const order: StagedStateKey[] = []
  const seen = new Set<StagedStateKey>()
  for (const tier of tiers) {
    const pair = tier.effectivePair
    if (pair === null || !pairUsesStagedValueHook(pair)) continue
    const key = CONTENT_STATE_KEY[pair.content.id]
    if (key !== undefined && !seen.has(key)) {
      seen.add(key)
      order.push(key)
    }
  }
  const vars = new Map<StagedStateKey, string>()
  for (const key of order) {
    vars.set(key, order.length === 1 ? "staged" : STATE_SPECS[key].multiVar)
  }
  return { stagedHookOrder: order, stagedHookVars: vars }
}

const MODULE_FORMATTERS: ReadonlyArray<readonly [HelperId, string]> = [
  [
    "date-format",
    'const DATE_FORMATTER = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" })',
  ],
  [
    "date-range-format",
    'const MONTH_DAY_FORMATTER = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })',
  ],
  [
    "date-time-format",
    `const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", hourCycle: "h23", timeZone: "${STUDIO_TIMES["date-time-picker"].timeZone}" })`,
  ],
]

export function generateStudioRecipe(
  config: AdaptiveBuilderConfig,
  formatRegistryTarget: (name: string) => string,
) {
  if (config.overflowWidth !== undefined)
    return generateOverflowRecipe(config, formatRegistryTarget)
  const resolved = resolveBuilderCascade(config)
  const groups = groupSurfaceTiers(resolved)
  const transitionTiers = groups.map(([first]) => first)
  const syncOverlay = configUsesOverlay(config) && config.includeOverlaySync
  const persistentHost = resolvePersistentTriggerHost(config, resolved)
  const sharedRange = syncOverlay && sharesTimeRangePicker(transitionTiers)
  const { stagedHookOrder, stagedHookVars } = collectStagedPlan(
    sharedRange ? [] : transitionTiers,
  )

  const imports = new ImportCollector()
  if (transitionTiers.length > 1)
    imports.add("@/components/ui/adaptive", "Adaptive")

  const ctx: CodegenContext = {
    props: surfaceProps(groups, imports),
    sharedRange,
    tiers: transitionTiers,
    localTiers: JSON.stringify(
      Object.fromEntries(
        transitionTiers.map((tier) => [
          tier.breakpoint,
          {
            tier: tier.breakpoint,
            staged: tier.effectivePair?.staged ?? false,
          },
        ]),
      ),
    ),
    commitDefaults: JSON.stringify(
      Object.fromEntries(
        transitionTiers.map((tier) => [
          tier.breakpoint,
          tier.effectivePair?.staged ? "staged" : "immediate",
        ]),
      ),
    ),
    syncOverlay,
    imports,
    stagedHookVars,
    stagedHookOrder,
    usedStateKeys: new Set<StagedStateKey>(),
    helpers: new Set<HelperId>(),
    breadcrumbCollapseRule: configUsesBreadcrumbCollapse(config)
      ? formatCollapseRule(getEffectiveBreadcrumbCollapseMap(config))
      : "{ base: 2 }",
  }

  let bodyLines: string[]
  if (persistentHost !== null) {
    bodyLines = renderPersistentHostReturnLines(
      persistentHost,
      transitionTiers,
      {
        addHelper: (helper) => ctx.helpers.add(helper),
        addUiImport: (file, spec) => ui(ctx, file, spec),
        addUiPrefixedImport: (file, prefix, suffixes) =>
          uiP(ctx, file, prefix, suffixes),
        popupProps: ctx.props.popup,
        renderOverlayShell: (pair, overrides) =>
          renderOverlayShellLines(
            pair,
            pair.container.id as GenericOverlayId,
            ctx,
            overrides,
          ),
        resolveSelectBinding: (pair) => {
          const binding = resolveBinding(pair, ctx)
          return {
            stagedVar: binding.stagedVar,
            valueExpr: binding.valueExpr,
            onChangeExpr: binding.onChangeExpr,
            popupFooterLines: popupStagedFooter(binding, ctx),
          }
        },
      },
    )
  } else {
    const branches = transitionTiers.map((tier) => {
      const lines =
        tier.effectivePair === null
          ? ["null"]
          : renderPairLines(tier.effectivePair, ctx)
      const status =
        tier.effectivePair?.content.id === "alert-confirm"
          ? "{confirmedCount > 0 && <output>Confirmed ({confirmedCount})</output>}"
          : tier.effectivePair?.content.id === "menu-list"
            ? "{menuStatus}"
            : null
      const branch = status
        ? [
            '<div className="flex flex-col items-center gap-2">',
            ...indent(lines, "  "),
            "  " + status,
            "</div>",
          ]
        : lines
      const layout =
        syncOverlay &&
        tier.effectivePair &&
        isLayoutContainer(tier.effectivePair.container.id)
      return layout
        ? ["overlay.isSwapActive ? null : (", ...indent(branch, "  "), ")"]
        : branch
    })
    if (branches.length === 1) {
      bodyLines = indent(branches[0]!, "    ")
    } else {
      const propLines = transitionTiers.map((tier, i) =>
        formatBranchProp(tier.breakpoint, branches[i]!),
      )
      if (syncOverlay) propLines.unshift("      overlay={overlay}")
      bodyLines = [`    <Adaptive\n${propLines.join("\n")}\n    />`]
    }
  }

  const decls = [...buildDeclarations(ctx), ...ctx.props.declarations.values()]
  if (ctx.helpers.has("range-panel")) {
    decls.push(`  const rangeActions = <><TimeRangePickerCancel /><TimeRangePickerApply /></>
  const rangePanel = (
    <TimeRangePickerPanel>
      <TimeRangePickerSlots aria-label="Time range slots" />
      <TimeRangePickerFooter visibility="always">
        <TimeRangePickerDuration />
      </TimeRangePickerFooter>
    </TimeRangePickerPanel>
  )`)
  }
  if (sharedRange) {
    bodyLines = [
      "    <form onSubmit={event => event.preventDefault()}>",
      `      <TimeRangePicker value={timeRange} onValueChange={setTimeRange} startName="start" endName="end"${temporalAttributes("time-range-picker")}`,
      "        open={overlay.open} onOpenChange={next => { if (!next) overlay.close() }} commitMode={overlay.commitMode}>",
      ...indent(bodyLines.flatMap(splitBlock), "    "),
      "      </TimeRangePicker>",
      "    </form>",
    ]
  }
  if (persistentHost !== null) {
    imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
    decls.push(...persistentHostDeclarations(persistentHost, transitionTiers))
  }
  const moduleDecls = MODULE_FORMATTERS.flatMap(([id, line]) =>
    ctx.helpers.has(id) ? [line] : [],
  )

  if (ctx.helpers.has("calendar-props")) {
    imports.add("react-day-picker", "Root")
    ui(ctx, "calendar", "Calendar CalendarDayButton")
    const initial = ctx.usedStateKeys.has("calendar")
      ? "date"
      : "dateRange?.from"
    decls.push(
      `  const [month, setMonth] = useState(${initial})`,
      "  const calendar = { month, onMonthChange: setMonth }",
    )
  }

  if (ctx.helpers.has("reading-chapters")) {
    moduleDecls.push(
      `const PREVIEW_CHAPTERS = ${JSON.stringify(PREVIEW_CHAPTERS, null, 2)} as const`,
    )
  }

  // Copy the same standalone JSX functions that the preview calls.
  for (const [helper, source] of [
    ["reading-chapters", chaptersSource],
    ["reading-navbar", navbarSource],
    ["menu-items", menuSource],
    ["nav-items", navigationSource],
    ["calendar-props", calendarSource],
  ] as const) {
    if (!ctx.helpers.has(helper)) continue
    const declaration = source.split(/^export function /m)[1]
    if (!declaration) throw new Error(`Missing ${helper} declaration`)
    moduleDecls.push("function " + declaration.trimEnd())
  }
  const code = [
    '"use client"',
    "",
    ...imports.format(),
    "",
    ...(moduleDecls.length > 0 ? [...moduleDecls, ""] : []),
    "export function AdaptiveExample() {",
    ...(decls.length > 0 ? [...decls, ""] : []),
    "  return (",
    ...bodyLines,
    "  )",
    "}",
  ].join("\n")
  const visibleTiers = transitionTiers.filter(
    (tier) => tier.effectivePair !== null,
  )
  return {
    code,
    ...imports.installation(formatRegistryTarget, visibleTiers.length),
  }
}
