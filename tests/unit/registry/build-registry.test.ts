import { describe, expect, it } from "vitest"

import { rewriteDependency } from "../../../scripts/build-registry.mjs"

describe("build-registry REGISTRY_DEP_PREFIX rewriting", () => {
  it("rewrites internal GitHub dependencies for loopback CI and HTTPS URLs", () => {
    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-engine",
        "http://127.0.0.1:4123/r",
      ),
    ).toBe("http://127.0.0.1:4123/r/responsive-engine.json")

    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-overlay",
        "https://preview.shadcn-extended.dev/r/",
      ),
    ).toBe("https://preview.shadcn-extended.dev/r/responsive-overlay.json")
  })

  it("rewrites internal GitHub dependencies to canonical @namespace addresses", () => {
    expect(
      rewriteDependency(
        "Jbmanllr/shadcn-extended/responsive-engine",
        "@shadcn-extended",
      ),
    ).toBe("@shadcn-extended/responsive-engine")
  })

  it("leaves official bare shadcn registry dependencies untouched", () => {
    expect(rewriteDependency("dialog", "http://127.0.0.1:4123/r")).toBe(
      "dialog",
    )
    expect(rewriteDependency("drawer", "@shadcn-extended")).toBe("drawer")
  })
})
