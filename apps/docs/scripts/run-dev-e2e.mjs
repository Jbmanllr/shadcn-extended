import path from "node:path"
import { fileURLToPath } from "node:url"

import { findFreePort, runCommand, runServerE2e } from "./e2e-runner.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")

async function main() {
  const prepareExitCode = await runCommand(
    process.execPath,
    [path.join(SCRIPT_DIR, "prepare-registry.mjs")],
    {
      cwd: DOCS_DIR,
      env: process.env,
    },
  )
  if (prepareExitCode !== 0) {
    process.exitCode = prepareExitCode
    return
  }

  const port = await findFreePort("127.0.0.1")
  const baseUrl = `http://127.0.0.1:${port}`
  const reactRouterBin = path.join(
    DOCS_DIR,
    "node_modules",
    ".bin",
    "react-router",
  )

  process.exitCode = await runServerE2e({
    label: "react-router dev",
    logPrefix: "[dev-e2e]",
    docsDir: DOCS_DIR,
    bin: reactRouterBin,
    serverArgs: ["dev", "--host", "127.0.0.1", "--port", String(port)],
    baseUrl,
    env: {
      ...process.env,
      NO_COLOR: "1",
    },
    defaultSpec: "tests/browser/dev-smoke.spec.ts",
    extraArgs: process.argv.slice(2),
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
