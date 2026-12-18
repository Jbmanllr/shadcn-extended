import calendarSource from "../../../recipes/examples/choose-date.tsx?raw"
import {
  COMMAND_ITEMS,
  CONTENT_STATE_KEY,
  FRAMEWORK_OPTIONS,
  INITIAL_PROJECT,
  SAMPLE_PROJECTS,
  SECONDARY_MENUS,
  STATUS_OPTIONS,
  STUDIO_SEEDS,
  WORKSPACE_SECTIONS,
  type EffectiveBuilderPair,
  type EffectiveSurfaceSettings,
  type ResolvedStudioBranch,
  type StagedStateKey,
  type StudioPairPlan,
} from "../adaptive-builder-model"
import { STUDIO_TIMES } from "../adaptive-builder-temporal"
import {
  BULK_ACTIONS_SPEC,
  COMMAND_PANEL_SPEC,
  DRILLDOWN_SPEC,
  FACETED_FILTER_SPEC,
  PROJECT_FORM_SPEC,
  SELECTABLE_DOCS,
  STUDIO_BREADCRUMB_ITEMS,
  TEMPORAL_FIELD_SPECS,
} from "../definitions/payload-specs"
import { SURFACE_SHELL } from "../definitions/surface-shells"
import menuSource from "../menus-nav/adaptive-builder-menu-items.tsx?raw"
import navigationSource from "../menus-nav/adaptive-builder-nav-items.tsx?raw"
import { PREVIEW_CHAPTERS } from "../menus-nav/reading-chapters"
import chaptersSource from "../menus-nav/reading-chapters.tsx?raw"
import navbarSource from "../menus-nav/reading-navbar.tsx?raw"

export const splitBlock = (raw: string) => raw.split("\n")

export const indent = (lines: readonly string[], pad: string) =>
  lines.flatMap(splitBlock).map((l) => (l.length === 0 ? "" : `${pad}${l}`))

interface StateSpec {
  readonly stateVar: string
  readonly setVar: string
  readonly tsType: string
  readonly init: string
  readonly extType?: readonly [string, ...string[]]
}

const formatTupleArgs = (values: readonly number[]) => values.join(", ")

const STATE_SPECS: Readonly<Record<StagedStateKey, StateSpec>> = Object.freeze({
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

export interface CodegenImportSink {
  addUi(name: string, ...syms: readonly string[]): void
  add(spec: string, ...syms: readonly string[]): void
}

export interface CodegenSurfaceProps {
  readonly declarations: ReadonlyMap<string, string>
  attribute(
    pair: EffectiveBuilderPair,
    name: string,
    read: (container: EffectiveSurfaceSettings) => string | boolean | undefined,
    stockDefault?: boolean,
  ): string
  popup(pair: EffectiveBuilderPair): string
  visibility(
    pair: EffectiveBuilderPair,
    name: "showCloseButton" | "showFooterClose",
  ): string | boolean | undefined
}

export interface CodegenContext {
  readonly props: CodegenSurfaceProps
  readonly sharedRange: boolean
  readonly branches: readonly ResolvedStudioBranch[]
  readonly localTiers: string
  readonly commitDefaults: string
  readonly syncOverlay: boolean
  readonly imports: CodegenImportSink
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
  plan: StudioPairPlan,
  ctx: CodegenContext,
): ValueBinding {
  const { pair, stagedBinding } = plan
  const key = CONTENT_STATE_KEY[pair.content.id]
  if (key === undefined) return EMPTY_BINDING
  ctx.usedStateKeys.add(key)
  const spec = STATE_SPECS[key]
  const sv = ctx.stagedKey === key ? "staged" : null
  if (sv !== null) {
    const useHookStaging = stagedBinding === "hook"
    const dynamicSession = useHookStaging && ctx.syncOverlay
    return {
      valueExpr: dynamicSession
        ? `(isStaged ? ${sv}.draft : ${sv}.committed)`
        : useHookStaging
          ? `(localPicker.open ? ${sv}.draft : ${sv}.committed)`
          : `${sv}.committed`,
      onChangeExpr: dynamicSession
        ? `(isStaged ? ${sv}.setDraft : ${sv}.commit)`
        : useHookStaging
          ? `${sv}.setDraft`
          : `${sv}.commit`,
      triggerReadExpr: `${sv}.committed`,
      stagedVar: sv,
      useHookStaging,
      useNativeStaging: false,
    }
  }
  return {
    valueExpr: spec.stateVar,
    onChangeExpr: spec.setVar,
    triggerReadExpr: spec.stateVar,
    stagedVar: null,
    useHookStaging: false,
    useNativeStaging: stagedBinding === "native",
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
  const div = [
    `<div className="${SURFACE_SHELL.popover.stagedPopupFooterClassName}">`,
    ...indent(
      stagedButtons(b.stagedVar, ctx.syncOverlay, ' size="sm"', false),
      "  ",
    ),
    "</div>",
  ]
  return ctx.syncOverlay ? ["{isStaged && (", ...indent(div, "  "), ")}"] : div
}

export const FACET_INNER = [
  `<FacetedFilterInput data-adaptive-focus="${FACETED_FILTER_SPEC.searchFocusKey}" placeholder="${FACETED_FILTER_SPEC.searchPlaceholder}" />`,
  "<FacetedFilterSelectAll />",
  "<FacetedFilterList>",
  "  {(item) => <FacetedFilterItem key={item.value} value={item.value} count={item.count}>{item.label}</FacetedFilterItem>}",
  "</FacetedFilterList>",
  `<FacetedFilterEmpty>${FACETED_FILTER_SPEC.emptyText}</FacetedFilterEmpty>`,
]

export function facetSearch(sync: boolean) {
  return sync
    ? " inputValue={facetQuery} onInputValueChange={setFacetQuery}"
    : ""
}

export function frameworkSearch(sync: boolean, initial?: string) {
  return sync
    ? ` inputValue={frameworkQuery ?? ${initial ? initial + " ?? " : ""}""} onInputValueChange={(next, details) => { if (details.reason !== "none") setFrameworkQuery(next) }}`
    : ""
}

function searchState(
  has: (id: "command" | "facet-items" | "framework-search") => boolean,
) {
  const declarations: string[] = []
  const resets: string[] = []
  if (has("command")) {
    declarations.push('  const [commandQuery, setCommandQuery] = useState("")')
    resets.push('setCommandQuery("")')
  }
  if (has("facet-items")) {
    declarations.push('  const [facetQuery, setFacetQuery] = useState("")')
    resets.push('setFacetQuery("")')
  }
  if (has("framework-search")) {
    declarations.push(
      "  const [frameworkQuery, setFrameworkQuery] = useState<string | null>(null)",
    )
    resets.push("setFrameworkQuery(null)")
  }
  return {
    declarations,
    reset: resets.length
      ? `onOpenChangeComplete(open) { if (!open) { ${resets.join("; ")} } }`
      : "",
  }
}

const bulkRows = `  const SELECTABLE_DOCS = ${JSON.stringify(
  SELECTABLE_DOCS.map(({ id, name }) => ({ id, name })),
)} as const
  const selectAllRef = useRef<HTMLButtonElement>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>(["doc-1", "doc-2"])
  const selectedCount = selectedIds.length
  const toggleDoc = (id: string) => setSelectedIds((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id])
  const clearSelection = () => setSelectedIds([])
  const [lastAction, setLastAction] = useState("")
  const runBulkAction = (action: string) => {
    setLastAction(action)
    clearSelection()
  }
  const allSelected = selectedCount === SELECTABLE_DOCS.length
  const selectableRows = (
    <div className="space-y-2">
      <Button ref={selectAllRef} variant="outline" onClick={() => setSelectedIds(allSelected ? [] : SELECTABLE_DOCS.map(doc => doc.id))}>
        {allSelected ? ${JSON.stringify(BULK_ACTIONS_SPEC.clearAllLabel)} : ${JSON.stringify(BULK_ACTIONS_SPEC.selectAllLabel)}}
      </Button>
      <span role="status">{selectedCount} selected {lastAction}</span>
      <ul className="divide-y rounded-lg border">
      {SELECTABLE_DOCS.map((doc) => (
        <li key={doc.id} className="px-3 py-2">
          <Field orientation="horizontal">
            <Checkbox id={doc.id} checked={selectedIds.includes(doc.id)} onCheckedChange={() => toggleDoc(doc.id)} />
            <FieldLabel htmlFor={doc.id}>{doc.name}</FieldLabel>
          </Field>
        </li>
      ))}
      </ul>
    </div>
  )`

function commandPalette(sync: boolean) {
  return `  const workspaceCommands = ${JSON.stringify(COMMAND_ITEMS)}
  const [lastCommand, setLastCommand] = useState<string | null>(null)
  const commandPalette = (
    <>
      <CommandPanel${sync ? " value={commandQuery} onValueChange={setCommandQuery}" : ""} items={workspaceCommands} itemToStringValue={(item) => item.label}>
        <CommandPanelInput data-adaptive-focus="${COMMAND_PANEL_SPEC.inputFocusKey}" aria-label="${COMMAND_PANEL_SPEC.inputAriaLabel}" placeholder="${COMMAND_PANEL_SPEC.inputPlaceholder}" />
        <CommandPanelList className="${COMMAND_PANEL_SPEC.listClassName}">
          <CommandPanelCollection>
            {(item: (typeof workspaceCommands)[number]) => (
              <CommandPanelItem key={item.value} value={item} onClick={() => setLastCommand(item.label)}>
                {item.label}<span className="ms-auto text-xs text-muted-foreground">{item.hint}</span>
              </CommandPanelItem>
            )}
          </CommandPanelCollection>
        </CommandPanelList>
        <CommandPanelEmpty>${COMMAND_PANEL_SPEC.emptyText}</CommandPanelEmpty>
      </CommandPanel>
      {lastCommand && <p role="status">Last command · {lastCommand}</p>}
    </>
  )`
}

const drilldownStack = `  const [settings, setSettings] = useState({ push: true, quiet: true, twoFactor: true })
  const toggle = (key: keyof typeof settings, label: string) => (
    <Field orientation="horizontal" className="min-h-11">
      <FieldLabel htmlFor={formId + key}>{label}</FieldLabel>
      <Switch id={formId + key} checked={settings[key]}
        onCheckedChange={(checked) => setSettings(current => ({ ...current, [key]: checked }))} />
    </Field>
  )
  const drilldownContent = (
    <Drilldown controller={drilldown}>
      <DrilldownView id="root">
        {projectForm}
${DRILLDOWN_SPEC.rootTriggers.map(({ to, label }) => `        <DrilldownTrigger to="${to}">${label}</DrilldownTrigger>`).join("\n")}
      </DrilldownView>
${DRILLDOWN_SPEC.views
  .map((view) => {
    const inner: string[] = []
    if (view.toggle) {
      inner.push(
        `        {toggle(${JSON.stringify(view.toggle.codegenKey)}, ${JSON.stringify(view.toggle.label)})}`,
      )
    }
    if (view.trigger) {
      inner.push(
        `        <DrilldownTrigger to="${view.trigger.to}">${view.trigger.label}</DrilldownTrigger>`,
      )
    }
    return `      <DrilldownView id="${view.id}" title="${view.title}" description="${view.description}" backLabel="${view.backLabel}">\n${inner.join("\n")}\n      </DrilldownView>`
  })
  .join("\n")}
    </Drilldown>
  )`

function listMode(ctx: CodegenContext, key: "navMode" | "menuSubMode") {
  const values = ctx.branches.flatMap((branch) =>
    branch.plan === null
      ? []
      : ([
          [branch.breakpoint, branch.plan.pair.content[key] ?? "drilldown"],
        ] as const),
  )
  const first = values[0]?.[1] ?? "drilldown"
  if (values.every(([, value]) => value === first)) return JSON.stringify(first)
  ctx.imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
  const entries =
    values[0]?.[0] === "base" ? values : ([["base", first], ...values] as const)
  return `useBreakpointValue(${JSON.stringify(Object.fromEntries(entries))} as const)`
}

export function buildDeclarations(ctx: CodegenContext): string[] {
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
    ui(ctx, "field", "Field FieldDescription FieldGroup FieldLabel")
    const formFields = PROJECT_FORM_SPEC.fields
      .map(({ suffix, label, name }) => {
        const setter =
          name === "projectName" ? "setProjectName" : "setProjectRole"
        return `        <Field>
          <FieldLabel htmlFor={formId + "${suffix}"}>${label}</FieldLabel>
          <Input id={formId + "${suffix}"} name="${name}" value={${name}} onChange={(event) => ${setter}(event.target.value)} />
        </Field>`
      })
      .join("\n")
    out.push(`  const formId = useId()
  const [projectName, setProjectName] = useState(${JSON.stringify(INITIAL_PROJECT.projectName)})
  const [projectRole, setProjectRole] = useState(${JSON.stringify(INITIAL_PROJECT.projectRole)})
  const [savedCount, setSavedCount] = useState(0)
  const projectForm = (
    <form id={formId} data-adaptive-scroll="${PROJECT_FORM_SPEC.scrollAttr}" className="${PROJECT_FORM_SPEC.className}" onSubmit={(event) => {
      event.preventDefault()
      setSavedCount(count => count + 1)
    }}>
      <FieldGroup>
${formFields}
        <FieldDescription role="status">
          {savedCount > 0 ? "Saved (" + savedCount + ")" : ${JSON.stringify(PROJECT_FORM_SPEC.idleHint)}}
        </FieldDescription>
      </FieldGroup>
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
    if (s.extType) ctx.imports.add(s.extType[0], ...s.extType.slice(1))
    ctx.imports.add("react", "useState")
    out.push(
      `  const [${s.stateVar}, ${s.setVar}] = useState<${s.tsType}>(${s.init})`,
    )
    if (ctx.stagedKey === key) {
      ctx.imports.add("@/hooks/use-staged-value", "useStagedValue")
      out.push(
        `  const staged = useStagedValue({ value: ${s.stateVar}, onValueChange: ${s.setVar}${key === "faceted-filter" ? ", isEqual: (a, b) => a.length === b.length && a.every((v, i) => v === b[i])" : ""} })`,
      )
    }
  }

  if (has("local-picker")) {
    ctx.imports.add("react", "useState")
    ctx.imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
    const discard = ctx.stagedKey ? "      if (next) staged.discard()" : ""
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
    if (ctx.stagedKey || ctx.sharedRange) {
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
    if (ctx.stagedKey) expr = `staged.bindOverlay(${expr})`
    out.push(`  const overlay = ${expr}`)
    if (ctx.stagedKey || ctx.sharedRange)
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
    ui(ctx, "field", "Field FieldLabel")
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
${SECONDARY_MENUS.map(({ id, items }) => `  const ${id}Items = commands([${items.map((item) => JSON.stringify(item)).join(", ")}])`).join("\n")}`)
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
    out.push(`  const BREADCRUMB_ITEMS = ${JSON.stringify(STUDIO_BREADCRUMB_ITEMS)} as const
  const [activeCrumb, setActiveCrumb] = useState("breadcrumb")
  const ${fields} = useBreadcrumbCollapse(BREADCRUMB_ITEMS, ${ctx.breadcrumbCollapseRule})`)
    if (withOverlay) {
      ctx.imports.add("react", "type ReactNode")
      ui(ctx, "menu-list", "MenuItem")
      const close = ctx.syncOverlay
        ? "; overlay.close()"
        : has("local-picker")
          ? "; setOpenedAt(null)"
          : ""
      out.push(`  const collapsedItems = collapsed.map((item) => (
    <MenuItem key={item.id} onClick={() => { setActiveCrumb(item.id)${close} }}>{item.label}</MenuItem>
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

  if (has("range-panel")) {
    const rangeFields = TEMPORAL_FIELD_SPECS.timeRangeBounds
      .flatMap(({ bound, fieldAriaLabel, slotsAriaLabel }) => [
        `      <TimeRangePickerField bound="${bound}" aria-label="${fieldAriaLabel}" />`,
        `      <TimeRangePickerSlots bound="${bound}" aria-label="${slotsAriaLabel}" className="${TEMPORAL_FIELD_SPECS.timeRangeSlotsClassName}" />`,
      ])
      .join("\n")
    out.push(`  const rangeActions = <><TimeRangePickerCancel /><TimeRangePickerApply /></>
  const rangePanel = (
    <TimeRangePickerPanel>
${rangeFields}
    </TimeRangePickerPanel>
  )`)
  }

  if (has("calendar-props")) {
    ctx.imports.add("react-day-picker", "Root")
    ui(ctx, "calendar", "Calendar CalendarDayButton")
    const initial = ctx.usedStateKeys.has("calendar")
      ? "date"
      : "dateRange?.from"
    out.push(
      `  const [month, setMonth] = useState(${initial})`,
      "  const calendar = { month, onMonthChange: setMonth }",
    )
  }

  return out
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

export function extractExportedFunctionBlock(
  source: string,
  symbolName: string,
): string {
  const escaped = symbolName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const matches = [
    ...source.matchAll(new RegExp(`^export function ${escaped}\\b`, "gm")),
  ]
  if (matches.length === 0) {
    throw new Error(
      `Missing exported helper declaration "export function ${symbolName}"`,
    )
  }
  if (matches.length > 1) {
    throw new Error(
      `Expected 1 exported helper declaration "export function ${symbolName}", found ${matches.length}`,
    )
  }
  const match = matches[0]!
  const start = match.index + "export ".length
  const rest = source.slice(start)
  const nextExportMatch =
    /\nexport (?:function|const|let|var|class|type|interface|default)\b/.exec(
      rest,
    )
  const block =
    nextExportMatch !== null ? rest.slice(0, nextExportMatch.index) : rest
  return block.trimEnd()
}

export function buildModuleDeclarations(ctx: CodegenContext): string[] {
  const moduleDecls = MODULE_FORMATTERS.flatMap(([id, line]) =>
    ctx.helpers.has(id) ? [line] : [],
  )

  if (ctx.helpers.has("reading-chapters")) {
    moduleDecls.push(
      `const PREVIEW_CHAPTERS = ${JSON.stringify(PREVIEW_CHAPTERS, null, 2)} as const`,
    )
  }

  // Copy the same standalone JSX functions that the preview calls.
  for (const [helper, source, symbolName] of [
    ["reading-chapters", chaptersSource, "PreviewChapterCards"],
    ["reading-navbar", navbarSource, "NavbarMiniPreview"],
    ["menu-items", menuSource, "documentItems"],
    ["nav-items", navigationSource, "navigationItems"],
    ["calendar-props", calendarSource, "calendarProps"],
  ] as const) {
    if (!ctx.helpers.has(helper)) continue
    moduleDecls.push(extractExportedFunctionBlock(source, symbolName))
  }

  return moduleDecls
}
