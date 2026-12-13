export const FACET_INNER = [
  '<FacetedFilterInput data-adaptive-focus="status-search" placeholder="Filter status..." />',
  "<FacetedFilterSelectAll />",
  "<FacetedFilterList>",
  "  {(item) => <FacetedFilterItem key={item.value} value={item.value} count={item.count}>{item.label}</FacetedFilterItem>}",
  "</FacetedFilterList>",
  "<FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>",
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
