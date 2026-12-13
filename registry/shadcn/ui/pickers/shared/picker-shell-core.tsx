"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import { Popover } from "@/components/ui/popover"
import {
  SelectionCommitProvider,
  useSelectionCommit,
  useSelectionCommitOpenChangeBridge,
  type UseSelectionCommitOptions,
  type UseSelectionCommitResult,
} from "@/components/ui/shadcn-extended/selection-commit"
import {
  createCancelableChangeDetails,
  useIsomorphicLayoutEffect,
} from "@/lib/react-utils"
import { NOOP, subscribeNoop } from "@/lib/runtime-primitives"

const RETURN_TRUE = () => true
const RETURN_FALSE = () => false

// Before mounting, permit a server-rendered, initially open popover. Once the
// children register, only a mounted Content can own an overlay session.
function createOverlayContentStore() {
  let count = 0
  let initialized = false
  const listeners = new Set<() => void>()
  const getSnapshot = () => !initialized || count > 0
  function update(delta: number) {
    const previous = getSnapshot()
    initialized = true
    count += delta
    if (getSnapshot() !== previous) listeners.forEach((notify) => notify())
  }
  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
    getSnapshot,
    markMounted: () => update(0),
    register() {
      update(1)
      return () => update(-1)
    },
  }
}

// Only triggers without their own ID compete for the root's label. Keep the
// first mounted trigger connected when other triggers appear or disappear.
function createTriggerIds() {
  const triggers = new Set<symbol>()
  const listeners = new Set<() => void>()
  const first = () => triggers.values().next().value
  return {
    subscribe(notify: () => void) {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
    owns(token: symbol) {
      return first() === token
    },
    register(token: symbol) {
      triggers.add(token)
      if (first() === token) listeners.forEach((notify) => notify())
      return () => {
        const owner = first() === token
        triggers.delete(token)
        if (owner) listeners.forEach((notify) => notify())
      }
    },
  }
}

interface PickerHost {
  id?: string
  triggerIds: ReturnType<typeof createTriggerIds>
  registerContent: () => () => void
}

const HostContext = createContext<PickerHost | null>(null)

function usePickerHost() {
  const host = use(HostContext)
  if (!host) throw new Error("Picker parts require their picker root.")
  return host
}

export function usePickerTriggerId(explicitId?: string) {
  const { id, triggerIds } = usePickerHost()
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

export function useRegisterPickerOverlayContent() {
  const { registerContent } = usePickerHost()
  useIsomorphicLayoutEffect(registerContent, [registerContent])
}

interface InlineLabels {
  registerTitle: (id: string) => () => void
  registerDescription: (id: string) => () => void
}

export const InlinePanelContext = createContext<InlineLabels | null>(null)

function useIdStackRegistrar(onChange: (id: string | undefined) => void) {
  const idsRef = useRef<string[]>([])
  return useCallback(
    (id: string) => {
      const ids = idsRef.current
      ids.push(id)
      onChange(id)
      return () => {
        const idx = ids.lastIndexOf(id)
        if (idx !== -1) ids.splice(idx, 1)
        onChange(ids.at(-1))
      }
    },
    [onChange],
  )
}

export function InlinePanelProvider({
  onTitleIdChange,
  onDescriptionIdChange,
  children,
}: {
  onTitleIdChange: (id: string | undefined) => void
  onDescriptionIdChange: (id: string | undefined) => void
  children: ReactNode
}) {
  const registerTitle = useIdStackRegistrar(onTitleIdChange)
  const registerDescription = useIdStackRegistrar(onDescriptionIdChange)
  const labels = useMemo(
    () => ({ registerTitle, registerDescription }),
    [registerTitle, registerDescription],
  )
  return <InlinePanelContext value={labels}>{children}</InlinePanelContext>
}

interface PickerFamily {
  slotPrefix: string
  applyDisabled: boolean
  disabled: boolean
  readOnly: boolean
  ariaInvalid: boolean
  registerFocusTarget: (
    role: "trigger" | "panel",
    node: HTMLElement | null,
  ) => () => void
}

const FamilyContext = createContext<PickerFamily | null>(null)

export function usePickerFamily() {
  return use(FamilyContext)
}

export function PickerShellFamilyProvider({
  family: {
    slotPrefix,
    applyDisabled,
    ariaInvalid,
    disabled,
    readOnly,
    registerFocusTarget,
  },
  children,
}: {
  family: PickerFamily
  children: ReactNode
}) {
  const family = useMemo(
    () => ({
      slotPrefix,
      applyDisabled,
      ariaInvalid,
      disabled,
      readOnly,
      registerFocusTarget,
    }),
    [
      slotPrefix,
      applyDisabled,
      ariaInvalid,
      disabled,
      readOnly,
      registerFocusTarget,
    ],
  )
  return <FamilyContext value={family}>{children}</FamilyContext>
}

interface PickerShellContextValue<T> {
  state: { open: boolean }
  actions: Pick<
    UseSelectionCommitResult<T>,
    "registerPendingInput" | "setCommittedValue"
  > &
    Pick<UseSelectionCommitResult<T>["actions"], "select">
  commit: UseSelectionCommitResult<T>
}

const PickerShellContext =
  createContext<PickerShellContextValue<unknown> | null>(null)

export function usePickerShell<T>() {
  const context = use(PickerShellContext)
  if (!context) throw new Error("Picker parts require their picker root.")
  return context as PickerShellContextValue<T>
}

type OpenDetails = PopoverPrimitive.Root.ChangeEventDetails

export interface PickerShellProps<T> extends Pick<
  UseSelectionCommitOptions<T>,
  | "value"
  | "resetValue"
  | "emptyValue"
  | "onValueChange"
  | "open"
  | "commitMode"
  | "dismissPolicy"
  | "isEqual"
  | "isDraftValid"
  | "onCancel"
  | "onDirtyDismissAttempt"
> {
  id?: string
  defaultOpen?: boolean
  onOpenChange?: (open: boolean, details: OpenDetails) => void
  preventOpen?: boolean
  closeOnSelect?: boolean
  children?: ReactNode
}

export function PickerShell<T>({
  id,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  preventOpen,
  closeOnSelect = true,
  children,
  ...selection
}: PickerShellProps<T>) {
  const isOpenControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = openProp ?? uncontrolledOpen
  const openRef = useRef(open)
  const actionsRef = useRef<PopoverPrimitive.Root.Actions | null>(null)
  const [content] = useState(createOverlayContentStore)
  const [triggerIds] = useState(createTriggerIds)
  const host = useMemo(
    () => ({ id, triggerIds, registerContent: content.register }),
    [id, triggerIds, content],
  )
  const hasOverlay = useSyncExternalStore(
    content.subscribe,
    content.getSnapshot,
    RETURN_TRUE,
  )
  useIsomorphicLayoutEffect(content.markMounted, [content])
  useIsomorphicLayoutEffect(() => {
    openRef.current = open
  }, [open])

  const { onOverlayOpenChange, bindCommitOpenChange } =
    useSelectionCommitOpenChangeBridge<OpenDetails>({
      onOpenChange,
      preventOpen: preventOpen || !hasOverlay,
      onAfterOpenChange(next) {
        if (!isOpenControlled) {
          openRef.current = next
          setUncontrolledOpen(next)
        }
      },
    })

  const requestClose = useCallback(() => {
    if (!openRef.current) return
    if (!content.getSnapshot()) {
      // A Panel inside an external Surface must ask that owner to close.
      onOverlayOpenChange(
        false,
        createCancelableChangeDetails({
          reason: "none",
          event: new Event("none"),
          trigger: undefined,
          preventUnmountOnClose: NOOP,
        }),
      )
    } else if (actionsRef.current) {
      actionsRef.current.close()
    } else if (!isOpenControlled) {
      openRef.current = false
      setUncontrolledOpen(false)
    }
  }, [content, isOpenControlled, onOverlayOpenChange])

  const commit = useSelectionCommit<T>({
    ...selection,
    open,
    isOpenControlled,
    surface: "popover",
    closeOnImmediateSelect: closeOnSelect,
    requestClose,
  })
  useIsomorphicLayoutEffect(() => {
    bindCommitOpenChange(commit.handleOpenChange)
  }, [bindCommitOpenChange, commit.handleOpenChange])

  const context: PickerShellContextValue<T> = {
    state: { open },
    actions: {
      select: commit.actions.select,
      registerPendingInput: commit.registerPendingInput,
      setCommittedValue: commit.setCommittedValue,
    },
    commit,
  }
  return (
    <SelectionCommitProvider
      value={commit.contextValue}
      inputGuard={commit.inputGuard}
    >
      <HostContext value={host}>
        <PickerShellContext value={context as PickerShellContextValue<unknown>}>
          <Popover
            open={open && hasOverlay}
            onOpenChange={onOverlayOpenChange}
            actionsRef={actionsRef}
          >
            {children}
          </Popover>
        </PickerShellContext>
      </HostContext>
    </SelectionCommitProvider>
  )
}
