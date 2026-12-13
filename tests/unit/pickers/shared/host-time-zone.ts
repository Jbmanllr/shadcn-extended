import { execFile } from "node:child_process"
import { promisify } from "node:util"

import { ROOT_DIR } from "../../../../scripts/lib/registry-scan.mjs"

const execFileAsync = promisify(execFile)

/**
 * Runs dynamic `process.env.TZ` mutation checks inside an isolated Node child
 * process so mutating process-wide `TZ` never races with sibling Vitest worker
 * threads sharing this process (`pool: "threads"`, `isolate: false`).
 */
export async function runIsolatedHostTzProbe<T>(body: string): Promise<T> {
  const script = `
import {
  getDstFoldsForDay,
  getDstGapsForDay,
  getHostTimeZoneCacheKey,
  getWallDateTimeParts,
  resolveWallDateTime,
} from "@shadcn-extended/time/dst";

const result = (() => {
${body}
})();
process.stdout.write(JSON.stringify(result));
`
  const { stdout } = await execFileAsync(
    process.execPath,
    ["--input-type=module", "-e", script],
    { cwd: ROOT_DIR },
  )
  return JSON.parse(stdout) as T
}
