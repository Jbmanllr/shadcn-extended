import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import {
  findDistinctFreePorts,
  resolvePackageBinEntry,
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

  const wranglerEntry = resolvePackageBinEntry("wrangler", "wrangler", DOCS_DIR)

  process.exitCode = await runWithPortRetry(async () => {
    const [port, inspectorPort] = await findDistinctFreePorts(2, "127.0.0.1")
    const baseUrl = `http://127.0.0.1:${port}`

    return runServerE2e({
      label: "wrangler dev",
      logPrefix: "[wrangler-e2e]",
      docsDir: DOCS_DIR,
      bin: process.execPath,
      serverArgs: [
        wranglerEntry,
        "dev",
        "--local",
        "--ip",
        "127.0.0.1",
        "--port",
        String(port),
        "--inspector-port",
        String(inspectorPort),
        "--show-interactive-dev-session=false",
        "--log-level",
        "error",
      ],
      baseUrl,
      env: {
        ...process.env,
        WRANGLER_SEND_METRICS: "false",
        NO_COLOR: "1",
      },
      defaultSpec: "tests/browser/site-e2e.spec.ts",
      extraArgs: process.argv.slice(2),
      readyTimeoutMs: 30_000,
    })
  })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
