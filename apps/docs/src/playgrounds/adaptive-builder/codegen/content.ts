import { surfaceClasses } from "../../../recipes/surface-classes"
import {
  BUILDER_CONTENT_BY_ID,
  INITIAL_PROJECT,
  isPanel,
  type BuilderContentId,
  type EffectiveBuilderPair,
} from "../adaptive-builder-model"
import {
  FACET_INNER,
  facetSearch,
  frameworkSearch,
} from "../adaptive-builder-search"
import {
  TEMPORAL_SPECS,
  temporalAttributes,
  type TemporalContentId,
} from "../adaptive-builder-temporal"
import { readingLines } from "../menus-nav/reading"
import { indent, splitBlock } from "./format"
import { projectLayout, sectionLayout } from "./layouts"
import {
  addCalendar,
  popupStagedFooter,
  resolveBinding,
  stagedButtons,
  ui,
  uiP,
  type CodegenContext,
  type ValueBinding,
} from "./state"

const isTemporal = (id: BuilderContentId): id is TemporalContentId =>
  Object.hasOwn(TEMPORAL_SPECS, id)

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
  ui(ctx, "field", "FieldLabel")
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
    `    <FieldLabel key={option} className="${panel ? "min-h-11 w-full cursor-pointer" : "cursor-pointer"}"><RadioGroupItem aria-label={option} value={option} />{option}</FieldLabel>`,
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

function fieldLines(
  id: "date-field" | "time-field",
  b: ValueBinding,
  ctx: CodegenContext,
) {
  const name = id === "date-field" ? "DateField" : "TimeField"
  ui(ctx, id, name)
  return [
    `<${name} aria-label="${id === "date-field" ? "Date" : "Time"}" value={${b.valueExpr}} onChange={${b.onChangeExpr}} />`,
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
  pair: EffectiveBuilderPair,
  isMenu: boolean,
  inOverlay: boolean,
  ctx: CodegenContext,
): string {
  if (isMenu) {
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

export function renderNativePopupLines(
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): string[] | null {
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
  pair: EffectiveBuilderPair,
  ctx: CodegenContext,
): OverlayDesc {
  const { content } = pair
  const copy = BUILDER_CONTENT_BY_ID[content.id].overlay
  const b = resolveBinding(pair, ctx)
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
          ? `(next) => { ${b.onChangeExpr}(next); ${!ctx.syncOverlay ? "setOpenedAt(null)" : b.useHookStaging ? "if (!isStaged) overlay.close()" : "overlay.close()"} }`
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
          ". Apply Cancel Field Footer Panel Slots Value",
        )
        return mk(["{rangePanel}"], {
          triggerLabel: '<TimeRangePickerValue placeholder="Pick range" />',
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
      return mk([menuOrNavLine(pair, true, true, ctx)])

    case "nav-list":
      return mk([menuOrNavLine(pair, false, true, ctx)])

    case "breadcrumb":
      ctx.helpers.add("breadcrumb-trail")
      ctx.helpers.add("breadcrumb-overlay")
      ui(ctx, "menu-list", "MenuList")
      return mk(
        [
          `<MenuList${ctx.syncOverlay ? " onClose={overlay.close}" : ""}>{collapsedItems}</MenuList>`,
        ],
        {
          triggerLabel: "<BreadcrumbEllipsis />",
          triggerRender: `render={<button type="button" aria-label=${JSON.stringify(copy.triggerLabel)} />}`,
        },
      )

    case "bulk-actions":
      ctx.helpers.add("bulk-rows")
      return mk(bulkButtonLines(true, ctx), {
        triggerLabel: "Actions ({selectedCount})",
        description: "{selectedCount} documents selected.",
        triggerRender:
          'render={<Button variant="outline" disabled={selectedCount === 0} />}',
      })

    default:
      return mk(renderInlineContentLines(pair, ctx))
  }
}
