"use client"

import {
  createContext,
  use,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  type CSSProperties,
} from "react"

import {
  GRID_BREAKPOINTS,
  type GridBreakpointClasses,
  type GridResponsiveMode,
} from "@/components/ui/shadcn-extended/grid-breakpoints"

import {
  discoverHostBreakpoints,
  generateScopeCss,
  getActiveScopeRuleCount,
  getAdoptedScopeSheetCount,
  HOST_RESET_SCOPE_VALUE,
  removeScopeRule,
  upsertScopeRule,
  validateBreakpointLength,
  warnUnregisteredBreakpoint,
} from "./scope-engine"
import type {
  GridBreakpointScopeOptions,
  GridBreakpointScopeProps,
  GridBreakpointTableOverride,
  GridModeOverrideInput,
  GridViewportOverrideInput,
  UseGridBreakpointScopeResult,
} from "./types"

export {
  getActiveScopeRuleCount,
  getAdoptedScopeSheetCount,
  type GridBreakpointScopeOptions,
  type GridBreakpointScopeProps,
  type GridBreakpointTableOverride,
  type GridModeOverrideInput,
  type GridViewportOverrideInput,
  type UseGridBreakpointScopeResult,
}

const EMPTY_OVERRIDES: Readonly<Record<string, string>> = Object.freeze({})

const DISPLAY_CONTENTS_STYLE: CSSProperties = Object.freeze({
  display: "contents",
})

// Avoid React SSR warnings for `useLayoutEffect` while still applying
// `adoptedStyleSheets` synchronously before paint in browsers.
const useIsomorphicLayoutEffect =
  typeof document !== "undefined" ? useLayoutEffect : useEffect

// Split contexts so viewport updates never re-render container-only consumers
// and vice versa.
const ViewportOverridesContext =
  createContext<Readonly<Record<string, string>>>(EMPTY_OVERRIDES)

const ContainerOverridesContext =
  createContext<Readonly<Record<string, string>>>(EMPTY_OVERRIDES)

const BreakpointTableContext = createContext<
  GridBreakpointTableOverride | undefined
>(undefined)

/**
 * Reads the nearest inherited `breakpointTable` override from enclosing
 * `<GridBreakpointScope>` ancestors. Used by optional bridges (such as
 * `ResponsiveProviderGridBridge`) without coupling Core into this module.
 */
export function useGridBreakpointTable():
  GridBreakpointTableOverride | undefined {
  return use(BreakpointTableContext)
}

function sanitizeScopeId(prefix: "vp" | "cq", reactId: string): string {
  const safe = reactId.replace(
    /[^a-zA-Z0-9_-]/g,
    (ch) => `_${ch.charCodeAt(0).toString(16)}_`,
  )
  return `${prefix}-${safe}`
}

function serializeOverrides(record: Readonly<Record<string, string>>): string {
  const keys = Object.keys(record)
  if (keys.length === 0) {
    return ""
  }
  keys.sort()
  let out = ""
  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i]!
    if (i > 0) {
      out += "\0"
    }
    out += `${key}=${record[key]!}`
  }
  return out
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

type ResolvedModeScopeState =
  | {
      readonly kind: "passthrough"
      readonly serializedOverrides: string
      readonly attrValue: undefined
      readonly activeScopeId: undefined
    }
  | {
      readonly kind: "reset-host"
      readonly serializedOverrides: ""
      readonly attrValue: typeof HOST_RESET_SCOPE_VALUE
      readonly activeScopeId: undefined
    }
  | {
      readonly kind: "inactive"
      readonly serializedOverrides: ""
      readonly attrValue: undefined
      readonly activeScopeId: undefined
    }
  | {
      readonly kind: "active"
      readonly serializedOverrides: string
      readonly attrValue: string
      readonly activeScopeId: string
    }

function resolveModeScopeState(
  mode: GridResponsiveMode,
  parentOverrides: Readonly<Record<string, string>>,
  input: GridModeOverrideInput<string>,
  modeTable: Readonly<Record<string, GridBreakpointClasses>>,
  candidateScopeId: string,
): ResolvedModeScopeState {
  if (input === undefined) {
    return {
      kind: "passthrough",
      serializedOverrides: serializeOverrides(parentOverrides),
      attrValue: undefined,
      activeScopeId: undefined,
    }
  }

  if (input === null) {
    return {
      kind: "reset-host",
      serializedOverrides: "",
      attrValue: HOST_RESET_SCOPE_VALUE,
      activeScopeId: undefined,
    }
  }

  const next: Record<string, string> = { ...parentOverrides }
  const inputRecord: Readonly<Record<string, unknown>> = input

  for (const tier of Object.keys(inputRecord)) {
    const raw = inputRecord[tier]
    if (raw === undefined) {
      continue
    }
    if (!Object.hasOwn(modeTable, tier)) {
      warnUnregisteredBreakpoint(mode, tier)
      continue
    }
    if (raw === null) {
      delete next[tier]
      continue
    }
    const valid = validateBreakpointLength(raw, { mode, tier })
    if (valid !== null) {
      next[tier] = valid
    }
    // Invalid input keeps inherited parent override (or falls back to host if
    // absent from parent).
  }

  const serialized = serializeOverrides(next)
  if (serialized !== "") {
    return {
      kind: "active",
      serializedOverrides: serialized,
      attrValue: candidateScopeId,
      activeScopeId: candidateScopeId,
    }
  }

  if (Object.keys(parentOverrides).length > 0) {
    return {
      kind: "reset-host",
      serializedOverrides: "",
      attrValue: HOST_RESET_SCOPE_VALUE,
      activeScopeId: undefined,
    }
  }

  return {
    kind: "inactive",
    serializedOverrides: "",
    attrValue: undefined,
    activeScopeId: undefined,
  }
}

function resolveEffectDocument(
  targetDocument: Document | null | undefined,
): Document | null {
  if (targetDocument !== undefined) {
    return targetDocument
  }
  return typeof document !== "undefined" ? document : null
}

function useSynchronizeModeScope(
  mode: GridResponsiveMode,
  isActive: boolean,
  scopeId: string | undefined,
  effectiveOverrides: Readonly<Record<string, string>>,
  effectiveTable: GridBreakpointTableOverride | undefined,
  targetDocument: Document | null | undefined,
): void {
  // Lifecycle cleanup runs only when active state, scopeId, or document changes
  // (or on unmount), avoiding unnecessary CSSStyleSheet teardown/reallocation
  // during rapid live-editor threshold edits.
  useIsomorphicLayoutEffect(() => {
    if (!isActive || scopeId === undefined) {
      return
    }
    const doc = resolveEffectDocument(targetDocument)
    if (doc === null) {
      return
    }
    return () => {
      removeScopeRule(doc, mode, scopeId)
    }
  }, [isActive, mode, scopeId, targetDocument])

  // Rule synchronization updates the shared CSSStyleSheet in place via
  // replaceSync before paint whenever overrides or table change.
  useIsomorphicLayoutEffect(() => {
    if (!isActive || scopeId === undefined) {
      return
    }
    const doc = resolveEffectDocument(targetDocument)
    if (doc === null) {
      return
    }
    const baseline = discoverHostBreakpoints(doc, effectiveTable)
    const modeBaseline =
      mode === "viewport" ? baseline.viewport : baseline.container
    const modeTable =
      mode === "viewport" ? effectiveTable?.viewport : effectiveTable?.container
    const css = generateScopeCss({
      mode,
      scopeId,
      overrides: effectiveOverrides,
      baseline: modeBaseline,
      breakpointTable: modeTable,
    })
    upsertScopeRule(doc, mode, scopeId, css)
  }, [
    effectiveOverrides,
    effectiveTable,
    isActive,
    mode,
    scopeId,
    targetDocument,
  ])
}

function mergeBreakpointTables(
  parentTable: GridBreakpointTableOverride | undefined,
  ownTable: GridBreakpointTableOverride | undefined,
): GridBreakpointTableOverride | undefined {
  if (ownTable === undefined) {
    return parentTable
  }
  if (parentTable === undefined) {
    return ownTable
  }
  return {
    viewport: ownTable.viewport ?? parentTable.viewport,
    container: ownTable.container ?? parentTable.container,
  }
}

/**
 * Opt-in hook that manages explicit donut `@scope` breakpoint overrides in the
 * document's shared `CSSStyleSheet` (`document.adoptedStyleSheets`) and returns
 * `scopeProps` suitable for spreading directly onto a host element or `<Grid>`.
 */
export function useGridBreakpointScope(
  options?: GridBreakpointScopeOptions,
): UseGridBreakpointScopeResult {
  const parentViewport = use(ViewportOverridesContext)
  const parentContainer = use(ContainerOverridesContext)
  const parentTable = use(BreakpointTableContext)
  const reactId = useId()

  const mergedTable = useMemo(
    () => mergeBreakpointTables(parentTable, options?.breakpointTable),
    [options?.breakpointTable, parentTable],
  )

  const viewportTable = mergedTable?.viewport ?? GRID_BREAKPOINTS.viewport
  const containerTable = mergedTable?.container ?? GRID_BREAKPOINTS.container

  const candidateVpId = sanitizeScopeId("vp", reactId)
  const candidateCqId = sanitizeScopeId("cq", reactId)

  const viewportState = resolveModeScopeState(
    "viewport",
    parentViewport,
    options?.viewport,
    viewportTable,
    candidateVpId,
  )
  const containerState = resolveModeScopeState(
    "container",
    parentContainer,
    options?.container,
    containerTable,
    candidateCqId,
  )

  const effectiveViewportOverrides = useMemo(
    () => deserializeOverrides(viewportState.serializedOverrides),
    [viewportState.serializedOverrides],
  )
  const effectiveContainerOverrides = useMemo(
    () => deserializeOverrides(containerState.serializedOverrides),
    [containerState.serializedOverrides],
  )

  const targetDocument = options?.targetDocument

  useSynchronizeModeScope(
    "viewport",
    viewportState.kind === "active",
    viewportState.activeScopeId,
    effectiveViewportOverrides,
    mergedTable,
    targetDocument,
  )

  useSynchronizeModeScope(
    "container",
    containerState.kind === "active",
    containerState.activeScopeId,
    effectiveContainerOverrides,
    mergedTable,
    targetDocument,
  )

  const scopeProps = useMemo(() => {
    const props: {
      "data-grid-bp-vp"?: string
      "data-grid-bp-cq"?: string
    } = {}
    if (viewportState.attrValue !== undefined) {
      props["data-grid-bp-vp"] = viewportState.attrValue
    }
    if (containerState.attrValue !== undefined) {
      props["data-grid-bp-cq"] = containerState.attrValue
    }
    return props
  }, [containerState.attrValue, viewportState.attrValue])

  return {
    scopeProps,
    activeViewportScopeId: viewportState.activeScopeId,
    activeContainerScopeId: containerState.activeScopeId,
    effectiveViewportOverrides,
    effectiveContainerOverrides,
  }
}

/**
 * Stable wrapper component (`display: contents` by default) that scopes live
 * viewport and/or container Grid breakpoint overrides via explicit CSS `@scope`
 * donuts in a single shared `document.adoptedStyleSheets` stylesheet.
 *
 * Keeps a single stable `<div>` wrapper across override activation, updates,
 * and clearing so descendant DOM identity, input focus, value, and selection
 * are never lost.
 */
export function GridBreakpointScope({
  viewport,
  container,
  breakpointTable,
  targetDocument,
  children,
  className,
  "data-testid": dataTestId,
}: GridBreakpointScopeProps) {
  const parentTable = use(BreakpointTableContext)
  const mergedTable = useMemo(
    () => mergeBreakpointTables(parentTable, breakpointTable),
    [breakpointTable, parentTable],
  )

  const result = useGridBreakpointScope({
    viewport,
    container,
    breakpointTable: mergedTable,
    targetDocument,
  })

  return (
    <BreakpointTableContext value={mergedTable}>
      <ViewportOverridesContext value={result.effectiveViewportOverrides}>
        <ContainerOverridesContext value={result.effectiveContainerOverrides}>
          <div
            style={className ? undefined : DISPLAY_CONTENTS_STYLE}
            className={className}
            data-testid={dataTestId}
            {...result.scopeProps}
          >
            {children}
          </div>
        </ContainerOverridesContext>
      </ViewportOverridesContext>
    </BreakpointTableContext>
  )
}
