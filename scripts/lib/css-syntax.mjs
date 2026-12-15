function skipCssLiteral(text, start) {
  if (text[start] === "\\") return start + 1
  const quote = text[start]
  let i = start + 1
  while (i < text.length && text[i] !== quote) {
    i += text[i] === "\\" ? 2 : 1
  }
  return i
}

// Consume escaped characters first so an escaped quote in a utility class
// cannot start a string that swallows the declarations after it.
const CSS_LITERALS =
  /\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?\*\//g

export function stripCssComments(cssSource) {
  return cssSource.replace(CSS_LITERALS, (match) =>
    match.startsWith("/*") ? " " : match,
  )
}

// The theme audit only needs structure. Quoted content can contain braces,
// fake custom properties, or literal var() examples.
export function maskCssLiterals(cssSource) {
  return cssSource.replace(CSS_LITERALS, (match) => {
    if (match.startsWith("\\")) return match
    return match.startsWith("/*") ? "" : '""'
  })
}

export function normalizeCssFragment(fragment) {
  let sentinel = "__CSSSTR"
  while (fragment.includes(sentinel)) {
    sentinel += "X"
  }
  const strings = []
  const placeholder = fragment.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,
    (match) => {
      const idx = strings.length
      strings.push(match)
      return `${sentinel}_${idx}__`
    },
  )
  const normalized = placeholder
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*,\s*/g, ", ")
    .replace(/\s*([>+~])\s*/g, " $1 ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+\)/g, ")")
    .replace(/\[\s+/g, "[")
    .replace(/\s+\]/g, "]")
    .replace(/\s*:\s*(?=\S)/g, (m, offset, str) => {
      // Keep space after ':' only inside at-rule media/supports features like "(any-pointer: coarse)".
      const before = str.slice(0, offset)
      const openParens = (before.match(/\(/g) ?? []).length
      const closeParens = (before.match(/\)/g) ?? []).length
      if (
        str.startsWith("@") &&
        !/^@scope\b/i.test(str) &&
        openParens > closeParens
      ) {
        return ": "
      }
      return m
    })
  return normalized.replace(
    new RegExp(`${sentinel}_(\\d+)__`, "g"),
    (_, idx) => strings[Number(idx)],
  )
}

function splitTopLevelCss(text, separator) {
  const parts = []
  let start = 0
  let parenDepth = 0
  let bracketDepth = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === "\\" || ch === '"' || ch === "'") {
      i = skipCssLiteral(text, i)
    } else if (ch === "(") {
      parenDepth += 1
    } else if (ch === ")" && parenDepth > 0) {
      parenDepth -= 1
    } else if (ch === "[") {
      bracketDepth += 1
    } else if (ch === "]" && bracketDepth > 0) {
      bracketDepth -= 1
    } else if (ch === separator && parenDepth === 0 && bracketDepth === 0) {
      const part = text.slice(start, i).trim()
      if (part.length > 0) {
        parts.push(part)
      }
      start = i + 1
    }
  }
  const tail = text.slice(start).trim()
  if (tail.length > 0) {
    parts.push(tail)
  }
  return parts
}

export function splitTopLevelCssSelectors(selectorList) {
  return splitTopLevelCss(selectorList, ",")
}

export function normalizeCssDeclarationValue(value) {
  return normalizeCssFragment(String(value)).replace(
    /\s*!\s*important$/i,
    " !important",
  )
}

export function parseCssDeclarationMap(directDecls) {
  const decls = new Map()
  for (const segment of splitTopLevelCss(directDecls, ";")) {
    const colonIdx = segment.indexOf(":")
    if (colonIdx <= 0) continue
    const prop = segment.slice(0, colonIdx).trim().toLowerCase()
    const rawVal = segment.slice(colonIdx + 1).trim()
    if (prop.length > 0 && rawVal.length > 0) {
      decls.set(prop, normalizeCssDeclarationValue(rawVal))
    }
  }
  return decls
}

// Split only the current level. The consumer decides which nested rules
// to visit and whether their declarations are shared or locally scoped.
export function splitCssBlock(css) {
  const blocks = []
  let directText = ""
  let start = 0
  let open = 0
  let depth = 0
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i]
    if (ch === "\\" || ch === '"' || ch === "'") {
      i = skipCssLiteral(css, i)
    } else if (ch === "{") {
      if (depth === 0) open = i
      depth += 1
    } else if (ch === "}" && depth > 0) {
      depth -= 1
      if (depth === 0) {
        blocks.push({
          prelude: css.slice(start, open).trim(),
          body: css.slice(open + 1, i),
        })
        start = i + 1
      }
    } else if (ch === ";" && depth === 0) {
      directText += css.slice(start, i + 1)
      start = i + 1
    }
  }
  return { directText: directText + css.slice(start), blocks }
}

export function extractCssRuleBlocks(strippedCss, atRules = []) {
  const rules = []
  for (const { prelude, body } of splitCssBlock(strippedCss).blocks) {
    if (/^@(?:layer|media|supports|container|scope)\b/i.test(prelude)) {
      rules.push(
        ...extractCssRuleBlocks(body, [
          ...atRules,
          normalizeCssFragment(prelude),
        ]),
      )
    } else if (!prelude.startsWith("@")) {
      rules.push({
        prelude,
        directDecls: splitCssBlock(body).directText,
        atRules,
      })
    }
  }
  return rules
}

export function serializeManifestCssTree(css, indent = "") {
  if (!css || typeof css !== "object" || Array.isArray(css)) {
    return ""
  }
  const blocks = []
  for (const [key, value] of Object.entries(css)) {
    if (typeof value === "string") {
      blocks.push(`${indent}${key}: ${value};`)
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      const inner = serializeManifestCssTree(value, `${indent}  `)
      if (inner.length > 0) {
        blocks.push(`${indent}${key} {\n${inner}\n${indent}}`)
      }
    }
  }
  return blocks.join("\n")
}

export function collectManifestCssSelectors(css) {
  const selectors = []
  const visit = (node) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) {
      return
    }
    for (const [key, value] of Object.entries(node)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        continue
      }
      if (key.trim().startsWith("@")) {
        visit(value)
      } else {
        selectors.push(key)
      }
    }
  }
  visit(css)
  return selectors
}

export function countCssSelectorOccurrences(cssSource, expectedSelectors) {
  const counts = new Map()
  for (const selector of expectedSelectors) {
    counts.set(normalizeCssFragment(selector), 0)
  }
  const blocks = extractCssRuleBlocks(stripCssComments(cssSource))
  for (const { prelude } of blocks) {
    for (const sel of splitTopLevelCssSelectors(prelude)) {
      const normalized = normalizeCssFragment(sel)
      if (counts.has(normalized)) {
        counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
      }
    }
  }
  return counts
}
