import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  createServerPlan,
  runServerE2e,
  runWithPortRetry,
} from "./e2e-runner.mjs"

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const DOCS_DIR = path.resolve(SCRIPT_DIR, "..")
export const CLIENT_INDEX_PATH = path.join(
  DOCS_DIR,
  "build",
  "client",
  "index.html",
)

async function main() {
  if (!fs.existsSync(CLIENT_INDEX_PATH)) {
    console.error(
      `[wrangler-e2e] Missing built static site at ${CLIENT_INDEX_PATH}. Run "pnpm build" first.`,
    )
    process.exitCode = 1
    return
  }

  process.exitCode = await runWithPortRetry(async () =>
    runServerE2e(
      await createServerPlan("wrangler", DOCS_DIR, process.argv.slice(2)),
    ),
  )
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
