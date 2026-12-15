import fs from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

import { auditStaticBuild } from "../../../scripts/audit-static-build.mjs"
import { createValidStaticClientFixture } from "./audit-fixture-helpers"

const SITE_URL = "https://example.org"

function clientWithDependencies(registryDependencies: string[]) {
  const clientDir = createValidStaticClientFixture(SITE_URL)
  const item = {
    name: "adaptive-dialog",
    type: "registry:ui",
    registryDependencies,
  }
  const index = JSON.stringify({ items: [item] })
  for (const file of ["registry.json", "r/registry.json"]) {
    fs.writeFileSync(path.join(clientDir, file), index)
  }
  fs.writeFileSync(
    path.join(clientDir, "r/adaptive-dialog.json"),
    JSON.stringify({
      ...item,
      files: [{ path: "dialog.tsx", type: "registry:ui", content: "" }],
    }),
  )
  return clientDir
}

function expectDependencyError(errors: readonly string[], detail: string) {
  expect(errors).toHaveLength(2)
  for (const source of ["/registry.json", "/r/adaptive-dialog.json"]) {
    expect(
      errors.some((error) => error.includes(source) && error.includes(detail)),
    ).toBe(true)
  }
}

it("rejects nested names only in the configured namespace", () => {
  const clientDir = clientWithDependencies([
    "@custom/extra/nope",
    "@custom/responsive-overlay",
    "@custom2/nope",
  ])
  const { errors } = auditStaticBuild({
    clientDir,
    env: {
      SITE_ENV: "production",
      SITE_URL,
      REGISTRY_CLI_ADDRESSING: "namespace",
      REGISTRY_DEP_PREFIX: "@custom",
    },
  })
  expectDependencyError(errors, "@custom/extra/nope")
})

it.each([`${SITE_URL}/r/styles`, SITE_URL])(
  "audits flat hosted files with dependency prefix %s and explicit /r URLs",
  (prefix) => {
    const dependency = `${prefix}/responsive-overlay.json`
    const direct = `${SITE_URL}/r/responsive-overlay.json`
    const clientDir = clientWithDependencies([
      dependency,
      direct,
      "https://other.example/r/foreign.json",
    ])
    const env = {
      SITE_ENV: "production",
      SITE_URL,
      REGISTRY_DEP_PREFIX: prefix,
    }
    const audit = () => auditStaticBuild({ clientDir, env }).errors

    expect(audit()).toEqual([])
    fs.rmSync(path.join(clientDir, "r/responsive-overlay.json"))
    const errors = audit()
    for (const source of ["/registry.json", "/r/adaptive-dialog.json"]) {
      for (const url of [dependency, direct]) {
        expect(
          errors.some(
            (error) =>
              error.includes(source) &&
              error.includes(url) &&
              error.includes("missing /r/responsive-overlay.json"),
          ),
        ).toBe(true)
      }
    }
  },
)

it("reports missing URL dependencies even with surrounding whitespace", () => {
  const prefix = `${SITE_URL}/r/styles`
  const clientDir = clientWithDependencies([
    `  ${prefix}/missing.json  `,
    `  ${SITE_URL}/r/responsive-overlay.json  `,
  ])
  const { errors } = auditStaticBuild({
    clientDir,
    env: { SITE_ENV: "production", SITE_URL, REGISTRY_DEP_PREFIX: prefix },
  })
  expectDependencyError(errors, "missing /r/missing.json")
})
