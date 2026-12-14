import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import ts from "typescript"
import { ceilings, counters, pathsAdrs, table } from "./register.ts"

function git(...args: string[]) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  })
}
function files(...args: string[]) {
  return git(...args)
    .split("\0")
    .filter(Boolean)
}

type Change = { path: string; before: string; after: string }

function changes(base: string) {
  const prior = new Set(files("ls-tree", "-r", "--name-only", "-z", base))
  const staged = new Set(
    files("diff", "--cached", "--name-only", "--no-renames", "-z", base),
  )
  const unstaged = new Set(files("diff", "--name-only", "--no-renames", "-z"))
  const index = new Set(files("ls-files", "-z"))
  const untracked = files("ls-files", "--others", "--exclude-standard", "-z")
  const result: Change[] = []
  for (const path of new Set([...staged, ...unstaged, ...untracked])) {
    const before = prior.has(path) ? git("show", base + ":" + path) : ""
    const after =
      existsSync(path) && lstatSync(path).isFile()
        ? readFileSync(path, "utf8")
        : ""
    if (staged.has(path) && unstaged.has(path) && index.has(path)) {
      result.push({ path, before, after: git("show", ":" + path) })
    }
    if (after !== before) result.push({ path, before, after })
  }
  return result
}

const secret =
  /(?:gh[pousr]_[\w]{30,}|github_pat_\w{40,}|AKIA[A-Z\d]{16}|sk-(?:live-|proj-)?[\w-]{20,}|-----BEGIN (?:\w+ )?PRIVATE KEY-----|\b[\w-]*(?:password|secret|token|api[_-]?key)\b["']?\s*[:=]\s*["']?[\w+/.-]{12,})/i
const suppression =
  /(?:\/\/|\/\*+|<!--|#)\s*(?:@ts-(?:expect-error|ignore|nocheck)|eslint-disable|prettier-ignore|(?:c8|v8|istanbul) ignore|biome-ignore|stylelint-disable|@vite-ignore)/
const allowedClass =
  /\/\/ eslint-disable-next-line shadcn\/require-static-classes -- (?=.*Base UI)(?=.*function)(?=.*className).+/
// Inspect only this Git snapshot. Resolving imports would mix working-tree
// declarations into the comparison with the index or the base revision.
function localValues(source: ts.SourceFile) {
  let checker: ts.TypeChecker | undefined
  function resolve(
    value: ts.Expression | undefined,
  ): ts.Expression | undefined {
    if (!value) return undefined
    if (
      ts.isAsExpression(value) ||
      ts.isSatisfiesExpression(value) ||
      ts.isParenthesizedExpression(value)
    )
      return resolve(value.expression)
    if (!ts.isIdentifier(value)) return value
    if (!checker) {
      const options = { noResolve: true, noLib: true, types: [], allowJs: true }
      checker = ts
        .createProgram([source.fileName], options, {
          ...ts.createCompilerHost(options),
          getSourceFile: () => source,
        })
        .getTypeChecker()
    }
    const decl = checker.getSymbolAtLocation(value)?.valueDeclaration
    if (
      decl &&
      ts.isVariableDeclaration(decl) &&
      decl.parent.flags & ts.NodeFlags.Const
    )
      return decl.initializer
    return value
  }
  return resolve
}

function functionClassName(
  node: ts.Node,
  resolve: ReturnType<typeof localValues>,
) {
  if (ts.isCallExpression(node))
    return node.expression.getText() === "className"
  if (ts.isVariableDeclaration(node) && /class/i.test(node.name.getText())) {
    return (
      node.initializer &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer))
    )
  }
  if (!ts.isJsxAttribute(node) || node.name.getText() !== "className")
    return false
  const value = node.initializer
  if (!value || !ts.isJsxExpression(value) || !value.expression) return false
  const fn = resolve(value.expression)
  if (!fn) return false
  return (
    ts.isArrowFunction(fn) ||
    ts.isFunctionExpression(fn) ||
    (ts.isCallExpression(fn) &&
      fn.expression.getText() === "mergePickerStateClassName")
  )
}

function casesFor(
  call: ts.CallExpression,
  title: string,
  resolve: ReturnType<typeof localValues>,
) {
  const factory = call.expression
  if (
    ts.isCallExpression(factory) &&
    /\.each$/.test(factory.expression.getText())
  ) {
    let rows = resolve(factory.arguments[0])
    while (
      rows &&
      (ts.isAsExpression(rows) ||
        ts.isSatisfiesExpression(rows) ||
        ts.isParenthesizedExpression(rows))
    )
      rows = rows.expression
    if (rows && ts.isArrayLiteralExpression(rows))
      return rows.elements.map((row) => title + " " + row.getText())
  }
  return [title]
}

function scan(path: string, text: string) {
  const problems = new Map<string, number[]>()
  function record(rule: string, index: number, content: string) {
    const key = rule + "\n" + content
    const lines = problems.get(key) ?? []
    lines.push(index + 1)
    problems.set(key, lines)
  }
  const lines = text.split("\n")
  const code = /\.[cm]?[jt]sx?$/.test(path)
  const testFile = /\.(?:test|spec)\.[cm]?[jt]sx?$/.test(path)
  const checkCoverage = testFile || /^(?:apps\/docs\/)?tests\//.test(path)
  const functionClasses = new Set<number>()
  function comment(text: string, line: number) {
    if (!suppression.test(text)) return
    const negative =
      testFile && /^(?:\/\/|\/\*)\s*@ts-expect-error[: ]+\w+\s+\w+/.test(text)
    const className = allowedClass.test(text) && functionClasses.has(line + 1)
    if (!negative && !className) record("suppression", line, text)
  }
  lines.forEach((line, i) => {
    if (secret.test(line)) record("secret", i, line)
    if (!code) comment(line, i)
  })
  const tests: string[] = []
  const assertions: string[] = []
  if (code) {
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
    const comments = new Map<number, number>()
    const resolve = localValues(source)
    const checkClasses = allowedClass.test(text)
    const line = (position: number) =>
      source.getLineAndCharacterOfPosition(position).line
    function visit(node: ts.Node, scope = "") {
      for (const range of [
        ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
        ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
        ...(ts.getTrailingCommentRanges(text, node.end) ?? []),
      ]) {
        comments.set(range.pos, range.end)
      }
      if (checkClasses && functionClassName(node, resolve))
        functionClasses.add(line(node.getStart()))
      if (
        ts.isBlock(node) &&
        node.statements.length === 0 &&
        /\b(?:TODO|FIXME|stub|unimplemented)\b/i.test(node.getText())
      )
        record("unfinished stub", line(node.getStart()), node.getText())
      if (ts.isCatchClause(node) && node.block.statements.length === 0)
        record("empty catch", line(node.getStart()), node.getText())
      if (
        (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
        /^(?:new\s+)?(?:Error|TypeError)\(\s*["'`](?:todo|fixme|(?:method )?not (?:yet )?implemented|unimplemented|stub)\b/i.test(
          node.getText(),
        )
      )
        record("unfinished stub", line(node.getStart()), node.getText())
      if (
        checkCoverage &&
        ts.isIfStatement(node) &&
        node.expression.kind === ts.SyntaxKind.FalseKeyword
      ) {
        scope += " > if (false)"
      }
      if (checkCoverage && ts.isCallExpression(node)) {
        const call = node.expression.getText()
        if (/^(?:it|test|describe|suite)(?:\.|$)/.test(call)) {
          if (/\.(?:skip|skipIf|runIf|todo|only|fails|fixme)\b/.test(call))
            record("skip or focus", line(node.getStart()), call)
          const title = node.arguments[0]
          if (title && ts.isStringLiteralLike(title)) {
            scope += " > " + title.text
            tests.push(...casesFor(node, scope, resolve))
          }
        } else if (/\.skip$/.test(call)) {
          record("skip or focus", line(node.getStart()), call)
        }
        if (
          /^(?:expect(?:\.|\()|assert(?:\.|$))/.test(call) &&
          !ts.isPropertyAccessExpression(node.parent)
        ) {
          assertions.push(scope + " " + node.getText().replace(/\s+/g, " "))
        }
      }
      ts.forEachChild(node, (child) => visit(child, scope))
    }
    visit(source)
    for (const [pos, end] of comments) comment(text.slice(pos, end), line(pos))
  }
  return { problems, tests, assertions }
}

function missing(previous: string[], current: string[]) {
  const available = [...current]
  return previous.some((value) => {
    const index = available.indexOf(value)
    if (index < 0) return true
    available.splice(index, 1)
    return false
  })
}

function renamedDocsTypecheck(
  manifest: Change | undefined,
  before: string,
  after: string,
) {
  if (!manifest?.before || !manifest.after) return false
  const previous = JSON.parse(manifest.before)
  const current = JSON.parse(manifest.after)
  const matches = (name: string, command: string) =>
    /^@[a-z0-9][a-z0-9-]*\/docs$/.test(name) &&
    command === `\`pnpm --filter ${name} typecheck\``
  return (
    matches(previous.name, before) &&
    matches(current.name, after) &&
    Boolean(previous.scripts?.typecheck) &&
    previous.scripts.typecheck === current.scripts?.typecheck
  )
}

function registerChanges(
  { before, after }: Change,
  reasons: Map<string, string>,
  docsManifest: Change | undefined,
) {
  const issues = []
  for (const entry of table(after, "### Exceptions")) {
    if (
      !table(before, "### Exceptions").some(
        (row) => row.join("|") === entry.join("|"),
      )
    )
      issues.push("new or extended exception")
    if (!(Date.parse(entry[5]) > Date.now())) issues.push("expired exception")
  }
  const next = counters(after)
  for (const row of next) {
    if (row.value > (ceilings.get(row.id) ?? 0))
      issues.push(row.id + " above ADR ceiling")
  }
  for (const prior of counters(before)) {
    const row = next.find((row) => row.id === prior.id)
    if (
      !row ||
      (prior.enforced && !row.enforced) ||
      (prior.zeroBound && prior.zeroBound !== row.zeroBound) ||
      (prior.commands &&
        prior.commands !== row.commands &&
        !(
          prior.id === "Docs" &&
          renamedDocsTypecheck(docsManifest, prior.commands, row.commands)
        )) ||
      (prior.tier && prior.tier !== row.tier)
    )
      issues.push(prior.id + " removed or weakened check")
    else if (row.value > prior.value && !reasons.has(row.id))
      issues.push(prior.id + " increase needs Quality-change")
  }
  return issues
}

const checks =
  /^(?:(?:apps\/docs\/)?(?:scripts\/|tests\/setup\/|(?:eslint|vitest|playwright)\.config\.|tsconfig\.json|\.deslop-please)|\.github\/workflows\/|\.githooks\/)/
export function inspectFloor(base: string) {
  const errors = new Set<string>()
  const reasons = new Map<string, string>()
  const trailers = git(
    "log",
    "--reverse",
    "--format=%(trailers:key=Quality-change)",
    base + "..HEAD",
  )
  for (const trailer of trailers.split("\n")) {
    const match = /^Quality-change: (\S+?): (\S.*)$/.exec(trailer)
    if (match) reasons.set(match[1], match[2])
  }
  const diff = changes(base).map((change) => ({
    ...change,
    old: scan(change.path, change.before),
    next: scan(change.path, change.after),
  }))
  for (const { path, before, after, old, next } of diff) {
    for (const [key, lines] of next.problems) {
      const [rule] = key.split("\n")
      for (const line of lines.slice(old.problems.get(key)?.length ?? 0))
        errors.add(`${path}:${line} ${rule}`)
    }
    const reason = reasons.get(path)
    if (path === "docs/testing.md") {
      for (const [heading, label] of [
        ["### Floor", "floor"],
        ["### Changing and checking limits", "limit policy"],
      ]) {
        const section = (doc: string) =>
          doc
            .split(heading + "\n")[1]
            ?.split(/^##+ /m)[0]
            .trim()
        if (section(before) && !section(after))
          errors.add(path + " removed " + label)
        else if (section(before) !== section(after) && !reason)
          errors.add(path + " " + label + " changes need Quality-change")
      }
      const docsManifest = diff.find(
        (file) => file.path === "apps/docs/package.json",
      )
      for (const issue of registerChanges(
        { path, before, after },
        reasons,
        docsManifest,
      ))
        errors.add(`${path} ${issue}`)
    }
    if ((pathsAdrs as readonly string[]).includes(path) && before)
      errors.add(`${path} ADR change requires a separate owner decision`)
    const scripts = (contents: string) =>
      contents ? JSON.stringify(JSON.parse(contents).scripts) : undefined
    const manifest =
      /(^|\/)package\.json$/.test(path) && scripts(before) !== scripts(after)
    if ((checks.test(path) || manifest) && !reason)
      errors.add(`${path} check definition needs Quality-change`)
    if (
      missing(old.tests, next.tests) ||
      missing(old.assertions, next.assertions)
    ) {
      if (!reason) errors.add(`${path} changed coverage needs Quality-change`)
      if (
        old.tests.length > next.tests.length ||
        old.assertions.length > next.assertions.length
      ) {
        const replacement = /replacement: (\S+)/i.exec(reason ?? "")?.[1]
        if (
          !diff.some(
            (file) =>
              file.path === replacement &&
              file.next.tests.length &&
              (file.path !== path ||
                old.tests.length <= next.tests.length ||
                missing(next.tests, old.tests)) &&
              missing(file.next.assertions, file.old.assertions),
          )
        )
          errors.add(`${path} missing replacement coverage`)
      }
    }
  }
  return [...errors]
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const base = git("merge-base", process.argv[2], "HEAD").trim()
    const issues = inspectFloor(base)
    if (issues.length) {
      console.error(issues.join("\n"))
      process.exitCode = 1
    }
  } catch {
    console.error(
      "Quality inspection failed. Verify the base revision and repository.",
    )
    process.exitCode = 2
  }
}
