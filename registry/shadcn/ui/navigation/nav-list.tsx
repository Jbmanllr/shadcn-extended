"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
  useDrilldownContext,
} from "@/components/ui/shadcn-extended/drilldown"
import {
  NavLink as NativeNavLink,
  NavSection as NativeNavSection,
  NavPathContext,
  NativeNavSessionContext,
  type NativeNavContentProps,
  type NativeNavSession,
  type NavSectionProps,
  type NavLinkProps,
} from "@/components/ui/shadcn-extended/nav-entries"
import type { NavigationMenu } from "@/components/ui/navigation-menu"
import { isNavLinkActivation } from "@/lib/dom-utils"
import { useDrilldown, type UseDrilldownResult } from "@/hooks/use-drilldown"
import {
  useMergedRefs,
  useIsomorphicLayoutEffect,
  useSessionProps,
  useRetainedSession,
  type SessionSource,
} from "@/lib/react-utils"

export type NavListMode = "accordion" | "drilldown" | "nested-drawer"

type NativeChangeDetails = Parameters<
  NonNullable<ComponentProps<typeof NavigationMenu>["onValueChange"]>
>[1]

// Structural bindings keep inline lists independent of the overlay hook.
interface NavListOverlay {
  readonly open: boolean
  readonly session: {
    readonly phase: "ended" | "live" | "withdrawing"
  }
  readonly close: () => void
  readonly content: { readonly ref: Ref<HTMLDivElement> }
  readonly hoverCardContent: NativeNavContentProps
  readonly root: { readonly onOpenChangeComplete: (open: boolean) => void }
}

interface NavOverlay extends NavListOverlay {
  readonly session: {
    readonly id: number
    readonly phase: "ended" | "live" | "withdrawing"
  }
  readonly activeTriggerId: string | null
  readonly isHoverPreview: boolean
  readonly confirmIntent: () => void
  readonly trigger: { readonly ref: Ref<HTMLButtonElement> }
  readonly triggerRef: { readonly current: HTMLElement | null }
  getNativeRootProps(options: { active: boolean; slotId?: string }): {
    onOpenChange(open: boolean, details?: NativeChangeDetails): void
  }
}

interface AdaptedNavSessionBase {
  readonly overlay: NavListOverlay
  readonly path: readonly string[]
  readonly visit: (path: readonly string[]) => void
  readonly layer: (depth: number) => Ref<HTMLDivElement>
  readonly focus: (node: HTMLElement, path: readonly string[]) => void
  readonly accordion: (
    path: readonly string[],
  ) => Pick<AccordionRootProps, "value" | "onValueChange">
}

type AdaptedNavSession =
  | (AdaptedNavSessionBase & {
      readonly part: "menu"
      readonly directFocus?: ((key: string | null) => void) | undefined
    })
  | (AdaptedNavSessionBase & {
      readonly part: "section"
      readonly section: string | null
    })

type NavSession =
  | AdaptedNavSession
  | {
      readonly part: "triggers"
      readonly overlay: NavOverlay
      readonly section: string | null
      readonly visit: (path: readonly string[]) => void
    }
  | {
      readonly part: "native"
      readonly overlay: NavOverlay
      readonly section: string | null
      readonly visit: (path: readonly string[]) => void
      readonly focus: (node: HTMLElement, path: readonly string[]) => void
      readonly restoreDirect?: Ref<HTMLAnchorElement> | undefined
    }

const NavSessionContext = /*#__PURE__*/ createContext<NavSession | null>(null)

const NAV_SESSION = /*#__PURE__*/ Symbol("nav-session")

interface NavListSessionHandle {
  readonly [NAV_SESSION]: AdaptedNavSession
}

interface FocusedNavTarget {
  readonly node: HTMLElement
  readonly path: readonly string[]
}

function isAdaptedSession(
  session: NavSession | null,
): session is AdaptedNavSession {
  return (
    session !== null && (session.part === "menu" || session.part === "section")
  )
}

// Run after the entry refs attach, also when the last section is removed.
function NavEntryGuard() {
  const session = use(NavSessionContext)
  const requested = useRef<string | null>(null)
  useEffect(() => {
    if (
      !session ||
      (session.part !== "native" && session.part !== "triggers")
    ) {
      return
    }
    const { overlay, section, part } = session
    if (!overlay.open || !section || overlay.triggerRef.current) {
      requested.current = null
      return
    }
    if (
      requested.current === section ||
      overlay.session.phase === "withdrawing"
    )
      return
    requested.current = section
    overlay.close()
    // A controlled host can stay open. Offer the remaining destinations.
    if (part === "triggers") session.visit([])
  })
  return null
}

export interface NavListSessionOptions {
  readonly entry?: "menu" | "sections"
  readonly mode?: NavListMode
  readonly multiple?: boolean
}

type Expanded = Map<string | null, string[]>

function expandPath(
  path: readonly string[],
  previous: Expanded,
  multiple: boolean,
) {
  const expanded = new Map(previous)
  for (const [index, section] of path.entries()) {
    const parent = path[index - 1] ?? null
    const siblings = expanded.get(parent) ?? []
    if (!siblings.includes(section))
      expanded.set(parent, multiple ? [...siblings, section] : [section])
  }
  return expanded
}

interface AdaptedNavListOptions<TOverlay extends NavListOverlay> {
  readonly overlay: TOverlay
  readonly mode: NavListMode
  readonly path: readonly string[]
  readonly expanded: Expanded
  readonly visit: (path: readonly string[]) => void
  readonly onAccordionChange: (
    parent: string | null,
    next: string[],
    nextPath: readonly string[],
  ) => void
  readonly region: (node: HTMLDivElement | null) => void
  readonly focusedRef: RefObject<FocusedNavTarget | null>
  readonly onFocus?:
    ((node: HTMLElement, path: readonly string[]) => void) | undefined
  readonly direct?: boolean | undefined
  readonly multiple?: boolean | undefined
  readonly rootAccordionPath: readonly string[]
  readonly ownedChildren?: { readonly value: ReactNode } | undefined
  readonly sessionPart:
    | {
        readonly part: "menu"
        readonly directFocus?: ((key: string | null) => void) | undefined
      }
    | { readonly part: "section"; readonly section: string | null }
}

function useAdaptedNavListSession<TOverlay extends NavListOverlay>({
  overlay,
  mode,
  path,
  expanded,
  visit,
  onAccordionChange,
  region,
  focusedRef,
  onFocus,
  direct = false,
  multiple = false,
  rootAccordionPath,
  ownedChildren,
  sessionPart,
}: AdaptedNavListOptions<TOverlay>) {
  const rootId = useId()
  const drilldown = useDrilldown<string>({
    defaultView: rootId,
    stack: direct ? path : [rootId, ...path],
    resetOnClose: false,
    onStackChange(next) {
      visit(direct ? next : next.slice(1))
    },
  })

  const focus: AdaptedNavSessionBase["focus"] = (node, nextPath) => {
    focusedRef.current = { node, path: nextPath }
    onFocus?.(node, nextPath)
  }

  useIsomorphicLayoutEffect(() => {
    const target = focusedRef.current
    if (!overlay.open) focusedRef.current = null
    if (!target || overlay.session.phase !== "withdrawing" || !overlay.open)
      return
    if (
      target.node !== target.node.ownerDocument.activeElement ||
      !target.path.length
    )
      return
    visit(target.path)
  }, [focusedRef, overlay.open, overlay.session.phase, visit])

  const accordion: AdaptedNavSessionBase["accordion"] = (accordionPath) => {
    const parent = accordionPath.at(-1) ?? null
    const value = expanded.get(parent) ?? []
    return {
      value,
      onValueChange(next: string[]) {
        const expandedSet = new Set(value)
        const current =
          next.find((item) => !expandedSet.has(item)) ?? next.at(-1)
        const nextPath =
          current === undefined ? accordionPath : [...accordionPath, current]
        onAccordionChange(parent, next, nextPath)
      },
    }
  }

  const nested = mode === "nested-drawer" && drilldown.canGoBack
  function layer(depth: number): Ref<HTMLDivElement> {
    const child = path[depth]
    if (!child) return region
    return (node) => {
      if (!node || node.querySelector(`[data-section="${CSS.escape(child)}"]`))
        return
      // The requested child may no longer be present after a permissions change.
      visit(path.slice(0, depth))
      queueMicrotask(() => {
        if (node.isConnected)
          node.querySelector<HTMLElement>("a[href],button")?.focus()
      })
    }
  }

  const adaptedSession: AdaptedNavSession = {
    ...sessionPart,
    overlay,
    path,
    visit,
    layer,
    focus,
    accordion,
  }

  const list = useSessionProps({
    mode,
    drilldown,
    ref: nested ? layer(direct ? 1 : 0) : region,
    ...(ownedChildren ? { children: ownedChildren.value } : {}),
    session: { [NAV_SESSION]: adaptedSession } satisfies NavListSessionHandle,
    onNavigate: overlay.close,
    multiple,
    ...accordion(rootAccordionPath),
  })

  return {
    focus,
    root:
      mode === "drilldown"
        ? drilldown.bindOverlay<TOverlay["root"]>(overlay.root)
        : overlay.root,
    // Only the front Drawer participates in input protection and focus transfer.
    content: nested
      ? { ...overlay.content, ref: undefined, initialFocus: false as const }
      : overlay.content,
    list,
  }
}

interface OverflowVisit {
  readonly focus: AdaptedNavSessionBase["focus"]
  readonly path: readonly string[]
  readonly visit: (path: readonly string[]) => void
  readonly region: (node: HTMLDivElement | null) => void
}

/** Bind only the destinations supplied by the overflow callback to the Drawer. */
export function useNavListOverflow<TOverlay extends NavListOverlay>(
  overlay: TOverlay,
  overflow: OverflowVisit,
  mode: NavListMode = "accordion",
) {
  const focusedRef = useRef<FocusedNavTarget | null>(null)
  // An overflow visit has one path shared with the stock submenu. Project
  // that path onto accordion values without keeping a second open history.
  const expanded = useMemo(
    () => expandPath(overflow.path, new Map(), false),
    [overflow.path],
  )
  const { root, content, list } = useAdaptedNavListSession({
    overlay,
    mode,
    path: overflow.path,
    expanded,
    visit: overflow.visit,
    onAccordionChange(_parent, _next, nextPath) {
      overflow.visit(nextPath)
    },
    region: overflow.region,
    focusedRef,
    onFocus: overflow.focus,
    rootAccordionPath: [],
    sessionPart: { part: "menu" },
  })
  return { root, content, list }
}

/** Connect one shared tree to a stock NavigationMenu and an adapted host. */
export function useNavListSession<TOverlay extends NavOverlay>(
  overlay: TOverlay,
  items: ReactNode,
  {
    entry = "sections",
    multiple = false,
    mode = "accordion",
  }: NavListSessionOptions = {},
) {
  const { session: overlaySession, activeTriggerId: trigger } = overlay
  const sessionId = overlaySession.id
  const sessionActive = overlaySession.phase !== "ended"
  const focusedRef = useRef<FocusedNavTarget | null>(null)
  // While a direct link has focus, request closure instead of reopening
  // an expanded section. Keep its accordion history intact through a veto.
  const directKey = useRef<string | null>(null)
  const [leavingSection, setLeavingSection] = useState(false)
  const restoreDirect = useCallback((node: HTMLAnchorElement | null) => {
    if (
      node &&
      directKey.current !== null &&
      linkKey(node) === directKey.current
    ) {
      directKey.current = null
      node.focus()
    }
  }, [])
  function start(previous?: Expanded) {
    const path = trigger === null ? [] : [trigger]
    return {
      sessionId,
      trigger,
      path: path as readonly string[],
      expanded: expandPath(path, previous ?? new Map(), multiple),
    }
  }
  const [local, setHistory] = useState(() => start())
  if (
    overlay.open &&
    (local.sessionId !== sessionId || trigger !== local.trigger)
  ) {
    setHistory(
      start(local.sessionId === sessionId ? local.expanded : undefined),
    )
  }
  const section = local.path[0] ?? null
  const direct = entry === "sections" && section !== null
  const visit = useCallback(
    (nextPath: readonly string[]) => {
      setHistory((previous) => ({
        ...previous,
        path: nextPath,
        expanded: expandPath(nextPath, previous.expanded, multiple),
      }))
    },
    [multiple],
  )
  function directFocus(key: string | null) {
    directKey.current = key
    setLeavingSection(key !== null && section !== null)
  }
  useIsomorphicLayoutEffect(() => {
    if (!sessionActive) {
      directKey.current = null
      setLeavingSection(false)
    }
  }, [sessionActive])
  const restoreParent = useCallback((node: HTMLDivElement | null) => {
    const target = focusedRef.current
    if (!node || !target || target.node.isConnected) return
    const key = target.node.dataset.adaptiveFocus
    if (key && node.querySelector(`[data-adaptive-focus="${CSS.escape(key)}"]`))
      return
    for (let i = target.path.length - 1; i >= 0; i -= 1) {
      const parent = node.querySelector<HTMLElement>(
        `[data-section="${CSS.escape(target.path[i])}"]`,
      )
      const fallback = parent?.matches("button")
        ? parent
        : parent?.querySelector<HTMLElement>("a[href]")
      if (fallback) {
        focusedRef.current = null
        fallback.focus()
        break
      }
    }
  }, [])

  const { focus, root, content, list } = useAdaptedNavListSession({
    overlay,
    mode,
    path: local.path,
    expanded: local.expanded,
    visit,
    onAccordionChange(parent, next, nextPath) {
      setHistory((previous) => ({
        ...previous,
        path: nextPath,
        expanded: new Map(previous.expanded).set(parent, next),
      }))
    },
    region: restoreParent,
    focusedRef,
    direct,
    multiple,
    rootAccordionPath: direct ? [section] : [],
    ownedChildren: { value: items },
    sessionPart: direct
      ? { part: "section", section }
      : {
          part: "menu",
          directFocus: entry === "menu" ? directFocus : undefined,
        },
  })

  const native = {
    value: overlay.open ? section : null,
    onValueChange(next: string | null, details: NativeChangeDetails) {
      // Escape or removal can send a stationary pointer's mouseenter during
      // exit. A surviving sibling still accepts movement and presses.
      if (
        !overlay.open &&
        sessionActive &&
        (next === section || !overlay.triggerRef.current) &&
        details.reason === "trigger-hover" &&
        details.event.type === "mouseenter"
      ) {
        details.cancel()
        return
      }
      overlay
        .getNativeRootProps({ active: true, slotId: next ?? undefined })
        .onOpenChange(next !== null, details)
    },
    onOpenChangeComplete: overlay.root.onOpenChangeComplete,
  }

  const nativeSession: NativeNavSession = {
    open: overlay.open,
    section,
    region: restoreParent,
    triggerRef: overlay.trigger.ref,
    contentProps: overlay.hoverCardContent,
    isHoverPreview: overlay.isHoverPreview,
    confirmIntent: overlay.confirmIntent,
  }

  return {
    root,
    content,
    native:
      overlay.open && (section === null || leavingSection) ? null : native,
    nativeItems: (
      <NativeNavSessionContext value={nativeSession}>
        <NavSessionContext
          value={{
            part: "native",
            overlay,
            section,
            visit,
            focus,
            restoreDirect: entry === "menu" ? restoreDirect : undefined,
          }}
        >
          {items}
          <NavEntryGuard />
        </NavSessionContext>
      </NativeNavSessionContext>
    ),
    triggers:
      entry === "sections" ? (
        <NavSessionContext
          value={{ part: "triggers", overlay, section, visit }}
        >
          {items}
          <NavEntryGuard />
        </NavSessionContext>
      ) : null,
    list,
  }
}

export interface NavListContextValue {
  readonly mode: NavListMode
  readonly onNavigate: (() => void) | undefined
  readonly multiple: boolean | undefined
}

interface NavDrilldownScope {
  readonly viewId: string
  readonly backLabel: string | undefined
}

const NavListContext = /*#__PURE__*/ createContext<NavListContextValue | null>(
  null,
)

const NavDrilldownScopeContext =
  /*#__PURE__*/ createContext<NavDrilldownScope | null>(null)

function ChevronRightIcon({ className }: { readonly className?: string }) {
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
        "size-4 shrink-0 text-muted-foreground rtl:rotate-180",
        className,
      )}
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  )
}

/**
 * Reads the enclosing `<NavList>` context, or returns `null` when rendered
 * outside `<NavList>` (e.g., directly inside stock `<NavigationMenu>`).
 */
export function useNavListContext(): NavListContextValue | null {
  return use(NavListContext)
}

type AccordionRootProps = ComponentProps<typeof Accordion>

export interface NavListProps<TView extends string = string> extends Omit<
  ComponentProps<"div">,
  "children" | "defaultValue"
> {
  /**
   * Presentation pattern used inside overlays or inline sidebars.
   * @default "accordion"
   */
  readonly mode?: NavListMode | undefined
  /** Optional external `useDrilldown()` controller for `mode="drilldown"`. */
  readonly drilldown?: UseDrilldownResult<TView> | undefined
  /** Called when a `<NavLink>` is activated (unless `closeOnClick={false}` or `defaultPrevented`). */
  readonly onNavigate?: (() => void) | undefined
  /** Allows multiple `<NavSection>` items open simultaneously in `mode="accordion"`. */
  readonly multiple?: AccordionRootProps["multiple"]
  /** Initial open section values in `mode="accordion"`. */
  readonly defaultValue?: AccordionRootProps["defaultValue"]
  /** Controlled open section values in `mode="accordion"`. */
  readonly value?: AccordionRootProps["value"]
  /** Change handler for open section values in `mode="accordion"`. */
  readonly onValueChange?: AccordionRootProps["onValueChange"]
  readonly children?: ReactNode | undefined
}

function NavDrilldownRoot({ children }: { readonly children?: ReactNode }) {
  const controller = useDrilldownContext()
  const rootViewId = controller.stack[0] ?? "root"
  const isActive = controller.currentView === rootViewId
  const rootScope = useMemo<NavDrilldownScope>(
    () => ({ viewId: rootViewId, backLabel: undefined }),
    [rootViewId],
  )

  return (
    <DrilldownView id={rootViewId} nested>
      <NavDrilldownScopeContext value={rootScope}>
        <div className={isActive ? "flex flex-col gap-0.5" : "contents"}>
          {children}
        </div>
      </NavDrilldownScopeContext>
    </DrilldownView>
  )
}

interface NavListSessionSnapshot<
  TView extends string = string,
> extends NavListProps<TView> {
  readonly session?: NavListSessionHandle | undefined
}

/**
 * Overlay-agnostic navigation list container supporting `"accordion"`,
 * `"drilldown"`, and `"nested-drawer"` modes inside stock `Drawer`, `Sheet`,
 * `Dialog`, or inline sidebars while sharing `<NavSection>` and `<NavLink>`
 * with desktop stock `<NavigationMenu>`.
 */
export function NavList<TView extends string = string>({
  sessionSource,
  session: initialSession,
  mode: initialMode = "accordion",
  drilldown: initialDrilldown,
  onNavigate: initialOnNavigate,
  multiple: initialMultiple,
  defaultValue,
  value: initialValue,
  onValueChange: initialOnValueChange,
  className,
  children: initialChildren,
  ref: initialRef,
  ...props
}: NavListProps<TView> & {
  readonly sessionSource?: SessionSource<NavListSessionSnapshot<TView>>
  readonly session?: NavListSessionHandle | undefined
}) {
  const retained = useRetainedSession(sessionSource)
  const mode = retained?.mode ?? initialMode
  const drilldown = retained?.drilldown ?? initialDrilldown
  const onNavigate = retained?.onNavigate ?? initialOnNavigate
  const multiple = retained?.multiple ?? initialMultiple
  const activeSession = (retained?.session ?? initialSession)?.[NAV_SESSION]
  const contentChildren =
    retained && "children" in retained ? retained.children : initialChildren
  const children = activeSession ? (
    <NavSessionContext value={activeSession}>
      {contentChildren}
    </NavSessionContext>
  ) : (
    contentChildren
  )
  const value = retained?.value ?? initialValue
  const onValueChange = retained?.onValueChange ?? initialOnValueChange
  const ref = retained?.ref ?? initialRef
  const rootId = useId()
  const contextValue = useMemo<NavListContextValue>(
    () => ({ mode, onNavigate, multiple }),
    [mode, multiple, onNavigate],
  )

  let body: ReactNode
  switch (mode) {
    case "accordion":
      body = (
        <Accordion
          multiple={multiple}
          defaultValue={defaultValue}
          value={value}
          onValueChange={onValueChange}
          className="gap-0.5"
        >
          {children}
        </Accordion>
      )
      break
    case "drilldown": {
      const tree = <NavDrilldownRoot>{children}</NavDrilldownRoot>
      body = drilldown ? (
        <Drilldown controller={drilldown}>{tree}</Drilldown>
      ) : (
        <Drilldown defaultView={rootId}>{tree}</Drilldown>
      )
      break
    }
    case "nested-drawer":
      body = <div className="flex w-full flex-col gap-0.5">{children}</div>
      break
    default: {
      const _exhaustive: never = mode
      body = _exhaustive
    }
  }

  return (
    <NavListContext value={contextValue}>
      <div
        ref={ref}
        data-slot="nav-list"
        data-mode={mode}
        className={cn("flex w-full flex-col", className)}
        {...props}
      >
        {body}
      </div>
    </NavListContext>
  )
}

function DrilldownNavSection({
  value,
  title,
  description,
  className,
  contentClassName,
  children,
}: NavSectionProps) {
  const controller = useDrilldownContext()
  const parentScope = use(NavDrilldownScopeContext)
  const parentViewId = parentScope?.viewId ?? controller.stack[0] ?? "root"
  const sectionBackLabel =
    typeof title === "string" && title.trim().length > 0 ? title : "Back"
  const nextScope = useMemo<NavDrilldownScope>(
    () => ({ viewId: value, backLabel: sectionBackLabel }),
    [sectionBackLabel, value],
  )

  if (controller.currentView === parentViewId) {
    return (
      <DrilldownTrigger to={value} className={className}>
        {title}
      </DrilldownTrigger>
    )
  }

  const isActive = controller.currentView === value
  if (!isActive && !controller.stack.includes(value)) {
    return null
  }

  return (
    <DrilldownView
      id={value}
      nested
      title={title}
      description={description}
      backLabel={parentScope?.backLabel ?? "Back"}
      className={contentClassName}
    >
      <NavDrilldownScopeContext value={nextScope}>
        <div className={isActive ? "flex flex-col gap-0.5" : "contents"}>
          {children}
        </div>
      </NavDrilldownScopeContext>
    </DrilldownView>
  )
}

function NestedDrawerNavSection({
  value,
  title,
  description,
  className,
  contentClassName,
  children,
}: NavSectionProps) {
  const navList = use(NavListContext)
  const rawSession = use(NavSessionContext)
  const session = isAdaptedSession(rawSession) ? rawSession : null
  const parent = use(NavPathContext)
  const [localOpen, setOpen] = useState(false)
  const open = session
    ? session.overlay.open && session.path[parent.length] === value
    : localOpen
  const active = open && session?.path.at(-1) === value
  const opener = useRef<HTMLButtonElement>(null)
  const parentOnNavigate = navList?.onNavigate

  const handleNestedNavigate = useCallback(() => {
    setOpen(false)
    parentOnNavigate?.()
  }, [parentOnNavigate])

  return (
    <Drawer
      open={open}
      onOpenChange={(next) => {
        if (session) session.visit(next ? [...parent, value] : parent)
        else setOpen(next)
      }}
      showSwipeHandle
    >
      <DrawerTrigger
        ref={opener}
        data-section={value}
        render={
          <Button
            type="button"
            variant="ghost"
            className={cn(
              "min-h-11 w-full justify-between gap-2 px-3",
              className,
            )}
          />
        }
      >
        <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-start">
          {title}
        </span>
        <ChevronRightIcon />
      </DrawerTrigger>
      <DrawerContent
        {...(active ? session?.overlay.hoverCardContent : undefined)}
        initialFocus={session && !active ? false : undefined}
        finalFocus={
          session?.overlay.session.phase === "withdrawing" ? false : opener
        }
      >
        <DrawerHeader>
          <DrawerTitle>{title}</DrawerTitle>
          {description !== undefined ? (
            <DrawerDescription>{description}</DrawerDescription>
          ) : null}
        </DrawerHeader>
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pt-2",
            contentClassName,
          )}
        >
          <NavList
            mode="nested-drawer"
            ref={open ? session?.layer(parent.length + 1) : undefined}
            onNavigate={session ? parentOnNavigate : handleNestedNavigate}
          >
            {children}
          </NavList>
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/**
 * Polymorphic navigation section that adapts automatically between stock
 * `<NavigationMenuItem>` (outside `<NavList>`), `<AccordionItem>`,
 * `<DrilldownTrigger>`/`<DrilldownView>`, and nested Base UI `<Drawer>`.
 */
function PolymorphicNavSection({
  value,
  title,
  description,
  className,
  contentClassName,
  children,
}: NavSectionProps) {
  const navList = use(NavListContext)
  const session = use(NavSessionContext)
  const parent = use(NavPathContext)
  const insideSection = parent.length > 0
  const path = useMemo(() => [...parent, value], [parent, value])
  const content = <NavPathContext value={path}>{children}</NavPathContext>
  if (session?.part === "triggers") {
    const selected = session.section === value
    return (
      <Button
        type="button"
        variant="ghost"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={selected && session.overlay.open}
        ref={selected ? session.overlay.trigger.ref : undefined}
        onClick={() =>
          session.overlay
            .getNativeRootProps({ active: true, slotId: value })
            .onOpenChange(true)
        }
      >
        {title}
      </Button>
    )
  }
  if (session?.part === "section" && !insideSection) {
    return session.section === value ? content : null
  }

  if (!navList)
    return (
      <NavSection.native
        value={value}
        title={title}
        description={description}
        className={className}
        contentClassName={contentClassName}
      >
        {children}
      </NavSection.native>
    )
  const adaptedSession = isAdaptedSession(session) ? session : null
  switch (navList.mode) {
    case "accordion":
      return (
        <AccordionItem
          value={value}
          className={cn(
            "[&>[data-slot=accordion-content]]:-mx-1 [&>[data-slot=accordion-content]]:px-1",
            className,
          )}
        >
          <AccordionTrigger
            data-section={value}
            className="min-h-11 items-center px-3 py-2.5 no-underline hover:no-underline"
          >
            {title}
          </AccordionTrigger>
          <AccordionContent data-section={value} className={contentClassName}>
            {description !== undefined ? (
              <p className="px-3 pb-1 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
            <Accordion
              multiple={navList.multiple}
              {...adaptedSession?.accordion(path)}
              className="flex flex-col gap-0.5 ps-3"
            >
              {content}
            </Accordion>
          </AccordionContent>
        </AccordionItem>
      )
    case "drilldown":
      return (
        <DrilldownNavSection
          value={value}
          title={title}
          description={description}
          className={className}
          contentClassName={contentClassName}
        >
          {content}
        </DrilldownNavSection>
      )
    case "nested-drawer":
      return (
        <NestedDrawerNavSection
          value={value}
          title={title}
          description={description}
          className={className}
          contentClassName={contentClassName}
        >
          {content}
        </NestedDrawerNavSection>
      )
    default: {
      const _exhaustive: never = navList.mode
      return _exhaustive
    }
  }
}

export const NavSection = /*#__PURE__*/ Object.assign(PolymorphicNavSection, {
  native: NativeNavSection,
})

interface CustomRenderElementProps {
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly ref?: Ref<HTMLElement> | undefined
  readonly children?: ReactNode | undefined
  readonly [key: string]: unknown
}

function isEventHandlerProp(key: string): boolean {
  if (key.length <= 2 || !key.startsWith("on")) {
    return false
  }
  const code = key.charCodeAt(2)
  return code >= 65 && code <= 90
}

function isCallable(
  value: unknown,
): value is (...args: readonly unknown[]) => unknown {
  return typeof value === "function"
}

function isStyleObject(value: unknown): value is CSSProperties {
  return typeof value === "object" && value !== null
}

function mergeRenderElementProps(
  baseProps: Record<string, unknown>,
  elementProps: CustomRenderElementProps,
  mergedRef: Ref<HTMLElement> | undefined,
): CustomRenderElementProps {
  const merged: Record<string, unknown> = { ...baseProps }
  for (const [key, elementValue] of Object.entries(elementProps)) {
    if (key === "ref") {
      continue
    }
    if (key === "children") {
      merged.children = elementValue ?? merged.children
      continue
    }
    if (elementValue === undefined) {
      continue
    }
    if (key === "className") {
      merged.className = cn(
        typeof merged.className === "string" ? merged.className : undefined,
        typeof elementValue === "string" ? elementValue : undefined,
      )
      continue
    }
    if (key === "style") {
      merged.style =
        isStyleObject(merged.style) && isStyleObject(elementValue)
          ? { ...merged.style, ...elementValue }
          : elementValue
      continue
    }
    if (
      isEventHandlerProp(key) &&
      isCallable(elementValue) &&
      isCallable(merged[key])
    ) {
      const baseHandler = merged[key]
      const elementHandler = elementValue
      merged[key] = (...args: readonly unknown[]) => {
        elementHandler(...args)
        baseHandler(...args)
      }
      continue
    }
    merged[key] = elementValue
  }
  if (mergedRef !== undefined) {
    merged.ref = mergedRef
  }
  return merged
}

function AdaptedNavLink({
  href,
  active = false,
  closeOnClick = true,
  render,
  className,
  onClick,
  "aria-current": ariaCurrent,
  ref,
  children,
  onNavigate,
  insideSection,
  ...props
}: NavLinkProps & {
  readonly onNavigate: (() => void) | undefined
  readonly insideSection: boolean
}) {
  const resolvedClassName = cn(
    buttonVariants({ variant: "ghost", size: "default" }),
    "h-auto min-h-11 w-full justify-start gap-2 px-3 py-2 text-start whitespace-normal no-underline data-active:bg-muted/50 data-active:hover:bg-muted",
    insideSection && "font-normal",
    className,
  )
  const resolvedAriaCurrent = ariaCurrent ?? (active ? "page" : undefined)

  const handleClick = (event: MouseEvent<HTMLElement>) => {
    onClick?.(event as MouseEvent<HTMLAnchorElement>)
    if (!isNavLinkActivation(event) || !closeOnClick) {
      return
    }
    onNavigate?.()
  }

  const renderProps: Record<string, unknown> = {
    ...props,
    ...(href !== undefined ? { href } : {}),
    "data-slot": "nav-link",
    ...(active ? { "data-active": "" } : {}),
    ...(resolvedAriaCurrent !== undefined
      ? { "aria-current": resolvedAriaCurrent }
      : {}),
    className: resolvedClassName,
    onClick: handleClick,
    children,
  }
  const fnRendered =
    typeof render === "function" ? render(renderProps, { active }) : null

  const extraRef = isValidElement<CustomRenderElementProps>(render)
    ? render.props.ref
    : isValidElement<CustomRenderElementProps>(fnRendered)
      ? fnRendered.props.ref
      : undefined
  const mergedRenderRef = useMergedRefs<HTMLElement>(
    ref as Ref<HTMLElement> | undefined,
    extraRef,
  )

  if (typeof render === "function") {
    if (
      ref !== undefined &&
      isValidElement<CustomRenderElementProps>(fnRendered)
    ) {
      return cloneElement(fnRendered, { ref: mergedRenderRef })
    }
    return fnRendered
  }

  if (isValidElement<CustomRenderElementProps>(render)) {
    return cloneElement(
      render as ReactElement<CustomRenderElementProps>,
      mergeRenderElementProps(
        renderProps,
        render.props,
        ref !== undefined || extraRef !== undefined
          ? mergedRenderRef
          : undefined,
      ),
    )
  }

  if (href !== undefined) {
    return (
      <a
        ref={ref}
        href={href}
        data-slot="nav-link"
        data-active={active ? "" : undefined}
        aria-current={resolvedAriaCurrent}
        className={resolvedClassName}
        onClick={handleClick}
        {...props}
      >
        {children}
      </a>
    )
  }

  return (
    <Button
      ref={ref as Ref<HTMLButtonElement>}
      type="button"
      variant="ghost"
      data-slot="nav-link"
      data-active={active ? "" : undefined}
      aria-current={resolvedAriaCurrent}
      className={cn(
        "h-auto min-h-11 w-full justify-start gap-2 px-3 py-2 text-start whitespace-normal data-active:bg-muted/50 data-active:hover:bg-muted",
        insideSection && "font-normal",
        className,
      )}
      onClick={handleClick}
      {...(props as ComponentProps<typeof Button>)}
    >
      {children}
    </Button>
  )
}

function DrilldownNavLink(
  props: NavLinkProps & {
    readonly onNavigate: (() => void) | undefined
    readonly insideSection: boolean
  },
) {
  const controller = useDrilldownContext()
  const scope = use(NavDrilldownScopeContext)
  const expectedViewId = scope?.viewId ?? controller.stack[0] ?? "root"

  if (controller.currentView !== expectedViewId) {
    return null
  }

  return <AdaptedNavLink {...props} />
}

function linkKey(node: HTMLAnchorElement) {
  return node.dataset.adaptiveFocus ?? node.getAttribute("href")
}

/**
 * Polymorphic navigation link/action row that renders stock `<NavigationMenuLink>`
 * (auto-wrapped in `<NavigationMenuItem>` at top level) outside `<NavList>` and
 * a touch-safe link/button calling `onNavigate` inside `<NavList>`.
 */
function PolymorphicNavLink({ className, ...props }: NavLinkProps) {
  const navList = use(NavListContext)
  const path = use(NavPathContext)
  const insideSection = path.length > 0
  const session = use(NavSessionContext)
  const directFocus =
    !insideSection && session?.part === "menu" ? session.directFocus : undefined
  const restore =
    !insideSection && session?.part === "native"
      ? session.restoreDirect
      : undefined
  const directRef = useMergedRefs(props.ref, restore)
  const trackFocus =
    session && session.part !== "triggers" ? session.focus : undefined
  const linkProps = directFocus
    ? {
        ...props,
        onFocus(event: React.FocusEvent<HTMLAnchorElement>) {
          directFocus(linkKey(event.currentTarget))
          props.onFocus?.(event)
        },
        onBlur(event: React.FocusEvent<HTMLAnchorElement>) {
          if (event.relatedTarget) directFocus(null)
          props.onBlur?.(event)
        },
      }
    : trackFocus && insideSection
      ? {
          ...props,
          "data-adaptive-focus":
            props["data-adaptive-focus"] ??
            (props.href && JSON.stringify([...path, props.href])),
          onFocus(event: React.FocusEvent<HTMLAnchorElement>) {
            trackFocus(event.currentTarget, path)
            props.onFocus?.(event)
          },
        }
      : props
  if (session?.part === "section" && !insideSection) return null
  if (session?.part === "triggers") {
    return (
      <AdaptedNavLink
        {...linkProps}
        className={cn("w-auto", className)}
        onNavigate={undefined}
        insideSection={false}
      />
    )
  }
  if (!navList)
    return (
      <NavLink.native
        {...linkProps}
        ref={restore ? directRef : props.ref}
        className={className}
      />
    )
  const Link = navList.mode === "drilldown" ? DrilldownNavLink : AdaptedNavLink
  return (
    <Link
      {...linkProps}
      className={className}
      onNavigate={navList.onNavigate}
      insideSection={insideSection}
    />
  )
}

export const NavLink = /*#__PURE__*/ Object.assign(PolymorphicNavLink, {
  native: NativeNavLink,
})
