import fs from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"

it("links each date and time control to its installable item and runnable example", () => {
  const guide = fs.readFileSync(
    path.join(ROOT_DIR, "docs/learn/date-and-time.mdx"),
    "utf8",
  )
  const components = Array.from(
    guide.matchAll(/\]\(\/docs\/components\/([a-z-]+)(?:#[^)\s]+)?\)/g),
    (match) => match[1],
  )
  const registry = getAssembledRegistryMap()
  const names = [...registry.keys()].filter((name) =>
    /^(?:date|time)(?:-range|-time)?-(?:picker|field)$/.test(name),
  )
  expect(names).toHaveLength(7)
  expect([...new Set(components)].sort()).toEqual(names.sort())
  for (const name of names) {
    expect(
      fs.existsSync(path.join(ROOT_DIR, "docs/components", name + ".mdx")),
    ).toBe(true)
    expect(registry.get(name + "-demo")?.registryDependencies).toContain(
      "Jbmanllr/shadcn-extended/" + name,
    )
  }
})
