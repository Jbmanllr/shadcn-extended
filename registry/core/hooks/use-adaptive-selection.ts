"use client"

import { useCallback, useMemo, useRef, useState } from "react"

import {
  createCancelableChangeDetails,
  scheduleDoubleAnimationFrame,
  type ChangeEventControls,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"

export type AdaptiveSelectionValue = string | number
export type AdaptiveSelectionEmptyPolicy = "keep-last" | "allow-null"
export type AdaptiveSelectionMultiPolicy = "single" | "preserve-on-return"

export type AdaptiveSelectionResolvedValue<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
> = TEmpty extends "allow-null" ? T | null : T

export interface AdaptiveSelectionChangeEventDetails extends ChangeEventControls {
  readonly reason: string
  readonly event: Event
}

type SelectionChangeCallback<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy,
> = {
  bivarianceHack(
    value: AdaptiveSelectionResolvedValue<T, TEmpty>,
    details: AdaptiveSelectionChangeEventDetails,
  ): void
}["bivarianceHack"]

interface AdaptiveSelectionBaseOptions<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy,
> {
  /**
   * Policy when an Accordion collapses all items (`[]`):
   * - `"keep-last"` (default): Accordion collapses to `[]` while Tabs retains
   *   the last active value so returning to Tabs never renders an empty panel.
   * - `"allow-null"`: Emits `null` and passes `value={null}` to Tabs.
   */
  readonly emptyPolicy?: TEmpty | undefined
  /**
   * Policy for multi-item Accordion expansion:
   * - `"single"` (default): Accordion defaults to `multiple={false}` and tracks
   *   a single active item.
   * - `"preserve-on-return"`: Accordion defaults to `multiple={true}` and
   *   preserves expanded items across Tabs visits.
   */
  readonly multiPolicy?: AdaptiveSelectionMultiPolicy | undefined
  readonly onValueChange?: SelectionChangeCallback<T, TEmpty> | undefined
}

export type UseAdaptiveSelectionOptions<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
> = AdaptiveSelectionBaseOptions<T, TEmpty> &
  (
    | {
        readonly value: AdaptiveSelectionResolvedValue<T, TEmpty>
        readonly defaultValue?:
          AdaptiveSelectionResolvedValue<T, TEmpty> | undefined
        readonly fallbackValue?: T | undefined
      }
    | {
        readonly value?: undefined
        readonly defaultValue: AdaptiveSelectionResolvedValue<T, TEmpty>
        readonly fallbackValue?: T | undefined
      }
    | {
        readonly value?: undefined
        readonly defaultValue?:
          AdaptiveSelectionResolvedValue<T, TEmpty> | undefined
        readonly fallbackValue: T
      }
  )

export interface AdaptiveTabsPropsOverrides<T extends AdaptiveSelectionValue> {
  readonly onValueChange?:
    | ((
        value: T | null,
        eventDetails: AdaptiveSelectionChangeEventDetails,
      ) => void)
    | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveTabsProps<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
> {
  readonly value: AdaptiveSelectionResolvedValue<T, TEmpty>
  readonly onValueChange: (
    value: T | null,
    eventDetails: AdaptiveSelectionChangeEventDetails,
  ) => void
}

export interface AdaptiveAccordionPropsOverrides<
  T extends AdaptiveSelectionValue,
> {
  readonly multiple?: boolean | undefined
  readonly onValueChange?:
    | ((value: T[], eventDetails: AdaptiveSelectionChangeEventDetails) => void)
    | undefined
  readonly [key: string]: unknown
}

export interface AdaptiveAccordionProps<T extends AdaptiveSelectionValue> {
  readonly value: T[]
  readonly multiple: boolean
  readonly onValueChange: (
    value: T[],
    eventDetails: AdaptiveSelectionChangeEventDetails,
  ) => void
}

export interface UseAdaptiveSelectionResult<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
> {
  readonly value: AdaptiveSelectionResolvedValue<T, TEmpty>
  readonly accordionValue: readonly T[]
  readonly setValue: (next: AdaptiveSelectionResolvedValue<T, TEmpty>) => void
  readonly tabs: AdaptiveTabsProps<T, TEmpty>
  readonly accordion: AdaptiveAccordionProps<T>
  readonly getTabsProps: (
    overrides?: AdaptiveTabsPropsOverrides<T>,
  ) => AdaptiveTabsProps<T, TEmpty>
  readonly getAccordionProps: (
    overrides?: AdaptiveAccordionPropsOverrides<T>,
  ) => AdaptiveAccordionProps<T>
}

function createSyntheticSelectionDetails(): AdaptiveSelectionChangeEventDetails {
  return createCancelableChangeDetails({
    reason: "none",
    event: new Event("change"),
  })
}

function dedupeValues<T extends AdaptiveSelectionValue>(
  values: readonly T[],
): T[] {
  return Array.from(new Set(values))
}

function areArraysEqual<T extends AdaptiveSelectionValue>(
  a: readonly T[],
  b: readonly T[],
): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (!Object.is(a[i], b[i])) {
      return false
    }
  }
  return true
}

function pickPrimaryFromAccordionChange<T extends AdaptiveSelectionValue>(
  prevValues: readonly T[],
  nextValues: readonly T[],
  currentPrimary: T | null,
): T | null {
  if (nextValues.length === 0) {
    return null
  }
  const prevSet = new Set(prevValues)
  for (let i = nextValues.length - 1; i >= 0; i -= 1) {
    const candidate = nextValues[i]
    if (candidate !== undefined && !prevSet.has(candidate)) {
      return candidate
    }
  }
  if (currentPrimary !== null && nextValues.includes(currentPrimary)) {
    return currentPrimary
  }
  return nextValues[nextValues.length - 1] ?? null
}

function reconcileAccordionValues<T extends AdaptiveSelectionValue>(
  current: readonly T[],
  nextSingle: T | null,
  multiPolicy: AdaptiveSelectionMultiPolicy,
  clearOnNull: boolean,
): T[] | null {
  if (nextSingle === null) {
    return clearOnNull && current.length > 0 ? [] : null
  }
  if (multiPolicy === "preserve-on-return") {
    return current.includes(nextSingle) ? null : [...current, nextSingle]
  }
  if (current.length !== 1 || !Object.is(current[0], nextSingle)) {
    return [nextSingle]
  }
  return null
}

function resolveInitialSingleValue<T extends AdaptiveSelectionValue>(options: {
  readonly value?: T | null | undefined
  readonly defaultValue?: T | null | undefined
  readonly fallbackValue?: T | undefined
  readonly emptyPolicy: AdaptiveSelectionEmptyPolicy
}): T | null {
  if (options.value !== undefined) {
    if (options.value === null && options.emptyPolicy === "keep-last") {
      return options.fallbackValue ?? options.defaultValue ?? null
    }
    return options.value
  }
  if (options.defaultValue !== undefined) {
    if (options.defaultValue === null && options.emptyPolicy === "keep-last") {
      return options.fallbackValue ?? null
    }
    return options.defaultValue
  }
  if (options.fallbackValue !== undefined) {
    return options.fallbackValue
  }
  throw new Error(
    "[shadcn-extended] useAdaptiveSelection: uncontrolled usage requires either `defaultValue` or `fallbackValue` to prevent Base UI Tabs uncontrolled-to-controlled flips.",
  )
}

/**
 * Strictly typed Selection Reconciliation hook for unmodified stock `Tabs` and
 * `Accordion` pairs across Breakpoints (`T extends string | number`).
 *
 * Enforces mandatory `defaultValue` or `fallbackValue` when uncontrolled,
 * reconciles collapsed Accordion (`[]`) and multi-expanded Accordion (`T[]`)
 * states via `emptyPolicy` and `multiPolicy`, and honors synchronous
 * `details.isCanceled` vetoes before uncontrolled state mutation.
 */
export function useAdaptiveSelection<T extends AdaptiveSelectionValue>(
  defaultValue: T,
): UseAdaptiveSelectionResult<T, "keep-last">
export function useAdaptiveSelection<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
>(
  options: UseAdaptiveSelectionOptions<T, TEmpty>,
): UseAdaptiveSelectionResult<T, TEmpty>
export function useAdaptiveSelection<
  T extends AdaptiveSelectionValue,
  TEmpty extends AdaptiveSelectionEmptyPolicy = "keep-last",
>(
  optionsOrDefaultValue: T | UseAdaptiveSelectionOptions<T, TEmpty>,
): UseAdaptiveSelectionResult<T, TEmpty> {
  const options: UseAdaptiveSelectionOptions<T, TEmpty> =
    typeof optionsOrDefaultValue === "object" && optionsOrDefaultValue !== null
      ? optionsOrDefaultValue
      : ({
          defaultValue: optionsOrDefaultValue,
        } as UseAdaptiveSelectionOptions<T, TEmpty>)
  const emptyPolicy: AdaptiveSelectionEmptyPolicy =
    options.emptyPolicy ?? "keep-last"
  const multiPolicy: AdaptiveSelectionMultiPolicy =
    options.multiPolicy ?? "single"
  const isControlled = options.value !== undefined

  const initialSingle = resolveInitialSingleValue({
    value: options.value as T | null | undefined,
    defaultValue: options.defaultValue as T | null | undefined,
    fallbackValue: options.fallbackValue,
    emptyPolicy,
  })

  const [uncontrolledSingle, setUncontrolledSingle] = useState<T | null>(
    initialSingle,
  )
  const [lastNonNull, setLastNonNull] = useState<T | null>(
    initialSingle ?? options.fallbackValue ?? null,
  )
  const [accordionValuesState, setAccordionValuesState] = useState<T[]>(() =>
    initialSingle !== null ? [initialSingle] : [],
  )

  const rawControlled = isControlled
    ? (options.value as T | null)
    : uncontrolledSingle

  const effectiveLastNonNull: T | null =
    rawControlled !== null
      ? rawControlled
      : (lastNonNull ?? options.fallbackValue ?? null)
  if (rawControlled !== null && !Object.is(lastNonNull, rawControlled)) {
    setLastNonNull(rawControlled)
  }

  const resolvedSingle: T | null =
    rawControlled !== null
      ? rawControlled
      : emptyPolicy === "allow-null"
        ? null
        : effectiveLastNonNull

  const [pendingControlledAccordion, setPendingControlledAccordion] = useState<{
    readonly expectedValue: T | null
    readonly accordionValues: T[]
  } | null>(null)

  const [prevControlledValue, setPrevControlledValue] = useState<
    T | null | undefined
  >(isControlled ? rawControlled : undefined)
  const [prevMultiPolicy, setPrevMultiPolicy] = useState(multiPolicy)

  let nextAccordionValues = accordionValuesState
  if (isControlled && !Object.is(prevControlledValue, rawControlled)) {
    setPrevControlledValue(rawControlled)
    if (pendingControlledAccordion !== null) {
      setPendingControlledAccordion(null)
    }
    const reconciled =
      multiPolicy === "preserve-on-return" &&
      pendingControlledAccordion !== null &&
      Object.is(pendingControlledAccordion.expectedValue, rawControlled)
        ? areArraysEqual(
            nextAccordionValues,
            pendingControlledAccordion.accordionValues,
          )
          ? null
          : pendingControlledAccordion.accordionValues
        : reconcileAccordionValues(
            nextAccordionValues,
            rawControlled,
            multiPolicy,
            emptyPolicy === "allow-null",
          )
    if (reconciled !== null) {
      nextAccordionValues = reconciled
    }
  }

  if (prevMultiPolicy !== multiPolicy) {
    setPrevMultiPolicy(multiPolicy)
    if (multiPolicy === "single") {
      if (pendingControlledAccordion !== null) {
        setPendingControlledAccordion(null)
      }
      if (nextAccordionValues.length > 1) {
        nextAccordionValues = resolvedSingle !== null ? [resolvedSingle] : []
      }
    }
  }

  if (nextAccordionValues !== accordionValuesState) {
    setAccordionValuesState(nextAccordionValues)
  }

  useIsomorphicLayoutEffect(() => {
    if (pendingControlledAccordion === null) {
      return
    }
    const scheduled = pendingControlledAccordion
    return scheduleDoubleAnimationFrame(() => {
      setPendingControlledAccordion((current) =>
        current === scheduled ? null : current,
      )
    })
  }, [pendingControlledAccordion])

  const snapshot = {
    emptyPolicy,
    multiPolicy,
    isControlled,
    resolvedSingle,
    effectiveLastNonNull,
    accordionValues: accordionValuesState,
    onValueChange: options.onValueChange as
      | ((
          value: T | null,
          details: AdaptiveSelectionChangeEventDetails,
        ) => void)
      | undefined,
  }
  const latestRef = useRef(snapshot)

  useIsomorphicLayoutEffect(() => {
    latestRef.current = snapshot
  })

  const commitSingleSelection = useCallback(
    (
      requestedNext: T | null,
      details: AdaptiveSelectionChangeEventDetails,
      nextAccordionOverride?: readonly T[],
    ) => {
      const latest = latestRef.current
      const reconciled: T | null =
        requestedNext !== null
          ? requestedNext
          : latest.emptyPolicy === "allow-null"
            ? null
            : latest.effectiveLastNonNull

      const singleChanged = !Object.is(reconciled, latest.resolvedSingle)

      if (singleChanged) {
        const nextPending =
          latest.isControlled &&
          latest.multiPolicy === "preserve-on-return" &&
          nextAccordionOverride !== undefined
            ? {
                expectedValue: reconciled,
                accordionValues: dedupeValues(nextAccordionOverride),
              }
            : null
        setPendingControlledAccordion(nextPending)
        try {
          latest.onValueChange?.(reconciled, details)
        } catch (error) {
          setPendingControlledAccordion(null)
          throw error
        }
        if (details.isCanceled) {
          setPendingControlledAccordion(null)
          return
        }
      } else {
        setPendingControlledAccordion(null)
      }

      if (nextAccordionOverride !== undefined) {
        if (!latest.isControlled || !singleChanged) {
          const normalized = dedupeValues(nextAccordionOverride)
          if (!areArraysEqual(latest.accordionValues, normalized)) {
            setAccordionValuesState(normalized)
          }
        }
      } else if (!latest.isControlled) {
        const nextAccordion = reconcileAccordionValues(
          latest.accordionValues,
          reconciled,
          latest.multiPolicy,
          true,
        )
        if (nextAccordion !== null) {
          setAccordionValuesState(nextAccordion)
        }
      }

      if (!latest.isControlled && singleChanged) {
        setUncontrolledSingle(reconciled)
        if (reconciled !== null) {
          setLastNonNull(reconciled)
        }
      }
    },
    [],
  )

  const setValue = useCallback(
    (next: AdaptiveSelectionResolvedValue<T, TEmpty>) => {
      const details = createSyntheticSelectionDetails()
      commitSingleSelection(next as T | null, details)
    },
    [commitSingleSelection],
  )

  const getTabsProps = useCallback(
    (
      overrides?: AdaptiveTabsPropsOverrides<T>,
    ): AdaptiveTabsProps<T, TEmpty> => {
      const callerOnValueChange = overrides?.onValueChange
      const { onValueChange: _ignored, ...restOverrides } = overrides ?? {}
      return {
        ...restOverrides,
        value: resolvedSingle as AdaptiveSelectionResolvedValue<T, TEmpty>,
        onValueChange(nextRawValue, eventDetails) {
          const details: AdaptiveSelectionChangeEventDetails =
            eventDetails ?? createSyntheticSelectionDetails()
          const nextValue = (nextRawValue ?? null) as T | null
          callerOnValueChange?.(nextValue, details)
          if (details.isCanceled) {
            return
          }
          commitSingleSelection(nextValue, details)
        },
      }
    },
    [commitSingleSelection, resolvedSingle],
  )

  const getAccordionProps = useCallback(
    (
      overrides?: AdaptiveAccordionPropsOverrides<T>,
    ): AdaptiveAccordionProps<T> => {
      const callerOnValueChange = overrides?.onValueChange
      const resolvedMultiple =
        overrides?.multiple ?? multiPolicy === "preserve-on-return"
      const {
        onValueChange: _ignored,
        multiple: _ignoredMultiple,
        ...restOverrides
      } = overrides ?? {}
      return {
        ...restOverrides,
        value: accordionValuesState,
        multiple: resolvedMultiple,
        onValueChange(nextValuesRaw, eventDetails) {
          const details: AdaptiveSelectionChangeEventDetails =
            eventDetails ?? createSyntheticSelectionDetails()
          const latest = latestRef.current
          const nextValues = dedupeValues(nextValuesRaw)
          callerOnValueChange?.(nextValues, details)
          if (details.isCanceled) {
            return
          }

          const pickedPrimary = pickPrimaryFromAccordionChange(
            latest.accordionValues,
            nextValues,
            latest.resolvedSingle,
          )

          const reconciledAccordion: T[] =
            latest.multiPolicy === "preserve-on-return"
              ? nextValues
              : pickedPrimary !== null
                ? [pickedPrimary]
                : []

          if (pickedPrimary === null && latest.emptyPolicy === "keep-last") {
            setPendingControlledAccordion(null)
            if (!areArraysEqual(latest.accordionValues, reconciledAccordion)) {
              setAccordionValuesState(reconciledAccordion)
            }
            return
          }

          commitSingleSelection(pickedPrimary, details, reconciledAccordion)
        },
      }
    },
    [accordionValuesState, commitSingleSelection, multiPolicy],
  )

  const tabs = useMemo(() => getTabsProps(), [getTabsProps])
  const accordion = useMemo(() => getAccordionProps(), [getAccordionProps])

  return {
    value: resolvedSingle as AdaptiveSelectionResolvedValue<T, TEmpty>,
    accordionValue: accordionValuesState,
    setValue,
    tabs,
    accordion,
    getTabsProps,
    getAccordionProps,
  }
}
