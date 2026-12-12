import { createHash } from "node:crypto"
import { appendFileSync, globSync } from "node:fs"
import type { Reporter, TestModule } from "vitest/node"

import { installedHosts } from "../../scripts/quality/hosts.ts"

interface Case {
  file: string
  name: string
}

export function verifyOverflowCases(
  required: ReadonlyMap<string, string>,
  collected: Case[],
  executed: (Case & { state: string; counters?: string[] })[],
  operations = new Map<string, string[]>(),
) {
  for (const [file, prefix] of required) {
    if (
      !collected.some(
        (test) => test.file === file && test.name.startsWith(prefix),
      )
    ) {
      throw new Error(`${file} missing from collection: ${prefix}`)
    }
  }
  const key = ({ file, name }: Case) => `${file} > ${name}`
  const passed = executed.filter((test) => test.state === "passed").map(key)
  const ids = collected.map(key).sort()
  for (const id of ids) {
    const index = passed.indexOf(id)
    if (index < 0) throw new Error(`${id} did not pass`)
    passed.splice(index, 1)
  }
  for (const [file, expected] of operations) {
    const observed = new Set(
      executed
        .filter((test) => test.file === file && test.state === "passed")
        .flatMap((test) => test.counters ?? []),
    )
    const missing = expected.filter((operation) => !observed.has(operation))
    if (missing.length)
      throw new Error(`${file} missing measurements: ${missing.join(", ")}`)
  }
  return ids
}

function requiredCases(unit: boolean) {
  const dir = unit ? "tests/unit" : "tests/components"
  const files = globSync(`${dir}/**/*overflow-measurement*.test.{ts,tsx}`)
  const required = new Map(files.map((file) => [file, ""]))
  if (unit)
    required.set(
      "tests/unit/quality/overflow-measurement.test.ts",
      "detects an extra operation",
    )
  else
    required.set(
      "tests/components/navigation/controlled-overflow-measurement.test.tsx",
      "controlled overflow measurement",
    )
  const operations = new Map<string, string[]>()
  function requireCounters(file: string, name: string) {
    required.set(file, name + " overflow measurement")
    operations.set(
      file,
      unit
        ? [
            "OV5 parses",
            "OV5 compilations",
            "OV6 subscriptions",
            "OV6 listeners",
          ]
        : [
            "OV1 observers",
            "OV1 remaining",
            "OV2 boxes",
            "OV3 styles",
            "OV4 geometry",
            "OV4 style",
          ],
    )
  }
  requireCounters(
    `${dir}/navigation/overflow-measurement.test.${unit ? "ts" : "tsx"}`,
    "Core",
  )
  for (const [slug, name] of installedHosts()) {
    const path = `${dir}/navigation/${slug}-overflow-measurement.test.`
    requireCounters(
      files.find((file) => file.startsWith(path)) ?? path + "tsx",
      name,
    )
  }
  return { required, operations }
}

// Apply the full inventory to gate and focused register commands. Leave individual-file runs alone.
export function overflowReporter(): Reporter {
  const [command, flag, project, ...filters] = process.argv.slice(2)
  if (
    command !== "run" ||
    flag !== "--project" ||
    filters.some((filter) => filter !== "overflow-measurement")
  )
    return {}
  const engine =
    project === "unit" ? "unit" : project === "browser" ? "chromium" : "webkit"
  const { required, operations } = requiredCases(engine === "unit")
  const collected: Case[] = []
  function cases(module: TestModule) {
    const file = module.relativeModuleId
    if (!required.has(file)) return []
    if (engine !== "unit" && module.project.config.browser.name !== engine)
      throw new Error(`Expected ${engine} for ${file}`)
    return Array.from(module.children.allTests(), (test) => ({
      file,
      name: test.fullName,
      state: test.result().state,
      counters: (test.meta() as { overflow?: string[] }).overflow,
    }))
  }
  return {
    onTestModuleCollected(module) {
      collected.push(...cases(module))
    },
    onTestRunEnd(modules, _errors, reason) {
      if (reason !== "passed") {
        process.exitCode = 1
        return
      }
      const ids = verifyOverflowCases(
        required,
        collected,
        modules.flatMap(cases),
        operations,
      )
      for (const id of ids)
        console.info(`[${engine}] collected and passed ${id}`)
      if (process.env.GITHUB_OUTPUT) {
        const digest = createHash("sha256")
          .update(JSON.stringify(ids))
          .digest("hex")
        appendFileSync(process.env.GITHUB_OUTPUT, `${engine}=${digest}\n`)
      }
    },
  }
}
