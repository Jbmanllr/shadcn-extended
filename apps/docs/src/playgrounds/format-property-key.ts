const JS_IDENTIFIER_KEY_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/

export function formatPropertyKey(key: string): string {
  return JS_IDENTIFIER_KEY_PATTERN.test(key) ? key : JSON.stringify(key)
}
