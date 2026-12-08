import { REGEXP_ONLY_DIGITS } from "input-otp"
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  BoldIcon,
  BookmarkIcon,
  ItalicIcon,
  MinusIcon,
  PlusIcon,
  SendIcon,
  UnderlineIcon,
  XIcon,
} from "lucide-react"
import { useId, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  ButtonGroup,
  ButtonGroupSeparator,
  ButtonGroupText,
} from "@/components/ui/button-group"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Slider } from "@/components/ui/slider"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

import { FamilySection, FamilyShowcaseCard } from "../family-section"

const CADENCE_OPTIONS = [
  {
    value: "stable",
    label: "Stable releases",
    description: "Published after full T1 and T2 browser checks pass.",
  },
  {
    value: "canary",
    label: "Canary snapshots",
    description: "Early builds tracking upstream Base UI updates.",
  },
  {
    value: "manual",
    label: "Manual approval",
    description: "Hold updates until an owner approves the tag.",
  },
] as const

function ButtonShowcase() {
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button">Primary</Button>
        <Button type="button" variant="secondary">
          Secondary
        </Button>
        <Button type="button" variant="outline">
          Outline
        </Button>
        <Button type="button" variant="ghost">
          Ghost
        </Button>
        <Button type="button" variant="destructive">
          Destructive
        </Button>
        <Button type="button" variant="link">
          Link
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="xs" variant="outline">
          XS
        </Button>
        <Button type="button" size="sm" variant="outline">
          SM
        </Button>
        <Button type="button" size="lg" variant="outline">
          LG
        </Button>
        <Button
          type="button"
          size="icon"
          variant="outline"
          aria-label="Send notification"
        >
          <SendIcon aria-hidden="true" />
        </Button>
        <Button type="button" size="sm">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          New item
        </Button>
        <Button type="button" disabled>
          <Spinner data-icon="inline-start" />
          Saving…
        </Button>
      </div>
    </div>
  )
}

function ButtonGroupShowcase() {
  const [zoom, setZoom] = useState(100)

  return (
    <div className="flex flex-col items-center gap-3">
      <ButtonGroup aria-label="Message actions">
        <Button type="button" variant="outline" size="sm">
          Archive
        </Button>
        <Button type="button" variant="outline" size="sm">
          Snooze
        </Button>
        <Button type="button" variant="outline" size="sm">
          Share
        </Button>
      </ButtonGroup>

      <ButtonGroup aria-label="Zoom controls">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Zoom out"
          onClick={() => setZoom((prev) => Math.max(50, prev - 10))}
        >
          <MinusIcon aria-hidden="true" />
        </Button>
        <ButtonGroupText className="font-mono text-xs">
          {`${zoom}%`}
        </ButtonGroupText>
        <ButtonGroupSeparator />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Zoom in"
          onClick={() => setZoom((prev) => Math.min(200, prev + 10))}
        >
          <PlusIcon aria-hidden="true" />
        </Button>
      </ButtonGroup>
    </div>
  )
}

function CheckboxShowcase() {
  const alertsId = useId()
  const syncId = useId()
  const archiveId = useId()
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [autoSync, setAutoSync] = useState(false)

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field orientation="horizontal">
        <Checkbox
          id={alertsId}
          checked={emailAlerts}
          onCheckedChange={setEmailAlerts}
        />
        <FieldContent>
          <FieldLabel htmlFor={alertsId}>Release notifications</FieldLabel>
          <FieldDescription>
            Receive a digest whenever stock Base UI primitives sync.
          </FieldDescription>
        </FieldContent>
      </Field>

      <Field orientation="horizontal">
        <Checkbox
          id={syncId}
          checked={autoSync}
          onCheckedChange={setAutoSync}
        />
        <FieldContent>
          <FieldLabel htmlFor={syncId}>Sync across visual styles</FieldLabel>
          <FieldDescription>
            Apply token updates across Nova, Vega, Maia, Lyra, and Mira.
          </FieldDescription>
        </FieldContent>
      </Field>

      <Field orientation="horizontal" data-disabled={true}>
        <Checkbox id={archiveId} disabled defaultChecked />
        <FieldContent>
          <FieldLabel htmlFor={archiveId}>Immutable audit log</FieldLabel>
          <FieldDescription>
            Managed at the organization level and cannot be unchecked.
          </FieldDescription>
        </FieldContent>
      </Field>
    </FieldGroup>
  )
}

function FieldShowcase() {
  const workspaceId = useId()
  const emailId = useId()
  const [workspace, setWorkspace] = useState("shadcn-extended")
  const [email, setEmail] = useState("invalid-email")
  const emailInvalid = !email.includes("@") || !email.includes(".")

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field>
        <FieldLabel htmlFor={workspaceId}>Workspace slug</FieldLabel>
        <Input
          id={workspaceId}
          value={workspace}
          onChange={(event) => setWorkspace(event.target.value)}
          placeholder="my-design-system"
        />
        <FieldDescription>
          Used in registry URLs and local documentation previews.
        </FieldDescription>
      </Field>

      <Field data-invalid={emailInvalid || undefined}>
        <FieldLabel htmlFor={emailId}>Billing email</FieldLabel>
        <Input
          id={emailId}
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={emailInvalid}
        />
        <FieldDescription>
          Must be a valid work address for invoices and alerts.
        </FieldDescription>
        {emailInvalid ? (
          <FieldError
            errors={[{ message: "Enter a valid work email address." }]}
          />
        ) : null}
      </Field>
    </FieldGroup>
  )
}

function InputShowcase() {
  const projectId = useId()
  const registryId = useId()
  const [project, setProject] = useState("Base UI Docs")

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field>
        <FieldLabel htmlFor={projectId}>Project name</FieldLabel>
        <Input
          id={projectId}
          type="text"
          value={project}
          onChange={(event) => setProject(event.target.value)}
          placeholder="Enter project name"
        />
      </Field>

      <Field data-disabled={true}>
        <FieldLabel htmlFor={registryId}>Registry namespace</FieldLabel>
        <Input id={registryId} value="@shadcn-extended" disabled readOnly />
      </Field>
    </FieldGroup>
  )
}

function InputGroupShowcase() {
  const domainId = useId()
  const noteId = useId()
  const [domain, setDomain] = useState("ui.shadcn.com")
  const [note, setNote] = useState("All 63 Base UI primitives verified.")
  const [posted, setPosted] = useState(false)

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field>
        <FieldLabel htmlFor={domainId}>Documentation origin</FieldLabel>
        <InputGroup>
          <InputGroupAddon align="inline-start">
            <InputGroupText>https://</InputGroupText>
          </InputGroupAddon>
          <InputGroupInput
            id={domainId}
            value={domain}
            onChange={(event) => setDomain(event.target.value)}
            placeholder="example.com"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label="Clear domain"
              onClick={() => setDomain("")}
            >
              <XIcon aria-hidden="true" />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>

      <Field>
        <FieldLabel htmlFor={noteId}>Changelog summary</FieldLabel>
        <InputGroup>
          <InputGroupTextarea
            id={noteId}
            rows={2}
            value={note}
            onChange={(event) => {
              setNote(event.target.value)
              setPosted(false)
            }}
            placeholder="Summarize changes…"
          />
          <InputGroupAddon align="block-end" className="justify-between">
            <InputGroupText>{`${note.length} chars`}</InputGroupText>
            <InputGroupButton
              variant="default"
              size="xs"
              onClick={() => setPosted(true)}
            >
              <SendIcon aria-hidden="true" data-icon="inline-start" />
              {posted ? "Posted" : "Post"}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </Field>
    </FieldGroup>
  )
}

function InputOtpShowcase() {
  const otpId = useId()
  const [code, setCode] = useState("4829")

  return (
    <FieldGroup className="w-full max-w-xs">
      <Field>
        <FieldLabel htmlFor={otpId}>Verification code</FieldLabel>
        <InputOTP
          id={otpId}
          maxLength={6}
          pattern={REGEXP_ONLY_DIGITS}
          value={code}
          onChange={setCode}
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} />
            <InputOTPSlot index={1} />
            <InputOTPSlot index={2} />
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            <InputOTPSlot index={3} />
            <InputOTPSlot index={4} />
            <InputOTPSlot index={5} />
          </InputOTPGroup>
        </InputOTP>
        <FieldDescription>
          {code.length === 6
            ? `Passcode ready: ${code}`
            : `Enter 6 digits (${code.length}/6).`}
        </FieldDescription>
      </Field>
    </FieldGroup>
  )
}

function LabelShowcase() {
  const handleId = useId()
  const [handle, setHandle] = useState("@base-ui")

  return (
    <div className="flex w-full max-w-xs flex-col gap-2">
      <Label htmlFor={handleId}>Maintainer handle</Label>
      <Input
        id={handleId}
        value={handle}
        onChange={(event) => setHandle(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        Clicking the label moves keyboard focus straight into the paired input.
      </p>
    </div>
  )
}

function RadioGroupShowcase() {
  const groupId = useId()
  const [cadence, setCadence] = useState<string>("stable")

  return (
    <FieldSet className="w-full max-w-sm">
      <FieldLegend variant="label">Release cadence</FieldLegend>
      <FieldDescription>
        Choose how frequently registry snapshots publish.
      </FieldDescription>
      <RadioGroup
        value={cadence}
        onValueChange={(next) => {
          if (typeof next === "string") {
            setCadence(next)
          }
        }}
      >
        {CADENCE_OPTIONS.map((option) => {
          const itemId = `${groupId}-${option.value}`
          return (
            <Field key={option.value} orientation="horizontal">
              <RadioGroupItem value={option.value} id={itemId} />
              <FieldContent>
                <FieldLabel htmlFor={itemId}>{option.label}</FieldLabel>
                <FieldDescription>{option.description}</FieldDescription>
              </FieldContent>
            </Field>
          )
        })}
      </RadioGroup>
    </FieldSet>
  )
}

function SliderShowcase() {
  const volumeLabelId = useId()
  const latencyLabelId = useId()
  const [volume, setVolume] = useState(64)
  const [latencyRange, setLatencyRange] = useState<readonly [number, number]>([
    20, 75,
  ])

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldTitle id={volumeLabelId}>Output volume</FieldTitle>
          <span className="font-mono text-xs text-muted-foreground">
            {`${volume}%`}
          </span>
        </div>
        <Slider
          aria-labelledby={volumeLabelId}
          min={0}
          max={100}
          step={1}
          value={[volume]}
          onValueChange={(next) => {
            if (Array.isArray(next)) {
              const first = next[0]
              if (typeof first === "number") {
                setVolume(first)
              }
            } else if (typeof next === "number") {
              setVolume(next)
            }
          }}
        />
      </Field>

      <Field>
        <div className="flex items-center justify-between gap-2">
          <FieldTitle id={latencyLabelId}>Target latency budget</FieldTitle>
          <span className="font-mono text-xs text-muted-foreground">
            {`${latencyRange[0]} ms – ${latencyRange[1]} ms`}
          </span>
        </div>
        <Slider
          aria-labelledby={latencyLabelId}
          min={0}
          max={100}
          step={5}
          value={[latencyRange[0], latencyRange[1]]}
          onValueChange={(next) => {
            if (
              Array.isArray(next) &&
              typeof next[0] === "number" &&
              typeof next[1] === "number"
            ) {
              setLatencyRange([next[0], next[1]])
            }
          }}
        />
      </Field>
    </FieldGroup>
  )
}

function SwitchShowcase() {
  const motionId = useId()
  const compactId = useId()
  const [reduceMotion, setReduceMotion] = useState(false)
  const [compactDensity, setCompactDensity] = useState(true)

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={motionId}>Reduced motion previews</FieldLabel>
          <FieldDescription>
            Disable transition animations inside interactive canvases.
          </FieldDescription>
        </FieldContent>
        <Switch
          id={motionId}
          checked={reduceMotion}
          onCheckedChange={setReduceMotion}
        />
      </Field>

      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor={compactId}>Compact density</FieldLabel>
          <FieldDescription>
            Use the small switch variant for dense toolbar preferences.
          </FieldDescription>
        </FieldContent>
        <Switch
          id={compactId}
          size="sm"
          checked={compactDensity}
          onCheckedChange={setCompactDensity}
        />
      </Field>
    </FieldGroup>
  )
}

function TextareaShowcase() {
  const notesId = useId()
  const [notes, setNotes] = useState(
    "Verified keyboard roving focus and semantic focus rings across all five Base UI styles.",
  )

  return (
    <FieldGroup className="w-full max-w-sm">
      <Field>
        <FieldLabel htmlFor={notesId}>Verification notes</FieldLabel>
        <Textarea
          id={notesId}
          rows={3}
          maxLength={240}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Document manual review notes…"
        />
        <FieldDescription>{`${notes.length} / 240 characters`}</FieldDescription>
      </Field>
    </FieldGroup>
  )
}

function ToggleShowcase() {
  const [bookmarked, setBookmarked] = useState(true)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Toggle aria-label="Toggle bold" defaultPressed>
        <BoldIcon aria-hidden="true" />
      </Toggle>
      <Toggle aria-label="Toggle italic">
        <ItalicIcon aria-hidden="true" />
      </Toggle>
      <Toggle
        variant="outline"
        pressed={bookmarked}
        onPressedChange={setBookmarked}
      >
        <BookmarkIcon aria-hidden="true" data-icon="inline-start" />
        {bookmarked ? "Bookmarked" : "Bookmark"}
      </Toggle>
    </div>
  )
}

function ToggleGroupShowcase() {
  const [alignment, setAlignment] = useState("left")
  const [formats, setFormats] = useState<string[]>(["bold"])

  return (
    <div className="flex flex-col items-center gap-3">
      <ToggleGroup
        aria-label="Text alignment"
        variant="outline"
        size="sm"
        spacing={0}
        value={[alignment]}
        onValueChange={(values) => {
          const next = values[0]
          if (typeof next === "string") {
            setAlignment(next)
          }
        }}
      >
        <ToggleGroupItem value="left" aria-label="Align left">
          <AlignLeftIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="Align center">
          <AlignCenterIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="right" aria-label="Align right">
          <AlignRightIcon aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>

      <ToggleGroup
        aria-label="Text formatting"
        variant="outline"
        size="sm"
        multiple
        value={formats}
        onValueChange={(values) =>
          setFormats(
            values.filter((item): item is string => typeof item === "string"),
          )
        }
      >
        <ToggleGroupItem value="bold" aria-label="Bold">
          <BoldIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Italic">
          <ItalicIcon aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="Underline">
          <UnderlineIcon aria-hidden="true" />
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}

export default function FormsFamilyPage() {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <FamilySection
        id="stock"
        title="Stock shadcn/ui Components"
        count={14}
        description="Official @shadcn Base UI form, input, and action primitives synced across all 5 visual styles."
      >
        <FamilyShowcaseCard slug="button">
          <ButtonShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="button-group">
          <ButtonGroupShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="checkbox">
          <CheckboxShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="field">
          <FieldShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="input">
          <InputShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="input-group">
          <InputGroupShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="input-otp">
          <InputOtpShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="label">
          <LabelShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="radio-group">
          <RadioGroupShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="slider">
          <SliderShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="switch">
          <SwitchShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="textarea">
          <TextareaShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="toggle">
          <ToggleShowcase />
        </FamilyShowcaseCard>

        <FamilyShowcaseCard slug="toggle-group">
          <ToggleGroupShowcase />
        </FamilyShowcaseCard>
      </FamilySection>
    </div>
  )
}
