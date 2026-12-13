import type { Route } from "./+types/404"
import { NotFoundApp } from "../components/not-found-app"
import { buildPageMeta } from "../lib/seo/seo"

export function meta({ loaderData: _loaderData }: Route.MetaArgs) {
  return buildPageMeta({
    title: "404 — Page not found | shadcn-extended",
    description: "The requested page could not be found.",
    pathname: "/404.html",
    pageType: "notFound",
  })
}

export default function NotFoundRoute() {
  return (
    <div id="static-404-root">
      <NotFoundApp />
    </div>
  )
}
