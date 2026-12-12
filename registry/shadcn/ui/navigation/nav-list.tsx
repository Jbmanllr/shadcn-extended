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
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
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
} from "@/components/ui/drilldown"
import {
  type NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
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
interface NavOverlay {
  readonly open: boolean
  readonly transitionGeneration: number
  readonly swapPhase: "idle" | "withdrawing"
  readonly activeTriggerId: string | null
  readonly isSwapActive: boolean
  readonly isHoverPreview: boolean
  readonly confirmIntent: () => void
  readonly close: () => void
  readonly trigger: { readonly ref: Ref<HTMLButtonElement> }
  readonly triggerRef: { readonly current: HTMLElement | null }
  readonly content: { readonly ref: Ref<HTMLDivElement> }
  readonly hoverCardContent: { readonly ref: Ref<HTMLDivElement> }
  readonly root: { readonly onOpenChangeComplete: (open: boolean) => void }
  getNativeRootProps(options: { active: boolean; slotId?: string }): {
    onOpenChange(open: boolean, details?: NativeChangeDetails): void
  }
}

interface NavSession {
  readonly overlay: NavOverlay
  readonly part: "native" | "triggers" | "section" | "menu"
  readonly section: string | null
  readonly path: readonly string[]
  readonly visit: (path: readonly string[]) => void
  readonly region: (node: HTMLDivElement | null) => void
  readonly layer: (depth: number) => Ref<HTMLDivElement>
  readonly focus: (node: HTMLElement, path: readonly string[]) => void
  readonly accordion: (
    path: readonly string[],
  ) => Pick<AccordionRootProps, "value" | "onValueChange">
}
const NavSessionContext = /*#__PURE__*/ createContext<NavSession | null>(null)

// Run after the entry refs attach, also when the last section is removed.
function NavEntryGuard() {
  const session = use(NavSessionContext)
  const requested = useRef<string | null>(null)
  useEffect(() => {
    if (!session) return
    const { overlay, section, part } = session
    if (!overlay.open || !section || overlay.triggerRef.current) {
      requested.current = null
      return
    }
    if (requested.current === section || overlay.swapPhase === "withdrawing")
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
  const { transitionGeneration: generation, activeTriggerId: trigger } = overlay
  const focused = useRef<{ node: HTMLElement; path: readonly string[] } | null>(
    null,
  )
  function start(previous?: Expanded) {
    const path = trigger === null ? [] : [trigger]
    return {
      generation,
      trigger,
      path: path as readonly string[],
      expanded: expandPath(path, previous ?? new Map(), multiple),
    }
  }
  const [history, setHistory] = useState(() => start())
  if (
    overlay.open &&
    (history.generation !== generation || trigger !== history.trigger)
  ) {
    setHistory(
      start(history.generation === generation ? history.expanded : undefined),
    )
  }
  const section = history.path[0] ?? null
  const direct = entry === "sections" && section !== null
  const visit = useCallback(
    (path: readonly string[]) => {
      setHistory((previous) => ({
        ...previous,
        path,
        expanded: expandPath(path, previous.expanded, multiple),
      }))
    },
    [multiple],
  )
  const rootId = useId()
  const drilldown = useDrilldown<string>({
    defaultView: rootId,
    stack: direct ? history.path : [rootId, ...history.path],
    resetOnClose: false,
    onStackChange(next) {
      visit(direct ? next : next.slice(1))
    },
  })
  const focus: NavSession["focus"] = (node, path) => {
    focused.current = { node, path }
  }
  useIsomorphicLayoutEffect(() => {
    const target = focused.current
    if (!overlay.open) focused.current = null
    if (!target || overlay.swapPhase !== "withdrawing" || !overlay.open) return
    const { node, path } = target
    if (node !== node.ownerDocument.activeElement || !path.length) return
    visit(path)
  }, [overlay.swapPhase, overlay.open, visit])
  const region = useCallback((node: HTMLDivElement | null) => {
    const target = focused.current
    if (!node || !target || target.node.isConnected) return
    const key = target.node.dataset.adaptiveFocus
    if (key && node.querySelector(`[data-adaptive-focus="${CSS.escape(key)}"]`))
      return
    for (const section of [...target.path].reverse()) {
      const parent = node.querySelector<HTMLElement>(
        `[data-section="${CSS.escape(section)}"]`,
      )
      const fallback = parent?.matches("button")
        ? parent
        : parent?.querySelector<HTMLElement>("a[href]")
      if (fallback) {
        focused.current = null
        fallback.focus()
        break
      }
    }
  }, [])
  const accordion: NavSession["accordion"] = (path) => {
    const parent = path.at(-1) ?? null
    const value = history.expanded.get(parent) ?? []
    return {
      value,
      onValueChange(next: string[]) {
        const current =
          next.find((item) => !value.includes(item)) ?? next.at(-1)
        setHistory({
          ...history,
          path: current === undefined ? path : [...path, current],
          expanded: new Map(history.expanded).set(parent, next),
        })
      },
    }
  }
  const native = {
    value: overlay.open ? section : null,
    onValueChange(next: string | null, details: NativeChangeDetails) {
      // Escape or removal can send a stationary pointer's mouseenter during
      // exit. A surviving sibling still accepts movement and presses.
      if (
        !overlay.open &&
        overlay.isSwapActive &&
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
  const nested = mode === "nested-drawer" && drilldown.canGoBack
  function layer(depth: number): Ref<HTMLDivElement> {
    const child = history.path[depth]
    if (!child) return region
    return (node) => {
      if (!node || node.querySelector(`[data-section="${CSS.escape(child)}"]`))
        return
      // The requested child may no longer be present after a permissions change.
      visit(history.path.slice(0, depth))
      queueMicrotask(() => {
        if (node.isConnected)
          node.querySelector<HTMLElement>("a[href],button")?.focus()
      })
    }
  }
  const binding = {
    layer,
    overlay,
    section,
    path: history.path,
    visit,
    focus,
    accordion,
    region,
  }
  function tree(part: NavSession["part"]) {
    return (
      <NavSessionContext value={{ ...binding, part }}>
        {items}
        {(part === "native" || part === "triggers") && <NavEntryGuard />}
      </NavSessionContext>
    )
  }
  return {
    root:
      mode === "drilldown"
        ? drilldown.bindOverlay<TOverlay["root"]>(overlay.root)
        : overlay.root,
    // Only the front Drawer participates in input protection and focus transfer.
    content: nested
      ? { ...overlay.content, ref: undefined, initialFocus: false as const }
      : overlay.content,
    native: overlay.open && section === null ? null : native,
    nativeItems: tree("native"),
    triggers: entry === "sections" ? tree("triggers") : null,
    list: useSessionProps({
      mode,
      drilldown,
      ref: nested ? layer(direct ? 1 : 0) : region,
      children: tree(direct ? "section" : "menu"),
      onNavigate: overlay.close,
      multiple,
      ...accordion(entry === "sections" && section !== null ? [section] : []),
    }),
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

const NavPathContext = /*#__PURE__*/ createContext<readonly string[]>([])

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
  const rootScope = useMemo<NavDrilldownScope>(
    () => ({ viewId: rootViewId, backLabel: undefined }),
    [rootViewId],
  )

  if (controller.currentView === rootViewId) {
    return (
      <DrilldownView id={rootViewId}>
        <NavDrilldownScopeContext value={rootScope}>
          <div className="flex flex-col gap-0.5">{children}</div>
        </NavDrilldownScopeContext>
      </DrilldownView>
    )
  }

  return (
    <NavDrilldownScopeContext value={rootScope}>
      {children}
    </NavDrilldownScopeContext>
  )
}

/**
 * Overlay-agnostic navigation list container supporting `"accordion"`,
 * `"drilldown"`, and `"nested-drawer"` modes inside stock `Drawer`, `Sheet`,
 * `Dialog`, or inline sidebars while sharing `<NavSection>` and `<NavLink>`
 * with desktop stock `<NavigationMenu>`.
 */
export function NavList<TView extends string = string>({
  sessionSource,
  mode = "accordion",
  drilldown: initialDrilldown,
  onNavigate,
  multiple,
  defaultValue,
  value: initialValue,
  onValueChange: initialOnValueChange,
  className,
  children: initialChildren,
  ref: initialRef,
  ...props
}: NavListProps<TView> & {
  readonly sessionSource?: SessionSource<NavListProps<TView>>
}) {
  const retained = useRetainedSession(sessionSource)
  const drilldown = retained?.drilldown ?? initialDrilldown
  const children = retained?.children ?? initialChildren
  const value = retained?.value ?? initialValue
  const onValueChange = retained?.onValueChange ?? initialOnValueChange
  const ref = retained?.ref ?? initialRef
  const rootId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const mergedRef = useMergedRefs(listRef, ref)
  useIsomorphicLayoutEffect(() => {
    if (
      mode === "drilldown" &&
      drilldown?.canGoBack &&
      listRef.current &&
      !listRef.current.querySelector('[data-slot="drilldown-view"]')
    )
      drilldown.pop()
  })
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
        ref={mergedRef}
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

export interface NavSectionProps {
  /** Unique identifier for this section across NavigationMenu, Accordion, and Drilldown. */
  readonly value: string
  /** Section trigger/header label. */
  readonly title: ReactNode
  /** Optional supporting description shown inside the section panel/header. */
  readonly description?: ReactNode | undefined
  readonly className?: string | undefined
  readonly contentClassName?: string | undefined
  readonly children?: ReactNode | undefined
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

  if (controller.currentView === value) {
    return (
      <DrilldownView
        id={value}
        title={title}
        description={description}
        backLabel={parentScope?.backLabel ?? "Back"}
        className={contentClassName}
      >
        <NavDrilldownScopeContext value={nextScope}>
          <div className="flex flex-col gap-0.5">{children}</div>
        </NavDrilldownScopeContext>
      </DrilldownView>
    )
  }

  if (controller.stack.includes(value)) {
    return (
      <NavDrilldownScopeContext value={nextScope}>
        {children}
      </NavDrilldownScopeContext>
    )
  }

  return null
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
  const session = use(NavSessionContext)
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
          session?.overlay.swapPhase === "withdrawing" ? false : opener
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
export function NavSection({
  value,
  title,
  description,
  className,
  contentClassName,
  children,
}: NavSectionProps) {
  const navList = use(NavListContext)
  const parent = use(NavPathContext)
  const path = useMemo(() => [...parent, value], [parent, value])
  const insideSection = parent.length > 0
  const session = use(NavSessionContext)
  const overlay = session?.overlay
  const selected = session?.section === value
  const previewedSibling = useRef(false)
  const content = <NavPathContext value={path}>{children}</NavPathContext>
  if (session?.part === "triggers") {
    return (
      <Button
        type="button"
        variant="ghost"
        className={className}
        aria-haspopup="dialog"
        aria-expanded={selected && overlay?.open}
        ref={selected ? overlay?.trigger.ref : undefined}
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
    return selected ? content : null
  }

  if (navList === null) {
    if (insideSection) {
      return (
        <div
          data-slot="nav-section"
          data-section={value}
          className={cn(
            "mt-1 flex flex-col gap-1 border-t border-border pt-2",
            className,
          )}
        >
          <div className="px-2 py-1 text-xs font-medium text-muted-foreground">
            {title}
          </div>
          {description !== undefined ? (
            <p className="px-2 text-xs text-muted-foreground">{description}</p>
          ) : null}
          <div className={cn("flex flex-col gap-0.5", contentClassName)}>
            {content}
          </div>
        </div>
      )
    }

    return (
      <NavigationMenuItem value={value} className={className}>
        <NavigationMenuTrigger
          ref={selected ? overlay?.trigger.ref : undefined}
          onMouseEnter={() => {
            // Moving from one open section to a sibling previews its panel
            // without turning the whole session back into a hover opening.
            if (!selected) previewedSibling.current = Boolean(overlay?.open)
          }}
          onClick={(event) => {
            if (
              selected &&
              overlay &&
              (overlay.isHoverPreview || previewedSibling.current)
            ) {
              previewedSibling.current = false
              // Base UI may ignore a quick click or close after a longer hover.
              event.preventBaseUIHandler()
              overlay.confirmIntent()
            }
          }}
          onKeyDown={(event) => {
            if (selected && event.key === "ArrowDown") {
              previewedSibling.current = false
              overlay?.confirmIntent()
            }
          }}
        >
          {title}
        </NavigationMenuTrigger>
        <NavigationMenuContent
          {...(selected ? overlay?.hoverCardContent : undefined)}
          className={contentClassName}
        >
          <div
            ref={session?.region}
            data-section={value}
            className="flex min-w-48 flex-col gap-1 p-1"
          >
            {description !== undefined ? (
              <p className="px-2 pb-1 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
            {content}
          </div>
        </NavigationMenuContent>
      </NavigationMenuItem>
    )
  }

  switch (navList.mode) {
    case "accordion":
      return (
        <AccordionItem value={value} className={className}>
          <AccordionTrigger
            data-section={value}
            className="min-h-11 items-center px-3 py-2.5 no-underline hover:no-underline"
          >
            {title}
          </AccordionTrigger>
          <AccordionContent className={contentClassName}>
            {description !== undefined ? (
              <p className="px-3 pb-1 text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
            <Accordion
              multiple={navList.multiple}
              {...session?.accordion(path)}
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

type StockNavigationMenuLinkProps = ComponentProps<typeof NavigationMenuLink>

export interface NavLinkProps extends Omit<
  ComponentProps<"a">,
  "className" | "ref"
> {
  readonly "data-adaptive-focus"?: string
  /** Whether this link represents the active destination. */
  readonly active?: boolean | undefined
  /** Whether clicking invokes `onNavigate` (inside `<NavList>`) or closes the desktop popup. Defaults to `true`. */
  readonly closeOnClick?: boolean | undefined
  /** Optional Base UI element-form or function-form custom renderer (e.g. router `<Link>`). */
  readonly render?: StockNavigationMenuLinkProps["render"]
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLAnchorElement> | undefined
}

interface CustomRenderElementProps {
  readonly className?: string | undefined
  readonly onClick?: ((event: MouseEvent<HTMLElement>) => void) | undefined
  readonly onFocus?: NavLinkProps["onFocus"]
  readonly ref?: Ref<HTMLElement> | undefined
  readonly children?: ReactNode | undefined
  readonly [key: string]: unknown
}

/** Whether this activation navigates the current browsing context. */
export function isNavLinkActivation(event: MouseEvent<HTMLElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    event.currentTarget.getAttribute("target") !== "_blank"
  )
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

  const fnRenderProps: Record<string, unknown> = {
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
    typeof render === "function" ? render(fnRenderProps, { active }) : null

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
    const elementProps = render.props
    const elementOnClick = elementProps.onClick
    const mergedOnClick = (event: MouseEvent<HTMLElement>) => {
      elementOnClick?.(event)
      handleClick(event)
    }
    return cloneElement(render as ReactElement<CustomRenderElementProps>, {
      ...props,
      ...(href !== undefined ? { href } : {}),
      "data-slot": "nav-link",
      ...(active ? { "data-active": "" } : {}),
      ...(resolvedAriaCurrent !== undefined
        ? { "aria-current": resolvedAriaCurrent }
        : {}),
      ...elementProps,
      className: cn(resolvedClassName, elementProps.className),
      onClick: mergedOnClick,
      onFocus(event: React.FocusEvent<HTMLAnchorElement>) {
        elementProps.onFocus?.(event)
        props.onFocus?.(event)
      },
      ref: mergedRenderRef,
      children: elementProps.children ?? children,
    })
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

/**
 * Polymorphic navigation link/action row that renders stock `<NavigationMenuLink>`
 * (auto-wrapped in `<NavigationMenuItem>` at top level) outside `<NavList>` and
 * a touch-safe link/button calling `onNavigate` inside `<NavList>`.
 */
export function NavLink({
  href,
  active = false,
  closeOnClick = true,
  render,
  className,
  onClick,
  "aria-current": ariaCurrent,
  ref,
  children,
  ...props
}: NavLinkProps) {
  const navList = use(NavListContext)
  const path = use(NavPathContext)
  const insideSection = path.length > 0
  const session = use(NavSessionContext)
  const linkProps =
    session && insideSection
      ? {
          ...props,
          "data-adaptive-focus":
            props["data-adaptive-focus"] ??
            (href && JSON.stringify([...path, href])),
          onFocus(event: React.FocusEvent<HTMLAnchorElement>) {
            session.focus(event.currentTarget, path)
            props.onFocus?.(event)
          },
        }
      : props
  if (session?.part === "section" && !insideSection) return null
  if (session?.part === "triggers") {
    return (
      <AdaptedNavLink
        {...linkProps}
        href={href}
        active={active}
        closeOnClick={closeOnClick}
        render={render}
        className={cn("w-auto", className)}
        onClick={onClick}
        aria-current={ariaCurrent}
        ref={ref}
        onNavigate={undefined}
        insideSection={false}
      >
        {children}
      </AdaptedNavLink>
    )
  }
  if (navList === null) {
    const linkNode = (
      <NavigationMenuLink
        ref={ref}
        {...(href === undefined ? {} : { href })}
        active={active}
        closeOnClick={closeOnClick}
        render={render}
        aria-current={ariaCurrent ?? (active ? "page" : undefined)}
        className={className}
        onClick={(event) => {
          onClick?.(event)
          if (!isNavLinkActivation(event)) event.preventBaseUIHandler()
        }}
        {...linkProps}
      >
        {children}
      </NavigationMenuLink>
    )
    return insideSection ? (
      linkNode
    ) : (
      <NavigationMenuItem>{linkNode}</NavigationMenuItem>
    )
  }

  if (navList.mode === "drilldown") {
    return (
      <DrilldownNavLink
        href={href}
        active={active}
        closeOnClick={closeOnClick}
        render={render}
        className={className}
        onClick={onClick}
        aria-current={ariaCurrent}
        ref={ref}
        onNavigate={navList.onNavigate}
        insideSection={insideSection}
        {...linkProps}
      >
        {children}
      </DrilldownNavLink>
    )
  }

  return (
    <AdaptedNavLink
      href={href}
      active={active}
      closeOnClick={closeOnClick}
      render={render}
      className={className}
      onClick={onClick}
      aria-current={ariaCurrent}
      ref={ref}
      onNavigate={navList.onNavigate}
      insideSection={insideSection}
      {...linkProps}
    >
      {children}
    </AdaptedNavLink>
  )
}
