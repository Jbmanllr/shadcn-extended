import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  createServerPlan,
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

  process.exitCode = await runWithPortRetry(async () =>
    runServerE2e(
      await createServerPlan("dev", DOCS_DIR, process.argv.slice(2)),
    ),
  )
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
