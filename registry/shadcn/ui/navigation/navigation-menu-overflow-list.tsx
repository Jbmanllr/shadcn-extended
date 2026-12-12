"use client"

import { isValidElement, type ComponentProps, type ReactNode } from "react"
import { cn } from "cn"
import { NavLink, type NavLinkProps } from "@/components/ui/nav-entries"
import {
  NavigationMenuLink,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  overflowChildren,
  overflowLink,
  useOverflowList,
  type OverflowListProps,
} from "@/components/ui/overflow-list"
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
function linkProbe({ children, className, style, active }: NavLinkProps) {
  const parts: ReactNode[] = []
  for (const part of overflowChildren(children)) {
    if (
      typeof part === "string" ||
      typeof part === "number" ||
      typeof part === "bigint"
    ) {
      parts.push(part)
    } else if (
      isValidElement<ComponentProps<"svg">>(part) &&
      (part.type === "svg" ||
        (typeof part.type !== "string" &&
          (part.props["aria-hidden"] === true ||
            part.props["aria-hidden"] === "true")))
    ) {
      parts.push(iconProbe(part.props, parts.length))
    } else {
      return null
    }
  }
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

function navigationEntry(child: ReactNode) {
  if (!isValidElement<NavLinkProps>(child)) return null
  const type = child.type
  if (
    type !== NavLink &&
    !(typeof type === "function" && "native" in type && type.native === NavLink)
  )
    return null
  const link = child.props
  const probe = linkProbe(link)
  return probe && overflowLink({ row: child, item: child, link, probe })
}

export interface NavigationMenuOverflowListProps
  extends OverflowListProps, ComponentProps<"ul"> {}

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
  ...props
}: NavigationMenuOverflowListProps) {
  const list = useOverflowList<HTMLUListElement>({
    entries: overflowChildren(children).map(navigationEntry),
    fallback: children,
    className,
    policy: suffix,
    renderTrigger: (button) => <NavigationMenuLink render={button} />,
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
