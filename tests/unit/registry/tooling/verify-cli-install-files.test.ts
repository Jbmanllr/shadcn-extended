import { afterEach, expect, it, vi } from "vitest"

import { assembleRegistryObject } from "../../../../scripts/build-registry.mjs"
import * as isolation from "../../../../scripts/lib/capability-isolation.mjs"
import { buildIsolatedCapabilityFixtures } from "../../../../scripts/lib/verify-cli-fixtures.mjs"
import {
  collectTargetRegistryItems,
  parseVerifyCliArgs,
} from "../../../../scripts/verify-cli-install.mjs"

const registryObj = assembleRegistryObject()
const variants = [
  "faceted-filter-base-nova-standard",
  "faceted-filter-base-nova-tilde",
  "faceted-filter-base-vega-standard",
]

function plan(...argv: string[]) {
  const options = parseVerifyCliArgs(argv)
  return buildIsolatedCapabilityFixtures({
    ...options,
    registryObj,
    targets: collectTargetRegistryItems(registryObj, options),
  })
}

afterEach(() => vi.restoreAllMocks())

it("validates the entire selection against the mode and tier before resolving any roots", () => {
  const resolve = vi.spyOn(isolation, "resolveTransitiveRegistryGraph")
  expect(() =>
    plan(
      "--multi-style",
      "--tier=3",
      "--fixture=navbar-nav-list-multi-style-base-vega",
      "--fixture=grid-multi-style-base-vega",
      "--fixture=unknown",
    ),
  ).toThrow(
    "Unknown --fixture name(s): grid-multi-style-base-vega, unknown (available: navbar-nav-list-multi-style-base-nova, navbar-nav-list-multi-style-base-vega)",
  )
  expect(resolve).not.toHaveBeenCalled()
})

it("resolves only the selected roots once for aliases, styles and cross-tier steps (CLI1, CLI2)", () => {
  const resolve = vi.spyOn(isolation, "resolveTransitiveRegistryGraph")
  for (const names of [variants, [variants[1]]]) {
    const fixtures = plan(
      ...[...names].reverse().map((name) => "--fixture=" + name),
      "--fixture",
      names[0],
    )
    expect(fixtures.map((f) => f.name)).toEqual(names)
    expect(resolve.mock.calls.map(([root]) => root)).toEqual(["faceted-filter"])
    resolve.mockClear()
  }
  const combined = plan("--tier=3", "--fixture=navbar-nav-list-base-nova-tilde")
  expect(combined.map((f) => f.installSteps)).toEqual([
    [["navbar", "nav-list"]],
  ])
  expect(resolve.mock.calls.map(([root]) => root).sort()).toEqual([
    "nav-list",
    "navbar",
  ])
})
