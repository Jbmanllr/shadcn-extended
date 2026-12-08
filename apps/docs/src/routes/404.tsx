import { NotFoundApp } from "../components/not-found-app"

export function meta() {
  return [
    { title: "404 — Page not found | shadcn-extended" },
    { name: "robots", content: "noindex, nofollow" },
  ]
}

export default function NotFoundRoute() {
  return (
    <div id="static-404-root">
      <NotFoundApp />
    </div>
  )
}
