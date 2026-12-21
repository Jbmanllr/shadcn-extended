// @vitest-environment jsdom
import { type ComponentProps } from "react"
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
import { mountOverflow } from "../../setup/overflow/mount"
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

it("keeps RouterLabel probe spans mounted across unrelated parent re-renders with inline JSX and function renderers while updating when renderer sizing changes", () => {
  const root = createTestRoot()
  const homeSpans = new Set<HTMLElement>()
  const docsSpans = new Set<HTMLElement>()

  function Harness({
    tick,
    homePadding = 5,
    docsPadding = 4,
  }: {
    readonly tick: number
    readonly homePadding?: number
    readonly docsPadding?: number
  }) {
    return (
      <div data-tick={tick}>
        <Breadcrumb>
          <BreadcrumbOverflowList>
            <BreadcrumbItem>
              <BreadcrumbLink
                render={
                  <a href="#home" style={{ paddingInline: homePadding }} />
                }
              >
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <BreadcrumbLink
                render={(props) => (
                  <a
                    {...props}
                    href="#docs"
                    style={{ paddingInline: docsPadding }}
                  />
                )}
              >
                Docs
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbItem>
              <BreadcrumbPage>Current</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbOverflowList>
        </Breadcrumb>
      </div>
    )
  }

  const findProbeSpan = (label: string): HTMLElement => {
    const match = Array.from(
      root.container.querySelectorAll<HTMLElement>('[aria-hidden="true"] span'),
    ).find(
      (el) => el.textContent === label && el.querySelector("span") === null,
    )
    if (!match) throw new Error(`Missing probe span for ${label}`)
    return match
  }

  root.render(<Harness tick={0} />)
  homeSpans.add(findProbeSpan("Home"))
  docsSpans.add(findProbeSpan("Docs"))

  // 4 unrelated parent re-renders with inline JSX & inline function renderers
  for (let tick = 1; tick <= 4; tick += 1) {
    root.render(<Harness tick={tick} />)
    homeSpans.add(findProbeSpan("Home"))
    docsSpans.add(findProbeSpan("Docs"))
  }

  expect(homeSpans.size).toBe(1)
  expect(docsSpans.size).toBe(1)

  // Real sizing updates still propagate to the probe spans in place
  root.render(<Harness tick={5} homePadding={24} docsPadding={20} />)
  const updatedHome = findProbeSpan("Home")
  const updatedDocs = findProbeSpan("Docs")
  expect(updatedHome.style.paddingInline).toBe("24px")
  expect(updatedDocs.style.paddingInline).toBe("20px")
  expect(homeSpans.has(updatedHome)).toBe(true)
  expect(docsSpans.has(updatedDocs)).toBe(true)
})

it("preserves custom router classes and styles on RouterLabel probes when BreadcrumbLink className or style changes with an equivalent render element", () => {
  function CustomRouterLink({
    className,
    style,
    to,
    children,
    ...props
  }: ComponentProps<"a"> & { readonly to: string }) {
    return (
      <a
        href={to}
        className={`px-6 tracking-widest uppercase ${className ?? ""}`.trim()}
        style={{ fontWeight: 700, ...style }}
        {...props}
      >
        {children}
      </a>
    )
  }

  function Harness({
    active,
    letterSpacing,
  }: {
    readonly active: boolean
    readonly letterSpacing: string
  }) {
    return (
      <Breadcrumb>
        <BreadcrumbOverflowList>
          <BreadcrumbItem>
            <BreadcrumbLink
              className={active ? "font-semibold" : "font-normal"}
              style={{ letterSpacing }}
              render={<CustomRouterLink to="/home" />}
            >
              Home
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage>Current</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbOverflowList>
      </Breadcrumb>
    )
  }

  const root = createTestRoot()
  root.render(<Harness active={false} letterSpacing="1px" />)

  const findProbeSpan = (label: string): HTMLSpanElement => {
    const match = Array.from(
      root.container.querySelectorAll<HTMLSpanElement>(
        '[aria-hidden="true"] span',
      ),
    ).find(
      (el) => el.textContent === label && el.querySelector("span") === null,
    )
    if (!match) throw new Error(`Missing probe span for ${label}`)
    return match
  }

  const initialProbe = findProbeSpan("Home")
  expect(initialProbe.className).toContain("tracking-widest")
  expect(initialProbe.className).toContain("uppercase")
  expect(initialProbe.className).toContain("font-normal")
  expect(initialProbe.style.fontWeight).toBe("700")
  expect(initialProbe.style.letterSpacing).toBe("1px")

  // Updating className while render={<CustomRouterLink to="/home" />} is structurally equal
  root.render(<Harness active={true} letterSpacing="1px" />)
  const afterClassProbe = findProbeSpan("Home")
  expect(afterClassProbe).toBe(initialProbe)
  expect(afterClassProbe.className).toContain("tracking-widest")
  expect(afterClassProbe.className).toContain("uppercase")
  expect(afterClassProbe.className).toContain("font-semibold")
  expect(afterClassProbe.style.fontWeight).toBe("700")

  // Updating style while render is structurally equal
  root.render(<Harness active={true} letterSpacing="3px" />)
  const afterStyleProbe = findProbeSpan("Home")
  expect(afterStyleProbe).toBe(initialProbe)
  expect(afterStyleProbe.className).toContain("tracking-widest")
  expect(afterStyleProbe.className).toContain("uppercase")
  expect(afterStyleProbe.style.fontWeight).toBe("700")
  expect(afterStyleProbe.style.letterSpacing).toBe("3px")
})
