import { StrictMode, type ReactNode } from "react"
import { afterEach, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
import {
  Drawer,
  DrawerTrigger,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/drawer-keyboard-shell"
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverTitle,
  PopoverDescription,
} from "@/components/ui/popover"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerFooter,
  TimePickerInput,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
import { useBreakpointValue } from "@/hooks/use-responsive-surface"

afterEach(async () => {
  await page.viewport(1280, 800)
})

type Overlay = ReturnType<typeof useAdaptiveOverlay<"popover">>
function Hosts({
  overlay,
  children,
}: {
  overlay: Overlay
  children: ReactNode
}) {
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...overlay.root}>
          <DrawerTrigger {...overlay.trigger}>Edit</DrawerTrigger>
          <DrawerKeyboardShell {...overlay.content} edge="bottom">
            <DrawerTitle>Small schedule</DrawerTitle>
            <DrawerDescription>Choose an appointment</DrawerDescription>
            {children}
          </DrawerKeyboardShell>
        </Drawer>
      }
      md={
        <Popover {...overlay.root}>
          <PopoverTrigger {...overlay.trigger}>Edit</PopoverTrigger>
          <PopoverContent {...overlay.content}>
            <PopoverTitle>Wide schedule</PopoverTitle>
            <PopoverDescription>Choose an appointment</PopoverDescription>
            {children}
          </PopoverContent>
        </Popover>
      }
    />
  )
}
const edit = () => page.getByRole("button", { name: "Edit" })
const apply = () => page.getByRole("button", { name: "Apply" })
const cancel = () => page.getByRole("button", { name: "Cancel" })
const time = () => page.getByRole("textbox", { name: "Meeting" })
const slot = (name: string) => page.getByRole("button", { name, exact: true })

async function resize(width: number) {
  await page.viewport(width, 800)
  await expect
    .element(page.getByText(width < 768 ? "Small schedule" : "Wide schedule"))
    .toBeVisible()
}

it.each(["before editing", "after editing"] as const)(
  "keeps Selection Commit until closure across swaps %s",
  async (when) => {
    await page.viewport(390, 800)
    const changed = vi.fn()
    const canceled = vi.fn()
    const closeRequest = vi.fn()
    let refuse = false
    function Schedule() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "popover",
        onOpenChange(next, details) {
          if (!next && refuse) details.cancel()
        },
      })
      const policy = useBreakpointValue<"staged" | "immediate">({
        base: "staged",
        md: "immediate",
      })
      return (
        <form>
          <TimePicker
            defaultValue="09:00"
            name="time"
            min="09:00"
            max="11:00"
            minuteStep={30}
            hourCycle={24}
            open={overlay.open}
            closeOnSelect={false}
            onValueChange={changed}
            onCancel={canceled}
            commitMode={policy}
            onOpenChange={(next, details) => {
              closeRequest(details.reason)
              if (!next) overlay.close()
            }}
          >
            <Hosts overlay={overlay}>
              <TimePickerPanel>
                <TimePickerInput aria-label="Meeting" />
                <TimePickerSlots />
                <TimePickerFooter>
                  <TimePickerCancel>Cancel</TimePickerCancel>
                  <TimePickerApply>Apply</TimePickerApply>
                </TimePickerFooter>
              </TimePickerPanel>
            </Hosts>
          </TimePicker>
        </form>
      )
    }
    const screen = await render(
      <StrictMode>
        <Schedule />
      </StrictMode>,
    )
    const submitted = () =>
      new FormData(screen.container.querySelector("form")!).get("time")
    await edit().click()
    if (when === "before editing") await resize(1100)
    await slot("10:00").click()
    expect(changed).not.toHaveBeenCalled()
    expect(closeRequest).not.toHaveBeenCalled()
    if (when === "after editing") await resize(1100)
    await expect.element(time()).toHaveValue("10:00")
    await expect.element(apply()).toBeVisible()
    expect(submitted()).toBe("09:00")
    expect(canceled).not.toHaveBeenCalled()
    refuse = true
    await userEvent.keyboard("{Escape}")
    await expect.element(time()).toHaveValue("10:00")
    refuse = false
    await cancel().click()
    await expect.element(time()).not.toBeInTheDocument()
    expect(canceled).toHaveBeenCalledTimes(1)
    await edit().click()
    await expect.element(time()).toHaveValue("09:00")
    if (when === "before editing") await resize(390)
    await slot("10:00").click()
    if (when === "after editing") await resize(390)
    expect(submitted()).toBe("10:00")
    expect(changed).toHaveBeenCalledTimes(1)
    expect(apply().query()).toBeNull()
    await userEvent.keyboard("{Escape}")
    await expect.element(time()).not.toBeInTheDocument()
    await edit().click()
    await slot("11:00").click()
    await resize(1100)
    expect(submitted()).toBe("10:00")
    await apply().click()
    await expect.element(time()).not.toBeInTheDocument()
    expect(changed).toHaveBeenCalledTimes(2)
    expect(submitted()).toBe("11:00")
  },
)

it("retains the opening policy for a bound staged value through refusal and reopen", async () => {
  await page.viewport(390, 800)
  const changes = vi.fn()
  let refuse = false
  function Schedule() {
    const staged = useStagedValue({
      defaultValue: "09:00",
      onValueChange: changes,
    })
    const overlay = staged.bindOverlay(
      useAdaptiveOverlay<"popover">({
        nativeSurface: "popover",
        responsive: "md",
        commitMode: { drawer: "staged" },
        onOpenChange(next, details) {
          if (!next && refuse) details.cancel()
        },
      }),
    )
    const deferred = overlay.commitMode === "staged"
    return (
      <form>
        <input type="hidden" name="time" value={staged.committed} />
        <Hosts overlay={overlay}>
          <input
            aria-label="Meeting"
            value={staged.draft}
            onChange={(event) => {
              if (deferred) staged.setDraft(event.target.value)
              else staged.commit(event.target.value)
            }}
          />
          {deferred && (
            <>
              <button type="button" onClick={overlay.close}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  staged.commit()
                  overlay.close()
                }}
              >
                Apply
              </button>
            </>
          )}
        </Hosts>
      </form>
    )
  }
  const screen = await render(
    <StrictMode>
      <Schedule />
    </StrictMode>,
  )
  const submitted = () =>
    new FormData(screen.container.querySelector("form")!).get("time")
  await edit().click()
  await resize(1100)
  await time().fill("10:00")
  expect(submitted()).toBe("09:00")
  refuse = true
  await cancel().click()
  await expect.element(time()).toHaveValue("10:00")
  refuse = false
  await cancel().click()
  await expect.element(time()).not.toBeInTheDocument()
  expect(changes).not.toHaveBeenCalled()
  await edit().click()
  await expect.element(time()).toHaveValue("09:00")
  await resize(390)
  await time().fill("10:00")
  expect(submitted()).toBe("10:00")
  expect(apply().query()).toBeNull()
  await userEvent.keyboard("{Escape}")
  await expect.element(time()).not.toBeInTheDocument()
  await edit().click()
  await time().fill("11:00")
  await resize(1100)
  await expect.element(time()).toHaveValue("11:00")
  expect(submitted()).toBe("10:00")
  await apply().click()
  await expect.element(time()).not.toBeInTheDocument()
  expect(changes).toHaveBeenCalledTimes(2)
  expect(submitted()).toBe("11:00")
})
