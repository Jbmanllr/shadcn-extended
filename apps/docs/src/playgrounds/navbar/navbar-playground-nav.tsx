"use client"

import { Fragment, type MouseEvent, type ReactNode } from "react"
import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import {
  BellIcon,
  BookmarkIcon,
  CreditCardIcon,
  HomeIcon,
  LayersIcon,
  MenuIcon,
} from "lucide-react"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  NavList,
  useNavListSession,
  type NavListMode,
} from "@/components/ui/shadcn-extended/nav-list"
import { isNavLinkActivation } from "@/lib/dom-utils"
import {
  NavbarBadge,
  NavbarIndicator,
  NavbarItem,
  NavbarLabel,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarSeparator,
  type NavIndicatorActivePolicy,
} from "@/components/ui/shadcn-extended/navbar"
import {
  NavigationMenuList,
  NavigationMenuPositioner,
} from "@/components/ui/navigation-menu"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useBarRetractionLock,
  useBarRetractionLockContext,
} from "@/lib/bar-retraction-lock-context"
import type { EdgeDirection } from "@/lib/responsive-config"

import {
  SECTION_LINKS,
  type SectionId,
  type SectionLinkIconId,
} from "./workbench-model"

const NAV_MENU_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

export function SectionLinkIcon({
  icon,
}: {
  readonly icon: SectionLinkIconId
}) {
  switch (icon) {
    case "home":
      return <HomeIcon aria-hidden="true" />
    case "layers":
      return <LayersIcon aria-hidden="true" />
    case "credit-card":
      return <CreditCardIcon aria-hidden="true" />
    case "bell":
      return <BellIcon aria-hidden="true" />
    default: {
      const _exhaustive: never = icon
      return _exhaustive
    }
  }
}

export interface PlaygroundNavListProps {
  readonly activeSection: SectionId
  readonly includeFifthItem?: boolean
  readonly includeSeparator?: boolean
  readonly extraEndItem?: ReactNode
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export function createSectionLinkHandler(
  onJumpToSection: PlaygroundNavListProps["onJumpToSection"],
) {
  return (id: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!isNavLinkActivation(event)) return
    event.preventDefault()
    onJumpToSection(id)
  }
}

export function PlaygroundNavList({
  activeSection,
  includeFifthItem = false,
  includeSeparator = false,
  extraEndItem,
  onJumpToSection,
}: PlaygroundNavListProps) {
  const onLink = createSectionLinkHandler(onJumpToSection)

  return (
    <NavbarList>
      {SECTION_LINKS.map((item, idx) => (
        <Fragment key={item.value}>
          <NavbarItem>
            <NavbarLink
              href={`#${item.value}`}
              active={activeSection === item.value}
              onClick={onLink(item.value)}
            >
              <SectionLinkIcon icon={item.icon} />
              <NavbarLabel>{item.label}</NavbarLabel>
              {item.badgeCount !== undefined ? (
                <NavbarBadge
                  count={item.badgeCount}
                  srLabel={item.badgeSrLabel}
                />
              ) : null}
              {item.badgeDot === true ? (
                <NavbarBadge dot srLabel={item.badgeSrLabel} />
              ) : null}
            </NavbarLink>
          </NavbarItem>
          {includeSeparator && idx === 2 ? (
            <NavbarItem aria-hidden="true" minimizeBehavior="hide">
              <NavbarSeparator />
            </NavbarItem>
          ) : null}
        </Fragment>
      ))}
      {includeFifthItem ? (
        <NavbarItem>
          <NavbarLink href="#hero" onClick={onLink("hero")}>
            <BookmarkIcon aria-hidden="true" />
            <NavbarLabel>Saved</NavbarLabel>
          </NavbarLink>
        </NavbarItem>
      ) : null}
      {extraEndItem}
    </NavbarList>
  )
}

export interface PlaygroundTooltipNavProps {
  readonly activeSection: SectionId
  readonly tooltipSide: EdgeDirection
  readonly ariaLabel?: string
  readonly indicator?: boolean
  readonly indicatorActivePolicy?: NavIndicatorActivePolicy
  readonly indicatorSyncKey?: string
  readonly customIndicator?: boolean
  readonly extraItems?: ReactNode
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export function PlaygroundTooltipNav({
  activeSection,
  tooltipSide,
  ariaLabel,
  indicator,
  indicatorActivePolicy,
  indicatorSyncKey,
  customIndicator = false,
  extraItems,
  onJumpToSection,
}: PlaygroundTooltipNavProps) {
  const onLink = createSectionLinkHandler(onJumpToSection)

  return (
    <TooltipProvider>
      <NavbarNav
        aria-label={ariaLabel}
        indicator={indicator}
        indicatorActivePolicy={indicatorActivePolicy}
        indicatorSyncKey={indicatorSyncKey}
      >
        {customIndicator ? <NavbarIndicator /> : null}
        <NavbarList>
          {SECTION_LINKS.map((item) => (
            <NavbarItem key={item.value}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <NavbarLink
                      href={`#${item.value}`}
                      active={activeSection === item.value}
                      onClick={onLink(item.value)}
                    />
                  }
                >
                  <SectionLinkIcon icon={item.icon} />
                  <NavbarLabel>{item.label}</NavbarLabel>
                </TooltipTrigger>
                <TooltipContent side={tooltipSide}>{item.label}</TooltipContent>
              </Tooltip>
            </NavbarItem>
          ))}
          {extraItems}
        </NavbarList>
      </NavbarNav>
    </TooltipProvider>
  )
}

export interface PlaygroundResponsiveNavMenuProps {
  readonly ariaLabel?: string
  readonly title?: ReactNode
  readonly description?: ReactNode
  readonly footer?: ReactNode
  readonly mode?: NavListMode
  readonly children: ReactNode
}

export function PlaygroundResponsiveNavMenu({
  ariaLabel,
  title = "Navigation",
  description,
  footer,
  mode = "accordion",
  children,
}: PlaygroundResponsiveNavMenuProps) {
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: NAV_MENU_RESPONSIVE,
  })
  const lockContext = useBarRetractionLockContext()
  useBarRetractionLock(overlay)
  const nav = useNavListSession(overlay, children, { entry: "menu", mode })

  const insideNavLandmark = lockContext?.insideNavigationLandmark === true
  const mobileTrigger = (
    <Button type="button" variant="outline" size="sm">
      <MenuIcon aria-hidden="true" data-icon="inline-start" />
      <NavbarLabel>Menu</NavbarLabel>
    </Button>
  )

  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer
          {...nav.root}
          swipeDirection={overlay.drawerSwipeDirection}
          showSwipeHandle
        >
          <DrawerTrigger {...overlay.trigger} render={mobileTrigger} />
          <DrawerContent {...nav.content}>
            <DrawerHeader>
              <DrawerTitle>{title}</DrawerTitle>
              {description ? (
                <DrawerDescription>{description}</DrawerDescription>
              ) : null}
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pt-2">
              <NavList {...nav.list} />
            </div>
            {footer ? <DrawerFooter>{footer}</DrawerFooter> : null}
          </DrawerContent>
        </Drawer>
      }
      sm={
        <Sheet {...nav.root}>
          <SheetTrigger {...overlay.trigger} render={mobileTrigger} />
          <SheetContent {...nav.content}>
            <SheetHeader>
              <SheetTitle>{title}</SheetTitle>
              {description ? (
                <SheetDescription>{description}</SheetDescription>
              ) : null}
            </SheetHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
              <NavList {...nav.list} />
            </div>
            {footer ? <SheetFooter>{footer}</SheetFooter> : null}
          </SheetContent>
        </Sheet>
      }
      md={
        nav.native && (
          <NavigationMenuPrimitive.Root
            {...nav.native}
            data-slot="navigation-menu"
            className="group/navigation-menu relative flex max-w-max flex-1 items-center justify-center"
            orientation={lockContext?.orientation}
            render={insideNavLandmark ? <div /> : undefined}
            aria-label={insideNavLandmark ? undefined : ariaLabel}
          >
            <NavigationMenuList
              className={
                lockContext?.orientation === "vertical"
                  ? "flex-col items-stretch"
                  : undefined
              }
            >
              {nav.nativeItems}
            </NavigationMenuList>
            <NavigationMenuPositioner
              positionMethod={lockContext?.positionMethod}
              side={lockContext?.popupSide}
            />
          </NavigationMenuPrimitive.Root>
        )
      }
    />
  )
}
