const ALLOWLISTED_CUSTOM_TAGS = Object.freeze([
  "Aside",
  "ComponentPreview",
  "InstallTabs",
  "ComponentSource",
  "auto-type-table",
  "RelatedComponents",
])

function countLeadingSpaces(line) {
  let spaces = 0
  for (let i = 0; i < line.length; i += 1) {
    if (line[i] === " ") {
      spaces += 1
    } else if (line[i] === "\t") {
      spaces += 4 - (spaces % 4)
    } else {
      break
    }
  }
  return spaces
}

function stripCommonMarkInlineCodeSpans(text) {
  let out = ""
  let i = 0
  const len = text.length

  while (i < len) {
    if (text[i] !== "`") {
      out += text[i]
      i += 1
      continue
    }

    let ticks = 1
    while (i + ticks < len && text[i + ticks] === "`") {
      ticks += 1
    }

    // CommonMark §6.1: find the next backtick string of EXACT length `ticks`.
    let scan = i + ticks
    let closeStart = -1
    while (scan < len) {
      if (text[scan] !== "`") {
        scan += 1
        continue
      }
      let runLen = 1
      while (scan + runLen < len && text[scan + runLen] === "`") {
        runLen += 1
      }
      if (runLen === ticks) {
        closeStart = scan
        break
      }
      scan += runLen
    }

    if (closeStart >= 0) {
      const closeEnd = closeStart + ticks
      // Preserve line breaks inside multiline inline code spans so line numbers remain exact.
      for (let k = i; k < closeEnd; k += 1) {
        out += text[k] === "\n" ? "\n" : " "
      }
      i = closeEnd
      continue
    }

    out += text.slice(i, i + ticks)
    i += ticks
  }

  return out
}

function scanParagraphForTags(paragraphLines, found) {
  if (paragraphLines.length === 0) {
    return
  }
  const joined = paragraphLines.map((entry) => entry.text).join("\n")
  const strippedLines = stripCommonMarkInlineCodeSpans(joined).split("\n")

  for (let idx = 0; idx < paragraphLines.length; idx += 1) {
    const lineNumber = paragraphLines[idx].lineNumber
    const outsideInlineCode = strippedLines[idx] ?? ""

    for (const tagName of ALLOWLISTED_CUSTOM_TAGS) {
      const openNeedle = `<${tagName}`
      let pos = outsideInlineCode.indexOf(openNeedle)
      while (pos >= 0) {
        const nextChar = outsideInlineCode[pos + openNeedle.length] ?? ""
        if (
          nextChar === "" ||
          nextChar === " " ||
          nextChar === "\t" ||
          nextChar === "/" ||
          nextChar === ">"
        ) {
          found.push(`line ${lineNumber}: <${tagName}>`)
        }
        pos = outsideInlineCode.indexOf(openNeedle, pos + openNeedle.length)
      }

      const closeNeedle = `</${tagName}`
      let closePos = outsideInlineCode.indexOf(closeNeedle)
      while (closePos >= 0) {
        const nextChar = outsideInlineCode[closePos + closeNeedle.length] ?? ""
        if (
          nextChar === "" ||
          nextChar === " " ||
          nextChar === "\t" ||
          nextChar === ">"
        ) {
          found.push(`line ${lineNumber}: </${tagName}>`)
        }
        closePos = outsideInlineCode.indexOf(
          closeNeedle,
          closePos + closeNeedle.length,
        )
      }
    }
  }
}

export function findUnexpandedCustomTags(markdown) {
  const found = []
  const lines = markdown.replaceAll("\r\n", "\n").split("\n")
  let inFence = false
  let fenceChar = ""
  let fenceLength = 0
  let inIndentedCode = false
  let paragraphLines = []

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      scanParagraphForTags(paragraphLines, found)
      paragraphLines = []
    }
  }

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx += 1) {
    const rawLine = lines[lineIdx] ?? ""
    const isBlank = rawLine.trim().length === 0
    const leadingSpaces = countLeadingSpaces(rawLine)
    const afterIndent = rawLine.trimStart()

    // CommonMark fenced code blocks permit at most 3 leading spaces.
    if (
      leadingSpaces <= 3 &&
      (afterIndent.startsWith("```") || afterIndent.startsWith("~~~"))
    ) {
      const markerChar = afterIndent[0] ?? "`"
      let count = 0
      while (afterIndent[count] === markerChar) {
        count += 1
      }
      const rest = afterIndent.slice(count).trim()
      if (!inFence) {
        if (markerChar !== "`" || !rest.includes("`")) {
          flushParagraph()
          inIndentedCode = false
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

    if (isBlank) {
      flushParagraph()
      inIndentedCode = false
      continue
    }

    // CommonMark indented code blocks: 4+ leading spaces when not continuing a paragraph.
    if (leadingSpaces >= 4 && paragraphLines.length === 0) {
      inIndentedCode = true
      continue
    }

    if (inIndentedCode && leadingSpaces >= 4) {
      continue
    }
    inIndentedCode = false

    paragraphLines.push({ lineNumber: lineIdx + 1, text: rawLine })
  }

  flushParagraph()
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
