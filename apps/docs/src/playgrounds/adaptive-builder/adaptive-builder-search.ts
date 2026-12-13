export const FACET_INNER = [
  '<FacetedFilterInput data-adaptive-focus="status-search" placeholder="Filter status..." />',
  "<FacetedFilterSelectAll />",
  "<FacetedFilterList>",
  "  {(item) => <FacetedFilterItem key={item.value} value={item.value} count={item.count}>{item.label}</FacetedFilterItem>}",
  "</FacetedFilterList>",
  "<FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>",
]

export function commandPalette(sync: boolean) {
  return `  const commandPalette = (
    <CommandPanel${sync ? " value={commandQuery} onValueChange={setCommandQuery}" : ""} items={[{ value: "profile", label: "Edit profile" }, { value: "billing", label: "Billing" }]}>
      <CommandPanelInput data-adaptive-focus="command-search" placeholder="Jump to..." />
      <CommandPanelList>
        <CommandPanelEmpty>No matches.</CommandPanelEmpty>
        <CommandPanelCollection>{(item) => <CommandPanelItem key={item.value} className="[content-visibility:visible]" value={item}>{item.label}</CommandPanelItem>}</CommandPanelCollection>
      </CommandPanelList>
    </CommandPanel>
  )`
}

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

export function searchState(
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
