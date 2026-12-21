import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  BUILDER_CONTENT_BY_ID,
  INITIAL_PROJECT,
  isPanel,
  type BuilderContentId,
  type StudioPairPlan,
} from "../adaptive-builder-model"
import {
  TEMPORAL_SPECS,
  temporalAttributes,
  type TemporalContentId,
} from "../adaptive-builder-temporal"
import {
  BULK_ACTIONS_SPEC,
  BY_INPUT_SPEC,
  FACETED_FILTER_SPEC,
  FRAMEWORK_PICKER_SPEC,
  PROJECT_FORM_SPEC,
  PROJECT_VIEWS_SPEC,
  SCROLL_PROGRESS_SPEC,
  SECTION_VIEWS_SPEC,
  TEMPORAL_FIELD_SPECS,
} from "../definitions/payload-specs"
import {
  FACET_INNER,
  addCalendar,
  facetSearch,
  frameworkSearch,
  indent,
  popupStagedFooter,
  resolveBinding,
  splitBlock,
  stagedButtons,
  stagedFlag,
  ui,
  uiP,
  type CodegenContext,
  type CodegenImportSink,
  type ValueBinding,
} from "./declarations"

const isTemporal = (id: BuilderContentId): id is TemporalContentId =>
  Object.hasOwn(TEMPORAL_SPECS, id)

const dateRangeLabel = (r: string) =>
  `{${r}?.from ? (${r}.to ? \`\${MONTH_DAY_FORMATTER.format(${r}.from)} – \${MONTH_DAY_FORMATTER.format(${r}.to)}\` : MONTH_DAY_FORMATTER.format(${r}.from)) : "Pick date range"}`

function sectionLayout(
  mode: "accordion" | "tabs",
  vertical: boolean,
  panel: boolean,
) {
  const target = panel
    ? ` className="${SECTION_VIEWS_SPEC.panelTargetClassName}"`
    : ""
  const list = vertical
    ? SECTION_VIEWS_SPEC.tabsVerticalClassName
    : SECTION_VIEWS_SPEC.tabsHorizontalClassName
  const body =
    mode === "accordion"
      ? `<Accordion {...section.accordion}>
    {sections.map(([value, label, body]) => (
      <AccordionItem key={value} value={value}>
        <AccordionTrigger${target}>{label}</AccordionTrigger>
        <AccordionContent>{body}</AccordionContent>
      </AccordionItem>
    ))}
  </Accordion>`
      : `<TabsPrimitive.Root {...section.tabs} data-slot="tabs" orientation="${vertical ? "vertical" : "horizontal"}" className="${SECTION_VIEWS_SPEC.tabsRootClassName}">
    <TabsList${panel ? ` className="${list}"` : ""}>
      {sections.map(([value, label]) => <TabsTrigger key={value} value={value}${panel ? ` className="${SECTION_VIEWS_SPEC.tabClassName}"` : ""}>{label}</TabsTrigger>)}
    </TabsList>
    {sections.map(([value, , body]) => <TabsContent key={value} value={value}>{body}</TabsContent>)}
  </TabsPrimitive.Root>`
  return `<div className="flex flex-col gap-3">
  ${body}
  <Button size="xs" variant="outline"${target} onClick={advance}>${SECTION_VIEWS_SPEC.advanceLabel[mode]}</Button>
</div>`
}

function projectLayout(
  kind: "card-list" | "data-table" | "split-workbench",
  inline: boolean,
) {
  const target = inline ? "" : ' className="min-h-11"'
  if (kind === "data-table") {
    const cell = inline
      ? ""
      : ` className="${PROJECT_VIEWS_SPEC.overlayCellClassName}"`
    const action = inline
      ? ""
      : ` className="${PROJECT_VIEWS_SPEC.overlayActionClassName}"`
    return `<div className="${inline ? "rounded-xl border bg-card" : "@container w-full"}">
  <Table>
    <TableHeader>
      <TableRow>{${JSON.stringify(PROJECT_VIEWS_SPEC.tableHeaders)}.map(label => <TableHead${cell} key={label}>{label}</TableHead>)}</TableRow>
    </TableHeader>
    <TableBody>
      {projects.map(project => (
        <TableRow key={project.id} data-state={selectedProject === project.id ? "selected" : undefined}>
          <TableCell${cell}>
            <Button size="xs"${action} variant={selectedProject === project.id ? "secondary" : "ghost"} aria-pressed={selectedProject === project.id} onClick={() => selectProject(project.id)}>
              {project.name}
            </Button>
          </TableCell>
          <TableCell${cell}>{project.owner}</TableCell>
          <TableCell${cell}><Badge variant="secondary">{project.status}</Badge></TableCell>
          <TableCell${cell}>{project.updated}</TableCell>
        </TableRow>
      ))}
    </TableBody>
  </Table>
</div>`
  }
  if (kind === "card-list") {
    return `<div className="grid gap-3">
  {projects.map(project => {
    const selected = project.id === selectedProject
    const action = selected ? "Selected" : "Select"
    return (
      <Card size="sm" key={project.id}>
        <CardHeader>
          <CardTitle>{project.name}</CardTitle>
          <Badge variant={selected ? "default" : "secondary"}>{project.status}</Badge>
          <CardDescription>{project.owner}</CardDescription>
        </CardHeader>
        <CardFooter className="justify-between">
          Updated {project.updated}
          <Button size="xs"${target} variant={selected ? "secondary" : "ghost"} aria-label={action + " " + project.name}
            aria-pressed={selected} onClick={() => selectProject(project.id)}>{action}</Button>
        </CardFooter>
      </Card>
    )
  })}
</div>`
  }
  return `<div className="@container w-full">
  <div className="${PROJECT_VIEWS_SPEC.splitGridClassName}">
    <div className="flex min-w-0 flex-col gap-1 @min-[32rem]:col-span-5 @min-[32rem]:rounded-xl @min-[32rem]:border @min-[32rem]:p-2">
      {projects.map(project => (
        <Button key={project.id} className="w-full justify-between${inline ? "" : " min-h-11"}" aria-pressed={selectedProject === project.id}
          variant={selectedProject === project.id ? "secondary" : "ghost"} onClick={() => selectProject(project.id)}>
          <span className="truncate">{project.name}</span> <Badge>{project.status}</Badge>
        </Button>
      ))}
    </div>
    <Card size="sm" className="min-w-0 @min-[32rem]:col-span-7">
      <CardHeader>
        <CardTitle>{activeProject.name}</CardTitle>
        <CardDescription>Owned by {activeProject.owner} · Updated {activeProject.updated}</CardDescription>
        <Badge variant="outline">{activeProject.status}</Badge>
      </CardHeader>
      <CardFooter>
        <Button size="xs"${target} variant="outline" onClick={() => setProjectSaves(n => n + 1)}>
          {projectSaves ? "Saved (" + projectSaves + ")" : "Save changes"}
        </Button>
      </CardFooter>
    </Card>
  </div>
</div>`
}

function readingLines(
  imports: CodegenImportSink,
  id: "navbar" | "scroll-progress",
  edge: EdgeDirection = "top",
) {
  imports.add("react", "useRef")
  imports.add("cn", "cn")
  if (id === "navbar") {
    imports.add("react", "useState")
    imports.add("lucide-react", "LayersIcon")
    imports.add("@/components/ui/button", "Button")
    imports.add(
      "@/components/ui/shadcn-extended/navbar",
      "Navbar",
      "NavbarBrand",
      "NavbarContent",
      "NavbarInset",
      "NavbarItem",
      "NavbarLabel",
      "NavbarLayout",
      "NavbarLink",
      "NavbarList",
      "NavbarNav",
      "NavbarProvider",
    )
    return ["<NavbarMiniPreview />"]
  }

  imports.add(
    "@/components/ui/shadcn-extended/scroll-progress",
    "ScrollProgress",
    "ScrollProgressBar",
    "ScrollProgressRing",
    "ScrollProgressValue",
    "ScrollProgressSegments",
  )
  const vertical = edge === "left" || edge === "right"
  const position = vertical
    ? `position="static" className="absolute inset-y-0 z-10 ${edge === "left" ? "start-0" : "end-0"}"`
    : 'position="sticky"'
  const bar = `<ScrollProgressBar edge="${edge}" ${position} size="sm" aria-label="Reading progress" />`
  return [
    "<ScrollProgress container={scrollContainerRef}>",
    '  <div className="flex w-full max-w-xl flex-col gap-2.5">',
    '    <ScrollProgressRing size="sm" aria-label="Reading ring"><ScrollProgressValue /></ScrollProgressRing>',
    '    <ScrollProgressSegments segments={PREVIEW_CHAPTERS.length} position="static" size="sm" aria-label="Chapter progress" />',
    '    <div className="relative overflow-hidden rounded-xl border">',
    ...(vertical ? ["      " + bar] : []),
    `      <div ref={scrollContainerRef} role="region" tabIndex={0} aria-label="${SCROLL_PROGRESS_SPEC.regionAriaLabel}" className="${SCROLL_PROGRESS_SPEC.regionClassName}">`,
    ...(edge === "top" ? ["        " + bar] : []),
    "        <PreviewChapterCards muted />",
    ...(edge === "bottom" ? ["        " + bar] : []),
    "      </div>",
    "    </div>",
    "  </div>",
    "</ScrollProgress>",
  ]
}

function facetedInlineLines(b: ValueBinding, ctx: CodegenContext): string[] {
  ctx.helpers.add("facet-items")
  uiP(
    ctx,
    "faceted-filter",
    "FacetedFilter",
    "Clear Empty Footer Inline Input Item List SelectAll",
  )
  return [
    `<FacetedFilterInline title="${FACETED_FILTER_SPEC.title}" items={FACET_ITEMS}${facetSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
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
    ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? `if (!${stagedFlag(ctx)}) overlay.close()` : "overlay.close()"} }`
    : b.onChangeExpr
  return [
    `<Combobox inline open items={FRAMEWORK_OPTIONS}${frameworkSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${onChange}}>`,
    `  <ComboboxInput aria-label="${FRAMEWORK_PICKER_SPEC.ariaLabel}" data-adaptive-focus="${FRAMEWORK_PICKER_SPEC.focusKey}" data-adaptive-inline="" showTrigger={false} placeholder="${FRAMEWORK_PICKER_SPEC.searchPlaceholder}" className="${panel ? FRAMEWORK_PICKER_SPEC.panelInputClassName : FRAMEWORK_PICKER_SPEC.inlineInputClassName}" />`,
    `  <ComboboxEmpty className="${FRAMEWORK_PICKER_SPEC.emptyClassName}">${FRAMEWORK_PICKER_SPEC.emptyText}</ComboboxEmpty>`,
    `  <ComboboxList className="${panel ? FRAMEWORK_PICKER_SPEC.panelListClassName : FRAMEWORK_PICKER_SPEC.inlineListClassName}">`,
    `    {(item: string) => <ComboboxItem key={item} value={item}${panel ? ` className="${FRAMEWORK_PICKER_SPEC.panelItemClassName}"` : ""}>{item}</ComboboxItem>}`,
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
  ui(ctx, "field", "FieldLabel")
  const c = closeOnSelect
    ? !ctx.syncOverlay
      ? "; setOpenedAt(null)"
      : b.useHookStaging
        ? `; if (!${stagedFlag(ctx)}) overlay.close()`
        : "; overlay.close()"
    : ""
  return [
    `<RadioGroup aria-label="${FRAMEWORK_PICKER_SPEC.ariaLabel}" value={${b.valueExpr} ?? FRAMEWORK_OPTIONS[0]} onValueChange={(next) => { if (typeof next === "string") { ${b.onChangeExpr}(next)${c} } }}>`,
    "  {FRAMEWORK_OPTIONS.map((option) => (",
    `    <FieldLabel key={option} className="${panel ? FRAMEWORK_PICKER_SPEC.panelRadioLabelClassName : FRAMEWORK_PICKER_SPEC.inlineRadioLabelClassName}"><RadioGroupItem aria-label={option} value={option} />{option}</FieldLabel>`,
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
      ? `<div className="@container"><div className="${BULK_ACTIONS_SPEC.overlayGridClassName}">`
      : '<div className="flex flex-wrap gap-2">',
    ...BULK_ACTIONS_SPEC.actions.map(
      ({ label, result, variant }, idx) =>
        `  <Button size="sm" variant="${variant}" onClick={() => { runBulkAction("${result}")${c} }}>${idx === 0 ? `${label} ({selectedCount})` : label}</Button>`,
    ),
    `  <Button size="sm" variant="ghost" onClick={() => { clearSelection()${c} }}>${BULK_ACTIONS_SPEC.clearLabel}</Button>`,
    closeOverlay ? "</div></div>" : "</div>",
  ]
}

function fieldLines(
  id: "date-field" | "time-field",
  b: ValueBinding,
  ctx: CodegenContext,
) {
  const name = id === "date-field" ? "DateField" : "TimeField"
  const label =
    id === "date-field"
      ? TEMPORAL_FIELD_SPECS.dateFieldAriaLabel
      : TEMPORAL_FIELD_SPECS.timeFieldAriaLabel
  ui(ctx, id, name)
  return [
    `<${name} aria-label="${label}" value={${b.valueExpr}} onChange={${b.onChangeExpr}} />`,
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
    ...s.panelBody,
    `  </${P}Panel>`,
    `</${P}>`,
  ]
}

function menuOrNavLine(
  plan: StudioPairPlan,
  inOverlay: boolean,
  ctx: CodegenContext,
): string {
  const { pair, sessionChannel } = plan
  if (sessionChannel === "menu") {
    ctx.helpers.add("menu-items")
    ui(ctx, "menu-list", "MenuList")
    if (inOverlay && ctx.syncOverlay) return "<MenuList {...menu.list} />"
    const c = inOverlay ? " onClose={() => setOpenedAt(null)}" : ""
    return `<MenuList subMode="${pair.content.menuSubMode ?? "drilldown"}"${c}>{menuItems}</MenuList>`
  }
  ctx.helpers.add("nav-items")
  ui(ctx, "nav-list", "NavList")
  if (inOverlay && ctx.syncOverlay) return "<NavList {...nav.list} />"
  const n = inOverlay ? " onNavigate={() => setOpenedAt(null)}" : ""
  return `<NavList mode="${pair.content.navMode ?? "drilldown"}"${n}>{navItems}</NavList>`
}

export function renderInlineContentLines(
  plan: StudioPairPlan,
  ctx: CodegenContext,
): string[] {
  const { pair } = plan
  const { content } = pair
  const b = resolveBinding(plan, ctx)

  switch (content.id) {
    case "form":
      ctx.helpers.add("project-form")
      uiP(ctx, "card", "Card", ". Content Description Footer Header Title")
      ui(ctx, "button", "Button")
      return splitBlock(`<Card size="sm">
  <CardHeader>
    <CardTitle>${PROJECT_FORM_SPEC.inlineTitle}</CardTitle>
    <CardDescription>Rendered inline with 0 B overlay.</CardDescription>
  </CardHeader>
  <CardContent>{projectForm}</CardContent>
  <CardFooter>
    <Button size="sm" variant="outline" onClick={() => { setProjectName(${JSON.stringify(INITIAL_PROJECT.projectName)}); setProjectRole(${JSON.stringify(INITIAL_PROJECT.projectRole)}) }}>${PROJECT_FORM_SPEC.resetLabel}</Button>
    <Button size="sm" type="submit" form={formId}>${PROJECT_FORM_SPEC.saveLabel}</Button>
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

    case "alert-confirm": {
      const { title, description } =
        BUILDER_CONTENT_BY_ID["alert-confirm"].overlay
      uiP(ctx, "card", "Card", ". Description Footer Header Title")
      ui(ctx, "button", "Button")
      return splitBlock(`<Card size="sm">
  <CardHeader>
    <CardTitle>${title}</CardTitle>
    <CardDescription>${description}</CardDescription>
  </CardHeader>
  <CardFooter><Button variant="destructive" size="sm" onClick={confirmDelete}>Delete</Button></CardFooter>
</Card>`)
    }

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

    case "date-field":
    case "time-field":
      return fieldLines(content.id, b, ctx)

    case "calendar":
    case "calendar-range":
      addCalendar(ctx)
      return [
        `<Calendar {...calendar} {...calendarProps(false)} mode="${content.id === "calendar-range" ? "range" : "single"}" selected={${b.valueExpr}} onSelect={${b.onChangeExpr}} className="rounded-lg border" />`,
      ]

    case "date-picker":
    case "date-range-picker":
    case "time-picker":
    case "time-range-picker":
    case "date-time-picker":
      return temporalPanelLines(content.id, b, ctx, true)

    case "menu-list":
    case "nav-list":
      return [menuOrNavLine(plan, false, ctx)]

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
    fine={<Button type="button" onClick={saveDraft} variant="outline" size="sm">${BY_INPUT_SPEC.fineActionLabel}</Button>}
    coarse={<Button type="button" onClick={saveDraft} className="${BY_INPUT_SPEC.coarseButtonClassName}">${BY_INPUT_SPEC.coarseActionLabel}</Button>}
  />
  <p role="status">{saveCount > 0 && "Saved " + saveCount + (saveCount === 1 ? " time." : " times.")}</p>
</div>`)

    default: {
      const _exhaustive: never = content.id
      return _exhaustive
    }
  }
}

export function renderNativePopupLines(
  plan: StudioPairPlan,
  ctx: CodegenContext,
): string[] | null {
  const { pair, needsLocalOpen } = plan
  const { content } = pair
  const placement = ctx.props.popup(pair)
  const b = resolveBinding(plan, ctx)
  const rootS = ctx.syncOverlay
    ? " {...overlay.root}"
    : needsLocalOpen
      ? " {...localPicker}"
      : ""
  const choiceRoot =
    ctx.syncOverlay && b.useHookStaging
      ? `${rootS} onOpenChange={(open, details) => { if (!open && ${stagedFlag(ctx)} && details.reason === "item-press") details.cancel(); else overlay.root.onOpenChange(open, details) }}`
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
          stagedButtons(ctx, b.stagedVar, ctx.syncOverlay, ' size="sm"'))
        : []
    return [
      `<FacetedFilter${rootS} title="${FACETED_FILTER_SPEC.title}" items={FACET_ITEMS}${facetSearch(ctx.syncOverlay)} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}>`,
      `  <FacetedFilterTrigger${trigS} />`,
      `  <FacetedFilterContent${contS}${placement} className="${FACETED_FILTER_SPEC.popupContentClassName}">`,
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
      `  <ComboboxInput${trigS} aria-label="${FRAMEWORK_PICKER_SPEC.ariaLabel}" data-adaptive-focus="${FRAMEWORK_PICKER_SPEC.focusKey}" placeholder="${FRAMEWORK_PICKER_SPEC.searchPlaceholder}" className="w-64" />`,
      `  <ComboboxContent${contS}${placement}>`,
      `    <ComboboxEmpty>${FRAMEWORK_PICKER_SPEC.emptyText}</ComboboxEmpty>`,
      "    <ComboboxList>{(item) => <ComboboxItem key={item} value={item}>{item}</ComboboxItem>}</ComboboxList>",
      ...indent(popupStagedFooter(b, ctx), "    "),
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
      `  <SelectTrigger${trigS} aria-label="${FRAMEWORK_PICKER_SPEC.ariaLabel}" className="w-56"><SelectValue placeholder="${FRAMEWORK_PICKER_SPEC.selectPlaceholder}" /></SelectTrigger>`,
      `  <SelectContent alignItemWithTrigger={false}${contS}${placement}>`,
      "    {FRAMEWORK_OPTIONS.map((option) => <SelectItem key={option} value={option}>{option}</SelectItem>)}",
      ...indent(popupStagedFooter(b, ctx), "    "),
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
          ? ` closeOnSelect={!${stagedFlag(ctx)}}`
          : " closeOnSelect={false}"
        : ""
    let acts: string[] = []
    if (b.useNativeStaging) {
      uiP(ctx, content.id, P, "Apply Cancel")
      acts = [`<${P}Cancel />`, `<${P}Apply />`]
    } else if (b.useHookStaging && b.stagedVar !== null) {
      ui(ctx, "button", "Button")
      acts = stagedButtons(ctx, b.stagedVar, ctx.syncOverlay, ' size="sm"')
    }
    return [
      `<${P}${rootS}${commitAttr} value={${b.valueExpr}} onValueChange={${b.onChangeExpr}}${temporalAttributes(content.id)}>`,
      `  <${P}Trigger${trigS} className="${s.triggerW}"><${P}Value placeholder="${s.placeholder}" /></${P}Trigger>`,
      `  <${P}Content${contS}${placement}>`,
      ...s.popupBody,
      `    <${P}Footer visibility="always">`,
      `      <${P}Clear className="me-auto" />`,
      ...indent(acts, "      "),
      `    </${P}Footer>`,
      `  </${P}Content>`,
      `</${P}>`,
    ]
  }

  return null
}

export interface OverlayDesc {
  readonly triggerLabel: string
  readonly triggerRender: string
  readonly title: string
  readonly description: string
  readonly bodyLines: readonly string[]
  readonly binding: ValueBinding
}

export function describeOverlay(
  plan: StudioPairPlan,
  ctx: CodegenContext,
): OverlayDesc {
  const { pair } = plan
  const { content } = pair
  const copy = BUILDER_CONTENT_BY_ID[content.id].overlay
  const b = resolveBinding(plan, ctx)
  const closeImm = ctx.syncOverlay || !pair.staged
  const outline = 'render={<Button variant="outline" />}'
  if (content.id !== "breadcrumb") ui(ctx, "button", "Button")

  const mk = (
    bodyLines: readonly string[],
    extra?: Partial<Omit<OverlayDesc, "bodyLines" | "binding">>,
  ): OverlayDesc => ({
    triggerLabel: copy.triggerLabel,
    triggerRender: outline,
    title: copy.title,
    description: copy.description,
    bodyLines,
    binding: b,
    ...extra,
  })

  switch (content.id) {
    case "form":
      ctx.helpers.add("project-form")
      return mk(["{projectForm}"])

    case "drilldown":
      ctx.helpers.add("drilldown-hook")
      ctx.helpers.add("drilldown-body")
      return mk(["{drilldownContent}"])

    case "command-panel":
      ctx.helpers.add("command")
      return mk(["{commandPalette}"])

    case "alert-confirm":
      return mk([], {
        triggerRender: 'render={<Button variant="destructive" />}',
      })

    case "faceted-filter":
      return mk(facetedInlineLines(b, ctx), {
        triggerLabel: `Status ({${b.triggerReadExpr}.length})`,
      })

    case "combobox":
      return mk(
        comboboxInlineLines(b, closeImm, isPanel(pair.container), ctx),
        {
          triggerLabel: `{${b.triggerReadExpr} ?? ${JSON.stringify(copy.triggerLabel)}}`,
        },
      )

    case "select":
      return mk(selectListLines(b, closeImm, isPanel(pair.container), ctx), {
        triggerLabel: `{${b.triggerReadExpr} ?? ${JSON.stringify(copy.triggerLabel)}}`,
      })

    case "date-field":
    case "time-field": {
      const isDate = content.id === "date-field"
      return mk(fieldLines(content.id, b, ctx), {
        triggerLabel: `{${b.triggerReadExpr}?.toString()${isDate ? "" : ".slice(0, 5)"} ?? ${JSON.stringify(copy.triggerLabel)}}`,
      })
    }

    case "calendar":
    case "calendar-range": {
      const isRange = content.id === "calendar-range"
      ctx.helpers.add(isRange ? "date-range-format" : "date-format")
      addCalendar(ctx)
      const onSel =
        !isRange && closeImm
          ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? `if (!${stagedFlag(ctx)}) overlay.close()` : "overlay.close()"} }`
          : b.onChangeExpr
      return mk(
        [
          '<div className="flex justify-center">',
          `  <Calendar {...calendar} {...calendarProps(${isPanel(pair.container)})} mode="${isRange ? "range" : "single"}" selected={${b.valueExpr}} onSelect={${onSel}} />`,
          "</div>",
        ],
        {
          triggerLabel: isRange
            ? dateRangeLabel(b.triggerReadExpr)
            : `{${b.triggerReadExpr} ? DATE_FORMATTER.format(${b.triggerReadExpr}) : ${JSON.stringify(copy.triggerLabel)}}`,
        },
      )
    }

    case "date-picker":
    case "date-range-picker":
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
          ". Apply Cancel Field Panel Slots Value",
        )
        return mk(["{rangePanel}"], {
          triggerLabel: `<TimeRangePickerValue placeholder="${TEMPORAL_FIELD_SPECS.timeRangeTriggerPlaceholder}" />`,
        })
      }
      if (content.id === "date-time-picker") {
        ctx.helpers.add("date-time-format")
      }
      const label = {
        "date-picker": `{${r}?.toString() ?? ${JSON.stringify(copy.triggerLabel)}}`,
        "date-range-picker": `{${r} ? ${r}.start.toString() + " – " + ${r}.end.toString() : ${JSON.stringify(copy.triggerLabel)}}`,
        "time-picker": `{${r}?.toString().slice(0, 5) ?? ${JSON.stringify(copy.triggerLabel)}}`,
        "time-range-picker": `{${r} ? ${r}.start.toString().slice(0, 5) + " – " + ${r}.end.toString().slice(0, 5) : ${JSON.stringify(copy.triggerLabel)}}`,
        "date-time-picker": `{${r} ? DATE_TIME_FORMATTER.format(${r}.toDate()) : ${JSON.stringify(copy.triggerLabel)}}`,
      }[content.id]
      return mk(temporalPanelLines(content.id, b, ctx), {
        triggerLabel: label,
      })
    }

    case "menu-list":
    case "nav-list":
      return mk([menuOrNavLine(plan, true, ctx)])

    case "breadcrumb": {
      ctx.helpers.add("breadcrumb-trail")
      ctx.helpers.add("breadcrumb-overlay")
      ui(ctx, "menu-list", "MenuList")
      const onClose = ctx.syncOverlay
        ? " onClose={overlay.close}"
        : ctx.helpers.has("local-picker")
          ? " onClose={() => setOpenedAt(null)}"
          : ""
      return mk([`<MenuList${onClose}>{collapsedItems}</MenuList>`], {
        triggerLabel: "<BreadcrumbEllipsis />",
        triggerRender: `render={<button type="button" aria-label=${JSON.stringify(copy.triggerLabel)} />}`,
      })
    }

    case "bulk-actions":
      ctx.helpers.add("bulk-rows")
      return mk(bulkButtonLines(true, ctx), {
        triggerLabel: "Actions ({selectedCount})",
        description: "{selectedCount} documents selected.",
        triggerRender:
          'render={<Button variant="outline" disabled={selectedCount === 0} />}',
      })

    default:
      return mk(renderInlineContentLines(plan, ctx))
  }
}
