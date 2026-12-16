"use client"

import { useMemo } from "react"

import {
  useCompiledBreakpointValue,
  useResponsiveBreakpointConfig,
} from "@/hooks/use-responsive-surface"
import {
  responsiveBreakpoints,
  responsiveConfig,
  type Breakpoint,
  type ResponsiveConfig,
} from "@/lib/responsive-config"
import {
  compileBreakpointCascade,
  createBreakpointConfigCache,
  type CompiledBreakpointTable,
} from "@/lib/responsive-engine"

export type BreadcrumbCollapseRule =
  | number
  | {
      readonly maxItems: number
      readonly itemsBeforeCollapse?: number | undefined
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
> extends CompiledBreakpointTable<
  ResolvedBreadcrumbCollapseRule,
  TBreakpoints
> {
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

const UNCOLLAPSED_RULE: ResolvedBreadcrumbCollapseRule =
  /*#__PURE__*/ Object.freeze({
    maxItems: Infinity,
    itemsBeforeCollapse: 0,
    itemsAfterCollapse: 0,
  })

const EMPTY_ITEMS: readonly never[] = /*#__PURE__*/ Object.freeze([])

const compiledCollapseCache = /*#__PURE__*/ createBreakpointConfigCache<
  AnyCompiledCollapseTable,
  Readonly<Record<string, string>>
>()

function isBareCollapseRule(input: unknown): input is BreadcrumbCollapseRule {
  if (typeof input === "number") {
    return true
  }
  return (
    typeof input === "object" &&
    input !== null &&
    "maxItems" in input &&
    typeof input.maxItems === "number"
  )
}

function normalizeCollapseRule(
  rule: BreadcrumbCollapseRule | undefined,
): ResolvedBreadcrumbCollapseRule {
  if (rule === undefined) {
    return UNCOLLAPSED_RULE
  }

  const rawMaxItems = typeof rule === "number" ? rule : rule.maxItems
  if (!Number.isFinite(rawMaxItems)) {
    return UNCOLLAPSED_RULE
  }

  const maxItems = Math.max(0, Math.floor(rawMaxItems))
  const rawBefore =
    typeof rule === "object" ? rule.itemsBeforeCollapse : undefined
  const rawAfter =
    typeof rule === "object" ? rule.itemsAfterCollapse : undefined
  const itemsBeforeCollapse =
    rawBefore !== undefined && Number.isFinite(rawBefore)
      ? Math.max(0, Math.floor(rawBefore))
      : maxItems <= 1
        ? 0
        : 1
  const itemsAfterCollapse =
    rawAfter !== undefined && Number.isFinite(rawAfter)
      ? Math.max(0, Math.floor(rawAfter))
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

export function compileBreadcrumbCollapseTable<
  TBreakpoints extends Readonly<Record<string, string>> =
    typeof responsiveBreakpoints,
>(
  input:
    | ResponsiveBreadcrumbCollapseInput<
        "base" | Extract<keyof TBreakpoints, string>
      >
    | undefined,
  config?: Pick<ResponsiveConfig<TBreakpoints>, "breakpoints">,
): CompiledBreadcrumbCollapseTable<TBreakpoints>
export function compileBreadcrumbCollapseTable(
  input: ResponsiveBreadcrumbCollapseInput<string> | undefined,
  config: Pick<
    ResponsiveConfig<Readonly<Record<string, string>>>,
    "breakpoints"
  > = responsiveConfig,
): AnyCompiledCollapseTable {
  const allTiers = ["base", ...Object.keys(config.breakpoints)]
  const normalizedByTier = new Map<string, ResolvedBreadcrumbCollapseRule>()

  if (input === undefined) {
    normalizedByTier.set("base", UNCOLLAPSED_RULE)
  } else if (isBareCollapseRule(input)) {
    normalizedByTier.set("base", normalizeCollapseRule(input))
  } else {
    for (const [tier, rawRule] of Object.entries(input)) {
      if (rawRule !== undefined && isBareCollapseRule(rawRule)) {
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

  const cached = compiledCollapseCache.get(config.breakpoints, cacheKey)
  if (cached !== undefined) {
    return cached
  }

  const baseCompiled = compileBreakpointCascade<ResolvedBreadcrumbCollapseRule>(
    {
      allTiers,
      fallbackValue: UNCOLLAPSED_RULE,
      getExplicitValue: (tier) => normalizedByTier.get(tier),
      getValueKey: createRuleKey,
    },
  )

  let minMaxItems = Infinity
  for (const tier of allTiers) {
    const rule = baseCompiled.table[tier]
    if (rule !== undefined && rule.maxItems < minMaxItems) {
      minMaxItems = rule.maxItems
    }
  }

  const compiled: AnyCompiledCollapseTable = Object.freeze({
    table: baseCompiled.table,
    transitions: baseCompiled.transitions,
    minMaxItems,
  })

  compiledCollapseCache.set(config.breakpoints, cacheKey, compiled)
  return compiled
}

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

/**
 * Slices breadcrumb items into `{ head, collapsed, tail, isCollapsed }`
 * according to mobile-first Breakpoint collapse rules (`maxItems`,
 * `itemsBeforeCollapse`, `itemsAfterCollapse`). Compose directly with stock
 * `Breadcrumb` + `<Adaptive overlay={overlay} />` + `DropdownMenu` / `Drawer` /
 * `Sheet` + `<MenuList>` so clicking the ellipsis opens the collapsed segments
 * on any Surface while preserving open state across viewport resizes.
 */
export function useBreadcrumbCollapse<
  T,
  TBreakpoint extends string = Breakpoint,
>(
  items: readonly T[],
  collapse: ResponsiveBreadcrumbCollapseInput<TBreakpoint> | undefined,
): CollapsedBreadcrumbResult<T> {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const compiled = compileBreadcrumbCollapseTable<
    Readonly<Record<string, string>>
  >(collapse, breakpointConfig)

  const activeRule = useCompiledBreakpointValue(compiled, {
    breakpointConfig,
    disabled: items.length <= compiled.minMaxItems,
    disabledValue: UNCOLLAPSED_RULE,
  })

  return useMemo(
    () => sliceBreadcrumbItems(items, activeRule),
    [activeRule, items],
  )
}
