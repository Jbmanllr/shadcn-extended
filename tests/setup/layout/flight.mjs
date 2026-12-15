import { createRequire } from "node:module"
import path from "node:path"
import process from "node:process"
import { buffer } from "node:stream/consumers"
import { pathToFileURL } from "node:url"

const require = createRequire(import.meta.url)
require("react-server-dom-webpack/node-register")()
const { renderToReadableStream } = require("react-server-dom-webpack/server")
const { createTrees } = require(path.join(process.argv[2], "server.cjs"))
const controlPath = require.resolve(path.join(process.argv[2], "control.cjs"))
const controlUrl = pathToFileURL(controlPath).href
const { trees, control, manifest, controlId } = createTrees(
  require(controlPath),
  controlUrl,
)

async function measure(tree, clientManifest = {}) {
  const errors = []
  const bytes = await buffer(
    renderToReadableStream(tree, clientManifest, {
      onError(error) {
        errors.push(String(error))
      },
    }),
  )
  if (errors.length) throw new Error(errors.join("; "))
  const refs = [...bytes.toString("utf8").matchAll(/^[\da-f]+:I(.+)$/gm)].length
  return { refs, bytes: bytes.length }
}

const measurements = []
for (const tree of trees) measurements.push(await measure(tree))
measurements.push(
  await measure(
    control,
    manifest ?? {
      [controlUrl]: { id: controlId, chunks: ["1", `${controlId}.js`] },
    },
  ),
)
process.stdout.write(JSON.stringify(measurements))
