"use client"

import {
  NavLink,
  NavSection,
} from "@/components/ui/shadcn-extended/nav-entries"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"

export function NavEntriesDemo() {
  return (
    <NavigationMenu aria-label="Product resources">
      <NavigationMenuList>
        <NavLink href="#overview" active>
          Overview
        </NavLink>
        <NavSection title="Products" value="products">
          <NavLink href="#analytics">Analytics</NavLink>
          <NavSection title="Developer tools" value="tools">
            <NavLink href="#sdk">SDK</NavLink>
            <NavLink href="#cli">Command line</NavLink>
          </NavSection>
        </NavSection>
        <NavLink href="#pricing">Pricing</NavLink>
      </NavigationMenuList>
    </NavigationMenu>
  )
}
