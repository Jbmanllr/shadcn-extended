import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"
import react from "@vitejs/plugin-react"
import { build } from "vite"
import { expect } from "vitest"

import { ROOT_DIR } from "../../../scripts/lib/registry-scan.mjs"
import { registryAliasPlugin } from "../../../scripts/lib/vite-aliases.mjs"
import { withTempDir } from "../registry-test-helpers"

export function gzip9Bytes(text: string): number {
  return gzipSync(text, { level: 9 }).byteLength
}

export function countCornerMarkElements(html: string): number {
  return (html.match(/data-slot="corner-marks"/g) ?? []).length
}

export function compileCssGzip9Bytes(css: string) {
  return withTempDir("layout-css-", async (dir) => {
    const input = path.join(dir, "entry.js")
    fs.writeFileSync(path.join(dir, "entry.css"), css)
    fs.writeFileSync(input, 'import "./entry.css"\nexport {}\n')
    const result = await build({
      configFile: false,
      logLevel: "silent",
      build: {
        write: false,
        cssMinify: true,
        minify: true,
        rolldownOptions: { input },
      },
    })
    const styles: string[] = []
    for (const bundle of Array.isArray(result) ? result : [result]) {
      if (!("output" in bundle)) continue
      for (const asset of bundle.output) {
        if (asset.type === "asset" && asset.fileName.endsWith(".css")) {
          styles.push(
            typeof asset.source === "string"
              ? asset.source
              : Buffer.from(asset.source).toString("utf8"),
          )
        }
      }
    }
    expect(styles.length).toBeGreaterThan(0)
    return gzip9Bytes(styles.join("\n"))
  })
}

// The GridMark comparison counts every emitted chunk with cn external.
// The direct imports measure just the strict entry, including cn.
async function buildLayout(
  source: string,
  target: "flight" | "direct" | "grid-marks",
) {
  return withTempDir("layout-build-", async (dir) => {
    const input = path.join(dir, "entry.tsx")
    fs.writeFileSync(input, source)
    const external = ["react", "react-dom", "react/jsx-runtime"]
    if (target !== "direct") external.push("cn")
    const result = await build({
      configFile: false,
      mode: "production",
      logLevel: "silent",
      oxc: { jsx: { development: false } },
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      plugins: [registryAliasPlugin(), react()],
      build: {
        write: false,
        minify: target !== "flight",
        target: "es2022",
        rolldownOptions: {
          input,
          external,
          // Each fixture exports its host. Dropping unused exports erases the measured component.
          preserveEntrySignatures: "strict",
          ...(target === "flight" ? { output: { format: "cjs" } } : {}),
        },
      },
    })
    const first = Array.isArray(result) ? result[0] : result
    if (!first || !("output" in first))
      throw new Error("Expected Vite/Rolldown build output")
    const chunks = first.output.filter((entry) => entry.type === "chunk")
    const entry = chunks.find((chunk) => chunk.isEntry)
    if (!entry) throw new Error("Expected entry chunk")
    return target === "grid-marks"
      ? chunks.map((chunk) => chunk.code).join("\n")
      : entry.code
  })
}

export async function clientGzip9Bytes(
  source: string,
  target: "direct" | "grid-marks" = "direct",
) {
  return gzip9Bytes(await buildLayout(source, target))
}

function isMeasurement(
  value: unknown,
): value is { readonly refs: number; readonly bytes: number } {
  return (
    typeof value === "object" &&
    value !== null &&
    "refs" in value &&
    typeof value.refs === "number" &&
    "bytes" in value &&
    typeof value.bytes === "number"
  )
}

export async function measureFlight(source: string, clientSource?: string) {
  const server = await buildLayout(source, "flight")
  const control = clientSource
    ? await buildLayout(clientSource, "flight")
    : server
  return withTempDir("layout-flight-", (dir) => {
    fs.writeFileSync(path.join(dir, "server.cjs"), server)
    fs.writeFileSync(path.join(dir, "control.cjs"), '"use client";\n' + control)
    const run = spawnSync(
      process.execPath,
      [
        "--conditions",
        "react-server",
        path.join(ROOT_DIR, "tests/setup/layout/flight.mjs"),
        dir,
      ],
      {
        cwd: ROOT_DIR,
        encoding: "utf8",
        // Resolve React and cn from this installation for the temporary CommonJS files.
        env: {
          ...process.env,
          NODE_ENV: "production",
          NODE_PATH: path.join(ROOT_DIR, "node_modules"),
        },
      },
    )
    expect(run.status, run.error?.message ?? run.stderr).toBe(0)
    const measurements: unknown = JSON.parse(run.stdout)
    if (!Array.isArray(measurements) || !measurements.every(isMeasurement))
      throw new Error("Invalid Flight measurements")
    return measurements
  })
}
