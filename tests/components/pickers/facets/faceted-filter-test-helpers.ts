import {
  createFacetItems,
  type FacetOption,
} from "@/components/ui/faceted-filter"

export const STATUS_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
  {
    value: "cafe-review",
    label: "Café Review",
    count: 2,
    keywords: ["coffee", "triage"],
  },
])
