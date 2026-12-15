export function formatFencedCodeBlock(code: string, lang: string): string {
  const trimmed = code.replace(/\s+$/, "")
  let fence = "```"
  while (trimmed.includes(fence)) {
    fence += "`"
  }
  return `${fence}${lang}\n${trimmed}\n${fence}`
}
