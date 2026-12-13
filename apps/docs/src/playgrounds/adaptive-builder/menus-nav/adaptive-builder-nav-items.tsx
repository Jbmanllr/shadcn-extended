import { NavLink, NavSection } from "@/components/ui/shadcn-extended/nav-list"
import { isNavLinkActivation } from "@/lib/dom-utils"

export function navigationItems(
  activeRoute: string,
  onNavigate: (href: string) => void,
) {
  const link = (href: string, label: string) => (
    <NavLink
      href={href}
      active={activeRoute === href}
      onClick={(event) => {
        if (isNavLinkActivation(event)) onNavigate(href)
      }}
    >
      {label}
    </NavLink>
  )
  return (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Analytics dashboards and developer SDKs."
      >
        {link("#analytics", "Analytics")}
        <NavSection
          value="developer-sdks"
          title="Developer SDKs"
          description="Client libraries and command-line tooling."
        >
          {link("#react-sdk", "React SDK")}
          {link("#cli-tools", "CLI Tools")}
        </NavSection>
      </NavSection>
      {link("#pricing", "Pricing")}
    </>
  )
}
