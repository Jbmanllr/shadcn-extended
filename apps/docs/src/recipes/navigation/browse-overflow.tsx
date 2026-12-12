"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import { Adaptive } from "@/components/ui/adaptive"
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
} from "@/components/ui/nav-list"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import {
  NavigationMenuOverflowList,
  useNavigationMenuOverflow,
} from "@/components/ui/navigation-menu-overflow-list"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}

export function BrowseOverflow({
  mode = "accordion",
  maxWidth = "9rem",
  children,
}: {
  mode?: NavListMode
  maxWidth?: string | number
  children?: ReactNode
}) {
  const page = useSyncExternalStore(
    subscribe,
    () => location.hash || "#sdk",
    () => "#sdk",
  )
  const overlay = useAdaptiveOverlay({
    nativeSurface: "dropdown",
    responsive: { base: "drawer", md: "dropdown" },
  })
  const navigation = useNavigationMenuOverflow({ overlay })

  const drawer = useNavListOverflow(overlay, navigation.drawer, mode)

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
