import fs from "node:fs"
import path from "node:path"
import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  useHasAnyHover,
  useHasCoarsePointer,
  useInputCapability,
} from "@/hooks/use-input-capability"
import { InputCapabilityContext } from "@/lib/input-capability-context"

function InputCapabilityProbe() {
  const capability = useInputCapability()
  const hasCoarsePointer = useHasCoarsePointer()
  const hasAnyHover = useHasAnyHover()

  return (
    <output
      data-capability={capability}
      data-coarse={String(hasCoarsePointer)}
      data-hover={String(hasAnyHover)}
    >
      {`${capability}:${String(hasCoarsePointer)}:${String(hasAnyHover)}`}
    </output>
  )
}

describe("use-input-capability SSR and isolation", () => {
  it("renders deterministic SSR output using default ssrInputCapability 'fine'", () => {
    const html = renderToString(<InputCapabilityProbe />)

    expect(html).toContain('data-capability="fine"')
    expect(html).toContain('data-coarse="false"')
    expect(html).toContain('data-hover="true"')
  })

  it("honors ssrInputCapability 'coarse' from InputCapabilityContext during SSR", () => {
    const html = renderToString(
      <InputCapabilityContext value={{ ssrInputCapability: "coarse" }}>
        <InputCapabilityProbe />
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
  })

  it("honors explicit inputCapability override from InputCapabilityContext during SSR", () => {
    const html = renderToString(
      <InputCapabilityContext
        value={{ inputCapability: "coarse", ssrInputCapability: "fine" }}
      >
        <InputCapabilityProbe />
      </InputCapabilityContext>,
    )

    expect(html).toContain('data-capability="coarse"')
    expect(html).toContain('data-coarse="true"')
    expect(html).toContain('data-hover="false"')
  })

  it("has zero dependency on responsive-engine, use-responsive-surface, or drawer", () => {
    const manifestPath = path.resolve(
      process.cwd(),
      "registry/base/hooks/use-input-capability.manifest.json",
    )
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
    }

    expect(manifest.name).toBe("use-input-capability")
    expect(manifest.type).toBe("registry:hook")
    expect(manifest.dependencies).toEqual([])
    expect(manifest.registryDependencies).toEqual([
      "Jbmanllr/shadcn-extended/media-query-store",
      "Jbmanllr/shadcn-extended/input-capability-context",
    ])
  })
})
