"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
  type Ref,
  type RefObject,
} from "react"

import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const NOOP = () => {}

export interface ResolvePickerFormTargetOptions {
  readonly formAttr?: string | undefined
  readonly proxies: Iterable<HTMLInputElement>
  readonly fallbackElement?: HTMLElement | null | undefined
  readonly getElementById?: ((id: string) => Element | null) | undefined
}

function isFormElementLike(node: unknown): node is HTMLFormElement {
  if (node === null || typeof node !== "object") {
    return false
  }
  if (
    typeof HTMLFormElement !== "undefined" &&
    node instanceof HTMLFormElement
  ) {
    return true
  }
  return (node as { readonly tagName?: unknown }).tagName === "FORM"
}

/**
 * Resolves the owning `<form>` honoring strict HTML `form` attribute semantics:
 * - `formAttr` omitted (`undefined`) -> nearest ancestor `<form>` (via proxy or fallback)
 * - `formAttr === ""` -> dissociated (`null`, never falls back to ancestor `<form>`)
 * - `formAttr === "id"` -> matching `<form>` by `id` (or `null` when absent)
 */
export function resolvePickerFormTarget({
  formAttr,
  proxies,
  fallbackElement,
  getElementById,
}: ResolvePickerFormTargetOptions): HTMLFormElement | null {
  if (formAttr !== undefined) {
    if (formAttr.length === 0) {
      return null
    }
    const lookup =
      getElementById ??
      (typeof document !== "undefined"
        ? (id: string) => document.getElementById(id)
        : undefined)
    const byId = lookup?.(formAttr) ?? null
    return isFormElementLike(byId) ? byId : null
  }

  for (const proxy of proxies) {
    if (proxy.form !== null && proxy.form !== undefined) {
      return proxy.form
    }
  }

  if (fallbackElement !== null && fallbackElement !== undefined) {
    const closestForm = fallbackElement.closest("form")
    if (isFormElementLike(closestForm)) {
      return closestForm
    }
  }

  return null
}

/**
 * Determines whether a visible `<input>` can safely own partial-selection
 * custom validity on behalf of a hidden `PickerFormField` proxy (ADR-0014 §6,
 * Coding Standards §8). Returns `true` only when the visible input is
 * connected, participates in HTML constraint validation (`willValidate`), and
 * matches the proxy's exact `<form>` ownership.
 */
export function canDelegatePartialValidity(
  input: HTMLInputElement | null,
  proxy: HTMLInputElement | null,
): boolean {
  if (input === null || proxy === null) {
    return false
  }
  if (!input.isConnected || !input.willValidate) {
    return false
  }
  if (proxy.form !== null) {
    return input.form === proxy.form
  }
  if (proxy.hasAttribute("form")) {
    return false
  }
  return input.form === null
}

/**
 * Attaches a single passive native `<form>` `reset` listener using
 * `setTimeout(0)` with full cleanup and `!event.defaultPrevented` gating.
 */
export function attachPickerFormResetListener(
  targetForm: HTMLFormElement,
  onReset: () => void,
): () => void {
  let active = true
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>()

  const handleReset = (event: Event) => {
    const timerId = setTimeout(() => {
      pendingTimers.delete(timerId)
      if (!active || event.defaultPrevented) {
        return
      }
      onReset()
    }, 0)
    pendingTimers.add(timerId)
  }

  targetForm.addEventListener("reset", handleReset, { passive: true })

  return () => {
    active = false
    for (const timerId of pendingTimers) {
      clearTimeout(timerId)
    }
    pendingTimers.clear()
    targetForm.removeEventListener("reset", handleReset)
  }
}

export interface PickerFormResetContext<TValue> {
  readonly isControlled: boolean
  readonly initialDefaultValue: TValue
}

export interface UsePickerFormFieldOptions<TValue> {
  readonly form?: string | undefined
  readonly isControlled: boolean
  readonly defaultValue: TValue
  readonly emptyValue: TValue
  readonly fallbackElementRef?: RefObject<HTMLElement | null> | undefined
  readonly resetCommittedValue?: ((nextValue: TValue) => void) | undefined
  readonly discardPendingInputs?: (() => void) | undefined
  readonly onFormReset?:
    ((context: PickerFormResetContext<TValue>) => void) | undefined
}

export interface PickerFormFieldController<TValue = unknown> {
  readonly form: string | undefined
  readonly initialDefaultValueRef: RefObject<TValue>
  readonly registerProxy: (node: HTMLInputElement | null) => () => void
  readonly getProxyNodes: () => readonly HTMLInputElement[]
}

export function usePickerFormField<TValue>({
  form,
  isControlled,
  defaultValue,
  emptyValue,
  fallbackElementRef,
  resetCommittedValue,
  discardPendingInputs,
  onFormReset,
}: UsePickerFormFieldOptions<TValue>): PickerFormFieldController<TValue> {
  const initialDefaultValueRef = useRef<TValue>(
    defaultValue !== undefined ? defaultValue : emptyValue,
  )
  const proxyNodesRef = useRef<Set<HTMLInputElement>>(new Set())
  const attachedFormRef = useRef<HTMLFormElement | null>(null)
  const hasMountedFormEffectRef = useRef(false)
  const formAttrRef = useRef(form)
  const fallbackRefRef = useRef(fallbackElementRef)
  useIsomorphicLayoutEffect(() => {
    formAttrRef.current = form
    fallbackRefRef.current = fallbackElementRef
  }, [fallbackElementRef, form])
  const [proxyVersion, setProxyVersion] = useState(0)

  const syncProxyFormTarget = useCallback(() => {
    if (!hasMountedFormEffectRef.current) {
      return
    }
    const nextForm = resolvePickerFormTarget({
      formAttr: formAttrRef.current,
      proxies: proxyNodesRef.current,
      fallbackElement: fallbackRefRef.current?.current ?? null,
    })
    if (nextForm !== attachedFormRef.current) {
      setProxyVersion((prev) => prev + 1)
    }
  }, [])

  const registerProxy = useCallback(
    (node: HTMLInputElement | null) => {
      if (node === null) {
        return NOOP
      }
      const set = proxyNodesRef.current
      if (!set.has(node)) {
        set.add(node)
        syncProxyFormTarget()
      }
      return () => {
        if (set.delete(node)) {
          syncProxyFormTarget()
        }
      }
    },
    [syncProxyFormTarget],
  )

  const getProxyNodes = useCallback(() => Array.from(proxyNodesRef.current), [])

  const handleNativeFormReset = useEffectEvent(() => {
    discardPendingInputs?.()
    if (isControlled) {
      // Controlled: re-derive display from controlled value without mutating
      // `initialDefaultValueRef`.
      onFormReset?.({
        isControlled: true,
        initialDefaultValue: initialDefaultValueRef.current,
      })
      return
    }
    const baseline = initialDefaultValueRef.current
    resetCommittedValue?.(baseline)
    onFormReset?.({
      isControlled: false,
      initialDefaultValue: baseline,
    })
  })

  useEffect(() => {
    hasMountedFormEffectRef.current = true
    const targetForm = resolvePickerFormTarget({
      formAttr: form,
      proxies: proxyNodesRef.current,
      fallbackElement: fallbackElementRef?.current ?? null,
    })
    attachedFormRef.current = targetForm
    if (targetForm === null) {
      return
    }
    return attachPickerFormResetListener(targetForm, handleNativeFormReset)
  }, [fallbackElementRef, form, proxyVersion])

  return useMemo<PickerFormFieldController<TValue>>(
    () => ({
      form,
      initialDefaultValueRef,
      registerProxy,
      getProxyNodes,
    }),
    [form, getProxyNodes, registerProxy],
  )
}

export interface PickerFormFieldProps {
  readonly controller?: PickerFormFieldController | undefined
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly value: string
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly required?: boolean | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly focusTargetRef?: RefObject<HTMLElement | null> | undefined
  readonly dataSlot?: string | undefined
  readonly onInvalid?:
    ((event: FormEvent<HTMLInputElement>) => void) | undefined
  readonly onFocus?: ((event: FocusEvent<HTMLInputElement>) => void) | undefined
}

export function PickerFormField({
  controller,
  name,
  form,
  value,
  disabled,
  readOnly,
  required,
  inputRef,
  focusTargetRef,
  dataSlot = "picker-form-field",
  onInvalid,
  onFocus,
}: PickerFormFieldProps) {
  const registerProxy = controller?.registerProxy
  const proxyCallbackRef = useCallback(
    (node: HTMLInputElement | null) => {
      if (registerProxy === undefined) {
        return
      }
      return registerProxy(node)
    },
    [registerProxy],
  )
  const mergedRef = useMergedRefs(proxyCallbackRef, inputRef)
  const resolvedForm = form ?? controller?.form

  const handleInvalid = (event: FormEvent<HTMLInputElement>) => {
    onInvalid?.(event)
    if (!event.defaultPrevented) {
      focusTargetRef?.current?.focus()
    }
  }

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    onFocus?.(event)
    if (!event.defaultPrevented) {
      focusTargetRef?.current?.focus()
    }
  }

  return (
    <input
      ref={mergedRef}
      type="text"
      data-slot={dataSlot}
      name={name}
      form={resolvedForm}
      value={value}
      onChange={NOOP}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none sr-only"
      onInvalid={handleInvalid}
      onFocus={handleFocus}
    />
  )
}
