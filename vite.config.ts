import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

import {
  ALIAS_ROOTS,
  registryAliasPlugin,
  ROLLDOWN_CODE_SPLITTING_GROUPS,
} from "./scripts/lib/vite-aliases.mjs"

export { ALIAS_ROOTS, registryAliasPlugin, ROLLDOWN_CODE_SPLITTING_GROUPS }

export default defineConfig({
  plugins: [registryAliasPlugin(), react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [...ROLLDOWN_CODE_SPLITTING_GROUPS],
        },
      },
    },
  },
})
