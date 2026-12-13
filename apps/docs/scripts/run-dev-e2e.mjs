import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  findDistinctFreePorts,
  resolvePackageBinEntry,
  runCommand,
  runServerE2e,
  runWithPortRetry,
} from "./e2e-runner.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")

async function main() {
  const prepareExitCode = await runCommand(
    process.execPath,
    [path.join(SCRIPT_DIR, "prepare-registry.mjs")],
    {
      cwd: DOCS_DIR,
      env: process.env,
      handleSignals: true,
    },
  )
  if (prepareExitCode !== 0) {
    process.exitCode = prepareExitCode
    return
  }

  const reactRouterEntry = resolvePackageBinEntry(
    "@react-router/dev",
    "react-router",
    DOCS_DIR,
  )

  process.exitCode = await runWithPortRetry(async () => {
    const [port] = await findDistinctFreePorts(1, "127.0.0.1")
    const baseUrl = `http://127.0.0.1:${port}`

    return runServerE2e({
      label: "react-router dev",
      logPrefix: "[dev-e2e]",
      docsDir: DOCS_DIR,
      bin: process.execPath,
      serverArgs: [
        reactRouterEntry,
        "dev",
        "--force",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      baseUrl,
      env: {
        ...process.env,
        NO_COLOR: "1",
      },
      defaultSpec: "tests/browser/dev-smoke.spec.ts",
      extraArgs: process.argv.slice(2),
    })
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
