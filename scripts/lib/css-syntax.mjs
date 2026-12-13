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
      if (str.startsWith("@") && openParens > closeParens) {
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

export function extractCssRuleBlocks(strippedCss, atRules = []) {
  const rules = []
  let headerStart = 0
  for (let i = 0; i < strippedCss.length; i += 1) {
    const ch = strippedCss[i]
    if (ch === "\\" || ch === '"' || ch === "'") {
      i = skipCssLiteral(strippedCss, i)
    } else if (ch === ";") {
      headerStart = i + 1
    } else if (ch === "{") {
      const prelude = strippedCss.slice(headerStart, i).trim()
      const bodyStart = i + 1
      let depth = 1
      let directDecls = ""
      while (depth > 0 && ++i < strippedCss.length) {
        const c = strippedCss[i]
        if (c === "\\" || c === '"' || c === "'") {
          const end = skipCssLiteral(strippedCss, i)
          if (depth === 1) {
            directDecls += strippedCss.slice(i, end + 1)
          }
          i = end
        } else if (c === "{") {
          depth += 1
        } else if (c === "}") {
          if (--depth === 1) {
            directDecls += ";"
          }
        } else if (depth === 1) {
          directDecls += c
        }
      }
      if (depth === 0) {
        const inner = strippedCss.slice(bodyStart, i)
        if (/^@(?:layer|media|supports|container)\b/i.test(prelude)) {
          rules.push(
            ...extractCssRuleBlocks(inner, [
              ...atRules,
              normalizeCssFragment(prelude),
            ]),
          )
        } else if (!prelude.startsWith("@")) {
          rules.push({ prelude, directDecls, atRules })
        }
      }
      headerStart = i + 1
    }
  }
  return rules
}
