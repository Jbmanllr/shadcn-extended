const OPENING_TAG_RE =
  /<[a-zA-Z][a-zA-Z0-9:-]*((?:\s+(?:[^"'>\s]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?))*)\s*\/?>/g
const TAG_ATTR_RE =
  /([a-zA-Z_:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

export function findDuplicateIds(html: string): string[] {
  const counts = new Map<string, number>()
  for (const tagMatch of html.matchAll(OPENING_TAG_RE)) {
    const attrsText = tagMatch[1] ?? ""
    for (const attrMatch of attrsText.matchAll(TAG_ATTR_RE)) {
      if (attrMatch[1]?.toLowerCase() !== "id") {
        continue
      }
      const id = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? ""
      if (id.length > 0) {
        counts.set(id, (counts.get(id) ?? 0) + 1)
      }
    }
  }
  return Array.from(counts.entries())
    .filter(([, count]) => count > 1)
    .map(([id, count]) => `${id} (${count}x)`)
}
