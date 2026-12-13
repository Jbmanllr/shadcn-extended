// @vitest-environment jsdom
import { BrowseAncestors } from "../../../apps/docs/src/recipes/navigation/browse-ancestors"
import { expect, it, vi } from "vitest"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BreadcrumbOverflowList } from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"
import { mountOverflow } from "../../setup/overflow-mount"

function Trail({ count }: { count: number }) {
  return (
    <Breadcrumb>
      <BreadcrumbOverflowList>
        <>
          {["Home", "Projects", "API"].slice(0, count - 1).map((name) => (
            <BreadcrumbItem key={name}>
              <BreadcrumbLink
                href={"#" + name}
                data-adaptive-focus={name === "Home" ? "page" : undefined}
              >
                {name}
              </BreadcrumbLink>
            </BreadcrumbItem>
          ))}
        </>
        <BreadcrumbItem>
          <BreadcrumbPage>Settings</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbOverflowList>
    </Breadcrumb>
  )
}

it("Breadcrumb overflow measurement keeps the current page with progressively fewer ancestors and no responsive work per entry", async () => {
  const errors = vi.spyOn(console, "error")
  const trail = await mountOverflow("Breadcrumb", <Trail count={2} />)
  await trail.add(<Trail count={4} />)
  for (const [width, shown] of [
    [390, ["Home", "API"]],
    [270, ["Home"]],
    [150, []],
    [420, ["Home", "Projects", "API"]],
  ] as const) {
    await trail.allocate(width)
    expect(
      [...trail.row.querySelectorAll("a")].map((link) => link.textContent),
    ).toEqual(shown)
    expect(trail.row.querySelectorAll("button")).toHaveLength(
      width === 420 ? 0 : 1,
    )
    expect(trail.row.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(trail.row.querySelector('[aria-current="page"]')?.textContent).toBe(
      "Settings",
    )
  }
  expect(errors).not.toHaveBeenCalled()
})

it("Breadcrumb overflow measurement reuses the adaptive Surface policy as ancestors move", async () => {
  const trail = await mountOverflow(
    "Breadcrumb",
    <BrowseAncestors ancestors={[["Home", "#home"]]} />,
  )
  await trail.add(
    <BrowseAncestors
      ancestors={[
        ["Home", "#home"],
        ["Projects", "#projects"],
        ["API", "#api"],
      ]}
    />,
  )
  for (const [width, shown] of [
    [390, ["Home", "API"]],
    [270, ["Home"]],
    [150, []],
    [420, ["Home", "Projects", "API"]],
  ] as const) {
    await trail.allocate(width)
    expect(
      [...trail.row.querySelectorAll("a")].map((link) => link.textContent),
    ).toEqual(shown)
    expect(
      trail.row.querySelector("button")?.getAttribute("aria-haspopup"),
    ).toBe(width === 420 ? undefined : "dialog")
  }
})
