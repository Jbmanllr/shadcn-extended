import fs from "node:fs"

const TAILWIND_THEME_TOKEN_RE =
  /^--(spacing|text-|radius-|font-|tracking-|leading-|shadow-|inset-shadow-|drop-shadow-|blur-|color-|breakpoint-|container-|ease-|animate-)/

// Stock shadcn/ui ChartTooltipContent sets `--color-bg` and `--color-border`
// inline per series swatch and references them via Tailwind arbitrary variable
// utilities (`bg-(--color-bg)`, `border-(--color-border)`).
const RUNTIME_INLINE_THEME_VARS = new Set(["--color-bg", "--color-border"])

const WRAPPER_AT_RULE_RE =
  /^@(?:layer|media|supports|container|scope|document)\b/i
const SKIP_BODY_AT_RULE_RE =
  /^@(?:keyframes|font-face|counter-style|page|font-feature-values)\b/i

const GLOBAL_SELECTOR_PATTERNS = [
  /^:root(?:\b|[:.[#]|$)/,
  /^:host(?:\b|[:.([#]|$)/,
  /^html(?:\b|[:.[#]|$)/,
  /^\*(?:\b|[:.[#]|$)/,
  /^::(?:before|after|backdrop)\b/,
  /^\.(?:dark|light)(?:\b|[:.[#]|$)/,
  /^\.style-[a-z0-9-]+(?:\b|[:.[#]|$)/,
  /^\.docs-preview-surface(?:\b|[:.[#]|$)/,
  /^\[data-(?:docs-scope|style|sonner-toaster)\b/,
  /^\[data-slot=["']?toast-viewport["']?\]/,
]

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

function splitTopLevelSelectors(selectorList) {
  const parts = []
  let parenDepth = 0
  let bracketDepth = 0
  let inSingle = false
  let inDouble = false
  let start = 0

  for (let i = 0; i < selectorList.length; i += 1) {
    const ch = selectorList[i]
    if (ch === "'" && !inDouble && selectorList[i - 1] !== "\\") {
      inSingle = !inSingle
      continue
    }
    if (ch === '"' && !inSingle && selectorList[i - 1] !== "\\") {
      inDouble = !inDouble
      continue
    }
    if (inSingle || inDouble) {
      continue
    }
    if (ch === "(") parenDepth += 1
    else if (ch === ")" && parenDepth > 0) parenDepth -= 1
    else if (ch === "[") bracketDepth += 1
    else if (ch === "]" && bracketDepth > 0) bracketDepth -= 1
    else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const part = selectorList.slice(start, i).trim()
      if (part.length > 0) parts.push(part)
      start = i + 1
    }
  }
  const tail = selectorList.slice(start).trim()
  if (tail.length > 0) parts.push(tail)
  return parts
}

function isGlobalScopeSelector(selectorList) {
  const selectors = splitTopLevelSelectors(selectorList)
  return selectors.some((rawSel) => {
    const sel = rawSel.trim()
    // Must not contain descendant/child/sibling combinators targeting a scoped sub-element
    // (e.g. "html .some-local-card" is not a root declaration).
    const outsideParens = sel
      .replace(/\([^)]*\)/g, "")
      .replace(/\[[^\]]*\]/g, "")
    if (/[\s>+~]/.test(outsideParens)) {
      return false
    }
    return GLOBAL_SELECTOR_PATTERNS.some((pattern) => pattern.test(sel))
  })
}

function findMatchingBrace(css, openIndex) {
  let depth = 0
  let inSingle = false
  let inDouble = false
  for (let i = openIndex; i < css.length; i += 1) {
    const ch = css[i]
    if (ch === "'" && !inDouble && css[i - 1] !== "\\") {
      inSingle = !inSingle
      continue
    }
    if (ch === '"' && !inSingle && css[i - 1] !== "\\") {
      inDouble = !inDouble
      continue
    }
    if (inSingle || inDouble) continue
    if (ch === "{") depth += 1
    else if (ch === "}") {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

function splitDeclarationsAndChildBlocks(css) {
  const blocks = []
  let directText = ""
  let i = 0
  let tokenStart = 0
  let inSingle = false
  let inDouble = false

  while (i < css.length) {
    const ch = css[i]
    if (ch === "'" && !inDouble && css[i - 1] !== "\\") {
      inSingle = !inSingle
      i += 1
      continue
    }
    if (ch === '"' && !inSingle && css[i - 1] !== "\\") {
      inDouble = !inDouble
      i += 1
      continue
    }
    if (inSingle || inDouble) {
      i += 1
      continue
    }

    if (ch === ";") {
      directText += css.slice(tokenStart, i + 1)
      i += 1
      tokenStart = i
      continue
    }

    if (ch === "{") {
      const closeIdx = findMatchingBrace(css, i)
      if (closeIdx < 0) {
        directText += css.slice(tokenStart)
        tokenStart = css.length
        break
      }
      const preamble = css.slice(tokenStart, i).trim()
      const body = css.slice(i + 1, closeIdx)
      blocks.push({ preamble, body })
      i = closeIdx + 1
      tokenStart = i
      continue
    }

    i += 1
  }

  if (tokenStart < css.length) {
    directText += css.slice(tokenStart)
  }

  return { directText, blocks }
}

function extractDeclaredCustomProps(declarationText) {
  const vars = new Set()
  for (const m of declarationText.matchAll(
    /(?:^|[;{\s])(--[A-Za-z0-9_-]+)\s*:/g,
  )) {
    if (m[1]) vars.add(m[1])
  }
  return vars
}

function extractUnfallbackThemeVarRefs(declarationText) {
  const refs = new Set()
  for (const m of declarationText.matchAll(/\bvar\(\s*(--[A-Za-z0-9_-]+)/g)) {
    const name = m[1]
    if (
      !name ||
      !TAILWIND_THEME_TOKEN_RE.test(name) ||
      RUNTIME_INLINE_THEME_VARS.has(name)
    ) {
      continue
    }
    let depth = 1
    let hasTopLevelComma = false
    for (
      let i = m.index + m[0].length;
      i < declarationText.length && depth > 0;
      i += 1
    ) {
      const ch = declarationText[i]
      if (ch === "(") depth += 1
      else if (ch === ")") depth -= 1
      else if (ch === "," && depth === 1) {
        hasTopLevelComma = true
        break
      }
    }
    if (!hasTopLevelComma) {
      refs.add(name)
    }
  }
  return refs
}

function parseScopedCssFile(cleanedCss) {
  const globalVars = new Set()
  const usageScopes = []

  function walk(content, inheritedLocalVars) {
    const { directText, blocks } = splitDeclarationsAndChildBlocks(content)
    const directDecls = extractDeclaredCustomProps(directText)
    const directRefs = extractUnfallbackThemeVarRefs(directText)
    if (directRefs.size > 0) {
      usageScopes.push({
        refs: directRefs,
        localVars: new Set([...inheritedLocalVars, ...directDecls]),
      })
    }

    const nextInherited =
      directDecls.size > 0
        ? new Set([...inheritedLocalVars, ...directDecls])
        : inheritedLocalVars

    for (const { preamble, body } of blocks) {
      if (!preamble) continue

      const propertyMatch = /^@property\s+(--[A-Za-z0-9_-]+)\b/i.exec(preamble)
      if (propertyMatch?.[1]) {
        globalVars.add(propertyMatch[1])
        continue
      }

      if (SKIP_BODY_AT_RULE_RE.test(preamble)) {
        continue
      }

      if (WRAPPER_AT_RULE_RE.test(preamble)) {
        walk(body, nextInherited)
        continue
      }

      const { directText: ruleDirect } = splitDeclarationsAndChildBlocks(body)
      const ruleDecls = extractDeclaredCustomProps(ruleDirect)
      if (isGlobalScopeSelector(preamble)) {
        for (const v of ruleDecls) {
          globalVars.add(v)
        }
      }
      walk(body, nextInherited)
    }
  }

  walk(cleanedCss, new Set())
  return { globalVars, usageScopes }
}

export function extractLinkedAssetStylesheets(html) {
  const linked = new Set()
  for (const match of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = {}
    const attrRe = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
    let m
    while ((m = attrRe.exec(match[1] ?? "")) !== null) {
      attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? ""
    }
    const rel = (attrs.rel ?? "").toLowerCase()
    const href = attrs.href ?? ""
    if (
      rel === "stylesheet" &&
      href.startsWith("/assets/") &&
      href.endsWith(".css")
    ) {
      linked.add(href.slice(1)) // e.g. "assets/app-abc.css"
    }
  }
  return linked
}

export function auditBuiltCssThemeTokens(allFiles, linkedCssRelPaths, errors) {
  const cssFiles = allFiles.filter(
    (entry) =>
      entry.relPosix.startsWith("assets/") && entry.relPosix.endsWith(".css"),
  )
  if (cssFiles.length === 0) {
    return
  }

  const parsedByRel = new Map()
  for (const entry of cssFiles) {
    const cleaned = stripCssComments(fs.readFileSync(entry.fullPath, "utf8"))
    parsedByRel.set(entry.relPosix, parseScopedCssFile(cleaned))
  }

  // Only stylesheets actually linked by built HTML routes contribute shared
  // global tokens across stylesheets (e.g. root app.css feeding lazy style-*.css).
  const sharedLinkedGlobalVars = new Set()
  for (const linkedRel of linkedCssRelPaths) {
    const parsed = parsedByRel.get(linkedRel)
    if (!parsed) continue
    for (const v of parsed.globalVars) {
      sharedLinkedGlobalVars.add(v)
    }
  }

  for (const [relPosix, parsed] of parsedByRel.entries()) {
    const missing = new Set()
    for (const scope of parsed.usageScopes) {
      for (const token of scope.refs) {
        if (
          sharedLinkedGlobalVars.has(token) ||
          parsed.globalVars.has(token) ||
          scope.localVars.has(token)
        ) {
          continue
        }
        missing.add(token)
      }
    }

    if (missing.size > 0) {
      errors.push(
        `Built stylesheet ${relPosix} references undeclared Tailwind theme tokens without fallback: ${[...missing].sort().join(", ")}`,
      )
    }
  }
}
