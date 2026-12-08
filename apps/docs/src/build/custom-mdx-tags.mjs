export const ALLOWLISTED_CUSTOM_TAGS = Object.freeze([
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
])

export function findUnexpandedCustomTags(markdown) {
  const found = []
  const lines = markdown.split("\n")
  let inFence = false
  let fenceChar = ""
  let fenceLength = 0

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const rawLine = lines[lineIdx] ?? ""
    const trimmedStart = rawLine.trimStart()

    if (trimmedStart.startsWith("```") || trimmedStart.startsWith("~~~")) {
      const markerChar = trimmedStart[0] ?? "`"
      let count = 0
      while (trimmedStart[count] === markerChar) {
        count += 1
      }
      const rest = trimmedStart.slice(count).trim()
      if (!inFence) {
        if (markerChar !== "`" || !rest.includes("`")) {
          inFence = true
          fenceChar = markerChar
          fenceLength = count
          continue
        }
      } else if (
        markerChar === fenceChar &&
        count >= fenceLength &&
        rest.length === 0
      ) {
        inFence = false
        fenceChar = ""
        fenceLength = 0
        continue
      }
    }

    if (inFence) {
      continue
    }

    // Strip inline backtick spans before checking for unexpanded JSX tags.
    let outsideInlineCode = ""
    let i = 0
    while (i < rawLine.length) {
      if (rawLine[i] === "`") {
        let ticks = 1
        while (rawLine[i + ticks] === "`") {
          ticks += 1
        }
        const closeIdx = rawLine.indexOf("`".repeat(ticks), i + ticks)
        if (closeIdx >= 0) {
          i = closeIdx + ticks
          continue
        }
      }
      outsideInlineCode += rawLine[i]
      i += 1
    }

    for (const tagName of ALLOWLISTED_CUSTOM_TAGS) {
      const needle = `<${tagName}`
      let pos = outsideInlineCode.indexOf(needle)
      while (pos >= 0) {
        const nextChar = outsideInlineCode[pos + needle.length] ?? ""
        if (
          nextChar === "" ||
          nextChar === " " ||
          nextChar === "\t" ||
          nextChar === "/" ||
          nextChar === ">"
        ) {
          found.push(`line ${lineIdx + 1}: <${tagName}>`)
        }
        pos = outsideInlineCode.indexOf(needle, pos + needle.length)
      }
    }
  }

  return found
}

export function assertNoUnexpandedCustomTags(markdown, contextLabel) {
  const unexpanded = findUnexpandedCustomTags(markdown)
  if (unexpanded.length > 0) {
    throw new Error(
      `Unexpanded custom MDX tag(s) detected in ${contextLabel}: ${unexpanded.join(", ")}`,
    )
  }
}
