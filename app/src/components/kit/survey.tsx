import { useId, type ReactNode } from "react"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Person } from "@/components/kit/elements"
import { PageRoot } from "@/components/kit/page"
import { FullScreen } from "@/components/kit/reader"
import { space } from "@/components/kit/space"
import type { KitPerson } from "@/components/kit/types"
import { cn } from "@/lib/utils"

// Un formulaire à remplir par quelqu'un d'extérieur : une étape à la fois, hors
// du cadre. Ce ne sont pas des réglages, la question se lit donc au-dessus de
// sa réponse.

interface SurveyPageProps {
  /** Qui pose les questions : le serveur. */
  from?: KitPerson
  title: string
  description?: string
  /** Avancement, dès qu'il y a plusieurs étapes. */
  step?: { index: number; count: number }
  notice?: ReactNode
  children: ReactNode
  back?: { label: string; onClick: () => void }
  next?: { label: string; onClick: () => void; pending?: boolean; disabled?: boolean }
}

export function SurveyPage({ from, title, description, step, notice, children, back, next }: SurveyPageProps) {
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
          <header className={cn("flex flex-col gap-3", space.inset)}>
            <div className="flex items-center justify-between gap-4 text-muted-foreground">
              {from && <Person {...from} />}
              {step && step.count > 1 && (
                <span className="shrink-0 tabular-nums">{t("kit.survey.step", { index: step.index, count: step.count })}</span>
              )}
            </div>
            {step && step.count > 1 && <Progress value={(step.index / step.count) * 100} className="h-1.5" aria-label={t("kit.survey.progress")} />}
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl leading-9 font-medium text-balance">{title}</h1>
              {description && <p className="text-pretty whitespace-pre-line text-muted-foreground">{description}</p>}
            </div>
          </header>
          {notice}
          {children}
          {(back || next) && (
            <div className={cn("flex flex-wrap items-center justify-between gap-2", space.inset)}>
              {back ? (
                <Button type="button" variant="ghost" onClick={back.onClick} className="-ml-3">
                  {back.label}
                </Button>
              ) : (
                <span />
              )}
              {next && (
                <Button type="submit" disabled={next.disabled || next.pending}>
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
  maxLength?: number
}

const INPUT_TYPE: Record<string, string> = { date: "date", time: "time", datetime: "datetime-local" }

/** Une question et le contrôle de son type. */
export function QuestionField({ question, value, onChange, error, maxLength }: QuestionFieldProps) {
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
  const pills = (options: { value: string; label: string }[], square?: boolean) => (
    <ToggleGroup type="single" variant="outline" value={text} onValueChange={onChange} aria-labelledby={`${id}-label`} className="flex-wrap gap-2 shadow-none!">
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className={cn("rounded-full! border! font-normal data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground", square ? "size-10 p-0" : "min-w-20 px-4")}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )

  const control = () => {
    switch (type) {
      case "number":
        return input({ inputMode: "decimal", maxLength: 15, className: "max-w-44" })
      case "link":
        return input({ type: "url", inputMode: "url", placeholder: "https://", maxLength })
      case "date":
        return input({ type: INPUT_TYPE[format ?? "date"], className: "w-fit min-w-44" })
      case "yes_no":
        return pills([
          { value: "yes", label: t("common.yes") },
          { value: "no", label: t("common.no") },
        ])
      case "scale":
        return (
          <div className="flex w-fit max-w-full flex-col gap-2">
            {pills(Array.from({ length: question.max ?? 5 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })), true)}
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
          <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col">
            {choices.map((c, i) => (
              <label key={c} htmlFor={`${id}-${i}`} className="flex min-h-10 items-center gap-3">
                <Checkbox
                  id={`${id}-${i}`}
                  aria-invalid={invalid}
                  checked={picked.includes(c)}
                  onCheckedChange={(on) => onChange(choices.filter((o) => (o === c ? on === true : picked.includes(o))))}
                />
                {c}
              </label>
            ))}
          </div>
        ) : (
          <RadioGroup value={text} onValueChange={onChange} aria-labelledby={`${id}-label`} className="gap-0">
            {choices.map((c, i) => (
              <label key={c} htmlFor={`${id}-${i}`} className="flex min-h-10 items-center gap-3">
                <RadioGroupItem id={`${id}-${i}`} value={c} aria-invalid={invalid} />
                {c}
              </label>
            ))}
          </RadioGroup>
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
    <Field data-invalid={invalid} data-question="" className="gap-3 py-5">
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
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}
