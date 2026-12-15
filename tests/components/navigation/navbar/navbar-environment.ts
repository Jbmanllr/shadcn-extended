import { vi } from "vitest"

import { emulateFineDesktop } from "../../../setup/browser-helpers"

export async function resetNavbarEnvironment() {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await emulateFineDesktop()
}
