import { useId, type ReactNode } from "react"
import { RadioGroup as RadioGroupPrimitive } from "radix-ui"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { Person, PersonAvatar, type Tone } from "@/components/kit/elements"
import { PageRoot } from "@/components/kit/page"
import { FullScreen } from "@/components/kit/reader"
import { space } from "@/components/kit/space"
import type { KitIcon, KitPerson } from "@/components/kit/types"
import { cn } from "@/lib/utils"

// Un formulaire à remplir par quelqu'un d'extérieur : une étape à la fois, hors
// du cadre. Ce ne sont pas des réglages, la question se lit donc au-dessus de
// sa réponse.

interface SurveyPageProps {
  /** Qui pose les questions : le serveur. */
  from?: KitPerson
  title: string
  description?: string
  /** Première page : le serveur se présente en grand, avec l'essentiel sous le titre. */
  cover?: { icon: KitIcon; label: string }[]
  /** Où en est la démarche, devant le titre. */
  mark?: { icon: KitIcon; tone: Tone }
  /** Avancement, dès qu'il y a plusieurs étapes. */
  step?: { index: number; count: number }
  notice?: ReactNode
  children: ReactNode
  back?: { label: string; onClick: () => void }
  next?: { label: string; onClick: () => void; pending?: boolean; disabled?: boolean }
}

const MARK_TONE: Record<Tone, string> = { neutral: "", info: "text-info", success: "text-success", warning: "text-warning", danger: "text-destructive" }

export function SurveyPage({ from, title, description, cover, mark, step, notice, children, back, next }: SurveyPageProps) {
  const { t } = useTranslation()
  return (
    <FullScreen>
      <PageRoot>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (next && !next.pending && !next.disabled) next.onClick()
          }}
          className={cn("mx-auto flex max-w-[640px] flex-col", space.page, space.header)}
        >
          <header className={cn("flex flex-col gap-6", space.inset)}>
            {cover && from ? (
              <PersonAvatar {...from} size="hero" />
            ) : (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-4 text-muted-foreground">
                  {from && <Person {...from} />}
                  {step && step.count > 1 && (
                    <span className="shrink-0 tabular-nums">{t("kit.survey.step", { index: step.index, count: step.count })}</span>
                  )}
                </div>
                {step && step.count > 1 && <Progress value={(step.index / step.count) * 100} className="h-1" aria-label={t("kit.survey.progress")} />}
              </div>
            )}
            <div className="flex flex-col gap-1">
              {cover && from && <p className="text-muted-foreground">{from.name}</p>}
              <h1 className="flex items-center gap-3 text-2xl leading-9 font-medium text-balance">
                {mark && <mark.icon aria-hidden className={cn("size-7 shrink-0", MARK_TONE[mark.tone])} />}
                {title}
              </h1>
              {description && <p className="text-pretty whitespace-pre-line text-muted-foreground">{description}</p>}
              {cover && cover.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                  {cover.map(({ icon: Icon, label }) => (
                    <li key={label} className="flex items-center gap-2">
                      <Icon aria-hidden className="size-4" />
                      {label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </header>
          {notice}
          {children}
          {(back || next) && (
            <div className={cn("flex flex-wrap items-center justify-between gap-2", space.inset)}>
              {back ? (
                <Button type="button" variant="ghost" size="lg" onClick={back.onClick} className="-ml-4">
                  {back.label}
                </Button>
              ) : (
                <span />
              )}
              {next && (
                <Button type="submit" size="lg" disabled={next.disabled || next.pending}>
                  {next.pending && <Spinner data-icon="inline-start" />}
                  {next.label}
                </Button>
              )}
            </div>
          )}
        </form>
      </PageRoot>
    </FullScreen>
  )
}

/** Les questions d'une étape, dans une seule carte. */
export function Questions({ children }: { children: ReactNode }) {
  return <Card className={cn("gap-0 divide-y py-0 shadow-xs ring-0", space.inset)}>{children}</Card>
}

const OPTION =
  "flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-2xl border border-input bg-input/30 px-4 py-2.5 leading-5 transition-colors hover:bg-input/50 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-primary/5"

interface SurveyCheckProps {
  label: string
  error?: string
  hint?: string
  value: boolean
  onChange: (value: boolean) => void
}

/** Ce que la personne certifie : toute la ligne se coche. */
export function SurveyCheck({ label, error, hint, value, onChange }: SurveyCheckProps) {
  const id = useId()
  return (
    <label htmlFor={id} className={cn("flex cursor-pointer items-center gap-4", space.row)}>
      <Checkbox id={id} checked={value} aria-invalid={error ? true : undefined} onCheckedChange={(on) => onChange(on === true)} />
      <span className={cn("flex min-w-0 flex-col", space.hint)}>
        <span className="text-base leading-6 font-medium">{label}</span>
        {(error || hint) && <span className={cn("leading-5", error ? "text-destructive" : "text-muted-foreground")}>{error ?? hint}</span>}
      </span>
    </label>
  )
}

export interface SurveyQuestion {
  type: "text" | "number" | "choice" | "yes_no" | "date" | "scale" | "link"
  format?: string | null
  label: string
  help?: string
  required: boolean
  choices?: string[]
  max?: number | null
  low?: string
  high?: string
}

interface QuestionFieldProps {
  question: SurveyQuestion
  value: string | string[]
  onChange: (value: string | string[]) => void
  error?: string
  /** Ce qui est accepté : « Entre 13 et 99 », « 34 / 100 caractères minimum ». L'erreur prend sa place. */
  hint?: string
  maxLength?: number
}

const TWO_COLUMNS = "@[400px]/question:grid-cols-2"
const INPUT_TYPE: Record<string, string> = { date: "date", time: "time", datetime: "datetime-local" }

/** Une question et le contrôle de son type. */
export function QuestionField({ question, value, onChange, error, hint, maxLength }: QuestionFieldProps) {
  const { t } = useTranslation()
  const id = useId()
  const { type, format, choices = [] } = question
  const text = typeof value === "string" ? value : ""
  const picked = Array.isArray(value) ? value : []
  const invalid = error ? true : undefined
  const grouped = type === "choice" || type === "yes_no" || type === "scale"

  const input = (props: React.ComponentProps<typeof Input>) => (
    <Input id={id} value={text} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} {...props} />
  )
  const single = (options: { value: string; label: string }[], short?: boolean) => (
    <RadioGroup value={text} onValueChange={onChange} aria-labelledby={`${id}-label`} className={cn("gap-2", short && TWO_COLUMNS)}>
      {options.map((o, i) => (
        <label key={o.value} htmlFor={`${id}-${i}`} className={OPTION}>
          <RadioGroupItem id={`${id}-${i}`} value={o.value} aria-invalid={invalid} className="focus-visible:ring-0" />
          <span className="min-w-0">{o.label}</span>
        </label>
      ))}
    </RadioGroup>
  )
  // Des choix courts tiennent à deux par ligne : la question reste à l'écran.
  const short = choices.length > 3 && choices.every((c) => c.length <= 24)

  const control = () => {
    switch (type) {
      case "number":
        return input({ inputMode: "decimal", maxLength: 15, className: "max-w-44" })
      case "link":
        return input({ type: "url", inputMode: "url", placeholder: "https://", maxLength })
      case "date":
        return input({ type: INPUT_TYPE[format ?? "date"], className: "max-w-60" })
      case "yes_no":
        return single(
          [
            { value: "yes", label: t("common.yes") },
            { value: "no", label: t("common.no") },
          ],
          true
        )
      case "scale":
        return (
          <div className="flex flex-col gap-2">
            <RadioGroupPrimitive.Root
              value={text}
              onValueChange={onChange}
              aria-labelledby={`${id}-label`}
              className={cn("grid auto-cols-fr gap-1.5 @[460px]/question:grid-flow-col", (question.max ?? 5) > 5 ? "grid-cols-5 @[460px]/question:grid-cols-none" : "grid-flow-col")}
            >
              {Array.from({ length: question.max ?? 5 }, (_, i) => String(i + 1)).map((n) => (
                <RadioGroupPrimitive.Item
                  key={n}
                  value={n}
                  className="h-11 rounded-2xl border border-input bg-input/30 text-base tabular-nums transition-colors outline-none hover:bg-input/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground"
                >
                  {n}
                </RadioGroupPrimitive.Item>
              ))}
            </RadioGroupPrimitive.Root>
            {(question.low || question.high) && (
              <div className="flex justify-between gap-6 text-muted-foreground">
                <span>{question.low}</span>
                <span className="text-right">{question.high}</span>
              </div>
            )}
          </div>
        )
      case "choice":
        return format === "multiple" ? (
          <div role="group" aria-labelledby={`${id}-label`} className={cn("grid gap-2", short && TWO_COLUMNS)}>
            {choices.map((c, i) => (
              <label key={c} htmlFor={`${id}-${i}`} className={OPTION}>
                <Checkbox
                  id={`${id}-${i}`}
                  aria-invalid={invalid}
                  checked={picked.includes(c)}
                  onCheckedChange={(on) => onChange(choices.filter((o) => (o === c ? on === true : picked.includes(o))))}
                  className="focus-visible:ring-0"
                />
                <span className="min-w-0">{c}</span>
              </label>
            ))}
          </div>
        ) : (
          single(choices.map((c) => ({ value: c, label: c })), short)
        )
      default:
        return format === "short" ? (
          input({ maxLength })
        ) : (
          <Textarea id={id} value={text} onChange={(e) => onChange(e.target.value)} maxLength={maxLength} aria-invalid={invalid} className="min-h-28" />
        )
    }
  }

  return (
    <Field data-invalid={invalid} data-question="" className="@container/question gap-3 py-6">
      <div className={cn("flex flex-col", space.hint)}>
        <FieldLabel id={`${id}-label`} htmlFor={grouped ? undefined : id} className="text-base leading-6 font-medium text-foreground">
          <span>
            {question.label}
            {!question.required && <span className="font-normal text-muted-foreground"> {t("kit.survey.optional")}</span>}
          </span>
        </FieldLabel>
        {question.help && <FieldDescription className="mt-0! leading-5">{question.help}</FieldDescription>}
      </div>
      {control()}
      {error ? <FieldError>{error}</FieldError> : hint && <FieldDescription className="mt-0! leading-5 tabular-nums">{hint}</FieldDescription>}
    </Field>
  )
}
