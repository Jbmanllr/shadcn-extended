import { cn } from "cn"
import { useFumadocsLoader } from "fumadocs-core/source/client"
import type { TOCItemType } from "fumadocs-core/toc"
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
} from "fumadocs-ui/layouts/docs/page"
import { CopyIcon, FlaskConicalIcon } from "lucide-react"
import { data, Link } from "react-router"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

import type { Route } from "./+types/recipes.$slug"
import { transformerCodeFolds } from "../build/shiki-fold-transformer"
import { AIHandoffMenu } from "../components/ai-handoff-menu"
import { ComponentPreview } from "../components/component-preview"
import {
  DocsBreadcrumbBar,
  DocsShellLayout,
  DocsTocFooter,
} from "../components/docs-chrome"
import { FoldedCodeBlock } from "../components/source-code"
import { getGitHubDocEditUrl } from "../lib/ai-handoff"
import {
  directComposition,
  recipeInstallation,
  recipeParts,
} from "../lib/catalog/recipe-dependencies"
import {
  recipeHref,
  recipes,
  recipeSourcePath,
  studioLink,
} from "../lib/catalog/recipes"
import { usePackageManager } from "../lib/preferences"
import { buildPageMeta, type BreadcrumbItem } from "../lib/seo/seo"
import { highlightFoldedCode } from "../lib/shiki-highlight"
import { source as docsSource } from "../lib/source"
import { useCopyFeedback } from "../shared/clipboard"
import { parseCodeFolds } from "../shared/code-folds"
import { PACKAGE_MANAGERS } from "../shared/package-manager"

export const RECIPE_TOC: readonly TOCItemType[] = [
  { title: "Preview", url: "#preview", depth: 2 },
  { title: "What it assumes", url: "#what-it-assumes", depth: 2 },
  { title: "Install", url: "#install", depth: 2 },
  { title: "Walkthrough", url: "#walkthrough", depth: 2 },
  { title: "Code", url: "#code", depth: 2 },
  { title: "Related", url: "#related", depth: 2 },
]

export async function loader({ params }: Route.LoaderArgs) {
  const recipe = recipes.find((entry) => entry.slug === params.slug)
  if (!recipe) throw data("Recipe not found", { status: 404 })
  const files = import.meta.glob<string>("../recipes/*/*.tsx", {
    query: "?raw",
    import: "default",
  })
  const [rawSource, tree] = await Promise.all([
    files[`../${recipeSourcePath(recipe)}`](),
    docsSource.serializePageTree(docsSource.getPageTree()),
  ])
  const highlighted = await highlightFoldedCode(rawSource, "tsx", {
    transformers: [transformerCodeFolds()],
  })
  return {
    recipe,
    source: highlighted.cleanCode,
    highlightedHtml: highlighted.cleanHighlightedHtml,
    codeSegments: highlighted.segments,
    tree,
  }
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData)
    return buildPageMeta({
      title: "Recipe not found — shadcn-extended",
      description: "The requested recipe could not be found.",
      pathname: "/404.html",
      pageType: "notFound",
      noindex: true,
    })
  const { recipe } = loaderData
  return buildPageMeta({
    title: `${recipe.title} — ${recipe.surface} recipe — shadcn-extended`,
    description: recipe.description,
    pathname: recipeHref(recipe),
    pageType: "docs",
    articleSection: "Recipes",
    breadcrumbs: [
      { name: "Home", pathname: "/" },
      { name: "Guides", pathname: "/docs/guides" },
      { name: "Recipes", pathname: "/recipes" },
      { name: recipe.title, pathname: recipeHref(recipe) },
    ],
  })
}

function CopyAction({
  label,
  value,
  primary = false,
}: {
  readonly label: string
  readonly value: string
  readonly primary?: boolean
}) {
  const { copy, copiedValue, failedValue, attempt } = useCopyFeedback()
  const copied = copiedValue === value
  const failed = failedValue === value
  const manualCopy = primary
    ? "Open Code and copy the recipe."
    : "Select and copy the text below."
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        className="min-h-11"
        variant={primary ? "default" : "outline"}
        onClick={() => {
          void copy(value)
        }}
      >
        <CopyIcon aria-hidden="true" data-icon="inline-start" />
        {label}
      </Button>
      <span role="status" className="text-sm">
        {failed ? (
          <span key={attempt}>{manualCopy}</span>
        ) : copied ? (
          <span key={attempt}>Copied</span>
        ) : null}
      </span>
    </div>
  )
}

export default function RecipePage({ loaderData }: Route.ComponentProps) {
  const { recipe, source, highlightedHtml, codeSegments } = loaderData
  const { tree } = useFumadocsLoader({ tree: loaderData.tree })
  const [pm, setPm] = usePackageManager()
  const cleanSource = parseCodeFolds(source).cleanCode
  const studio = studioLink(recipe)
  const setup = recipeInstallation(recipe, pm)
  const parts = recipeParts(recipe)
  const pathname = recipeHref(recipe)
  const markdownPath = `${pathname}.md`
  const editOnGitHubUrl = getGitHubDocEditUrl(
    `apps/docs/src/${recipeSourcePath(recipe)}`,
  )

  const breadcrumbs: readonly BreadcrumbItem[] = [
    { name: "Docs", pathname: "/docs" },
    { name: "Guides", pathname: "/docs/guides" },
    { name: "Recipes", pathname: "/recipes" },
    { name: recipe.title, pathname },
  ]

  return (
    <DocsShellLayout tree={tree} activeNav="recipes">
      <DocsPage
        toc={[...RECIPE_TOC]}
        breadcrumb={{
          enabled: true,
          component: <DocsBreadcrumbBar breadcrumbs={breadcrumbs} />,
        }}
        tableOfContent={{
          enabled: true,
          container: {
            role: "navigation",
            "aria-label": "On this page",
            className: "xl:layout:[--fd-toc-width:224px]",
          },
          footer: (
            <DocsTocFooter
              markdownPath={markdownPath}
              editOnGitHubUrl={editOnGitHubUrl}
            />
          ),
        }}
        tableOfContentPopover={{
          enabled: true,
        }}
      >
        <div
          key={`${recipe.slug}-header`}
          className="flex flex-col gap-2 border-b border-border pb-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DocsTitle className="min-w-0 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {recipe.title}
            </DocsTitle>
            <CopyAction label="Copy recipe" value={cleanSource} primary />
          </div>

          <DocsDescription className="mb-0 text-sm text-muted-foreground sm:text-base">
            {recipe.guideSubtitle}
          </DocsDescription>
        </div>

        <DocsBody key={`${recipe.slug}-body`} className="flex flex-col gap-8">
          <section aria-labelledby="preview">
            <h2 id="preview" className="sr-only scroll-mt-20">
              Preview
            </h2>
            <div className="not-prose">
              <ComponentPreview
                name={recipe.slug}
                title={recipe.title}
                code={cleanSource}
                highlightedHtml={highlightedHtml}
                className="my-0"
                eager
              />
            </div>
            <div className="not-prose mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary">{recipe.surface}</Badge>
                <Badge variant="outline">Interactive Recipe</Badge>
                {studio && (
                  <Link
                    to={studio.href}
                    className="inline-flex h-5 items-center gap-1 rounded-full border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <FlaskConicalIcon aria-hidden="true" className="size-3" />
                    <span>{studio.label}</span>
                  </Link>
                )}
              </div>
              <AIHandoffMenu title={recipe.title} pathname={pathname} />
            </div>
            <p className="mt-4 max-w-prose">{recipe.instructions}</p>
          </section>

          <section aria-labelledby="what-it-assumes">
            <h2 id="what-it-assumes" className="mt-0 scroll-mt-20">
              What it assumes
            </h2>
            <p className="max-w-prose">
              This guide builds on these concepts from{" "}
              <Link to="/docs/learn/choosing-a-surface">Learn</Link>:
            </p>
            <ul>
              {recipe.assumes.map((assumption) => (
                <li key={assumption.href}>
                  <Link to={assumption.href}>{assumption.label}</Link> —{" "}
                  {assumption.summary}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="install">
            <h2 id="install" className="mt-0 scroll-mt-20">
              Install
            </h2>
            <p className="max-w-prose">{setup.text}</p>
            <div className="not-prose my-3 flex flex-wrap items-center justify-between gap-2">
              <CopyAction label="Install dependencies" value={setup.command} />
              <div
                role="group"
                aria-label="Package manager"
                className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-background p-0.5"
              >
                {PACKAGE_MANAGERS.map((option) => {
                  const selected = pm === option
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      data-pm-option={option}
                      onClick={() => setPm(option)}
                      className={cn(
                        "inline-flex h-7 items-center rounded-md px-2 font-mono text-xs font-medium transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60",
                        selected
                          ? "bg-muted text-foreground shadow-2xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {option}
                    </button>
                  )
                })}
              </div>
            </div>
            <pre
              tabIndex={0}
              data-slot="recipe-install-command"
              className="not-prose rounded-lg border border-border bg-muted p-4 font-mono text-sm leading-6 wrap-anywhere whitespace-pre-wrap text-foreground"
            >
              <code>{setup.command}</code>
            </pre>
            <p className="mt-3">
              Save the TSX as <code>{recipe.slug}.tsx</code> and render{" "}
              <code>{`<${recipe.component} />`}</code>.
            </p>
            <p className="max-w-prose">{directComposition}</p>
          </section>

          <section aria-labelledby="walkthrough">
            <h2 id="walkthrough" className="mt-0 scroll-mt-20">
              Walkthrough
            </h2>
            <ol>
              {recipe.steps.map((step) => (
                <li key={step.title}>
                  <strong>{step.title}.</strong> {step.body}
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="code">
            <h2 id="code" className="mt-0 scroll-mt-20">
              Code
            </h2>
            <FoldedCodeBlock
              filename={`${recipe.slug}.tsx`}
              code={cleanSource}
              segments={codeSegments}
            />
          </section>

          <section aria-labelledby="related">
            <h2 id="related" className="mt-0 scroll-mt-20">
              Related
            </h2>
            <p className="max-w-prose">
              Building blocks used directly by{" "}
              <code>{`<${recipe.component} />`}</code>:
            </p>
            <ul className="not-prose mt-3 divide-y rounded-xl border border-border bg-card">
              {parts.map((part) => (
                <li key={part.name}>
                  {part.source === "stock" ? (
                    <a
                      href={part.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center justify-between gap-2 px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:underline"
                    >
                      <span>{part.title}</span>{" "}
                      <span className="text-xs text-muted-foreground">
                        shadcn/ui
                      </span>
                    </a>
                  ) : (
                    <Link
                      to={part.href}
                      className="flex min-h-11 items-center justify-between gap-2 px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:underline"
                    >
                      <span>{part.title}</span>{" "}
                      <span className="text-xs text-muted-foreground">
                        shadcn-extended
                      </span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <div className="not-prose mt-4 flex flex-wrap items-center gap-4 text-sm">
              <Link
                to="/docs/guides"
                className="underline underline-offset-4 hover:text-foreground"
              >
                All Guides &amp; Recipes
              </Link>
              <a
                className="underline underline-offset-4 hover:text-foreground"
                href={markdownPath}
              >
                Markdown
              </a>
            </div>
          </section>
        </DocsBody>
      </DocsPage>
    </DocsShellLayout>
  )
}
