"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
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

export interface PickerFieldContextValue {
  readonly active: boolean
  readonly name: string | undefined
  readonly disabled: boolean
  readonly invalid: boolean
  readonly touched: boolean
  readonly dirty: boolean
  readonly focused: boolean
  readonly valid: boolean | null
  readonly ariaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly controlId: string | undefined
  readonly validationInputRef: Ref<HTMLInputElement> | undefined
  readonly onFocus: (() => void) | undefined
  readonly onBlur: (() => void) | undefined
}

const INACTIVE_PICKER_FIELD_CONTEXT: PickerFieldContextValue = Object.freeze({
  active: false,
  name: undefined,
  disabled: false,
  invalid: false,
  touched: false,
  dirty: false,
  focused: false,
  valid: null,
  ariaInvalid: undefined,
  ariaLabelledBy: undefined,
  ariaDescribedBy: undefined,
  controlId: undefined,
  validationInputRef: undefined,
  onFocus: undefined,
  onBlur: undefined,
})

const PickerFieldContext = createContext<PickerFieldContextValue>(
  INACTIVE_PICKER_FIELD_CONTEXT,
)

export function usePickerFieldContext(): PickerFieldContextValue {
  return use(PickerFieldContext)
}

export interface PickerFieldIsolationProps {
  readonly children: ReactNode
}

/**
 * Zero-DOM `<Field.Root>` boundary isolating inner controls (such as
 * `<InputGroupInput>`, inert `<Select>`, or staged `<Select>`/`<Combobox.Root>`)
 * from enclosing Base UI `<Field.Root>` `name`, `disabled`, dirty, filled, and
 * validation registration while preserving direct-child CSS selectors
 * (for example `InputGroup`'s `[&>input]`).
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

function PickerFieldRenderChildren({
  render,
}: {
  readonly render: (fieldContext: PickerFieldContextValue) => ReactNode
}) {
  return <>{render(usePickerFieldContext())}</>
}

interface PickerFieldBridgeProviderProps {
  readonly name: string | undefined
  readonly disabled: boolean
  readonly invalid: boolean
  readonly touched: boolean
  readonly dirty: boolean
  readonly focused: boolean
  readonly valid: boolean | null
  readonly committedValue: string
  readonly ariaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly controlId: string | undefined
  readonly validationInputRef: Ref<HTMLInputElement> | undefined
  readonly controlOnFocus: ComponentProps<"input">["onFocus"]
  readonly controlOnBlur: ComponentProps<"input">["onBlur"]
  readonly children:
    ReactNode | ((fieldContext: PickerFieldContextValue) => ReactNode)
}

function PickerFieldBridgeProvider({
  name,
  disabled,
  invalid,
  touched,
  dirty,
  focused,
  valid,
  committedValue,
  ariaInvalid,
  ariaLabelledBy,
  ariaDescribedBy,
  controlId,
  validationInputRef,
  controlOnFocus,
  controlOnBlur,
  children,
}: PickerFieldBridgeProviderProps) {
  const validationInputElRef = useRef<HTMLInputElement | null>(null)
  const captureValidationInputRef = useCallback(
    (node: HTMLInputElement | null) => {
      validationInputElRef.current = node
    },
    [],
  )
  const mergedValidationInputRef = useMergedRefs<HTMLInputElement>(
    captureValidationInputRef,
    validationInputRef,
  )

  const bridgeHandlersRef = useRef({
    committedValue,
    controlOnFocus,
    controlOnBlur,
  })
  useIsomorphicLayoutEffect(() => {
    bridgeHandlersRef.current = {
      committedValue,
      controlOnFocus,
      controlOnBlur,
    }
  })

  const handleFieldFocus = useCallback(() => {
    const { controlOnFocus: onFocus, committedValue: currentValue } =
      bridgeHandlersRef.current
    if (onFocus === undefined) {
      return
    }
    const currentTarget =
      validationInputElRef.current ??
      ({ value: currentValue } as HTMLInputElement)
    onFocus({ currentTarget } as FocusEvent<HTMLInputElement>)
  }, [])

  const handleFieldBlur = useCallback(() => {
    const { controlOnBlur: onBlur, committedValue: currentValue } =
      bridgeHandlersRef.current
    if (onBlur === undefined) {
      return
    }
    const currentTarget =
      validationInputElRef.current ??
      ({ value: currentValue } as HTMLInputElement)
    onBlur({ currentTarget } as FocusEvent<HTMLInputElement>)
  }, [])

  const value = useMemo<PickerFieldContextValue>(
    () => ({
      active: true,
      name,
      disabled,
      invalid,
      touched,
      dirty,
      focused,
      valid,
      ariaInvalid,
      ariaLabelledBy,
      ariaDescribedBy,
      controlId,
      validationInputRef: mergedValidationInputRef,
      onFocus: handleFieldFocus,
      onBlur: handleFieldBlur,
    }),
    [
      ariaDescribedBy,
      ariaInvalid,
      ariaLabelledBy,
      controlId,
      dirty,
      disabled,
      focused,
      handleFieldBlur,
      handleFieldFocus,
      invalid,
      mergedValidationInputRef,
      name,
      touched,
      valid,
    ],
  )

  return (
    <PickerFieldContext value={value}>
      <PickerFieldIsolation>
        {typeof children === "function" ? (
          <PickerFieldRenderChildren render={children} />
        ) : (
          children
        )}
      </PickerFieldIsolation>
    </PickerFieldContext>
  )
}

export interface PickerFieldBoundaryProps {
  readonly active: boolean
  readonly id?: string | undefined
  readonly name?: string | undefined
  readonly disabled?: boolean | undefined
  readonly value: string
  readonly children:
    ReactNode | ((fieldContext: PickerFieldContextValue) => ReactNode)
}

/**
 * Bridges an outer Base UI `<Field.Root>` onto a picker's committed value
 * whenever `active` is `true` (adapted Drawer/Sheet Surfaces or `"staged"`
 * Selection Commit mode), while isolating inner Base UI controls so uncommitted
 * Staged Drafts never leak dirty/filled/validity state or duplicate `FormData`.
 *
 * When `active` is `false`, renders `children` directly without mounting a
 * `<Field.Control>` or isolation boundary so native Base UI roots (`<Select>`,
 * `<Combobox.Root>`) integrate with `<Field.Root>` natively.
 */
export function PickerFieldBoundary({
  active,
  id,
  name,
  disabled = false,
  value,
  children,
}: PickerFieldBoundaryProps) {
  if (!active) {
    return (
      <>
        {typeof children === "function"
          ? children(INACTIVE_PICKER_FIELD_CONTEXT)
          : children}
      </>
    )
  }

  return (
    <Field.Control
      id={id}
      name={name}
      disabled={disabled}
      value={value}
      render={(controlProps, fieldState) => {
        const inputControlProps = controlProps as ComponentProps<"input">
        const resolvedControlId = id ?? inputControlProps.id
        const isInvalid =
          fieldState.valid === false ||
          inputControlProps["aria-invalid"] === true ||
          inputControlProps["aria-invalid"] === "true"
        return (
          <PickerFieldBridgeProvider
            name={inputControlProps.name}
            disabled={Boolean(inputControlProps.disabled)}
            invalid={isInvalid}
            touched={fieldState.touched}
            dirty={fieldState.dirty}
            focused={fieldState.focused}
            valid={fieldState.valid}
            committedValue={value}
            ariaInvalid={inputControlProps["aria-invalid"]}
            ariaLabelledBy={inputControlProps["aria-labelledby"]}
            ariaDescribedBy={inputControlProps["aria-describedby"]}
            controlId={resolvedControlId}
            validationInputRef={
              controlProps.ref as Ref<HTMLInputElement> | undefined
            }
            controlOnFocus={inputControlProps.onFocus}
            controlOnBlur={inputControlProps.onBlur}
          >
            {children}
          </PickerFieldBridgeProvider>
        )
      }}
    />
  )
}

export function computeCommittedProxyValue(
  values: readonly string[],
  multiple = false,
): string {
  if (!multiple) {
    return values[0] ?? ""
  }
  if (values.length === 0) {
    return ""
  }
  const joined = values.join(",")
  return joined.length > 0 ? joined : "1"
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
  const fieldCtx = usePickerFieldContext()
  const shouldInheritFieldName =
    inheritFieldName === true ||
    (inheritFieldName !== false && fieldCtx.active && name === undefined)
  const effectiveName = shouldInheritFieldName ? (fieldCtx.name ?? name) : name
  const effectiveDisabled = fieldCtx.disabled || Boolean(disabled)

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
    shouldInheritFieldName ? fieldCtx.validationInputRef : undefined,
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
    fieldCtx.active ||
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
      {...(fieldCtx.active && fieldCtx.invalid
        ? {
            "aria-invalid": fieldCtx.ariaInvalid ?? true,
            "data-invalid": "",
          }
        : {})}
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

export interface PickerCommittedFormProxyProps {
  readonly controller?: PickerFormFieldController | undefined
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly autoComplete?: string | undefined
  readonly multiple?: boolean | undefined
  readonly values: readonly string[]
  readonly validationValue?: string | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly required?: boolean | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly focusTargetRef?: RefObject<HTMLElement | null> | undefined
  readonly onFocusTarget?: (() => void) | undefined
  readonly onInvalid?:
    ((event: FormEvent<HTMLInputElement>) => void) | undefined
  readonly onFocus?: ((event: FocusEvent<HTMLInputElement>) => void) | undefined
  readonly onAutofill?:
    | ((nextText: string, event: ChangeEvent<HTMLInputElement>) => void)
    | undefined
  readonly dataSlot?: string | undefined
}

/**
 * Unified committed-value `<form>` proxy supporting both single and `multiple`
 * choice pickers:
 * - Renders unmodified stock `<Input type="text" className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0" />`
 *   (nameless, isolated from duplicate `Field.Control` registration) for HTML
 *   `required` / `checkValidity()` / `onInvalid` / `onFocus` and outer
 *   `<Field.Root>` `validation.inputRef` integration.
 * - Renders `<input type="hidden">` submission entries using
 *   `effectiveName = fieldCtx.name ?? name` and
 *   `effectiveDisabled = fieldCtx.disabled || Boolean(disabled)`.
 */
export function PickerCommittedFormProxy({
  controller,
  name,
  form,
  autoComplete = "off",
  multiple = false,
  values,
  validationValue,
  disabled = false,
  readOnly = false,
  required = false,
  inputRef,
  focusTargetRef,
  onFocusTarget,
  onInvalid,
  onFocus,
  onAutofill,
  dataSlot = "picker-form-field",
}: PickerCommittedFormProxyProps) {
  const fieldCtx = usePickerFieldContext()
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
    fieldCtx.validationInputRef,
    proxyCallbackRef,
    inputRef,
  )

  const effectiveName = fieldCtx.name ?? name
  const effectiveDisabled = fieldCtx.disabled || disabled
  const resolvedForm = form ?? controller?.form
  const proxyValue =
    validationValue ?? computeCommittedProxyValue(values, multiple)

  const focusVisibleControl = () => {
    if (onFocusTarget !== undefined) {
      onFocusTarget()
      return
    }
    focusTargetRef?.current?.focus()
  }

  const handleInvalid = (event: FormEvent<HTMLInputElement>) => {
    onInvalid?.(event)
    if (!event.defaultPrevented) {
      focusVisibleControl()
    }
  }

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    onFocus?.(event)
    if (!event.defaultPrevented) {
      focusVisibleControl()
    }
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (
      event.nativeEvent?.defaultPrevented ||
      event.defaultPrevented ||
      effectiveDisabled ||
      readOnly ||
      multiple
    ) {
      return
    }
    onAutofill?.(event.currentTarget.value, event)
  }

  const validationInput = (
    <Input
      ref={mergedRef}
      type="text"
      data-slot={dataSlot}
      form={resolvedForm}
      autoComplete={autoComplete}
      value={proxyValue}
      onChange={handleChange}
      disabled={effectiveDisabled}
      readOnly={readOnly}
      required={required}
      tabIndex={-1}
      aria-hidden="true"
      className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0"
      onInvalid={handleInvalid}
      onFocus={handleFocus}
    />
  )

  return (
    <>
      <PickerFieldIsolation>{validationInput}</PickerFieldIsolation>
      {effectiveName !== undefined && !multiple && (
        <input
          type="hidden"
          name={effectiveName}
          form={resolvedForm}
          value={values[0] ?? ""}
          disabled={effectiveDisabled}
        />
      )}
      {effectiveName !== undefined &&
        multiple &&
        values.map((serialized, idx) => (
          <input
            key={`${serialized}-${idx}`}
            type="hidden"
            name={effectiveName}
            form={resolvedForm}
            value={serialized}
            disabled={effectiveDisabled}
          />
        ))}
    </>
  )
}
