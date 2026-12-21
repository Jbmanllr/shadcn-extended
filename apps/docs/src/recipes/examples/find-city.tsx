// #fold
"use client"

import { useCallback, useId, useRef, useState, type Ref } from "react"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Drawer,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { DrawerKeyboardShell } from "@/components/ui/shadcn-extended/drawer-keyboard-shell"
import { InputGroupInput } from "@/components/ui/input-group"
import { Field, FieldLabel } from "@/components/ui/field"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useStagedValue } from "@/hooks/use-staged-value"
// #endfold

const cities = ["Berlin", "London", "Paris", "Porto", "Seoul"]

export function FindCity({
  label = "City",
  ref,
}: {
  label?: string
  ref?: Ref<HTMLInputElement>
}) {
  const id = useId()
  const [query, setQuery] = useState("")
  const cancel = useRef<HTMLButtonElement>(null)
  const highlighted = useRef<string | undefined>(undefined)
  const restoreHighlight = useCallback((list: HTMLDivElement | null) => {
    if (!list) return
    const city = highlighted.current
    if (city) {
      // Base UI owns the active descendant. Restore it after the new options register.
      queueMicrotask(() => {
        if (!list.isConnected) return
        const option = list.querySelector(`[data-city="${CSS.escape(city)}"]`)
        option?.dispatchEvent(
          new MouseEvent("mousemove", { bubbles: true, movementX: 1 }),
        )
      })
    }
    return () => {
      highlighted.current =
        list.querySelector<HTMLElement>("[data-highlighted]")?.dataset.city
    }
  }, [])
  const city = useStagedValue({ defaultValue: "Paris" })
  const overlay = city.bindOverlay(
    useAdaptiveOverlay({
      nativeSurface: "combobox",
      responsive: { base: "drawer", md: "combobox" },
      commitMode: { drawer: "staged", combobox: "immediate" },
      onOpenChange(next, details) {
        if (next) highlighted.current = undefined
        if (
          !next &&
          details.reason === "item-press" &&
          overlay.commitMode === "staged"
        )
          details.cancel()
      },
      onOpenChangeComplete(open) {
        if (!open) setQuery("")
      },
    }),
  )
  const staged = overlay.commitMode === "staged"
  const inline = overlay.surface === "drawer"
  const input = (
    <Field className="w-auto">
      <FieldLabel htmlFor={id} className="sr-only">
        {label}
      </FieldLabel>
      <ComboboxInput
        id={id}
        {...(inline ? { "data-adaptive-inline": "" } : overlay.trigger)}
        className={inline ? "min-h-11 w-full [&_input]:min-h-11" : undefined}
        placeholder="Search cities"
        showTrigger={!inline}
        data-adaptive-focus="city"
        onKeyDown={(event) => {
          if (
            !inline &&
            overlay.open &&
            staged &&
            event.key === "Tab" &&
            !event.shiftKey &&
            cancel.current
          ) {
            event.preventDefault()
            cancel.current.focus()
          }
        }}
        render={<InputGroupInput ref={ref} />}
      />
    </Field>
  )
  const choices = (
    <>
      <ComboboxEmpty
        className={inline ? "flex empty:hidden" : "flex empty:py-0"}
      >
        No matching cities
      </ComboboxEmpty>
      <ComboboxList
        ref={restoreHighlight}
        data-adaptive-scroll="cities"
        className="min-h-0"
      >
        {(item: string) => (
          <ComboboxItem
            data-city={item}
            className="min-h-11"
            key={item}
            value={item}
          >
            {item}
          </ComboboxItem>
        )}
      </ComboboxList>
    </>
  )
  const actions = (
    <>
      <Button
        ref={cancel}
        data-adaptive-focus="cancel"
        type="button"
        className="min-h-11"
        variant="outline"
        onClick={() => overlay.close()}
      >
        Cancel
      </Button>
      <Button
        data-adaptive-focus="apply"
        onKeyDown={(event) => {
          if (!inline && event.key === "Tab" && !event.shiftKey) overlay.close()
        }}
        type="button"
        className="min-h-11"
        onClick={() => {
          city.commit()
          overlay.close()
        }}
      >
        Apply
      </Button>
    </>
  )
  const control = {
    items: cities,
    inputValue: query,
    onInputValueChange(next: string, details: { reason: string }) {
      // Ignore the outgoing draft label that Base UI syncs after close.
      if (details.reason !== "none") setQuery(next)
    },
    value: city.draft,
    onValueChange(next: string | null) {
      if (!next) return
      if (staged) city.setDraft(next)
      else {
        city.commit(next)
        overlay.close()
      }
    },
  }
  return (
    <form
      className="flex flex-wrap items-center gap-3"
      data-surface={overlay.surface}
    >
      <input type="hidden" name="city" value={city.committed} />
      <output className="text-sm font-medium">{city.committed}</output>
      {inline ? (
        <Drawer
          {...overlay.root}
          swipeDirection={overlay.drawerSwipeDirection}
          showSwipeHandle
        >
          <DrawerTrigger
            {...overlay.trigger}
            render={
              <Button type="button" className="min-h-11">
                Choose city
              </Button>
            }
          />
          <DrawerKeyboardShell
            {...overlay.content}
            edge="bottom"
            className="max-h-[calc(100dvh-1rem)]"
          >
            <DrawerHeader>
              <DrawerTitle>{label}</DrawerTitle>
            </DrawerHeader>
            <Combobox inline open {...control}>
              <div className="p-3">{input}</div>
              {choices}
            </Combobox>
            {staged && (
              <DrawerFooter className="flex-col-reverse pt-3">
                {actions}
              </DrawerFooter>
            )}
          </DrawerKeyboardShell>
        </Drawer>
      ) : (
        <Combobox {...overlay.root} {...control} modal={false}>
          {input}
          <ComboboxContent {...overlay.content} className="flex flex-col">
            {choices}
            {staged && (
              <div className="flex shrink-0 justify-end gap-2 border-t p-3">
                {actions}
              </div>
            )}
          </ComboboxContent>
        </Combobox>
      )}
    </form>
  )
}
