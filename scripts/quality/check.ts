import { execFileSync } from "node:child_process"
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { overflowLimits } from "./limits.ts"
import { inspectFloor } from "./floor.ts"
import { installedHosts, installedLayoutHosts } from "./hosts.ts"
import { counters, ceilings, pathsAdr, registerProblems } from "./register.ts"

function git(...args: string[]) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  })
}

async function baseProblems(base: string) {
  const sources = git(
    "ls-tree",
    "--name-only",
    "-r",
    "-z",
    base,
    "--",
    "scripts/quality",
  )
    .split("\0")
    .filter(Boolean)
  if (!sources.includes("scripts/quality/floor.ts")) return []
  // The trusted revision predates changes to the candidate's own checks.
  const scratch = resolve(import.meta.dirname, "../../.scratch")
  mkdirSync(scratch, { recursive: true })
  const temp = mkdtempSync(resolve(scratch, "base-guard-"))
  try {
    for (const file of sources) {
      const path = resolve(temp, file)
      mkdirSync(resolve(path, ".."), { recursive: true })
      writeFileSync(path, git("show", base + ":" + file))
    }
    const guard = await import(
      pathToFileURL(resolve(temp, "scripts/quality/floor.ts")).href
    )
    return guard.inspectFloor(base) as string[]
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

async function check() {
  const target = process.argv[2] ?? process.env.QUALITY_BASE ?? "origin/main"
  const commit = git(
    "rev-parse",
    "--verify",
    "--end-of-options",
    target + "^{commit}",
  ).trim()
  const base = git("merge-base", commit, "HEAD").trim()
  const previous = await baseProblems(base)
  if (previous.length) return previous
  const read = (file: string) => readFileSync(file, "utf8")
  const register = read("docs/testing.md")
  if (process.env.GITHUB_OUTPUT) {
    const enforced = (text: string) =>
      counters(text)
        .filter((row) => row.enforced && ceilings.has(row.id))
        .map((row) => row.id)
    const previousRows = enforced(git("show", base + ":docs/testing.md"))
    const promotion = enforced(register).some(
      (id) => !previousRows.includes(id),
    )
    appendFileSync(process.env.GITHUB_OUTPUT, `promotion=${promotion}\n`)
  }
  return [
    ...inspectFloor(base),
    ...registerProblems({
      register,
      adr: read(pathsAdr),
      root: JSON.parse(read("package.json")).scripts,
      docs: JSON.parse(read("apps/docs/package.json")).scripts,
      limits: overflowLimits,
      hosts: new Map([...installedHosts(), ...installedLayoutHosts()]),
    }),
  ]
}

try {
  const issues = await check()
  if (issues.length) {
    console.error(issues.join("\n"))
    process.exitCode = 1
  } else {
    console.info("Quality floor and register passed")
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, "quality=passed\n")
  }
} catch {
  console.error(
    "Quality inspection failed. Verify the base revision, repository and register inputs.",
  )
  process.exitCode = 2
}
