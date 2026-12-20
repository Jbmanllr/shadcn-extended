"use client"

import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactElement,
} from "react"

import {
  GRID_BREAKPOINTS,
  type GridBreakpointClasses,
  type GridResponsiveMode,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

import type {
  GridBreakpointOverrideMap,
  GridBreakpointScopeProps,
  GridModeOverrideInput,
} from "./types"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

const CSS_LENGTH_RE = /^\s*(\+?(?:\d+(?:\.\d+)?|\.\d+))\s*(px|rem|em)\s*$/i
const MIN_WIDTH_CONDITION_RE =
  /(?:width\s*>=\s*|min-width\s*:\s*)(\+?(?:\d+(?:\.\d+)?|\.\d+)\s*(?:px|rem|em))/i
const MAX_WIDTH_GUARD_RE = /(?:width\s*<=?|max-width\s*:)/i
const GRID_SPACE_CONTAINER_RE = /^\s*grid-space\b/i
const VAR_REF_RE = /^var\(\s*(--_[a-z0-9-]+)\s*\)$/i

const UA_INITIAL_FONT_PX = 16
const SCOPE_ATTR = "data-js-grid-bp-scope"
const SCOPE_SELECTOR = `[${SCOPE_ATTR}]`
const WRAPPER_STYLE: CSSProperties = { display: "contents" }

const DEFAULT_VIEWPORT_THRESHOLDS: Readonly<Record<string, string>> = {
  sm: "40rem",
  md: "48rem",
  lg: "64rem",
  xl: "80rem",
  "2xl": "96rem",
}

const DEFAULT_CONTAINER_THRESHOLDS: Readonly<Record<string, string>> = {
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
}

const EMPTY_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({})

function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

function warnDev(
  warnedSet: Set<string>,
  dedupeKey: string,
  message: string,
): void {
  if (!isDevEnvironment() || warnedSet.has(dedupeKey)) {
    return
  }
  warnedSet.add(dedupeKey)
  console.warn(`[JsGridBreakpointScope] ${message}`)
}

/**
 * Parses a strict non-negative CSS threshold length (`px`, `rem`, `em`) to
 * pixels using the supplied root and element font sizes. Returns `null` for
 * invalid, negative, unitless, percentage, `calc()`, or unsupported units.
 */
export function parseCssLengthToPx(
  length: string,
  rootFontPx = UA_INITIAL_FONT_PX,
  elementFontPx = rootFontPx,
): number | null {
  const match = CSS_LENGTH_RE.exec(length)
  if (match === null) {
    return null
  }
  const numericValue = Number(match[1])
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null
  }
  const unit = match[2]?.toLowerCase()
  if (unit === "px") {
    return numericValue
  }
  if (unit === "rem") {
    if (!Number.isFinite(rootFontPx) || rootFontPx <= 0) {
      return null
    }
    return numericValue * rootFontPx
  }
  if (unit === "em") {
    if (!Number.isFinite(elementFontPx) || elementFontPx <= 0) {
      return null
    }
    return numericValue * elementFontPx
  }
  return null
}

function normalizeCssLength(raw: unknown): string | null {
  if (typeof raw !== "string") {
    return null
  }
  const match = CSS_LENGTH_RE.exec(raw)
  if (match === null) {
    return null
  }
  const numStr = match[1]
  const unit = match[2]
  if (numStr === undefined || unit === undefined) {
    return null
  }
  const numericValue = Number(numStr)
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null
  }
  return `${numStr.replace(/^\+/, "")}${unit.toLowerCase()}`
}

export interface JsResolverMetrics {
  readonly activeMatchMediaListeners: number
  readonly activeResizeObservers: number
  readonly activeMutationObservers: number
  readonly domPropertyWrites: number
  reset(): void
}

const runtimeMetrics = {
  activeMatchMediaListeners: 0,
  activeResizeObservers: 0,
  activeMutationObservers: 0,
  domPropertyWrites: 0,
}

function resetMetrics(): void {
  runtimeMetrics.domPropertyWrites = 0
}

/**
 * Returns a snapshot of live JS-resolver runtime metrics (`active*` gauges and
 * cumulative `domPropertyWrites`) plus a `reset()` helper for `domPropertyWrites`.
 */
export function getJsResolverMetrics(): JsResolverMetrics {
  return {
    activeMatchMediaListeners: runtimeMetrics.activeMatchMediaListeners,
    activeResizeObservers: runtimeMetrics.activeResizeObservers,
    activeMutationObservers: runtimeMetrics.activeMutationObservers,
    domPropertyWrites: runtimeMetrics.domPropertyWrites,
    reset: resetMetrics,
  }
}

interface MediaQuerySubscriptionEntry {
  readonly mql: MediaQueryList
  readonly listeners: Set<() => void>
  readonly handleChange: () => void
}

// Keyed by `win.matchMedia` function identity so iframes and test mocks stay isolated.
const mediaStoresByFn = new WeakMap<
  typeof window.matchMedia,
  Map<string, MediaQuerySubscriptionEntry>
>()

function subscribeWindowMediaQuery(
  win: Window,
  query: string,
  listener: () => void,
): { readonly mql: MediaQueryList; readonly unsubscribe: () => void } | null {
  const matchMediaFn = win.matchMedia
  if (typeof matchMediaFn !== "function") {
    return null
  }

  let store = mediaStoresByFn.get(matchMediaFn)
  if (store === undefined) {
    store = new Map()
    mediaStoresByFn.set(matchMediaFn, store)
  }

  let entry = store.get(query)
  if (entry === undefined) {
    const mql = matchMediaFn.call(win, query)
    const listeners = new Set<() => void>()
    const handleChange = () => {
      for (const cb of [...listeners]) {
        if (listeners.has(cb)) {
          cb()
        }
      }
    }
    mql.addEventListener("change", handleChange)
    runtimeMetrics.activeMatchMediaListeners += 1
    entry = { mql, listeners, handleChange }
    store.set(query, entry)
  }

  entry.listeners.add(listener)
  const activeStore = store
  const activeEntry = entry
  let disposed = false

  return {
    mql: activeEntry.mql,
    unsubscribe: () => {
      if (disposed) {
        return
      }
      disposed = true
      activeEntry.listeners.delete(listener)
      if (activeEntry.listeners.size === 0) {
        activeEntry.mql.removeEventListener("change", activeEntry.handleChange)
        runtimeMetrics.activeMatchMediaListeners = Math.max(
          0,
          runtimeMetrics.activeMatchMediaListeners - 1,
        )
        if (activeStore.get(query) === activeEntry) {
          activeStore.delete(query)
        }
      }
    },
  }
}

interface ActiveTier {
  readonly key: string
  readonly threshold: string
}

interface EvaluatedTier {
  readonly key: string
  readonly matches: boolean
}

function mergeBreakpointTable(
  baseTable: Readonly<Record<string, GridBreakpointClasses>>,
  overrideTable: Readonly<Record<string, GridBreakpointClasses>> | undefined,
): Readonly<Record<string, GridBreakpointClasses>> {
  if (overrideTable === undefined) {
    return baseTable
  }
  const overrideKeys = Object.keys(overrideTable)
  if (overrideKeys.length === 0) {
    return baseTable
  }
  const hasBaseKey = overrideKeys.some((key) => Object.hasOwn(baseTable, key))
  return hasBaseKey ? overrideTable : { ...baseTable, ...overrideTable }
}

function serializeOverrides(
  overrides: Readonly<Record<string, string>>,
): string {
  const keys = Object.keys(overrides)
  if (keys.length === 0) {
    return ""
  }
  keys.sort()
  return keys.map((k) => `${k}=${overrides[k]}`).join("\0")
}

function deserializeOverrides(
  serialized: string,
): Readonly<Record<string, string>> {
  if (serialized === "") {
    return EMPTY_OVERRIDES
  }
  const result: Record<string, string> = {}
  const pairs = serialized.split("\0")
  for (let i = 0; i < pairs.length; i += 1) {
    const pair = pairs[i]!
    const eqIndex = pair.indexOf("=")
    if (eqIndex > 0) {
      result[pair.slice(0, eqIndex)] = pair.slice(eqIndex + 1)
    }
  }
  return Object.freeze(result)
}

function serializeTableKeys(
  table: Readonly<Record<string, GridBreakpointClasses>>,
): string {
  return Object.keys(table).join(",")
}

interface ScopeContextValue {
  readonly viewport: Readonly<Record<string, string>>
  readonly container: Readonly<Record<string, string>>
  readonly viewportTable: Readonly<Record<string, GridBreakpointClasses>>
  readonly containerTable: Readonly<Record<string, GridBreakpointClasses>>
}

const DEFAULT_SCOPE_CONTEXT: ScopeContextValue = Object.freeze({
  viewport: EMPTY_OVERRIDES,
  container: EMPTY_OVERRIDES,
  viewportTable: GRID_BREAKPOINTS.viewport,
  containerTable: GRID_BREAKPOINTS.container,
})

const JsGridBreakpointScopeContext = createContext<ScopeContextValue>(
  DEFAULT_SCOPE_CONTEXT,
)

interface MergeModeResult {
  readonly overrides: Readonly<Record<string, string>>
  readonly warnings: readonly {
    readonly key: string
    readonly message: string
  }[]
}

function mergeModeOverrides(
  mode: GridResponsiveMode,
  parentOverrides: Readonly<Record<string, string>>,
  input: GridModeOverrideInput<string>,
  table: Readonly<Record<string, GridBreakpointClasses>>,
): MergeModeResult {
  if (input === undefined) {
    return { overrides: parentOverrides, warnings: [] }
  }
  if (input === null) {
    return { overrides: EMPTY_OVERRIDES, warnings: [] }
  }

  const next: Record<string, string> = { ...parentOverrides }
  const warnings: { readonly key: string; readonly message: string }[] = []
  const map: GridBreakpointOverrideMap<string> = input

  for (const key of Object.keys(map)) {
    const rawValue = map[key]
    if (rawValue === undefined) {
      continue
    }
    if (!Object.hasOwn(table, key)) {
      warnings.push({
        key: `unknown:${mode}:${key}`,
        message: `Unknown ${mode} breakpoint "${key}" is not registered in the active breakpoint table; ignoring it.`,
      })
      continue
    }
    if (rawValue === null) {
      delete next[key]
      continue
    }
    const normalized = normalizeCssLength(rawValue)
    if (normalized === null) {
      warnings.push({
        key: `invalid:${mode}:${key}:${String(rawValue)}`,
        message: `Invalid ${mode} breakpoint length "${String(rawValue)}" for "${key}"; expected a non-negative CSS length in px, rem, or em. Falling back to inherited/host threshold.`,
      })
      continue
    }
    next[key] = normalized
  }

  return {
    overrides: Object.keys(next).length === 0 ? EMPTY_OVERRIDES : next,
    warnings,
  }
}

const DECLARATION_PREFIXES: ReadonlyArray<{
  readonly prop: string
  readonly varPrefix: string
  readonly mode: GridResponsiveMode | "both"
}> = [
  { prop: "--_grid-cols", varPrefix: "--_gc-", mode: "both" },
  { prop: "--_grid-rows", varPrefix: "--_gr-", mode: "both" },
  { prop: "--_c-start-vp", varPrefix: "--_cs-", mode: "viewport" },
  { prop: "--_c-start-cq", varPrefix: "--_cs-", mode: "container" },
  { prop: "--_c-span-vp", varPrefix: "--_cp-", mode: "viewport" },
  { prop: "--_c-span-cq", varPrefix: "--_cp-", mode: "container" },
  { prop: "--_r-start-vp", varPrefix: "--_rs-", mode: "viewport" },
  { prop: "--_r-start-cq", varPrefix: "--_rs-", mode: "container" },
  { prop: "--_r-span-vp", varPrefix: "--_rp-", mode: "viewport" },
  { prop: "--_r-span-cq", varPrefix: "--_rp-", mode: "container" },
  { prop: "--_sq-a-vp", varPrefix: "--_sqa-vp-", mode: "viewport" },
  { prop: "--_sq-a-cq", varPrefix: "--_sqa-cq-", mode: "container" },
  { prop: "--_cut-v", varPrefix: "--_cv-", mode: "both" },
  { prop: "--_cut-h", varPrefix: "--_ch-", mode: "both" },
  { prop: "--_mxc-vp", varPrefix: "--_mxc-v-", mode: "viewport" },
  { prop: "--_mxc-cq", varPrefix: "--_mxc-c-", mode: "container" },
  { prop: "--_myc-vp", varPrefix: "--_myc-v-", mode: "viewport" },
  { prop: "--_myc-cq", varPrefix: "--_myc-c-", mode: "container" },
  { prop: "--_mxk-vp", varPrefix: "--_mxk-v-", mode: "viewport" },
  { prop: "--_mxk-cq", varPrefix: "--_mxk-c-", mode: "container" },
  { prop: "--_myk-vp", varPrefix: "--_myk-v-", mode: "viewport" },
  { prop: "--_myk-cq", varPrefix: "--_myk-c-", mode: "container" },
]

function extractConditionMinWidth(condition: string): string | null {
  if (MAX_WIDTH_GUARD_RE.test(condition)) {
    return null
  }
  const match = MIN_WIDTH_CONDITION_RE.exec(condition)
  if (match === null || match[1] === undefined) {
    return null
  }
  return normalizeCssLength(match[1])
}

function isScopeRule(rule: CSSRule): boolean {
  const ctorName = rule.constructor?.name
  return ctorName === "CSSScopeRule" || ("start" in rule && "end" in rule)
}

function getContainerCondition(rule: CSSRule): {
  readonly isGridSpace: boolean
  readonly queryText: string
} | null {
  const ctorName = rule.constructor?.name
  const hasContainerName = "containerName" in rule
  if (!hasContainerName && ctorName !== "CSSContainerRule") {
    return null
  }
  const nameVal = hasContainerName
    ? (rule as { readonly containerName?: unknown }).containerName
    : undefined
  const queryVal =
    "containerQuery" in rule
      ? (rule as { readonly containerQuery?: unknown }).containerQuery
      : undefined
  const conditionVal =
    "conditionText" in rule
      ? (rule as { readonly conditionText?: unknown }).conditionText
      : undefined

  const name = typeof nameVal === "string" ? nameVal.trim() : ""
  const condition = typeof conditionVal === "string" ? conditionVal : ""
  const query = typeof queryVal === "string" ? queryVal : condition
  const isGridSpace =
    name === "grid-space" || GRID_SPACE_CONTAINER_RE.test(condition)
  return { isGridSpace, queryText: query }
}

function getMediaCondition(rule: CSSRule): string | null {
  if (!("media" in rule) || "containerName" in rule) {
    return null
  }
  if ("conditionText" in rule) {
    const cond = (rule as { readonly conditionText?: unknown }).conditionText
    if (typeof cond === "string" && cond.length > 0) {
      return cond
    }
  }
  const media = (rule as { readonly media?: { readonly mediaText?: unknown } })
    .media
  return typeof media?.mediaText === "string" ? media.mediaText : null
}

function extractTierFromStyleRule(
  style: CSSStyleDeclaration,
  mode: GridResponsiveMode,
): string | null {
  for (let i = 0; i < DECLARATION_PREFIXES.length; i += 1) {
    const entry = DECLARATION_PREFIXES[i]!
    if (entry.mode !== "both" && entry.mode !== mode) {
      continue
    }
    const rawVal = style.getPropertyValue(entry.prop).trim()
    if (!rawVal) {
      continue
    }
    const varMatch = VAR_REF_RE.exec(rawVal)
    if (varMatch === null || varMatch[1] === undefined) {
      continue
    }
    const varName = varMatch[1]
    if (varName.startsWith(entry.varPrefix)) {
      const tier = varName.slice(entry.varPrefix.length)
      if (tier.length > 0 && tier !== "base") {
        return tier
      }
    }
  }
  return null
}

function walkCssRulesForMode(
  rules: CSSRuleList,
  mode: GridResponsiveMode,
  activeQueryLength: string | null,
  discovered: Map<string, string>,
): void {
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i]
    if (rule === undefined || isScopeRule(rule)) {
      continue
    }

    if ("style" in rule && activeQueryLength !== null) {
      const styleRule = rule as CSSStyleRule
      const tier = extractTierFromStyleRule(styleRule.style, mode)
      if (tier !== null) {
        discovered.set(tier, activeQueryLength)
      }
    }

    if (!("cssRules" in rule)) {
      continue
    }

    const grouping = rule as CSSGroupingRule
    if (grouping.cssRules.length === 0) {
      continue
    }
    const containerInfo = getContainerCondition(rule)
    if (containerInfo !== null) {
      if (mode === "container" && containerInfo.isGridSpace) {
        const length = extractConditionMinWidth(containerInfo.queryText)
        if (length !== null) {
          walkCssRulesForMode(grouping.cssRules, mode, length, discovered)
        }
      }
      continue
    }

    const mediaCondition = getMediaCondition(rule)
    if (mediaCondition !== null) {
      if (mode === "viewport") {
        const length = extractConditionMinWidth(mediaCondition)
        if (length !== null) {
          walkCssRulesForMode(grouping.cssRules, mode, length, discovered)
        }
      }
      continue
    }

    walkCssRulesForMode(grouping.cssRules, mode, activeQueryLength, discovered)
  }
}

/**
 * Discovers host-compiled `@theme` thresholds from same-origin `doc.styleSheets`
 * via declaration-value inspection (never descending into `@scope`), falling
 * back to `:root` custom properties and Tailwind v4 static defaults when CSSOM
 * is unavailable (cross-origin stylesheets or jsdom).
 */
function discoverHostThresholds(
  doc: Document,
  win: Window,
  mode: GridResponsiveMode,
  table: Readonly<Record<string, GridBreakpointClasses>>,
): {
  readonly thresholds: ReadonlyMap<string, string>
  readonly discoveredFromCssom: boolean
} {
  const discovered = new Map<string, string>()

  const sheets = doc.styleSheets
  if (sheets) {
    for (let i = 0; i < sheets.length; i += 1) {
      const sheet = sheets[i]
      if (sheet === undefined) {
        continue
      }
      let rules: CSSRuleList
      try {
        rules = sheet.cssRules
      } catch {
        // Cross-origin stylesheet throws SecurityError; fall back gracefully.
        continue
      }
      walkCssRulesForMode(rules, mode, null, discovered)
    }
  }

  const discoveredFromCssom = discovered.size > 0
  const thresholds = new Map<string, string>()
  const rootStyle = win.getComputedStyle(doc.documentElement)
  const tokenPrefix = mode === "viewport" ? "--breakpoint-" : "--container-"
  const defaults =
    mode === "viewport"
      ? DEFAULT_VIEWPORT_THRESHOLDS
      : DEFAULT_CONTAINER_THRESHOLDS
  const builtinTable: Readonly<Record<string, GridBreakpointClasses>> =
    GRID_BREAKPOINTS[mode]

  for (const key of Object.keys(table)) {
    const cssomVal = discovered.get(key)
    if (cssomVal !== undefined) {
      thresholds.set(key, cssomVal)
      continue
    }

    const rootVal = normalizeCssLength(
      rootStyle.getPropertyValue(`${tokenPrefix}${key}`),
    )

    if (discoveredFromCssom) {
      // Host compiled Grid rules for this mode. Missing built-in keys were
      // deleted via `@theme { --breakpoint-<k>: initial }` and must stay
      // deleted. Custom keys not in built-in GRID_BREAKPOINTS may still be
      // provided via `:root` custom properties.
      if (!Object.hasOwn(builtinTable, key) && rootVal !== null) {
        thresholds.set(key, rootVal)
      }
      continue
    }

    if (rootVal !== null) {
      thresholds.set(key, rootVal)
      continue
    }

    const fallback = Object.hasOwn(defaults, key) ? defaults[key] : undefined
    if (fallback !== undefined) {
      thresholds.set(key, fallback)
    }
  }

  return { thresholds, discoveredFromCssom }
}

function resolveActiveTiers(
  doc: Document,
  win: Window,
  mode: GridResponsiveMode,
  table: Readonly<Record<string, GridBreakpointClasses>>,
  overrides: Readonly<Record<string, string>>,
  warnedSet: Set<string>,
): readonly ActiveTier[] {
  const { thresholds, discoveredFromCssom } = discoverHostThresholds(
    doc,
    win,
    mode,
    table,
  )
  const tiers: ActiveTier[] = []

  for (const key of Object.keys(table)) {
    const hostVal = thresholds.get(key)
    const hasOverride = Object.hasOwn(overrides, key)

    if (discoveredFromCssom && hostVal === undefined) {
      if (hasOverride) {
        warnDev(
          warnedSet,
          `deleted:${mode}:${key}`,
          `Breakpoint "${key}" was deleted in the host ${mode} theme; keeping it deleted and ignoring the override.`,
        )
      }
      continue
    }

    const effective = hasOverride ? overrides[key] : hostVal
    if (effective !== undefined) {
      tiers.push({ key, threshold: effective })
    }
  }

  // Warn on non-ascending thresholds while strictly preserving static table order.
  if (isDevEnvironment() && tiers.length > 1) {
    const rootFs = Number.parseFloat(
      win.getComputedStyle(doc.documentElement).fontSize,
    )
    const compareRootPx =
      mode === "viewport"
        ? UA_INITIAL_FONT_PX
        : Number.isFinite(rootFs) && rootFs > 0
          ? rootFs
          : UA_INITIAL_FONT_PX
    let prevKey: string | null = null
    let prevThreshold = ""
    let prevPx = Number.NEGATIVE_INFINITY
    for (let i = 0; i < tiers.length; i += 1) {
      const tier = tiers[i]!
      const px = parseCssLengthToPx(
        tier.threshold,
        compareRootPx,
        compareRootPx,
      )
      if (px === null) {
        continue
      }
      if (prevKey !== null && px <= prevPx) {
        warnDev(
          warnedSet,
          `order:${mode}:${prevKey}=${prevThreshold}>=${tier.key}=${tier.threshold}`,
          `Detected non-ascending ${mode} breakpoint thresholds ("${prevKey}": ${prevThreshold} >= "${tier.key}": ${tier.threshold}). Preserving static key cascade order so Grid delta compression stays consistent.`,
        )
      }
      prevKey = tier.key
      prevThreshold = tier.threshold
      prevPx = px
    }
  }

  return tiers
}

class InlineStyleBackupStore {
  private readonly savedOriginals = new WeakMap<
    HTMLElement,
    Map<string, string>
  >()
  private readonly savedPriorities = new WeakMap<
    HTMLElement,
    Map<string, string>
  >()
  private readonly lastWritten = new WeakMap<HTMLElement, Map<string, string>>()
  private readonly propModes = new WeakMap<
    HTMLElement,
    Map<string, GridResponsiveMode>
  >()
  private readonly lastAppliedCssText = new WeakMap<HTMLElement, string>()
  private readonly managedElements = new Set<HTMLElement>()

  private recordCssText(el: HTMLElement): void {
    this.lastAppliedCssText.set(el, el.getAttribute("style") ?? "")
  }

  isSelfStyleMutation(el: HTMLElement): boolean {
    const recorded = this.lastAppliedCssText.get(el)
    if (recorded === undefined) {
      return false
    }
    return (el.getAttribute("style") ?? "") === recorded
  }

  apply(
    el: HTMLElement,
    prop: string,
    nextValue: string,
    mode: GridResponsiveMode,
  ): void {
    let originals = this.savedOriginals.get(el)
    let priorities = this.savedPriorities.get(el)
    let written = this.lastWritten.get(el)
    let modes = this.propModes.get(el)

    const currentValue = el.style.getPropertyValue(prop)
    const currentPriority = el.style.getPropertyPriority(prop)

    if (originals === undefined) {
      originals = new Map()
      priorities = new Map()
      written = new Map()
      modes = new Map()
      this.savedOriginals.set(el, originals)
      this.savedPriorities.set(el, priorities)
      this.lastWritten.set(el, written)
      this.propModes.set(el, modes)
      this.managedElements.add(el)
    }

    if (!originals.has(prop)) {
      originals.set(prop, currentValue)
      priorities!.set(prop, currentPriority)
    } else {
      const prevWritten = written!.get(prop)
      if (prevWritten !== undefined && currentValue !== prevWritten) {
        // React or external code updated this inline property; keep its new baseline.
        originals.set(prop, currentValue)
        priorities!.set(prop, currentPriority)
      }
    }

    modes!.set(prop, mode)

    if (currentValue.trim() === nextValue.trim() && currentPriority === "") {
      written!.set(prop, currentValue)
      this.recordCssText(el)
      return
    }

    el.style.setProperty(prop, nextValue)
    runtimeMetrics.domPropertyWrites += 1
    written!.set(prop, el.style.getPropertyValue(prop))
    this.recordCssText(el)
  }

  restoreProperty(el: HTMLElement, prop: string): void {
    const originals = this.savedOriginals.get(el)
    if (originals === undefined || !originals.has(prop)) {
      return
    }
    const priorities = this.savedPriorities.get(el)
    const written = this.lastWritten.get(el)
    const modes = this.propModes.get(el)

    const originalValue = originals.get(prop)!
    const originalPriority = priorities?.get(prop) ?? ""
    const prevWritten = written?.get(prop)
    const currentValue = el.style.getPropertyValue(prop)

    // Only restore if the element still holds the value we wrote; never clobber
    // a newer static inline property committed by React.
    if (prevWritten !== undefined && currentValue === prevWritten) {
      if (originalValue === "") {
        el.style.removeProperty(prop)
      } else {
        el.style.setProperty(prop, originalValue, originalPriority)
      }
      runtimeMetrics.domPropertyWrites += 1
      this.recordCssText(el)
    }

    originals.delete(prop)
    priorities?.delete(prop)
    written?.delete(prop)
    modes?.delete(prop)

    if (originals.size === 0) {
      this.savedOriginals.delete(el)
      this.savedPriorities.delete(el)
      this.lastWritten.delete(el)
      this.propModes.delete(el)
      this.lastAppliedCssText.delete(el)
      this.managedElements.delete(el)
    }
  }

  restoreElement(el: HTMLElement, mode?: GridResponsiveMode): void {
    const originals = this.savedOriginals.get(el)
    if (originals === undefined) {
      return
    }
    const modes = this.propModes.get(el)
    for (const prop of [...originals.keys()]) {
      if (mode === undefined || modes?.get(prop) === mode) {
        this.restoreProperty(el, prop)
      }
    }
  }

  restoreMode(mode: GridResponsiveMode): void {
    for (const el of [...this.managedElements]) {
      this.restoreElement(el, mode)
    }
  }

  restoreUntouched(
    visited: ReadonlySet<HTMLElement>,
    mode: GridResponsiveMode,
  ): void {
    for (const el of [...this.managedElements]) {
      if (!el.isConnected || !visited.has(el)) {
        this.restoreElement(el, mode)
      }
    }
  }

  restoreAll(): void {
    for (const el of [...this.managedElements]) {
      this.restoreElement(el)
    }
  }
}

function hasStyleVar(style: CSSStyleDeclaration, prop: string): boolean {
  return style.getPropertyValue(prop).trim() !== ""
}

function hasAnyTierVar(
  style: CSSStyleDeclaration,
  prefix: string,
  registeredKeys: readonly string[],
): boolean {
  for (let i = 0; i < registeredKeys.length; i += 1) {
    if (hasStyleVar(style, `${prefix}${registeredKeys[i]!}`)) {
      return true
    }
  }
  return false
}

function selectWinningTier(
  style: CSSStyleDeclaration,
  evaluatedTiers: readonly EvaluatedTier[],
  hasTierDecl: (style: CSSStyleDeclaration, tierKey: string) => boolean,
): string | null {
  let winner: string | null = null
  for (let i = 0; i < evaluatedTiers.length; i += 1) {
    const tier = evaluatedTiers[i]!
    if (tier.matches && hasTierDecl(style, tier.key)) {
      winner = tier.key
    }
  }
  return winner
}

function isOwnedByScope(node: Element, wrapperEl: HTMLElement): boolean {
  if (node === wrapperEl) {
    return false
  }
  return node.closest(SCOPE_SELECTOR) === wrapperEl
}

function syncGridHostElement(
  gridEl: HTMLElement,
  mode: GridResponsiveMode,
  evaluatedTiers: readonly EvaluatedTier[],
  registeredKeys: readonly string[],
  store: InlineStyleBackupStore,
): void {
  const style = gridEl.style

  if (
    hasStyleVar(style, "--_gc-base") ||
    hasAnyTierVar(style, "--_gc-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_gc-${k}`),
    )
    store.apply(
      gridEl,
      "--_grid-cols",
      winner !== null ? `var(--_gc-${winner})` : "var(--_gc-base, 1)",
      mode,
    )
  } else {
    store.restoreProperty(gridEl, "--_grid-cols")
  }

  if (
    hasStyleVar(style, "--_gr-base") ||
    hasAnyTierVar(style, "--_gr-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_gr-${k}`),
    )
    store.apply(
      gridEl,
      "--_grid-rows",
      winner !== null ? `var(--_gr-${winner})` : "var(--_gr-base)",
      mode,
    )
  } else {
    store.restoreProperty(gridEl, "--_grid-rows")
  }
}

function syncGridCellElement(
  cellEl: HTMLElement,
  mode: GridResponsiveMode,
  evaluatedTiers: readonly EvaluatedTier[],
  registeredKeys: readonly string[],
  store: InlineStyleBackupStore,
): void {
  const style = cellEl.style
  const suffix = mode === "viewport" ? "vp" : "cq"

  if (
    hasStyleVar(style, "--_cs-base") ||
    hasAnyTierVar(style, "--_cs-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_cs-${k}`),
    )
    store.apply(
      cellEl,
      `--_c-start-${suffix}`,
      winner !== null ? `var(--_cs-${winner})` : "var(--_cs-base, auto)",
      mode,
    )
    store.apply(
      cellEl,
      `--_c-start-num-${suffix}`,
      winner !== null ? `var(--_csn-${winner})` : "var(--_csn-base, 1)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, `--_c-start-${suffix}`)
    store.restoreProperty(cellEl, `--_c-start-num-${suffix}`)
  }

  if (
    hasStyleVar(style, "--_rs-base") ||
    hasAnyTierVar(style, "--_rs-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_rs-${k}`),
    )
    store.apply(
      cellEl,
      `--_r-start-${suffix}`,
      winner !== null ? `var(--_rs-${winner})` : "var(--_rs-base, auto)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, `--_r-start-${suffix}`)
  }

  if (
    hasStyleVar(style, "--_cp-base") ||
    hasAnyTierVar(style, "--_cp-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_cp-${k}`),
    )
    store.apply(
      cellEl,
      `--_c-span-${suffix}`,
      winner !== null ? `var(--_cp-${winner})` : "var(--_cp-base, 1)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, `--_c-span-${suffix}`)
  }

  if (
    hasStyleVar(style, "--_rp-base") ||
    hasAnyTierVar(style, "--_rp-", registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `--_rp-${k}`),
    )
    store.apply(
      cellEl,
      `--_r-span-${suffix}`,
      winner !== null ? `var(--_rp-${winner})` : "var(--_rp-base, 1)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, `--_r-span-${suffix}`)
  }

  const sqPrefix = `--_sqa-${suffix}-`
  if (
    hasStyleVar(style, "--_sqa-base") ||
    hasAnyTierVar(style, sqPrefix, registeredKeys)
  ) {
    const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
      hasStyleVar(s, `${sqPrefix}${k}`),
    )
    store.apply(
      cellEl,
      `--_sq-a-${suffix}`,
      winner !== null ? `var(${sqPrefix}${winner})` : "var(--_sqa-base, 1)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, `--_sq-a-${suffix}`)
  }

  // Guide Clipping custom properties are shared across modes; only apply for
  // the owning Grid's active mode.
  if (
    cellEl.hasAttribute("data-solid") &&
    (hasStyleVar(style, "--_cv-base") ||
      hasStyleVar(style, "--_cvt-base") ||
      hasAnyTierVar(style, "--_cv-", registeredKeys) ||
      hasAnyTierVar(style, "--_cvt-", registeredKeys))
  ) {
    const winner = selectWinningTier(
      style,
      evaluatedTiers,
      (s, k) => hasStyleVar(s, `--_cv-${k}`) || hasStyleVar(s, `--_cvt-${k}`),
    )
    store.apply(
      cellEl,
      "--_cut-v",
      winner !== null ? `var(--_cv-${winner})` : "var(--_cv-base, none)",
      mode,
    )
    store.apply(
      cellEl,
      "--_cut-v-tier",
      winner !== null ? `var(--_cvt-${winner})` : "var(--_cvt-base)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, "--_cut-v")
    store.restoreProperty(cellEl, "--_cut-v-tier")
  }

  if (
    cellEl.hasAttribute("data-solid") &&
    (hasStyleVar(style, "--_ch-base") ||
      hasStyleVar(style, "--_cht-base") ||
      hasAnyTierVar(style, "--_ch-", registeredKeys) ||
      hasAnyTierVar(style, "--_cht-", registeredKeys))
  ) {
    const winner = selectWinningTier(
      style,
      evaluatedTiers,
      (s, k) => hasStyleVar(s, `--_ch-${k}`) || hasStyleVar(s, `--_cht-${k}`),
    )
    store.apply(
      cellEl,
      "--_cut-h",
      winner !== null ? `var(--_ch-${winner})` : "var(--_ch-base, none)",
      mode,
    )
    store.apply(
      cellEl,
      "--_cut-h-tier",
      winner !== null ? `var(--_cht-${winner})` : "var(--_cht-base)",
      mode,
    )
  } else {
    store.restoreProperty(cellEl, "--_cut-h")
    store.restoreProperty(cellEl, "--_cut-h-tier")
  }
}

function syncGridMarkOrProbeElement(
  el: HTMLElement,
  mode: GridResponsiveMode,
  evaluatedTiers: readonly EvaluatedTier[],
  registeredKeys: readonly string[],
  store: InlineStyleBackupStore,
): void {
  const style = el.style
  const tag = mode === "viewport" ? "v" : "c"
  const suffix = mode === "viewport" ? "vp" : "cq"

  const mxcPrefix = `--_mxc-${tag}-`
  const mxkPrefix = `--_mxk-${tag}-`
  if (
    hasAnyTierVar(style, mxcPrefix, registeredKeys) ||
    hasAnyTierVar(style, mxkPrefix, registeredKeys)
  ) {
    const winner = selectWinningTier(
      style,
      evaluatedTiers,
      (s, k) =>
        hasStyleVar(s, `${mxcPrefix}${k}`) ||
        hasStyleVar(s, `${mxkPrefix}${k}`),
    )
    store.apply(
      el,
      `--_mxc-${suffix}`,
      winner !== null ? `var(${mxcPrefix}${winner})` : "var(--_mxc-base, auto)",
      mode,
    )
    store.apply(
      el,
      `--_mxk-${suffix}`,
      winner !== null ? `var(${mxkPrefix}${winner})` : "var(--_mxk-base, 0)",
      mode,
    )
  } else {
    store.restoreProperty(el, `--_mxc-${suffix}`)
    store.restoreProperty(el, `--_mxk-${suffix}`)
  }

  const mycPrefix = `--_myc-${tag}-`
  const mykPrefix = `--_myk-${tag}-`
  if (
    hasAnyTierVar(style, mycPrefix, registeredKeys) ||
    hasAnyTierVar(style, mykPrefix, registeredKeys)
  ) {
    const winner = selectWinningTier(
      style,
      evaluatedTiers,
      (s, k) =>
        hasStyleVar(s, `${mycPrefix}${k}`) ||
        hasStyleVar(s, `${mykPrefix}${k}`),
    )
    store.apply(
      el,
      `--_myc-${suffix}`,
      winner !== null ? `var(${mycPrefix}${winner})` : "var(--_myc-base, auto)",
      mode,
    )
    store.apply(
      el,
      `--_myk-${suffix}`,
      winner !== null ? `var(${mykPrefix}${winner})` : "var(--_myk-base, 0)",
      mode,
    )
  } else {
    store.restoreProperty(el, `--_myc-${suffix}`)
    store.restoreProperty(el, `--_myk-${suffix}`)
  }
}

function syncMarkTierProbeElement(
  el: HTMLElement,
  mode: GridResponsiveMode,
  evaluatedTiers: readonly EvaluatedTier[],
  registeredKeys: readonly string[],
  store: InlineStyleBackupStore,
): void {
  const tierId = el.getAttribute("data-grid-mark-tiers") ?? ""
  const expectedPrefix = mode === "viewport" ? "viewport:" : "container:"
  if (!tierId.startsWith(expectedPrefix)) {
    return
  }

  const style = el.style
  const tag = mode === "viewport" ? "v" : "c"
  const suffix = mode === "viewport" ? "vp" : "cq"
  const mxkPrefix = `--_mxk-${tag}-`

  if (!hasAnyTierVar(style, mxkPrefix, registeredKeys)) {
    store.restoreProperty(el, `--_mxk-${suffix}`)
    return
  }

  const winner = selectWinningTier(style, evaluatedTiers, (s, k) =>
    hasStyleVar(s, `${mxkPrefix}${k}`),
  )
  // Critical Trap #1: reset [data-grid-mark-tiers] to `initial` (never
  // `var(--_mxk-base, 0)`) so `width: var(--_mxk-vp, 1px)` falls back to 1px
  // ("base") instead of 0px which permanently freezes GridIntersections.
  store.apply(
    el,
    `--_mxk-${suffix}`,
    winner !== null ? `var(${mxkPrefix}${winner})` : "initial",
    mode,
  )
}

function syncGridSubtree(
  gridEl: HTMLElement,
  wrapperEl: HTMLElement,
  mode: GridResponsiveMode,
  evaluatedTiers: readonly EvaluatedTier[],
  registeredKeys: readonly string[],
  store: InlineStyleBackupStore,
  visited: Set<HTMLElement>,
): void {
  visited.add(gridEl)
  syncGridHostElement(gridEl, mode, evaluatedTiers, registeredKeys, store)

  const children = gridEl.children
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (!(child instanceof HTMLElement) || !isOwnedByScope(child, wrapperEl)) {
      continue
    }
    const slot = child.getAttribute("data-slot")
    if (slot === "grid-cell") {
      visited.add(child)
      syncGridCellElement(child, mode, evaluatedTiers, registeredKeys, store)
    } else if (
      slot === "grid-mark" ||
      child.hasAttribute("data-grid-mark-probe")
    ) {
      visited.add(child)
      syncGridMarkOrProbeElement(
        child,
        mode,
        evaluatedTiers,
        registeredKeys,
        store,
      )
    }
  }

  const tierProbes = gridEl.querySelectorAll<HTMLElement>(
    "[data-grid-mark-tiers]",
  )
  for (let i = 0; i < tierProbes.length; i += 1) {
    const probe = tierProbes[i]!
    if (
      probe.closest('[data-slot="grid"]') === gridEl &&
      isOwnedByScope(probe, wrapperEl)
    ) {
      visited.add(probe)
      syncMarkTierProbeElement(
        probe,
        mode,
        evaluatedTiers,
        registeredKeys,
        store,
      )
    }
  }
}

function getContainerQueryRoot(gridEl: HTMLElement): HTMLElement {
  const parent = gridEl.parentElement
  if (
    parent instanceof HTMLElement &&
    parent.getAttribute("data-slot") === "grid-scope"
  ) {
    return parent
  }
  return gridEl
}

function readContentInlineSize(entry: ResizeObserverEntry): number | null {
  const box = entry.contentBoxSize
  if (box && box.length > 0 && box[0] !== undefined) {
    return box[0].inlineSize
  }
  if (entry.contentRect) {
    return entry.contentRect.width
  }
  return null
}

function measureContentInlineSizeSync(el: HTMLElement, win: Window): number {
  const cs = win.getComputedStyle(el)
  const padL = Number.parseFloat(cs.paddingLeft) || 0
  const padR = Number.parseFloat(cs.paddingRight) || 0
  if (el.clientWidth > 0) {
    return Math.max(0, el.clientWidth - padL - padR)
  }
  const rectWidth = el.getBoundingClientRect().width
  if (rectWidth > 0) {
    const borderL = Number.parseFloat(cs.borderLeftWidth) || 0
    const borderR = Number.parseFloat(cs.borderRightWidth) || 0
    return Math.max(0, rectWidth - borderL - borderR - padL - padR)
  }
  const styleWidth = Number.parseFloat(cs.width)
  if (Number.isFinite(styleWidth) && styleWidth > 0) {
    if (cs.boxSizing === "border-box") {
      const borderL = Number.parseFloat(cs.borderLeftWidth) || 0
      const borderR = Number.parseFloat(cs.borderRightWidth) || 0
      return Math.max(0, styleWidth - borderL - borderR - padL - padR)
    }
    return styleWidth
  }
  return 0
}

function collectOwnedGrids(
  wrapperEl: HTMLElement,
  mode: GridResponsiveMode,
): HTMLElement[] {
  const selector =
    mode === "viewport"
      ? '[data-slot="grid"][data-responsive="viewport"]'
      : '[data-slot="grid"]:not([data-responsive="viewport"])'
  const nodes = wrapperEl.querySelectorAll<HTMLElement>(selector)
  const result: HTMLElement[] = []
  for (let i = 0; i < nodes.length; i += 1) {
    const gridEl = nodes[i]!
    if (isOwnedByScope(gridEl, wrapperEl)) {
      result.push(gridEl)
    }
  }
  return result
}

const OBSERVED_MUTATION_ATTRIBUTES = [
  "style",
  "data-slot",
  "data-responsive",
  "data-solid",
  "data-grid-mark-tiers",
]

/**
 * Mechanism B prototype: pure-JS live breakpoint override scope using
 * `window.matchMedia` (viewport mode), `ResizeObserver` (container mode), and
 * `MutationObserver` (dynamic mount/update discovery) with zero `<style>` tags,
 * zero `adoptedStyleSheets`, and zero per-cell React subscriptions.
 */
export function JsGridBreakpointScope({
  viewport,
  container,
  breakpointTable,
  targetDocument,
  children,
  className,
  "data-testid": dataTestId,
}: GridBreakpointScopeProps): ReactElement {
  const parent = useContext(JsGridBreakpointScopeContext)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const backupStoreRef = useRef<InlineStyleBackupStore | null>(null)
  const warnedRef = useRef<Set<string> | null>(null)

  const mergedViewportTable = useMemo(
    () => mergeBreakpointTable(parent.viewportTable, breakpointTable?.viewport),
    [parent.viewportTable, breakpointTable?.viewport],
  )
  const mergedContainerTable = useMemo(
    () =>
      mergeBreakpointTable(parent.containerTable, breakpointTable?.container),
    [parent.containerTable, breakpointTable?.container],
  )

  const viewportMerge = mergeModeOverrides(
    "viewport",
    parent.viewport,
    viewport,
    mergedViewportTable,
  )
  const containerMerge = mergeModeOverrides(
    "container",
    parent.container,
    container,
    mergedContainerTable,
  )

  const viewportSig = serializeOverrides(viewportMerge.overrides)
  const containerSig = serializeOverrides(containerMerge.overrides)
  const viewportTableSig = serializeTableKeys(mergedViewportTable)
  const containerTableSig = serializeTableKeys(mergedContainerTable)
  const warningSig = [...viewportMerge.warnings, ...containerMerge.warnings]
    .map((w) => w.key)
    .join("|")

  const latestRef = useRef({
    viewportOverrides: viewportMerge.overrides,
    containerOverrides: containerMerge.overrides,
    viewportTable: mergedViewportTable,
    containerTable: mergedContainerTable,
    warnings: [...viewportMerge.warnings, ...containerMerge.warnings],
  })
  latestRef.current = {
    viewportOverrides: viewportMerge.overrides,
    containerOverrides: containerMerge.overrides,
    viewportTable: mergedViewportTable,
    containerTable: mergedContainerTable,
    warnings: [...viewportMerge.warnings, ...containerMerge.warnings],
  }

  const stableViewportOverrides = useMemo(
    () => deserializeOverrides(viewportSig),
    [viewportSig],
  )
  const stableContainerOverrides = useMemo(
    () => deserializeOverrides(containerSig),
    [containerSig],
  )

  const contextValue = useMemo<ScopeContextValue>(
    () => ({
      viewport: stableViewportOverrides,
      container: stableContainerOverrides,
      viewportTable: mergedViewportTable,
      containerTable: mergedContainerTable,
    }),
    [
      stableViewportOverrides,
      stableContainerOverrides,
      mergedViewportTable,
      mergedContainerTable,
    ],
  )

  // Always restore all managed inline properties on unmount.
  useIsomorphicLayoutEffect(() => {
    const store = (backupStoreRef.current ??= new InlineStyleBackupStore())
    return () => {
      store.restoreAll()
    }
  }, [])

  // Emit validation dev warnings when invalid/unknown keys change.
  useIsomorphicLayoutEffect(() => {
    if (!warningSig) {
      return
    }
    const warned = (warnedRef.current ??= new Set<string>())
    for (const warning of latestRef.current.warnings) {
      warnDev(warned, warning.key, warning.message)
    }
  }, [warningSig])

  useIsomorphicLayoutEffect(() => {
    const wrapperEl = wrapperRef.current
    const store = (backupStoreRef.current ??= new InlineStyleBackupStore())
    const warned = (warnedRef.current ??= new Set<string>())

    if (wrapperEl === null || targetDocument === null) {
      store.restoreAll()
      return
    }

    const doc = targetDocument ?? wrapperEl.ownerDocument
    const win =
      doc.defaultView ?? (typeof window !== "undefined" ? window : null)
    if (win === null) {
      store.restoreAll()
      return
    }

    const {
      viewportOverrides,
      containerOverrides,
      viewportTable,
      containerTable,
    } = latestRef.current

    const hasViewportOverrides = viewportSig.length > 0
    const hasContainerOverrides = containerSig.length > 0

    if (!hasViewportOverrides) {
      store.restoreMode("viewport")
    }
    if (!hasContainerOverrides) {
      store.restoreMode("container")
    }
    if (!hasViewportOverrides && !hasContainerOverrides) {
      return
    }

    const viewportKeys = Object.keys(viewportTable)
    const containerKeys = Object.keys(containerTable)
    const cleanups: Array<() => void> = []

    // --- Viewport mode (`window.matchMedia`) ---
    const viewportSubscriptions: Array<{
      readonly key: string
      readonly mql: MediaQueryList
    }> = []

    const syncViewport = (): void => {
      if (!hasViewportOverrides) {
        return
      }
      const evaluated: EvaluatedTier[] = viewportSubscriptions.map((sub) => ({
        key: sub.key,
        matches: sub.mql.matches,
      }))
      const visited = new Set<HTMLElement>()
      const grids = collectOwnedGrids(wrapperEl, "viewport")
      for (let i = 0; i < grids.length; i += 1) {
        syncGridSubtree(
          grids[i]!,
          wrapperEl,
          "viewport",
          evaluated,
          viewportKeys,
          store,
          visited,
        )
      }
      store.restoreUntouched(visited, "viewport")
    }

    if (hasViewportOverrides) {
      const activeViewportTiers = resolveActiveTiers(
        doc,
        win,
        "viewport",
        viewportTable,
        viewportOverrides,
        warned,
      )
      for (let i = 0; i < activeViewportTiers.length; i += 1) {
        const tier = activeViewportTiers[i]!
        const query = `(width >= ${tier.threshold})`
        const sub = subscribeWindowMediaQuery(win, query, syncViewport)
        if (sub !== null) {
          viewportSubscriptions.push({ key: tier.key, mql: sub.mql })
          cleanups.push(sub.unsubscribe)
        }
      }
    }

    // --- Container mode (`ResizeObserver`) ---
    const activeContainerTiers = hasContainerOverrides
      ? resolveActiveTiers(
          doc,
          win,
          "container",
          containerTable,
          containerOverrides,
          warned,
        )
      : []

    const observedRoots = new Set<HTMLElement>()
    const measuredWidths = new Map<HTMLElement, number>()
    const rootToGrids = new Map<HTMLElement, HTMLElement[]>()
    let resizeObserver: ResizeObserver | null = null

    const evaluateContainerTiersForRoot = (
      queryRoot: HTMLElement,
      inlineSize: number,
    ): EvaluatedTier[] => {
      // Note: `ResizeObserver` does not re-fire on live `html { font-size }`
      // mutations when a container has a fixed `px` width; this reads the
      // current root/element font sizes whenever sync or resize runs.
      const rootFs = Number.parseFloat(
        win.getComputedStyle(doc.documentElement).fontSize,
      )
      const rootFontPx =
        Number.isFinite(rootFs) && rootFs > 0 ? rootFs : UA_INITIAL_FONT_PX
      const elFs = Number.parseFloat(win.getComputedStyle(queryRoot).fontSize)
      const elementFontPx =
        Number.isFinite(elFs) && elFs > 0 ? elFs : rootFontPx

      return activeContainerTiers.map((tier) => {
        const px = parseCssLengthToPx(tier.threshold, rootFontPx, elementFontPx)
        return {
          key: tier.key,
          matches: px !== null && inlineSize >= px,
        }
      })
    }

    const syncContainer = (): void => {
      if (!hasContainerOverrides) {
        return
      }
      const grids = collectOwnedGrids(wrapperEl, "container")
      const nextRoots = new Set<HTMLElement>()
      rootToGrids.clear()

      for (let i = 0; i < grids.length; i += 1) {
        const gridEl = grids[i]!
        const queryRoot = getContainerQueryRoot(gridEl)
        nextRoots.add(queryRoot)
        let list = rootToGrids.get(queryRoot)
        if (list === undefined) {
          list = []
          rootToGrids.set(queryRoot, list)
        }
        list.push(gridEl)
      }

      if (resizeObserver !== null) {
        for (const prevRoot of [...observedRoots]) {
          if (!nextRoots.has(prevRoot)) {
            resizeObserver.unobserve(prevRoot)
            observedRoots.delete(prevRoot)
            measuredWidths.delete(prevRoot)
          }
        }
        for (const root of nextRoots) {
          if (!observedRoots.has(root)) {
            resizeObserver.observe(root)
            observedRoots.add(root)
          }
        }
      }

      const visited = new Set<HTMLElement>()
      for (const [queryRoot, ownedGrids] of rootToGrids) {
        const inlineSize =
          measuredWidths.get(queryRoot) ??
          measureContentInlineSizeSync(queryRoot, win)
        const evaluated = evaluateContainerTiersForRoot(queryRoot, inlineSize)
        for (let i = 0; i < ownedGrids.length; i += 1) {
          syncGridSubtree(
            ownedGrids[i]!,
            wrapperEl,
            "container",
            evaluated,
            containerKeys,
            store,
            visited,
          )
        }
      }
      store.restoreUntouched(visited, "container")
    }

    if (hasContainerOverrides && typeof win.ResizeObserver === "function") {
      resizeObserver = new win.ResizeObserver((entries) => {
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i]!
          const target = entry.target
          if (!(target instanceof HTMLElement)) {
            continue
          }
          const inlineSize = readContentInlineSize(entry)
          if (inlineSize === null) {
            continue
          }
          measuredWidths.set(target, inlineSize)
          const ownedGrids = rootToGrids.get(target)
          if (ownedGrids === undefined || ownedGrids.length === 0) {
            continue
          }
          const evaluated = evaluateContainerTiersForRoot(target, inlineSize)
          const visited = new Set<HTMLElement>()
          for (let j = 0; j < ownedGrids.length; j += 1) {
            const gridEl = ownedGrids[j]!
            if (gridEl.isConnected && isOwnedByScope(gridEl, wrapperEl)) {
              syncGridSubtree(
                gridEl,
                wrapperEl,
                "container",
                evaluated,
                containerKeys,
                store,
                visited,
              )
            }
          }
        }
      })
      runtimeMetrics.activeResizeObservers += 1
      cleanups.push(() => {
        resizeObserver?.disconnect()
        resizeObserver = null
        observedRoots.clear()
        measuredWidths.clear()
        rootToGrids.clear()
        runtimeMetrics.activeResizeObservers = Math.max(
          0,
          runtimeMetrics.activeResizeObservers - 1,
        )
      })
    }

    // Initial synchronous application before paint.
    syncViewport()
    syncContainer()

    // --- MutationObserver to catch newly mounted or updated Grids/Cells/Marks/Probes ---
    if (typeof win.MutationObserver === "function") {
      const mutationObserver = new win.MutationObserver((records) => {
        let relevant = false
        for (let i = 0; i < records.length; i += 1) {
          const record = records[i]!
          if (record.type === "childList") {
            const target = record.target
            if (
              target === wrapperEl ||
              (target instanceof Element && isOwnedByScope(target, wrapperEl))
            ) {
              relevant = true
              break
            }
            continue
          }
          if (record.type === "attributes") {
            const target = record.target
            if (
              !(target instanceof HTMLElement) ||
              !isOwnedByScope(target, wrapperEl)
            ) {
              continue
            }
            if (
              record.attributeName === "style" &&
              store.isSelfStyleMutation(target)
            ) {
              continue
            }
            relevant = true
            break
          }
        }
        if (!relevant) {
          return
        }
        syncViewport()
        syncContainer()
      })

      mutationObserver.observe(wrapperEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: OBSERVED_MUTATION_ATTRIBUTES,
      })
      runtimeMetrics.activeMutationObservers += 1

      cleanups.push(() => {
        mutationObserver.disconnect()
        runtimeMetrics.activeMutationObservers = Math.max(
          0,
          runtimeMetrics.activeMutationObservers - 1,
        )
      })
    }

    return () => {
      for (let i = cleanups.length - 1; i >= 0; i -= 1) {
        cleanups[i]!()
      }
    }
  }, [
    viewportSig,
    containerSig,
    viewportTableSig,
    containerTableSig,
    targetDocument,
  ])

  return createElement(
    JsGridBreakpointScopeContext.Provider,
    { value: contextValue },
    createElement(
      "div",
      {
        ref: wrapperRef,
        [SCOPE_ATTR]: "",
        ...(className !== undefined ? { className } : {}),
        ...(dataTestId !== undefined ? { "data-testid": dataTestId } : {}),
        style: WRAPPER_STYLE,
      },
      children,
    ),
  )
}
