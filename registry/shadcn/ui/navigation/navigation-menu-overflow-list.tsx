"use client"

import {
  useState,
  useMemo,
  useCallback,
  useRef,
  Fragment,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ComponentProps,
  type ReactNode,
} from "react"
import { cn } from "cn"
import { useRender } from "@base-ui/react/use-render"
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import {
  NativeNavSessionContext,
  NativeNavLink,
  NavLink,
  NavSection,
  type NativeNavSession,
  type NavSectionProps,
  type NavLinkProps,
} from "@/components/ui/shadcn-extended/nav-entries"
import {
  type NavigationMenu,
  NavigationMenuItem,
  NavigationMenuTrigger,
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  iconProbe,
  inertLabelProbe,
  overflowChildren,
  overflowLink,
  uniqueOverflowKey,
  useOverflowList,
  type OverflowDestinationEntry,
  type OverflowHandoff,
  type OverflowListProps,
} from "@/components/ui/shadcn-extended/overflow-list"
import { escapeAttributeValue } from "@/lib/dom-utils"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"

const NAV_ENTRY_PROBE_OPTIONS = {
  probeElement(part: ReactElement, key: number) {
    if (
      isValidElement<ComponentProps<"svg">>(part) &&
      typeof part.type !== "string" &&
      (part.props["aria-hidden"] === true ||
        part.props["aria-hidden"] === "true")
    ) {
      return iconProbe(part.props, key)
    }
    return null
  },
}

function* suffix(count: number) {
  for (let start = count - 1; start >= 0; start--) yield { start, end: count }
}

function linkProbe({ children, className, style, active }: NavLinkProps) {
  const parts = inertLabelProbe(children, NAV_ENTRY_PROBE_OPTIONS)
  if (!parts) return null
  return (
    <NavigationMenuLink
      className={className}
      render={({ className }) => (
        <span
          className={cn(className, "transition-none")}
          style={style}
          data-active={active ? "" : undefined}
        >
          {parts}
        </span>
      )}
    />
  )
}

function triggerProbe({
  className,
  children,
}: {
  className: string
  children: ReactNode
}) {
  return (
    <NavigationMenuLink
      className={className}
      render={({ className }) => (
        <span className={cn(className, "transition-none")}>{children}</span>
      )}
    />
  )
}

function sectionEntry(
  {
    title,
    value,
    children,
    description,
    className,
    contentClassName,
  }: NavSectionProps,
  child: ReactElement<NavSectionProps>,
  path: readonly string[],
  seen: Map<string, number>,
  session?: SectionSession,
): OverflowDestinationEntry | null {
  const label = inertLabelProbe(title, NAV_ENTRY_PROBE_OPTIONS)
  const key = uniqueOverflowKey(sectionKey(value), seen)
  const branch = [...path, value]
  const entries = overflowChildren(children).map((node) =>
    navigationEntry(node, branch, seen, session),
  )
  const nested = entries.filter((entry) => entry !== null)
  if (!label || !nested.length || entries.length !== nested.length) return null
  const item = cloneElement(
    child,
    { key },
    nested.map((entry) => entry.item),
  )
  const active = nested.some((entry) => entry.active)
  const menu = (
    <>
      {description != null && (
        <p className="px-2 text-xs text-muted-foreground">{description}</p>
      )}
      {nested.map((entry) => (
        <Fragment key={entry.key}>{entry.menu}</Fragment>
      ))}
    </>
  )
  return {
    kind: "destination",
    key,
    empty: (
      <NativeNavSessionContext value="hidden">{item}</NativeNavSessionContext>
    ),
    row: (
      <NativeNavSessionContext value={session?.native ?? null}>
        {item}
      </NativeNavSessionContext>
    ),
    item,
    active,
    probe: (
      <NavigationMenuItem className={className} render={<span />}>
        <NavigationMenuTrigger
          render={({ className, children }) => (
            <span className={cn(className, "transition-none")}>{children}</span>
          )}
        >
          {label}
        </NavigationMenuTrigger>
      </NavigationMenuItem>
    ),
    menu: path.length ? (
      <DropdownMenuGroup data-section={value} className={className}>
        <DropdownMenuLabel>{title}</DropdownMenuLabel>
        {menu}
      </DropdownMenuGroup>
    ) : (
      <DropdownMenuSub {...session?.sub(value)}>
        {/* The coordinated submenu shares the session's path and focus.
            Independent child popups must still defer a Surface Swap. */}
        <DropdownMenuSubTrigger
          data-adaptive-inline={session ? "" : undefined}
          onMouseEnter={(event) => {
            // A Surface Swap can put the trigger under a stationary pointer.
            // Base UI still follows mouse movement and clicks on the trigger.
            if (session?.handoff.panelKey === key) event.preventBaseUIHandler()
          }}
          data-adaptive-focus={key}
          data-active={active ? "" : undefined}
          className="data-active:bg-muted"
        >
          {title}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent
          data-section={value}
          ref={session?.region}
          className={contentClassName}
        >
          {menu}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    ),
  }
}

// Keep Base UI's composite registration on the stable list item. Only the
// live control owns the consumer ref, handlers and router. Arrow keys land on
// the list item and immediately continue to that control.
function LinkSlot({
  ref,
  children,
  onFocus,
}: {
  ref?: React.Ref<HTMLElement> | undefined
  children?: ReactNode
  onFocus?: React.FocusEventHandler<HTMLElement> | undefined
}) {
  return (
    <NavigationMenuItem
      ref={useMergedRefs(ref)}
      hidden={!children}
      tabIndex={children ? -1 : undefined}
      onFocus={(event) => {
        const slot = event.currentTarget
        if (slot === event.target)
          slot.querySelector<HTMLElement>("a,button")?.focus()
        else if (slot.contains(event.target)) onFocus?.(event)
      }}
    >
      {children}
    </NavigationMenuItem>
  )
}

function RowAnchor({
  link,
  props,
}: {
  link: NavLinkProps
  props: ComponentProps<"a">
}) {
  return useRender({
    defaultTagName: "a",
    render: link.render,
    ref: link.ref,
    state: { active: link.active ?? false },
    props: { ...props },
  })
}

function LinkItem({ link }: { link?: NavLinkProps }) {
  return (
    <NativeNavLink
      {...link}
      ref={undefined}
      render={({ ref, ...props }) => (
        <LinkSlot ref={ref}>
          {link && <RowAnchor link={link} props={props} />}
        </LinkSlot>
      )}
    />
  )
}

function triggerItem(panel: ((className?: string) => ReactNode) | null) {
  return (
    <NavigationMenuLink
      render={({ ref, className, onFocus }) => (
        <LinkSlot ref={ref} onFocus={onFocus}>
          {panel?.(className)}
        </LinkSlot>
      )}
    />
  )
}

function navigationEntry(
  child: ReactNode,
  path: readonly string[],
  seen: Map<string, number>,
  session?: SectionSession,
): OverflowDestinationEntry | null {
  if (!isValidElement(child)) return null
  const type = child.type
  const native =
    typeof type === "function" && "native" in type ? type.native : type
  if (native === NavSection) {
    const section = child as ReactElement<NavSectionProps>
    return sectionEntry(section.props, section, path, seen, session)
  }
  if (native !== NavLink) return null
  const link = child.props as NavLinkProps
  const probe = path.length ? null : linkProbe(link)
  if (!path.length && !probe) return null
  const entry = overflowLink({
    row: child,
    item: child,
    link,
    probe,
    path,
    seen,
  })
  return path.length
    ? entry
    : { ...entry, row: <LinkItem link={link} />, empty: <LinkItem /> }
}

type NativeRoot = ComponentProps<typeof NavigationMenu>
type ChangeDetails = Parameters<NonNullable<NativeRoot["onValueChange"]>>[1]

export interface NavigationMenuOverflowOptions {
  readonly value?: string | null
  readonly defaultValue?: string | null
  readonly onValueChange?: (
    value: string | null,
    details: ChangeDetails,
  ) => void
  readonly overlay?: OverflowListProps["overlay"]
}

const EMPTY_OVERFLOW_PATH: readonly string[] = []
const sectionPrefix = "section:"
function sectionKey(value: string) {
  return sectionPrefix + value
}

export function useNavigationMenuOverflow({
  value: controlled,
  defaultValue = null,
  onValueChange,
  overlay,
}: NavigationMenuOverflowOptions = {}) {
  const [uncontrolled, setValue] = useState(defaultValue)
  const value = controlled === undefined ? uncontrolled : controlled
  const actionsRef =
    useRef<NonNullable<NativeRoot["actionsRef"]>["current"]>(null)
  const overlaySession = overlay?.session
  const [pathState, setPathState] = useState<{
    readonly path: readonly string[]
    readonly sessionId: number | null
  }>(() => ({
    path: EMPTY_OVERFLOW_PATH,
    sessionId: overlaySession?.id ?? null,
  }))
  const latestSessionRef = useRef(overlaySession)
  useIsomorphicLayoutEffect(() => {
    latestSessionRef.current = overlaySession
  })
  const path =
    overlaySession === undefined
      ? pathState.path
      : overlaySession.phase !== "ended" &&
          pathState.sessionId === overlaySession.id
        ? pathState.path
        : EMPTY_OVERFLOW_PATH
  const visit = useCallback(
    (
      next:
        | readonly string[]
        | ((previous: readonly string[]) => readonly string[]),
    ) => {
      setPathState((previous) => {
        const currentSession = latestSessionRef.current
        const currentPath =
          currentSession === undefined
            ? previous.path
            : currentSession.phase !== "ended" &&
                previous.sessionId === currentSession.id
              ? previous.path
              : EMPTY_OVERFLOW_PATH
        const nextPath = typeof next === "function" ? next(currentPath) : next
        const targetSessionId =
          currentSession === undefined
            ? null
            : currentSession.phase === "ended"
              ? currentSession.id + 1
              : currentSession.id
        if (
          nextPath === previous.path &&
          previous.sessionId === targetSessionId
        ) {
          return previous
        }
        return { path: nextPath, sessionId: targetSessionId }
      })
    },
    [],
  )
  const submenu = path.length ? sectionKey(path[0]) : null
  const [preview, setPreview] = useState(false)
  const confirmIntent = useCallback(() => setPreview(false), [])
  type Destination = { key: string; path: readonly string[] }
  const openedAt = useRef(0)
  const moving = useRef(false)
  const focused = useRef<Destination | null>(null)
  const arriving = useRef<Destination | null>(null)
  useIsomorphicLayoutEffect(() => {
    if (overlay?.open && overlay.session.phase === "withdrawing" && submenu)
      arriving.current = focused.current
  }, [overlay?.open, overlay?.session.phase, submenu])
  const region = useCallback((node: HTMLDivElement | null) => {
    if (!node || !arriving.current) return
    const destination = arriving.current
    const frameId = requestAnimationFrame(() => {
      if (!node.isConnected || arriving.current !== destination) return
      arriving.current = null
      const target = node.querySelector<HTMLElement>(
        '[data-adaptive-focus="' + escapeAttributeValue(destination.key) + '"]',
      )
      if (target) {
        target.focus()
        return
      }
      for (let i = destination.path.length - 1; i >= 0; i -= 1) {
        const parent = node.querySelector<HTMLElement>(
          '[data-section="' +
            escapeAttributeValue(destination.path[i]) +
            '"] a[href]',
        )
        if (parent) {
          parent.focus()
          return
        }
      }
      node.querySelector<HTMLElement>("a[href]")?.focus()
    })
    return () => {
      cancelAnimationFrame(frameId)
    }
  }, [])
  const root = {
    value,
    actionsRef,
    onValueChange(next: string | null, details: ChangeDetails) {
      // Base UI delays hover requests. A mouseleave queued before a newer
      // keyboard or pointer activation belongs to the previous visit.
      if (
        details.reason === "trigger-hover" &&
        details.event.timeStamp < openedAt.current
      ) {
        details.cancel()
        return
      }
      onValueChange?.(next, details)
      if (details.isCanceled) return
      // An explicit dismissal after a declined resize closes the visit.
      // Only an accepted transfer should open the arriving panel.
      moving.current = next === null && details.reason === "imperative-action"
      if (next !== null) {
        openedAt.current = details.event.timeStamp
        setPreview(details.reason === "trigger-hover")
        focused.current = null
      }
      if (controlled === undefined) setValue(next)
    },
    onFocusCapture(event: React.FocusEvent<HTMLElement>) {
      const key = event.target.dataset.adaptiveFocus
      if (key && event.target.matches("a")) {
        const focusedPath: string[] = []
        for (
          let ancestor = event.target.parentElement;
          ancestor;
          ancestor = ancestor.parentElement
        ) {
          if (ancestor.dataset.section)
            focusedPath.push(ancestor.dataset.section)
        }
        focusedPath.reverse()
        focused.current = { key, path: focusedPath }
        if (
          overlay?.open &&
          focusedPath.length &&
          event.target.closest('[role="menu"]')
        )
          visit((previous) =>
            previous.length === focusedPath.length &&
            previous.every((part, i) => part === focusedPath[i])
              ? previous
              : focusedPath,
          )
        confirmIntent()
      }
    },
  }
  const rowKey = value === null ? null : sectionKey(value)
  const closeRow = useCallback(() => {
    actionsRef.current?.close()
  }, [])
  const follow = useCallback<OverflowHandoff["follow"]>(
    (key, node, destination) => {
      if (preview || node.tagName !== "BUTTON") return
      if (destination === "panel" && !moving.current) return
      arriving.current = focused.current
      if (destination === "panel") {
        const targetPath = focused.current?.path
        visit(
          targetPath?.length ? targetPath : [key.slice(sectionPrefix.length)],
        )
      } else visit([])
      node.click()
    },
    [preview, visit],
  )
  const handoff = useMemo<OverflowHandoff>(
    () => ({
      rowKey,
      panelKey: submenu,
      preview,
      closeRow,
      follow,
    }),
    [rowKey, submenu, preview, closeRow, follow],
  )
  const nativeContentProps = useMemo(
    () => ({
      onPointerDownCapture: confirmIntent,
      onKeyDownCapture: confirmIntent,
      onClickCapture: confirmIntent,
    }),
    [confirmIntent],
  )
  const native = useMemo<NativeNavSession>(
    () => ({
      open: value !== null,
      section: value,
      region,
      contentProps: nativeContentProps,
      isHoverPreview: preview,
      confirmIntent,
    }),
    [value, region, nativeContentProps, preview, confirmIntent],
  )
  const activeTopSection = path[0]
  const isWithdrawing = overlaySession?.phase === "withdrawing"
  const sub = useCallback(
    (sectionValue: string) => ({
      open: activeTopSection === sectionValue,
      onOpenChange(
        open: boolean,
        details: Parameters<
          NonNullable<ComponentProps<typeof DropdownMenuSub>["onOpenChange"]>
        >[1],
      ) {
        // A delayed hover can arrive after keyboard navigation opened
        // this section, or after the outgoing submenu lost its pointer
        // during a Surface Swap (including after the incoming host is live).
        if (
          details.reason === "trigger-hover" &&
          (isWithdrawing ||
            latestSessionRef.current?.phase === "withdrawing" ||
            (open && activeTopSection === sectionValue))
        ) {
          details.cancel()
          return
        }
        if (open) {
          setPreview(details.reason === "trigger-hover")
          focused.current = null
        }
        visit((previous) =>
          open ? [sectionValue] : previous[0] === sectionValue ? [] : previous,
        )
      },
    }),
    [activeTopSection, isWithdrawing, visit],
  )
  const session = useMemo(
    () => ({
      handoff,
      native,
      sub,
      region,
    }),
    [handoff, native, sub, region],
  )
  const focusDrawer = useCallback(
    (node: HTMLElement, focusPath: readonly string[]) => {
      // Drilldown and nested Drawers display one level at a time. Their
      // complete ancestry is available from NavList even across portals.
      const key = node.dataset.adaptiveFocus
      if (key) focused.current = { key, path: focusPath }
    },
    [],
  )
  const drawer = useMemo(
    () => ({
      path,
      visit,
      region,
      focus: focusDrawer,
    }),
    [path, visit, region, focusDrawer],
  )
  const list = useMemo(() => ({ session, overlay }), [session, overlay])
  return { root, list, drawer }
}

type SectionSession = ReturnType<
  typeof useNavigationMenuOverflow
>["list"]["session"]

export interface NavigationMenuOverflowListProps
  extends OverflowListProps, ComponentProps<"ul"> {
  readonly session?: SectionSession
}

export function NavigationMenuOverflowList({
  children,
  className,
  ref,
  triggerLabel = "More navigation",
  triggerIcon = "…",
  triggerWidth,
  open,
  onOpenChange,
  onOpenChangeComplete,
  overlay,
  overflow,
  session,
  ...props
}: NavigationMenuOverflowListProps) {
  const entries = useMemo(() => {
    const seen = new Map<string, number>()
    return overflowChildren(children).map((child) =>
      navigationEntry(child, [], seen, session),
    )
  }, [children, session])
  const list = useOverflowList<HTMLUListElement>({
    entries,
    handoff: session?.handoff,
    fallback: children,
    className,
    policy: suffix,
    placement: {
      kind: "trailing",
      renderTriggerItem: triggerItem,
    },
    renderTriggerProbe: triggerProbe,
    triggerLabel,
    triggerIcon,
    triggerWidth,
    open,
    onOpenChange,
    onOpenChangeComplete,
    overlay,
    overflow,
  })
  return (
    <NavigationMenuList
      {...props}
      {...list}
      ref={useMergedRefs(list.ref, ref)}
    />
  )
}
