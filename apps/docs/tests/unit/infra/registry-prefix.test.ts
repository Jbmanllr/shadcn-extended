import fs from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

import { auditStaticBuild } from "../../../scripts/audit-static-build.mjs"
import { createValidStaticClientFixture } from "./audit-fixture-helpers"

const SITE_URL = "https://example.org"

it.each([`${SITE_URL}/r/styles`, SITE_URL])(
  "audits flat hosted files with dependency prefix %s and explicit /r URLs",
  (prefix) => {
    const clientDir = createValidStaticClientFixture(SITE_URL)
    const dependency = `${prefix}/responsive-overlay.json`
    const direct = `${SITE_URL}/r/responsive-overlay.json`
    const item = {
      name: "adaptive-dialog",
      type: "registry:ui",
      registryDependencies: [
        dependency,
        direct,
        "https://other.example/r/foreign.json",
      ],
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
