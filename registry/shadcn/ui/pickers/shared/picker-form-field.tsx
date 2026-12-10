"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Field } from "@base-ui/react/field"

import { Input } from "@/components/ui/input"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const NOOP = () => {}

export interface PickerFieldIsolationProps {
  readonly children: ReactNode
}

/**
 * Zero-DOM `<Field.Root>` boundary isolating inner controls (such as
 * `<InputGroupInput>`) from enclosing Base UI `<Field.Root>` `name`, `disabled`,
 * dirty, filled, and validation registration while preserving direct-child CSS
 * selectors (for example `InputGroup`'s `[&>input]`).
 */
export function PickerFieldIsolation({ children }: PickerFieldIsolationProps) {
  return (
    <Field.Root
      name={undefined}
      disabled={false}
      render={() => <>{children}</>}
    />
  )
}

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

function resolveElementRootByIdLookup(
  element: Element | null | undefined,
): ((id: string) => Element | null) | undefined {
  if (element === null || element === undefined) {
    return undefined
  }
  const root =
    typeof element.getRootNode === "function" ? element.getRootNode() : null
  if (
    root !== null &&
    typeof (root as { readonly getElementById?: unknown }).getElementById ===
      "function"
  ) {
    const idRoot = root as unknown as {
      getElementById(id: string): Element | null
    }
    return (id: string) => idRoot.getElementById(id)
  }
  const doc = element.ownerDocument
  if (
    doc !== null &&
    doc !== undefined &&
    typeof doc.getElementById === "function"
  ) {
    return (id: string) => doc.getElementById(id)
  }
  return undefined
}

function resolveElementResetListenerRoot(
  element: Element | null | undefined,
): EventTarget | null {
  if (element === null || element === undefined) {
    return null
  }
  const root =
    typeof element.getRootNode === "function" ? element.getRootNode() : null
  if (
    root !== null &&
    root !== element &&
    typeof (root as EventTarget).addEventListener === "function"
  ) {
    return root
  }
  const doc = element.ownerDocument
  if (
    doc !== null &&
    doc !== undefined &&
    typeof doc.addEventListener === "function"
  ) {
    return doc
  }
  return null
}

function resolvePickerResetEventTarget({
  formAttr,
  proxies,
  fallbackElement,
}: Omit<ResolvePickerFormTargetOptions, "getElementById">): EventTarget | null {
  if (formAttr === "") {
    return null
  }
  for (const proxy of proxies) {
    const proxyRoot = resolveElementResetListenerRoot(proxy)
    if (proxyRoot !== null) {
      return proxyRoot
    }
  }
  const fallbackRoot = resolveElementResetListenerRoot(fallbackElement)
  if (fallbackRoot !== null) {
    return fallbackRoot
  }
  const targetForm = resolvePickerFormTarget({
    formAttr,
    proxies,
    fallbackElement,
  })
  if (targetForm !== null) {
    const formRoot = resolveElementResetListenerRoot(targetForm)
    if (formRoot !== null) {
      return formRoot
    }
    if (typeof targetForm.addEventListener === "function") {
      return targetForm
    }
  }
  if (
    typeof document !== "undefined" &&
    typeof document.addEventListener === "function"
  ) {
    return document
  }
  return null
}

/**
 * Resolves the owning `<form>` honoring strict HTML `form` attribute semantics:
 * - `formAttr` omitted (`undefined`) -> nearest ancestor `<form>` (via proxy or fallback)
 * - `formAttr === ""` -> dissociated (`null`, never falls back to ancestor `<form>`)
 * - `formAttr === "id"` -> matching `<form>` from mounted `proxy.form` or the
 *   owning `ShadowRoot` / `ownerDocument` before falling back to global `document`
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
    if (getElementById !== undefined) {
      const byId = getElementById(formAttr)
      return isFormElementLike(byId) ? byId : null
    }
    let proxyTreeLookup: ((id: string) => Element | null) | undefined
    for (const proxy of proxies) {
      const hasMatchingFormAttr =
        typeof proxy.getAttribute === "function"
          ? proxy.getAttribute("form") === formAttr
          : isFormElementLike(proxy.form) && proxy.form.id === formAttr
      if (hasMatchingFormAttr && isFormElementLike(proxy.form)) {
        return proxy.form
      }
      if (proxyTreeLookup === undefined) {
        proxyTreeLookup = resolveElementRootByIdLookup(proxy)
      }
    }
    const lookup =
      proxyTreeLookup ??
      resolveElementRootByIdLookup(fallbackElement) ??
      (typeof document !== "undefined"
        ? (id: string) => document.getElementById(id)
        : undefined)
    const byId = lookup?.(formAttr) ?? null
    return isFormElementLike(byId) ? byId : null
  }

  for (const proxy of proxies) {
    if (isFormElementLike(proxy.form)) {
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
 * shares the same non-null owning `<form>` as the proxy.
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
  return proxy.form !== null && input.form === proxy.form
}

function attachResetEventTargetListener(
  listenerTarget: EventTarget,
  shouldHandleEvent: (event: Event) => boolean,
  onReset: () => void,
  capture: boolean,
): () => void {
  let active = true
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>()

  const handleReset = (event: Event) => {
    if (!shouldHandleEvent(event)) {
      return
    }
    const timerId = setTimeout(() => {
      pendingTimers.delete(timerId)
      if (!active || event.defaultPrevented) {
        return
      }
      onReset()
    }, 0)
    pendingTimers.add(timerId)
  }

  listenerTarget.addEventListener(
    "reset",
    handleReset,
    capture ? { capture: true, passive: true } : { passive: true },
  )

  return () => {
    active = false
    for (const timerId of pendingTimers) {
      clearTimeout(timerId)
    }
    pendingTimers.clear()
    if (capture) {
      listenerTarget.removeEventListener("reset", handleReset, {
        capture: true,
      })
    } else {
      listenerTarget.removeEventListener("reset", handleReset)
    }
  }
}

/**
 * Attaches a single passive native `<form>` `reset` listener using
 * `setTimeout(0)` with full cleanup and `!event.defaultPrevented` gating.
 */
export function attachPickerFormResetListener(
  targetForm: HTMLFormElement,
  onReset: () => void,
): () => void {
  return attachResetEventTargetListener(targetForm, () => true, onReset, false)
}

function syncProxyInputDomValue(proxy: HTMLInputElement, value: string): void {
  if (proxy.value !== value) {
    proxy.value = value
  }
}

export interface PickerFormResetContext<TValue> {
  readonly isControlled: boolean
  readonly initialDefaultValue: TValue
}

export interface UsePickerFormFieldOptions<TValue = unknown> {
  readonly form?: string | undefined
  readonly isControlled?: boolean | undefined
  readonly defaultValue?: TValue | undefined
  readonly emptyValue?: TValue | undefined
  readonly fallbackElementRef?: RefObject<HTMLElement | null> | undefined
  readonly resolveFallbackElement?: (() => HTMLElement | null) | undefined
  readonly resetCommittedValue?: ((nextValue: TValue) => void) | undefined
  readonly discardPendingInputs?: (() => void) | undefined
  readonly getResetProxyValue?:
    | ((context: PickerFormResetContext<TValue>) => string | undefined)
    | undefined
  readonly onFormReset?:
    ((context: PickerFormResetContext<TValue>) => void) | undefined
}

export interface PickerFormFieldController<TValue = unknown> {
  readonly form: string | undefined
  readonly initialDefaultValueRef: RefObject<TValue>
  readonly registerProxy: (node: HTMLInputElement | null) => () => void
  readonly getProxyNodes: () => readonly HTMLInputElement[]
  readonly refreshFormTarget: () => void
}

export function usePickerFormField<TValue = unknown>({
  form,
  isControlled = false,
  defaultValue,
  emptyValue,
  fallbackElementRef,
  resolveFallbackElement,
  resetCommittedValue,
  discardPendingInputs,
  getResetProxyValue,
  onFormReset,
}: UsePickerFormFieldOptions<TValue>): PickerFormFieldController<TValue> {
  const initialDefaultValueRef = useRef<TValue>(
    (defaultValue !== undefined ? defaultValue : emptyValue) as TValue,
  )
  const proxyNodesRef = useRef<Set<HTMLInputElement>>(new Set())
  const attachedResetTargetRef = useRef<EventTarget | null>(null)
  const hasMountedFormEffectRef = useRef(false)
  const formAttrRef = useRef(form)
  const fallbackRefRef = useRef(fallbackElementRef)
  const resolveFallbackRef = useRef(resolveFallbackElement)
  useIsomorphicLayoutEffect(() => {
    formAttrRef.current = form
    fallbackRefRef.current = fallbackElementRef
    resolveFallbackRef.current = resolveFallbackElement
  }, [fallbackElementRef, form, resolveFallbackElement])
  const [proxyVersion, setProxyVersion] = useState(0)

  const syncProxyFormTarget = useCallback(() => {
    if (!hasMountedFormEffectRef.current) {
      return
    }
    const nextResetTarget = resolvePickerResetEventTarget({
      formAttr: formAttrRef.current,
      proxies: proxyNodesRef.current,
      fallbackElement:
        resolveFallbackRef.current?.() ??
        fallbackRefRef.current?.current ??
        null,
    })
    if (nextResetTarget !== attachedResetTargetRef.current) {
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
    const resetContext: PickerFormResetContext<TValue> = {
      isControlled,
      initialDefaultValue: initialDefaultValueRef.current,
    }
    if (!isControlled) {
      resetCommittedValue?.(resetContext.initialDefaultValue)
    }
    onFormReset?.(resetContext)
    const expectedProxyValue = getResetProxyValue?.(resetContext)
    if (expectedProxyValue !== undefined) {
      for (const proxy of proxyNodesRef.current) {
        syncProxyInputDomValue(proxy, expectedProxyValue)
      }
    }
  })

  useEffect(() => {
    hasMountedFormEffectRef.current = true
    const listenerTarget = resolvePickerResetEventTarget({
      formAttr: form,
      proxies: proxyNodesRef.current,
      fallbackElement:
        resolveFallbackRef.current?.() ?? fallbackElementRef?.current ?? null,
    })
    attachedResetTargetRef.current = listenerTarget
    if (listenerTarget === null) {
      return
    }
    return attachResetEventTargetListener(
      listenerTarget,
      (event) => {
        const currentForm = resolvePickerFormTarget({
          formAttr: formAttrRef.current,
          proxies: proxyNodesRef.current,
          fallbackElement:
            resolveFallbackRef.current?.() ??
            fallbackRefRef.current?.current ??
            null,
        })
        if (currentForm === null) {
          return false
        }
        return (
          event.target === currentForm ||
          (event.target === undefined && listenerTarget === currentForm)
        )
      },
      handleNativeFormReset,
      true,
    )
  }, [fallbackElementRef, form, proxyVersion])

  return useMemo<PickerFormFieldController<TValue>>(
    () => ({
      form,
      initialDefaultValueRef,
      registerProxy,
      getProxyNodes,
      refreshFormTarget: syncProxyFormTarget,
    }),
    [form, getProxyNodes, registerProxy, syncProxyFormTarget],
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
  readonly isolateField?: boolean | undefined
  readonly inheritFieldName?: boolean | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly proxyRef?: Ref<HTMLInputElement> | undefined
  readonly hasPartialValidityNeed?: boolean | undefined
  readonly focusTargetRef?: RefObject<HTMLElement | null> | undefined
  readonly dataSlot?: string | undefined
  readonly onInvalid?:
    ((event: FormEvent<HTMLInputElement>) => void) | undefined
  readonly onFocus?: ((event: FocusEvent<HTMLInputElement>) => void) | undefined
}

interface PickerFormFieldProbeInputProps {
  readonly controlRef: Ref<HTMLInputElement> | undefined
  readonly mergedRef: Ref<HTMLInputElement>
  readonly id: string | undefined
  readonly name: string | undefined
  readonly disabled: boolean
  readonly readOnly: boolean | undefined
  readonly value: string
  readonly dataSlot: string
  readonly ariaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly invalid: boolean
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly onInvalid: (event: FormEvent<HTMLInputElement>) => void
  readonly onFocus: (event: FocusEvent<HTMLInputElement>) => void
}

function PickerFormFieldProbeInput({
  controlRef,
  mergedRef,
  id,
  name,
  disabled,
  readOnly,
  value,
  dataSlot,
  ariaInvalid,
  invalid,
  ariaLabelledBy,
  ariaDescribedBy,
  onInvalid,
  onFocus,
}: PickerFormFieldProbeInputProps) {
  const combinedRef = useMergedRefs<HTMLInputElement>(controlRef, mergedRef)
  return (
    <PickerFieldIsolation>
      <Input
        ref={combinedRef}
        id={id}
        type="text"
        data-slot={dataSlot}
        name={name}
        value={value}
        onChange={NOOP}
        disabled={disabled}
        readOnly={readOnly}
        tabIndex={-1}
        aria-hidden="true"
        aria-labelledby={ariaLabelledBy}
        aria-describedby={ariaDescribedBy}
        {...(invalid
          ? {
              ...(ariaInvalid !== undefined
                ? { "aria-invalid": ariaInvalid }
                : !disabled
                  ? { "aria-invalid": true }
                  : {}),
              "data-invalid": "",
            }
          : {})}
        autoComplete="off"
        className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0"
        onInvalid={onInvalid}
        onFocus={onFocus}
      />
    </PickerFieldIsolation>
  )
}

export function PickerFormField({
  controller,
  name,
  form,
  value,
  disabled,
  readOnly,
  required,
  isolateField,
  inheritFieldName,
  inputRef,
  proxyRef,
  hasPartialValidityNeed,
  focusTargetRef,
  dataSlot = "picker-form-field",
  onInvalid,
  onFocus,
}: PickerFormFieldProps) {
  const effectiveName = name
  const effectiveDisabled = Boolean(disabled)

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
  const mergedRef = useMergedRefs<HTMLInputElement>(
    proxyCallbackRef,
    proxyRef,
    inputRef,
  )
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

  const hasExplicitOwnership =
    effectiveName !== undefined ||
    resolvedForm !== undefined ||
    Boolean(required) ||
    Boolean(hasPartialValidityNeed) ||
    inputRef !== undefined

  if (!hasExplicitOwnership) {
    if (inheritFieldName === false) {
      return null
    }
    return (
      <Field.Control
        value={value}
        render={(controlProps, fieldState) => {
          const inputControlProps = controlProps as ComponentProps<"input">
          const isFieldInvalid =
            fieldState.valid === false ||
            inputControlProps["aria-invalid"] === true ||
            inputControlProps["aria-invalid"] === "true"
          const hasOuterField =
            inputControlProps.name !== undefined ||
            Boolean(inputControlProps.disabled) ||
            isFieldInvalid ||
            inputControlProps["aria-labelledby"] !== undefined
          if (!hasOuterField) {
            return <></>
          }
          return (
            <PickerFormFieldProbeInput
              controlRef={controlProps.ref as Ref<HTMLInputElement> | undefined}
              mergedRef={mergedRef}
              id={inputControlProps.id}
              name={inputControlProps.name}
              disabled={
                Boolean(inputControlProps.disabled) || effectiveDisabled
              }
              readOnly={readOnly}
              value={value}
              dataSlot={dataSlot}
              ariaInvalid={inputControlProps["aria-invalid"]}
              invalid={isFieldInvalid}
              ariaLabelledBy={inputControlProps["aria-labelledby"]}
              ariaDescribedBy={inputControlProps["aria-describedby"]}
              onInvalid={handleInvalid}
              onFocus={handleFocus}
            />
          )
        }}
      />
    )
  }

  const inputElement = (
    <Input
      ref={mergedRef}
      type="text"
      data-slot={dataSlot}
      name={effectiveName}
      form={resolvedForm}
      value={value}
      onChange={NOOP}
      disabled={effectiveDisabled}
      readOnly={readOnly}
      required={required}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0"
      onInvalid={handleInvalid}
      onFocus={handleFocus}
    />
  )

  const shouldIsolate =
    isolateField ??
    (inheritFieldName === false ||
      (name !== undefined && inheritFieldName !== true))
  return shouldIsolate ? (
    <PickerFieldIsolation>{inputElement}</PickerFieldIsolation>
  ) : (
    inputElement
  )
}
