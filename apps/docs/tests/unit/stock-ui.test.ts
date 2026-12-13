import path from "node:path"
import ts from "typescript"
import { createServer, normalizePath } from "vite"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { InputGroup } from "@/components/ui/input-group"
import { InputGroup as RootInputGroup } from "../../../../src/components/ui/input-group"
import { STOCK_COMPONENTS } from "../../src/families/stock-catalog"

const DOCS_DIR = path.resolve(import.meta.dirname, "../..")
const stockDir = path.resolve(DOCS_DIR, "../../src/components/ui")
const stockFile = (name: string) =>
  normalizePath(path.join(stockDir, name + ".tsx"))
const importer = path.join(DOCS_DIR, "src/families/pages/forms.tsx")

describe("Base Nova stock primitives", () => {
  it("uses the root Input Group in docs tests", () => {
    expect(InputGroup).toBe(RootInputGroup)
  })

  it("resolves every stock catalog entry to root in TypeScript", () => {
    const { config } = ts.readConfigFile(
      path.join(DOCS_DIR, "tsconfig.json"),
      ts.sys.readFile,
    )
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, DOCS_DIR)
    for (const { name } of STOCK_COMPONENTS) {
      const { resolvedModule } = ts.resolveModuleName(
        `@/components/ui/${name}`,
        importer,
        options,
        ts.sys,
      )
      expect(resolvedModule?.resolvedFileName).toBe(stockFile(name))
    }
  })

  let server: Awaited<ReturnType<typeof createServer>>
  beforeAll(async () => {
    server = await createServer({
      root: DOCS_DIR,
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      optimizeDeps: { noDiscovery: true },
    })
  }, 30_000)
  afterAll(async () => {
    await server.close()
  })

  it("resolves the same root files in the docs client and SSR", async () => {
    for (const env of [server.environments.client, server.environments.ssr]) {
      for (const { name } of STOCK_COMPONENTS) {
        const resolved = await env.pluginContainer.resolveId(
          `@/components/ui/${name}`,
          importer,
        )
        expect(resolved?.id).toBe(stockFile(name))
      }
    }
  })

  it("compiles stock Input Group and highlighter utilities with the docs contrast corrections", async () => {
    const styles = await server.transformRequest("/src/app.css?direct")
    const css = styles?.code
    expect(css).toContain(":not(:has([popover] :disabled))")
    expect(css).toMatch(
      /\.text-\\\(--shiki-light\\\)\s*\{[^}]*color:\s*var\(--shiki-light\)/,
    )
    expect(css).toMatch(
      /\.dark\\:text-\\\(--shiki-dark\\\):is\(\.dark \*\)\s*\{[^}]*color:\s*var\(--shiki-dark\)/,
    )

    // WCAG AA contrast overrides apply to stock <CodeBlockContent> in both light and dark modes.
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#6A737D"\s+i\][\s\S]*?--shiki-light:\s*#57606a;\s*color:\s*#57606a;/,
    )
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#E36209"\s+i\][\s\S]*?--shiki-light:\s*#b34700;\s*color:\s*#b34700;/,
    )
    expect(css).toMatch(
      /html:not\(\.dark\)\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#22863A"\s+i\][\s\S]*?--shiki-light:\s*#1a7f37;\s*color:\s*#1a7f37;/,
    )
    expect(css).toMatch(
      /html\.dark\s+\[data-slot="code-block-content"\]\s+code\s+span\[style\*="#6A737D"\s+i\][\s\S]*?--shiki-dark:\s*#8b949e;\s*color:\s*#8b949e;/,
    )
  })
})
