// @vitest-environment jsdom
import { act } from "react"
import { createRoot } from "react-dom/client"
import { expect, it, vi } from "vitest"

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"

it.each([
  ["dialog-overlay", "presentation", Dialog, DialogContent, DialogTitle],
  ["sheet-overlay", "presentation", Sheet, SheetContent, SheetTitle],
  [
    "alert-dialog-overlay",
    "presentation",
    AlertDialog,
    AlertDialogContent,
    AlertDialogTitle,
  ],
  ["drawer-popup", "dialog", Drawer, DrawerContent, DrawerTitle],
] as const)(
  "exposes the %s CSS hook on the open %s element",
  async (slot, role, Root, Content, Title) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
    const root = createRoot(document.createElement("div"))
    try {
      await act(async () =>
        root.render(
          <Root defaultOpen>
            <Content>
              <Title>Confirm</Title>
            </Content>
          </Root>,
        ),
      )
      expect(
        document
          .querySelector(`[role="${role}"][data-open]`)
          ?.getAttribute("data-slot"),
      ).toBe(slot)
    } finally {
      await act(async () => root.unmount())
      vi.unstubAllGlobals()
    }
  },
)
