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

import {
  formatInspectionError,
  inspectFloor,
  listGitFiles,
  runGit,
} from "./floor.ts"
import { enforcedLimits } from "./limits.ts"
import {
  hasPromotedEnforcedRow,
  installedRegisterHosts,
  pathsAdr,
  registerPath,
  registerProblems,
} from "./register.ts"

async function baseProblems(base: string): Promise<string[]> {
  const sources = listGitFiles(
    "ls-tree",
    "--name-only",
    "-r",
    "-z",
    base,
    "--",
    "scripts/quality",
  )
  if (!sources.includes("scripts/quality/floor.ts")) return []
  // The trusted revision predates changes to the candidate's own checks.
  const scratch = resolve(import.meta.dirname, "../../.scratch")
  mkdirSync(scratch, { recursive: true })
  const temp = mkdtempSync(resolve(scratch, "base-guard-"))
  try {
    for (const file of sources) {
      const path = resolve(temp, file)
      mkdirSync(resolve(path, ".."), { recursive: true })
      writeFileSync(path, runGit("show", `${base}:${file}`))
    }
    const guard: unknown = await import(
      pathToFileURL(resolve(temp, "scripts/quality/floor.ts")).href
    )
    if (
      typeof guard !== "object" ||
      guard === null ||
      !("inspectFloor" in guard) ||
      typeof guard.inspectFloor !== "function"
    ) {
      throw new Error("Base guard is missing inspectFloor")
    }
    const issues: unknown = guard.inspectFloor(base)
    if (!Array.isArray(issues)) {
      throw new Error("Base guard returned an invalid issue list")
    }
    return issues.map((issue) => {
      if (typeof issue !== "string") {
        throw new Error("Base guard returned an invalid issue list")
      }
      return issue
    })
  } finally {
    rmSync(temp, { recursive: true, force: true })
  }
}

function readPackageScripts(file: string): Record<string, string> {
  const parsed: unknown = JSON.parse(readFileSync(file, "utf8"))
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("scripts" in parsed) ||
    typeof parsed.scripts !== "object" ||
    parsed.scripts === null
  ) {
    return {}
  }
  const scripts: Record<string, string> = {}
  for (const [key, value] of Object.entries(parsed.scripts)) {
    if (typeof value === "string") scripts[key] = value
  }
  return scripts
}

async function check() {
  const target = process.argv[2] ?? process.env.QUALITY_BASE ?? "origin/main"
  const commit = runGit(
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${target}^{commit}`,
  ).trim()
  const base = runGit("merge-base", commit, "HEAD").trim()
  const previous = await baseProblems(base)
  if (previous.length) return previous
  const register = readFileSync(registerPath, "utf8")
  if (process.env.GITHUB_OUTPUT) {
    const promotion = hasPromotedEnforcedRow(
      runGit("show", `${base}:${registerPath}`),
      register,
    )
    appendFileSync(process.env.GITHUB_OUTPUT, `promotion=${promotion}\n`)
  }
  return [
    ...inspectFloor(base),
    ...registerProblems({
      register,
      adr: readFileSync(pathsAdr, "utf8"),
      root: readPackageScripts("package.json"),
      docs: readPackageScripts("apps/docs/package.json"),
      limits: enforcedLimits,
      hosts: installedRegisterHosts(),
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
} catch (error) {
  console.error(
    "Quality inspection failed. Verify the base revision, repository and register inputs.",
  )
  console.error(formatInspectionError(error))
  process.exitCode = 2
}
