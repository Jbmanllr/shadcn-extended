"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type AriaAttributes,
  type ComponentProps,
  type FocusEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Field } from "@base-ui/react/field"
import { mergeProps } from "@base-ui/react/merge-props"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"
import { I18nProvider } from "react-aria-components/I18nProvider"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  useTemporalPickerController,
  type PickerFormFieldController,
  type TemporalChromeState,
  type TemporalCommitFlags,
  type TemporalCommitMode,
  type TemporalFooterActions,
  type TemporalHostState,
  type TemporalPickerConfig,
  type TemporalPickerProps,
  type TemporalPickerState,
} from "@/components/ui/shadcn-extended/temporal-picker-core"
import {
  IncompleteFieldContext,
  normalizeTemporalSpaces,
} from "@/components/ui/shadcn-extended/temporal-segments"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
} from "@/lib/react-utils"
import { useSyncedRenderElementId } from "@/lib/render-element-id"
import { NOOP, subscribeNoop } from "@/lib/runtime-primitives"

export type { TemporalPickerProps }

const RETURN_FALSE = () => false

const TemporalHostContext = createContext<TemporalHostState | null>(null)
const TemporalChromeContext = createContext<TemporalChromeState | null>(null)
const TemporalCommitModeContext = createContext<TemporalCommitMode | null>(null)
const TemporalCommitFlagsContext = createContext<TemporalCommitFlags | null>(
  null,
)
const TemporalCommitActionsContext =
  createContext<TemporalFooterActions | null>(null)
const TemporalContext = createContext<TemporalPickerState<
  unknown,
  unknown
> | null>(null)

function useTemporalHost(): TemporalHostState {
  return useRequiredContext(
    TemporalHostContext,
    "Picker parts",
    "their picker root",
  )
}

function useTemporalSlot(): string {
  return use(TemporalHostContext)?.slot ?? "picker"
}

function useTemporalChrome(): TemporalChromeState | null {
  return use(TemporalChromeContext)
}

function useTemporalCommitMode(): TemporalCommitMode {
  return useRequiredContext(
    TemporalCommitModeContext,
    "Picker parts",
    "their picker root",
  )
}

function useTemporalCommitFlags(): TemporalCommitFlags {
  return useRequiredContext(
    TemporalCommitFlagsContext,
    "Picker parts",
    "their picker root",
  )
}

function useTemporalCommitActions(): TemporalFooterActions {
  return useRequiredContext(
    TemporalCommitActionsContext,
    "Picker parts",
    "their picker root",
  )
}

export function useTemporalPicker<T, D>(): TemporalPickerState<T, D> {
  return useRequiredContext(
    TemporalContext,
    "Picker parts",
    "their picker root",
  ) as TemporalPickerState<T, D>
}

function usePickerTriggerId(explicitId?: string) {
  const { id, triggerIds } = useTemporalHost()
  const [token] = useState(() => Symbol("picker-trigger"))
  const claim = explicitId === undefined && id !== undefined
  useIsomorphicLayoutEffect(() => {
    if (claim) return triggerIds.register(token)
  }, [claim, token, triggerIds])
  const owns = useSyncExternalStore(
    claim ? triggerIds.subscribe : subscribeNoop,
    () => claim && triggerIds.owns(token),
    RETURN_FALSE,
  )
  return owns ? id : explicitId
}

function useRegisterPickerOverlayContent() {
  const { registerContent } = useTemporalHost()
  useIsomorphicLayoutEffect(registerContent, [registerContent])
}

/**
 * Single validation-alert owner preserving the `reportId` uniqueness invariant
 * between the closed-state form alert and open-state Content/Panel alerts.
 */
function TemporalValidationAlert({
  placement,
  report,
  messageRef,
}:
  | {
      readonly placement: "closed"
      readonly report: string | undefined
      readonly messageRef: RefObject<HTMLParagraphElement | null>
    }
  | {
      readonly placement: "open"
      readonly report?: undefined
      readonly messageRef?: undefined
    }) {
  const { error, reportId, open } = useTemporalPicker()

  if (placement === "closed") {
    if (!report || open) return null
    return (
      <p
        ref={messageRef}
        tabIndex={-1}
        role="alert"
        id={reportId}
        className="text-sm text-destructive"
      >
        {report}
      </p>
    )
  }

  if (!error || (reportId && !open)) return null
  return (
    <p role="alert" id={reportId} className="text-sm text-destructive">
      {error}
    </p>
  )
}

/** Keep an explicit name or a range bound independent of any outer Field. */
function PickerFieldIsolation({ children }: { readonly children: ReactNode }) {
  return (
    <Field.Root
      name={undefined}
      disabled={false}
      render={() => <>{children}</>}
    />
  )
}

interface PickerFormFieldProps {
  readonly controller?: PickerFormFieldController
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly value: string
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly required?: boolean
  readonly inheritFieldName?: boolean | undefined
  readonly error?: string | undefined
  readonly onFocus?: ComponentProps<"input">["onFocus"]
}

function ProxyInput({
  controlRef,
  controller,
  error,
  ...props
}: ComponentProps<"input"> & {
  readonly controlRef?: Ref<HTMLInputElement> | undefined
  readonly controller: PickerFormFieldProps["controller"]
  readonly error: string | undefined
}) {
  const validate = useCallback(
    (node: HTMLInputElement | null) => {
      node?.setCustomValidity(error ?? "")
    },
    [error],
  )
  const ref = useMergedRefs<HTMLInputElement>(controller, controlRef, validate)
  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      data-slot="picker-form-field"
      onChange={NOOP}
      tabIndex={-1}
      aria-hidden="true"
      autoComplete="off"
      className="pointer-events-none sr-only m-0 top-0 left-0 size-px border-0 p-0"
    />
  )
}

function PickerFormField({
  controller,
  error,
  inheritFieldName = true,
  ...props
}: PickerFormFieldProps) {
  const input = { ...props, controller, error }
  if (props.name !== undefined || !inheritFieldName) {
    if (
      props.name === undefined &&
      props.form === undefined &&
      !props.required &&
      !error
    ) {
      return null
    }
    return (
      <PickerFieldIsolation>
        <ProxyInput {...input} />
      </PickerFieldIsolation>
    )
  }
  if (props.form !== undefined || props.required || error) {
    return <ProxyInput {...input} />
  }

  // With no explicit owner, probe Field.Control before mounting an input.
  // An unnamed standalone picker still resets via its trigger or inline panel.
  return (
    <Field.Control
      value={props.value}
      render={(controlProps, state) => {
        const control = controlProps as ComponentProps<"input">
        const invalid =
          state.valid === false ||
          control["aria-invalid"] === true ||
          control["aria-invalid"] === "true"
        if (
          control.name === undefined &&
          !control.disabled &&
          !invalid &&
          control["aria-labelledby"] === undefined
        )
          return <></>
        return (
          <PickerFieldIsolation>
            <ProxyInput
              {...input}
              controlRef={control.ref}
              id={control.id}
              name={control.name}
              disabled={Boolean(control.disabled || props.disabled)}
              aria-labelledby={control["aria-labelledby"]}
              aria-describedby={control["aria-describedby"]}
              aria-invalid={
                invalid
                  ? (control["aria-invalid"] ?? !control.disabled)
                  : undefined
              }
              data-invalid={invalid ? "" : undefined}
            />
          </PickerFieldIsolation>
        )
      }}
    />
  )
}

function TemporalPickerFormFields({
  report,
  messageRef,
  invalid,
  serialized,
  name,
  startName,
  endName,
  controller,
  form,
  disabled,
  readOnly,
  required,
  onFocus,
}: {
  readonly report: string | undefined
  readonly messageRef: RefObject<HTMLParagraphElement | null>
  readonly invalid: string | undefined
  readonly serialized: string | readonly [string, string]
  readonly name?: string
  readonly startName?: string
  readonly endName?: string
  readonly controller: PickerFormFieldController
  readonly form?: string
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly onFocus: (event: FocusEvent<HTMLInputElement>) => void
}) {
  const isRange = typeof serialized !== "string"
  const commonFormProps = {
    controller,
    form,
    disabled,
    readOnly,
    required,
    onFocus,
  }

  return (
    <>
      <TemporalValidationAlert
        placement="closed"
        report={report}
        messageRef={messageRef}
      />
      <PickerFormField
        {...commonFormProps}
        error={invalid}
        inheritFieldName={!isRange}
        name={isRange ? startName : name}
        value={isRange ? serialized[0] : serialized}
      />
      {isRange && (
        <PickerFormField
          {...commonFormProps}
          name={endName}
          value={serialized[1]}
          inheritFieldName={false}
        />
      )}
    </>
  )
}

export function TemporalPicker<T, D>({
  children,
  name,
  startName,
  endName,
  form,
  ...config
}: TemporalPickerConfig<T, D>) {
  const {
    locale,
    disabled = false,
    readOnly = false,
    required = false,
  } = config
  const {
    host,
    chrome,
    mode,
    flags,
    actions,
    context,
    popover,
    registerIncomplete,
    formFields,
  } = useTemporalPickerController(config)

  const picker = (
    <TemporalHostContext value={host}>
      <TemporalChromeContext value={chrome}>
        <TemporalCommitModeContext value={mode}>
          <TemporalCommitFlagsContext value={flags}>
            <TemporalCommitActionsContext value={actions}>
              <TemporalContext
                value={context as TemporalPickerState<unknown, unknown>}
              >
                <Popover
                  open={popover.open}
                  onOpenChange={popover.onOpenChange}
                  actionsRef={popover.actionsRef}
                >
                  <IncompleteFieldContext value={registerIncomplete}>
                    {children}
                  </IncompleteFieldContext>
                  <TemporalPickerFormFields
                    report={formFields.report}
                    messageRef={formFields.messageRef}
                    invalid={formFields.invalid}
                    serialized={formFields.serialized}
                    name={name}
                    startName={startName}
                    endName={endName}
                    controller={formFields.controller}
                    form={form}
                    disabled={disabled}
                    readOnly={readOnly}
                    required={required}
                    onFocus={formFields.onFocus}
                  />
                </Popover>
              </TemporalContext>
            </TemporalCommitActionsContext>
          </TemporalCommitFlagsContext>
        </TemporalCommitModeContext>
      </TemporalChromeContext>
    </TemporalHostContext>
  )

  return locale ? <I18nProvider locale={locale}>{picker}</I18nProvider> : picker
}

const EMPTY_INLINE_RENDER_STATE: Record<string, never> = Object.freeze({})

const DEFAULT_TRIGGER_BUTTON_RENDER = <Button variant="outline" />
const PICKER_TRIGGER_BUTTON_BASE_CLASS =
  "justify-start font-normal tabular-nums"
const PICKER_CONTENT_BASE_CLASS =
  "w-auto max-w-[calc(100vw-2rem)] gap-3 p-3 transition-none motion-reduce:duration-0 motion-reduce:animate-none"
const PICKER_PANEL_BASE_CLASS = cn(
  // A Panel may be portalled by its caller. The rendered host owns the
  // frame, while the picker's own surface still describes its Popover.
  "flex min-w-0 flex-col rounded-(--picker-frame,var(--radius-lg)) border-(length:--picker-frame,1px) border-border bg-(color:--picker-background,var(--popover)) text-popover-foreground",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content],[data-slot=dialog-content],[data-slot=popover-content])]:[--picker-frame:0px]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content],[data-slot=dialog-content],[data-slot=popover-content])]:[--picker-background:transparent]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--picker-target:2.75rem]",
  "in-[:is([data-slot=drawer-content],[data-slot=sheet-content])]:[--picker-inset:0px]",
  "[:where(:is([data-slot=drawer-content],[data-slot=sheet-content])_&)]:w-full",
)
const SELECTION_COMMIT_ACTION_BUTTON_CLASS =
  "[--selection-commit-action-min:auto] any-pointer-coarse:[--selection-commit-action-min:2.75rem] [:where(&)]:min-h-(--selection-commit-action-min) [:where(&)]:min-w-(--selection-commit-action-min) min-h-(--picker-target,var(--selection-commit-action-min))"

const ARIA_REQUIRED_ALLOWED_ROLES = new Set<string>([
  "checkbox",
  "columnheader",
  "combobox",
  "gridcell",
  "listbox",
  "radiogroup",
  "rowheader",
  "searchbox",
  "spinbutton",
  "switch",
  "textbox",
  "tree",
  "treegrid",
])

function isAriaInvalidActive(value: AriaAttributes["aria-invalid"]): boolean {
  return (
    value === true ||
    value === "true" ||
    value === "grammar" ||
    value === "spelling"
  )
}

/**
 * WAI-ARIA 1.2 / axe-core (`aria-allowed-attr`, WCAG 4.1.2) forbids
 * `aria-required` on `role="button"` triggers; auto-emit it only when the
 * trigger carries a role that permits `aria-required` (native `required`
 * lives on the committed-value `PickerFormField` proxy, and `data-required`
 * is always stamped on the trigger). Explicit consumer `aria-required`
 * overrides are always forwarded verbatim.
 */
function resolveTriggerAriaRequired(
  required: boolean | undefined,
  role: string | undefined,
  ariaRequiredProp: AriaAttributes["aria-required"],
): AriaAttributes["aria-required"] {
  if (ariaRequiredProp !== undefined) {
    return ariaRequiredProp
  }
  return required &&
    typeof role === "string" &&
    ARIA_REQUIRED_ALLOWED_ROLES.has(role)
    ? true
    : undefined
}

/**
 * Merges a static base class string with a Base UI `className` prop without
 * silently dropping function-form callbacks through `cn()`.
 */
function mergePickerStateClassName<TState>(
  baseClassName: string,
  className: string | ((state: TState) => string | undefined) | undefined,
): string | ((state: TState) => string | undefined) {
  return typeof className === "function"
    ? (state) => cn(baseClassName, className(state))
    : cn(baseClassName, className)
}

function wrapPopupRenderWithStateClassName<TState>(
  render: ReactElement | ComponentRenderFn<HTMLProps, TState> | undefined,
  classNameFn: (state: TState) => string | undefined,
): ComponentRenderFn<HTMLProps, TState> {
  return (elementProps, state) => {
    const mergedClassName = cn(elementProps.className, classNameFn(state))
    const nextProps: HTMLProps = {
      ...elementProps,
      className: mergedClassName,
    }
    if (typeof render === "function") {
      return render(nextProps, state)
    }
    if (isValidElement<HTMLProps>(render)) {
      const merged = mergeProps(nextProps, render.props)
      return cloneElement(render, {
        ...merged,
        className: cn(mergedClassName, render.props.className),
        ref: elementProps.ref,
      } as HTMLProps)
    }
    return <div {...nextProps} />
  }
}

interface TemporalPickerTriggerProps extends PopoverPrimitive.Trigger.Props {
  readonly required?: boolean | undefined
}

export function TemporalPickerTrigger({
  id,
  render,
  nativeButton,
  disabled: disabledProp,
  required: requiredProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  "aria-describedby": ariaDescribedByProp,
  className,
  ref,
  ...props
}: TemporalPickerTriggerProps) {
  const { registerFocusTarget } = useTemporalHost()
  const chrome = useTemporalChrome()
  const resolvedId = usePickerTriggerId(id)

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) => registerFocusTarget("trigger", node),
    [registerFocusTarget],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = Boolean(chrome?.disabled) || disabledProp
  const resolvedRequired = Boolean(chrome?.required || requiredProp)
  const resolvedAriaRequired = resolveTriggerAriaRequired(
    resolvedRequired,
    props.role,
    ariaRequiredProp,
  )
  const resolvedAriaInvalid =
    ariaInvalidProp ??
    (isAriaInvalidActive(chrome?.ariaInvalid) ? true : undefined)
  const isInvalid = isAriaInvalidActive(resolvedAriaInvalid)
  const describedBy =
    [ariaDescribedByProp, chrome?.reportId].filter(Boolean).join(" ") ||
    undefined

  return (
    <PopoverTrigger
      ref={mergedRef}
      id={resolvedId}
      data-readonly={chrome?.readOnly ? "" : undefined}
      data-required={resolvedRequired ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-required={resolvedAriaRequired}
      aria-invalid={resolvedAriaInvalid}
      aria-describedby={describedBy}
      render={render ?? DEFAULT_TRIGGER_BUTTON_RENDER}
      nativeButton={nativeButton ?? (render === undefined ? true : undefined)}
      // eslint-disable-next-line shadcn/require-static-classes -- preserve Base UI function-form className parity across picker triggers
      className={mergePickerStateClassName(
        PICKER_TRIGGER_BUTTON_BASE_CLASS,
        className,
      )}
      {...props}
    />
  )
}

interface TemporalPickerValueProps<
  TValue,
  TFormatted = NonNullable<TValue>,
> extends Omit<ComponentProps<"span">, "children"> {
  readonly placeholder?: ReactNode | undefined
  readonly format?: ((value: TFormatted) => ReactNode) | undefined
  readonly children?: ReactNode | ((value: TValue) => ReactNode) | undefined
}

export function TemporalPickerValue<T>({
  placeholder,
  format,
  className,
  children,
  suppressHydrationWarning,
  ...props
}: TemporalPickerValueProps<T | null, T>) {
  const {
    slot,
    value: committed,
    format: defaultFormat,
    open,
  } = useTemporalPicker<T, unknown>()

  let content: ReactNode
  let isPlaceholder = false

  if (typeof children === "function") {
    content = children(committed)
  } else if (children !== undefined) {
    content = children
  } else if (
    committed !== null &&
    committed !== undefined &&
    committed !== ""
  ) {
    content =
      format !== undefined
        ? format(committed)
        : normalizeTemporalSpaces(defaultFormat(committed))
  } else {
    content = placeholder ?? null
    isPlaceholder = true
  }

  // Cross-engine ICU / CLDR date-time formatting (e.g. V8 ", " vs Apple ICU " at " / " à ")
  // legitimately differs between SSR and browser hydration while preserving authentic locale output.
  const suppressLocaleHydration =
    suppressHydrationWarning ??
    (!isPlaceholder &&
      (children === undefined || typeof children === "function"))

  return (
    <span
      data-slot={`${slot}-value`}
      data-placeholder={isPlaceholder ? "" : undefined}
      suppressHydrationWarning={suppressLocaleHydration || undefined}
      className={cn(
        "truncate",
        isPlaceholder && !open && "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {content}
    </span>
  )
}

interface InlineLabels {
  readonly registerTitle: (id: string) => () => void
  readonly registerDescription: (id: string) => () => void
}

const InlinePanelContext = createContext<InlineLabels | null>(null)

type PanelAriaAttribute = "aria-labelledby" | "aria-describedby"

function syncPanelAriaAttribute(
  element: HTMLElement | null,
  attribute: PanelAriaAttribute,
  explicitValue: string | undefined,
  registeredValue: string | undefined,
): void {
  if (element === null) return
  const effective = explicitValue ?? registeredValue
  if (effective !== undefined) {
    if (element.getAttribute(attribute) !== effective) {
      element.setAttribute(attribute, effective)
    }
    return
  }
  if (element.hasAttribute(attribute)) {
    element.removeAttribute(attribute)
  }
}

function useInlinePanelAria(
  explicitLabelledBy: string | undefined,
  explicitDescribedBy: string | undefined,
) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const slotsRef = useRef<
    Record<
      PanelAriaAttribute,
      { explicit: string | undefined; readonly ids: string[] }
    >
  >({
    "aria-labelledby": {
      explicit: explicitLabelledBy,
      ids: [],
    },
    "aria-describedby": {
      explicit: explicitDescribedBy,
      ids: [],
    },
  })

  const syncSlot = useCallback(
    (node: HTMLElement | null, attribute: PanelAriaAttribute) => {
      const slot = slotsRef.current[attribute]
      syncPanelAriaAttribute(node, attribute, slot.explicit, slot.ids.at(-1))
    },
    [],
  )

  const makeRegistrar = useCallback(
    (attribute: PanelAriaAttribute) => (id: string) => {
      const { ids } = slotsRef.current[attribute]
      ids.push(id)
      syncSlot(panelRef.current, attribute)
      return () => {
        const idx = ids.lastIndexOf(id)
        if (idx !== -1) ids.splice(idx, 1)
        syncSlot(panelRef.current, attribute)
      }
    },
    [syncSlot],
  )

  const inlineLabels = useMemo<InlineLabels>(
    () => ({
      registerTitle: makeRegistrar("aria-labelledby"),
      registerDescription: makeRegistrar("aria-describedby"),
    }),
    [makeRegistrar],
  )

  useIsomorphicLayoutEffect(() => {
    slotsRef.current["aria-labelledby"].explicit = explicitLabelledBy
    slotsRef.current["aria-describedby"].explicit = explicitDescribedBy
    syncSlot(panelRef.current, "aria-labelledby")
    syncSlot(panelRef.current, "aria-describedby")
  }, [explicitDescribedBy, explicitLabelledBy, syncSlot])

  const attachPanelRef = useCallback(
    (node: HTMLDivElement | null) => {
      panelRef.current = node
      if (node !== null) {
        syncSlot(node, "aria-labelledby")
        syncSlot(node, "aria-describedby")
      }
    },
    [syncSlot],
  )

  return { inlineLabels, attachPanelRef }
}

function getTransitionPropertyName(event: Event): string | null {
  return "propertyName" in event && typeof event.propertyName === "string"
    ? event.propertyName
    : null
}

function dispatchTransitionCancel(
  target: EventTarget,
  propertyName: string,
): void {
  const event =
    typeof TransitionEvent === "function"
      ? new TransitionEvent("transitioncancel", {
          propertyName,
          bubbles: false,
        })
      : Object.assign(new Event("transitioncancel", { bubbles: false }), {
          propertyName,
        })
  target.dispatchEvent(event)
}

/**
 * React Aria tracks active CSS transitions in a module-level strong `Map`
 * (`transitionsByElement`) via document `transitionrun` and per-element
 * `transitioncancel` listeners, and only sweeps detached elements inside
 * `runAfterTransition()`. Flushing any in-flight descendant transitions on
 * popup unmount releases the detached Base UI popover subtree immediately.
 */
function attachPopupTransitionCleanup(node: HTMLDivElement): () => void {
  const active = new Map<EventTarget, Set<string>>()

  const onRun = (event: Event) => {
    const target = event.composedPath?.()[0] ?? event.target
    const propertyName = getTransitionPropertyName(event)
    if (!(target instanceof EventTarget) || propertyName === null) return
    let properties = active.get(target)
    if (properties === undefined) {
      properties = new Set()
      active.set(target, properties)
    }
    properties.add(propertyName)
  }

  const onEndOrCancel = (event: Event) => {
    const target = event.composedPath?.()[0] ?? event.target
    const propertyName = getTransitionPropertyName(event)
    if (!(target instanceof EventTarget) || propertyName === null) return
    const properties = active.get(target)
    if (properties === undefined) return
    properties.delete(propertyName)
    if (properties.size === 0) {
      active.delete(target)
    }
  }

  node.addEventListener("transitionrun", onRun)
  node.addEventListener("transitionend", onEndOrCancel)
  node.addEventListener("transitioncancel", onEndOrCancel)

  return () => {
    node.removeEventListener("transitionrun", onRun)
    node.removeEventListener("transitionend", onEndOrCancel)
    node.removeEventListener("transitioncancel", onEndOrCancel)
    for (const [target, properties] of active) {
      for (const propertyName of properties) {
        dispatchTransitionCancel(target, propertyName)
      }
    }
    active.clear()
  }
}

function applySingleRef<T>(
  ref: Ref<T> | undefined,
  node: T,
): (() => void) | undefined {
  if (ref == null) return undefined
  if (typeof ref === "function") {
    const cleanup = ref(node)
    return typeof cleanup === "function" ? cleanup : () => ref(null)
  }
  ref.current = node
  return () => {
    ref.current = null
  }
}

/**
 * Returns a stable callback ref that tracks in-flight descendant transitions
 * for the mounted element lifetime while updating sibling refs independently,
 * so parent re-renders passing an inline callback ref never flush synthetic
 * `transitioncancel` events on still-connected descendants.
 */
function usePopupTransitionCleanup(
  refA: Ref<HTMLDivElement> | undefined,
  refB?: Ref<HTMLDivElement> | undefined,
  refC?: Ref<HTMLDivElement> | undefined,
): (node: HTMLDivElement | null) => () => void {
  const stateRef = useRef<{
    node: HTMLDivElement | null
    latestRefs: readonly [
      Ref<HTMLDivElement> | undefined,
      Ref<HTMLDivElement> | undefined,
      Ref<HTMLDivElement> | undefined,
    ]
    attached: Array<{
      ref: Ref<HTMLDivElement> | undefined
      cleanup: (() => void) | undefined
    }>
  }>({
    node: null,
    latestRefs: [refA, refB, refC],
    attached: [],
  })

  useIsomorphicLayoutEffect(() => {
    const state = stateRef.current
    const nextRefs = [refA, refB, refC] as const
    state.latestRefs = nextRefs
    const node = state.node
    if (node === null) return
    for (let i = 0; i < nextRefs.length; i += 1) {
      const prev = state.attached[i]
      const nextRef = nextRefs[i]
      if (prev && Object.is(prev.ref, nextRef)) continue
      prev?.cleanup?.()
      state.attached[i] = {
        ref: nextRef,
        cleanup: applySingleRef(nextRef, node),
      }
    }
  }, [refA, refB, refC])

  return useCallback((node: HTMLDivElement | null) => {
    const state = stateRef.current
    state.node = node
    if (node === null) return () => {}
    const popupCleanup = attachPopupTransitionCleanup(node)
    state.attached = state.latestRefs.map((ref) => ({
      ref,
      cleanup: applySingleRef(ref, node),
    }))
    return () => {
      for (const entry of state.attached) {
        entry.cleanup?.()
      }
      state.attached = []
      if (state.node === node) {
        state.node = null
      }
      popupCleanup()
    }
  }, [])
}

type TemporalPickerContentProps = ComponentProps<typeof PopoverContent>

export function TemporalPickerContent({
  align = "start",
  sideOffset = 4,
  className,
  render,
  ref,
  children,
  ...props
}: TemporalPickerContentProps) {
  useRegisterPickerOverlayContent()

  const isFnClassName = typeof className === "function"
  const renderElementRef =
    isFnClassName &&
    isValidElement<{ readonly ref?: Ref<HTMLDivElement> | undefined }>(render)
      ? render.props.ref
      : undefined
  const mergedRef = usePopupTransitionCleanup(ref, renderElementRef)
  const resolvedRender = isFnClassName
    ? wrapPopupRenderWithStateClassName(render, className)
    : render
  const resolvedClassName = isFnClassName
    ? PICKER_CONTENT_BASE_CLASS
    : cn(PICKER_CONTENT_BASE_CLASS, className)

  return (
    <PopoverContent
      ref={mergedRef}
      data-surface="popover"
      align={align}
      sideOffset={sideOffset}
      className={resolvedClassName}
      render={resolvedRender}
      {...props}
    >
      <InlinePanelContext value={null}>
        {children}
        <TemporalValidationAlert placement="open" />
      </InlinePanelContext>
    </PopoverContent>
  )
}

export function TemporalPickerPanel({
  role = "group",
  tabIndex = -1,
  "aria-labelledby": ariaLabelledByProp,
  "aria-describedby": ariaDescribedByProp,
  "aria-invalid": ariaInvalidProp,
  "aria-errormessage": ariaErrorMessageProp,
  className,
  children,
  ref,
  ...props
}: ComponentProps<"div">) {
  const { registerFocusTarget, slot } = useTemporalHost()
  const chrome = useTemporalChrome()
  const { inlineLabels, attachPanelRef } = useInlinePanelAria(
    ariaLabelledByProp,
    ariaDescribedByProp,
  )

  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => registerFocusTarget("panel", node),
    [registerFocusTarget],
  )
  const mergedRef = usePopupTransitionCleanup(
    attachPanelRef,
    registerPanelRef,
    ref,
  )

  // Never permit landmark `role="region"` on inline TemporalPickerPanel.
  const effectiveRole = role === "region" ? "group" : role
  const reportId = chrome?.reportId

  return (
    <InlinePanelContext value={inlineLabels}>
      <div
        ref={mergedRef}
        tabIndex={tabIndex}
        data-slot={`${slot}-panel`}
        data-surface="popover"
        data-readonly={chrome?.readOnly ? "" : undefined}
        data-disabled={chrome?.disabled ? "" : undefined}
        data-invalid={isAriaInvalidActive(chrome?.ariaInvalid) ? "" : undefined}
        role={effectiveRole}
        aria-invalid={ariaInvalidProp ?? (reportId ? true : undefined)}
        aria-errormessage={ariaErrorMessageProp ?? reportId}
        {...(ariaLabelledByProp !== undefined
          ? { "aria-labelledby": ariaLabelledByProp }
          : {})}
        {...(ariaDescribedByProp !== undefined
          ? { "aria-describedby": ariaDescribedByProp }
          : {})}
        className={cn(PICKER_PANEL_BASE_CLASS, "gap-3 p-3", className)}
        {...props}
      >
        {children}
        <TemporalValidationAlert placement="open" />
      </div>
    </InlinePanelContext>
  )
}

export function TemporalPickerHeader({
  className,
  ...props
}: ComponentProps<"div">) {
  const slot = useTemporalSlot()
  const panel = use(InlinePanelContext)

  if (panel) {
    return (
      <div
        data-slot={`${slot}-header`}
        className={cn(
          "flex w-full shrink-0 flex-col gap-0.5 border-b border-border px-(--picker-inset,--spacing(3)) py-2.5 text-sm",
          className,
        )}
        {...props}
      />
    )
  }

  return (
    <PopoverHeader
      className={cn("border-b border-border px-3 py-2.5", className)}
      {...props}
    />
  )
}

type TemporalPickerTitleProps = PopoverPrimitive.Title.Props
type TemporalPickerDescriptionProps = PopoverPrimitive.Description.Props

function resolveEmptyPopoverTextClassName(
  className:
    string | ((state: Record<string, never>) => string | undefined) | undefined,
): string | undefined {
  return typeof className === "function"
    ? className(EMPTY_INLINE_RENDER_STATE)
    : className
}

type TemporalInlineTextProps =
  | (TemporalPickerTitleProps & {
      readonly kind: "title"
      readonly id: string
      readonly resolvedDataSlot: string
    })
  | (TemporalPickerDescriptionProps & {
      readonly kind: "description"
      readonly id: string
      readonly resolvedDataSlot: string
    })

function TemporalInlineText({
  kind,
  id,
  resolvedDataSlot,
  className,
  style,
  render,
  ref,
  ...props
}: TemporalInlineTextProps) {
  const isTitle = kind === "title"
  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const resolvedStyle =
    typeof style === "function" ? style(EMPTY_INLINE_RENDER_STATE) : style

  const baseProps = {
    id,
    className: cn(
      isTitle ? "font-medium" : "text-muted-foreground",
      resolvedClassName,
    ),
    ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
  }

  return useRender({
    defaultTagName: isTitle ? "h2" : "p",
    render,
    ref,
    state: EMPTY_INLINE_RENDER_STATE,
    props: {
      "data-slot": resolvedDataSlot,
      ...(isTitle
        ? mergeProps<"h2">(baseProps, props)
        : mergeProps<"p">(baseProps, props)),
    },
  })
}

type TemporalPickerTextProps =
  | (TemporalPickerTitleProps & { readonly kind: "title" })
  | (TemporalPickerDescriptionProps & { readonly kind: "description" })

function TemporalPickerText({
  kind,
  id: idProp,
  className,
  render,
  ref,
  ...props
}: TemporalPickerTextProps) {
  const slot = useTemporalSlot()
  const panel = use(InlinePanelContext)
  const isTitle = kind === "title"
  const register = isTitle ? panel?.registerTitle : panel?.registerDescription
  const {
    fallbackId,
    syncedId,
    effectiveRender,
    ref: mergedRef,
  } = useSyncedRenderElementId({
    render,
    id: idProp,
    ref,
  })
  const resolvedId = render === undefined ? idProp : syncedId
  useIsomorphicLayoutEffect(() => register?.(syncedId), [register, syncedId])
  const resolvedDataSlot = `${slot}-${kind}`

  if (panel) {
    return (
      <TemporalInlineText
        {...props}
        kind={kind}
        ref={mergedRef}
        id={fallbackId}
        resolvedDataSlot={resolvedDataSlot}
        className={className}
        render={render}
      />
    )
  }

  const resolvedClassName = resolveEmptyPopoverTextClassName(className)
  const textClassProps =
    resolvedClassName !== undefined ? { className: resolvedClassName } : {}

  if (isTitle) {
    return (
      <PopoverTitle
        ref={mergedRef}
        {...(resolvedId !== undefined ? { id: resolvedId } : {})}
        render={effectiveRender}
        {...props}
        {...textClassProps}
      />
    )
  }

  return (
    <PopoverDescription
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      render={effectiveRender}
      {...props}
      {...textClassProps}
    />
  )
}

export function TemporalPickerTitle(props: TemporalPickerTitleProps) {
  return <TemporalPickerText {...props} kind="title" />
}

export function TemporalPickerDescription(
  props: TemporalPickerDescriptionProps,
) {
  return <TemporalPickerText {...props} kind="description" />
}

type TemporalPickerCloseProps = PopoverPrimitive.Close.Props

export function TemporalPickerClose(props: TemporalPickerCloseProps) {
  const panel = use(InlinePanelContext)
  if (panel) {
    return null
  }
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />
}

type ActionButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

type ActionButtonMouseDownEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onMouseDown"]>
>[0]

interface TemporalPickerActionButtonProps extends Omit<
  ComponentProps<typeof Button>,
  "className"
> {
  readonly className?: string | undefined
}

function TemporalActionButton({
  slot,
  onAction,
  guardDiscard = false,
  onClick,
  onMouseDown,
  className,
  ...props
}: TemporalPickerActionButtonProps & {
  readonly slot: string
  readonly onAction: () => void
  readonly guardDiscard?: boolean | undefined
}) {
  const handleClick = (event: ActionButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      onAction()
    }
  }

  const handleMouseDown = guardDiscard
    ? (event: ActionButtonMouseDownEvent) => {
        onMouseDown?.(event)
        if (!event.defaultPrevented && event.button === 0) {
          event.preventDefault()
        }
      }
    : onMouseDown

  return (
    <Button
      data-slot={slot}
      data-surface="popover"
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      className={cn(SELECTION_COMMIT_ACTION_BUTTON_CLASS, className)}
      {...props}
    />
  )
}

export function TemporalPickerApply({
  variant = "default",
  disabled: disabledProp,
  children = "Apply",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  if (flags.mode === "immediate") {
    return null
  }

  return (
    <TemporalActionButton
      slot="selection-commit-apply"
      variant={variant}
      disabled={
        flags.locked || flags.incomplete
          ? true
          : (disabledProp ?? !flags.canCommit)
      }
      onAction={actions.commit}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerClear({
  variant = "ghost",
  disabled: disabledProp,
  children = "Clear",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  return (
    <TemporalActionButton
      slot="selection-commit-clear"
      guardDiscard
      variant={variant}
      disabled={flags.locked ? true : (disabledProp ?? !flags.canClear)}
      onAction={actions.clear}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerReset({
  variant = "ghost",
  disabled: disabledProp,
  children = "Reset",
  ...props
}: TemporalPickerActionButtonProps) {
  const flags = useTemporalCommitFlags()
  const actions = useTemporalCommitActions()

  return (
    <TemporalActionButton
      slot="selection-commit-reset"
      guardDiscard
      variant={variant}
      disabled={flags.locked ? true : (disabledProp ?? !flags.canReset)}
      onAction={actions.reset}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

export function TemporalPickerCancel({
  variant = "outline",
  disabled = false,
  children = "Cancel",
  ...props
}: TemporalPickerActionButtonProps) {
  const mode = useTemporalCommitMode()
  const actions = useTemporalCommitActions()

  if (mode === "immediate") {
    return null
  }

  return (
    <TemporalActionButton
      slot="selection-commit-cancel"
      guardDiscard
      variant={variant}
      disabled={disabled}
      onAction={actions.cancel}
      {...props}
    >
      {children}
    </TemporalActionButton>
  )
}

const DEFAULT_TEMPORAL_FOOTER_ACTIONS = (
  <>
    <TemporalPickerClear className="me-auto" />
    <TemporalPickerApply />
  </>
)

interface TemporalPickerFooterProps extends ComponentProps<"div"> {
  readonly visibility?: "staged" | "always" | undefined
}

export function TemporalPickerFooter({
  visibility = "staged",
  className,
  children,
  ...props
}: TemporalPickerFooterProps) {
  const mode = useTemporalCommitMode()

  if (visibility === "staged" && mode === "immediate") {
    return null
  }

  return (
    <div
      data-slot="selection-commit-footer"
      data-picker-zone="footer"
      data-surface="popover"
      data-mode={mode}
      className={cn(
        "flex w-full shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-(--picker-inset,--spacing(3)) py-2.5",
        className,
      )}
      {...props}
    >
      {children ?? DEFAULT_TEMPORAL_FOOTER_ACTIONS}
    </div>
  )
}
