import { createFromSource } from "fumadocs-core/search/server"

import { source } from "../lib/source"

const searchServer = createFromSource(source, {
  language: "english",
})

export async function loader() {
  return searchServer.staticGET()
}
