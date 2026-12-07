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
  readonly ariaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly controlId: string | undefined
  readonly validationInputRef: Ref<HTMLInputElement> | undefined
}

const INACTIVE_PICKER_FIELD_CONTEXT: PickerFieldContextValue = Object.freeze({
  active: false,
  name: undefined,
  disabled: false,
  invalid: false,
  ariaInvalid: undefined,
  ariaLabelledBy: undefined,
  ariaDescribedBy: undefined,
  controlId: undefined,
  validationInputRef: undefined,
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

interface PickerFieldBridgeProviderProps {
  readonly name: string | undefined
  readonly disabled: boolean
  readonly invalid: boolean
  readonly ariaInvalid: ComponentProps<"input">["aria-invalid"]
  readonly ariaLabelledBy: string | undefined
  readonly ariaDescribedBy: string | undefined
  readonly controlId: string | undefined
  readonly validationInputRef: Ref<HTMLInputElement> | undefined
  readonly children:
    ReactNode | ((fieldContext: PickerFieldContextValue) => ReactNode)
}

function PickerFieldBridgeProvider({
  name,
  disabled,
  invalid,
  ariaInvalid,
  ariaLabelledBy,
  ariaDescribedBy,
  controlId,
  validationInputRef,
  children,
}: PickerFieldBridgeProviderProps) {
  const value = useMemo<PickerFieldContextValue>(
    () => ({
      active: true,
      name,
      disabled,
      invalid,
      ariaInvalid,
      ariaLabelledBy,
      ariaDescribedBy,
      controlId,
      validationInputRef,
    }),
    [
      ariaDescribedBy,
      ariaInvalid,
      ariaLabelledBy,
      controlId,
      disabled,
      invalid,
      name,
      validationInputRef,
    ],
  )

  return (
    <PickerFieldContext value={value}>
      <PickerFieldIsolation>
        {typeof children === "function" ? children(value) : children}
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
            ariaInvalid={inputControlProps["aria-invalid"]}
            ariaLabelledBy={inputControlProps["aria-labelledby"]}
            ariaDescribedBy={inputControlProps["aria-describedby"]}
            controlId={resolvedControlId}
            validationInputRef={
              controlProps.ref as Ref<HTMLInputElement> | undefined
            }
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
  const attachedFormRef = useRef<HTMLFormElement | null>(null)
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
    const nextForm = resolvePickerFormTarget({
      formAttr: formAttrRef.current,
      proxies: proxyNodesRef.current,
      fallbackElement:
        resolveFallbackRef.current?.() ??
        fallbackRefRef.current?.current ??
        null,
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
    const targetForm = resolvePickerFormTarget({
      formAttr: form,
      proxies: proxyNodesRef.current,
      fallbackElement:
        resolveFallbackRef.current?.() ?? fallbackElementRef?.current ?? null,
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

  const validationInput = (
    <Input
      ref={mergedRef}
      type="text"
      data-slot={dataSlot}
      form={resolvedForm}
      autoComplete={autoComplete}
      value={proxyValue}
      onChange={NOOP}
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
