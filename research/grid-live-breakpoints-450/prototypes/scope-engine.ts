import {
  GRID_BREAKPOINTS,
  type GridBreakpointClasses,
  type GridResponsiveMode,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

import type { GridBreakpointTableOverride } from "./types"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

export const DEFAULT_VIEWPORT_BREAKPOINTS: Readonly<Record<string, string>> =
  Object.freeze({
    sm: "40rem",
    md: "48rem",
    lg: "64rem",
    xl: "80rem",
    "2xl": "96rem",
  })

export const DEFAULT_CONTAINER_BREAKPOINTS: Readonly<Record<string, string>> =
  Object.freeze({
    "3xs": "16rem",
    "2xs": "18rem",
    xs: "20rem",
    sm: "24rem",
    md: "28rem",
    lg: "32rem",
    xl: "36rem",
    "2xl": "42rem",
    "3xl": "48rem",
    "4xl": "56rem",
    "5xl": "64rem",
    "6xl": "72rem",
    "7xl": "80rem",
  })

export const HOST_RESET_SCOPE_VALUE = "host"

export interface ValidateBreakpointLengthContext {
  readonly mode?: GridResponsiveMode | undefined
  readonly tier?: string | undefined
  readonly silent?: boolean | undefined
}

const MAX_DEV_WARNINGS = 256
const warnedMessages = new Set<string>()

// Strict positive CSS length anchored end-to-end; rejects semicolons, braces,
// parens, newlines, comments, whitespace inside the token, and non-length units.
const POSITIVE_CSS_LENGTH_RE =
  /^(\d+(?:\.\d+)?|\.\d+)(px|rem|em|vw|vh|vi|vb|cqi|cqw|ch|ex|cm|mm|in|pt|pc|q)$/i

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnScopeDevOnce(key: string, message: string): void {
  if (!isDevEnvironment() || warnedMessages.has(key)) {
    return
  }
  if (warnedMessages.size >= MAX_DEV_WARNINGS) {
    const oldest = warnedMessages.keys().next().value
    if (oldest !== undefined) {
      warnedMessages.delete(oldest)
    }
  }
  warnedMessages.add(key)
  console.warn(message)
}

export function warnUnregisteredBreakpoint(
  mode: GridResponsiveMode,
  tier: string,
): void {
  warnScopeDevOnce(
    `unregistered:${mode}:${tier}`,
    `[GridBreakpointScope] Unknown or unregistered ${mode} breakpoint "${tier}". Register it in GRID_BREAKPOINTS.${mode} (or breakpointTable.${mode}) before overriding it; ignoring.`,
  )
}

/**
 * Validates that an override threshold is a strictly positive, finite CSS
 * length using a safe length unit (`px`, `rem`, `em`, etc.). Returns the
 * trimmed CSS length on success, or `null` (emitting a deduplicated dev
 * warning unless `silent: true`) on invalid input.
 */
export function validateBreakpointLength(
  raw: unknown,
  context?: ValidateBreakpointLengthContext,
): string | null {
  if (typeof raw === "string") {
    const trimmed = raw.trim()
    const match = POSITIVE_CSS_LENGTH_RE.exec(trimmed)
    if (match !== null) {
      const numeric = Number(match[1])
      if (Number.isFinite(numeric) && numeric > 0) {
        return trimmed
      }
    }
  }

  if (!context?.silent) {
    const modePrefix = context?.mode ? `${context.mode} ` : ""
    const tierSuffix = context?.tier ? ` for "${context.tier}"` : ""
    const described =
      typeof raw === "string"
        ? JSON.stringify(raw)
        : `${typeof raw}(${String(raw)})`
    warnScopeDevOnce(
      `invalid-length:${context?.mode ?? ""}:${context?.tier ?? ""}:${described}`,
      `[GridBreakpointScope] Invalid ${modePrefix}breakpoint length${tierSuffix}: ${described}. Expected a positive finite CSS length (for example "816px", "48rem", or "40em"). Falling back to parent/host threshold.`,
    )
  }

  return null
}

export interface HostModeBaseline {
  readonly widths: Readonly<Record<string, string>>
  readonly deletedTiers: ReadonlySet<string>
  readonly hasAuthoritativeCssom: boolean
  readonly hadCrossOriginError: boolean
}

export interface HostBreakpointsBaseline {
  readonly viewport: HostModeBaseline
  readonly container: HostModeBaseline
}

const VIEWPORT_DECL_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ["--_grid-cols", /^var\(\s*--_gc-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_grid-rows", /^var\(\s*--_gr-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-start-vp", /^var\(\s*--_cs-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-start-num-vp", /^var\(\s*--_csn-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_r-start-vp", /^var\(\s*--_rs-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-span-vp", /^var\(\s*--_cp-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_r-span-vp", /^var\(\s*--_rp-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_sq-a-vp", /^var\(\s*--_sqa-vp-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-v", /^var\(\s*--_cv-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-v-tier", /^var\(\s*--_cvt-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-h", /^var\(\s*--_ch-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-h-tier", /^var\(\s*--_cht-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_mxc-vp", /^var\(\s*--_mxc-v-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_mxk-vp", /^var\(\s*--_mxk-v-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_myc-vp", /^var\(\s*--_myc-v-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_myk-vp", /^var\(\s*--_myk-v-([a-zA-Z0-9_-]+)\s*\)$/],
]

const CONTAINER_DECL_PATTERNS: readonly (readonly [string, RegExp])[] = [
  ["--_grid-cols", /^var\(\s*--_gc-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_grid-rows", /^var\(\s*--_gr-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-start-cq", /^var\(\s*--_cs-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-start-num-cq", /^var\(\s*--_csn-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_r-start-cq", /^var\(\s*--_rs-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_c-span-cq", /^var\(\s*--_cp-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_r-span-cq", /^var\(\s*--_rp-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_sq-a-cq", /^var\(\s*--_sqa-cq-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-v", /^var\(\s*--_cv-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-v-tier", /^var\(\s*--_cvt-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-h", /^var\(\s*--_ch-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_cut-h-tier", /^var\(\s*--_cht-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_mxc-cq", /^var\(\s*--_mxc-c-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_mxk-cq", /^var\(\s*--_mxk-c-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_myc-cq", /^var\(\s*--_myc-c-([a-zA-Z0-9_-]+)\s*\)$/],
  ["--_myk-cq", /^var\(\s*--_myk-c-([a-zA-Z0-9_-]+)\s*\)$/],
]

const DISALLOWED_QUERY_RE =
  /\b(?:max-width|max-inline-size|not)\b|(?:width|inline-size)\s*</i
const FORWARD_MIN_WIDTH_RE =
  /(?:(?:min-width|min-inline-size)\s*:\s*|(?:width|inline-size)\s*>=\s*)([^\s)]+)/i
const REVERSED_MIN_WIDTH_RE =
  /\(\s*([^\s<=)]+)\s*<=\s*(?:width|inline-size)\s*\)/i

function extractMinWidthFromCondition(condition: string): string | null {
  if (!condition || DISALLOWED_QUERY_RE.test(condition)) {
    return null
  }
  const forward = FORWARD_MIN_WIDTH_RE.exec(condition)
  if (forward !== null && forward[1] !== undefined) {
    return validateBreakpointLength(forward[1], { silent: true })
  }
  const reversed = REVERSED_MIN_WIDTH_RE.exec(condition)
  if (reversed !== null && reversed[1] !== undefined) {
    return validateBreakpointLength(reversed[1], { silent: true })
  }
  return null
}

interface RuleStyleLike {
  getPropertyValue(property: string): string
}

interface RuleLike {
  readonly type?: number
  readonly cssText?: string
  readonly start?: string
  readonly end?: string
  readonly media?: { readonly mediaText?: string } | null
  readonly conditionText?: string
  readonly containerName?: string
  readonly containerQuery?: string
  readonly style?: RuleStyleLike | null
  readonly cssRules?: ArrayLike<RuleLike> | null
  readonly styleSheet?: { readonly cssRules?: ArrayLike<RuleLike> } | null
}

function getConstructorName(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined
  }
  const ctor: unknown = (value as { readonly constructor?: unknown })
    .constructor
  if (typeof ctor === "function" && typeof ctor.name === "string") {
    return ctor.name
  }
  return undefined
}

function isScopeRuleLike(rule: RuleLike): boolean {
  if (getConstructorName(rule) === "CSSScopeRule") {
    return true
  }
  if (typeof rule.start === "string") {
    return true
  }
  if (typeof rule.cssText === "string" && /^\s*@scope\b/i.test(rule.cssText)) {
    return true
  }
  return false
}

function isContainerRuleLike(rule: RuleLike): boolean {
  if (getConstructorName(rule) === "CSSContainerRule") {
    return true
  }
  return (
    typeof rule.containerName === "string" ||
    typeof rule.containerQuery === "string"
  )
}

function isMediaRuleLike(rule: RuleLike): boolean {
  if (getConstructorName(rule) === "CSSMediaRule") {
    return true
  }
  return (
    rule.type === 4 || (rule.media != null && typeof rule.media === "object")
  )
}

interface CssomWalkContext {
  readonly mediaWidth: string | null
  readonly containerGridSpaceWidth: string | null
}

interface CssomDiscoveryAccumulator {
  readonly viewportWidths: Map<string, string>
  readonly containerWidths: Map<string, string>
  viewportDetected: boolean
  containerDetected: boolean
  hadCrossOriginError: boolean
}

function recordStyleDeclarations(
  style: RuleStyleLike,
  ctx: CssomWalkContext,
  acc: CssomDiscoveryAccumulator,
): void {
  if (ctx.containerGridSpaceWidth !== null) {
    for (let i = 0; i < CONTAINER_DECL_PATTERNS.length; i += 1) {
      const [prop, pattern] = CONTAINER_DECL_PATTERNS[i]!
      const value = style.getPropertyValue(prop).trim()
      if (!value) {
        continue
      }
      const match = pattern.exec(value)
      const tier = match?.[1]
      if (tier && tier !== "base") {
        acc.containerDetected = true
        acc.containerWidths.set(tier, ctx.containerGridSpaceWidth)
      }
    }
    return
  }

  if (ctx.mediaWidth !== null) {
    for (let i = 0; i < VIEWPORT_DECL_PATTERNS.length; i += 1) {
      const [prop, pattern] = VIEWPORT_DECL_PATTERNS[i]!
      const value = style.getPropertyValue(prop).trim()
      if (!value) {
        continue
      }
      const match = pattern.exec(value)
      const tier = match?.[1]
      if (tier && tier !== "base") {
        acc.viewportDetected = true
        acc.viewportWidths.set(tier, ctx.mediaWidth)
      }
    }
  }
}

function walkCssRules(
  rules: ArrayLike<RuleLike>,
  ctx: CssomWalkContext,
  acc: CssomDiscoveryAccumulator,
): void {
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i]
    if (!rule || isScopeRuleLike(rule)) {
      continue
    }

    if (rule.styleSheet != null) {
      try {
        const importedRules = rule.styleSheet.cssRules
        if (importedRules != null) {
          walkCssRules(importedRules, ctx, acc)
        }
      } catch {
        acc.hadCrossOriginError = true
      }
      continue
    }

    if (isContainerRuleLike(rule)) {
      const rawName = (rule.containerName ?? "").trim()
      const rawCondition = (rule.conditionText ?? "").trim()
      const rawQuery = (rule.containerQuery ?? "").trim()
      const isGridSpace =
        rawName === "grid-space" ||
        (rawName === "" && /^grid-space(?:\s|\(|$)/.test(rawCondition))
      const queryText =
        rawQuery !== "" ? rawQuery : rawCondition.replace(/^grid-space\s*/, "")
      const width = isGridSpace ? extractMinWidthFromCondition(queryText) : null
      if (rule.cssRules != null) {
        walkCssRules(
          rule.cssRules,
          {
            mediaWidth: ctx.mediaWidth,
            containerGridSpaceWidth: isGridSpace ? width : null,
          },
          acc,
        )
      }
      continue
    }

    if (isMediaRuleLike(rule)) {
      const mediaText = (
        rule.media?.mediaText ??
        rule.conditionText ??
        ""
      ).trim()
      const width = extractMinWidthFromCondition(mediaText)
      if (rule.cssRules != null) {
        walkCssRules(
          rule.cssRules,
          {
            mediaWidth: width,
            containerGridSpaceWidth: ctx.containerGridSpaceWidth,
          },
          acc,
        )
      }
      continue
    }

    if (rule.style != null) {
      recordStyleDeclarations(rule.style, ctx, acc)
    }

    if (rule.cssRules != null) {
      walkCssRules(rule.cssRules, ctx, acc)
    }
  }
}

function resolveModeBaseline(
  mode: GridResponsiveMode,
  registeredKeys: readonly string[],
  cssomWidths: ReadonlyMap<string, string>,
  cssomDetected: boolean,
  hadCrossOriginError: boolean,
  rootStyle: CSSStyleDeclaration | null,
): HostModeBaseline {
  const tokenPrefix = mode === "viewport" ? "--breakpoint-" : "--container-"
  const canonicalDefaults =
    mode === "viewport"
      ? DEFAULT_VIEWPORT_BREAKPOINTS
      : DEFAULT_CONTAINER_BREAKPOINTS

  const widths: Record<string, string> = {}
  const deletedTiers = new Set<string>()
  const allKeys = new Set<string>([...registeredKeys, ...cssomWidths.keys()])

  for (const tier of allKeys) {
    const fromCssom = cssomWidths.get(tier)
    if (fromCssom !== undefined) {
      widths[tier] = fromCssom
      continue
    }

    const rawRootToken = rootStyle?.getPropertyValue(`${tokenPrefix}${tier}`)
    const validRootToken =
      rawRootToken !== undefined && rawRootToken.trim() !== ""
        ? validateBreakpointLength(rawRootToken, { silent: true })
        : null
    if (validRootToken !== null) {
      widths[tier] = validRootToken
      continue
    }

    if (cssomDetected) {
      // Same-origin compiled Grid rules exist for this mode, yet this tier has
      // neither a compiled CSSOM rule nor a `:root` token: preserve its deleted
      // host-variant state rather than resurrecting it at its canonical default.
      deletedTiers.add(tier)
      continue
    }

    if (Object.hasOwn(canonicalDefaults, tier)) {
      const fallback = canonicalDefaults[tier]
      if (fallback !== undefined) {
        widths[tier] = fallback
      }
    }
  }

  return Object.freeze({
    widths: Object.freeze(widths),
    deletedTiers,
    hasAuthoritativeCssom: cssomDetected,
    hadCrossOriginError,
  })
}

/**
 * Discovers the host's compiled Grid viewport and container breakpoint widths
 * from same-origin CSSOM (`document.styleSheets`) by matching compiled Grid
 * declaration values, falling back to `:root` `--breakpoint-*` /
 * `--container-*` tokens and canonical Tailwind v4 defaults when same-origin
 * CSSOM is unavailable (for example SSR or cross-origin `SecurityError`).
 *
 * When same-origin compiled Grid CSSOM rules ARE detected for a mode, any
 * registered tier missing from both CSSOM and `:root` is treated as deleted by
 * the host (`deletedTiers`) so overriding another tier never resurrects it.
 */
export function discoverHostBreakpoints(
  doc?: Document | null,
  breakpointTable?: GridBreakpointTableOverride,
): HostBreakpointsBaseline {
  const viewportKeys = Object.keys(
    breakpointTable?.viewport ?? GRID_BREAKPOINTS.viewport,
  )
  const containerKeys = Object.keys(
    breakpointTable?.container ?? GRID_BREAKPOINTS.container,
  )

  const acc: CssomDiscoveryAccumulator = {
    viewportWidths: new Map(),
    containerWidths: new Map(),
    viewportDetected: false,
    containerDetected: false,
    hadCrossOriginError: false,
  }

  let rootStyle: CSSStyleDeclaration | null = null

  if (doc != null) {
    const managedSheet = documentSheets.get(doc)?.sheet
    const sheets = doc.styleSheets
    if (sheets != null) {
      for (let i = 0; i < sheets.length; i += 1) {
        const sheet = sheets[i]
        if (!sheet || (managedSheet !== undefined && sheet === managedSheet)) {
          continue
        }
        try {
          const rules = sheet.cssRules as unknown as ArrayLike<RuleLike> | null
          if (rules != null) {
            walkCssRules(
              rules,
              { mediaWidth: null, containerGridSpaceWidth: null },
              acc,
            )
          }
        } catch {
          acc.hadCrossOriginError = true
        }
      }
    }

    const view = doc.defaultView
    if (
      view != null &&
      typeof view.getComputedStyle === "function" &&
      doc.documentElement != null
    ) {
      try {
        rootStyle = view.getComputedStyle(doc.documentElement)
      } catch {
        rootStyle = null
      }
    }
  }

  return Object.freeze({
    viewport: resolveModeBaseline(
      "viewport",
      viewportKeys,
      acc.viewportWidths,
      acc.viewportDetected,
      acc.hadCrossOriginError,
      rootStyle,
    ),
    container: resolveModeBaseline(
      "container",
      containerKeys,
      acc.containerWidths,
      acc.containerDetected,
      acc.hadCrossOriginError,
      rootStyle,
    ),
  })
}

/**
 * Serializes a CSS identifier per CSSOM `CSS.escape()` so class selectors work
 * identically in Node SSR/unit tests, Chromium, and WebKit.
 */
export function escapeCssIdent(value: string): string {
  const length = value.length
  if (length === 0) {
    return ""
  }
  const firstCodeUnit = value.charCodeAt(0)
  let result = ""
  for (let i = 0; i < length; i += 1) {
    const codeUnit = value.charCodeAt(i)
    if (codeUnit === 0x0000) {
      result += "\uFFFD"
      continue
    }
    if (
      (codeUnit >= 0x0001 && codeUnit <= 0x001f) ||
      codeUnit === 0x007f ||
      (i === 0 && codeUnit >= 0x0030 && codeUnit <= 0x0039) ||
      (i === 1 &&
        codeUnit >= 0x0030 &&
        codeUnit <= 0x0039 &&
        firstCodeUnit === 0x002d)
    ) {
      result += `\\${codeUnit.toString(16)} `
      continue
    }
    if (i === 0 && length === 1 && codeUnit === 0x002d) {
      result += "\\-"
      continue
    }
    if (
      codeUnit >= 0x0080 ||
      codeUnit === 0x002d ||
      codeUnit === 0x005f ||
      (codeUnit >= 0x0030 && codeUnit <= 0x0039) ||
      (codeUnit >= 0x0041 && codeUnit <= 0x005a) ||
      (codeUnit >= 0x0061 && codeUnit <= 0x007a)
    ) {
      result += value.charAt(i)
      continue
    }
    result += `\\${value.charAt(i)}`
  }
  return result
}

export interface GenerateScopeCssOptions {
  readonly mode: GridResponsiveMode
  readonly scopeId: string
  readonly overrides: Readonly<Record<string, string>>
  readonly baseline?: HostModeBaseline | undefined
  readonly breakpointTable?:
    Readonly<Record<string, GridBreakpointClasses>> | undefined
}

const GRID_CLASS_SLOTS: readonly (keyof GridBreakpointClasses)[] = [
  "columns",
  "rows",
  "colStart",
  "rowStart",
  "colSpan",
  "rowSpan",
  "unitCell",
  "cutV",
  "cutH",
  "markX",
  "markY",
]

const ARBITRARY_CUSTOM_PROP_RE = /:\[(--[a-zA-Z0-9_-]+):([^\]]+)\]$/
const COMPARABLE_PX_RE = /^(\d+(?:\.\d+)?|\.\d+)(px|rem|em)$/i
const COMPARABLE_ROOT_FONT_PX = 16

function parseComparableWidthPx(length: string): number | null {
  const match = COMPARABLE_PX_RE.exec(length)
  if (match === null) {
    return null
  }
  const value = Number(match[1])
  if (!Number.isFinite(value)) {
    return null
  }
  const unit = match[2]?.toLowerCase()
  return unit === "px" ? value : value * COMPARABLE_ROOT_FONT_PX
}

function buildStep1BaseResets(mode: GridResponsiveMode): readonly string[] {
  if (mode === "viewport") {
    return [
      ':where(:scope[data-slot="grid"][data-responsive="viewport"], [data-slot="grid"][data-responsive="viewport"]) { --_grid-cols: var(--_gc-base, 1); --_grid-rows: var(--_gr-base); }',
      ':where(:scope[data-slot="grid-cell"], [data-slot="grid-cell"]) { --_c-start-vp: var(--_cs-base, auto); --_c-start-num-vp: var(--_csn-base, 1); --_r-start-vp: var(--_rs-base, auto); --_c-span-vp: var(--_cp-base, 1); --_r-span-vp: var(--_rp-base, 1); --_sq-a-vp: var(--_sqa-base, 1); }',
      ':where(:scope[data-slot="grid"][data-responsive="viewport"] > [data-slot="grid-cell"][data-solid], [data-slot="grid"][data-responsive="viewport"] > [data-slot="grid-cell"][data-solid]) { --_cut-v: var(--_cv-base, none); --_cut-v-tier: var(--_cvt-base); --_cut-h: var(--_ch-base, none); --_cut-h-tier: var(--_cht-base); }',
      ':where([data-slot="grid-mark"], [data-grid-mark-probe]) { --_mxc-vp: var(--_mxc-base, auto); --_mxk-vp: var(--_mxk-base, 0); --_myc-vp: var(--_myc-base, auto); --_myk-vp: var(--_myk-base, 0); }',
      ':where([data-grid-mark-tiers^="viewport:"]) { --_mxc-vp: initial; --_mxk-vp: initial; }',
    ]
  }
  return [
    ':where(:scope[data-slot="grid"]:not([data-responsive="viewport"]), [data-slot="grid"]:not([data-responsive="viewport"])) { --_grid-cols: var(--_gc-base, 1); --_grid-rows: var(--_gr-base); }',
    ':where(:scope[data-slot="grid-cell"], [data-slot="grid-cell"]) { --_c-start-cq: var(--_cs-base, auto); --_c-start-num-cq: var(--_csn-base, 1); --_r-start-cq: var(--_rs-base, auto); --_c-span-cq: var(--_cp-base, 1); --_r-span-cq: var(--_rp-base, 1); --_sq-a-cq: var(--_sqa-base, 1); }',
    ':where(:scope[data-slot="grid"]:not([data-responsive="viewport"]) > [data-slot="grid-cell"][data-solid], [data-slot="grid"]:not([data-responsive="viewport"]) > [data-slot="grid-cell"][data-solid]) { --_cut-v: var(--_cv-base, none); --_cut-v-tier: var(--_cvt-base); --_cut-h: var(--_ch-base, none); --_cut-h-tier: var(--_cht-base); }',
    ':where([data-slot="grid-mark"], [data-grid-mark-probe]) { --_mxc-cq: var(--_mxc-base, auto); --_mxk-cq: var(--_mxk-base, 0); --_myc-cq: var(--_myc-base, auto); --_myk-cq: var(--_myk-base, 0); }',
    ':where([data-grid-mark-tiers^="container:"]) { --_mxc-cq: initial; --_mxk-cq: initial; }',
  ]
}

function buildTierRules(classes: GridBreakpointClasses): string {
  const rules: string[] = []
  for (let i = 0; i < GRID_CLASS_SLOTS.length; i += 1) {
    const slot = GRID_CLASS_SLOTS[i]!
    const rawTokens = classes[slot].split(/\s+/)
    const canMatchScopeRoot = slot === "columns" || slot === "rows"
    for (let j = 0; j < rawTokens.length; j += 1) {
      const token = rawTokens[j]
      if (!token) {
        continue
      }
      const match = ARBITRARY_CUSTOM_PROP_RE.exec(token)
      if (match === null) {
        continue
      }
      const prop = match[1]!
      const value = match[2]!
      const escaped = escapeCssIdent(token)
      const selector = canMatchScopeRoot
        ? `:where(:scope).${escaped}, .${escaped}`
        : `.${escaped}`
      rules.push(`    ${selector} { ${prop}: ${value}; }`)
    }
  }
  return rules.join("\n")
}

/**
 * Generates an unlayered explicit donut `@scope` block that resets all 16
 * mode-applicable Grid custom properties at `(0,0,0)` specificity (beating
 * Tailwind's `@layer utilities` while leaving static inline styles intact) and
 * replays the full active-tier cascade ladder in static key order.
 */
export function generateScopeCss({
  mode,
  scopeId,
  overrides,
  baseline,
  breakpointTable,
}: GenerateScopeCssOptions): string {
  const overrideKeys = Object.keys(overrides)
  if (overrideKeys.length === 0) {
    return ""
  }

  const modeTable: Readonly<Record<string, GridBreakpointClasses>> =
    breakpointTable ?? GRID_BREAKPOINTS[mode]
  const canonicalDefaults =
    mode === "viewport"
      ? DEFAULT_VIEWPORT_BREAKPOINTS
      : DEFAULT_CONTAINER_BREAKPOINTS

  const activeTiers: {
    readonly tier: string
    readonly width: string
    readonly classes: GridBreakpointClasses
  }[] = []

  let hasValidRegisteredOverride = false

  for (const tier of Object.keys(modeTable)) {
    const classes = modeTable[tier]
    if (!classes) {
      continue
    }

    let width: string | undefined
    if (Object.hasOwn(overrides, tier)) {
      const validated = validateBreakpointLength(overrides[tier], {
        mode,
        tier,
      })
      if (validated !== null) {
        width = validated
        hasValidRegisteredOverride = true
      }
    }

    if (width === undefined) {
      if (baseline !== undefined) {
        if (
          !baseline.deletedTiers.has(tier) &&
          Object.hasOwn(baseline.widths, tier)
        ) {
          width = baseline.widths[tier]
        }
      } else if (Object.hasOwn(canonicalDefaults, tier)) {
        width = canonicalDefaults[tier]
      }
    }

    if (width !== undefined) {
      activeTiers.push({ tier, width, classes })
    }
  }

  if (!hasValidRegisteredOverride) {
    return ""
  }

  // Warn in dev when widths are non-ascending (e.g. md >= lg), while strictly
  // preserving static key declaration order so Grid planner delta compression
  // never loses cuts or marks.
  let prevTier: string | null = null
  let prevWidth = ""
  let prevPx: number | null = null
  for (let i = 0; i < activeTiers.length; i += 1) {
    const entry = activeTiers[i]!
    const currentPx = parseComparableWidthPx(entry.width)
    if (currentPx === null) {
      continue
    }
    if (prevTier !== null && prevPx !== null && currentPx <= prevPx) {
      warnScopeDevOnce(
        `non-ascending:${mode}:${prevTier}=${prevWidth}>=${entry.tier}=${entry.width}`,
        `[GridBreakpointScope] Non-ascending ${mode} breakpoints detected: "${prevTier}" (${prevWidth}) >= "${entry.tier}" (${entry.width}). Preserving static key cascade order so Grid planner delta compression remains intact.`,
      )
    }
    prevTier = entry.tier
    prevWidth = entry.width
    prevPx = currentPx
  }

  const scopeAttr = mode === "viewport" ? "data-grid-bp-vp" : "data-grid-bp-cq"
  const safeScopeId = scopeId.replace(/["\\]/g, "")
  const header = `@scope ([${scopeAttr}="${safeScopeId}"]) to ([${scopeAttr}]) {`
  const resets = buildStep1BaseResets(mode).map((line) => `  ${line}`)
  const ladderBlocks = activeTiers.map(({ width, classes }) => {
    const atRule =
      mode === "viewport"
        ? `@media (width >= ${width})`
        : `@container grid-space (width >= ${width})`
    return `  ${atRule} {\n${buildTierRules(classes)}\n  }`
  })

  return [header, ...resets, ...ladderBlocks, "}"].join("\n")
}

interface ScopeRuleEntry {
  readonly mode: GridResponsiveMode
  readonly scopeId: string
  readonly css: string
}

interface DocumentSheetState {
  readonly sheet: CSSStyleSheet
  readonly entries: Map<string, ScopeRuleEntry>
  combinedCss: string
}

const documentSheets = new WeakMap<Document, DocumentSheetState>()

function resolveTargetDocument(doc?: Document | null): Document | null {
  if (doc !== undefined) {
    return doc
  }
  return typeof document !== "undefined" ? document : null
}

function createConstructableStyleSheet(doc: Document): CSSStyleSheet {
  const view = doc.defaultView as
    (Window & { readonly CSSStyleSheet?: typeof CSSStyleSheet }) | null
  const Ctor = view?.CSSStyleSheet ?? globalThis.CSSStyleSheet
  return new Ctor()
}

function makeEntryKey(mode: GridResponsiveMode, scopeId: string): string {
  return `${mode}:${scopeId}`
}

function buildCombinedCss(
  entries: ReadonlyMap<string, ScopeRuleEntry>,
): string {
  if (entries.size === 0) {
    return ""
  }
  const parts: string[] = []
  for (const entry of entries.values()) {
    parts.push(entry.css)
  }
  return parts.join("\n")
}

/**
 * Registers or updates a scope's `@scope` CSS block in the single shared
 * `CSSStyleSheet` adopted by `doc.adoptedStyleSheets`. Never creates DOM
 * `<style>` tags (strict CSP `style-src 'self'` compliant).
 */
export function upsertScopeRule(
  doc: Document,
  mode: GridResponsiveMode,
  scopeId: string,
  css: string,
): void {
  if (css.length === 0) {
    removeScopeRule(doc, mode, scopeId)
    return
  }

  const key = makeEntryKey(mode, scopeId)
  const state = documentSheets.get(doc)

  if (state === undefined) {
    const sheet = createConstructableStyleSheet(doc)
    const entries = new Map<string, ScopeRuleEntry>()
    entries.set(key, { mode, scopeId, css })
    sheet.replaceSync(css)
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
    documentSheets.set(doc, {
      sheet,
      entries,
      combinedCss: css,
    })
    return
  }

  const existing = state.entries.get(key)
  if (existing !== undefined && existing.css === css) {
    if (!doc.adoptedStyleSheets.includes(state.sheet)) {
      doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, state.sheet]
    }
    return
  }

  state.entries.set(key, { mode, scopeId, css })
  const combined = buildCombinedCss(state.entries)
  state.combinedCss = combined
  state.sheet.replaceSync(combined)
  if (!doc.adoptedStyleSheets.includes(state.sheet)) {
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, state.sheet]
  }
}

/**
 * Removes a scope's `@scope` CSS block from the shared `CSSStyleSheet` and
 * detaches the stylesheet from `doc.adoptedStyleSheets` when the last active
 * scope unmounts or clears.
 */
export function removeScopeRule(
  doc: Document,
  mode: GridResponsiveMode,
  scopeId: string,
): void {
  const state = documentSheets.get(doc)
  if (state === undefined) {
    return
  }

  const key = makeEntryKey(mode, scopeId)
  if (!state.entries.delete(key)) {
    return
  }

  if (state.entries.size === 0) {
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(
      (sheet) => sheet !== state.sheet,
    )
    state.combinedCss = ""
    state.sheet.replaceSync("")
    documentSheets.delete(doc)
    return
  }

  const combined = buildCombinedCss(state.entries)
  state.combinedCss = combined
  state.sheet.replaceSync(combined)
}

/**
 * Returns the number of managed breakpoint-override `CSSStyleSheet` instances
 * currently attached to `doc.adoptedStyleSheets` (`0` or `1`).
 */
export function getAdoptedScopeSheetCount(doc?: Document | null): number {
  const targetDoc = resolveTargetDocument(doc)
  if (targetDoc === null) {
    return 0
  }
  const state = documentSheets.get(targetDoc)
  if (state === undefined) {
    return 0
  }
  return targetDoc.adoptedStyleSheets.includes(state.sheet) ? 1 : 0
}

/**
 * Returns the number of active `@scope` entries currently registered in the
 * shared stylesheet for `doc`.
 */
export function getActiveScopeRuleCount(doc?: Document | null): number {
  const targetDoc = resolveTargetDocument(doc)
  if (targetDoc === null) {
    return 0
  }
  return documentSheets.get(targetDoc)?.entries.size ?? 0
}

/**
 * Returns the current combined CSS text held in the shared stylesheet for `doc`
 * (or `""` when no override scopes are active).
 */
export function getAdoptedScopeCssText(doc?: Document | null): string {
  const targetDoc = resolveTargetDocument(doc)
  if (targetDoc === null) {
    return ""
  }
  return documentSheets.get(targetDoc)?.combinedCss ?? ""
}
