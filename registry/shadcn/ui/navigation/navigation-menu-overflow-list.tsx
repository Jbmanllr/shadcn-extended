"use client"

import {
  useState,
  useMemo,
  useLayoutEffect,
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
  overflowChildren,
  overflowLink,
  sizingProps,
  useOverflowList,
  type OverflowHandoff,
  type OverflowEntry,
  type OverflowListProps,
} from "@/components/ui/shadcn-extended/overflow-list"
import { useMergedRefs } from "@/lib/react-utils"

function* suffix(count: number) {
  for (let start = count - 1; start >= 0; start--) yield { start, end: count }
}

function iconProbe(
  { className, style, width, height }: ComponentProps<"svg">,
  key: number,
) {
  return (
    <svg
      key={key}
      className={className}
      style={style}
      width={width}
      height={height}
    />
  )
}

// Never run a router or mount a second icon component for sizing. Use
// the stock link's classes with only label text and empty icon boxes.
function labelProbe(children: ReactNode, trigger = false): ReactNode[] | null {
  const parts: ReactNode[] = []
  for (const part of overflowChildren(children)) {
    if (
      typeof part === "string" ||
      typeof part === "number" ||
      typeof part === "bigint"
    ) {
      parts.push(part)
    } else if (
      trigger &&
      isValidElement<ComponentProps<"span">>(part) &&
      part.type === "span" &&
      !part.props.dangerouslySetInnerHTML
    ) {
      const label = labelProbe(part.props.children, true)
      if (!label) return null
      parts.push(
        <span
          key={parts.length}
          className={part.props.className}
          {...sizingProps(part.props)}
        >
          {label}
        </span>,
      )
    } else if (
      isValidElement<ComponentProps<"svg">>(part) &&
      (part.type === "svg" ||
        (!trigger &&
          typeof part.type !== "string" &&
          (part.props["aria-hidden"] === true ||
            part.props["aria-hidden"] === "true")))
    ) {
      parts.push(iconProbe(part.props, parts.length))
    } else {
      return null
    }
  }
  return parts
}

function linkProbe(
  { children, className, style, active }: NavLinkProps,
  trigger = false,
) {
  const parts = labelProbe(children, trigger)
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

function triggerProbe(props: NavLinkProps) {
  return linkProbe(props, true)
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
  session?: SectionSession,
): OverflowEntry | null {
  const label = labelProbe(title)
  const branch = [...path, value]
  const entries = overflowChildren(children).map((node) =>
    navigationEntry(node, branch, session),
  )
  const nested = entries.filter((entry) => entry !== null)
  if (!label || !nested.length || entries.length !== nested.length) return null
  const key = sectionKey(value)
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
  session?: SectionSession,
): OverflowEntry | null {
  if (!isValidElement(child)) return null
  const type = child.type
  const native =
    typeof type === "function" && "native" in type ? type.native : type
  if (native === NavSection) {
    const section = child as ReactElement<NavSectionProps>
    return sectionEntry(section.props, section, path, session)
  }
  if (native !== NavLink) return null
  const link = child.props as NavLinkProps
  const probe = path.length ? null : linkProbe(link)
  if (!path.length && !probe) return null
  const entry = overflowLink({ row: child, item: child, link, probe, path })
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
  const [path, visit] = useState<readonly string[]>([])
  const [active, setActive] = useState(overlay?.isSwapActive)
  if (active !== overlay?.isSwapActive) {
    setActive(overlay?.isSwapActive)
    if (!overlay?.isSwapActive) visit([])
  }
  const submenu = path.length ? sectionKey(path[0]) : null
  const [preview, setPreview] = useState(false)
  const confirmIntent = () => setPreview(false)
  type Destination = { key: string; parents: string[] }
  const openedAt = useRef(0)
  const moving = useRef(false)
  const focused = useRef<Destination | null>(null)
  const arriving = useRef<Destination | null>(null)
  useLayoutEffect(() => {
    if (overlay?.open && overlay.swapPhase === "withdrawing" && submenu)
      arriving.current = focused.current
  }, [overlay?.open, overlay?.swapPhase, submenu])
  const region = useCallback((node: HTMLDivElement | null) => {
    if (!node || !arriving.current) return
    const destination = arriving.current
    requestAnimationFrame(() => {
      if (!node.isConnected || arriving.current !== destination) return
      arriving.current = null
      const target = node.querySelector<HTMLElement>(
        '[data-adaptive-focus="' + CSS.escape(destination.key) + '"]',
      )
      if (target) {
        target.focus()
        return
      }
      for (const section of destination.parents) {
        const parent = node.querySelector<HTMLElement>(
          '[data-section="' + CSS.escape(section) + '"] a[href]',
        )
        if (parent) {
          parent.focus()
          return
        }
      }
      node.querySelector<HTMLElement>("a[href]")?.focus()
    })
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
        const parents: string[] = []
        for (
          let ancestor = event.target.parentElement;
          ancestor;
          ancestor = ancestor.parentElement
        ) {
          if (ancestor.dataset.section) parents.push(ancestor.dataset.section)
        }
        focused.current = { key, parents }
        if (
          overlay?.open &&
          parents.length &&
          event.target.closest('[role="menu"]')
        )
          visit((previous) =>
            previous.length === parents.length &&
            previous.every((part, i) => part === parents.at(-1 - i))
              ? previous
              : [...parents].reverse(),
          )
        confirmIntent()
      }
    },
  }
  const handoff: OverflowHandoff = {
    rowKey: value === null ? null : sectionKey(value),
    panelKey: submenu,
    preview,
    closeRow: () => actionsRef.current?.close(),
    follow(key, node, destination) {
      if (preview || node.tagName !== "BUTTON") return
      if (destination === "panel" && !moving.current) return
      arriving.current = focused.current
      if (destination === "panel") {
        const parents = focused.current?.parents
        visit(
          parents?.length
            ? [...parents].reverse()
            : [key.slice(sectionPrefix.length)],
        )
      } else visit([])
      node.click()
    },
  }
  const session = {
    handoff,
    native: {
      section: value,
      region,
      overlay: {
        open: value !== null,
        trigger: { ref: null },
        hoverCardContent: {
          ref: null,
          onPointerDownCapture: confirmIntent,
          onKeyDownCapture: confirmIntent,
          onClickCapture: confirmIntent,
        },
        isHoverPreview: preview,
        confirmIntent,
      },
    },
    sub(value: string) {
      return {
        open: path[0] === value,
        onOpenChange(
          open: boolean,
          details: Parameters<
            NonNullable<ComponentProps<typeof DropdownMenuSub>["onOpenChange"]>
          >[1],
        ) {
          // A delayed hover can arrive after keyboard navigation opened
          // this section, or after the outgoing submenu lost its pointer.
          if (
            details.reason === "trigger-hover" &&
            (overlay?.swapPhase === "withdrawing" ||
              (open && path[0] === value))
          ) {
            details.cancel()
            return
          }
          if (open) {
            setPreview(details.reason === "trigger-hover")
            focused.current = null
          }
          visit((previous) =>
            open ? [value] : previous[0] === value ? [] : previous,
          )
        },
      }
    },
    region,
  }
  const drawer = {
    path,
    visit,
    region,
    focus(node: HTMLElement, path: readonly string[]) {
      // Drilldown and nested Drawers display one level at a time. Their
      // complete ancestry is available from NavList even across portals.
      const key = node.dataset.adaptiveFocus
      if (key) focused.current = { key, parents: [...path].reverse() }
    },
  }
  return { root, list: { session, overlay }, drawer }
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
  const entries = useMemo(
    () =>
      overflowChildren(children).map((child) =>
        navigationEntry(child, [], session),
      ),
    [children, session],
  )
  const list = useOverflowList<HTMLUListElement>({
    entries,
    handoff: session?.handoff,
    fallback: children,
    className,
    policy: suffix,
    triggerItem,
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
