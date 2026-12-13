// @vitest-environment jsdom
import { expect, it } from "vitest"

import { createTestRoot } from "../../../setup/react-client"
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
    const root = createTestRoot()
    await root.render(
      <Root defaultOpen>
        <Content>
          <Title>Confirm</Title>
        </Content>
      </Root>,
    )
    const overlay = document.querySelector(`[role="${role}"][data-open]`)
    expect(overlay?.getAttribute("data-slot")).toBe(slot)
    expect(root.container.contains(overlay)).toBe(false)
  },
)
