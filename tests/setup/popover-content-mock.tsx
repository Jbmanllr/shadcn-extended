import {
  cloneElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type Ref,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import type { HTMLProps } from "@base-ui/react/types"
import { renderToString } from "react-dom/server"
import { vi } from "vitest"

const DEFAULT_POPOVER_POPUP_STATE: PopoverPrimitive.Popup.State = {
  open: true,
  side: "bottom",
  align: "start",
  transitionStatus: undefined,
  instant: undefined,
}

export interface MockedPopoverContentContext {
  readonly renderedPopups: readonly string[]
  readonly capturedRefs: ReadonlyArray<Ref<HTMLElement> | undefined>
}

function getElementRef(element: ReactElement): Ref<HTMLElement> | undefined {
  return isValidElement<{ readonly ref?: Ref<HTMLElement> | undefined }>(
    element,
  )
    ? element.props.ref
    : undefined
}

/**
 * Installs a scoped SSR mock for `@/components/ui/popover`'s `PopoverContent`
 * that evaluates Base UI's `render` prop with forwarded `props.ref`, captures
 * each rendered popup's HTML and final attached element `ref`, and restores
 * module state on exit.
 */
export async function withMockedPopoverContent<T>(
  run: (context: MockedPopoverContentContext) => Promise<T> | T,
): Promise<T> {
  const renderedPopups: string[] = []
  const capturedRefs: Array<Ref<HTMLElement> | undefined> = []

  vi.resetModules()
  vi.doMock("@/components/ui/popover", async (importOriginal) => {
    const actual =
      await importOriginal<typeof import("@/components/ui/popover")>()
    return {
      ...actual,
      PopoverContent: (props: ComponentProps<typeof actual.PopoverContent>) => {
        const baseClass =
          typeof props.className === "string" ? props.className : ""
        const popupProps: HTMLProps & { readonly "data-slot": string } = {
          className: baseClass,
          "data-slot": "popover-content",
          ...(props.ref !== undefined ? { ref: props.ref } : {}),
        }
        const element =
          typeof props.render === "function" ? (
            props.render(popupProps, DEFAULT_POPOVER_POPUP_STATE)
          ) : isValidElement<HTMLProps>(props.render) ? (
            cloneElement(props.render, {
              ...popupProps,
              className: [baseClass, props.render.props.className]
                .filter(Boolean)
                .join(" "),
            })
          ) : (
            <div {...popupProps} />
          )
        capturedRefs.push(getElementRef(element))
        renderedPopups.push(renderToString(element))
        return null
      },
    }
  })

  try {
    return await run({ renderedPopups, capturedRefs })
  } finally {
    vi.doUnmock("@/components/ui/popover")
    vi.resetModules()
  }
}
