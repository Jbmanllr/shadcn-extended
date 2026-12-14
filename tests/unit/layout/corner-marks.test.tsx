import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { renderToStaticMarkup } from "react-dom/server"
import { build, type Plugin } from "vite"
import { describe, expect, it } from "vitest"

import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import {
  extractCssRuleBlocks,
  normalizeCssFragment,
  splitTopLevelCssSelectors,
  stripCssComments,
} from "../../../scripts/lib/css-syntax.mjs"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"
import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"

const MANIFEST_REL = "registry/shadcn/ui/layout/corner-marks.manifest.json"
const MANIFEST_PATH = path.join(ROOT_DIR, MANIFEST_REL)
const SOURCE_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/corner-marks.tsx",
)

interface ManifestCssTree {
  [key: string]: string | ManifestCssTree
}

function serializeManifestCss(css: ManifestCssTree): string {
  const blocks: string[] = []
  for (const [selector, value] of Object.entries(css)) {
    if (typeof value === "string") continue
    const declarations: string[] = []
    const nested: ManifestCssTree = {}
    for (const [prop, propVal] of Object.entries(value)) {
      if (typeof propVal === "string") {
        declarations.push(`${prop}:${propVal};`)
      } else {
        nested[prop] = propVal
      }
    }
    const inner = [declarations.join(""), serializeManifestCss(nested)]
      .filter(Boolean)
      .join("")
    blocks.push(`${selector}{${inner}}`)
  }
  return blocks.join("\n")
}

function countCornerMarkElements(html: string): number {
  return (html.match(/data-slot="corner-marks"/g) ?? []).length
}

function countSelectorOccurrences(
  cssSource: string,
  expectedSelectors: readonly string[],
): Map<string, number> {
  const counts = new Map<string, number>(
    expectedSelectors.map((selector) => [normalizeCssFragment(selector), 0]),
  )
  const blocks = extractCssRuleBlocks(stripCssComments(cssSource))
  for (const { prelude } of blocks) {
    for (const sel of splitTopLevelCssSelectors(prelude)) {
      const normalized = normalizeCssFragment(sel)
      if (counts.has(normalized)) {
        counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
      }
    }
  }
  return counts
}

async function compileCssGzip9Bytes(cssText: string): Promise<number> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "corner-marks-css-"))
  try {
    const cssFile = path.join(tempDir, "entry.css")
    const entryFile = path.join(tempDir, "entry.js")
    fs.writeFileSync(cssFile, cssText, "utf8")
    fs.writeFileSync(entryFile, 'import "./entry.css"\nexport {}\n', "utf8")

    const result = await build({
      configFile: false,
      logLevel: "silent",
      build: {
        write: false,
        cssMinify: true,
        minify: true,
        rolldownOptions: {
          input: entryFile,
        },
      },
    })
    const outputs = Array.isArray(result) ? result : [result]
    const cssAssets = outputs.flatMap((output) =>
      "output" in output
        ? output.output.filter(
            (asset) =>
              asset.type === "asset" && asset.fileName.endsWith(".css"),
          )
        : [],
    )
    expect(cssAssets.length).toBeGreaterThan(0)
    const combinedCss = cssAssets
      .map((asset) =>
        asset.type === "asset"
          ? typeof asset.source === "string"
            ? asset.source
            : Buffer.from(asset.source).toString("utf8")
          : "",
      )
      .join("\n")
    return gzipSync(Buffer.from(combinedCss, "utf8"), { level: 9 }).byteLength
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true })
  }
}

async function buildProductionClientBundle(entrySource: string): Promise<{
  readonly code: string
  readonly rawBytes: number
  readonly gzip9Bytes: number
}> {
  const virtualId = "\0corner-marks-prod-entry.tsx"
  const virtualPlugin: Plugin = {
    name: "corner-marks-virtual-prod-entry",
    resolveId(id) {
      return id === virtualId ? id : null
    },
    load(id) {
      return id === virtualId ? entrySource : null
    },
  }
  const result = await build({
    configFile: false,
    mode: "production",
    logLevel: "silent",
    oxc: { jsx: { development: false } },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
    },
    plugins: [registryAliasPlugin(), react(), virtualPlugin],
    build: {
      write: false,
      minify: true,
      target: "es2022",
      rolldownOptions: {
        input: virtualId,
        preserveEntrySignatures: "strict",
        external: ["react", "react-dom", "react/jsx-runtime"],
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const firstOutput = outputs[0]
  if (firstOutput === undefined || !("output" in firstOutput)) {
    throw new Error("Expected Vite/Rolldown production build output")
  }
  const entryChunk = firstOutput.output.find(
    (entry) => entry.type === "chunk" && entry.isEntry,
  )
  if (!entryChunk || entryChunk.type !== "chunk") {
    throw new Error("Expected entry chunk in production build output")
  }
  return {
    code: entryChunk.code,
    rawBytes: Buffer.byteLength(entryChunk.code, "utf8"),
    gzip9Bytes: gzipSync(Buffer.from(entryChunk.code, "utf8"), { level: 9 })
      .byteLength,
  }
}

describe("CornerMarks markup and budgets", () => {
  it("counts zero elements when omitted and one span when enabled across three boxes", () => {
    const omittedHtml = renderToStaticMarkup(
      <div>
        <button type="button" className="relative border">
          Plain one
        </button>
        <a href="#plain" className="relative border">
          Plain two
        </a>
        <div className="relative border">Plain three</div>
      </div>,
    )
    expect(countCornerMarkElements(omittedHtml)).toBe(0)

    const finishesToTest: readonly (CornerMarksFinish | undefined)[] = [
      undefined,
      "crosshair",
      "dots",
      "brackets",
      "extend",
      "crop",
    ]
    for (const finish of finishesToTest) {
      const boxHtml = renderToStaticMarkup(
        <div className="relative border">
          Host
          <CornerMarks finish={finish} />
        </div>,
      )
      expect(countCornerMarkElements(boxHtml)).toBe(1)
      expect(boxHtml).toContain(`data-finish="${finish ?? "crosshair"}"`)
      expect(boxHtml).toContain('aria-hidden="true"')
      expect(boxHtml).not.toContain("tabindex")
    }

    // Three installed boxes with marks and responsive logical suppression add zero extra spans
    const responsiveThreeHtml = renderToStaticMarkup(
      <div>
        <button type="button" className="relative border">
          Action
          <CornerMarks className="[--corner-start-end:transparent] md:[--corner-start-end:initial]" />
        </button>
        <a href="#docs" className="relative border">
          Guide
          <CornerMarks
            finish="crop"
            className="[--corner-end-start:transparent] lg:[--corner-end-start:initial]"
          />
        </a>
        <div className="relative border">
          Panel
          <CornerMarks
            finish="dots"
            className="text-primary [--corner-end-end:transparent]"
          />
        </div>
      </div>,
    )
    expect(countCornerMarkElements(responsiveThreeHtml)).toBe(3)

    // Negative control: counter catches one deliberately added extra span
    const extraSpanHtml = renderToStaticMarkup(
      <div className="relative border">
        <CornerMarks />
        <span aria-hidden="true" data-slot="corner-marks" />
      </div>,
    )
    expect(countCornerMarkElements(extraSpanHtml)).toBe(2)
    expect(countCornerMarkElements(extraSpanHtml)).toBeGreaterThan(1)
  })

  it(
    "emits zero React Flight client references against a positive client control",
    { timeout: 15_000 },
    async () => {
      const source = fs.readFileSync(SOURCE_PATH, "utf8")
      expect(source).not.toMatch(/^\s*["']use client["']/m)

      const compiled = await buildProductionClientBundle(
        `export { CornerMarks, CORNER_MARKS_FINISHES } from "@/components/ui/shadcn-extended/corner-marks"`,
      )
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "corner-marks-flight-"),
      )
      try {
        const serverMod = path.join(tempDir, "corner-marks.cjs")
        const controlMod = path.join(tempDir, "client-control.cjs")
        const runner = path.join(tempDir, "flight-check.cjs")
        const rootPackageJson = path.join(ROOT_DIR, "package.json")

        const cjsBody = [
          `const __req = require("node:module").createRequire(${JSON.stringify(rootPackageJson)});`,
          compiled.code
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react\/jsx-runtime["'];?/g,
              (_, spec: string) => {
                const mapped = spec.replace(/\bas\b/g, ":")
                return `const {${mapped}} = __req("react/jsx-runtime");`
              },
            )
            .replace(/export\s*\{([^}]+)\};?/g, (_, spec: string) => {
              const entries = spec
                .split(",")
                .map((part) => part.trim())
                .filter(Boolean)
                .map((part) => {
                  const [local, exported] = part.split(/\s+as\s+/)
                  return `${exported ?? local}: ${local}`
                })
                .join(", ")
              return `module.exports = { ${entries} };`
            }),
        ].join("\n")

        fs.writeFileSync(serverMod, cjsBody, "utf8")
        fs.writeFileSync(controlMod, `"use client";\n${cjsBody}`, "utf8")

        const runnerCode = `
process.env.NODE_ENV = "production";
const { createRequire } = require("node:module");
const { pathToFileURL } = require("node:url");
const { buffer } = require("node:stream/consumers");
const rootRequire = createRequire(${JSON.stringify(rootPackageJson)});
rootRequire("react-server-dom-webpack/node-register")();
const { renderToReadableStream } = rootRequire("react-server-dom-webpack/server");
const { createElement: h } = rootRequire("react");
const { CornerMarks, CORNER_MARKS_FINISHES } = require(${JSON.stringify(serverMod)});
const clientControl = require(${JSON.stringify(controlMod)});

async function measure(tree, manifest = {}) {
  const errors = [];
  const bytes = await buffer(
    renderToReadableStream(tree, manifest, {
      onError: (err) => {
        errors.push(String(err));
      },
    }),
  );
  if (errors.length > 0) throw new Error(errors.join("; "));
  const text = bytes.toString("utf8");
  const refs = [...text.matchAll(/^[\\da-f]+:I(.+)$/gm)].length;
  return { refs, bytes: bytes.length };
}

(async () => {
  const withoutMarks = h("main", null, [
    h("button", { key: "b1", type: "button" }, "One"),
    h("a", { key: "a1", href: "#one" }, "Two"),
    h("div", { key: "d1" }, "Three"),
  ]);
  const withMarks = h(
    "main",
    null,
    CORNER_MARKS_FINISHES.flatMap((finish) => [
      h("button", { key: finish + "-b", type: "button" }, "Action", h(CornerMarks, { finish })),
      h("a", { key: finish + "-a", href: "#" + finish }, "Link", h(CornerMarks, { finish })),
      h("div", { key: finish + "-d" }, "Panel", h(CornerMarks, { finish })),
    ]),
  );
  const controlTree = h(
    "button",
    { type: "button" },
    "Client control",
    h(clientControl.CornerMarks, { finish: "crosshair" }),
  );
  const manifest = {
    [pathToFileURL(require("node:fs").realpathSync(${JSON.stringify(controlMod)})).href]: {
      id: "client-control",
      chunks: ["1", "client-control.js"],
    },
  };
  const off = await measure(withoutMarks);
  const on = await measure(withMarks);
  const control = await measure(controlTree, manifest);
  process.stdout.write(JSON.stringify({ off, on, control }));
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
`
        fs.writeFileSync(runner, runnerCode, "utf8")

        const run = spawnSync(
          process.execPath,
          ["--conditions", "react-server", runner],
          { cwd: ROOT_DIR, encoding: "utf8" },
        )
        expect(run.status, run.stderr).toBe(0)
        const payload = JSON.parse(run.stdout) as {
          off: { refs: number; bytes: number }
          on: { refs: number; bytes: number }
          control: { refs: number; bytes: number }
        }
        expect(payload.off.refs).toBe(0)
        expect(payload.on.refs).toBe(0)
        // Positive client control proves the Flight counter catches a "use client" module
        expect(payload.control.refs).toBeGreaterThanOrEqual(1)
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true })
      }
    },
  )

  it(
    "stays within gzip-9 CSS, direct client JS, and raw HTML byte budgets",
    { timeout: 20_000 },
    async () => {
      const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
        css: ManifestCssTree
      }
      const serializedCss = serializeManifestCss(manifest.css)
      const sharedCssGzip9 = await compileCssGzip9Bytes(serializedCss)
      expect(sharedCssGzip9).toBeLessThanOrEqual(768)

      // Negative control: extra CSS rules trip the CSS byte ceiling check
      const bloatedCss = `${serializedCss}\n${Array.from(
        { length: 40 },
        (_, i) =>
          `.corner-marks-bloat-${i} { background-image: linear-gradient(${i}deg, #${(i + 10).toString(16)}2233, #4455${(i + 10).toString(16)}); transform: translate3d(${i}px, ${i * 2}px, ${i * 3}px); }`,
      ).join("\n")}`
      const bloatedCssGzip9 = await compileCssGzip9Bytes(bloatedCss)
      expect(bloatedCssGzip9).toBeGreaterThan(768)

      // Direct client import incremental JS delta (gzip-9, React & JSX runtime external)
      const plainBundle = await buildProductionClientBundle(`
export function PlainControl() {
  return (
    <button type="button" className="relative border">
      Save
    </button>
  )
}
`)
      const decoratedBundle = await buildProductionClientBundle(`
import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"

export function DecoratedControl() {
  return (
    <button type="button" className="relative border">
      Save
      <CornerMarks finish="crosshair" />
    </button>
  )
}
`)
      const directClientDeltaGzip9 =
        decoratedBundle.gzip9Bytes - plainBundle.gzip9Bytes
      expect(directClientDeltaGzip9).toBeLessThanOrEqual(256)

      // Negative control: extra client code trips the incremental JS delta counter
      const bloatedClientBundle = await buildProductionClientBundle(`
import { CornerMarks } from "@/components/ui/shadcn-extended/corner-marks"

const EXTRA_TABLE = ${JSON.stringify(
        Array.from(
          { length: 30 },
          (_, i) => `corner-marks-extra-payload-${i}-${i * 17}`,
        ),
      )}

export function DecoratedControl() {
  return (
    <button type="button" data-extra={EXTRA_TABLE.join("|")} className="relative border">
      Save
      <CornerMarks finish="crosshair" />
    </button>
  )
}
`)
      expect(
        bloatedClientBundle.gzip9Bytes - plainBundle.gzip9Bytes,
      ).toBeGreaterThan(256)

      // Raw default HTML bytes <= 96 per finish without overrides or collisions
      const defaultRawBytes = Buffer.byteLength(
        renderToStaticMarkup(<CornerMarks />),
        "utf8",
      )
      expect(defaultRawBytes).toBeLessThanOrEqual(96)
      for (const finish of CORNER_MARKS_FINISHES) {
        const html = renderToStaticMarkup(<CornerMarks finish={finish} />)
        const rawBytes = Buffer.byteLength(html, "utf8")
        expect(rawBytes, `Raw HTML bytes for ${finish}`).toBeLessThanOrEqual(96)
      }

      // Negative control: extra inline override markup exceeds the default 96-byte check
      const bloatedHtmlBytes = Buffer.byteLength(
        renderToStaticMarkup(
          <CornerMarks className="[--mark-color:var(--primary)] [--mark-size:16px] [--mark-stroke:2px]" />,
        ),
        "utf8",
      )
      expect(bloatedHtmlBytes).toBeGreaterThan(96)
    },
  )

  it("mirrors corner-marks CSS once in root and docs stylesheets and enforces zero-dependency isolation", () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")) as {
      name: string
      type: string
      dependencies: string[]
      registryDependencies: string[]
      categories: string[]
      files: Array<{ path: string; type: string; target: string }>
      css: ManifestCssTree
      meta: { base: string; tier: number }
    }

    expect(manifest.name).toBe("corner-marks")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.dependencies).toEqual([])
    expect(manifest.registryDependencies).toEqual([])
    expect(manifest.categories).toEqual(["layout"])
    expect(manifest.meta).toEqual({ base: "base", tier: 1 })
    expect(manifest.files).toEqual([
      {
        path: "registry/shadcn/ui/layout/corner-marks.tsx",
        type: "registry:ui",
        target: "@ui/shadcn-extended/corner-marks.tsx",
      },
    ])

    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsCss = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )
    const entry = [{ relPath: MANIFEST_REL, item: manifest }]

    expect(validateManifestCssMirrorSync(entry, indexCss)).toEqual([])
    expect(
      validateManifestCssMirrorSync(entry, docsCss, {
        indexCssPath: "apps/docs/src/app.css",
      }),
    ).toEqual([])

    // Exact rule multiplicity = 1 (catches duplicated CSS blocks before selector merging)
    const expectedSelectors = Object.keys(manifest.css)
    for (const [label, css] of [
      ["src/index.css", indexCss],
      ["apps/docs/src/app.css", docsCss],
    ] as const) {
      const counts = countSelectorOccurrences(css, expectedSelectors)
      for (const selector of expectedSelectors) {
        expect(
          counts.get(normalizeCssFragment(selector)),
          `${label} duplicate/missing selector ${selector}`,
        ).toBe(1)
      }
    }

    // Negative control: duplicated corner-marks CSS rule is caught
    const duplicatedCss = `${indexCss}\n[data-slot="corner-marks"][data-finish="brackets"] { --_outer: 0px; }\n`
    const dupCounts = countSelectorOccurrences(duplicatedCss, expectedSelectors)
    expect(
      dupCounts.get(
        normalizeCssFragment(
          '[data-slot="corner-marks"][data-finish="brackets"]',
        ),
      ),
    ).toBe(2)

    // Capability isolation: zero deps, zero other layout items, zero Sheet
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("corner-marks")
    const itemsByName = getAssembledRegistryMap()
    const graph = resolveTransitiveRegistryGraph(
      "corner-marks",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect([...graph.registryDependencies]).toEqual([])
    expect(
      [...graph.transitiveDependencies].filter((dep) => dep !== "react"),
    ).toEqual([])

    const poisoned = [
      {
        name: "corner-marks",
        type: "registry:ui",
        dependencies: ["cn", "@base-ui/react"],
        registryDependencies: [
          "sheet",
          "Jbmanllr/shadcn-extended/patterns",
          "Jbmanllr/shadcn-extended/section",
          "Jbmanllr/shadcn-extended/container",
          "Jbmanllr/shadcn-extended/grid",
          "Jbmanllr/shadcn-extended/grid-intersections",
        ],
        files: [],
      },
    ]
    const errors = validateCapabilityIsolation(poisoned)
    for (const forbidden of [
      "sheet",
      "patterns",
      "section",
      "container",
      "grid",
      "grid-intersections",
      "cn",
      "@base-ui/react",
    ]) {
      expect(
        errors.some((e) => e.includes("corner-marks") && e.includes(forbidden)),
        `Expected corner-marks isolation failure for "${forbidden}"`,
      ).toBe(true)
    }
  })
})
