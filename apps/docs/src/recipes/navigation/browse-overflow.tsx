"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  NavLink,
  NavList,
  NavSection,
  useNavListOverflow,
  type NavListMode,
} from "@/components/ui/shadcn-extended/nav-list"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  type NavigationMenuOverflowListProps,
  useNavigationMenuOverflow,
} from "@/components/ui/shadcn-extended/navigation-menu-overflow-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

const defaults = {
  maxWidth: "9rem",
  responsive: { base: "drawer", md: "dropdown" },
} as const

export function BrowseOverflow({
  mode = "accordion",
  maxWidth = defaults.maxWidth,
  responsive = defaults.responsive,
  children,
}: {
  mode?: NavListMode
  maxWidth?: string | number
  responsive?: Record<string, "dropdown" | "drawer">
  children?: ReactNode
}) {
  const overlay = useAdaptiveOverlay({ nativeSurface: "dropdown", responsive })
  const navigation = useNavigationMenuOverflow({ overlay })
  const drawer = useNavListOverflow(overlay, navigation.drawer, mode)

  return (
    <SiteMenu
      navigation={navigation}
      maxWidth={maxWidth}
      data-surface={overlay.surface}
      overflow={({ dropdown, trigger, items }) => (
        <Adaptive.Surface
          overlay={overlay}
          fallback={dropdown}
          drawer={
            <Drawer
              {...drawer.root}
              swipeDirection={overlay.drawerSwipeDirection}
            >
              <DrawerTrigger render={trigger} />
              <DrawerContent {...drawer.content}>
                <DrawerHeader>
                  <DrawerTitle>More destinations</DrawerTitle>
                </DrawerHeader>
                <NavList
                  role="navigation"
                  aria-label="Other links"
                  className="min-h-0 overflow-auto p-3"
                  {...drawer.list}
                >
                  {items}
                </NavList>
              </DrawerContent>
            </Drawer>
          }
        />
      )}
    >
      {children}
    </SiteMenu>
  )
}

export function SiteMenu({
  navigation,
  maxWidth,
  children,
  ...panel
}: {
  navigation: ReturnType<typeof useNavigationMenuOverflow>
  maxWidth: string | number
  children?: ReactNode
} & Pick<NavigationMenuOverflowListProps, "overflow">) {
  const page = useSyncExternalStore(
    subscribe,
    () => location.hash || "#sdk",
    () => "#sdk",
  )
  return (
    <div className="flex w-full min-w-0" style={{ maxWidth }}>
      <NavigationMenu
        {...navigation.root}
        aria-label="Site"
        className="min-w-0 max-w-none"
      >
        <NavigationMenuOverflowList
          {...navigation.list}
          triggerLabel="More links"
          {...panel}
        >
          {children ?? (
            <>
              <NavLink href="#home" active={page === "#home"}>
                Home
              </NavLink>
              <NavSection value="products" title="Products">
                <NavLink href="#overview" active={page === "#overview"}>
                  Overview
                </NavLink>
                <NavSection value="tools" title="Tools">
                  <NavLink href="#sdk" active={page === "#sdk"}>
                    SDK
                  </NavLink>
                  <NavLink href="#api" active={page === "#api"}>
                    API
                  </NavLink>
                </NavSection>
              </NavSection>
              <NavLink href="#docs" active={page === "#docs"}>
                Docs
              </NavLink>
              <NavLink href="#pricing" active={page === "#pricing"}>
                Pricing
              </NavLink>
            </>
          )}
        </NavigationMenuOverflowList>
      </NavigationMenu>
    </div>
  )
}

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}
