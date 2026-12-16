export function gridTags(html: string) {
  return [...html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)]
}

export function inspectGridMarkup(html: string) {
  const tags = gridTags(html)
  const count = (pattern: RegExp) =>
    tags.filter((tag) => pattern.test(tag[2])).length
  const guideTags = tags.filter((tag) =>
    /\bdata-slot="grid-guide"/.test(tag[2]),
  )
  return {
    tags,
    guideTags,
    totalElements: tags.length,
    gridHosts: count(/\bdata-slot="grid"/),
    scopeWrappers: count(/\bdata-slot="grid-scope"/),
    contentCells: count(/\bdata-slot="grid-cell"/),
    totalGuides: guideTags.length,
    verticalGuides: guideTags.filter((tag) =>
      /\bdata-axis="vertical"/.test(tag[2]),
    ).length,
    horizontalGuides: guideTags.filter((tag) =>
      /\bdata-axis="horizontal"/.test(tag[2]),
    ).length,
    gutterRefs: count(/\bdata-grid-gutter\b/),
    rowProbes: count(/--_g-row:--_g-row-\d+/),
    markProbes: count(/\bdata-grid-mark-probe=/),
    cornerMarks: count(/\bdata-slot="corner-marks"/),
    cutElements: count(/\bdata-slot="grid-cut"/),
    markElements: count(/\bdata-slot="grid-mark"/),
  }
}
