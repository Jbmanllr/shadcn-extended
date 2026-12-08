import { startTransition, StrictMode } from "react"
import { hydrateRoot } from "react-dom/client"
import { HydratedRouter } from "react-router/dom"

import { NotFoundApp } from "./components/not-found-app"

const isStatic404 = document.documentElement.hasAttribute("data-static-404")

startTransition(() => {
  if (isStatic404) {
    const static404Root = document.getElementById("static-404-root")
    if (static404Root) {
      hydrateRoot(
        static404Root,
        <StrictMode>
          <NotFoundApp />
        </StrictMode>,
      )
      return
    }
  }

  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  )
})
