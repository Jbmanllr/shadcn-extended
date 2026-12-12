import {
  type EffectiveBuilderPair,
  type PersistentTriggerHostKind,
  type ResolvedBuilderTier,
} from "./adaptive-builder-model"

export interface PersistentHostCodegenDeps {
  readonly addHelper: (
    helper: "menu-items" | "secondary-menus" | "frameworks",
  ) => void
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
    readonly stagedVar: string | null
    readonly valueExpr: string
    readonly onChangeExpr: string
    readonly popupFooterLines: readonly string[]
  }
}

export function persistentHostDeclarations(
  hostKind: PersistentTriggerHostKind,
  tiers: readonly ResolvedBuilderTier[],
): string[] {
  const entries = tiers.map(({ breakpoint, effectivePair: pair }) => {
    const key = breakpoint === "2xl" ? '"2xl"' : breakpoint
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
    ...propLines
      .flatMap((block) => block.split("\n"))
      .map((line) => `${baseIndent}${line.slice(4)}`),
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
    deps.addHelper("secondary-menus")
    deps.addHelper("menu-items")
    deps.addUiPrefixedImport("menubar", "Menubar", ". Content Menu Trigger")
    deps.addUiImport("menu-list", "MenuItem MenuList")
    const fileContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              '<MenubarContent {...menu.nativeContent} className="w-56">{menu.nativeItems}</MenubarContent>',
            ]
          : ["null"],
      "          ",
    )
    const editContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              "<MenubarContent {...overlay.content}>{editItems}</MenubarContent>",
            ]
          : ["null"],
      "          ",
    )
    const viewContentAdaptive = buildBranchBlock(
      (tier) =>
        tier.effectivePair?.container.id === "menubar"
          ? [
              "<MenubarContent {...overlay.content}>{viewItems}</MenubarContent>",
            ]
          : ["null"],
      "          ",
    )
    const adaptedOverlay = buildBranchBlock((tier) => {
      const pair = tier.effectivePair
      if (pair === null || pair.container.id === "menubar") return ["null"]
      return deps.renderOverlayShell(pair, {
        omitTrigger: true,
        titleOverride:
          '{overlay.activeTriggerId === "edit" ? "Edit" : overlay.activeTriggerId === "view" ? "View" : "File"}',
        bodyLinesOverride: [
          '{overlay.activeTriggerId === "edit" || overlay.activeTriggerId === "view" ? (',
          "  <MenuList onClose={overlay.close}>",
          '    {overlay.activeTriggerId === "edit" ? editItems : viewItems}',
          "  </MenuList>",
          ") : <MenuList {...menu.list} />}",
        ],
      })
    }, "      ")

    return [
      "    <>",
      "      {host.visible && <Menubar>",
      '        <MenubarMenu {...overlay.getNativeRootProps({ slotId: "file", active })}>',
      "          <MenubarTrigger>File</MenubarTrigger>",
      ...fileContentAdaptive,
      "        </MenubarMenu>",
      '        <MenubarMenu {...overlay.getNativeRootProps({ slotId: "edit", active })}>',
      "          <MenubarTrigger>Edit</MenubarTrigger>",
      ...editContentAdaptive,
      "        </MenubarMenu>",
      '        <MenubarMenu {...overlay.getNativeRootProps({ slotId: "view", active })}>',
      "          <MenubarTrigger>View</MenubarTrigger>",
      ...viewContentAdaptive,
      "        </MenubarMenu>",
      "      </Menubar>}",
      ...adaptedOverlay,
      "      {host.visible && menuStatus}",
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
              '<ContextMenuContent {...menu.nativeContent} className="w-56">{menu.nativeItems}</ContextMenuContent>',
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
      "      {host.visible && <ContextMenu {...overlay.getNativeRootProps({ active })}>",
      "        <ContextMenuTrigger>",
      '          <div className="flex h-28 w-64 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Right-click or long-press here</div>',
      "        </ContextMenuTrigger>",
      ...nativeAdaptive,
      "      </ContextMenu>}",
      ...adaptedOverlay,
      "      {host.visible && menuStatus}",
      "    </>",
    ]
  }

  deps.addHelper("frameworks")
  deps.addUiPrefixedImport(
    "select",
    "Select",
    ". Content Group Item Trigger Value",
  )
  const selectPair = transitionTiers.find(
    (tier) => tier.effectivePair?.usesNativePopup,
  )?.effectivePair
  if (!selectPair) throw new Error("Missing native Select tier")
  const binding = deps.resolveSelectBinding(selectPair)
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
  const nativeAdaptive = buildBranchBlock((tier) => {
    const pair = tier.effectivePair
    if (pair === null || !pair.usesNativePopup) return ["null"]
    const tierBinding = deps.resolveSelectBinding(pair)
    return [
      `<SelectContent alignItemWithTrigger={false} {...overlay.content} side="${pair.container.edge ?? "bottom"}" align="${pair.container.align ?? "start"}">`,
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
    `      {host.visible && <Select {...overlay.getNativeRootProps(${rootOptions})} items={Object.fromEntries(FRAMEWORK_OPTIONS.map((o) => [o, o]))} value={${value} ?? FRAMEWORK_OPTIONS[0]} onValueChange={(next) => { if (typeof next === "string") ${change}(next) }}>`,
    '        <SelectTrigger aria-label="Target framework" className="w-56"><SelectValue placeholder="Choose framework" /></SelectTrigger>',
    ...nativeAdaptive,
    "      </Select>}",
    ...adaptedOverlay,
    "    </>",
  ]
}
