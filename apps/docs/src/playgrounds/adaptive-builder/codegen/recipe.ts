import { edgeToDrawerSwipeDirection } from "@/lib/runtime-primitives"
import { ImportCollector } from "../adaptive-builder-imports"
import {
  BUILDER_CONTENT_BY_ID,
  SECONDARY_MENUS,
  isLayoutContainer,
  isPanel,
  pairNeedsLocalOpen,
  resolveOverlayFooter,
  type EffectiveBuilderPair,
  type ResolvedStudio,
  type StagedStateKey,
} from "../adaptive-builder-model"
import { temporalAttributes } from "../adaptive-builder-temporal"
import { generateOverflowRecipe } from "../menus-nav/overflow/codegen"
import {
  describeOverlay,
  renderInlineContentLines,
  renderNativePopupLines,
  type OverlayDesc,
} from "./content"
import { buildDeclarations, buildModuleDeclarations } from "./declarations"
import {
  formatBranchProp,
  formatCollapseRule,
  indent,
  splitBlock,
} from "./format"
import {
  persistentHostDeclarations,
  renderPersistentHostReturnLines,
} from "./persistent"
import {
  popupStagedFooter,
  resolveBinding,
  stagedButtons,
  ui,
  uiP,
  type CodegenContext,
  type GenericOverlayId,
  type HelperId,
} from "./state"
import { surfaceProps, whenVisible } from "./surface-props"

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
  const footer = resolveOverlayFooter(pair, {
    syncOverlay: ctx.syncOverlay,
    sharedRange: ctx.sharedRange,
    stagedStateKey: ctx.stagedKey,
  })
  if (footer.kind === "none") return []
  const { binding: b } = desc
  const [pkg, P] = SHELL_PKG[cid]
  const isPop = cid === "popover"
  // Keep the focused field in view when a short Drawer has two actions.
  const footerClass =
    P === "Drawer" && footer.kind === "save"
      ? ' className="shrink-0 *:min-h-11 [@media(max-height:24rem)]:flex-row [@media(max-height:24rem)]:flex-wrap [@media(max-height:24rem)]:*:flex-auto"'
      : isPanel(pair.container)
        ? ' className="shrink-0 *:min-h-11"'
        : ""

  if (footer.kind === "native-range") {
    if (isPop)
      return ["<TimeRangePickerFooter>{rangeActions}</TimeRangePickerFooter>"]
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
    if (isPop) {
      if (footer.dynamicStaged && !close) {
        const inner = stagedButtons(b.stagedVar, false, ' size="sm"')
        return [
          "{isStaged && (",
          '  <div className="mt-2 flex justify-end gap-2 border-t pt-2">',
          ...indent(inner, "    "),
          "  </div>",
          ")}",
        ]
      }
      const btns = stagedButtons(
        b.stagedVar,
        footer.dynamicStaged,
        ' size="sm"',
      )
      if (close) {
        btns.push(
          `{!isStaged && ${close === true ? "" : close + " && "}<Button data-adaptive-focus="close" variant="outline" size="sm" onClick={overlay.close}>Close</Button>}`,
        )
      }
      const el = [
        '<div className="mt-2 flex justify-end gap-2 border-t pt-2">',
        ...indent(btns, "  "),
        "</div>",
      ]
      return typeof close === "string"
        ? [`{(isStaged || ${close}) && (`, ...indent(el, "  "), ")}"]
        : el
    }
    const btns = stagedButtons(b.stagedVar, footer.dynamicStaged, "")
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
    footer.kind === "confirm"
      ? true
      : footer.allowsClose && ctx.props.visibility(pair, "showFooterClose")
  const hasPrimary = footer.kind === "save" || footer.kind === "confirm"
  if (!wantsClose && !hasPrimary) return []

  const size = isPop ? ' size="sm"' : ""
  const primary =
    footer.kind === "save"
      ? `<Button data-adaptive-focus="save" type="submit" form={formId}${size}>Save changes</Button>`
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
  const el = [
    isPop
      ? '<div className="mt-2 flex justify-end gap-2 border-t pt-2">'
      : `<${P}Footer${footerClass}>`,
    ...indent(items, "  "),
    isPop ? "</div>" : `</${P}Footer>`,
  ]
  return !primary && typeof wantsClose === "string"
    ? [`{${wantsClose} && (`, ...indent(el, "  "), ")}"]
    : el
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
  const calendarPopup =
    cid === "popover" &&
    (content.id === "calendar" || content.id === "calendar-range")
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
      : pairNeedsLocalOpen(pair)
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
    const sizing = calendarPopup
      ? ' className="max-h-[var(--available-height)] w-auto"'
      : isDrawer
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
        : calendarPopup
          ? [
              '    <div className="overflow-auto" data-adaptive-scroll="calendar">',
              ...indent(desc.bodyLines, "      "),
              "    </div>",
            ]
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
  const { triggerLabel, title, description } =
    BUILDER_CONTENT_BY_ID["alert-confirm"].overlay
  const P = isDrawer ? "AlertDrawer" : "AlertDialog"
  const edge = isDrawer ? ctx.props.attribute(pair, "edge", (c) => c.edge) : ""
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
  <${P}Trigger${trigS} render={<Button variant="destructive" />}>${triggerLabel}</${P}Trigger>
  <${P}Content${contS}${edge}>
    <${P}Header${isDrawer ? ' className="mb-4"' : ""}>
      <${P}Title>${title}</${P}Title>
      <${P}Description>${description}</${P}Description>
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
  }
  if (container.id === "inline")
    return ctx.sharedRange
      ? ["rangePanel"]
      : renderInlineContentLines(pair, ctx)
  if (pair.usesNativePopup && !ctx.sharedRange) {
    const popup = renderNativePopupLines(pair, ctx)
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
${SECONDARY_MENUS.map(({ id, label }) => `  <MenubarMenu><MenubarTrigger>${label}</MenubarTrigger><MenubarContent>{${id}Items}</MenubarContent></MenubarMenu>`).join("\n")}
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

export function generateStudioRecipe(
  studio: ResolvedStudio,
  formatRegistryTarget: (name: string) => string,
) {
  const {
    overflow,
    groups,
    transitionTiers,
    syncOverlay,
    persistentHost,
    sharedRange,
  } = studio
  if (overflow !== null)
    return generateOverflowRecipe(overflow, formatRegistryTarget)

  const imports = new ImportCollector()
  if (transitionTiers.length > 1)
    imports.add("@/components/ui/shadcn-extended/adaptive", "Adaptive")

  const helpers = new Set<HelperId>()
  if (studio.usesLocalPicker) helpers.add("local-picker")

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
  const visibleTiers = transitionTiers.filter(
    (tier) => tier.effectivePair !== null,
  )
  return {
    code,
    ...imports.installation(formatRegistryTarget, visibleTiers.length),
  }
}
