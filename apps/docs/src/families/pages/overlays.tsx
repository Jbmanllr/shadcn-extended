import {
  BookmarkIcon,
  InfoIcon,
  MinusIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  ShieldAlertIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
} from "lucide-react"
import { type FormEvent, useId, useState } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { Input } from "@/components/ui/input"
import { Kbd } from "@/components/ui/kbd"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"

import {
  ExtendedDemoCanvas,
  FamilySection,
  FamilyShowcaseCard,
} from "../family-section"

type SheetSide = "right" | "left" | "bottom"

function isSheetSide(value: string | undefined): value is SheetSide {
  return value === "right" || value === "left" || value === "bottom"
}

function StockAlertDialogDemo() {
  const [open, setOpen] = useState(false)
  const [tokenState, setTokenState] = useState<"Active" | "Revoked">("Active")

  const handleConfirmRevoke = () => {
    setTokenState("Revoked")
    setOpen(false)
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogTrigger render={<Button variant="destructive" />}>
            <Trash2Icon data-icon="inline-start" aria-hidden="true" />
            Revoke API Token
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia>
                <ShieldAlertIcon aria-hidden="true" />
              </AlertDialogMedia>
              <AlertDialogTitle>Revoke production token?</AlertDialogTitle>
              <AlertDialogDescription>
                Services authenticating with this key will receive 401 responses
                immediately. You can issue a replacement token at any time.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={handleConfirmRevoke}
              >
                Revoke token
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {tokenState === "Revoked" ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setTokenState("Active")}
          >
            Reissue token
          </Button>
        ) : null}
      </div>

      <Badge variant={tokenState === "Active" ? "secondary" : "outline"}>
        Token: {tokenState}
      </Badge>
    </div>
  )
}

function StockDialogDemo() {
  const nameId = useId()
  const handleId = useId()
  const [open, setOpen] = useState(false)
  const [profile, setProfile] = useState({
    name: "Ada Lovelace",
    handle: "@ada_l",
  })
  const [draftName, setDraftName] = useState(profile.name)
  const [draftHandle, setDraftHandle] = useState(profile.handle)

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraftName(profile.name)
      setDraftHandle(profile.handle)
    }
    setOpen(nextOpen)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmedName = draftName.trim()
    const trimmedHandle = draftHandle.trim()
    setProfile({
      name: trimmedName.length > 0 ? trimmedName : profile.name,
      handle: trimmedHandle.length > 0 ? trimmedHandle : profile.handle,
    })
    setOpen(false)
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogTrigger render={<Button variant="outline" />}>
          <PencilIcon data-icon="inline-start" aria-hidden="true" />
          Edit Profile
        </DialogTrigger>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit profile</DialogTitle>
            <DialogDescription>
              Update the display name and handle shown across workspace
              activity.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={nameId}>Display name</FieldLabel>
                <Input
                  id={nameId}
                  value={draftName}
                  onChange={(event) => setDraftName(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor={handleId}>Handle</FieldLabel>
                <Input
                  id={handleId}
                  value={draftHandle}
                  onChange={(event) => setDraftHandle(event.target.value)}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>
                Cancel
              </DialogClose>
              <Button type="submit">Save changes</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <span className="text-xs text-muted-foreground">
        {profile.name} · <span className="font-mono">{profile.handle}</span>
      </span>
    </div>
  )
}

function StockDrawerDemo() {
  const [goalMinutes, setGoalMinutes] = useState(45)

  const adjustGoal = (delta: number) => {
    setGoalMinutes((current) => Math.min(180, Math.max(15, current + delta)))
  }

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Drawer showSwipeHandle swipeDirection="down">
        <DrawerTrigger render={<Button variant="outline" />}>
          <SlidersHorizontalIcon data-icon="inline-start" aria-hidden="true" />
          Adjust Daily Goal
        </DrawerTrigger>
        <DrawerContent>
          <div className="mx-auto w-full max-w-sm">
            <DrawerHeader>
              <DrawerTitle>Daily focus goal</DrawerTitle>
              <DrawerDescription>
                Drag the handle down or tap an action to close the drawer.
              </DrawerDescription>
            </DrawerHeader>
            <div className="flex items-center justify-center gap-4 px-4 py-6">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Decrease daily goal"
                disabled={goalMinutes <= 15}
                onClick={() => adjustGoal(-15)}
              >
                <MinusIcon aria-hidden="true" />
              </Button>
              <div className="flex min-w-28 flex-col items-center">
                <span className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                  {goalMinutes}
                </span>
                <span className="text-xs text-muted-foreground">
                  minutes / day
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Increase daily goal"
                disabled={goalMinutes >= 180}
                onClick={() => adjustGoal(15)}
              >
                <PlusIcon aria-hidden="true" />
              </Button>
            </div>
            <DrawerFooter>
              <DrawerClose render={<Button type="button" />}>
                Apply goal
              </DrawerClose>
              <DrawerClose render={<Button type="button" variant="outline" />}>
                Cancel
              </DrawerClose>
            </DrawerFooter>
          </div>
        </DrawerContent>
      </Drawer>

      <Badge variant="secondary">{goalMinutes} min / day</Badge>
    </div>
  )
}

function StockHoverCardDemo() {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <HoverCard>
        <HoverCardTrigger
          href="https://base-ui.com"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm text-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          @base-ui/react
        </HoverCardTrigger>
        <HoverCardContent className="w-72">
          <div className="flex items-start gap-3">
            <Avatar>
              <AvatarFallback>BU</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-popover-foreground">
                  Base UI
                </span>
                <Badge variant="secondary">v1.9</Badge>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Unstyled, accessible React component primitives for design
                systems and web applications.
              </p>
              <div className="flex items-center gap-2 pt-0.5 text-xs text-muted-foreground">
                <span>MIT License</span>
                <span aria-hidden="true">·</span>
                <span>Zero Radix deps</span>
              </div>
            </div>
          </div>
        </HoverCardContent>
      </HoverCard>
      <span className="text-xs text-muted-foreground">
        Hover or focus link to preview details
      </span>
    </div>
  )
}

function StockPopoverDemo() {
  const widthId = useId()
  const heightId = useId()
  const [width, setWidth] = useState("320")
  const [height, setHeight] = useState("240")

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>
          <SlidersHorizontalIcon data-icon="inline-start" aria-hidden="true" />
          Layer Dimensions
        </PopoverTrigger>
        <PopoverContent className="w-72">
          <PopoverHeader>
            <PopoverTitle>Dimensions</PopoverTitle>
            <PopoverDescription>
              Adjust the frame width and height in pixels.
            </PopoverDescription>
          </PopoverHeader>
          <FieldGroup>
            <Field orientation="horizontal">
              <FieldLabel htmlFor={widthId}>Width</FieldLabel>
              <Input
                id={widthId}
                value={width}
                onChange={(event) => setWidth(event.target.value)}
              />
            </Field>
            <Field orientation="horizontal">
              <FieldLabel htmlFor={heightId}>Height</FieldLabel>
              <Input
                id={heightId}
                value={height}
                onChange={(event) => setHeight(event.target.value)}
              />
            </Field>
          </FieldGroup>
        </PopoverContent>
      </Popover>

      <Badge variant="outline">
        {width || "0"} × {height || "0"} px
      </Badge>
    </div>
  )
}

function StockSheetDemo() {
  const emailId = useId()
  const [sheetSide, setSheetSide] = useState<SheetSide>("right")
  const [digestEmail, setDigestEmail] = useState("team@acme.dev")

  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <ToggleGroup
        aria-label="Stock sheet side"
        variant="outline"
        size="sm"
        value={[sheetSide]}
        onValueChange={(values) => {
          const picked = values[0]
          if (isSheetSide(picked)) {
            setSheetSide(picked)
          }
        }}
      >
        <ToggleGroupItem value="left">Left</ToggleGroupItem>
        <ToggleGroupItem value="right">Right</ToggleGroupItem>
        <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
      </ToggleGroup>

      <Sheet>
        <SheetTrigger render={<Button variant="outline" />}>
          <PanelRightIcon data-icon="inline-start" aria-hidden="true" />
          Open {sheetSide} Sheet
        </SheetTrigger>
        <SheetContent side={sheetSide}>
          <SheetHeader>
            <SheetTitle>Alert routing</SheetTitle>
            <SheetDescription>
              Configure where release digests and incident summaries are sent.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={emailId}>Digest recipient</FieldLabel>
                <Input
                  id={emailId}
                  type="email"
                  value={digestEmail}
                  onChange={(event) => setDigestEmail(event.target.value)}
                />
              </Field>
            </FieldGroup>
          </div>
          <SheetFooter>
            <SheetClose render={<Button type="button" />}>
              Save routing
            </SheetClose>
            <SheetClose render={<Button type="button" variant="outline" />}>
              Close
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function StockTooltipDemo() {
  const [savedCount, setSavedCount] = useState(0)
  const [bookmarked, setBookmarked] = useState(false)

  return (
    <TooltipProvider delay={150}>
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSavedCount((count) => count + 1)}
                />
              }
            >
              <SaveIcon data-icon="inline-start" aria-hidden="true" />
              Save draft
            </TooltipTrigger>
            <TooltipContent>
              <span>Save current changes</span>
              <Kbd>⌘S</Kbd>
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant={bookmarked ? "secondary" : "outline"}
                  onClick={() => setBookmarked((prev) => !prev)}
                />
              }
            >
              <BookmarkIcon data-icon="inline-start" aria-hidden="true" />
              {bookmarked ? "Bookmarked" : "Bookmark"}
            </TooltipTrigger>
            <TooltipContent side="bottom">
              {bookmarked
                ? "Remove from saved references"
                : "Pin this component for quick access"}
            </TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Build cache policy details"
                />
              }
            >
              <InfoIcon aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>
              Synced Base UI tokens stay consistent across all 5 visual styles.
            </TooltipContent>
          </Tooltip>
        </div>

        <span className="text-xs text-muted-foreground">
          {savedCount > 0
            ? `Saved ${savedCount} time${savedCount === 1 ? "" : "s"}`
            : "Hover or focus any button to inspect its tooltip"}
        </span>
      </div>
    </TooltipProvider>
  )
}

export default function OverlaysFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="extended"
        title="Extended Components"
        count={8}
        description="Adaptive Systheme overlay components and additive stock Drawer shells transitioning across Native Surface, Drawer, and Sheet by Breakpoint or Input Capability."
      >
        <FamilyShowcaseCard slug="alert-drawer">
          <ExtendedDemoCanvas name="alert-drawer" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="drawer-keyboard-shell">
          <ExtendedDemoCanvas name="drawer-keyboard-shell" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="hybrid-tooltip" fullWidth>
          <ExtendedDemoCanvas
            name="hybrid-tooltip"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="systheme-alert-dialog">
          <ExtendedDemoCanvas name="systheme-alert-dialog" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="systheme-dialog">
          <ExtendedDemoCanvas name="systheme-dialog" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="systheme-hover-card" fullWidth>
          <ExtendedDemoCanvas
            name="systheme-hover-card"
            className="flex-col items-stretch"
          />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="systheme-popover">
          <ExtendedDemoCanvas name="systheme-popover" />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="systheme-sheet">
          <ExtendedDemoCanvas name="systheme-sheet" />
        </FamilyShowcaseCard>
      </FamilySection>

      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={7}
        description="Official @shadcn Base UI overlay primitives rendered live across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="alert-dialog">
          <StockAlertDialogDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="dialog">
          <StockDialogDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="drawer">
          <StockDrawerDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="hover-card">
          <StockHoverCardDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="popover">
          <StockPopoverDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="sheet">
          <StockSheetDemo />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="tooltip" fullWidth>
          <StockTooltipDemo />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
