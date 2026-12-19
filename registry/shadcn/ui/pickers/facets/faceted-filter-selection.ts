export type FacetedFilterSelectionMode = "multiple" | "single"

export type FacetedFilterSelectionLimitReason =
  "min-reached" | "min-blocked" | "max-reached" | "max-blocked"

export interface FacetedFilterSelectionLimitEvent {
  readonly reason: FacetedFilterSelectionLimitReason
  readonly limit: number
  readonly count: number
  readonly value?: string | undefined
}

export type FacetedFilterItemLock = "min" | "min-single" | "max" | undefined

interface NormalizedFacetSelectionBounds {
  readonly min: number
  readonly max: number | undefined
  readonly isExactCountMultiple: boolean
  readonly warnings: readonly string[]
}

type FacetedFilterSelectionTransition =
  | { readonly kind: "noop" }
  | {
      readonly kind: "blocked"
      readonly reason: "min-blocked" | "max-blocked"
      readonly value: string | undefined
    }
  | {
      readonly kind: "transient"
      readonly values: readonly string[]
    }
  | {
      readonly kind: "commit"
      readonly values: string[]
      readonly shouldClose: boolean
      readonly limitReached?:
        | {
            readonly reason: "min-reached" | "max-reached"
            readonly count: number
          }
        | undefined
    }

export const EMPTY_STRING_VALUES: readonly string[] = Object.freeze([])

function toFacetValuesArray(value: unknown): readonly string[] {
  if (Array.isArray(value)) {
    const deduped: string[] = []
    const seen = new Set<string>()
    for (const entry of value) {
      if (typeof entry === "string" && !seen.has(entry)) {
        seen.add(entry)
        deduped.push(entry)
      }
    }
    return deduped.length === 0 ? EMPTY_STRING_VALUES : deduped
  }
  if (typeof value === "string" && value.length > 0) {
    return [value]
  }
  return EMPTY_STRING_VALUES
}

function areSameStringSequence(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

function areFacetStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a === b) {
    return true
  }
  if (a.length !== b.length) {
    return false
  }
  const setA = new Set(a)
  const setB = new Set(b)
  if (setA.size !== setB.size) {
    return false
  }
  for (const entry of setB) {
    if (!setA.has(entry)) {
      return false
    }
  }
  return true
}

function normalizeSelectionBound(
  name: "minSelection" | "maxSelection",
  raw: number,
  warnings: string[],
): number {
  if (!Number.isFinite(raw) || raw < 0) {
    warnings.push(
      `[shadcn-extended] FacetedFilter: Invalid ${name} (${String(raw)}); clamping to 0.`,
    )
    return 0
  }
  if (!Number.isInteger(raw)) {
    const floored = Math.floor(raw)
    warnings.push(
      `[shadcn-extended] FacetedFilter: Non-integer ${name} (${String(raw)}); flooring to ${floored}.`,
    )
    return floored
  }
  return raw
}

function normalizeFacetSelectionBounds(
  selectionMode: FacetedFilterSelectionMode,
  minSelectionProp: number | undefined,
  maxSelectionProp: number | undefined,
): NormalizedFacetSelectionBounds {
  const warnings: string[] = []
  let min =
    minSelectionProp !== undefined
      ? normalizeSelectionBound("minSelection", minSelectionProp, warnings)
      : 0

  if (selectionMode === "single") {
    if (min > 1) {
      warnings.push(
        `[shadcn-extended] FacetedFilter: minSelection (${min}) exceeds 1 in single mode; clamping to 1.`,
      )
      min = 1
    }
    return { min, max: 1, isExactCountMultiple: false, warnings }
  }

  const max =
    maxSelectionProp !== undefined
      ? normalizeSelectionBound("maxSelection", maxSelectionProp, warnings)
      : undefined

  if (max !== undefined && min > max) {
    warnings.push(
      `[shadcn-extended] FacetedFilter: minSelection (${min}) exceeds maxSelection (${max}); clamping effective minimum to ${max}.`,
    )
    min = max
  }

  return {
    min,
    max,
    isExactCountMultiple: max !== undefined && min === max && min > 1,
    warnings,
  }
}

function defaultFormatSelectionLimit(
  event: FacetedFilterSelectionLimitEvent,
): string {
  const unit = event.limit === 1 ? "option" : "options"
  switch (event.reason) {
    case "max-reached":
      return `Maximum of ${event.limit} ${unit} selected.`
    case "max-blocked":
      return `You can select at most ${event.limit} ${unit}.`
    case "min-reached":
      return `Minimum of ${event.limit} ${unit} selected.`
    case "min-blocked":
      return `Select at least ${event.limit} ${unit}.`
  }
}

function resolveFacetItemLock(
  active: FacetedFilterSelectionSnapshot,
  value: string,
): FacetedFilterItemLock {
  const isSelected = active.draftValueSet.has(value)
  const selectedCount = active.draftValues.length
  if (active.selectionMode === "single") {
    return active.minSelection === 1 && isSelected ? "min-single" : undefined
  }
  if (
    !isSelected &&
    active.maxSelection !== undefined &&
    selectedCount >= active.maxSelection
  ) {
    return "max"
  }
  if (
    isSelected &&
    !active.isExactCountMultiple &&
    active.minSelection > 0 &&
    selectedCount <= active.minSelection
  ) {
    return "min"
  }
  return undefined
}

function resolveFacetSelectionTransition(
  config: FacetedFilterSelectionInput,
  bounds: NormalizedFacetSelectionBounds,
  snapshot: FacetedFilterSelectionSnapshot,
  rawNextValues: readonly string[],
): FacetedFilterSelectionTransition {
  if (config.disabled ?? false) {
    return { kind: "noop" }
  }
  const selectionMode = config.selectionMode ?? "multiple"
  const { draftValues, draftValueSet } = snapshot

  if (selectionMode === "single") {
    const shouldClose =
      !(config.isInline ?? false) && (config.closeOnSelect ?? true)
    const added = rawNextValues.find((val) => !draftValueSet.has(val))
    if (added !== undefined) {
      return { kind: "commit", values: [added], shouldClose }
    }
    if (rawNextValues.length === 0) {
      return bounds.min >= 1
        ? { kind: "blocked", reason: "min-blocked", value: draftValues[0] }
        : { kind: "commit", values: [], shouldClose }
    }
    const latest = rawNextValues[rawNextValues.length - 1]
    return {
      kind: "commit",
      values: latest !== undefined ? [latest] : [],
      shouldClose,
    }
  }

  const dedupedNext = [...toFacetValuesArray(rawNextValues)]
  const prevCount = draftValues.length
  const nextCount = dedupedNext.length

  if (nextCount > prevCount) {
    if (bounds.max !== undefined && nextCount > bounds.max) {
      return {
        kind: "blocked",
        reason: "max-blocked",
        value: dedupedNext.find((val) => !draftValueSet.has(val)),
      }
    }
    const limitReached =
      bounds.max !== undefined &&
      nextCount === bounds.max &&
      prevCount < bounds.max
        ? ({ reason: "max-reached", count: nextCount } as const)
        : undefined
    return bounds.isExactCountMultiple && nextCount !== bounds.min
      ? { kind: "transient", values: dedupedNext }
      : {
          kind: "commit",
          values: dedupedNext,
          shouldClose: false,
          limitReached,
        }
  }

  if (nextCount < prevCount) {
    if (bounds.min > 0 && nextCount < bounds.min) {
      if (bounds.isExactCountMultiple) {
        return { kind: "transient", values: dedupedNext }
      }
      const nextSet = new Set(dedupedNext)
      return {
        kind: "blocked",
        reason: "min-blocked",
        value: draftValues.find((val) => !nextSet.has(val)),
      }
    }
    const limitReached =
      bounds.min > 0 && nextCount === bounds.min && prevCount > bounds.min
        ? ({ reason: "min-reached", count: nextCount } as const)
        : undefined
    return {
      kind: "commit",
      values: dedupedNext,
      shouldClose: false,
      limitReached,
    }
  }

  return { kind: "commit", values: dedupedNext, shouldClose: false }
}

export function createListenerSet<TArgs extends readonly unknown[] = []>() {
  const listeners = new Set<(...args: TArgs) => void>()
  return {
    subscribe(listener: (...args: TArgs) => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    notify(...args: TArgs): void {
      for (const listener of listeners) {
        listener(...args)
      }
    },
  }
}

export interface FacetedFilterSelectionSnapshot {
  readonly selectionMode: FacetedFilterSelectionMode
  readonly minSelection: number
  readonly maxSelection: number | undefined
  readonly isExactCountMultiple: boolean
  readonly draftValues: readonly string[]
  readonly draftValueSet: ReadonlySet<string>
  readonly committedValues: readonly string[]
  readonly resetValues: readonly string[]
  readonly isResetTargetValid: boolean
  readonly isEmpty: boolean
  readonly canClear: boolean
  readonly canClearCommitted: boolean
  readonly canReset: boolean
}

export interface FacetedFilterSelectionStateInput {
  readonly selectionMode?: FacetedFilterSelectionMode | undefined
  readonly value?: readonly string[] | string | null | undefined
  readonly defaultValue?: readonly string[] | string | null | undefined
  readonly resetValue?: readonly string[] | string | null | undefined
  readonly minSelection?: number | undefined
  readonly maxSelection?: number | undefined
  readonly open?: boolean | undefined
  readonly isInline?: boolean | undefined
}

interface FacetedFilterSelectionInput extends FacetedFilterSelectionStateInput {
  readonly disabled?: boolean | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly onValueChange?: ((nextValues: string[]) => void) | undefined
  readonly onRequestClose?: (() => void) | undefined
  readonly onSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => void) | undefined
  readonly formatSelectionLimit?:
    ((event: FacetedFilterSelectionLimitEvent) => string) | undefined
}

export interface FacetedFilterSelectionRenderOverride {
  readonly revision: number
  readonly snapshot: FacetedFilterSelectionSnapshot
}

interface FacetedFilterSelectionRenderState {
  readonly snapshot: FacetedFilterSelectionSnapshot
  readonly boundsWarnings: readonly string[]
  readonly renderOverride: FacetedFilterSelectionRenderOverride | null
}

interface FacetedFilterTransientSelection {
  readonly values: readonly string[]
  readonly baseline: readonly string[]
  readonly min: number
  readonly max: number | undefined
}

interface FacetedFilterSelectionEffects {
  readonly announce: (text: string) => void
}

export interface FacetedFilterSelectionStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => FacetedFilterSelectionSnapshot
  readonly getStoreRevision: () => number
  readonly getBoundsWarnings: () => readonly string[]
  readonly getItemLock: (
    value: string,
    snapshotOverride?: FacetedFilterSelectionSnapshot,
  ) => FacetedFilterItemLock
  readonly deriveRenderState: (
    input: FacetedFilterSelectionStateInput,
    revision: number,
  ) => FacetedFilterSelectionRenderState
  readonly sync: (input: FacetedFilterSelectionInput) => void
  readonly select: (nextValues: readonly string[]) => void
  readonly toggle: (value: string) => void
  readonly clear: () => void
  readonly clearCommitted: () => void
  readonly reset: () => void
  readonly notifySelectionLimit: (
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ) => void
}

function reuseStringSequence(
  prev: readonly string[] | undefined,
  next: readonly string[],
): readonly string[] {
  return prev !== undefined && areSameStringSequence(prev, next) ? prev : next
}

function buildSelectionSnapshot(
  stateInput: FacetedFilterSelectionStateInput,
  bounds: NormalizedFacetSelectionBounds,
  uncontrolledValues: readonly string[],
  transientSelection: FacetedFilterTransientSelection | null,
  prev: FacetedFilterSelectionSnapshot | null,
): {
  readonly snapshot: FacetedFilterSelectionSnapshot
  readonly isTransientValid: boolean
} {
  const selectionMode = stateInput.selectionMode ?? "multiple"
  const isOpen =
    (stateInput.isInline ?? false) ? true : (stateInput.open ?? true)
  const rawCommitted =
    stateInput.value !== undefined
      ? toFacetValuesArray(stateInput.value)
      : uncontrolledValues
  const committedValues = reuseStringSequence(
    prev?.committedValues,
    rawCommitted,
  )
  const isTransientValid =
    transientSelection !== null &&
    isOpen &&
    bounds.isExactCountMultiple &&
    transientSelection.min === bounds.min &&
    transientSelection.max === bounds.max &&
    areFacetStringArraysEqual(committedValues, transientSelection.baseline)

  const draftValues = isTransientValid
    ? reuseStringSequence(prev?.draftValues, transientSelection.values)
    : committedValues
  const draftValueSet =
    prev !== null && prev.draftValues === draftValues
      ? prev.draftValueSet
      : new Set(draftValues)

  const rawReset =
    stateInput.resetValue !== undefined
      ? toFacetValuesArray(stateInput.resetValue)
      : stateInput.defaultValue !== undefined
        ? toFacetValuesArray(stateInput.defaultValue)
        : EMPTY_STRING_VALUES
  const resetValues = reuseStringSequence(prev?.resetValues, rawReset)
  const isResetTargetValid =
    resetValues.length >= bounds.min &&
    (bounds.max === undefined || resetValues.length <= bounds.max)
  const isEmpty = draftValues.length === 0
  const canClear = !isEmpty && bounds.min === 0
  const canClearCommitted = committedValues.length > 0 && bounds.min === 0
  const canReset =
    !areFacetStringArraysEqual(draftValues, resetValues) && isResetTargetValid

  if (
    prev !== null &&
    prev.selectionMode === selectionMode &&
    prev.minSelection === bounds.min &&
    prev.maxSelection === bounds.max &&
    prev.isExactCountMultiple === bounds.isExactCountMultiple &&
    prev.draftValues === draftValues &&
    prev.draftValueSet === draftValueSet &&
    prev.committedValues === committedValues &&
    prev.resetValues === resetValues &&
    prev.isResetTargetValid === isResetTargetValid &&
    prev.isEmpty === isEmpty &&
    prev.canClear === canClear &&
    prev.canClearCommitted === canClearCommitted &&
    prev.canReset === canReset
  ) {
    return { snapshot: prev, isTransientValid }
  }

  return {
    snapshot: {
      selectionMode,
      minSelection: bounds.min,
      maxSelection: bounds.max,
      isExactCountMultiple: bounds.isExactCountMultiple,
      draftValues,
      draftValueSet,
      committedValues,
      resetValues,
      isResetTargetValid,
      isEmpty,
      canClear,
      canClearCommitted,
      canReset,
    },
    isTransientValid,
  }
}

export function createFacetedFilterSelectionStore(
  initialInput: FacetedFilterSelectionInput,
  effects?: FacetedFilterSelectionEffects,
): FacetedFilterSelectionStore {
  let config: FacetedFilterSelectionInput = initialInput
  let currentBounds = normalizeFacetSelectionBounds(
    config.selectionMode ?? "multiple",
    config.minSelection,
    config.maxSelection,
  )
  let uncontrolledValues: readonly string[] = toFacetValuesArray(
    initialInput.defaultValue,
  )
  let transientSelection: FacetedFilterTransientSelection | null = null
  let storeRevision = 0
  let snapshot = buildSelectionSnapshot(
    config,
    currentBounds,
    uncontrolledValues,
    transientSelection,
    null,
  ).snapshot
  const listenerSet = createListenerSet()

  function publishSnapshot(
    nextSnapshot: FacetedFilterSelectionSnapshot,
    bumpRevision: boolean,
  ): void {
    if (nextSnapshot === snapshot) {
      return
    }
    if (bumpRevision) {
      storeRevision += 1
    }
    snapshot = nextSnapshot
    listenerSet.notify()
  }

  function resolveBoundsFor(
    input: FacetedFilterSelectionStateInput,
  ): NormalizedFacetSelectionBounds {
    const mode = input.selectionMode ?? "multiple"
    return mode === (config.selectionMode ?? "multiple") &&
      input.minSelection === config.minSelection &&
      input.maxSelection === config.maxSelection
      ? currentBounds
      : normalizeFacetSelectionBounds(
          mode,
          input.minSelection,
          input.maxSelection,
        )
  }

  function notifySelectionLimit(
    reason: FacetedFilterSelectionLimitReason,
    value?: string,
    count?: number,
  ): void {
    const event: FacetedFilterSelectionLimitEvent = {
      reason,
      limit:
        reason === "min-blocked" || reason === "min-reached"
          ? currentBounds.min
          : (currentBounds.max ?? 1),
      count: count ?? snapshot.draftValues.length,
      value,
    }
    config.onSelectionLimit?.(event)
    effects?.announce(
      config.formatSelectionLimit
        ? config.formatSelectionLimit(event)
        : defaultFormatSelectionLimit(event),
    )
  }

  function applyTransientValues(nextValues: readonly string[]): void {
    const candidate: FacetedFilterTransientSelection = {
      values: nextValues,
      baseline: snapshot.committedValues,
      min: currentBounds.min,
      max: currentBounds.max,
    }
    const { snapshot: nextSnapshot, isTransientValid } = buildSelectionSnapshot(
      config,
      currentBounds,
      uncontrolledValues,
      candidate,
      snapshot,
    )
    if (!isTransientValid) {
      return
    }
    transientSelection = candidate
    publishSnapshot(nextSnapshot, true)
  }

  function commitValues(nextValues: string[]): void {
    const hadTransient = transientSelection !== null
    transientSelection = null
    let didChangeStoreState = hadTransient
    if (config.value === undefined) {
      const normalized =
        nextValues.length === 0 ? EMPTY_STRING_VALUES : nextValues
      if (!areSameStringSequence(uncontrolledValues, normalized)) {
        uncontrolledValues = normalized
        didChangeStoreState = true
      }
    }
    if (didChangeStoreState) {
      const { snapshot: nextSnapshot } = buildSelectionSnapshot(
        config,
        currentBounds,
        uncontrolledValues,
        transientSelection,
        snapshot,
      )
      publishSnapshot(nextSnapshot, true)
    }
    config.onValueChange?.(nextValues)
  }

  function select(rawNextValues: readonly string[]): void {
    const transition = resolveFacetSelectionTransition(
      config,
      currentBounds,
      snapshot,
      rawNextValues,
    )
    switch (transition.kind) {
      case "noop":
        return
      case "blocked":
        notifySelectionLimit(transition.reason, transition.value)
        return
      case "transient":
        applyTransientValues(transition.values)
        return
      case "commit":
        commitValues(transition.values)
        if (transition.limitReached !== undefined) {
          notifySelectionLimit(
            transition.limitReached.reason,
            undefined,
            transition.limitReached.count,
          )
        }
        if (transition.shouldClose) {
          config.onRequestClose?.()
        }
        return
      default: {
        const _exhaustive: never = transition
        void _exhaustive
      }
    }
  }

  function toggle(value: string): void {
    select(
      snapshot.draftValueSet.has(value)
        ? snapshot.draftValues.filter((entry) => entry !== value)
        : [...snapshot.draftValues, value],
    )
  }

  function clear(): void {
    if (!(config.disabled ?? false) && snapshot.canClear) {
      commitValues([])
    }
  }

  function clearCommitted(): void {
    if (!(config.disabled ?? false) && snapshot.canClearCommitted) {
      commitValues([])
    }
  }

  function reset(): void {
    if (!(config.disabled ?? false) && snapshot.canReset) {
      commitValues([...snapshot.resetValues])
    }
  }

  return {
    subscribe: listenerSet.subscribe,
    getSnapshot: () => snapshot,
    getStoreRevision: () => storeRevision,
    getBoundsWarnings: () => currentBounds.warnings,
    getItemLock: (value, snapshotOverride) =>
      resolveFacetItemLock(snapshotOverride ?? snapshot, value),
    deriveRenderState(stateInput, revision) {
      const bounds = resolveBoundsFor(stateInput)
      const { snapshot: nextSnapshot } = buildSelectionSnapshot(
        stateInput,
        bounds,
        uncontrolledValues,
        transientSelection,
        snapshot,
      )
      return {
        snapshot: nextSnapshot,
        boundsWarnings: bounds.warnings,
        renderOverride:
          nextSnapshot === snapshot
            ? null
            : { revision, snapshot: nextSnapshot },
      }
    },
    sync(nextInput) {
      currentBounds = resolveBoundsFor(nextInput)
      config = nextInput
      const { snapshot: nextSnapshot, isTransientValid } =
        buildSelectionSnapshot(
          config,
          currentBounds,
          uncontrolledValues,
          transientSelection,
          snapshot,
        )
      if (transientSelection !== null && !isTransientValid) {
        transientSelection = null
      }
      publishSnapshot(nextSnapshot, false)
    },
    select,
    toggle,
    clear,
    clearCommitted,
    reset,
    notifySelectionLimit,
  }
}
