"use client"

import { Fragment, type MouseEvent, type ReactNode } from "react"
import { BookmarkIcon, MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridActionTooltipTrigger,
  HybridTooltipContent,
  HybridTooltipProvider,
} from "@/components/ui/hybrid-tooltip"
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
} from "@/components/ui/navbar"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveNavigationMenu,
  AdaptiveNavigationMenuList,
  AdaptiveNavigationMenuMobileTrigger,
  AdaptiveNavigationMenuPanel,
} from "@/components/ui/adaptive-navigation-menu"
import type { EdgeDirection } from "@/lib/responsive-config"

import { SECTION_LINKS, type SectionId } from "./navbar-playground-sections"

const NAV_MENU_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

export interface PlaygroundNavListProps {
  readonly activeSection: SectionId
  readonly includeFifthItem?: boolean
  readonly includeSeparator?: boolean
  readonly extraEndItem?: ReactNode
  readonly onJumpToSection: (sectionId: SectionId) => void
}

export function PlaygroundNavList({
  activeSection,
  includeFifthItem = false,
  includeSeparator = false,
  extraEndItem,
  onJumpToSection,
}: PlaygroundNavListProps) {
  const onLink = (id: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onJumpToSection(id)
  }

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
              <item.Icon aria-hidden="true" />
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
  const onLink = (id: SectionId) => (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onJumpToSection(id)
  }

  return (
    <HybridTooltipProvider>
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
              <HybridActionTooltip>
                <HybridActionTooltipTrigger
                  render={
                    <NavbarLink
                      href={`#${item.value}`}
                      active={activeSection === item.value}
                      onClick={onLink(item.value)}
                    />
                  }
                >
                  <item.Icon aria-hidden="true" />
                  <NavbarLabel>{item.label}</NavbarLabel>
                </HybridActionTooltipTrigger>
                <HybridTooltipContent side={tooltipSide}>
                  {item.label}
                </HybridTooltipContent>
              </HybridActionTooltip>
            </NavbarItem>
          ))}
          {extraItems}
        </NavbarList>
      </NavbarNav>
    </HybridTooltipProvider>
  )
}

export interface PlaygroundResponsiveNavMenuProps {
  readonly ariaLabel?: string
  readonly indicator?: boolean
  readonly indicatorActivePolicy?: NavIndicatorActivePolicy
  readonly header?: ReactNode
  readonly footer?: ReactNode
  readonly children: ReactNode
}

export function PlaygroundResponsiveNavMenu({
  ariaLabel,
  indicator = true,
  indicatorActivePolicy,
  header,
  footer,
  children,
}: PlaygroundResponsiveNavMenuProps) {
  return (
    <AdaptiveNavigationMenu
      aria-label={ariaLabel}
      responsive={NAV_MENU_RESPONSIVE}
      sheetSurface={sheetSurface}
    >
      <AdaptiveNavigationMenuMobileTrigger
        render={<Button type="button" variant="outline" size="sm" />}
      >
        <MenuIcon aria-hidden="true" data-icon="inline-start" />
        <NavbarLabel>Menu</NavbarLabel>
      </AdaptiveNavigationMenuMobileTrigger>
      <AdaptiveNavigationMenuPanel>
        {header}
        <AdaptiveNavigationMenuList
          indicator={indicator}
          indicatorActivePolicy={indicatorActivePolicy}
        >
          {children}
        </AdaptiveNavigationMenuList>
        {footer}
      </AdaptiveNavigationMenuPanel>
    </AdaptiveNavigationMenu>
  )
}
