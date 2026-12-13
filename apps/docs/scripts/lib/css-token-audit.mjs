import fs from "node:fs"

import {
  maskCssLiterals,
  splitCssBlock,
  splitTopLevelCssSelectors,
} from "../../../../scripts/lib/css-syntax.mjs"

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
]

function isGlobalScopeSelector(selectorList) {
  const selectors = splitTopLevelCssSelectors(selectorList)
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

  function walk(content, inheritedLocalVars, isGlobalScope) {
    const { directText, blocks } = splitCssBlock(content)
    const directDecls = extractDeclaredCustomProps(directText)
    if (isGlobalScope) {
      for (const v of directDecls) {
        globalVars.add(v)
      }
    }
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

    for (const { prelude, body } of blocks) {
      if (!prelude) continue

      const propertyMatch = /^@property\s+(--[A-Za-z0-9_-]+)\b/i.exec(prelude)
      if (propertyMatch?.[1]) {
        globalVars.add(propertyMatch[1])
        continue
      }

      if (SKIP_BODY_AT_RULE_RE.test(prelude)) {
        continue
      }

      if (WRAPPER_AT_RULE_RE.test(prelude)) {
        walk(body, nextInherited, isGlobalScope)
        continue
      }

      walk(body, nextInherited, isGlobalScopeSelector(prelude))
    }
  }

  walk(cleanedCss, new Set(), false)
  return { globalVars, usageScopes }
}

export function extractLinkedAssetStylesheets(html) {
  const linked = new Set()
  for (const match of html.matchAll(/<link\b([^>]*)>/gi)) {
    const attrs = {}
    const attrRe =
      /([a-zA-Z_:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
    let m
    while ((m = attrRe.exec(match[1] ?? "")) !== null) {
      attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? ""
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
    const cleaned = maskCssLiterals(fs.readFileSync(entry.fullPath, "utf8"))
    parsedByRel.set(entry.relPosix, parseScopedCssFile(cleaned))
  }

  // Only stylesheets actually linked by built HTML routes contribute shared
  // global tokens across stylesheets.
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
