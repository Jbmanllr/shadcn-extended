"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Drilldown,
  DrilldownBack,
  DrilldownHeader,
  DrilldownTitle,
  DrilldownTrigger,
  DrilldownView,
  useDrilldownContext,
} from "@/components/ui/shadcn-extended/drilldown"
import {
  DropdownMenuCheckboxItem,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  useDrilldown,
  type DrilldownOverlayBindableProps,
  type UseDrilldownResult,
} from "@/hooks/use-drilldown"
import {
  isEditableEventTarget,
  isImeComposingEvent,
  isNavLinkActivation,
  isRtlElement,
} from "@/lib/dom-utils"
import {
  createCancelableChangeDetails,
  mergeRefs,
  useSessionProps,
  useRetainedSession,
  type SessionSource,
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/lib/react-utils"

export type MenuListSubMode = "drilldown" | "nested-drawer"

interface MenuOverlay {
  readonly open: boolean
  readonly session: {
    readonly id: number
    readonly phase: "ended" | "live" | "withdrawing"
  }
  readonly close: () => void
  readonly root: DrilldownOverlayBindableProps
  readonly content: { readonly ref: Ref<HTMLDivElement> }
  readonly hoverCardContent: { readonly ref: Ref<HTMLDivElement> }
  readonly contentRef: { readonly current: HTMLElement | null }
}

interface MenuSession {
  readonly nativeRoot: { readonly current: HTMLDivElement | null }
  readonly overlay: MenuOverlay
  readonly drilldown: UseDrilldownResult<string>
  readonly claimDefaultOpen: (sessionId: number, parentId: string) => boolean
}

const MenuSessionContext = /*#__PURE__*/ createContext<MenuSession | null>(null)

/** Carry an accepted submenu path between native menus and adapted lists. */
export function useMenuListSession<TOverlay extends MenuOverlay>(
  overlay: TOverlay,
  items: ReactNode,
  subMode: MenuListSubMode = "drilldown",
) {
  const rootId = useId()
  const rootStack = useMemo<readonly string[]>(() => [rootId], [rootId])
  const { id: sessionId, phase: sessionPhase } = overlay.session
  const [history, setHistory] = useState<{
    readonly sessionId: number
    readonly stack: readonly string[]
    readonly reset: boolean
  }>(() => ({ sessionId, stack: rootStack, reset: false }))

  if (sessionPhase === "ended") {
    if (history.stack !== rootStack || history.sessionId !== sessionId) {
      setHistory({ sessionId, stack: rootStack, reset: true })
    }
  } else if (history.sessionId !== sessionId) {
    setHistory({ sessionId, stack: rootStack, reset: true })
  }

  const activeStack =
    sessionPhase !== "ended" && history.sessionId === sessionId
      ? history.stack
      : rootStack
  const rawDrilldown = useDrilldown<string>({
    defaultView: rootId,
    stack: activeStack,
    resetOnClose: false,
    onStackChange(next) {
      setHistory((prev) => ({
        sessionId: prev.sessionId,
        stack: next,
        reset: false,
      }))
    },
  })
  const drilldown = useMemo<UseDrilldownResult<string>>(
    () =>
      !history.reset || rawDrilldown.direction === "idle"
        ? rawDrilldown
        : { ...rawDrilldown, direction: "idle", lastPoppedView: null },
    [history.reset, rawDrilldown],
  )

  const nativeRoot = useRef<HTMLDivElement>(null)
  const defaultOpenClaimsRef = useRef<{
    readonly sessionId: number
    readonly parents: Set<string>
  } | null>(null)
  const claimDefaultOpen = useCallback(
    (activeSessionId: number, parentId: string): boolean => {
      let state = defaultOpenClaimsRef.current
      if (state === null || state.sessionId !== activeSessionId) {
        state = { sessionId: activeSessionId, parents: new Set() }
        defaultOpenClaimsRef.current = state
      }
      if (state.parents.has(parentId)) {
        return false
      }
      state.parents.add(parentId)
      return true
    },
    [],
  )
  const sessionValue = useMemo<MenuSession>(
    () => ({ overlay, drilldown, nativeRoot, claimDefaultOpen }),
    [claimDefaultOpen, drilldown, overlay],
  )
  const tree = (
    <MenuSessionContext value={sessionValue}>{items}</MenuSessionContext>
  )
  const hasActiveSubmenu = drilldown.canGoBack
  const parent = { ...overlay.content, ref: undefined }
  return {
    root:
      subMode === "drilldown"
        ? drilldown.bindOverlay<TOverlay["root"]>(overlay.root)
        : overlay.root,
    content:
      subMode === "nested-drawer" && hasActiveSubmenu
        ? { ...parent, initialFocus: false as const }
        : { ...overlay.content, initialFocus: true as const },
    nativeContent: hasActiveSubmenu
      ? { ...overlay.content, ref: nativeRoot }
      : overlay.content,
    nativeItems: tree,
    list: useSessionProps({
      subMode,
      drilldown,
      onClose: overlay.close,
      children: tree,
    }),
  }
}

export interface MenuListContextValue {
  readonly subMode: MenuListSubMode
  readonly onClose: (() => void) | undefined
  readonly drilldown: UseDrilldownResult<string> | null
  readonly rootViewId: string
}

interface MenuListState extends MenuListContextValue {
  readonly activeMenu: { current: HTMLDivElement | null }
  readonly claimDefaultOpen: (parentId: string) => boolean
}

type StaticStyleProps<T> = Omit<T, "className" | "style"> & {
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
}

type MenuButtonPassthroughProps = Omit<
  ComponentProps<typeof Button>,
  | "children"
  | "className"
  | "disabled"
  | "onClick"
  | "role"
  | "type"
  | "variant"
>

interface MenuViewContextValue {
  readonly viewId: string
  readonly parentLabel: string
}

interface MenuSubContextValue {
  readonly disabled: boolean
  readonly requestOpen: (event: MouseEvent<HTMLElement>) => void
  readonly subId: string
  readonly title: ReactNode
  readonly titleText: string
  readonly backLabel: string
  readonly captureTriggerLabel: (element: HTMLElement | null) => void
  readonly closeAll: () => void
}

interface MenuRadioGroupContextValue {
  readonly value: unknown
  readonly disabled: boolean
  readonly selectValue: (
    nextValue: unknown,
    event: MouseEvent<HTMLElement>,
  ) => boolean
}

type GroupLabelSetter = (
  updater:
    string | undefined | ((prev: string | undefined) => string | undefined),
) => void

const MenuListContext = /*#__PURE__*/ createContext<MenuListState | null>(null)
const MenuViewContext =
  /*#__PURE__*/ createContext<MenuViewContextValue | null>(null)
const MenuSubContext = /*#__PURE__*/ createContext<MenuSubContextValue | null>(
  null,
)
const MenuGroupLabelContext =
  /*#__PURE__*/ createContext<GroupLabelSetter | null>(null)
const MenuRadioGroupContext =
  /*#__PURE__*/ createContext<MenuRadioGroupContextValue | null>(null)

const MENU_ITEM_SELECTOR =
  '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'

function MenuGlyph({
  kind,
}: {
  readonly kind: "check" | "dot" | "left" | "right"
}) {
  if (kind === "dot") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="size-2.5 shrink-0"
      >
        <circle cx="12" cy="12" r="5" />
      </svg>
    )
  }
  const path =
    kind === "check"
      ? "M20 6 9 17l-5-5"
      : kind === "left"
        ? "m15 18-6-6 6-6"
        : "m9 18 6-6-6-6"
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        "size-4 shrink-0",
        kind === "right" && "text-muted-foreground rtl:rotate-180",
        kind === "left" && "rtl:rotate-180",
      )}
    >
      <path d={path} />
    </svg>
  )
}

function createMenuChangeDetails(
  event: MouseEvent<HTMLElement>,
  reason: "item-press" | "trigger-press" | "close-press" = "item-press",
) {
  return createCancelableChangeDetails({
    reason,
    event: event.nativeEvent,
    trigger: event.currentTarget,
    // Like Base UI checkbox and radio items, rows do not own a popup.
    preventUnmountOnClose() {},
  })
}

function menuRowProps<
  T extends {
    readonly label?: unknown
    readonly delay?: unknown
    readonly closeDelay?: unknown
    readonly openOnHover?: unknown
    readonly render?: unknown
    readonly nativeButton?: boolean | undefined
  },
>(
  props: T,
): Omit<
  T,
  "label" | "delay" | "closeDelay" | "openOnHover" | "nativeButton"
> & {
  readonly nativeButton: boolean
} {
  const {
    label: _label,
    delay: _delay,
    closeDelay: _closeDelay,
    openOnHover: _openOnHover,
    nativeButton,
    ...rest
  } = props
  return {
    ...rest,
    nativeButton: nativeButton ?? props.render === undefined,
  }
}

function getEnabledMenuItems(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR),
  ).filter(
    (item) =>
      item.closest('[role="menu"]') === container &&
      !item.hasAttribute("disabled") &&
      item.getAttribute("aria-disabled") !== "true" &&
      !item.hasAttribute("hidden"),
  )
}

function syncMenuTabStop(container: HTMLElement) {
  const items = getEnabledMenuItems(container)
  const current =
    items.find((item) => item === container.ownerDocument.activeElement) ??
    items.find((item) => item.tabIndex === 0) ??
    items[0]
  for (const item of items) {
    const tabIndex = item === current ? 0 : -1
    if (item.tabIndex !== tabIndex) item.tabIndex = tabIndex
  }
}

function shouldHandleMenuKey(
  event: KeyboardEvent<HTMLElement>,
  menu: HTMLElement | null,
): boolean {
  const { target } = event
  return (
    !event.defaultPrevented &&
    !isImeComposingEvent(event) &&
    menu !== null &&
    target instanceof Element &&
    event.currentTarget.contains(target) &&
    target.closest('[role="menu"]') === menu &&
    !isEditableEventTarget(target)
  )
}

function useMenuViewVisibility(): {
  readonly isCurrentView: boolean
  readonly inStack: boolean
} {
  const menuList = use(MenuListContext)
  const viewCtx = use(MenuViewContext)
  if (menuList === null || menuList.subMode === "nested-drawer") {
    return { isCurrentView: true, inStack: true }
  }
  const viewId = viewCtx?.viewId ?? menuList.rootViewId
  return {
    isCurrentView: menuList.drilldown?.currentView === viewId,
    inStack: menuList.drilldown?.stack.includes(viewId) ?? false,
  }
}

interface MenuLevelContainerProps extends Omit<
  ComponentProps<"div">,
  "children"
> {
  readonly viewId?: string | undefined
  readonly isActive: boolean
  readonly header?:
    { readonly title: ReactNode; readonly backLabel: string } | undefined
  readonly children: ReactNode
}

function MenuLevelContainer({
  viewId,
  isActive,
  header,
  className,
  children,
  onKeyDown,
  onFocus,
  "aria-label": label,
  "aria-labelledby": labelledBy,
  ref,
  ...props
}: MenuLevelContainerProps) {
  const sub = use(MenuSubContext)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const list = use(MenuListContext)
  const mergedRef = useMergedRefs<HTMLDivElement>(
    menuRef,
    ref,
    list?.activeMenu,
  )

  useIsomorphicLayoutEffect(() => {
    if (menuRef.current) syncMenuTabStop(menuRef.current)
  })

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    const container = event.currentTarget
    if (!shouldHandleMenuKey(event, container)) {
      return
    }
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return
    }
    const items = getEnabledMenuItems(container)
    if (items.length === 0) {
      return
    }
    const active = container.ownerDocument.activeElement
    const currentIndex =
      active instanceof HTMLElement ? items.indexOf(active) : -1
    const nextIndex =
      event.key === "ArrowDown"
        ? (currentIndex + 1) % items.length
        : event.key === "ArrowUp"
          ? currentIndex <= 0
            ? items.length - 1
            : currentIndex - 1
          : event.key === "Home"
            ? 0
            : items.length - 1
    event.preventDefault()
    items[nextIndex]?.focus()
  }

  const isDrilldownLevel = viewId !== undefined
  const content = (
    <>
      {isActive && header !== undefined ? (
        <DrilldownHeader>
          <DrilldownBack>{header.backLabel}</DrilldownBack>
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border/70" />
          <DrilldownTitle className="min-w-0 flex-1">
            {header.title}
          </DrilldownTitle>
        </DrilldownHeader>
      ) : null}
      <div
        {...(isDrilldownLevel && isActive ? props : undefined)}
        ref={isActive ? mergedRef : undefined}
        role={isActive ? "menu" : undefined}
        aria-label={isActive ? (label ?? sub?.titleText) : undefined}
        aria-labelledby={isActive ? labelledBy : undefined}
        tabIndex={isActive ? -1 : undefined}
        onFocus={
          isActive
            ? (event) => {
                onFocus?.(event)
                syncMenuTabStop(event.currentTarget)
              }
            : undefined
        }
        data-slot={isActive ? "menu-list" : undefined}
        onKeyDown={isActive ? handleKeyDown : undefined}
        className={
          isActive
            ? cn(
                "flex min-h-0 flex-col gap-0.5 outline-none",
                isDrilldownLevel ? className : undefined,
              )
            : "contents"
        }
      >
        {children}
      </div>
    </>
  )

  if (isDrilldownLevel) {
    return (
      <DrilldownView id={viewId} nested showHeader={false} className="gap-1">
        {content}
      </DrilldownView>
    )
  }

  return (
    <div className={cn("flex min-h-0 flex-col gap-1", className)} {...props}>
      {content}
    </div>
  )
}

interface MenuRowButtonProps extends MenuButtonPassthroughProps {
  readonly role: "menuitem" | "menuitemcheckbox" | "menuitemradio"
  readonly dataSlot: string
  readonly inset?: boolean | undefined
  readonly disabled: boolean
  readonly variant?: "default" | "destructive" | undefined
  readonly selectable?: boolean | undefined
  readonly checked?: boolean | undefined
  readonly className?: string | undefined
  readonly onActivate: (event: MouseEvent<HTMLButtonElement>) => void
  readonly children: ReactNode
}

function MenuRowButton({
  role,
  dataSlot,
  inset,
  disabled,
  variant,
  selectable = false,
  checked,
  className,
  onActivate,
  children,
  ...rest
}: MenuRowButtonProps) {
  return (
    <Button
      variant="ghost"
      role={role}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      aria-checked={selectable ? checked : undefined}
      data-slot={dataSlot}
      data-inset={inset ? "" : undefined}
      data-variant={variant}
      data-checked={selectable && checked ? "" : undefined}
      className={cn(
        "h-auto min-h-11 w-full justify-start gap-2.5 rounded-md px-3 py-2 text-start text-sm font-normal text-popover-foreground active:scale-98 focus-visible:border-ring/80 focus-visible:ring-2 focus-visible:ring-ring/50 data-[drilldown-pointer-focus]:border-transparent data-[drilldown-pointer-focus]:ring-0 data-inset:ps-9 data-[variant=destructive]:text-destructive data-[variant=destructive]:hover:bg-destructive/10 data-[variant=destructive]:hover:text-destructive data-[variant=destructive]:focus-visible:bg-destructive/10 data-[variant=destructive]:focus-visible:text-destructive data-[variant=destructive]:*:[svg]:text-destructive",
        selectable && "relative pe-10",
        className,
      )}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault()
          return
        }
        onActivate(event)
      }}
      {...rest}
    >
      {children}
    </Button>
  )
}

/**
 * Reads the active `<MenuList>` context, or returns `null` when rendered
 * outside `<MenuList>` (inside stock `DropdownMenu`, `ContextMenu`, or `Menubar`).
 */
export function useMenuListContext(): MenuListContextValue | null {
  return use(MenuListContext)
}

export interface MenuListProps extends Omit<ComponentProps<"div">, "children"> {
  /** Submenu presentation: in-place `"drilldown"` (default) or stacked `"nested-drawer"`. */
  readonly subMode?: MenuListSubMode | undefined
  /** Optional external `useDrilldown()` controller for `Escape` level-popping via `bindOverlay`. */
  readonly drilldown?: UseDrilldownResult<string> | undefined
  /** Called when an enabled non-checkbox item with `closeOnClick !== false` is activated. */
  readonly onClose?: (() => void) | undefined
  readonly children: ReactNode
}

interface MenuDrilldownBodyProps {
  readonly onClose: (() => void) | undefined
  readonly activeMenu: { current: HTMLDivElement | null }
  readonly claimDefaultOpen: (parentId: string) => boolean
  readonly label: string | undefined
  readonly labelledBy: string | undefined
  readonly children: ReactNode
}

function MenuDrilldownBody({
  onClose,
  activeMenu,
  claimDefaultOpen,
  label,
  labelledBy,
  children,
}: MenuDrilldownBodyProps) {
  const drilldown = useDrilldownContext()
  const rootViewId = drilldown.stack[0] ?? "root"
  const contextValue = useMemo<MenuListState>(
    () => ({
      subMode: "drilldown",
      onClose,
      drilldown,
      rootViewId,
      activeMenu,
      claimDefaultOpen,
    }),
    [activeMenu, claimDefaultOpen, drilldown, onClose, rootViewId],
  )
  const rootViewContext = useMemo<MenuViewContextValue>(
    () => ({ viewId: rootViewId, parentLabel: "Back" }),
    [rootViewId],
  )

  return (
    <MenuListContext value={contextValue}>
      <MenuViewContext value={rootViewContext}>
        <MenuLevelContainer
          viewId={rootViewId}
          isActive={drilldown.currentView === rootViewId}
          aria-label={label}
          aria-labelledby={labelledBy}
        >
          {children}
        </MenuLevelContainer>
      </MenuViewContext>
    </MenuListContext>
  )
}

/**
 * Overlay-agnostic touch-friendly menu list container. Pairs with polymorphic
 * `<Menu*>` parts so one shared `items` subtree works natively in stock
 * `DropdownMenu`, `ContextMenu`, and `Menubar`, or inside `<MenuList>` within
 * `Drawer`, `Sheet`, `Dialog`, or inline containers.
 */
export function MenuList({
  sessionSource,
  subMode: initialSubMode = "drilldown",
  drilldown: initialDrilldown,
  onClose: initialOnClose,
  "aria-label": label,
  "aria-labelledby": labelledBy,
  className,
  children: initialChildren,
  ref,
  ...props
}: MenuListProps & { readonly sessionSource?: SessionSource<MenuListProps> }) {
  const retained = useRetainedSession(sessionSource)
  const subMode = retained?.subMode ?? initialSubMode
  const drilldownProp = retained?.drilldown ?? initialDrilldown
  const onClose = retained?.onClose ?? initialOnClose
  const children =
    retained && "children" in retained ? retained.children : initialChildren
  const rootId = useId()
  const activeMenu = useRef<HTMLDivElement>(null)
  const defaultOpenParentsRef = useRef<Set<string> | null>(null)
  const claimDefaultOpen = useCallback((parentId: string): boolean => {
    let parents = defaultOpenParentsRef.current
    if (parents === null) {
      parents = new Set()
      defaultOpenParentsRef.current = parents
    }
    if (parents.has(parentId)) {
      return false
    }
    parents.add(parentId)
    return true
  }, [])

  const resolveFocus = useCallback(
    () =>
      activeMenu.current ? getEnabledMenuItems(activeMenu.current)[0] : null,
    [],
  )

  const nestedRootId = drilldownProp?.stack[0] ?? rootId
  const nestedDrawerContext = useMemo<MenuListState>(
    () => ({
      subMode: "nested-drawer",
      onClose,
      drilldown: null,
      rootViewId: nestedRootId,
      activeMenu,
      claimDefaultOpen,
    }),
    [claimDefaultOpen, nestedRootId, onClose],
  )
  const nestedRootViewContext = useMemo<MenuViewContextValue>(
    () => ({ viewId: nestedRootId, parentLabel: "Back" }),
    [nestedRootId],
  )

  if (subMode === "drilldown") {
    const body = (
      <MenuDrilldownBody
        onClose={onClose}
        activeMenu={activeMenu}
        claimDefaultOpen={claimDefaultOpen}
        label={label}
        labelledBy={labelledBy}
      >
        {children}
      </MenuDrilldownBody>
    )
    return drilldownProp !== undefined ? (
      <Drilldown
        ref={ref}
        controller={drilldownProp}
        resolveFocus={resolveFocus}
        className={className}
        {...props}
      >
        {body}
      </Drilldown>
    ) : (
      <Drilldown
        ref={ref}
        defaultView={rootId}
        resolveFocus={resolveFocus}
        className={className}
        {...props}
      >
        {body}
      </Drilldown>
    )
  }

  return (
    <MenuListContext value={nestedDrawerContext}>
      <MenuViewContext value={nestedRootViewContext}>
        <MenuLevelContainer
          ref={ref}
          isActive
          aria-label={label}
          aria-labelledby={labelledBy}
          className={className}
          {...props}
        >
          {children}
        </MenuLevelContainer>
      </MenuViewContext>
    </MenuListContext>
  )
}

export type MenuGroupProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuGroup>
>

export function MenuGroup({ className, ...props }: MenuGroupProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView, inStack } = useMenuViewVisibility()
  const [labelId, setLabelId] = useState<string | undefined>(undefined)
  const {
    children,
    "aria-labelledby": ariaLabelledBy,
    render,
    ref,
    ...divProps
  } = props
  const groupElement = useRender({
    defaultTagName: "div",
    enabled: menuList !== null && inStack,
    render,
    ref,
    props: isCurrentView
      ? {
          role: "group",
          "data-slot": "menu-group",
          "aria-labelledby": ariaLabelledBy ?? labelId,
          className: cn("flex w-full flex-col gap-0.5", className),
          ...divProps,
          children,
        }
      : {
          className: "contents",
          children,
        },
  })

  if (menuList === null) {
    return <DropdownMenuGroup className={className} {...props} />
  }
  if (!inStack) {
    return null
  }
  return (
    <MenuGroupLabelContext value={setLabelId}>
      {groupElement}
    </MenuGroupLabelContext>
  )
}

export type MenuLabelProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuLabel>
>

export function MenuLabel({ className, ...props }: MenuLabelProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()
  const setGroupLabelId = use(MenuGroupLabelContext)
  const generatedId = useId()
  const resolvedId = props.id ?? generatedId
  const labelRef = useRef<HTMLDivElement>(null)
  const registeredLabelIdRef = useRef<string | undefined>(undefined)
  const { inset, id: _id, render, ref, ...divProps } = props
  const labelElement = useRender({
    defaultTagName: "div",
    enabled: menuList !== null && isCurrentView,
    render,
    ref: ref !== undefined ? [labelRef, ref] : labelRef,
    props: {
      id: resolvedId,
      role: setGroupLabelId === null ? "presentation" : undefined,
      "aria-hidden": setGroupLabelId !== null ? "true" : undefined,
      "data-slot": "menu-label",
      "data-inset": inset ? "" : undefined,
      className: cn(
        "px-3 py-1.5 text-xs font-medium text-muted-foreground data-inset:ps-9",
        className,
      ),
      ...divProps,
    },
  })

  useIsomorphicLayoutEffect(() => {
    if (menuList === null || !isCurrentView || setGroupLabelId === null) {
      return
    }
    const mountedId = labelRef.current?.id || resolvedId
    registeredLabelIdRef.current = mountedId
    setGroupLabelId((current) => (current === mountedId ? current : mountedId))
  })

  useIsomorphicLayoutEffect(() => {
    if (menuList === null || !isCurrentView || setGroupLabelId === null) {
      return
    }
    return () => {
      const mountedId = registeredLabelIdRef.current
      registeredLabelIdRef.current = undefined
      if (mountedId !== undefined) {
        setGroupLabelId((current) =>
          current === mountedId ? undefined : current,
        )
      }
    }
  }, [isCurrentView, menuList, setGroupLabelId])

  if (menuList === null) {
    return <DropdownMenuLabel className={className} {...props} />
  }
  if (!isCurrentView) {
    return null
  }
  return labelElement
}

export type MenuItemProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuItem>
>

function keepsMenuOpen(event: MouseEvent<HTMLElement>) {
  return (
    event.defaultPrevented ||
    (event.currentTarget.matches("a[href]") && !isNavLinkActivation(event))
  )
}

export function MenuItem({ className, ...props }: MenuItemProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()

  if (menuList === null) {
    return (
      <DropdownMenuItem
        className={className}
        {...props}
        onClick={(event) => {
          props.onClick?.(event)
          if (keepsMenuOpen(event)) event.preventBaseUIHandler()
        }}
      />
    )
  }
  if (!isCurrentView) {
    return null
  }
  const {
    inset,
    variant = "default",
    disabled = false,
    closeOnClick = true,
    onClick,
    children,
    ...rest
  } = props

  return (
    <MenuRowButton
      role="menuitem"
      dataSlot="menu-item"
      inset={inset}
      disabled={disabled}
      variant={variant}
      className={className}
      onActivate={(event) => {
        onClick?.(
          event as unknown as Parameters<NonNullable<typeof onClick>>[0],
        )
        if (!keepsMenuOpen(event) && closeOnClick !== false) {
          menuList.onClose?.()
        }
      }}
      {...(menuRowProps(rest) as MenuButtonPassthroughProps)}
    >
      {children}
    </MenuRowButton>
  )
}

export type MenuCheckboxItemProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuCheckboxItem>
>

export function MenuCheckboxItem({
  className,
  ...props
}: MenuCheckboxItemProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()
  const [uncontrolledChecked, setUncontrolledChecked] = useState(
    props.defaultChecked ?? false,
  )

  if (menuList === null) {
    return <DropdownMenuCheckboxItem className={className} {...props} />
  }
  if (!isCurrentView) {
    return null
  }
  const {
    children,
    checked: checkedProp,
    defaultChecked: _defaultChecked,
    onCheckedChange,
    disabled = false,
    closeOnClick = false,
    inset,
    onClick,
    ...rest
  } = props
  const isChecked = checkedProp ?? uncontrolledChecked

  return (
    <MenuRowButton
      role="menuitemcheckbox"
      dataSlot="menu-checkbox-item"
      inset={inset}
      disabled={disabled}
      selectable
      checked={isChecked}
      className={className}
      onActivate={(event) => {
        onClick?.(
          event as unknown as Parameters<NonNullable<typeof onClick>>[0],
        )
        if (event.defaultPrevented) {
          return
        }
        const nextChecked = !isChecked
        const details = createMenuChangeDetails(event)
        onCheckedChange?.(nextChecked, details)
        if (details.isCanceled) {
          return
        }
        if (checkedProp === undefined) {
          setUncontrolledChecked(nextChecked)
        }
        if (closeOnClick === true) {
          menuList.onClose?.()
        }
      }}
      {...(menuRowProps(rest) as MenuButtonPassthroughProps)}
    >
      <span
        data-slot="menu-checkbox-item-indicator"
        className="pointer-events-none absolute end-3 flex size-4 items-center justify-center"
      >
        {isChecked ? <MenuGlyph kind="check" /> : null}
      </span>
      {children}
    </MenuRowButton>
  )
}

export type MenuRadioGroupProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuRadioGroup>
>

export function MenuRadioGroup({ className, ...props }: MenuRadioGroupProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()
  const [uncontrolledValue, setUncontrolledValue] = useState<unknown>(
    props.defaultValue,
  )
  const latestRef = useRef({
    valueProp: props.value as unknown,
    onValueChange: props.onValueChange,
  })
  useIsomorphicLayoutEffect(() => {
    latestRef.current = {
      valueProp: props.value as unknown,
      onValueChange: props.onValueChange,
    }
  })

  const selectValue = useCallback(
    (nextValue: unknown, event: MouseEvent<HTMLElement>): boolean => {
      const latest = latestRef.current
      const details = createMenuChangeDetails(event)
      latest.onValueChange?.(nextValue, details)
      if (details.isCanceled) {
        return false
      }
      if (latest.valueProp === undefined) {
        setUncontrolledValue(nextValue)
      }
      return true
    },
    [],
  )

  const activeValue =
    props.value !== undefined ? (props.value as unknown) : uncontrolledValue
  const isDisabled = props.disabled ?? false
  const radioContextValue = useMemo<MenuRadioGroupContextValue>(
    () => ({ value: activeValue, disabled: isDisabled, selectValue }),
    [activeValue, isDisabled, selectValue],
  )
  const {
    children,
    value: _value,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    disabled: _disabled,
    render,
    ref,
    ...divProps
  } = props
  const radioGroupElement = useRender({
    defaultTagName: "div",
    enabled: menuList !== null && isCurrentView,
    render,
    ref,
    state: { disabled: isDisabled },
    props: {
      role: "group",
      "data-slot": "menu-radio-group",
      className: cn("flex w-full flex-col gap-0.5", className),
      ...divProps,
      children,
    },
  })

  if (menuList === null) {
    return <DropdownMenuRadioGroup className={className} {...props} />
  }
  if (!isCurrentView) {
    return null
  }
  return (
    <MenuRadioGroupContext value={radioContextValue}>
      {radioGroupElement}
    </MenuRadioGroupContext>
  )
}

export type MenuRadioItemProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuRadioItem>
>

export function MenuRadioItem({ className, ...props }: MenuRadioItemProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()
  const radioGroup = use(MenuRadioGroupContext)

  if (menuList === null) {
    return <DropdownMenuRadioItem className={className} {...props} />
  }
  if (!isCurrentView) {
    return null
  }
  const {
    children,
    value,
    disabled = false,
    closeOnClick = false,
    inset,
    onClick,
    ...rest
  } = props
  const isDisabled = disabled || (radioGroup?.disabled ?? false)
  const isChecked = radioGroup !== null && Object.is(radioGroup.value, value)

  return (
    <MenuRowButton
      role="menuitemradio"
      dataSlot="menu-radio-item"
      inset={inset}
      disabled={isDisabled}
      selectable
      checked={isChecked}
      className={className}
      onActivate={(event) => {
        onClick?.(
          event as unknown as Parameters<NonNullable<typeof onClick>>[0],
        )
        if (event.defaultPrevented) {
          return
        }
        const accepted = radioGroup
          ? radioGroup.selectValue(value, event)
          : true
        if (accepted && closeOnClick === true) {
          menuList.onClose?.()
        }
      }}
      {...(menuRowProps(rest) as MenuButtonPassthroughProps)}
    >
      <span
        data-slot="menu-radio-item-indicator"
        className="pointer-events-none absolute end-3 flex size-4 items-center justify-center"
      >
        {isChecked ? <MenuGlyph kind="dot" /> : null}
      </span>
      {children}
    </MenuRowButton>
  )
}

export type MenuSeparatorProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuSeparator>
>

export function MenuSeparator({ className, ...props }: MenuSeparatorProps) {
  const menuList = use(MenuListContext)
  const { isCurrentView } = useMenuViewVisibility()

  if (menuList === null) {
    return <DropdownMenuSeparator className={className} {...props} />
  }
  if (!isCurrentView) {
    return null
  }
  return (
    <Separator
      data-slot="menu-separator"
      className={cn("my-1", className)}
      {...props}
    />
  )
}

export type MenuShortcutProps = ComponentProps<typeof DropdownMenuShortcut>

export function MenuShortcut({ className, ...props }: MenuShortcutProps) {
  const menuList = use(MenuListContext)
  if (menuList === null) {
    return (
      <DropdownMenuShortcut
        className={cn("[@media(any-hover:none)]:hidden", className)}
        {...props}
      />
    )
  }
  return (
    <span
      data-slot="menu-shortcut"
      className={cn(
        "ms-auto text-xs tracking-widest text-muted-foreground [@media(any-hover:none)]:hidden",
        className,
      )}
      {...props}
    />
  )
}

export interface MenuSubProps extends ComponentProps<typeof DropdownMenuSub> {
  /** Optional stable view ID used by `<MenuList subMode="drilldown">`. */
  readonly id?: string | undefined
  /** Optional header title shown when entering this submenu inside `<MenuList>`. */
  readonly label?: ReactNode | undefined
  /** Optional Back button label shown in `<MenuList>` submenu headers. */
  readonly backLabel?: string | undefined
}

export function MenuSub({
  id: idProp,
  label,
  backLabel,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: MenuSubProps) {
  const menuList = use(MenuListContext)
  const viewCtx = use(MenuViewContext)
  const generatedId = useId()
  const subId = idProp ?? generatedId
  const session = use(MenuSessionContext)
  const path = idProp ? session?.drilldown : undefined
  const expanded = path?.stack.includes(subId) ?? false
  const open =
    openProp ?? (path ? session?.overlay.open && expanded : undefined)
  const change: MenuSubProps["onOpenChange"] = (next, details) => {
    // Base UI relays a persistent parent's last open reason as it closes.
    // That popup is withdrawing while its session continues in the Drawer.
    if (
      !next &&
      session?.overlay.open &&
      session.nativeRoot.current?.hasAttribute("data-closed")
    )
      return
    onOpenChange?.(next, details)
    if (!path || details.isCanceled || openProp !== undefined) return
    if (next && !expanded) path.push(subId)
    // Base UI broadcasts an item press to every open popup. Only the root
    // knows whether it closed, so its close observer owns that reset.
    if (!next && expanded && details.reason !== "item-press")
      path.popTo(path.stack.indexOf(subId) - 1)
  }
  const [capturedLabel, setCapturedLabel] = useState<string | null>(null)
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)

  const captureTriggerLabel = useCallback((element: HTMLElement | null) => {
    const text = element?.textContent?.trim()
    if (text && text.length > 0) {
      setCapturedLabel((prev) => (prev === text ? prev : text))
    }
  }, [])

  const closeAll = useCallback(() => {
    if (openProp === undefined) {
      setUncontrolledOpen(false)
    }
    menuList?.onClose?.()
  }, [menuList, openProp])

  const title = label ?? capturedLabel ?? "Submenu"
  const titleText =
    typeof label === "string" ? label : (capturedLabel ?? "Back")
  const resolvedBackLabel = backLabel ?? (viewCtx?.parentLabel || "Back")

  const disabled = props.disabled ?? false
  const requestOpen = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (event.defaultPrevented) return
      const details = createMenuChangeDetails(event, "trigger-press")
      onOpenChange?.(true, details)
      if (details.isCanceled || openProp !== undefined) event.preventDefault()
    },
    [onOpenChange, openProp],
  )

  const backGuardRef = useRef({ onOpenChange, openProp })
  useIsomorphicLayoutEffect(() => {
    backGuardRef.current = { onOpenChange, openProp }
  })

  const drilldown = menuList?.drilldown ?? path
  const parent = use(MenuSubContext)
  const parentId = parent?.subId ?? viewCtx?.viewId ?? drilldown?.stack[0]
  const activeDrilldown =
    menuList?.subMode === "drilldown" ? menuList.drilldown : null
  const isActiveDrilldownSub =
    activeDrilldown !== null && activeDrilldown.currentView === subId
  const registerBackGuard = activeDrilldown?.registerBackGuard

  useIsomorphicLayoutEffect(() => {
    if (!isActiveDrilldownSub || !registerBackGuard) return
    return registerBackGuard((details) => {
      const { onOpenChange: latestOnOpenChange, openProp: latestOpenProp } =
        backGuardRef.current
      const menuDetails = createCancelableChangeDetails({
        reason: details.reason as Parameters<
          NonNullable<MenuSubProps["onOpenChange"]>
        >[1]["reason"],
        event: details.event,
        trigger: details.trigger,
        preventUnmountOnClose() {},
      })
      latestOnOpenChange?.(
        false,
        menuDetails as unknown as Parameters<
          NonNullable<MenuSubProps["onOpenChange"]>
        >[1],
      )
      if (menuDetails.isPropagationAllowed) {
        details.allowPropagation()
      }
      if (menuDetails.isCanceled) {
        details.cancel()
        return false
      }
      return latestOpenProp === undefined
    })
  }, [isActiveDrilldownSub, registerBackGuard])
  const sessionOpen = session ? session.overlay.open : true
  const sessionId = session?.overlay.session.id ?? null
  const defaultOpenAppliedRef = useRef<number | "standalone" | null>(null)
  useEffect(() => {
    if (!drilldown || openProp !== undefined || !sessionOpen) return
    const claimKey = sessionId ?? "standalone"
    if (defaultOpenAppliedRef.current === claimKey) return
    defaultOpenAppliedRef.current = claimKey
    if (
      !defaultOpen ||
      disabled ||
      drilldown.currentView !== parentId ||
      drilldown.stack.includes(subId)
    ) {
      return
    }
    const claimed =
      parentId === undefined
        ? true
        : session !== null
          ? session.claimDefaultOpen(session.overlay.session.id, parentId)
          : (menuList?.claimDefaultOpen(parentId) ?? true)
    if (!claimed) return
    drilldown.push(subId)
  }, [
    defaultOpen,
    disabled,
    drilldown,
    menuList,
    openProp,
    parentId,
    session,
    sessionId,
    sessionOpen,
    subId,
  ])
  useIsomorphicLayoutEffect(() => {
    if (!drilldown || openProp === undefined || !sessionOpen) return
    const index = drilldown.stack.indexOf(subId)
    if (
      openProp &&
      !disabled &&
      drilldown.currentView === parentId &&
      index === -1
    ) {
      drilldown.push(subId)
    } else if ((!openProp || disabled) && index > 0) {
      drilldown.popTo(index - 1)
    }
  }, [disabled, drilldown, openProp, parentId, sessionOpen, subId])

  const subContextValue = useMemo<MenuSubContextValue>(
    () => ({
      disabled,
      requestOpen,
      subId,
      title,
      titleText,
      backLabel: resolvedBackLabel,
      captureTriggerLabel,
      closeAll,
    }),
    [
      captureTriggerLabel,
      closeAll,
      disabled,
      requestOpen,
      resolvedBackLabel,
      subId,
      title,
      titleText,
    ],
  )

  if (menuList === null) {
    return (
      <DropdownMenuSub
        open={open}
        defaultOpen={defaultOpen}
        onOpenChange={change}
        {...props}
      >
        <MenuSubContext value={subContextValue}>{children}</MenuSubContext>
      </DropdownMenuSub>
    )
  }

  if (menuList.subMode === "nested-drawer") {
    return (
      <MenuSubContext value={subContextValue}>
        <Drawer
          open={!disabled && (open ?? uncontrolledOpen)}
          swipeDirection="down"
          onOpenChange={(nextOpen, details) => {
            change(
              nextOpen,
              details as unknown as Parameters<
                NonNullable<typeof onOpenChange>
              >[1],
            )
            if (details.isCanceled) {
              return
            }
            if (open === undefined) {
              setUncontrolledOpen(nextOpen)
            }
          }}
        >
          {children}
        </Drawer>
      </MenuSubContext>
    )
  }

  return <MenuSubContext value={subContextValue}>{children}</MenuSubContext>
}

export type MenuSubTriggerProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuSubTrigger>
>

export function MenuSubTrigger({ className, ...props }: MenuSubTriggerProps) {
  const menuList = use(MenuListContext)
  const subCtx = use(MenuSubContext)
  const { isCurrentView } = useMenuViewVisibility()

  if (menuList === null) {
    return <DropdownMenuSubTrigger className={className} {...props} />
  }
  if (!isCurrentView || subCtx === null) {
    return null
  }
  const {
    inset,
    disabled: triggerDisabled,
    onClick,
    onKeyDown,
    children,
    ...rest
  } = props
  const disabled = subCtx.disabled || Boolean(triggerDisabled)
  const { render, nativeButton, ...triggerProps } = menuRowProps(rest)

  const handleForwardKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(
      event as unknown as Parameters<NonNullable<typeof onKeyDown>>[0],
    )
    if (disabled || !shouldHandleMenuKey(event, menuList.activeMenu.current)) {
      return
    }
    if (
      event.key ===
      (isRtlElement(event.currentTarget) ? "ArrowLeft" : "ArrowRight")
    ) {
      event.preventDefault()
      event.currentTarget.click()
    }
  }

  if (menuList.subMode === "nested-drawer") {
    return (
      <DrawerTrigger
        disabled={disabled}
        nativeButton={nativeButton}
        render={
          <Button
            variant="ghost"
            render={render as ComponentProps<typeof Button>["render"]}
            nativeButton={nativeButton}
            role="menuitem"
            aria-haspopup="menu"
            disabled={disabled}
            aria-disabled={disabled || undefined}
            data-slot="menu-sub-trigger"
            data-inset={inset ? "" : undefined}
            className={cn(
              "h-auto min-h-11 w-full justify-between gap-2.5 rounded-md px-3 py-2 text-start text-sm font-normal text-popover-foreground active:scale-98 focus-visible:border-ring/80 focus-visible:ring-2 focus-visible:ring-ring/50 data-inset:ps-9",
              className,
            )}
            onKeyDown={handleForwardKeyDown}
          />
        }
        onClick={(event) => {
          subCtx.captureTriggerLabel(event.currentTarget)
          onClick?.(
            event as unknown as Parameters<NonNullable<typeof onClick>>[0],
          )
        }}
        {...(triggerProps as Omit<
          ComponentProps<typeof DrawerTrigger>,
          "children" | "disabled" | "onClick" | "render"
        >)}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-start">
          {children}
        </span>
        <MenuGlyph kind="right" />
      </DrawerTrigger>
    )
  }

  return (
    <DrilldownTrigger
      to={subCtx.subId}
      render={render as ComponentProps<typeof Button>["render"]}
      nativeButton={nativeButton}
      role="menuitem"
      aria-haspopup="menu"
      aria-expanded={false}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      data-inset={inset ? "" : undefined}
      className={cn(
        "h-auto min-h-11 w-full justify-between gap-2.5 rounded-md px-3 py-2 text-start text-sm font-normal text-popover-foreground data-inset:ps-9",
        className,
      )}
      onKeyDown={handleForwardKeyDown}
      onClick={(event) => {
        subCtx.captureTriggerLabel(event.currentTarget)
        onClick?.(
          event as unknown as Parameters<NonNullable<typeof onClick>>[0],
        )
        subCtx.requestOpen(event)
      }}
      {...(triggerProps as Omit<
        ComponentProps<typeof DrilldownTrigger>,
        | "children"
        | "className"
        | "disabled"
        | "onClick"
        | "onKeyDown"
        | "role"
        | "to"
      >)}
    >
      {children}
    </DrilldownTrigger>
  )
}

export type MenuSubContentProps = StaticStyleProps<
  ComponentProps<typeof DropdownMenuSubContent>
>

export function MenuSubContent({
  className,
  children,
  ...props
}: MenuSubContentProps) {
  const menuList = use(MenuListContext)
  const subCtx = use(MenuSubContext)
  const session = use(MenuSessionContext)
  const active = session && session.drilldown.currentView === subCtx?.subId
  const content = active ? session.overlay.hoverCardContent : undefined
  const popupRef = content?.ref
  const nativeRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || !popupRef) return
      // Native menus focus each open submenu trigger as their parent mounts.
      // Wait for that handoff before restoring the active command.
      let attached = true
      let detach: (() => void) | undefined
      queueMicrotask(() => {
        if (attached) detach = mergeRefs(popupRef)(node)
      })
      return () => {
        attached = false
        detach?.()
      }
    },
    [popupRef],
  )
  const mergedRef = useMergedRefs(props.ref, nativeRef)
  const drawerRef = useMergedRefs(props.ref, content?.ref)
  const subViewContext = useMemo<MenuViewContextValue>(
    () => ({
      viewId: subCtx?.subId ?? "",
      parentLabel: subCtx?.titleText ?? "Back",
    }),
    [subCtx?.subId, subCtx?.titleText],
  )

  if (menuList === null) {
    return (
      <DropdownMenuSubContent
        className={className}
        {...props}
        {...content}
        finalFocus={
          session?.overlay.session.phase === "withdrawing"
            ? false
            : props.finalFocus
        }
        ref={mergedRef}
      >
        {children}
      </DropdownMenuSubContent>
    )
  }
  if (subCtx === null) {
    return null
  }

  const {
    align: _align,
    alignOffset: _alignOffset,
    side: _side,
    sideOffset: _sideOffset,
    finalFocus,
    render: _render,
    ref: callerRef,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    ...rawSurfaceProps
  } = props
  const { "data-slot": _dataSlot, ...surfaceProps } =
    rawSurfaceProps as typeof rawSurfaceProps & {
      readonly "data-slot"?: string | undefined
    }

  if (menuList.subMode === "nested-drawer") {
    return (
      <DrawerContent
        {...surfaceProps}
        {...content}
        ref={drawerRef}
        className={className}
        initialFocus={
          session && !active
            ? false
            : session
              ? () => {
                  const menu =
                    session.overlay.contentRef.current?.querySelector<HTMLElement>(
                      '[role="menu"]',
                    )
                  return menu && getEnabledMenuItems(menu)[0]
                }
              : undefined
        }
        finalFocus={
          session?.overlay.session.phase === "withdrawing" ? false : finalFocus
        }
      >
        <DrawerHeader className="flex-row items-center gap-2 border-b border-border/60 pb-2.5 text-start md:gap-2">
          <DrawerClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto min-h-11 min-w-11 shrink-0 gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground active:scale-97"
              />
            }
          >
            <MenuGlyph kind="left" />
            <span>{subCtx.backLabel}</span>
          </DrawerClose>
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-border/70" />
          <DrawerTitle className="min-w-0 flex-1 truncate text-sm font-medium tracking-tight">
            {subCtx.title}
          </DrawerTitle>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          <MenuList
            subMode="nested-drawer"
            onClose={subCtx.closeAll}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabelledBy}
          >
            {children}
          </MenuList>
        </div>
      </DrawerContent>
    )
  }

  const drilldown = menuList.drilldown
  if (!(drilldown?.stack.includes(subCtx.subId) ?? false)) {
    return null
  }

  return (
    <MenuViewContext value={subViewContext}>
      <MenuLevelContainer
        {...surfaceProps}
        ref={callerRef}
        viewId={subCtx.subId}
        isActive={drilldown?.currentView === subCtx.subId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        header={{ title: subCtx.title, backLabel: subCtx.backLabel }}
        className={className}
      >
        {children}
      </MenuLevelContainer>
    </MenuViewContext>
  )
}
