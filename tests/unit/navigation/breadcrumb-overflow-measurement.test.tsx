// @vitest-environment jsdom
import { BrowseAncestors } from "../../../apps/docs/src/recipes/navigation/browse-ancestors"
import { Link, MemoryRouter } from "react-router"
import { expect, it, vi } from "vitest"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@/components/ui/breadcrumb"
import { BreadcrumbOverflowList } from "@/components/ui/shadcn-extended/breadcrumb-overflow-list"
import { mountOverflow } from "../../setup/overflow-mount"
import { createTestRoot } from "../../setup/react-client"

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

it("renders an empty BreadcrumbOverflowList cleanly with zero warnings or errors", () => {
  const errors = vi.spyOn(console, "error")
  const warnings = vi.spyOn(console, "warn")
  const root = createTestRoot()
  root.render(
    <Breadcrumb>
      <BreadcrumbOverflowList />
    </Breadcrumb>,
  )
  const list = root.container.querySelector("ol")
  expect(list).not.toBeNull()
  expect(list?.querySelectorAll("a, button")).toHaveLength(0)
  expect(errors).not.toHaveBeenCalled()
  expect(warnings).not.toHaveBeenCalled()
})

it("disambiguates duplicate href and function-form router links without React key errors", async () => {
  const errors = vi.spyOn(console, "error")
  const tree = (
    <MemoryRouter>
      <Breadcrumb>
        <BreadcrumbOverflowList>
          <BreadcrumbItem>
            <BreadcrumbLink href="#">Root</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbLink href="#">Team</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbLink
              render={(props) => <Link {...props} to="/projects" />}
            >
              Projects
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbLink render={(props) => <Link {...props} to="/api" />}>
              API
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage>Settings</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    </MemoryRouter>
  )
  const trail = await mountOverflow("Breadcrumb", tree)
  await trail.add(tree)
  await trail.allocate(540)
  expect(
    [...trail.row.querySelectorAll("a")].map((link) => link.textContent),
  ).toEqual(["Root", "Team", "Projects", "API"])
  await trail.allocate(390)
  expect(
    [...trail.row.querySelectorAll("a")].map((link) => link.textContent),
  ).toEqual(["Root", "API"])
  await trail.allocate(540)
  expect(
    [...trail.row.querySelectorAll("a")].map((link) => link.textContent),
  ).toEqual(["Root", "Team", "Projects", "API"])
  expect(errors).not.toHaveBeenCalled()
})

it("renders cleanly via renderToString when window is undefined with zero SSR warnings", async () => {
  const errors = vi.spyOn(console, "error").mockImplementation(() => {})
  const warnings = vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.stubGlobal("window", undefined)
  vi.stubGlobal("document", undefined)
  vi.resetModules()
  try {
    const [
      { createElement },
      { renderToString },
      { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage },
      { BreadcrumbOverflowList: SsrBreadcrumbOverflowList },
    ] = await Promise.all([
      import("react"),
      import("react-dom/server"),
      import("@/components/ui/breadcrumb"),
      import("@/components/ui/shadcn-extended/breadcrumb-overflow-list"),
    ])
    const html = renderToString(
      createElement(
        Breadcrumb,
        null,
        createElement(
          SsrBreadcrumbOverflowList,
          null,
          createElement(
            BreadcrumbItem,
            null,
            createElement(BreadcrumbLink, { href: "#home" }, "Home"),
          ),
          createElement(
            BreadcrumbItem,
            null,
            createElement(BreadcrumbPage, null, "Settings"),
          ),
        ),
      ),
    )
    expect(html).toContain("Home")
    expect(html).toContain("Settings")
    expect(errors).not.toHaveBeenCalled()
    expect(warnings).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
    vi.resetModules()
    errors.mockRestore()
    warnings.mockRestore()
  }
})
