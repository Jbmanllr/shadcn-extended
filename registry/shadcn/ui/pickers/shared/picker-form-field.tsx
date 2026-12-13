"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Field } from "@base-ui/react/field"

import { Input } from "@/components/ui/input"
import { useMergedRefs } from "@/lib/react-utils"

const NOOP = () => {}

/** Keep an explicit name or a range bound independent of any outer Field. */
export function PickerFieldIsolation({ children }: { children: ReactNode }) {
  return (
    <Field.Root
      name={undefined}
      disabled={false}
      render={() => <>{children}</>}
    />
  )
}

interface ResetOptions {
  readonly triggerRef?: RefObject<HTMLElement | null>
  readonly panelRef?: RefObject<HTMLElement | null>
  readonly onFormReset: () => void
}

/**
 * Both bounds of a range share one owner and one reset. Listen on the
 * owning tree so replacing the form, including inside a ShadowRoot, works
 * without a DOM observer. The browser resolves form="", IDs and ancestors.
 */
export function usePickerFormField({
  triggerRef,
  panelRef,
  onFormReset,
}: ResetOptions) {
  const proxies = useRef(new Set<HTMLInputElement>())
  const [tree, setTree] = useState<Node | null>(null)
  const register = useCallback((node: HTMLInputElement | null) => {
    if (!node) return
    const mounted = proxies.current
    mounted.add(node)
    setTree(node.getRootNode())
    return () => {
      mounted.delete(node)
      if (mounted.size === 0) setTree(null)
    }
  }, [])
  const reset = useEffectEvent(onFormReset)

  useEffect(() => {
    const fallback = () => triggerRef?.current ?? panelRef?.current
    const root = tree ?? fallback()?.getRootNode() ?? document
    const timers = new Set<ReturnType<typeof setTimeout>>()
    function handleReset(event: Event) {
      const proxy = proxies.current.values().next().value
      const owner = proxy ? proxy.form : fallback()?.closest("form")
      if (!owner || event.target !== owner) return
      // Wait until all handlers have had a chance to prevent the native reset.
      const id = setTimeout(() => {
        timers.delete(id)
        if (!event.defaultPrevented) reset()
      }, 0)
      timers.add(id)
    }
    root.addEventListener("reset", handleReset, {
      capture: true,
      passive: true,
    })
    return () => {
      root.removeEventListener("reset", handleReset, true)
      for (const id of timers) clearTimeout(id)
    }
  }, [tree, triggerRef, panelRef])

  return register
}

interface PickerFormFieldProps {
  readonly controller?: ReturnType<typeof usePickerFormField>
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
  controlRef?: Ref<HTMLInputElement> | undefined
  controller: PickerFormFieldProps["controller"]
  error: string | undefined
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

export function PickerFormField({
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
