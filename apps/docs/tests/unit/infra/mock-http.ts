import { EventEmitter } from "node:events"
import type { IncomingMessage, ServerResponse } from "node:http"

export function createMockHttp(url: string, method = "GET") {
  const req = new EventEmitter() as IncomingMessage
  req.url = url
  req.method = method
  req.headers = {}

  const headers = new Map<string, string>()
  let body: Buffer | undefined
  let ended = false
  const res = new EventEmitter() as ServerResponse
  res.statusCode = 200
  res.setHeader = ((
    name: string,
    value: string | number | readonly string[],
  ) => {
    headers.set(
      name.toLowerCase(),
      Array.isArray(value) ? value.join(",") : String(value),
    )
    return res
  }) as ServerResponse["setHeader"]
  res.end = ((chunk?: unknown) => {
    ended = true
    if (typeof chunk === "string") {
      body = Buffer.from(chunk, "utf8")
    } else if (Buffer.isBuffer(chunk)) {
      body = chunk
    }
    return res
  }) as ServerResponse["end"]

  return {
    req,
    res,
    getResult: () => ({
      statusCode: res.statusCode,
      headers,
      body,
      ended,
    }),
  }
}
