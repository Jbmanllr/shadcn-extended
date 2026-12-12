"use client"

import { NavLink } from "@/components/ui/nav-entries"
import { NavigationMenu } from "@/components/ui/navigation-menu"
import { NavigationMenuOverflowList } from "@/components/ui/navigation-menu-overflow-list"

export function NavigationMenuOverflowListDemo() {
  return (
    <div className="flex w-full min-w-0 max-w-64">
      <NavigationMenu
        aria-label="Developer resources"
        className="min-w-0 max-w-none"
      >
        <NavigationMenuOverflowList triggerLabel="More resources">
          <NavLink href="#home">Home</NavLink>
          <NavLink href="#products">Products</NavLink>
          <NavLink href="#docs">Docs</NavLink>
          <NavLink href="#pricing">Pricing</NavLink>
          <NavLink href="#support" active>
            Support
          </NavLink>
        </NavigationMenuOverflowList>
      </NavigationMenu>
    </div>
  )
}
