"use client"

import {
  createContext,
  use,
  useMemo,
  useRef,
  type ComponentProps,
  type ReactNode,
  type Ref,
} from "react"
import type { NavigationMenu } from "@base-ui/react/navigation-menu"
import { cn } from "cn"

import {
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import { isNavLinkActivation } from "@/lib/dom-utils"

export const NavPathContext = /*#__PURE__*/ createContext<readonly string[]>([])

export interface NativeNavContentProps extends Pick<
  ComponentProps<"div">,
  "ref" | "onPointerDownCapture" | "onKeyDownCapture" | "onClickCapture"
> {
  readonly "data-adaptive-deferred"?: string | undefined
  readonly "data-adaptive-swapped"?: "" | undefined
}

/** Bind only the native trigger and content to an optional navigation session. */
export interface NativeNavSession {
  readonly open: boolean
  readonly section: string | null
  readonly region: Ref<HTMLDivElement>
  readonly triggerRef?: Ref<HTMLButtonElement> | undefined
  readonly contentProps?: NativeNavContentProps | undefined
  readonly isHoverPreview: boolean
  readonly confirmIntent: () => void
}
export const NativeNavSessionContext = /*#__PURE__*/ createContext<
  NativeNavSession | "hidden" | null
>(null)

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

export function NavSection({
  value,
  title,
  description,
  className,
  contentClassName,
  children,
}: NavSectionProps) {
  const parent = use(NavPathContext)
  const path = useMemo(() => [...parent, value], [parent, value])
  const insideSection = parent.length > 0
  const session = use(NativeNavSessionContext)
  const previewedSibling = useRef(false)
  if (session === "hidden") {
    // The trigger owns the Base UI registration. Keep its element while its
    // value is in overflow, with no title, content, action or consumer ref.
    return (
      <NavigationMenuItem hidden aria-hidden="true" value={value}>
        <NavigationMenuTrigger hidden disabled />
      </NavigationMenuItem>
    )
  }
  const selected = session?.section === value
  const content = <NavPathContext value={path}>{children}</NavPathContext>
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
        ref={selected ? session?.triggerRef : undefined}
        onMouseEnter={() => {
          // Moving from one open section to a sibling previews its panel
          // without turning the whole session back into a hover opening.
          if (!selected) previewedSibling.current = Boolean(session?.open)
        }}
        onClick={(event) => {
          if (
            selected &&
            session &&
            (session.isHoverPreview || previewedSibling.current)
          ) {
            previewedSibling.current = false
            // Base UI may ignore a quick click or close after a longer hover.
            event.preventBaseUIHandler()
            session.confirmIntent()
          }
        }}
        onKeyDown={(event) => {
          if (selected && event.key === "ArrowDown") {
            previewedSibling.current = false
            session?.confirmIntent()
          }
        }}
      >
        {title}
      </NavigationMenuTrigger>
      <NavigationMenuContent
        {...(selected ? session?.contentProps : undefined)}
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
  readonly render?: NavigationMenu.Link.Props["render"]
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLAnchorElement> | undefined
}

export function NativeNavLink({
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
  return (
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
      {...props}
    >
      {children}
    </NavigationMenuLink>
  )
}

export function NavLink(props: NavLinkProps) {
  const insideSection = use(NavPathContext).length > 0
  const linkNode = <NativeNavLink {...props} />
  return insideSection ? (
    linkNode
  ) : (
    <NavigationMenuItem>{linkNode}</NavigationMenuItem>
  )
}
