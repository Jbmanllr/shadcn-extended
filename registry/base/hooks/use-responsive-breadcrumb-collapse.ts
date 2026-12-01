"use client"

import { use, useCallback, useMemo, useSyncExternalStore } from "react"

import { ResponsiveConfigContext } from "@/components/ui/responsive-provider"
import {
  getMediaQuerySnapshot,
  subscribeMediaQuery,
} from "@/lib/media-query-store"
import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"

export type BreadcrumbCollapseRule =
  | number
  | {
      /** Collapse when `items.length > maxItems`; `Infinity` disables collapsing at this Breakpoint. */
      readonly maxItems: number
      /** Head segments kept before ellipsis (default: `maxItems <= 1 ? 0 : 1`). */
      readonly itemsBeforeCollapse?: number | undefined
      /** Tail segments kept after ellipsis (default: `Math.max(1, maxItems - itemsBeforeCollapse)`). */
      readonly itemsAfterCollapse?: number | undefined
    }

export interface ResolvedBreadcrumbCollapseRule {
  readonly maxItems: number
  readonly itemsBeforeCollapse: number
  readonly itemsAfterCollapse: number
}

export type ResponsiveBreadcrumbCollapseInput<
  TBreakpoint extends string = Breakpoint,
> =
  BreadcrumbCollapseRule | Partial<Record<TBreakpoint, BreadcrumbCollapseRule>>

export interface CompiledBreadcrumbCollapseTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
> {
  readonly table: Readonly<
    Record<
      "base" | Extract<keyof TBreakpoints, string>,
      ResolvedBreadcrumbCollapseRule
    >
  >
  readonly transitions: readonly Extract<keyof TBreakpoints, string>[]
  readonly minMaxItems: number
}

export interface CollapsedBreadcrumbResult<T> {
  readonly head: readonly T[]
  readonly collapsed: readonly T[]
  readonly tail: readonly T[]
  readonly isCollapsed: boolean
}

type AnyCompiledCollapseTable = CompiledBreadcrumbCollapseTable<
  Readonly<Record<string, string>>
>

interface TransitionQuery {
  readonly tier: string
  readonly query: string
}

const MAX_CACHE_ENTRIES_PER_CONFIG = 512

const UNCOLLAPSED_RULE: ResolvedBreadcrumbCollapseRule = Object.freeze({
  maxItems: Infinity,
  itemsBeforeCollapse: 0,
  itemsAfterCollapse: 0,
})

const EMPTY_TRANSITIONS: readonly string[] = Object.freeze([])
const EMPTY_TRANSITION_QUERIES: readonly TransitionQuery[] = Object.freeze([])
const EMPTY_ITEMS: readonly never[] = Object.freeze([])

const compiledCollapseCache = new WeakMap<
  ResponsiveConfig<Readonly<Record<string, string>>>,
  Map<string, AnyCompiledCollapseTable>
>()

function noop(): void {}

function isBareCollapseRule(input: unknown): input is BreadcrumbCollapseRule {
  if (typeof input === "number") {
    return true
  }
  if (typeof input === "object" && input !== null && "maxItems" in input) {
    return (
      typeof (input as { readonly maxItems?: unknown }).maxItems === "number"
    )
  }
  return false
}

function normalizeCollapseRule(
  rule: BreadcrumbCollapseRule | undefined,
): ResolvedBreadcrumbCollapseRule {
  if (rule === undefined) {
    return UNCOLLAPSED_RULE
  }

  if (typeof rule === "number") {
    if (!Number.isFinite(rule)) {
      return UNCOLLAPSED_RULE
    }
    const maxItems = Math.max(0, Math.floor(rule))
    const itemsBeforeCollapse = maxItems <= 1 ? 0 : 1
    const itemsAfterCollapse = Math.max(1, maxItems - itemsBeforeCollapse)
    return Object.freeze({
      maxItems,
      itemsBeforeCollapse,
      itemsAfterCollapse,
    })
  }

  if (!Number.isFinite(rule.maxItems)) {
    return UNCOLLAPSED_RULE
  }

  const maxItems = Math.max(0, Math.floor(rule.maxItems))
  const itemsBeforeCollapse =
    rule.itemsBeforeCollapse !== undefined &&
    Number.isFinite(rule.itemsBeforeCollapse)
      ? Math.max(0, Math.floor(rule.itemsBeforeCollapse))
      : maxItems <= 1
        ? 0
        : 1
  const itemsAfterCollapse =
    rule.itemsAfterCollapse !== undefined &&
    Number.isFinite(rule.itemsAfterCollapse)
      ? Math.max(0, Math.floor(rule.itemsAfterCollapse))
      : Math.max(1, maxItems - itemsBeforeCollapse)

  return Object.freeze({
    maxItems,
    itemsBeforeCollapse,
    itemsAfterCollapse,
  })
}

function createRuleKey(rule: ResolvedBreadcrumbCollapseRule): string {
  return `${rule.maxItems}:${rule.itemsBeforeCollapse}:${rule.itemsAfterCollapse}`
}

function getOrCreateConfigCache(
  config: ResponsiveConfig<Readonly<Record<string, string>>>,
): Map<string, AnyCompiledCollapseTable> {
  let cache = compiledCollapseCache.get(config)
  if (cache === undefined) {
    cache = new Map()
    compiledCollapseCache.set(config, cache)
  }
  return cache
}

/**
 * Compiles a Breadcrumb collapse rule or mobile-first Breakpoint map into a
 * frozen, cached lookup table and minimal transition list in a single ascending
 * `O(K)` pass. Tiers below the lowest configured Breakpoint default to
 * `maxItems: Infinity` (uncollapsed), and bare numbers/rules yield `transitions: []`.
 */
export function compileBreadcrumbCollapseTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input:
    | ResponsiveBreadcrumbCollapseInput<
        "base" | Extract<keyof TBreakpoints, string>
      >
    | undefined,
  config?: ResponsiveConfig<TBreakpoints>,
): CompiledBreadcrumbCollapseTable<TBreakpoints>
export function compileBreadcrumbCollapseTable(
  input: ResponsiveBreadcrumbCollapseInput<string> | undefined,
  config: ResponsiveConfig<Readonly<Record<string, string>>> = responsiveConfig,
): AnyCompiledCollapseTable {
  const namedTiers = Object.keys(config.breakpoints)
  const allTiers = ["base", ...namedTiers]

  const normalizedByTier = new Map<string, ResolvedBreadcrumbCollapseRule>()

  if (input === undefined) {
    normalizedByTier.set("base", UNCOLLAPSED_RULE)
  } else if (isBareCollapseRule(input)) {
    normalizedByTier.set("base", normalizeCollapseRule(input))
  } else {
    const rawMap = input as Readonly<
      Record<string, BreadcrumbCollapseRule | undefined>
    >
    for (const tier of allTiers) {
      const rawRule = rawMap[tier]
      if (rawRule !== undefined) {
        normalizedByTier.set(tier, normalizeCollapseRule(rawRule))
      }
    }
  }

  let cacheKey = ""
  for (const tier of allTiers) {
    const entry = normalizedByTier.get(tier)
    if (entry !== undefined) {
      cacheKey += `|${tier}=${createRuleKey(entry)}`
    }
  }

  const configCache = getOrCreateConfigCache(config)
  const cached = configCache.get(cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const rulePool = new Map<string, ResolvedBreadcrumbCollapseRule>()
  rulePool.set(createRuleKey(UNCOLLAPSED_RULE), UNCOLLAPSED_RULE)

  const getPooledRule = (
    rule: ResolvedBreadcrumbCollapseRule,
  ): ResolvedBreadcrumbCollapseRule => {
    const key = createRuleKey(rule)
    const existing = rulePool.get(key)
    if (existing !== undefined) {
      return existing
    }
    rulePool.set(key, rule)
    return rule
  }

  let current = UNCOLLAPSED_RULE
  let minMaxItems = Infinity
  const table: Record<string, ResolvedBreadcrumbCollapseRule> = {}
  const transitions: string[] = []

  for (const tier of allTiers) {
    const explicit = normalizedByTier.get(tier)
    const next = explicit !== undefined ? getPooledRule(explicit) : current

    if (tier !== "base" && next !== current) {
      transitions.push(tier)
    }

    table[tier] = next
    if (next.maxItems < minMaxItems) {
      minMaxItems = next.maxItems
    }
    current = next
  }

  const compiled: AnyCompiledCollapseTable = Object.freeze({
    table: Object.freeze(table),
    transitions: Object.freeze(transitions),
    minMaxItems,
  })

  if (configCache.size >= MAX_CACHE_ENTRIES_PER_CONFIG) {
    const oldestKey = configCache.keys().next().value
    if (oldestKey !== undefined) {
      configCache.delete(oldestKey)
    }
  }
  configCache.set(cacheKey, compiled)

  return compiled
}

/**
 * Deterministically slices breadcrumb segments into `{ head, collapsed, tail, isCollapsed }`.
 * Returns uncollapsed whenever `!Number.isFinite(maxItems)`, `items.length <= maxItems`,
 * or `itemsBeforeCollapse + itemsAfterCollapse >= items.length`.
 */
export function sliceBreadcrumbItems<T>(
  items: readonly T[],
  rule: BreadcrumbCollapseRule | ResolvedBreadcrumbCollapseRule,
): CollapsedBreadcrumbResult<T> {
  const resolved = normalizeCollapseRule(rule)

  if (
    !Number.isFinite(resolved.maxItems) ||
    items.length <= resolved.maxItems ||
    resolved.itemsBeforeCollapse + resolved.itemsAfterCollapse >= items.length
  ) {
    return {
      head: items,
      collapsed: EMPTY_ITEMS,
      tail: EMPTY_ITEMS,
      isCollapsed: false,
    }
  }

  const head = items.slice(0, resolved.itemsBeforeCollapse)
  const tailStart = items.length - resolved.itemsAfterCollapse
  const collapsed = items.slice(resolved.itemsBeforeCollapse, tailStart)
  const tail =
    resolved.itemsAfterCollapse > 0 ? items.slice(tailStart) : EMPTY_ITEMS

  return {
    head,
    collapsed,
    tail,
    isCollapsed: true,
  }
}

function resolveBreakpointValue(
  tier: string,
  fallbackValue: string,
  rootStyle: CSSStyleDeclaration | null,
): string {
  if (rootStyle !== null) {
    const cssValue = rootStyle.getPropertyValue(`--breakpoint-${tier}`).trim()
    if (cssValue.length > 0) {
      return cssValue
    }
  }
  return fallbackValue
}

function buildTransitionQueries(
  transitions: readonly string[],
  breakpoints: Readonly<Record<string, string>>,
): readonly TransitionQuery[] {
  if (transitions.length === 0) {
    return EMPTY_TRANSITION_QUERIES
  }

  const rootStyle =
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof window.getComputedStyle === "function"
      ? window.getComputedStyle(document.documentElement)
      : null

  return transitions.map((tier) => {
    const fallbackValue = breakpoints[tier] ?? "0px"
    const minWidth = resolveBreakpointValue(tier, fallbackValue, rootStyle)
    return {
      tier,
      query: `(min-width: ${minWidth})`,
    }
  })
}

/**
 * Subscribes to `media-query-store` strictly on `items.length <= minMaxItems ? [] : transitions`,
 * uses `table[ssrBreakpoint]` on the server, and derives `{ head, collapsed, tail, isCollapsed }`
 * purely during render with zero `useEffect`.
 */
export function useResponsiveBreadcrumbCollapse<
  T,
  TBreakpoint extends string = Breakpoint,
>(
  items: readonly T[],
  collapse: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined,
): CollapsedBreadcrumbResult<T> {
  const config = use(ResponsiveConfigContext)

  const compiled = compileBreadcrumbCollapseTable<
    Readonly<Record<string, string>>
  >(collapse, config)

  const activeTransitions =
    items.length <= compiled.minMaxItems
      ? EMPTY_TRANSITIONS
      : compiled.transitions

  const transitionQueries = useMemo(
    () => buildTransitionQueries(activeTransitions, config.breakpoints),
    [activeTransitions, config.breakpoints],
  )

  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) => {
      if (transitionQueries.length === 0) {
        return noop
      }

      const unsubscribes = transitionQueries.map(({ query }) =>
        subscribeMediaQuery(query, onStoreChange),
      )

      return () => {
        for (const unsubscribe of unsubscribes) {
          unsubscribe()
        }
      }
    },
    [transitionQueries],
  )

  const getSnapshot = useCallback((): ResolvedBreadcrumbCollapseRule => {
    for (let i = transitionQueries.length - 1; i >= 0; i -= 1) {
      const entry = transitionQueries[i]
      if (entry !== undefined && getMediaQuerySnapshot(entry.query, false)) {
        const matched = compiled.table[entry.tier]
        if (matched !== undefined) {
          return matched
        }
      }
    }
    return compiled.table.base
  }, [compiled, transitionQueries])

  const getServerSnapshot = useCallback(
    (): ResolvedBreadcrumbCollapseRule =>
      compiled.table[config.ssrBreakpoint] ?? compiled.table.base,
    [compiled, config.ssrBreakpoint],
  )

  const activeRule = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  )

  return sliceBreadcrumbItems(items, activeRule)
}
