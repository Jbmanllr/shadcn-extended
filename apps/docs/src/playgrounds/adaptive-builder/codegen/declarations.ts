import { surfaceClasses } from "../../../recipes/surface-classes"
import calendarSource from "../../../recipes/examples/choose-date.tsx?raw"
import {
  FRAMEWORK_OPTIONS,
  INITIAL_PROJECT,
  SAMPLE_PROJECTS,
  SECONDARY_MENUS,
  STATUS_OPTIONS,
  WORKSPACE_SECTIONS,
} from "../adaptive-builder-model"
import { searchState } from "../adaptive-builder-search"
import { STUDIO_TIMES } from "../adaptive-builder-temporal"
import menuSource from "../menus-nav/adaptive-builder-menu-items.tsx?raw"
import navigationSource from "../menus-nav/adaptive-builder-nav-items.tsx?raw"
import { PREVIEW_CHAPTERS } from "../menus-nav/reading-chapters"
import chaptersSource from "../menus-nav/reading-chapters.tsx?raw"
import navbarSource from "../menus-nav/reading-navbar.tsx?raw"
import { bulkRows, commandPalette, drilldownStack } from "./examples"
import {
  STATE_SPECS,
  ui,
  uiP,
  type CodegenContext,
  type HelperId,
} from "./state"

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
    out.push(`  const formId = useId()
  const [projectName, setProjectName] = useState(${JSON.stringify(INITIAL_PROJECT.projectName)})
  const [projectRole, setProjectRole] = useState(${JSON.stringify(INITIAL_PROJECT.projectRole)})
  const [savedCount, setSavedCount] = useState(0)
  const projectForm = (
    <form id={formId} data-adaptive-scroll="project" className="${surfaceClasses.projectForm}" onSubmit={(event) => {
      event.preventDefault()
      setSavedCount(count => count + 1)
    }}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={formId + "-name"}>Project name</FieldLabel>
          <Input id={formId + "-name"} name="projectName" value={projectName} onChange={(event) => setProjectName(event.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor={formId + "-role"}>Owner role</FieldLabel>
          <Input id={formId + "-role"} name="projectRole" value={projectRole} onChange={(event) => setProjectRole(event.target.value)} />
        </Field>
        <FieldDescription role="status">
          {savedCount > 0 ? "Saved (" + savedCount + ")" : "Press Enter to save changes."}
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

  if (has("range-panel")) {
    out.push(`  const rangeActions = <><TimeRangePickerCancel /><TimeRangePickerApply /></>
  const rangePanel = (
    <TimeRangePickerPanel>
      <TimeRangePickerField bound="start" aria-label="Start time" />
      <TimeRangePickerSlots bound="start" aria-label="Start options" className="max-h-36 grid-cols-3" />
      <TimeRangePickerField bound="end" aria-label="End time" />
      <TimeRangePickerSlots bound="end" aria-label="End options" className="max-h-36 grid-cols-3" />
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

  return moduleDecls
}
