"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"
import { IncompleteFieldContext } from "@/components/ui/shadcn-extended/temporal-segments"
import { I18nProvider } from "react-aria-components/I18nProvider"

import {
  PickerFormField,
  PickerShell,
  PickerShellContent,
  PickerShellFamilyProvider,
  PickerShellPanel,
  PickerTriggerButton,
  PickerValue,
  usePickerFormField,
  usePickerShell,
  type PickerShellContentProps,
  type PickerShellPanelProps,
  type PickerShellProps,
  type PickerTriggerButtonProps,
  type PickerValueProps,
} from "@/components/ui/shadcn-extended/picker-shell"

export {
  PickerApply as TemporalPickerApply,
  PickerCancel as TemporalPickerCancel,
  PickerClear as TemporalPickerClear,
  PickerFooter as TemporalPickerFooter,
  PickerReset as TemporalPickerReset,
  PickerShellClose as TemporalPickerClose,
  PickerShellDescription as TemporalPickerDescription,
  PickerShellHeader as TemporalPickerHeader,
  PickerShellTitle as TemporalPickerTitle,
} from "@/components/ui/shadcn-extended/picker-shell"

export interface TemporalPickerProps<T> {
  readonly children?: ReactNode
  readonly id?: string
  readonly locale?: string
  readonly value?: T | null
  readonly defaultValue?: T | null
  readonly onValueChange?: (value: T | null) => void
  readonly name?: string
  readonly startName?: string
  readonly endName?: string
  readonly form?: string
  /** Trigger of an external Drawer or Popover when the picker panel is unmounted. */
  readonly validationFocusRef?: RefObject<HTMLElement | null>
  readonly required?: boolean
  readonly disabled?: boolean
  readonly readOnly?: boolean
  readonly open?: boolean
  readonly defaultOpen?: boolean
  readonly onOpenChange?: PickerShellProps<T>["onOpenChange"]
  readonly commitMode?: "immediate" | "staged"
  readonly dismissPolicy?: PickerShellProps<T>["dismissPolicy"]
  readonly onDirtyDismissAttempt?: PickerShellProps<T>["onDirtyDismissAttempt"]
  readonly closeOnSelect?: boolean
  readonly onCancel?: () => void
}

interface TemporalPickerConfig<T, D> extends TemporalPickerProps<T> {
  readonly slot: string
  readonly toDraft: (value: T | null) => D
  readonly resolve: (draft: D) => { value: T | null; error?: string }
  readonly format: (value: T) => string
  readonly serialize: (value: T | null) => string | readonly [string, string]
}

interface Edit<D> {
  fields: D
  pending?: readonly HTMLDivElement[]
  finish?: boolean
}

interface TemporalPickerState<T, D> {
  readonly draft: D
  readonly value: T | null
  readonly setDraft: (next: D, finish?: boolean) => void
  readonly error: string | undefined
  readonly reportId: string | undefined
  readonly locale: string | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly open: boolean
  readonly resetKey: number
  readonly format: (value: T) => string
  readonly slot: string
}

const TemporalContext = createContext<TemporalPickerState<
  unknown,
  unknown
> | null>(null)

export function useTemporalPicker<T, D>(): TemporalPickerState<T, D> {
  const state = use(TemporalContext)
  if (!state) throw new Error("Picker parts require their picker root.")
  return state as TemporalPickerState<T, D>
}

// The shell owns incomplete and staged drafts. Keep the public value in its
// original type so changing the display zone never reinterprets an instant.
export function TemporalPicker<T, D>(props: TemporalPickerConfig<T, D>) {
  const {
    value,
    defaultValue = null,
    toDraft,
    resolve,
    serialize,
    onValueChange,
    locale,
  } = props
  const [initial] = useState(defaultValue)
  const [local, setLocal] = useState(initial)
  const committed = value === undefined ? local : value
  function equal(leftEdit: Edit<D>, rightEdit: Edit<D>) {
    if (leftEdit.pending || rightEdit.pending) return false
    const a = leftEdit.fields
    const b = rightEdit.fields
    if (Object.is(a, b)) return true
    const left = resolve(a)
    const right = resolve(b)
    if (left.error || right.error) return false
    if (left.value === null || right.value === null)
      return left.value === right.value
    return String(serialize(left.value)) === String(serialize(right.value))
  }

  const picker = (
    <PickerShell<Edit<D>>
      id={props.id}
      open={props.open}
      defaultOpen={props.defaultOpen}
      onOpenChange={props.onOpenChange}
      preventOpen={props.disabled}
      dismissPolicy={props.dismissPolicy}
      onDirtyDismissAttempt={props.onDirtyDismissAttempt}
      closeOnSelect={props.closeOnSelect}
      onCancel={props.onCancel}
      commitMode={props.commitMode}
      emptyValue={{ fields: toDraft(null) }}
      value={{ fields: toDraft(committed) }}
      resetValue={{ fields: toDraft(initial) }}
      isEqual={equal}
      isDraftValid={({ fields: draft, pending }) => {
        if (pending) return false
        const result = resolve(draft)
        return !result.error && (!props.required || result.value !== null)
      }}
      onValueChange={({ fields: draft }) => {
        if (props.disabled || props.readOnly) return false
        const result = resolve(draft)
        if (result.error) return false
        if (value === undefined) setLocal(result.value)
        onValueChange?.(result.value)
      }}
    >
      <TemporalFields
        {...props}
        committed={committed}
        reset={() => setLocal(initial)}
      />
    </PickerShell>
  )
  return locale ? <I18nProvider locale={locale}>{picker}</I18nProvider> : picker
}

function TemporalFields<T, D>({
  slot,
  locale,
  disabled = false,
  required = false,
  readOnly = false,
  value,
  committed,
  serialize,
  format,
  resolve,
  reset,
  children,
  name,
  startName,
  endName,
  form,
  validationFocusRef,
}: TemporalPickerConfig<T, D> & { committed: T | null; reset: () => void }) {
  const { state, commit, actions } = usePickerShell<Edit<D>>()
  const [resetKey, setResetKey] = useState(0)
  const { value: edit, committedValue } = commit.state
  const draft = edit.fields
  const [pending, setPending] = useState<HTMLDivElement[]>([])
  const registerIncomplete = useCallback((field: HTMLDivElement) => {
    setPending((fields) => [...fields, field])
    return () => setPending((fields) => fields.filter((item) => item !== field))
  }, [])
  const incomplete = pending.length > 0 || Boolean(edit.pending)
  // React Aria keeps the previous value for incomplete segments, and completing
  // them with that same value does not emit another change. Resume the draft
  // only when the original fields are complete and still mounted.
  const { select } = actions
  useEffect(() => {
    if (!edit.pending || pending.length || disabled || readOnly) return
    if (edit.pending.every((field) => field.isConnected)) {
      select({ fields: draft }, { close: edit.finish ? undefined : false })
    }
  }, [edit, pending, disabled, readOnly, select, draft])
  const error = incomplete ? "Complete all segments." : resolve(draft).error
  const triggerRef = useRef<HTMLElement | null>(null)
  const panelRef = useRef<HTMLElement | null>(null)
  const registerFocusTarget = useCallback(
    (role: "trigger" | "panel", node: HTMLElement | null) => {
      const ref = role === "trigger" ? triggerRef : panelRef
      ref.current = node
      return () => {
        if (ref.current === node) ref.current = null
      }
    },
    [],
  )
  const [reported, setReported] = useState(false)
  const messageId = useId()
  const messageRef = useRef<HTMLParagraphElement>(null)
  const controller = usePickerFormField({
    triggerRef: validationFocusRef ?? triggerRef,
    panelRef,
    onFormReset: () => {
      if (value === undefined) reset()
      setReported(false)
      actions.setCommittedValue(committedValue)
    },
  })
  const invalid =
    commit.state.mode === "immediate"
      ? error
      : resolve(committedValue.fields).error
  const report =
    reported && !disabled && !readOnly
      ? (invalid ??
        (required && committed === null ? "Choose a value." : undefined))
      : undefined
  function reportValidity(event: FocusEvent<HTMLInputElement>) {
    setReported(true)
    const panel = panelRef.current
    const target =
      panel?.querySelector<HTMLElement>(
        '[role="spinbutton"]:not([aria-disabled="true"]), [tabindex="0"]:not([aria-disabled="true"]):not(:disabled), button:not(:disabled):not([tabindex="-1"])',
      ) ??
      panel ??
      triggerRef.current ??
      validationFocusRef?.current
    target?.focus()
    const proxy = event.currentTarget
    // A responsive host can be absent while the form remains mounted. Wait for
    // the alert to render and only move focus if it is still on the proxy.
    if (proxy.matches(":focus")) {
      requestAnimationFrame(() => {
        if (proxy.matches(":focus")) messageRef.current?.focus()
      })
    }
  }
  const { registerPendingInput } = actions
  useEffect(() => {
    return registerPendingInput({
      flushPendingInput: () => !incomplete,
      hasDirtyPendingInput: () => incomplete,
      discardPendingInput: () => setResetKey((key) => key + 1),
    })
  }, [registerPendingInput, incomplete])

  const context: TemporalPickerState<T, D> = {
    draft,
    value: committed,
    error: error ?? report,
    reportId: report ? messageId : undefined,
    disabled,
    required,
    readOnly,
    locale,
    slot,
    format,
    open: state.open,
    resetKey,
    setDraft(next, finish = false) {
      if (disabled || readOnly) return
      setReported(false)
      select(
        pending.length ? { fields: next, pending, finish } : { fields: next },
        { close: finish ? undefined : false },
      )
    },
  }
  const serialized = serialize(committed)
  const isRange = typeof serialized !== "string"
  const common = {
    controller,
    form,
    disabled,
    readOnly,
    required,
    onFocus: reportValidity,
  }

  return (
    <TemporalContext value={context as TemporalPickerState<unknown, unknown>}>
      <PickerShellFamilyProvider
        family={{
          slotPrefix: slot,
          applyDisabled: incomplete,
          disabled,
          readOnly,
          ariaInvalid: Boolean(error || report),
          registerFocusTarget,
        }}
      >
        <IncompleteFieldContext value={registerIncomplete}>
          {children}
        </IncompleteFieldContext>
        {report && !state.open && (
          <p
            ref={messageRef}
            tabIndex={-1}
            role="alert"
            id={messageId}
            className="text-sm text-destructive"
          >
            {report}
          </p>
        )}
        <PickerFormField
          {...common}
          error={invalid}
          inheritFieldName={!isRange}
          name={isRange ? startName : name}
          value={isRange ? serialized[0] : serialized}
        />
        {isRange && (
          <PickerFormField
            {...common}
            name={endName}
            value={serialized[1]}
            inheritFieldName={false}
          />
        )}
      </PickerShellFamilyProvider>
    </TemporalContext>
  )
}

export function TemporalPickerTrigger(props: PickerTriggerButtonProps) {
  const { required, disabled, reportId } = useTemporalPicker()
  return (
    <PickerTriggerButton
      {...props}
      aria-describedby={
        [props["aria-describedby"], reportId].filter(Boolean).join(" ") ||
        undefined
      }
      required={required}
      disabled={disabled || props.disabled}
    />
  )
}

export function TemporalPickerValue<T>(
  props: Omit<PickerValueProps<T | null, T>, "value" | "defaultFormat">,
) {
  const { slot, value, format, open } = useTemporalPicker<T, unknown>()
  // Node and browsers can use different ICU spaces around the same dates.
  const defaultFormat = (date: T) =>
    format(date).replace(/[\u00a0\u2009\u202f]/g, " ")
  return (
    <PickerValue<T | null, T>
      dataSlot={slot + "-value"}
      open={open}
      {...props}
      value={value}
      defaultFormat={defaultFormat}
    />
  )
}

function TemporalError() {
  const { error, reportId, open } = useTemporalPicker()
  return error && (!reportId || open) ? (
    <p role="alert" id={reportId} className="text-sm text-destructive">
      {error}
    </p>
  ) : null
}

export function TemporalPickerContent({
  children,
  ...props
}: PickerShellContentProps) {
  return (
    <PickerShellContent {...props}>
      {children}
      <TemporalError />
    </PickerShellContent>
  )
}

export function TemporalPickerPanel({
  children,
  ...props
}: PickerShellPanelProps) {
  const { reportId } = useTemporalPicker()
  return (
    <PickerShellPanel
      tabIndex={-1}
      aria-invalid={reportId ? true : undefined}
      aria-errormessage={reportId}
      {...props}
      className={cn("gap-3 p-3", props.className)}
    >
      {children}
      <TemporalError />
    </PickerShellPanel>
  )
}
