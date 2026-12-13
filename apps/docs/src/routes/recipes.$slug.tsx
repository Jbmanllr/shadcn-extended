import { CopyIcon } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { useCopyFeedback } from "../shared/clipboard"
import { usePackageManager } from "../lib/package-manager-store"
import {
  directComposition,
  recipeInstallation,
  recipeParts,
} from "../recipes/dependencies"
import { data, Link } from "react-router"

import type { Route } from "./+types/recipes.$slug"
import { ComponentPreview } from "../components/component-preview"
import { ShowcaseShell } from "../components/showcase-shell"
import { buildPageMeta } from "../lib/seo/seo"
import { highlightCodeToHtml } from "../lib/filtered-type-table"
import {
  recipeSourcePath,
  recipeHref,
  recipes,
  studioLink,
} from "../lib/catalog/recipes"

export async function loader({ params }: Route.LoaderArgs) {
  const recipe = recipes.find((entry) => entry.slug === params.slug)
  if (!recipe) throw data("Recipe not found", { status: 404 })
  const files = import.meta.glob<string>("../recipes/*/*.tsx", {
    query: "?raw",
    import: "default",
  })
  const source = await files[`../${recipeSourcePath(recipe)}`]()
  const highlightedHtml = await highlightCodeToHtml(source, "tsx")
  return { recipe, source, highlightedHtml }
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
  label: string
  value: string
  primary?: boolean
}) {
  const { copy, copied } = useCopyFeedback()
  const [failed, setFailed] = useState(false)
  const manualCopy = primary
    ? "Open Code and copy the recipe."
    : "Select and copy the text below."
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        className="min-h-11"
        variant={primary ? "default" : "outline"}
        onClick={async () => setFailed(!(await copy(value)))}
      >
        <CopyIcon aria-hidden="true" data-icon="inline-start" />
        {label}
      </Button>
      <span role="status" className="text-sm">
        {failed ? manualCopy : copied ? "Copied" : null}
      </span>
    </div>
  )
}

export default function RecipePage({ loaderData }: Route.ComponentProps) {
  const { recipe, source, highlightedHtml } = loaderData
  const [pm] = usePackageManager()
  const studio = studioLink(recipe)
  const setup = recipeInstallation(recipe, pm)
  return (
    <ShowcaseShell
      activeNav="recipes"
      mainClassName="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-8"
    >
      <div key={recipe.slug}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm text-muted-foreground">
            <Link className="underline underline-offset-4" to="/recipes">
              Recipes
            </Link>{" "}
            / {recipe.surface}
          </div>
          <CopyAction label="Copy recipe" value={source} primary />
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {recipe.title}
        </h1>
        <p className="mt-2 max-w-prose text-muted-foreground">
          {recipe.description}
        </p>
        <ComponentPreview
          name={recipe.slug}
          title={recipe.title}
          code={source}
          highlightedHtml={highlightedHtml}
          eager
        />
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
          <article className="flex min-w-0 flex-col gap-4">
            <h2 className="text-xl font-semibold">Try it</h2>
            <p className="max-w-prose">{recipe.instructions}</p>
            {studio && (
              <Link
                className="inline-flex min-h-11 w-fit items-center text-sm font-medium underline underline-offset-4"
                to={studio.href}
              >
                {studio.label}
              </Link>
            )}
            <h2 className="mt-4 text-xl font-semibold">Use it in your app</h2>
            <p className="max-w-prose">{setup.text}</p>
            {setup.prerequisite && (
              <Link
                className="max-w-prose underline underline-offset-4"
                to={setup.prerequisite.href}
              >
                {setup.prerequisite.text}
              </Link>
            )}
            <CopyAction label="Install dependencies" value={setup.command} />
            <pre
              tabIndex={0}
              className="rounded-lg bg-muted p-4 text-sm leading-6 wrap-anywhere whitespace-pre-wrap"
            >
              <code>{setup.command}</code>
            </pre>
            <p>
              Save the TSX as <code>{recipe.slug}.tsx</code> and render{" "}
              <code>{`<${recipe.component} />`}</code>.
            </p>
            <p className="max-w-prose">{directComposition}</p>
          </article>
          <aside>
            <h2 className="text-xl font-semibold">Building blocks</h2>
            <ul className="mt-2">
              {recipeParts(recipe).map((part) => (
                <li key={part.name}>
                  <Link
                    to={part.href}
                    className="flex min-h-11 items-center justify-between gap-2 text-sm hover:underline"
                  >
                    {part.title}
                    <span className="text-xs text-muted-foreground">
                      {part.source === "stock"
                        ? "shadcn/ui"
                        : "shadcn-extended"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <a
              className="mt-4 inline-block text-sm underline underline-offset-4"
              href={recipeHref(recipe) + ".md"}
            >
              Markdown
            </a>
          </aside>
        </div>
      </div>
    </ShowcaseShell>
  )
}
