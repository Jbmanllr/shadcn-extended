import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { createRef } from "react"
import { renderToStaticMarkup, renderToString } from "react-dom/server"
import { build, type Plugin } from "vite"
import { describe, expect, it } from "vitest"

import {
  CONTAINER_ELEMENTS,
  Container,
  type ContainerElement,
} from "@/components/ui/shadcn-extended/container"
import { CORNER_MARKS_FINISHES } from "@/components/ui/shadcn-extended/corner-marks"

import {
  ALL_CAPABILITY_ISOLATION_RULES,
  resolveTransitiveRegistryGraph,
  validateCapabilityIsolation,
} from "../../../scripts/lib/capability-isolation.mjs"
import { cornerMarkCeilings } from "../../../scripts/quality/limits"
import {
  collectManifestCssSelectors,
  countCssSelectorOccurrences,
  extractCssRuleBlocks,
  normalizeCssFragment,
  parseCssDeclarationMap,
  serializeManifestCssTree,
  splitTopLevelCssSelectors,
  stripCssComments,
} from "../../../scripts/lib/css-syntax.mjs"
import { validateManifestCssMirrorSync } from "../../../scripts/lib/governance-invariants.mjs"
import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { validateInstalledConsumerCss } from "../../../scripts/lib/verify-cli-fixtures.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"
import { getAssembledRegistryMap } from "../../setup/registry-test-helpers"
import {
  bundleFixture,
  findActiveModulesMatching,
} from "../../setup/rolldown-bundle-helper"

const CONTAINER_MANIFEST_REL =
  "registry/shadcn/ui/layout/container.manifest.json"
const CONTAINER_MANIFEST_PATH = path.join(ROOT_DIR, CONTAINER_MANIFEST_REL)
const CORNER_MARKS_MANIFEST_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/corner-marks.manifest.json",
)
const CONTAINER_SOURCE_PATH = path.join(
  ROOT_DIR,
  "registry/shadcn/ui/layout/container.tsx",
)

interface EdgeMarkupCounts {
  readonly wrappers: number
  readonly excludedSideElements: number
}

function countContainerEdgeMarkup(
  markup: string,
  expectedHostCount: number,
  expectedContentCount: number,
): EdgeMarkupCounts {
  const openTags = [...markup.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)]
  const containerHostTags = openTags.filter((match) =>
    /\bdata-slot="container"/.test(match[2] ?? ""),
  )
  // Exclude independently counted CornerMarks spans from edge work
  const nonCornerTags = openTags.filter(
    (match) => !/\bdata-slot="corner-marks"/.test(match[2] ?? ""),
  )
  const expectedMinimumElements = expectedHostCount + expectedContentCount
  const wrappers = Math.max(0, nonCornerTags.length - expectedMinimumElements)
  const excludedSideElements = nonCornerTags.filter((match) => {
    const attrs = match[2] ?? ""
    return (
      /\bdata-container-rail\b/.test(attrs) ||
      /\bdata-rail-(?:start|end)\b/.test(attrs) ||
      /\baria-hidden="true"/.test(attrs)
    )
  }).length
  expect(containerHostTags).toHaveLength(expectedHostCount)
  return { wrappers, excludedSideElements }
}

function countCornerMarkElements(html: string): number {
  return (html.match(/data-slot="corner-marks"/g) ?? []).length
}

async function compileCssGzip9Bytes(cssText: string): Promise<number> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "container-css-"))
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
  const virtualId = "\0container-prod-entry.tsx"
  const virtualPlugin: Plugin = {
    name: "container-virtual-prod-entry",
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

describe("Container SSR markup, polymorphism, reserved attributes, and budgets", () => {
  it("renders a single neutral <div data-slot='container'> by default with rails and cornerMarks off", () => {
    const defaultHtml = renderToString(
      <Container>
        <p>Article copy</p>
      </Container>,
    )
    expect(defaultHtml).toBe(
      '<div data-slot="container"><p>Article copy</p></div>',
    )
    expect(defaultHtml).not.toContain("data-rails")
    expect(defaultHtml).not.toContain('data-slot="corner-marks"')

    const explicitOffHtml = renderToString(
      <Container rails={false} cornerMarks="none">
        <p>Article copy</p>
      </Container>,
    )
    expect(explicitOffHtml).toBe(defaultHtml)

    const booleanFalseCornersHtml = renderToString(
      <Container rails={false} cornerMarks={false}>
        <p>Article copy</p>
      </Container>,
    )
    expect(booleanFalseCornersHtml).toBe(defaultHtml)
  })

  it("sets data-rails only for eligible sides (true, shorthand, start, end)", () => {
    const shorthandHtml = renderToString(
      <Container rails>
        <p>Both</p>
      </Container>,
    )
    const explicitTrueHtml = renderToString(
      <Container rails={true}>
        <p>Both</p>
      </Container>,
    )
    const startHtml = renderToString(
      <Container rails="start">
        <p>Start</p>
      </Container>,
    )
    const endHtml = renderToString(
      <Container rails="end">
        <p>End</p>
      </Container>,
    )

    expect(shorthandHtml).toContain('data-rails="start end"')
    expect(explicitTrueHtml).toBe(shorthandHtml)
    expect(startHtml).toContain('data-rails="start"')
    expect(startHtml).not.toContain("end")
    expect(endHtml).toContain('data-rails="end"')
    expect(endHtml).not.toContain("start")
  })

  it("renders shared CornerMarks span only when cornerMarks is enabled, defaulting to crosshair across all five finishes", () => {
    const shorthandHtml = renderToString(
      <Container cornerMarks>
        <p>Decorated</p>
      </Container>,
    )
    expect(shorthandHtml).toBe(
      '<div data-slot="container"><p>Decorated</p><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>',
    )

    for (const finish of CORNER_MARKS_FINISHES) {
      const html = renderToString(
        <Container cornerMarks={finish}>
          <p>{finish}</p>
        </Container>,
      )
      expect(html).toContain(
        `<span aria-hidden="true" data-slot="corner-marks" data-finish="${finish}"></span>`,
      )
      expect(html.match(/data-slot="corner-marks"/g)).toHaveLength(1)
    }
  })

  it("renders all nine ADR-0032 native host elements while keeping data-slot='container'", () => {
    expect(CONTAINER_ELEMENTS).toEqual([
      "div",
      "section",
      "article",
      "aside",
      "header",
      "footer",
      "main",
      "nav",
      "form",
    ])

    for (const tag of CONTAINER_ELEMENTS) {
      const html = renderToString(
        <Container as={tag} id={`frame-${tag}`} dir="rtl">
          <p>{tag}</p>
        </Container>,
      )
      expect(html.startsWith(`<${tag} `)).toBe(true)
      expect(html.endsWith(`</${tag}>`)).toBe(true)
      expect(html).toContain('data-slot="container"')
      expect(html).toContain(`id="frame-${tag}"`)
      expect(html).toContain('dir="rtl"')
    }

    const formHtml = renderToString(
      <Container as="form" action="/signup" method="post" noValidate>
        <input name="email" type="email" />
      </Container>,
    )
    expect(formHtml).toContain('action="/signup"')
    expect(formHtml).toContain('method="post"')
    expect(formHtml).toMatch(/novalidate/i)
  })

  it("protects reserved data-slot and data-rails against untyped and narrowed spreads while forwarding unrelated data-* attributes", () => {
    const untypedConflict: Record<string, unknown> = {
      "data-slot": "forged-slot",
      "data-rails": "start end",
      "data-testid": "article-frame",
      "data-category": "editorial",
    }

    const offHtml = renderToString(
      <Container {...(untypedConflict as object)}>
        <p>Plain</p>
      </Container>,
    )
    expect(offHtml).toContain('data-slot="container"')
    expect(offHtml).not.toContain("forged-slot")
    expect(offHtml).not.toContain("data-rails")
    expect(offHtml).toContain('data-testid="article-frame"')
    expect(offHtml).toContain('data-category="editorial"')

    const narrowedConflict: {
      readonly id: string
      readonly className?: string
    } = {
      id: "narrow-frame",
      className: "max-w-none",
      ...({
        "data-slot": "override",
        "data-rails": "start end",
        "data-testid": "narrow-test",
        "data-category": "guide",
      } as object),
    }

    const startOnlyHtml = renderToString(
      <Container rails="start" {...narrowedConflict}>
        <p>Start only</p>
      </Container>,
    )
    expect(startOnlyHtml).toContain('data-slot="container"')
    expect(startOnlyHtml).toContain('data-rails="start"')
    expect(startOnlyHtml).not.toContain('data-rails="start end"')
    expect(startOnlyHtml).toContain('data-testid="narrow-test"')
    expect(startOnlyHtml).toContain('data-category="guide"')
    expect(startOnlyHtml).toContain("max-w-none")

    // Untyped unsupported host, rails, and cornerMarks fall back safely
    const badProps: Record<string, unknown> = {
      as: "ul",
      rails: "left",
      cornerMarks: "star",
    }
    const fallbackHtml = renderToString(
      <Container {...(badProps as object)}>
        <p>Fallback</p>
      </Container>,
    )
    expect(fallbackHtml.startsWith("<div ")).toBe(true)
    expect(fallbackHtml).toContain('data-slot="container"')
    expect(fallbackHtml).not.toContain("data-rails")
    expect(fallbackHtml).not.toContain('data-slot="corner-marks"')
  })

  it("enforces compile-time polymorphic host inference and rejects unsupported tags, custom components, and reserved overrides", () => {
    const _compileTimeGuards = () => {
      function CustomHost({ children }: { readonly children?: string }) {
        return <div>{children}</div>
      }

      const divRef = createRef<HTMLDivElement>()
      const navRef = createRef<HTMLElement>()
      const formRef = createRef<HTMLFormElement>()

      const validDefault = (
        <Container
          ref={divRef}
          data-testid="default-container"
          data-category="editorial"
          onClick={(event) => {
            const target: HTMLDivElement = event.currentTarget
            return target.tagName
          }}
        >
          <p>Article</p>
        </Container>
      )

      const validNav = (
        <Container
          as="nav"
          ref={navRef}
          aria-label="Primary sections"
          rails
          cornerMarks
          onClick={(event) => {
            const target: HTMLElement = event.currentTarget
            return target.tagName
          }}
        >
          <a href="#intro">Intro</a>
        </Container>
      )

      const validForm = (
        <Container
          as="form"
          ref={formRef}
          action="/save"
          method="post"
          noValidate
          rails="end"
          cornerMarks="crop"
          onSubmit={(event) => {
            const target: HTMLFormElement = event.currentTarget
            return target.checkValidity()
          }}
        >
          <button type="submit">Save</button>
        </Container>
      )

      const allNine = CONTAINER_ELEMENTS.map((tag: ContainerElement) => (
        <Container key={tag} as={tag} rails="start" cornerMarks="dots" />
      ))

      // @ts-expect-error Container rejects form action prop on default <div>
      const badFormPropOnDefault = <Container action="/wrong" />

      // @ts-expect-error Container rejects form action prop on as="nav"
      const badFormPropOnNav = <Container as="nav" action="/wrong" />

      // @ts-expect-error ul is excluded by ADR-0032
      const badUl = <Container as="ul" />
      // @ts-expect-error ol is excluded by ADR-0032
      const badOl = <Container as="ol" />
      // @ts-expect-error li is excluded by ADR-0032
      const badLi = <Container as="li" />
      // @ts-expect-error a is excluded on Container by ADR-0032
      const badAnchor = <Container as="a" href="/" />
      // @ts-expect-error button is excluded on Container by ADR-0032
      const badButton = <Container as="button" />
      // @ts-expect-error custom components are excluded by ADR-0032
      const badCustom = <Container as={CustomHost} />

      // @ts-expect-error Container reserves data-slot attribute
      const badSlot = <Container data-slot="custom" />
      // @ts-expect-error Container reserves data-rails attribute
      const badRailsAttr = <Container data-rails="start" />
      // @ts-expect-error rails only accepts boolean | "start" | "end"
      const badRailsValue = <Container rails="left" />
      // @ts-expect-error cornerMarks only accepts boolean | "none" | CornerMarksFinish
      const badCornerMarksValue = <Container cornerMarks="invalid" />

      return [
        validDefault,
        validNav,
        validForm,
        allNine,
        badFormPropOnDefault,
        badFormPropOnNav,
        badUl,
        badOl,
        badLi,
        badAnchor,
        badButton,
        badCustom,
        badSlot,
        badRailsAttr,
        badRailsValue,
        badCornerMarksValue,
      ]
    }

    expect(typeof _compileTimeGuards).toBe("function")
  })

  it("counts zero edge wrappers, zero excluded-side elements, and ADR-0035 corner element counts across three Container hosts (with negative controls)", () => {
    const plainThreeMarkup = renderToStaticMarkup(
      <>
        <Container>
          <p>One</p>
        </Container>
        <Container as="article" rails={false} cornerMarks="none">
          <p>Two</p>
        </Container>
        <Container as="nav" aria-label="Links" cornerMarks={false}>
          <p>Three</p>
        </Container>
      </>,
    )
    const railsThreeMarkup = renderToStaticMarkup(
      <>
        <Container rails>
          <p>One</p>
        </Container>
        <Container as="article" rails="start">
          <p>Two</p>
        </Container>
        <Container as="aside" rails="end">
          <p>Three</p>
        </Container>
      </>,
    )
    const cornersThreeMarkup = renderToStaticMarkup(
      <>
        <Container
          rails
          cornerMarks
          className="[--corner-start-end:transparent] md:[--corner-start-end:initial]"
        >
          <p>One</p>
        </Container>
        <Container
          as="article"
          rails="start"
          cornerMarks="crop"
          className="[--corner-end-start:transparent] lg:[--corner-end-start:initial]"
        >
          <p>Two</p>
        </Container>
        <Container
          as="aside"
          cornerMarks="dots"
          className="[--corner-end-end:transparent]"
        >
          <p>Three</p>
        </Container>
      </>,
    )

    // PE1 & PE2: 0 edge wrappers and 0 excluded-side elements
    expect(countContainerEdgeMarkup(plainThreeMarkup, 3, 3)).toEqual({
      wrappers: 0,
      excludedSideElements: 0,
    })
    expect(countContainerEdgeMarkup(railsThreeMarkup, 3, 3)).toEqual({
      wrappers: 0,
      excludedSideElements: 0,
    })
    expect(countContainerEdgeMarkup(cornersThreeMarkup, 3, 3)).toEqual({
      wrappers: 0,
      excludedSideElements: 0,
    })

    // CM1, CM2, CM3: 0 omitted corner elements, 1 per decorated host, 0 extras per breakpoint/suppression
    expect(countCornerMarkElements(plainThreeMarkup)).toBe(0)
    expect(countCornerMarkElements(railsThreeMarkup)).toBe(0)
    expect(countCornerMarkElements(cornersThreeMarkup)).toBe(3)

    // Negative controls: injecting an edge wrapper, an excluded-side element, or an extra corner span must be caught
    const injectedWrapperMarkup = `<div class="edge-wrapper">${railsThreeMarkup}</div>`
    expect(
      countContainerEdgeMarkup(injectedWrapperMarkup, 3, 3).wrappers,
    ).toBeGreaterThan(0)

    const injectedSideMarkup = railsThreeMarkup.replace(
      "<p>Two</p>",
      '<span aria-hidden="true" data-rail-end=""></span><p>Two</p>',
    )
    expect(
      countContainerEdgeMarkup(injectedSideMarkup, 3, 3).excludedSideElements,
    ).toBeGreaterThan(0)

    const injectedCornerMarkup = cornersThreeMarkup.replace(
      "<p>One</p>",
      '<span aria-hidden="true" data-slot="corner-marks"></span><p>One</p>',
    )
    expect(countCornerMarkElements(injectedCornerMarkup)).toBe(4)
  })

  it(
    "emits zero React Flight client references and zero client bytes for server-only Container compositions against a positive client control",
    { timeout: 15_000 },
    async () => {
      const source = fs.readFileSync(CONTAINER_SOURCE_PATH, "utf8")
      expect(source).not.toMatch(/^\s*["']use client["']/m)

      const compiled = await buildProductionClientBundle(
        `export { Container } from "@/components/ui/shadcn-extended/container"`,
      )
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "container-flight-"),
      )
      try {
        const serverMod = path.join(tempDir, "container.cjs")
        const controlMod = path.join(tempDir, "client-control.cjs")
        const runner = path.join(tempDir, "flight-check.cjs")
        const rootPackageJson = path.join(ROOT_DIR, "package.json")

        const cjsBody = [
          `const __req = require("node:module").createRequire(${JSON.stringify(rootPackageJson)});`,
          compiled.code
            .replace(
              /import\s*\{([^}]+)\}\s*from\s*["']react["'];?/g,
              (_, spec: string) => {
                const mapped = spec.replace(/\bas\b/g, ":")
                return `const {${mapped}} = __req("react");`
              },
            )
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
const { Container } = require(${JSON.stringify(serverMod)});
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
  const plainThree = h("main", null, [
    h(Container, { key: "c1" }, h("p", null, "One")),
    h(Container, { key: "c2", as: "article" }, h("p", null, "Two")),
    h(Container, { key: "c3", as: "aside" }, h("p", null, "Three")),
  ]);
  const decoratedThree = h("main", null, [
    h(Container, { key: "d1", rails: true, cornerMarks: "crosshair" }, h("p", null, "One")),
    h(Container, { key: "d2", rails: "start", cornerMarks: "crop" }, h("p", null, "Two")),
    h(Container, { key: "d3", rails: "end", cornerMarks: "dots" }, h("p", null, "Three")),
  ]);
  const controlTree = h(
    clientControl.Container,
    { rails: true, cornerMarks: "crosshair" },
    h("p", null, "Client control"),
  );
  const manifest = {
    [pathToFileURL(require("node:fs").realpathSync(${JSON.stringify(controlMod)})).href]: {
      id: "client-control",
      chunks: ["1", "client-control.js"],
    },
  };
  const off = await measure(plainThree);
  const on = await measure(decoratedThree);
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
    "ships zero edge-only client JS bytes and stays within ADR-0035 gzip-9 CSS, direct client JS delta, and raw HTML budgets (with negative controls)",
    { timeout: 20_000 },
    async () => {
      // PE4: 0 edge-only client JS bytes in production Rolldown bundles across 3 Containers
      const offBundle = await bundleFixture(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        export function App() {
          return (
            <>
              <Container><p>A</p></Container>
              <Container as="article"><p>B</p></Container>
              <Container as="aside"><p>C</p></Container>
            </>
          )
        }
      `)
      const railsBundle = await bundleFixture(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        export function App() {
          return (
            <>
              <Container rails><p>A</p></Container>
              <Container as="article" rails="start"><p>B</p></Container>
              <Container as="aside" rails="end"><p>C</p></Container>
            </>
          )
        }
      `)

      expect(
        findActiveModulesMatching(
          railsBundle,
          /responsive-engine|use-responsive-surface|@base-ui|lucide-react|section|grid|patterns/,
        ),
      ).toEqual([])
      expect(
        railsBundle.renderedModules.get(
          "registry/shadcn/ui/layout/container.tsx",
        ),
      ).toBe(
        offBundle.renderedModules.get(
          "registry/shadcn/ui/layout/container.tsx",
        ),
      )
      expect(railsBundle.code).not.toContain("ResizeObserver")
      expect(railsBundle.code).not.toContain("getBoundingClientRect")
      expect(railsBundle.code).not.toContain("matchMedia")
      expect(railsBundle.code).not.toContain("use client")

      // Negative control for PE4: injecting edge-only client measurement increases bundle bytes
      const injectedEdgeJsBundle = await bundleFixture(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        export function measureRailClientSide(el: HTMLElement) {
          return el.getBoundingClientRect().width
        }
        export function App() {
          return (
            <>
              <Container rails><p>A</p></Container>
              <Container as="article" rails="start"><p>B</p></Container>
              <Container as="aside" rails="end"><p>C</p></Container>
            </>
          )
        }
      `)
      expect(injectedEdgeJsBundle.rawBytes).toBeGreaterThan(
        railsBundle.rawBytes,
      )
      expect(injectedEdgeJsBundle.code).toContain("getBoundingClientRect")

      // CM8: shared corner-marks CSS gzip level 9
      const cornerManifest = JSON.parse(
        fs.readFileSync(CORNER_MARKS_MANIFEST_PATH, "utf8"),
      ) as { css: Record<string, unknown> }
      const cornerSerializedCss = serializeManifestCssTree(cornerManifest.css)
      const sharedCornerCssGzip9 =
        await compileCssGzip9Bytes(cornerSerializedCss)
      expect(sharedCornerCssGzip9).toBeLessThanOrEqual(cornerMarkCeilings.CM8)

      const bloatedCss = `${cornerSerializedCss}\n${Array.from(
        { length: 40 },
        (_, i) =>
          `.container-corner-bloat-${i} { background-image: linear-gradient(${i}deg, #${(i + 10).toString(16)}2233, #4455${(i + 10).toString(16)}); transform: translate3d(${i}px, ${i * 2}px, ${i * 3}px); }`,
      ).join("\n")}`
      expect(await compileCssGzip9Bytes(bloatedCss)).toBeGreaterThan(
        cornerMarkCeilings.CM8,
      )

      // CM9: direct client import incremental JS delta <= 256 B gzip-9 with React external
      const containerWithoutCornersBundle = await buildProductionClientBundle(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        export function App() {
          return <Container rails><p>Article</p></Container>
        }
      `)
      const containerWithCornersBundle = await buildProductionClientBundle(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        export function App() {
          return <Container rails cornerMarks="crosshair"><p>Article</p></Container>
        }
      `)
      const containerCornerDeltaGzip9 =
        containerWithCornersBundle.gzip9Bytes -
        containerWithoutCornersBundle.gzip9Bytes
      expect(containerCornerDeltaGzip9).toBeLessThanOrEqual(256)

      // Negative control for CM9: extra client payload exceeds 256 B delta
      const bloatedClientBundle = await buildProductionClientBundle(`
        import { Container } from "@/components/ui/shadcn-extended/container"
        const EXTRA = ${JSON.stringify(
          Array.from(
            { length: 60 },
            (_, i) =>
              `container-corner-extra-payload-${i.toString(36)}-${(i * 997 + 13).toString(36)}-${(i * 1237).toString(16)}`,
          ),
        )}
        export function App() {
          return <Container rails cornerMarks="crosshair" data-extra={EXTRA.join("|")}><p>Article</p></Container>
        }
      `)
      expect(
        bloatedClientBundle.gzip9Bytes -
          containerWithoutCornersBundle.gzip9Bytes,
      ).toBeGreaterThan(256)

      // CM10: raw HTML delta per default corner decoration <= 96 B across all five finishes
      const baseHtml = renderToStaticMarkup(
        <Container>
          <p>Article</p>
        </Container>,
      )
      const baseBytes = Buffer.byteLength(baseHtml, "utf8")
      for (const finish of CORNER_MARKS_FINISHES) {
        const decoratedHtml = renderToStaticMarkup(
          <Container cornerMarks={finish}>
            <p>Article</p>
          </Container>,
        )
        const deltaBytes = Buffer.byteLength(decoratedHtml, "utf8") - baseBytes
        expect(
          deltaBytes,
          `Container raw HTML corner delta for ${finish}`,
        ).toBeGreaterThan(0)
        expect(
          deltaBytes,
          `Container raw HTML corner delta for ${finish}`,
        ).toBeLessThanOrEqual(96)
      }

      // Negative control for CM10: oversized injected markup exceeds 96 B delta
      const bloatedCornerDelta =
        Buffer.byteLength(
          `${baseHtml}<span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair" class="[--mark-color:var(--primary)] [--mark-size:16px]"></span>`,
          "utf8",
        ) - baseBytes
      expect(bloatedCornerDelta).toBeGreaterThan(96)
    },
  )

  it("keeps container.manifest.json CSS mirrored once in root and docs stylesheets and enforces corner-marks-only capability isolation (with negative controls)", () => {
    const manifest = JSON.parse(
      fs.readFileSync(CONTAINER_MANIFEST_PATH, "utf8"),
    ) as {
      readonly name: string
      readonly type: string
      readonly dependencies: readonly string[]
      readonly registryDependencies: readonly string[]
      readonly categories: readonly string[]
      readonly css?: Record<string, unknown>
    }
    const cornerManifest = JSON.parse(
      fs.readFileSync(CORNER_MARKS_MANIFEST_PATH, "utf8"),
    ) as { readonly css?: Record<string, unknown> }
    const indexCss = fs.readFileSync(
      path.join(ROOT_DIR, "src/index.css"),
      "utf8",
    )
    const docsCss = fs.readFileSync(
      path.join(ROOT_DIR, "apps/docs/src/app.css"),
      "utf8",
    )

    expect(manifest.name).toBe("container")
    expect(manifest.type).toBe("registry:ui")
    expect(manifest.dependencies).toEqual([])
    expect(manifest.registryDependencies).toEqual([
      "Jbmanllr/shadcn-extended/corner-marks",
    ])
    expect(manifest.categories).toEqual(["layout"])

    const selectors = collectManifestCssSelectors(manifest.css)
    expect(selectors).toEqual([
      ':where([data-slot="container"])',
      ':where([data-slot="container"][data-rails~="start"])::before',
      ':where([data-slot="container"][data-rails~="end"])::after',
      ':where([data-slot="container"] > [data-slot="corner-marks"])',
    ])

    expect(
      validateManifestCssMirrorSync(
        [{ relPath: CONTAINER_MANIFEST_REL, item: manifest }],
        indexCss,
        { indexCssPath: "src/index.css" },
      ),
    ).toEqual([])
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: CONTAINER_MANIFEST_REL, item: manifest }],
        docsCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ),
    ).toEqual([])

    const indexCounts = countCssSelectorOccurrences(indexCss, selectors)
    const docsCounts = countCssSelectorOccurrences(docsCss, selectors)
    for (const selector of selectors) {
      expect(indexCounts.get(normalizeCssFragment(selector))).toBe(1)
      expect(docsCounts.get(normalizeCssFragment(selector))).toBe(1)
    }

    // Verify expected CSS token defaults and @layer components wrapping
    const blocks = extractCssRuleBlocks(stripCssComments(indexCss))
    const containerBlock = blocks.find((block) =>
      splitTopLevelCssSelectors(block.prelude).some(
        (sel) => sel.replace(/\s+/g, " ").trim() === selectors[0],
      ),
    )
    expect(containerBlock?.atRules).toContain("@layer components")
    const containerDecls = parseCssDeclarationMap(
      containerBlock?.directDecls ?? "",
    )
    expect(containerDecls.get("max-inline-size")).toBe(
      "var(--layout-max-width, var(--container-7xl, 80rem))",
    )
    expect(containerDecls.get("margin-inline")).toBe("auto")

    const startRailBlock = blocks.find((block) =>
      splitTopLevelCssSelectors(block.prelude).some(
        (sel) => sel.replace(/\s+/g, " ").trim() === selectors[1],
      ),
    )
    const startRailDecls = parseCssDeclarationMap(
      startRailBlock?.directDecls ?? "",
    )
    expect(startRailDecls.get("border-inline-start-color")).toBe(
      "var(--rail-color, var(--border))",
    )
    expect(startRailDecls.get("border-inline-start-width")).toBe(
      "var(--rail-width, 1px)",
    )
    expect(startRailDecls.get("border-inline-start-style")).toBe(
      "var(--rail-style, solid)",
    )
    expect(startRailDecls.get("opacity")).toBe("var(--rail-opacity, 1)")
    expect(startRailDecls.get("visibility")).toBe(
      "var(--rail-inline-start-visibility, var(--rail-visibility, inherit))",
    )

    // Negative controls: missing selector, mutated declaration, and duplicate rule are caught
    const strippedDocsCss = docsCss.replace(selectors[0], ".unrelated-selector")
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: CONTAINER_MANIFEST_REL, item: manifest }],
        strippedDocsCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ).length,
    ).toBeGreaterThan(0)

    const mutatedDeclCss = docsCss.replace(
      "border-inline-start-color: var(--rail-color, var(--border));",
      "border-inline-start-color: red;",
    )
    expect(
      validateManifestCssMirrorSync(
        [{ relPath: CONTAINER_MANIFEST_REL, item: manifest }],
        mutatedDeclCss,
        { indexCssPath: "apps/docs/src/app.css" },
      ).length,
    ).toBeGreaterThan(0)

    const duplicatedCss = `${docsCss}\n${selectors[0]} { margin-inline: auto; }\n`
    expect(
      countCssSelectorOccurrences(duplicatedCss, [selectors[0]]).get(
        normalizeCssFragment(selectors[0]),
      ),
    ).toBe(2)

    // Manual CSS tree output (corner-marks + container) has single-copy rule uniqueness
    const manualCss = `${serializeManifestCssTree(cornerManifest.css)}\n${serializeManifestCssTree(manifest.css)}`
    const containerLayer = (
      manifest.css as Record<string, Record<string, Record<string, string>>>
    )["@layer components"]
    const manualRules = Object.entries(containerLayer ?? {}).map(
      ([selector, declarations]) => ({
        selector,
        declarations,
      }),
    )
    expect(
      validateInstalledConsumerCss(manualCss, {
        requiredCssRules: manualRules,
      }),
    ).toEqual([])
    expect(
      validateInstalledConsumerCss(`${manualCss}\n${manualCss}`, {
        requiredCssRules: manualRules,
      }).some((err) => err.includes("duplicate rule")),
    ).toBe(true)

    // Capability isolation: ONLY corner-marks in closure; zero section, grid, patterns, Sheet, or non-React npm deps
    expect(ALL_CAPABILITY_ISOLATION_RULES).toHaveProperty("container")
    const itemsByName = getAssembledRegistryMap()
    const graph = resolveTransitiveRegistryGraph(
      "container",
      itemsByName,
      ROOT_DIR,
    )
    expect(graph.found).toBe(true)
    expect([...graph.registryDependencies]).toEqual(["corner-marks"])
    expect(
      [...graph.transitiveDependencies].filter(
        (dep) => dep !== "react" && !dep.startsWith("@/"),
      ),
    ).toEqual([])
    expect(
      [...graph.transitiveDependencies].filter((dep) => dep.startsWith("@/")),
    ).toEqual(["@/components/ui/shadcn-extended/corner-marks"])

    for (const forbidden of [
      "patterns",
      "section",
      "grid",
      "grid-intersections",
      "sheet",
      "drawer",
      "adaptive",
      "by-input",
    ]) {
      const errors = validateCapabilityIsolation([
        {
          name: "container",
          type: "registry:ui",
          dependencies: [],
          registryDependencies: [
            "Jbmanllr/shadcn-extended/corner-marks",
            forbidden,
          ],
          files: [],
        },
      ])
      expect(
        errors.some(
          (err) => err.includes("container") && err.includes(forbidden),
        ),
        `Expected capability isolation failure when container depends on "${forbidden}"`,
      ).toBe(true)
    }
  })
})
