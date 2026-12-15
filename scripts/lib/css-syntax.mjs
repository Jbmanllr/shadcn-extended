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

const FORBIDDEN_THEME_SELECTOR_RE =
  /((?:(?<=^|[\s,>+~(]):root)|(?:(?<!\\)\.dark))(?![\w-])/g

const FORBIDDEN_THEME_AT_RULE_RE = /^@(?:theme\b|custom-variant\s+dark\b)/i

const FORBIDDEN_THEME_TOKEN_NAMES = new Set([
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--destructive-foreground",
  "--border",
  "--input",
  "--ring",
  "--radius",
  "--sidebar",
  "--spacing",
])

const FORBIDDEN_THEME_TOKEN_PREFIX_RE =
  /^--(?:color|radius|font|chart|sidebar|text|leading|tracking|font-weight|spacing|rounded)-/i

const STYLESHEET_INDEX_BRAND = Symbol("StylesheetRuleIndex")

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value)
}

function isForbiddenThemeTokenProp(propName) {
  const normalized = propName.trim().toLowerCase()
  return (
    FORBIDDEN_THEME_TOKEN_NAMES.has(normalized) ||
    FORBIDDEN_THEME_TOKEN_PREFIX_RE.test(normalized)
  )
}

function walkManifestCssEntries(entries, visitor, atRules, parentSelector) {
  for (const [key, value] of entries) {
    const trimmed = key.trim()
    if (isPlainObject(value)) {
      if (trimmed.startsWith("@")) {
        const normalizedAtRule = normalizeCssFragment(trimmed)
        const nextAtRules = [...atRules, normalizedAtRule]
        visitor.onAtRule?.({
          rawAtRule: trimmed,
          normalizedAtRule,
          atRules,
          nextAtRules,
        })
        walkManifestCssEntries(
          Object.entries(value),
          visitor,
          nextAtRules,
          trimmed,
        )
        continue
      }

      const declarations = new Map()
      const nestedEntries = []
      for (const [prop, propVal] of Object.entries(value)) {
        if (isPlainObject(propVal)) {
          nestedEntries.push([prop, propVal])
        } else if (typeof propVal === "string" || typeof propVal === "number") {
          const rawProp = prop.trim()
          if (rawProp.length === 0) continue
          const lowerProp = rawProp.toLowerCase()
          const normalizedVal = normalizeCssDeclarationValue(propVal)
          declarations.set(lowerProp, normalizedVal)
          visitor.onDeclaration?.({
            rawProperty: rawProp,
            property: lowerProp,
            value: normalizedVal,
            selector: trimmed || rawProp,
            atRules,
          })
        }
      }

      const split = splitTopLevelCssSelectors(trimmed)
      const selectors =
        split.length > 0 ? split : trimmed.length > 0 ? [trimmed] : []
      visitor.onSelectorBlock?.({
        rawSelectorKey: trimmed,
        selectors,
        atRules,
        declarations,
      })

      if (nestedEntries.length > 0) {
        walkManifestCssEntries(nestedEntries, visitor, atRules, trimmed)
      }
      continue
    }

    if (
      trimmed.length > 0 &&
      (typeof value === "string" || typeof value === "number")
    ) {
      const lowerProp = trimmed.toLowerCase()
      visitor.onDeclaration?.({
        rawProperty: trimmed,
        property: lowerProp,
        value: normalizeCssDeclarationValue(value),
        selector: parentSelector || trimmed,
        atRules,
      })
    }
  }
}

function walkManifestCss(cssObj, visitor, atRules = [], parentSelector = "") {
  if (!isPlainObject(cssObj)) {
    return
  }
  walkManifestCssEntries(
    Object.entries(cssObj),
    visitor,
    atRules,
    parentSelector,
  )
}

export function flattenManifestCss(cssObj, atRules = []) {
  const rules = []
  walkManifestCss(
    cssObj,
    {
      onSelectorBlock({ selectors, atRules: currentAtRules, declarations }) {
        if (declarations.size === 0) {
          return
        }
        for (const rawSelector of selectors) {
          rules.push({
            atRules: currentAtRules,
            rawSelector,
            normalizedSelector: normalizeCssFragment(rawSelector),
            declarations,
          })
        }
      },
    },
    atRules,
  )
  return rules
}

export function collectManifestCssSelectors(css) {
  const selectors = []
  walkManifestCss(css, {
    onSelectorBlock({ selectors: blockSelectors }) {
      for (const selector of blockSelectors) {
        selectors.push(selector)
      }
    },
  })
  return selectors
}

export function findForbiddenThemeSelectorsInManifestCss(cssObj, atRules = []) {
  const hits = []
  walkManifestCss(
    cssObj,
    {
      onSelectorBlock({ rawSelectorKey, atRules: currentAtRules }) {
        const masked = maskCssLiterals(rawSelectorKey)
        FORBIDDEN_THEME_SELECTOR_RE.lastIndex = 0
        let match
        while ((match = FORBIDDEN_THEME_SELECTOR_RE.exec(masked)) !== null) {
          hits.push({
            token: match[1],
            selector: rawSelectorKey,
            atRules: currentAtRules,
          })
        }
      },
    },
    atRules,
  )
  return hits
}

export function findForbiddenThemeTokensInManifestCss(
  cssObj,
  atRules = [],
  parentSelector = "",
) {
  const hits = []
  walkManifestCss(
    cssObj,
    {
      onAtRule({ rawAtRule, atRules: currentAtRules }) {
        if (FORBIDDEN_THEME_AT_RULE_RE.test(rawAtRule)) {
          hits.push({
            kind: "at-rule",
            token: rawAtRule,
            selector: rawAtRule,
            atRules: currentAtRules,
          })
        }
      },
      onDeclaration({ property, selector, atRules: currentAtRules }) {
        if (isForbiddenThemeTokenProp(property)) {
          hits.push({
            kind: "token",
            token: property,
            selector,
            atRules: currentAtRules,
          })
        }
      },
    },
    atRules,
    parentSelector,
  )
  return hits
}

export function isStylesheetRuleIndex(value) {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    value[STYLESHEET_INDEX_BRAND] === true
  )
}

function normalizeModeAtRules(atRules, matchMode) {
  if (matchMode === "consumer") {
    return atRules
      .filter((rule) => !/^@layer\b/i.test(rule.trim()))
      .map((rule) =>
        normalizeCssFragment(rule).replaceAll("'", '"').toLowerCase(),
      )
  }
  return atRules.map((rule) => normalizeCssFragment(rule))
}

function normalizeModeSelector(selector, matchMode) {
  const normalized = normalizeCssFragment(selector)
  return matchMode === "consumer" ? normalized.replaceAll("'", '"') : normalized
}

function normalizeModeDeclarationValue(value, matchMode) {
  const normalized = normalizeCssDeclarationValue(value)
  return matchMode === "consumer"
    ? normalized.replaceAll("'", '"').toLowerCase()
    : normalized
}

function parseStylesheetSource(cssSource) {
  const strippedCss = stripCssComments(cssSource)
  const parsedBlocks = []
  for (const { prelude, directDecls, atRules } of extractCssRuleBlocks(
    strippedCss,
  )) {
    const declarations = parseCssDeclarationMap(directDecls)
    const selectors = splitTopLevelCssSelectors(prelude).map((sel) =>
      normalizeCssFragment(sel),
    )
    parsedBlocks.push({ atRules, selectors, declarations })
  }
  return { strippedCss, parsedBlocks, byMode: new Map() }
}

function buildStylesheetIndex(parsed, matchMode) {
  const cached = parsed.byMode.get(matchMode)
  if (cached) {
    return cached
  }
  const entries = new Map()
  const selectorCounts = new Map()

  for (const block of parsed.parsedBlocks) {
    const modeAtRules =
      matchMode === "consumer"
        ? normalizeModeAtRules(block.atRules, matchMode)
        : block.atRules
    const atKey = modeAtRules.join(" | ")

    for (const strictSel of block.selectors) {
      const normalizedSel =
        matchMode === "consumer" ? strictSel.replaceAll("'", '"') : strictSel
      selectorCounts.set(
        normalizedSel,
        (selectorCounts.get(normalizedSel) ?? 0) + 1,
      )
      const ruleKey = `${atKey} :: ${normalizedSel}`
      let entry = entries.get(ruleKey)
      if (!entry) {
        entry = {
          ruleKey,
          atRules: modeAtRules,
          atKey,
          selector: normalizedSel,
          count: 0,
          declarations: new Map(),
        }
        entries.set(ruleKey, entry)
      }
      entry.count += 1
      for (const [prop, val] of block.declarations) {
        entry.declarations.set(
          prop,
          matchMode === "consumer"
            ? val.replaceAll("'", '"').toLowerCase()
            : val,
        )
      }
    }
  }

  const index = {
    [STYLESHEET_INDEX_BRAND]: true,
    matchMode,
    strippedCss: parsed.strippedCss,
    entries,
    selectorCounts,
    _parsed: parsed,
  }
  parsed.byMode.set(matchMode, index)
  return index
}

export function indexStylesheetRules(source, { matchMode = "strict" } = {}) {
  if (matchMode !== "strict" && matchMode !== "consumer") {
    throw new RangeError(`Unsupported stylesheet matchMode: "${matchMode}"`)
  }
  if (isStylesheetRuleIndex(source)) {
    return buildStylesheetIndex(source._parsed, matchMode)
  }
  return buildStylesheetIndex(parseStylesheetSource(source), matchMode)
}

export function verifyStylesheetRule(index, rule) {
  const { matchMode, entries } = index
  const expectedAtRules = normalizeModeAtRules(rule.atRules ?? [], matchMode)
  const expectedAtKey = expectedAtRules.join(" | ")
  const rawSelectorInput = rule.selector ?? rule.rawSelector ?? ""
  const splitSelectors = splitTopLevelCssSelectors(rawSelectorInput)
  const expectedSelectors =
    splitSelectors.length > 0 ? splitSelectors : [rawSelectorInput]

  const declEntries =
    rule.declarations instanceof Map
      ? [...rule.declarations.entries()]
      : Object.entries(rule.declarations ?? {})

  const issues = []
  for (const expectedSelector of expectedSelectors) {
    const normalizedSel = normalizeModeSelector(expectedSelector, matchMode)
    const ruleKey = `${expectedAtKey} :: ${normalizedSel}`
    const actual = entries.get(ruleKey)
    if (!actual) {
      issues.push({
        kind: "missing",
        selector: expectedSelector,
        atRules: expectedAtRules,
        atKey: expectedAtKey,
      })
      continue
    }
    if (actual.count > 1) {
      issues.push({
        kind: "duplicate",
        selector: expectedSelector,
        atRules: expectedAtRules,
        atKey: expectedAtKey,
        copyCount: actual.count,
      })
    }
    for (const [rawProp, rawExpectedVal] of declEntries) {
      const propLower = rawProp.trim().toLowerCase()
      const expectedVal = normalizeModeDeclarationValue(
        rawExpectedVal,
        matchMode,
      )
      const actualVal = actual.declarations.get(propLower)
      if (actualVal !== expectedVal) {
        issues.push({
          kind: "declaration",
          selector: expectedSelector,
          atRules: expectedAtRules,
          atKey: expectedAtKey,
          property: rawProp,
          expected: expectedVal,
          actual: actualVal,
        })
      }
    }
  }
  return issues
}

export function hasIndexedCssSelector(index, selector) {
  return index.selectorCounts.has(
    normalizeModeSelector(selector, index.matchMode),
  )
}

export function countCssSelectorOccurrences(cssSource, expectedSelectors) {
  const index = indexStylesheetRules(cssSource, { matchMode: "strict" })
  const counts = new Map()
  for (const selector of expectedSelectors) {
    const normalized = normalizeCssFragment(selector)
    counts.set(normalized, index.selectorCounts.get(normalized) ?? 0)
  }
  return counts
}
