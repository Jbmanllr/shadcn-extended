export const CLOUDFLARE_MAX_STATIC_REDIRECT_RULES = 2_000
export const CLOUDFLARE_MAX_DYNAMIC_REDIRECT_RULES = 100
export const CLOUDFLARE_MAX_REDIRECT_LINE_LENGTH = 1_000

export const VALID_REDIRECT_STATUS_CODES: ReadonlySet<number> = new Set([
  301, 302, 303, 307, 308,
])

export const PERMANENT_REDIRECT_STATUS_CODES: ReadonlySet<number> = new Set([
  301, 308,
])

const SPLAT_RE = /\*/g
const SPLAT_PLACEHOLDER_RE = /:splat(?!\w)/
const DYNAMIC_PLACEHOLDER_RE = /:[A-Za-z0-9_]+/
const HTTPS_URL_RE = /^https:\/\/([^/\s?#]+)(\/[^\s]*)?$/
const INDEX_HTML_LOOP_RE = /\/index(?:\.html)?$/
const DIGITS_ONLY_RE = /^\d+$/

export interface RedirectRule {
  readonly from: string
  readonly to: string
  readonly targetRoute: string | null
  readonly targetFragment: string | null
  readonly status: number
  readonly isDynamic: boolean
  readonly isExternal: boolean
  readonly lineNumber: number
}

export interface ParsedRedirectsResult {
  readonly rules: readonly RedirectRule[]
  readonly errors: readonly string[]
}

export interface ValidateRedirectsOptions {
  readonly anchorsByRoute?: Readonly<Record<string, readonly string[]>>
}

export interface ValidateRedirectsResult {
  readonly ok: boolean
  readonly rules: readonly RedirectRule[]
  readonly errors: readonly string[]
}

export type StaticRedirectChainResolution =
  | { readonly kind: "none" }
  | {
      readonly kind: "cycle"
      readonly chain: readonly string[]
    }
  | {
      readonly kind: "external"
      readonly targetUrl: string
      readonly chain: readonly RedirectRule[]
      readonly allPermanent: boolean
    }
  | {
      readonly kind: "resolved"
      readonly targetRoute: string
      readonly targetFragment: string | null
      readonly chain: readonly RedirectRule[]
      readonly allPermanent: boolean
    }

export function normalizeRoutePath(routePath: string): string {
  const trimmed = routePath.trim()
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`
  const collapsed = withLeadingSlash.replace(/\/{2,}/g, "/")
  if (collapsed.length > 1) {
    return collapsed.replace(/\/+$/, "") || "/"
  }
  return collapsed
}

function parseDestination(rawTo: string):
  | {
      readonly ok: true
      readonly to: string
      readonly targetRoute: string | null
      readonly targetFragment: string | null
      readonly isExternal: boolean
    }
  | { readonly ok: false; readonly reason: string } {
  const httpsMatch = HTTPS_URL_RE.exec(rawTo)
  if (httpsMatch) {
    try {
      const parsed = new URL(rawTo)
      return {
        ok: true,
        to:
          parsed.href.replace(/\/$/, "") === `https://${parsed.host}` &&
          !rawTo.endsWith("/")
            ? `https://${parsed.host}`
            : rawTo,
        targetRoute: null,
        targetFragment: null,
        isExternal: true,
      }
    } catch {
      return { ok: false, reason: `invalid HTTPS destination "${rawTo}"` }
    }
  }

  if (!rawTo.startsWith("/")) {
    return {
      ok: false,
      reason: `destination "${rawTo}" must be a relative path starting with "/" or an "https://" URL`,
    }
  }
  if (rawTo.startsWith("//")) {
    return {
      ok: false,
      reason: `destination "${rawTo}" must not be a protocol-relative URL starting with "//"`,
    }
  }

  const hashIndex = rawTo.indexOf("#")
  const beforeHash = hashIndex >= 0 ? rawTo.slice(0, hashIndex) : rawTo
  const rawFragment = hashIndex >= 0 ? rawTo.slice(hashIndex + 1) : null
  const queryIndex = beforeHash.indexOf("?")
  const rawPath = queryIndex >= 0 ? beforeHash.slice(0, queryIndex) : beforeHash

  if (rawPath.length === 0) {
    return {
      ok: false,
      reason: `destination "${rawTo}" has an empty path`,
    }
  }

  if (rawFragment !== null && rawFragment.length === 0) {
    return {
      ok: false,
      reason: `destination "${rawTo}" has an empty fragment "#"`,
    }
  }

  const normalizedPath = normalizeRoutePath(rawPath)
  const querySuffix = queryIndex >= 0 ? beforeHash.slice(queryIndex) : ""
  const hashSuffix = rawFragment !== null ? `#${rawFragment}` : ""

  return {
    ok: true,
    to: `${normalizedPath}${querySuffix}${hashSuffix}`,
    targetRoute: normalizedPath,
    targetFragment: rawFragment,
    isExternal: false,
  }
}

export function parseRedirectsFile(content: string): ParsedRedirectsResult {
  const lines = content.replaceAll("\r\n", "\n").split("\n")
  const rules: RedirectRule[] = []
  const errors: string[] = []
  const seenSources = new Set<string>()

  let staticRules = 0
  let dynamicRules = 0
  let canCreateStaticRule = true

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNumber = idx + 1
    const trimmed = (lines[idx] ?? "").trim()
    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue
    }

    if (trimmed.length > CLOUDFLARE_MAX_REDIRECT_LINE_LENGTH) {
      errors.push(
        `_redirects line ${lineNumber} exceeds Cloudflare max length (${CLOUDFLARE_MAX_REDIRECT_LINE_LENGTH} chars)`,
      )
      continue
    }

    const withoutComment = trimmed.replace(/\s+#.*$/, "").trim()
    const tokens = withoutComment.split(/\s+/)
    if (tokens.length < 2 || tokens.length > 3) {
      errors.push(
        `_redirects line ${lineNumber}: expected 2 or 3 whitespace-separated tokens (got ${tokens.length})`,
      )
      continue
    }

    const [rawFrom, rawTo, rawStatus = "302"] = tokens
    if (!rawFrom || !rawTo) {
      errors.push(
        `_redirects line ${lineNumber}: missing source or destination`,
      )
      continue
    }

    if (!rawFrom.startsWith("/")) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" must be a relative path starting with "/"`,
      )
      continue
    }
    if (rawFrom.startsWith("//")) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" must not be a protocol-relative path starting with "//"`,
      )
      continue
    }
    if (rawFrom.includes("?")) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" must not contain a query string`,
      )
      continue
    }
    if (rawFrom.includes("#")) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" must not contain a URL fragment`,
      )
      continue
    }

    const wildcardCount = (rawFrom.match(SPLAT_RE) ?? []).length
    if (wildcardCount > 1) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" contains multiple "*" wildcards (at most one is supported)`,
      )
      continue
    }
    if (wildcardCount > 0 && SPLAT_PLACEHOLDER_RE.test(rawFrom)) {
      errors.push(
        `_redirects line ${lineNumber}: source "${rawFrom}" cannot combine "*" wildcard with ":splat"`,
      )
      continue
    }

    const normalizedFrom = normalizeRoutePath(rawFrom)
    if (seenSources.has(normalizedFrom)) {
      errors.push(
        `_redirects line ${lineNumber}: duplicate redirect rule for "${normalizedFrom}"`,
      )
      continue
    }
    seenSources.add(normalizedFrom)

    const hasDynamicPattern =
      wildcardCount > 0 || DYNAMIC_PLACEHOLDER_RE.test(normalizedFrom)
    const countsAsDynamic = !canCreateStaticRule || hasDynamicPattern
    if (!countsAsDynamic) {
      staticRules += 1
      if (staticRules > CLOUDFLARE_MAX_STATIC_REDIRECT_RULES) {
        errors.push(
          `_redirects line ${lineNumber}: static rule count exceeds Cloudflare cap (${CLOUDFLARE_MAX_STATIC_REDIRECT_RULES})`,
        )
        continue
      }
    } else {
      canCreateStaticRule = false
      dynamicRules += 1
      if (dynamicRules > CLOUDFLARE_MAX_DYNAMIC_REDIRECT_RULES) {
        errors.push(
          `_redirects line ${lineNumber}: dynamic rule count exceeds Cloudflare cap (${CLOUDFLARE_MAX_DYNAMIC_REDIRECT_RULES})`,
        )
        continue
      }
    }

    const destination = parseDestination(rawTo)
    if (!destination.ok) {
      errors.push(`_redirects line ${lineNumber}: ${destination.reason}`)
      continue
    }

    if (!DIGITS_ONLY_RE.test(rawStatus)) {
      errors.push(
        `_redirects line ${lineNumber}: invalid redirect status code "${rawStatus}" (expected one of 301, 302, 303, 307, 308)`,
      )
      continue
    }
    const status = Number(rawStatus)
    if (!VALID_REDIRECT_STATUS_CODES.has(status)) {
      errors.push(
        `_redirects line ${lineNumber}: invalid redirect status code ${status} (expected one of 301, 302, 303, 307, 308)`,
      )
      continue
    }

    const rawToPath = destination.targetRoute ?? ""
    if (
      !destination.isExternal &&
      (rawFrom.endsWith("/*") || rawFrom.endsWith("/")) &&
      INDEX_HTML_LOOP_RE.test(rawToPath)
    ) {
      errors.push(
        `_redirects line ${lineNumber}: infinite loop detected redirecting "${rawFrom}" to "${rawTo}"`,
      )
      continue
    }

    if (
      !hasDynamicPattern &&
      !destination.isExternal &&
      destination.targetRoute === normalizedFrom
    ) {
      errors.push(
        `_redirects line ${lineNumber}: self-redirect detected for "${normalizedFrom}" -> "${destination.to}"`,
      )
      continue
    }

    rules.push({
      from: normalizedFrom,
      to: destination.to,
      targetRoute: destination.targetRoute,
      targetFragment: destination.targetFragment,
      status,
      isDynamic: hasDynamicPattern,
      isExternal: destination.isExternal,
      lineNumber,
    })
  }

  return { rules, errors }
}

export function buildStaticRedirectsMap(
  rules: readonly RedirectRule[],
): ReadonlyMap<string, RedirectRule> {
  const byFrom = new Map<string, RedirectRule>()
  for (const rule of rules) {
    if (!rule.isDynamic && !byFrom.has(rule.from)) {
      byFrom.set(rule.from, rule)
    }
  }
  return byFrom
}

export function resolveStaticRedirectChain(
  fromRoute: string,
  staticRulesByFrom: ReadonlyMap<string, RedirectRule>,
): StaticRedirectChainResolution {
  const start = normalizeRoutePath(fromRoute)
  const firstRule = staticRulesByFrom.get(start)
  if (!firstRule) {
    return { kind: "none" }
  }

  const visitedRoutes = new Set<string>([start])
  const visitedOrder: string[] = [start]
  const chain: RedirectRule[] = []
  let allPermanent = true
  let currentRule: RedirectRule | undefined = firstRule
  let inheritedFragment: string | null = null

  while (currentRule) {
    chain.push(currentRule)
    if (!PERMANENT_REDIRECT_STATUS_CODES.has(currentRule.status)) {
      allPermanent = false
    }
    if (currentRule.isExternal || currentRule.targetRoute === null) {
      return {
        kind: "external",
        targetUrl: currentRule.to,
        chain,
        allPermanent,
      }
    }

    if (currentRule.targetFragment !== null) {
      inheritedFragment = currentRule.targetFragment
    }

    const nextRoute = currentRule.targetRoute
    if (visitedRoutes.has(nextRoute)) {
      return {
        kind: "cycle",
        chain: [...visitedOrder, nextRoute],
      }
    }

    visitedRoutes.add(nextRoute)
    visitedOrder.push(nextRoute)

    const nextRule = staticRulesByFrom.get(nextRoute)
    if (!nextRule) {
      return {
        kind: "resolved",
        targetRoute: nextRoute,
        targetFragment: inheritedFragment,
        chain,
        allPermanent,
      }
    }
    currentRule = nextRule
  }

  return { kind: "none" }
}

export function validateRedirects(
  input: string | ParsedRedirectsResult,
  publishedRoutes: Iterable<string>,
  options: ValidateRedirectsOptions = {},
): ValidateRedirectsResult {
  const parsed = typeof input === "string" ? parseRedirectsFile(input) : input
  const errors = [...parsed.errors]
  const publishedSet = new Set<string>()
  for (const route of publishedRoutes) {
    publishedSet.add(normalizeRoutePath(route))
  }

  const staticRulesByFrom = buildStaticRedirectsMap(parsed.rules)
  const reportedCycleKeys = new Set<string>()

  for (const rule of parsed.rules) {
    if (rule.isDynamic) {
      continue
    }

    if (publishedSet.has(rule.from)) {
      errors.push(
        `_redirects line ${rule.lineNumber}: static redirect from "${rule.from}" is shadowed by a live published route`,
      )
    }

    const resolution = resolveStaticRedirectChain(rule.from, staticRulesByFrom)
    if (resolution.kind === "cycle") {
      const cycleKey = [...new Set(resolution.chain)].sort().join("->")
      if (!reportedCycleKeys.has(cycleKey)) {
        reportedCycleKeys.add(cycleKey)
        errors.push(
          `_redirects redirect loop detected: ${resolution.chain.join(" -> ")}`,
        )
      }
      continue
    }

    if (resolution.kind === "resolved") {
      if (!publishedSet.has(resolution.targetRoute)) {
        errors.push(
          `_redirects line ${rule.lineNumber}: redirect "${rule.from}" resolves to non-existent route "${resolution.targetRoute}"`,
        )
        continue
      }

      if (
        resolution.targetFragment !== null &&
        options.anchorsByRoute !== undefined
      ) {
        const targetAnchors = options.anchorsByRoute[resolution.targetRoute]
        if (
          !targetAnchors ||
          !targetAnchors.includes(resolution.targetFragment)
        ) {
          errors.push(
            `_redirects line ${rule.lineNumber}: redirect "${rule.from}" targets missing anchor "${resolution.targetRoute}#${resolution.targetFragment}"`,
          )
        }
      }
    }
  }

  return {
    ok: errors.length === 0,
    rules: parsed.rules,
    errors,
  }
}
