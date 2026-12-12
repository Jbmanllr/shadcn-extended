import {
  pairUsesDrilldown,
  type EffectiveBuilderPair,
  type PersistentTriggerHostKind,
  type ResolvedBuilderTier,
} from "./adaptive-builder-model"

export interface PersistentHostCodegenDeps {
  readonly addHelper: (helper: "menu-items" | "frameworks") => void
  readonly addUiImport: (file: string, spec: string) => void
  readonly addUiPrefixedImport: (
    file: string,
    prefix: string,
    suffixes: string,
  ) => void
  readonly formatBranchProp: (
    breakpoint: ResolvedBuilderTier["breakpoint"],
    lines: readonly string[],
  ) => string
  readonly renderOverlayShell: (
    pair: EffectiveBuilderPair,
    overrides: {
      readonly omitTrigger?: boolean
      readonly titleOverride?: string
      readonly bodyLinesOverride?: readonly string[]
    },
  ) => string[]
  readonly resolveSelectBinding: (pair: EffectiveBuilderPair) => {
    readonly valueExpr: string
    readonly onChangeExpr: string
    readonly popupFooterLines: readonly string[]
  }
}

function formatResponsiveSurfaceToken(
  pair: EffectiveBuilderPair,
  hostKind: PersistentTriggerHostKind,
): string {
  if (
    (hostKind === "menubar" && pair.container.id === "menubar") ||
    (hostKind === "context-menu" && pair.container.id === "context-menu") ||
    (hostKind === "select" && pair.usesNativePopup)
  ) {
    return hostKind
  }
  if (
    pair.container.id === "drawer" ||
    pair.container.id === "drawer-keyboard-shell"
  ) {
    const edge = pair.container.edge ?? "bottom"
    return edge === "bottom" ? "drawer" : `drawer-${edge}`
  }
  if (pair.container.id === "sheet") {
    const edge = pair.container.edge ?? "right"
    return edge === "right" ? "sheet" : `sheet-${edge}`
  }
  return pair.container.id
}

export function buildPersistentOverlayHookExpr(
  hostKind: PersistentTriggerHostKind,
  transitionTiers: readonly ResolvedBuilderTier[],
): string {
  const entries = transitionTiers.flatMap((tier) => {
    if (tier.effectivePair === null) return []
    const key = tier.breakpoint === "2xl" ? '"2xl"' : tier.breakpoint
    const val = formatResponsiveSurfaceToken(tier.effectivePair, hostKind)
    return [`${key}: "${val}"`]
  })
  return `useAdaptiveOverlay({ nativeSurface: "${hostKind}", responsive: { ${entries.join(", ")} } })`
}

export function renderPersistentHostReturnLines(
  hostKind: PersistentTriggerHostKind,
  transitionTiers: readonly ResolvedBuilderTier[],
  deps: PersistentHostCodegenDeps,
): string[] {
  const formatAdaptiveBlock = (
    propLines: readonly string[],
    baseIndent: string,
  ): string[] => [
    `${baseIndent}<Adaptive`,
    ...propLines.map((line) => `${baseIndent}${line.slice(4)}`),
    `${baseIndent}/>`,
  ]

  const buildBranchBlock = (
    renderTier: (tier: ResolvedBuilderTier) => readonly string[],
    baseIndent: string,
  ): string[] => {
    const props: string[] = ["      overlay={overlay}"]
    for (const tier of transitionTiers) {
      props.push(deps.formatBranchProp(tier.breakpoint, renderTier(tier)))
    }
    return formatAdaptiveBlock(props, baseIndent)
  }

  if (hostKind === "menubar") {
    deps.addHelper("menu-items")
    deps.addUiPrefixedImport("menubar", "Menubar", ". Content Menu Trigger")
    deps.addUiImport("menu-list", "MenuItem MenuList")
    const fileContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              '<MenubarContent {...overlay.content} className="w-56">{menuItems}</MenubarContent>',
            ]
          : ["null"],
      "          ",
    )
    const editContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              "<MenubarContent {...overlay.content}><MenuItem>Undo</MenuItem><MenuItem>Redo</MenuItem></MenubarContent>",
            ]
          : ["null"],
      "          ",
    )
    const viewContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              "<MenubarContent {...overlay.content}><MenuItem>Zoom in</MenuItem><MenuItem>Reset zoom</MenuItem></MenubarContent>",
            ]
          : ["null"],
      "          ",
    )
    const adaptedOverlay = buildBranchBlock((tier) => {
      const pair = tier.effectivePair
      if (pair === null || pair.container.id === "menubar") return ["null"]
      const subMode =
        pair.content.menuSubMode === "nested-drawer"
          ? ' subMode="nested-drawer"'
          : ""
      const drillAttr = pairUsesDrilldown(pair) ? " drilldown={drilldown}" : ""
      return deps.renderOverlayShell(pair, {
        omitTrigger: true,
        titleOverride:
          '{overlay.activeTriggerId === "edit" ? "Edit" : overlay.activeTriggerId === "view" ? "View" : "File"}',
        bodyLinesOverride: [
          `<MenuList${subMode}${drillAttr} onClose={overlay.close}>`,
          '  {overlay.activeTriggerId === "edit" ? (<><MenuItem>Undo</MenuItem><MenuItem>Redo</MenuItem></>) : overlay.activeTriggerId === "view" ? (<><MenuItem>Zoom in</MenuItem><MenuItem>Reset zoom</MenuItem></>) : menuItems}',
          "</MenuList>",
        ],
      })
    }, "      ")

    return [
      "    <>",
      "      <Menubar>",
      '        <MenubarMenu {...overlay.getNativeRootProps("file")}>',
      "          <MenubarTrigger>File</MenubarTrigger>",
      ...fileContentAdaptive,
      "        </MenubarMenu>",
      '        <MenubarMenu {...overlay.getNativeRootProps("edit")}>',
      "          <MenubarTrigger>Edit</MenubarTrigger>",
      ...editContentAdaptive,
      "        </MenubarMenu>",
      '        <MenubarMenu {...overlay.getNativeRootProps("view")}>',
      "          <MenubarTrigger>View</MenubarTrigger>",
      ...viewContentAdaptive,
      "        </MenubarMenu>",
      "      </Menubar>",
      ...adaptedOverlay,
      "    </>",
    ]
  }

  if (hostKind === "context-menu") {
    deps.addHelper("menu-items")
    deps.addUiPrefixedImport("context-menu", "ContextMenu", ". Content Trigger")
    const nativeAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "context-menu"
          ? [
              '<ContextMenuContent {...overlay.content} className="w-56">{menuItems}</ContextMenuContent>',
            ]
          : ["null"],
      "        ",
    )
    const adaptedOverlay = buildBranchBlock((tier) => {
      const pair = tier.effectivePair
      if (pair === null || pair.container.id === "context-menu") return ["null"]
      return deps.renderOverlayShell(pair, { omitTrigger: true })
    }, "      ")

    return [
      "    <>",
      "      <ContextMenu {...overlay.getNativeRootProps()}>",
      "        <ContextMenuTrigger>",
      '          <div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Right-click or long-press here</div>',
      "        </ContextMenuTrigger>",
      ...nativeAdaptive,
      "      </ContextMenu>",
      ...adaptedOverlay,
      "    </>",
    ]
  }

  deps.addHelper("frameworks")
  deps.addUiPrefixedImport(
    "select",
    "Select",
    ". Content Group Item Trigger Value",
  )
  const firstNativePair = transitionTiers.find(
    (tier) => tier.effectivePair?.usesNativePopup === true,
  )?.effectivePair
  const selectBinding = deps.resolveSelectBinding(
    firstNativePair ?? transitionTiers[0]!.effectivePair!,
  )
  const rootOptions = firstNativePair?.staged
    ? '{ onOpenChange(open, details) { if (!open && details.reason === "item-press") details.cancel() } }'
    : ""
  const nativeAdaptive = buildBranchBlock((tier) => {
    const pair = tier.effectivePair
    if (pair === null || !pair.usesNativePopup) return ["null"]
    const tierBinding = deps.resolveSelectBinding(pair)
    return [
      `<SelectContent {...overlay.content} side="${pair.container.edge ?? "bottom"}" align="${pair.container.align ?? "start"}">`,
      "  <SelectGroup>",
      "    {FRAMEWORK_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}",
      "  </SelectGroup>",
      ...tierBinding.popupFooterLines,
      "</SelectContent>",
    ]
  }, "        ")
  const adaptedOverlay = buildBranchBlock((tier) => {
    const pair = tier.effectivePair
    if (pair === null || pair.usesNativePopup) return ["null"]
    return deps.renderOverlayShell(pair, { omitTrigger: true })
  }, "      ")

  return [
    "    <>",
    `      <Select {...overlay.getNativeRootProps(${rootOptions})} items={Object.fromEntries(FRAMEWORK_OPTIONS.map((o) => [o, o]))} value={${selectBinding.valueExpr} ?? FRAMEWORK_OPTIONS[0]} onValueChange={(next) => { if (typeof next === "string") ${selectBinding.onChangeExpr}(next) }}>`,
    '        <SelectTrigger aria-label="Target framework" className="w-56"><SelectValue placeholder="Choose framework" /></SelectTrigger>',
    ...nativeAdaptive,
    "      </Select>",
    ...adaptedOverlay,
    "    </>",
  ]
}
