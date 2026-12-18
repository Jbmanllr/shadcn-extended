import type { Breakpoint } from "@/lib/responsive-config"
import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"
import {
  CATALOG_COMPONENTS,
  CATALOG_COMPONENTS_BY_NAME,
} from "../../../.generated/catalog"
import { planInstallation } from "../../../lib/catalog/installation"
import { BREAKPOINTS } from "../../../shared/breakpoints"
import { formatPropertyKey } from "../../format-property-key"
import {
  BUILDER_CONTENT_BY_ID,
  SECONDARY_MENUS,
  isLayoutContainer,
  type EffectiveBuilderPair,
  type EffectiveSurfaceSettings,
  type PersistentTriggerHostKind,
  type ResolvedBuilderTier,
  type ResolvedStudio,
  type ResolvedStudioBranch,
  type StagedStateKey,
  type StudioPairPlan,
} from "../adaptive-builder-model"
import { temporalAttributes } from "../adaptive-builder-temporal"
import {
  FRAMEWORK_PICKER_SPEC,
  PROJECT_FORM_SPEC,
} from "../definitions/payload-specs"
import {
  getOverlayContentClassName,
  getOverlayFooterClassName,
  getOverlayScrollBodyClassName,
  SURFACE_SHELL,
} from "../definitions/surface-shells"
import { generateOverflowRecipe } from "../menus-nav/overflow/codegen"
import {
  describeOverlay,
  renderInlineContentLines,
  renderNativePopupLines,
  type OverlayDesc,
} from "./content"
import {
  buildDeclarations,
  buildModuleDeclarations,
  indent,
  popupStagedFooter,
  resolveBinding,
  splitBlock,
  stagedButtons,
  ui,
  uiP,
  type CodegenContext,
  type GenericOverlayId,
  type HelperId,
} from "./declarations"

const uiItemsByImport = new Map(
  CATALOG_COMPONENTS.map(({ importPath, name }) => [importPath, name]),
)

export class ImportCollector {
  private readonly mods = new Map<string, Set<string>>()

  addUi(name: string, ...syms: readonly string[]): void {
    const spec =
      CATALOG_COMPONENTS_BY_NAME[name]?.importPath ?? `@/components/ui/${name}`
    this.add(spec, ...syms)
  }

  add(spec: string, ...syms: readonly string[]): void {
    let set = this.mods.get(spec)
    if (!set) {
      set = new Set<string>()
      this.mods.set(spec, set)
    }
    for (const s of syms) if (s.length > 0) set.add(s)
  }

  installation(
    formatRegistryTarget: (name: string) => string,
    visibleTiers: number,
  ) {
    const names = new Set<string>()
    for (const specifier of this.mods.keys()) {
      if (specifier.startsWith("@/"))
        names.add(
          uiItemsByImport.get(specifier) ??
            specifier.slice(specifier.lastIndexOf("/") + 1),
        )
    }
    if (visibleTiers > 1 && (names.has("dialog") || names.has("sheet")))
      names.add("adaptive-overlay-css")
    const { installCommand } = planInstallation(names, formatRegistryTarget)
    return { installCommand }
  }

  format(): string[] {
    const ext: string[] = []
    const int: string[] = []
    for (const s of this.mods.keys()) (s.startsWith("@/") ? int : ext).push(s)
    ext.sort((a, b) =>
      a === "react" ? -1 : b === "react" ? 1 : a.localeCompare(b),
    )
    int.sort((a, b) => a.localeCompare(b))
    const out = ext.map((s) => this.fmt(s))
    if (ext.length > 0 && int.length > 0) out.push("")
    for (const s of int) out.push(this.fmt(s))
    return out
  }

  private fmt(spec: string): string {
    const syms = [...(this.mods.get(spec) ?? [])].sort((a, b) => {
      const aT = a.startsWith("type ")
      const bT = b.startsWith("type ")
      return aT !== bT ? (aT ? 1 : -1) : a.localeCompare(b)
    })
    return syms.length === 1 || spec === "react"
      ? `import { ${syms.join(", ")} } from "${spec}"`
      : `import {\n  ${syms.join(",\n  ")},\n} from "${spec}"`
  }
}

type ReadSetting = (
  container: EffectiveSurfaceSettings,
) => string | boolean | undefined

// Only emit hooks for props the selected control actually uses. The first
// value covers base even when Adaptive mounts this surface at a later tier.
function surfaceProps(
  groups: readonly [ResolvedBuilderTier, ...ResolvedBuilderTier[]][],
  imports: ImportCollector,
) {
  const declarations = new Map<string, string>()

  function value(pair: EffectiveBuilderPair, name: string, read: ReadSetting) {
    const [first, ...changes] = groups.find(
      ([tier]) => tier.effectivePair === pair,
    )!
    let previous = read(pair.container)
    const values = new Set([previous])
    const entries = [`base: ${JSON.stringify(previous)}`]
    for (const tier of changes) {
      const current = read(tier.effectivePair!.container)
      if (current === previous) continue
      const key = formatPropertyKey(tier.breakpoint)
      values.add(current)
      entries.push(`${key}: ${JSON.stringify(current)}`)
      previous = current
    }
    if (entries.length === 1) return undefined

    imports.add("@/hooks/use-responsive-surface", "useBreakpointValue")
    const variable = declarations.has(name)
      ? name + "_" + first.breakpoint
      : name
    // The hook otherwise widens string literals to string. Boolean props
    // need no type argument.
    const type =
      typeof previous === "string"
        ? `<${Array.from(values, (v) => JSON.stringify(v)).join(" | ")}>`
        : ""
    declarations.set(
      variable,
      `  const ${variable} = useBreakpointValue${type}({ ${entries.join(", ")} })`,
    )
    return variable
  }

  function attribute(
    pair: EffectiveBuilderPair,
    name: string,
    read: ReadSetting,
    stockDefault?: boolean,
  ) {
    const variable = value(pair, name, read)
    if (variable) return ` ${name}={${variable}}`
    const literal = read(pair.container)
    if (literal === stockDefault) return ""
    if (typeof literal === "boolean")
      return literal ? " " + name : ` ${name}={false}`
    return ` ${name}="${literal}"`
  }

  function popup(pair: EffectiveBuilderPair) {
    return (
      attribute(pair, "side", (c) => c.edge) +
      attribute(pair, "align", (c) => c.align)
    )
  }

  function visibility(
    pair: EffectiveBuilderPair,
    name: "showCloseButton" | "showFooterClose",
  ) {
    return value(pair, name, (c) => c[name]) ?? pair.container[name]
  }

  return { declarations, attribute, popup, visibility }
}

function whenVisible(condition: boolean | string, jsx: string) {
  if (!condition) return ""
  return typeof condition === "string" ? `{${condition} && ${jsx}}` : jsx
}

function formatCollapseRule(map: Partial<Record<Breakpoint, number>>): string {
  const entries = BREAKPOINTS.flatMap((bp) => {
    const v = map[bp]
    if (v === undefined) return []
    const key = formatPropertyKey(bp)
    return [`${key}: ${Number.isFinite(v) ? String(v) : "Infinity"}`]
  })
  return entries.length === 0 ? "{ base: 2 }" : `{ ${entries.join(", ")} }`
}

function formatBranchProp(
  bp: Breakpoint,
  lines: readonly string[],
  propIndent: string,
): string {
  const key = formatPropertyKey(bp)
  if (lines.length === 1 && lines[0] === "null") {
    return key !== bp
      ? `${propIndent}{...{ ${key}: null }}`
      : `${propIndent}${bp}={null}`
  }
  if (key !== bp) {
    return `${propIndent}{...{\n${propIndent}  ${key}: (\n${indent(lines, `${propIndent}    `).join("\n")}\n${propIndent}  ),\n${propIndent}}}`
  }
  return `${propIndent}${bp}={\n${indent(lines, `${propIndent}  `).join("\n")}\n${propIndent}}`
}

function formatAdaptiveBlock(
  branches: readonly {
    readonly breakpoint: Breakpoint
    readonly lines: readonly string[]
  }[],
  baseIndent: string,
  includeOverlayProp: boolean,
): string[] {
  const propIndent = `${baseIndent}  `
  const propLines = branches.map(({ breakpoint, lines }) =>
    formatBranchProp(breakpoint, lines, propIndent),
  )
  if (includeOverlayProp) propLines.unshift(`${propIndent}overlay={overlay}`)
  return [
    `${baseIndent}<Adaptive`,
    ...propLines.flatMap(splitBlock),
    `${baseIndent}/>`,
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

const POPOVER_FOOTER_OPEN_TAG = `<div className="${SURFACE_SHELL.popover.footerClassName}">`

function buildOverlayFooter(
  plan: StudioPairPlan,
  cid: Exclude<GenericOverlayId, "hover-card">,
  desc: OverlayDesc,
  ctx: CodegenContext,
): string[] {
  const { pair, footer } = plan
  if (footer.kind === "none") return []
  const { binding: b } = desc
  const [pkg, P] = SHELL_PKG[cid]
  const isPop = cid === "popover"
  // Keep the focused field in view when a short Drawer has two actions.
  const resolvedFooterClass = getOverlayFooterClassName(
    cid,
    footer.kind === "save",
  )
  const footerClass = resolvedFooterClass
    ? ` className="${resolvedFooterClass}"`
    : ""
  const openTag = isPop ? POPOVER_FOOTER_OPEN_TAG : `<${P}Footer${footerClass}>`
  const closeTag = isPop ? "</div>" : `</${P}Footer>`

  if (footer.kind === "native-range") {
    if (isPop) {
      ui(ctx, "time-range-picker", "TimeRangePickerFooter")
      return ["<TimeRangePickerFooter>{rangeActions}</TimeRangePickerFooter>"]
    }
    uiP(ctx, pkg, P, "Footer")
    const el = `<${P}Footer${footerClass}>{rangeActions}</${P}Footer>`
    return [footer.dynamicStaged ? `{isStaged && ${el}}` : el]
  }

  if (footer.kind === "staged" && b.stagedVar !== null) {
    ui(ctx, "button", "Button")
    const close =
      footer.dynamicStaged && footer.immediateFallback === "close"
        ? ctx.props.visibility(pair, "showFooterClose")
        : false
    const size = isPop ? ' size="sm"' : ""
    if (!isPop) uiP(ctx, pkg, P, "Footer")

    if (footer.dynamicStaged && !close) {
      const inner = stagedButtons(b.stagedVar, ctx.syncOverlay, size, false)
      return [
        "{isStaged && (",
        `  ${openTag}`,
        ...indent(inner, "    "),
        `  ${closeTag}`,
        ")}",
      ]
    }
    const btns = stagedButtons(b.stagedVar, footer.dynamicStaged, size)
    if (close) {
      if (!isPop) uiP(ctx, pkg, P, "Close")
      const closeEl = isPop
        ? '<Button data-adaptive-focus="close" variant="outline" size="sm" onClick={overlay.close}>Close</Button>'
        : `<${P}Close data-adaptive-focus="close" render={<Button variant="outline" />}>Close</${P}Close>`
      btns.push(
        `{!isStaged && ${close === true ? "" : close + " && "}${closeEl}}`,
      )
    }
    const el = [openTag, ...indent(btns, "  "), closeTag]
    return typeof close === "string"
      ? [`{(isStaged || ${close}) && (`, ...indent(el, "  "), ")}"]
      : el
  }

  const wantsClose =
    footer.kind === "confirm"
      ? true
      : footer.allowsClose && ctx.props.visibility(pair, "showFooterClose")
  const hasPrimary = footer.kind === "save" || footer.kind === "confirm"
  if (!wantsClose && !hasPrimary) return []

  const size = isPop ? ' size="sm"' : ""
  const primary =
    footer.kind === "save"
      ? `<Button data-adaptive-focus="save" type="submit" form={formId}${size}>${PROJECT_FORM_SPEC.saveLabel}</Button>`
      : footer.kind === "confirm"
        ? `<Button data-adaptive-focus="delete" variant="destructive" onClick={confirmDelete}${size}>Delete</Button>`
        : null
  const closeLabel = footer.kind === "confirm" ? "Cancel" : "Close"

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
  const el = [openTag, ...indent(items, "  "), closeTag]
  return !primary && typeof wantsClose === "string"
    ? [`{${wantsClose} && (`, ...indent(el, "  "), ")}"]
    : el
}

function renderOverlayShellLines(
  plan: StudioPairPlan,
  cid: GenericOverlayId,
  ctx: CodegenContext,
  options?: {
    readonly omitTrigger?: boolean | undefined
    readonly titleOverride?: string | undefined
    readonly bodyLinesOverride?: readonly string[] | undefined
  },
): string[] {
  const { pair, sessionChannel, bindDrilldown, needsLocalOpen } = plan
  const { content } = pair
  const calendarPopup =
    cid === "popover" &&
    (content.id === "calendar" || content.id === "calendar-range")
  const baseDesc = describeOverlay(plan, ctx)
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
  if (bindDrilldown) ctx.helpers.add("drilldown-hook")

  const rootS = bindDrilldown
    ? ctx.syncOverlay
      ? " {...drilldown.bindOverlay(overlay.root)}"
      : needsLocalOpen
        ? " {...drilldown.bindOverlay(localPicker)}"
        : " {...drilldown.bindOverlay({})}"
    : ctx.syncOverlay
      ? ` {...${sessionChannel}.root}`
      : needsLocalOpen
        ? " {...localPicker}"
        : ""
  const trigS = ctx.syncOverlay ? " {...overlay.trigger}" : ""
  const contS =
    content.id === "bulk-actions" && cid !== "hover-card"
      ? ctx.syncOverlay
        ? " {...(selectedCount ? overlay.content : overlay.getContentProps({ finalFocus: selectAllRef }))}"
        : " finalFocus={selectedCount ? undefined : selectAllRef}"
      : ctx.syncOverlay
        ? ` {...${sessionChannel}.content}`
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
    const footer = buildOverlayFooter(plan, cid, desc, ctx)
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
          (c) => c.showSwipeHandle,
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
            (c) => c.showCloseButton,
            true,
          )
        : ""
    const cExtra = isKb
      ? ctx.props.attribute(pair, "edge", (c) => c.edge)
      : cid === "sheet"
        ? ctx.props.attribute(pair, "side", (c) => c.edge) + closeButton
        : cid === "popover"
          ? ctx.props.popup(pair)
          : closeButton
    const resolvedSizing = getOverlayContentClassName(cid, calendarPopup)
    const sizing = resolvedSizing ? ` className="${resolvedSizing}"` : ""
    const scrollSurface =
      cid === "dialog" ? "dialog" : cid === "sheet" ? "sheet" : "drawer"
    const body = isKb
      ? [
          `    <DrawerKeyboardShellBody className="${SURFACE_SHELL.drawer.keyboardBodyClassName}">`,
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
        : calendarPopup
          ? [
              `    <div className="${SURFACE_SHELL.popover.calendarBodyClassName}" data-adaptive-scroll="${SURFACE_SHELL.popover.calendarScrollAttr}">`,
              ...indent(desc.bodyLines, "      "),
              "    </div>",
            ]
          : cid === "popover"
            ? indent(desc.bodyLines, "    ")
            : [
                `    <div className="${getOverlayScrollBodyClassName(scrollSurface)}">`,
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
                `<DrawerClose render={<Button variant="ghost" size="icon-sm" className="${SURFACE_SHELL.drawer.cornerCloseClassName}" />}><XIcon aria-hidden="true" /><span className="sr-only">Close</span></DrawerClose>`,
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
  plan: StudioPairPlan,
  isDrawer: boolean,
  ctx: CodegenContext,
): string[] {
  const { triggerLabel, title, description } =
    BUILDER_CONTENT_BY_ID["alert-confirm"].overlay
  const P = isDrawer ? "AlertDrawer" : "AlertDialog"
  const edge = isDrawer
    ? ctx.props.attribute(plan.pair, "edge", (c) => c.edge)
    : ""
  const rootS = ctx.syncOverlay
    ? " {...overlay.root}"
    : plan.needsLocalOpen
      ? " {...localPicker}"
      : ""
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
  <${P}Trigger${trigS} render={<Button variant="destructive" />}>${triggerLabel}</${P}Trigger>
  <${P}Content${contS}${edge}${isDrawer ? ` className="${SURFACE_SHELL.alertDrawer.contentClassName}"` : ""}>
    <${P}Header${isDrawer ? ` className="${SURFACE_SHELL.alertDrawer.headerClassName}"` : ""}>
      <${P}Title>${title}</${P}Title>
      <${P}Description>${description}</${P}Description>
    </${P}Header>
    <${P}Footer${isDrawer ? ` className="${SURFACE_SHELL.alertDrawer.footerClassName}"` : ""}>
      <${P}Cancel data-adaptive-focus="cancel">Cancel</${P}Cancel>
      <${P}Action data-adaptive-focus="delete" variant="destructive" onClick={confirmDelete}>Delete</${P}Action>
    </${P}Footer>
  </${P}Content>
</${P}>`)
}

function renderPairLines(plan: StudioPairPlan, ctx: CodegenContext): string[] {
  const { pair } = plan
  const { container, content } = pair
  if (content.id === "alert-confirm") {
    ctx.helpers.add("confirm-delete")
  }
  if (container.id === "inline")
    return ctx.sharedRange
      ? ["rangePanel"]
      : renderInlineContentLines(plan, ctx)
  if (pair.usesNativePopup && !ctx.sharedRange) {
    const popup = renderNativePopupLines(plan, ctx)
    if (popup !== null) return popup
  }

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
      return renderOverlayShellLines(plan, container.id, ctx)

    case "alert-drawer":
    case "alert-dialog":
      return renderAlertLines(plan, container.id === "alert-drawer", ctx)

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
  <DropdownMenuContent${ctx.syncOverlay ? " {...menu.nativeContent}" : ""} align="start" className="${SURFACE_SHELL.menu.contentWidthClassName}">{${ctx.syncOverlay ? "menu.nativeItems" : "menuItems"}}</DropdownMenuContent>
</DropdownMenu>`)
    }

    case "context-menu":
      ctx.helpers.add("menu-items")
      uiP(ctx, "context-menu", "ContextMenu", ". Content Trigger")
      return splitBlock(`<ContextMenu>
  <ContextMenuTrigger>
    <div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Right-click here</div>
  </ContextMenuTrigger>
  <ContextMenuContent className="${SURFACE_SHELL.menu.contentWidthClassName}">{menuItems}</ContextMenuContent>
</ContextMenu>`)

    case "menubar":
      ctx.helpers.add("secondary-menus")
      ctx.helpers.add("menu-items")
      uiP(ctx, "menubar", "Menubar", ". Content Menu Trigger")
      return splitBlock(`<Menubar>
  <MenubarMenu><MenubarTrigger>${SURFACE_SHELL.menu.menubarPrimaryLabel}</MenubarTrigger><MenubarContent>{menuItems}</MenubarContent></MenubarMenu>
${SECONDARY_MENUS.map(({ id, label }) => `  <MenubarMenu><MenubarTrigger>${label}</MenubarTrigger><MenubarContent>{${id}Items}</MenubarContent></MenubarMenu>`).join("\n")}
</Menubar>`)

    case "navigation-menu":
      ctx.helpers.add("nav-items")
      uiP(ctx, "navigation-menu", "NavigationMenu", ". List")
      if (ctx.syncOverlay)
        return splitBlock(`nav.native && (
  <NavigationMenu {...nav.native} aria-label="${SURFACE_SHELL.menu.navigationAriaLabel}">
    <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
  </NavigationMenu>
)`)
      return splitBlock(`<NavigationMenu aria-label="${SURFACE_SHELL.menu.navigationAriaLabel}">
  <NavigationMenuList>{navItems}</NavigationMenuList>
</NavigationMenu>`)

    case "action-bar": {
      const pos = ctx.props.attribute(
        pair,
        "position",
        (c) => c.actionBarPosition,
      )
      const anchor = ctx.props.attribute(
        pair,
        "anchor",
        (c) => c.actionBarAnchor,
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

function persistentHostDeclarations(
  hostKind: PersistentTriggerHostKind,
  branches: readonly ResolvedStudioBranch[],
): string[] {
  const entries = branches.map(({ breakpoint, plan }) => {
    const key = formatPropertyKey(breakpoint)
    const pair = plan?.pair ?? null
    const native =
      hostKind === "select"
        ? pair?.usesNativePopup === true
        : pair?.container.id === hostKind
    return `${key}: { visible: ${pair !== null}, native: ${native} }`
  })
  return [
    `  const host = useBreakpointValue({ ${entries.join(", ")} })`,
    '  const active = host.native && overlay.swapPhase !== "withdrawing"',
  ]
}

function renderPersistentHostReturnLines(
  hostKind: PersistentTriggerHostKind,
  branches: readonly ResolvedStudioBranch[],
  ctx: CodegenContext,
): string[] {
  const buildBranchBlock = (
    renderBranch: (branch: ResolvedStudioBranch) => readonly string[],
    baseIndent: string,
  ): string[] =>
    formatAdaptiveBlock(
      branches.map((branch) => ({
        breakpoint: branch.breakpoint,
        lines: renderBranch(branch),
      })),
      baseIndent,
      true,
    )

  const renderAdaptedShell = (
    plan: StudioPairPlan,
    overrides: Parameters<typeof renderOverlayShellLines>[3],
  ) =>
    renderOverlayShellLines(
      plan,
      plan.pair.container.id as GenericOverlayId,
      ctx,
      overrides,
    )

  if (hostKind === "menubar") {
    ctx.helpers.add("secondary-menus")
    ctx.helpers.add("menu-items")
    uiP(ctx, "menubar", "Menubar", ". Content Menu Trigger")
    ui(ctx, "menu-list", "MenuItem MenuList")
    const fileContentAdaptive = buildBranchBlock(
      (branch) =>
        branch.plan?.pair.container.id === "menubar"
          ? [
              `<MenubarContent {...menu.nativeContent} className="${SURFACE_SHELL.menu.contentWidthClassName}">{menu.nativeItems}</MenubarContent>`,
            ]
          : ["null"],
      "          ",
    )
    const secondaryMenus = SECONDARY_MENUS.flatMap(({ id, label }) => [
      `        <MenubarMenu {...overlay.getNativeRootProps({ slotId: "${id}", active })}>`,
      `          <MenubarTrigger>${label}</MenubarTrigger>`,
      ...buildBranchBlock(
        (branch) =>
          branch.plan?.pair.container.id === "menubar"
            ? [
                `<MenubarContent {...overlay.content}>{${id}Items}</MenubarContent>`,
              ]
            : ["null"],
        "          ",
      ),
      "        </MenubarMenu>",
    ])
    const active = SECONDARY_MENUS.map(
      ({ id }) => `overlay.activeTriggerId === "${id}"`,
    )
    const title = SECONDARY_MENUS.map(
      ({ label }, i) => `${active[i]} ? "${label}" : `,
    ).join("")
    const items = SECONDARY_MENUS.map(({ id }, i) =>
      i === SECONDARY_MENUS.length - 1
        ? `${id}Items`
        : `${active[i]} ? ${id}Items : `,
    ).join("")
    const adaptedOverlay = buildBranchBlock(({ plan }) => {
      if (plan === null || plan.pair.container.id === "menubar") return ["null"]
      return renderAdaptedShell(plan, {
        omitTrigger: true,
        titleOverride: `{${title}"File"}`,
        bodyLinesOverride: [
          `{${active.join(" || ")} ? (`,
          "  <MenuList onClose={overlay.close}>",
          `    {${items}}`,
          "  </MenuList>",
          ") : <MenuList {...menu.list} />}",
        ],
      })
    }, "      ")

    return [
      "    <>",
      "      {host.visible && <Menubar>",
      '        <MenubarMenu {...overlay.getNativeRootProps({ slotId: "file", active })}>',
      `          <MenubarTrigger>${SURFACE_SHELL.menu.menubarPrimaryLabel}</MenubarTrigger>`,
      ...fileContentAdaptive,
      "        </MenubarMenu>",
      ...secondaryMenus,
      "      </Menubar>}",
      ...adaptedOverlay,
      "      {host.visible && menuStatus}",
      "    </>",
    ]
  }

  if (hostKind === "context-menu") {
    ctx.helpers.add("menu-items")
    uiP(ctx, "context-menu", "ContextMenu", ". Content Trigger")
    const nativeAdaptive = buildBranchBlock(
      (branch) =>
        branch.plan?.pair.container.id === "context-menu"
          ? [
              `<ContextMenuContent {...menu.nativeContent} className="${SURFACE_SHELL.menu.contentWidthClassName}">{menu.nativeItems}</ContextMenuContent>`,
            ]
          : ["null"],
      "        ",
    )
    const adaptedOverlay = buildBranchBlock(({ plan }) => {
      if (plan === null || plan.pair.container.id === "context-menu")
        return ["null"]
      return renderAdaptedShell(plan, { omitTrigger: true })
    }, "      ")

    return [
      "    <>",
      "      {host.visible && <ContextMenu {...overlay.getNativeRootProps({ active })}>",
      "        <ContextMenuTrigger>",
      `          <div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">${SURFACE_SHELL.menu.contextTriggerPrompt}</div>`,
      "        </ContextMenuTrigger>",
      ...nativeAdaptive,
      "      </ContextMenu>}",
      ...adaptedOverlay,
      "      {host.visible && menuStatus}",
      "    </>",
    ]
  }

  ctx.helpers.add("frameworks")
  uiP(ctx, "select", "Select", ". Content Group Item Trigger Value")
  const selectPlan = branches.find(
    (branch) => branch.plan?.pair.usesNativePopup,
  )?.plan
  if (!selectPlan) throw new Error("Missing native Select tier")
  const binding = resolveBinding(selectPlan, ctx)
  const staged = binding.stagedVar
  const rootOptions = staged
    ? '{ active, onOpenChange(open, details) { if (isStaged && !open && details.reason === "item-press") details.cancel() } }'
    : "{ active }"
  const value = staged
    ? `(isStaged ? ${staged}.draft : ${staged}.committed)`
    : binding.valueExpr
  const change = staged
    ? `(isStaged ? ${staged}.setDraft : ${staged}.commit)`
    : binding.onChangeExpr
  const nativeAdaptive = buildBranchBlock(({ plan }) => {
    if (plan === null || !plan.pair.usesNativePopup) return ["null"]
    const tierBinding = resolveBinding(plan, ctx)
    return [
      `<SelectContent alignItemWithTrigger={false} {...overlay.content}${ctx.props.popup(plan.pair)}>`,
      "  <SelectGroup>",
      "    {FRAMEWORK_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}",
      "  </SelectGroup>",
      ...indent(popupStagedFooter(tierBinding, ctx), "  "),
      "</SelectContent>",
    ]
  }, "        ")
  const adaptedOverlay = buildBranchBlock(({ plan }) => {
    if (plan === null || plan.pair.usesNativePopup) return ["null"]
    return renderAdaptedShell(plan, { omitTrigger: true })
  }, "      ")

  return [
    "    <>",
    `      {host.visible && <Select {...overlay.getNativeRootProps(${rootOptions})} items={Object.fromEntries(FRAMEWORK_OPTIONS.map((o) => [o, o]))} value={${value} ?? FRAMEWORK_OPTIONS[0]} onValueChange={(next) => { if (typeof next === "string") ${change}(next) }}>`,
    `        <SelectTrigger aria-label="${FRAMEWORK_PICKER_SPEC.ariaLabel}" className="w-56"><SelectValue placeholder="${FRAMEWORK_PICKER_SPEC.selectPlaceholder}" /></SelectTrigger>`,
    ...nativeAdaptive,
    "      </Select>}",
    ...adaptedOverlay,
    "    </>",
  ]
}

export function generateStudioRecipe(
  studio: ResolvedStudio,
  formatRegistryTarget: (name: string) => string,
) {
  const {
    overflow,
    groups,
    transitionBranches,
    syncOverlay,
    persistentHost,
    sharedRange,
  } = studio
  const imports = new ImportCollector()
  if (overflow !== null)
    return generateOverflowRecipe(overflow, imports, formatRegistryTarget)

  if (transitionBranches.length > 1)
    imports.add("@/components/ui/shadcn-extended/adaptive", "Adaptive")

  const helpers = new Set<HelperId>()
  if (studio.usesLocalPicker) helpers.add("local-picker")

  const ctx: CodegenContext = {
    props: surfaceProps(groups, imports),
    sharedRange,
    branches: transitionBranches,
    localTiers: JSON.stringify(
      Object.fromEntries(
        transitionBranches.map((branch) => [
          branch.breakpoint,
          {
            tier: branch.breakpoint,
            staged: branch.plan?.pair.staged ?? false,
          },
        ]),
      ),
    ),
    commitDefaults: JSON.stringify(
      Object.fromEntries(
        transitionBranches.map((branch) => [
          branch.breakpoint,
          branch.plan?.pair.staged ? "staged" : "immediate",
        ]),
      ),
    ),
    syncOverlay,
    imports,
    stagedKey: studio.stagedStateKey,
    usedStateKeys: new Set<StagedStateKey>(),
    helpers,
    breadcrumbCollapseRule: studio.usesBreadcrumbCollapse
      ? formatCollapseRule(studio.breadcrumbCollapseMap)
      : "{ base: 2 }",
  }

  let bodyLines: string[]
  if (persistentHost !== null) {
    bodyLines = renderPersistentHostReturnLines(
      persistentHost,
      transitionBranches,
      ctx,
    )
  } else {
    const branches = transitionBranches.map(({ breakpoint, plan }) => {
      const lines = plan === null ? ["null"] : renderPairLines(plan, ctx)
      const pair = plan?.pair ?? null
      const status =
        pair?.content.id === "alert-confirm"
          ? "{confirmedCount > 0 && <output>Confirmed ({confirmedCount})</output>}"
          : pair?.content.id === "menu-list"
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
      const layout = syncOverlay && pair && isLayoutContainer(pair.container.id)
      return {
        breakpoint,
        lines: layout
          ? ["overlay.isSwapActive ? null : (", ...indent(branch, "  "), ")"]
          : branch,
      }
    })
    bodyLines =
      branches.length === 1
        ? indent(branches[0]!.lines, "    ")
        : formatAdaptiveBlock(branches, "    ", syncOverlay)
  }

  const decls = [...buildDeclarations(ctx), ...ctx.props.declarations.values()]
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
    decls.push(
      ...persistentHostDeclarations(persistentHost, transitionBranches),
    )
  }
  const moduleDecls = buildModuleDeclarations(ctx)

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
  const visibleTiers = transitionBranches.filter(
    (branch) => branch.plan !== null,
  )
  return {
    code,
    ...imports.installation(formatRegistryTarget, visibleTiers.length),
  }
}
