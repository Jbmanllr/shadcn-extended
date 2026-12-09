import {
  act,
  Children,
  createContext,
  createElement,
  isValidElement,
  use,
  useCallback,
  useLayoutEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactElement,
  type ReactNode,
} from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import type {
  SysthemeDialogChangeEventDetails,
  SysthemeDialogProps,
} from "@/components/ui/systheme-dialog"
import type {
  SysthemeSheetChangeEventDetails,
  SysthemeSheetProps,
} from "@/components/ui/systheme-sheet"
import { SysthemeDialogDemo } from "../../../registry/shadcn/examples/overlays/systheme-dialog-demo"
import { SysthemeSheetDemo } from "../../../registry/shadcn/examples/overlays/systheme-sheet-demo"

import { installFakeClientEnv } from "./demo-test-dom"

interface RegisteredInput {
  readonly name: string
  readonly value: string
  readonly onChange:
    ((event: ChangeEvent<HTMLInputElement>) => void) | undefined
}

interface RegisteredForm {
  readonly id: string
  readonly onSubmit: ((event: FormEvent<HTMLFormElement>) => void) | undefined
}

interface RegisteredAction {
  readonly label: string
  readonly kind: "trigger" | "close" | "button"
  readonly type: string | undefined
  readonly form: string | undefined
  readonly onClick: (() => void) | undefined
}

interface OverlayHarnessState {
  active: boolean
  isOpen: boolean
  requestOpenChange: ((nextOpen: boolean) => void) | null
  readonly inputs: Map<string, RegisteredInput>
  readonly forms: Map<string, RegisteredForm>
  readonly actions: Map<string, RegisteredAction>
}

const overlayHarness = vi.hoisted<OverlayHarnessState>(() => ({
  active: false,
  isOpen: false,
  requestOpenChange: null,
  inputs: new Map(),
  forms: new Map(),
  actions: new Map(),
}))

function extractPlainText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    return node.map(extractPlainText).join("")
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children)
  }
  return ""
}

function collectFormsFromTree(node: ReactNode): void {
  Children.forEach(node, (child) => {
    if (
      !isValidElement<{
        readonly id?: string
        readonly onSubmit?: (event: FormEvent<HTMLFormElement>) => void
        readonly children?: ReactNode
      }>(child)
    ) {
      return
    }
    if (child.type === "form" && typeof child.props.id === "string") {
      overlayHarness.forms.set(child.props.id, {
        id: child.props.id,
        onSubmit: child.props.onSubmit,
      })
    }
    if (child.props.children !== undefined) {
      collectFormsFromTree(child.props.children)
    }
  })
}

interface StubOverlayContextValue {
  readonly open: boolean
  readonly setOpen: (nextOpen: boolean) => void
}

const StubOverlayContext = createContext<StubOverlayContextValue | null>(null)

type StubOpenChangeHandler = (
  open: boolean,
  details: SysthemeDialogChangeEventDetails | SysthemeSheetChangeEventDetails,
) => void

const EMPTY_OPEN_CHANGE_DETAILS = {} as SysthemeDialogChangeEventDetails &
  SysthemeSheetChangeEventDetails

function StubOverlayRoot({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: StubOpenChangeHandler | undefined
  readonly children?:
    ReactNode | ((arg: { readonly payload: unknown }) => ReactNode) | undefined
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const isControlled = openProp !== undefined
  const open = isControlled ? openProp : uncontrolledOpen

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
      onOpenChange?.(nextOpen, EMPTY_OPEN_CHANGE_DETAILS)
    },
    [isControlled, onOpenChange],
  )

  useLayoutEffect(() => {
    overlayHarness.isOpen = open
    overlayHarness.requestOpenChange = setOpen
  }, [open, setOpen])

  const resolvedChildren =
    typeof children === "function" ? children({ payload: undefined }) : children

  return createElement(
    StubOverlayContext,
    { value: { open, setOpen } },
    resolvedChildren,
  )
}

function StubOverlayTrigger({ children }: { readonly children?: ReactNode }) {
  const ctx = use(StubOverlayContext)!
  const label = extractPlainText(children).trim()
  useLayoutEffect(() => {
    overlayHarness.actions.set(label, {
      label,
      kind: "trigger",
      type: "button",
      form: undefined,
      onClick: () => ctx.setOpen(true),
    })
    return () => {
      overlayHarness.actions.delete(label)
    }
  }, [ctx, label])
  return createElement("button", { type: "button" }, label)
}

function StubOverlayClose({ children }: { readonly children?: ReactNode }) {
  const ctx = use(StubOverlayContext)!
  const label = extractPlainText(children).trim()
  useLayoutEffect(() => {
    overlayHarness.actions.set(label, {
      label,
      kind: "close",
      type: "button",
      form: undefined,
      onClick: () => ctx.setOpen(false),
    })
    return () => {
      overlayHarness.actions.delete(label)
    }
  }, [ctx, label])
  return createElement("button", { type: "button" }, label)
}

function StubOverlayContent({ children }: { readonly children?: ReactNode }) {
  const ctx = use(StubOverlayContext)!
  if (!ctx.open) {
    return null
  }
  return createElement("div", { role: "dialog" }, children)
}

function StubOverlayBody({ children }: { readonly children?: ReactNode }) {
  useLayoutEffect(() => {
    overlayHarness.forms.clear()
    collectFormsFromTree(children)
    return () => {
      overlayHarness.forms.clear()
    }
  }, [children])
  return createElement("div", null, children)
}

vi.mock("@/components/ui/systheme-sheet", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/ui/systheme-sheet")>()
  return {
    ...actual,
    SysthemeSheet(props: SysthemeSheetProps) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheet(props)
      }
      return createElement(StubOverlayRoot, {
        open: props.open,
        defaultOpen: props.defaultOpen,
        onOpenChange: props.onOpenChange as StubOpenChangeHandler | undefined,
        children: props.children as ReactNode,
      })
    },
    SysthemeSheetTrigger(
      props: Parameters<typeof actual.SysthemeSheetTrigger>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetTrigger(props)
      }
      return createElement(StubOverlayTrigger, {
        children: props.children as ReactNode,
      })
    },
    SysthemeSheetContent(
      props: Parameters<typeof actual.SysthemeSheetContent>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetContent(props)
      }
      return createElement(StubOverlayContent, {
        children: props.children as ReactNode,
      })
    },
    SysthemeSheetHeader(
      props: Parameters<typeof actual.SysthemeSheetHeader>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetHeader(props)
      }
      return createElement("div", null, props.children)
    },
    SysthemeSheetTitle(props: Parameters<typeof actual.SysthemeSheetTitle>[0]) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetTitle(props)
      }
      return createElement("h2", null, props.children as ReactNode)
    },
    SysthemeSheetDescription(
      props: Parameters<typeof actual.SysthemeSheetDescription>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetDescription(props)
      }
      return createElement("p", null, props.children as ReactNode)
    },
    SysthemeSheetBody(props: Parameters<typeof actual.SysthemeSheetBody>[0]) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetBody(props)
      }
      return createElement(StubOverlayBody, { children: props.children })
    },
    SysthemeSheetFooter(
      props: Parameters<typeof actual.SysthemeSheetFooter>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetFooter(props)
      }
      return createElement("div", null, props.children)
    },
    SysthemeSheetClose(props: Parameters<typeof actual.SysthemeSheetClose>[0]) {
      if (!overlayHarness.active) {
        return actual.SysthemeSheetClose(props)
      }
      return createElement(StubOverlayClose, {
        children: props.children as ReactNode,
      })
    },
  }
})

vi.mock("@/components/ui/systheme-dialog", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/ui/systheme-dialog")>()
  return {
    ...actual,
    SysthemeDialog(props: SysthemeDialogProps) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialog(props)
      }
      return createElement(StubOverlayRoot, {
        open: props.open,
        defaultOpen: props.defaultOpen,
        onOpenChange: props.onOpenChange as StubOpenChangeHandler | undefined,
        children: props.children as ReactNode,
      })
    },
    SysthemeDialogTrigger(
      props: Parameters<typeof actual.SysthemeDialogTrigger>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogTrigger(props)
      }
      return createElement(StubOverlayTrigger, {
        children: props.children as ReactNode,
      })
    },
    SysthemeDialogContent(
      props: Parameters<typeof actual.SysthemeDialogContent>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogContent(props)
      }
      return createElement(StubOverlayContent, {
        children: props.children as ReactNode,
      })
    },
    SysthemeDialogHeader(
      props: Parameters<typeof actual.SysthemeDialogHeader>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogHeader(props)
      }
      return createElement("div", null, props.children)
    },
    SysthemeDialogTitle(
      props: Parameters<typeof actual.SysthemeDialogTitle>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogTitle(props)
      }
      return createElement("h2", null, props.children as ReactNode)
    },
    SysthemeDialogDescription(
      props: Parameters<typeof actual.SysthemeDialogDescription>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogDescription(props)
      }
      return createElement("p", null, props.children as ReactNode)
    },
    SysthemeDialogBody(props: Parameters<typeof actual.SysthemeDialogBody>[0]) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogBody(props)
      }
      return createElement(StubOverlayBody, { children: props.children })
    },
    SysthemeDialogFooter(
      props: Parameters<typeof actual.SysthemeDialogFooter>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogFooter(props)
      }
      return createElement("div", null, props.children)
    },
    SysthemeDialogClose(
      props: Parameters<typeof actual.SysthemeDialogClose>[0],
    ) {
      if (!overlayHarness.active) {
        return actual.SysthemeDialogClose(props)
      }
      return createElement(StubOverlayClose, {
        children: props.children as ReactNode,
      })
    },
  }
})

function StubInput(props: {
  readonly id?: string | undefined
  readonly name?: string | undefined
  readonly type?: string | undefined
  readonly value?: string | readonly string[] | number | undefined
  readonly onChange?:
    ((event: ChangeEvent<HTMLInputElement>) => void) | undefined
}) {
  useLayoutEffect(() => {
    if (typeof props.name !== "string") {
      return undefined
    }
    const inputName = props.name
    overlayHarness.inputs.set(inputName, {
      name: inputName,
      value: String(props.value ?? ""),
      onChange: props.onChange,
    })
    return () => {
      overlayHarness.inputs.delete(inputName)
    }
  }, [props.name, props.onChange, props.value])

  return createElement("input", {
    id: props.id,
    name: props.name,
    type: props.type,
    value: props.value,
    readOnly: true,
  })
}

function StubButton(props: {
  readonly type?: string | undefined
  readonly form?: string | undefined
  readonly children?: ReactNode
  readonly onClick?: (() => void) | undefined
}) {
  const label = extractPlainText(props.children).trim()
  useLayoutEffect(() => {
    if (label.length === 0) {
      return undefined
    }
    overlayHarness.actions.set(label, {
      label,
      kind: "button",
      type: props.type,
      form: props.form,
      onClick: props.onClick,
    })
    return () => {
      overlayHarness.actions.delete(label)
    }
  }, [label, props.form, props.onClick, props.type])

  return createElement("button", { type: props.type ?? "button" }, label)
}

vi.mock("@/components/ui/input", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/input")>()
  return {
    ...actual,
    Input(props: Parameters<typeof actual.Input>[0]) {
      if (!overlayHarness.active) {
        return actual.Input(props)
      }
      return createElement(StubInput, {
        id: props.id,
        name: props.name,
        type: props.type,
        value: props.value,
        onChange: props.onChange,
      })
    },
  }
})

vi.mock("@/components/ui/button", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/button")>()
  return {
    ...actual,
    Button(props: Parameters<typeof actual.Button>[0]) {
      if (!overlayHarness.active) {
        return actual.Button(props)
      }
      return createElement(StubButton, {
        type: typeof props.type === "string" ? props.type : undefined,
        form: typeof props.form === "string" ? props.form : undefined,
        children: props.children as ReactNode,
        onClick: props.onClick
          ? () =>
              props.onClick?.(
                {} as Parameters<NonNullable<typeof props.onClick>>[0],
              )
          : undefined,
      })
    },
  }
})

function resetHarness(): void {
  overlayHarness.active = false
  overlayHarness.isOpen = false
  overlayHarness.requestOpenChange = null
  overlayHarness.inputs.clear()
  overlayHarness.forms.clear()
  overlayHarness.actions.clear()
}

async function clickAction(label: string): Promise<{
  readonly submittedForm: boolean
  readonly preventedDefault: boolean
}> {
  const action = overlayHarness.actions.get(label)
  if (action === undefined) {
    throw new Error(
      `Missing action "${label}" (available: ${[...overlayHarness.actions.keys()].join(", ")})`,
    )
  }
  let submittedForm = false
  let preventedDefault = false
  await act(async () => {
    if (action.kind === "button" && action.type === "submit") {
      const targetForm =
        action.form !== undefined
          ? overlayHarness.forms.get(action.form)
          : undefined
      if (targetForm?.onSubmit !== undefined) {
        submittedForm = true
        targetForm.onSubmit({
          preventDefault() {
            preventedDefault = true
          },
        } as FormEvent<HTMLFormElement>)
      }
      return
    }
    action.onClick?.()
  })
  return { submittedForm, preventedDefault }
}

async function editInput(name: string, nextValue: string): Promise<void> {
  const input = overlayHarness.inputs.get(name)
  if (input === undefined) {
    throw new Error(`Missing input "${name}"`)
  }
  await act(async () => {
    input.onChange?.({
      target: { value: nextValue },
    } as ChangeEvent<HTMLInputElement>)
  })
}

afterEach(() => {
  resetHarness()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("Profile overlay demos (F20 draft isolation, Save commit, Cancel & dismissal discard)", () => {
  it("renders SysthemeSheetDemo and SysthemeDialogDemo deterministically on SSR with valid heading/testid boundaries", () => {
    for (const Demo of [SysthemeSheetDemo, SysthemeDialogDemo] as const) {
      const first = renderToString(<Demo />)
      const second = renderToString(<Demo />)
      expect(first).toBe(second)
      expect(first).toContain("Edit Profile")
      expect(first).not.toMatch(/<h[123]\b/)
      expect(first).not.toContain("data-testid")
    }
  })

  it.each([
    {
      name: "SysthemeSheetDemo",
      Demo: SysthemeSheetDemo,
      firstField: "name",
      secondField: "username",
      initialFirst: "Alex Morgan",
      initialSecond: "@alexm",
      draftFirst: "Taylor Reed",
      draftSecond: "@treed",
      savedFirst: "Jordan Lee",
      savedSecond: "@jlee",
    },
    {
      name: "SysthemeDialogDemo",
      Demo: SysthemeDialogDemo,
      firstField: "name",
      secondField: "email",
      initialFirst: "Jean-Baptiste",
      initialSecond: "jb@example.com",
      draftFirst: "Ada Lovelace",
      draftSecond: "ada@example.com",
      savedFirst: "Grace Hopper",
      savedSecond: "grace@example.com",
    },
  ])(
    "$name separates committed and draft state across Cancel, dismissal, Breakpoint resize, and Save Changes",
    async ({
      Demo,
      firstField,
      secondField,
      initialFirst,
      initialSecond,
      draftFirst,
      draftSecond,
      savedFirst,
      savedSecond,
    }) => {
      const env = installFakeClientEnv()
      resetHarness()
      overlayHarness.active = true

      function BreakpointResizeWrapper({
        viewportTier,
      }: {
        readonly viewportTier: string
      }): ReactElement {
        return createElement(
          "div",
          { "data-tier": viewportTier },
          createElement(Demo),
        )
      }

      const root = createRoot(env.container as unknown as HTMLElement)
      try {
        await act(async () => {
          root.render(
            createElement(BreakpointResizeWrapper, { viewportTier: "lg" }),
          )
        })
        expect(overlayHarness.isOpen).toBe(false)

        // 1. Open -> edit both fields -> Cancel -> reopen MUST restore initial committed values.
        await clickAction("Edit Profile")
        expect(overlayHarness.isOpen).toBe(true)
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(initialFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(
          initialSecond,
        )

        await editInput(firstField, draftFirst)
        await editInput(secondField, draftSecond)
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(draftFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(draftSecond)

        await clickAction("Cancel")
        expect(overlayHarness.isOpen).toBe(false)

        await clickAction("Edit Profile")
        expect(overlayHarness.isOpen).toBe(true)
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(initialFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(
          initialSecond,
        )

        // 2. Edit -> dismiss (Escape/backdrop/swipe) -> reopen MUST restore committed values.
        await editInput(firstField, draftFirst)
        await editInput(secondField, draftSecond)
        await act(async () => {
          overlayHarness.requestOpenChange?.(false)
        })
        expect(overlayHarness.isOpen).toBe(false)

        await clickAction("Edit Profile")
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(initialFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(
          initialSecond,
        )

        // 3. Edit -> Breakpoint resize while open preserves draft -> Save Changes submits form and commits.
        await editInput(firstField, savedFirst)
        await editInput(secondField, savedSecond)

        await act(async () => {
          root.render(
            createElement(BreakpointResizeWrapper, { viewportTier: "base" }),
          )
        })
        expect(overlayHarness.isOpen).toBe(true)
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(savedFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(savedSecond)

        const saveResult = await clickAction("Save Changes")
        expect(saveResult.submittedForm).toBe(true)
        expect(saveResult.preventedDefault).toBe(true)
        expect(overlayHarness.isOpen).toBe(false)

        // 4. Reopen after Save -> shows newly committed values.
        await clickAction("Edit Profile")
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(savedFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(savedSecond)

        // 5. Edit saved values -> Cancel -> reopen restores the saved values (not initial defaults or discarded edits).
        await editInput(firstField, "Unsaved Edit")
        await editInput(secondField, "unsaved@invalid")
        await clickAction("Cancel")
        expect(overlayHarness.isOpen).toBe(false)

        await clickAction("Edit Profile")
        expect(overlayHarness.inputs.get(firstField)?.value).toBe(savedFirst)
        expect(overlayHarness.inputs.get(secondField)?.value).toBe(savedSecond)
      } finally {
        await act(async () => {
          root.unmount()
        })
        resetHarness()
        env.cleanup()
      }
    },
  )
})
