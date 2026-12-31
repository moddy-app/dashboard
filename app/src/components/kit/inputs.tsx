import { useId, useState } from "react"
import { useTranslation } from "react-i18next"

import { EmojiPicker } from "@/components/pickers"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from "@/components/ui/input-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AddIcon, CloseIcon, TickIcon } from "@/components/kit/icons"
import { FieldRow, type RowProps, type ValueRowProps } from "@/components/kit/row"
import { space } from "@/components/kit/space"
import type { KitIcon } from "@/components/kit/types"
import { cn } from "@/lib/utils"

/* ------------------------------------------------------- nombres et durées */

/** Un champ vidé ou illisible vaut `NaN` : à la page de le signaler avec `error`. */
function parse(text: string): number {
  return text.trim() === "" ? NaN : Number(text.replace(",", "."))
}

interface NumberRowProps extends ValueRowProps<number> {
  min?: number
  max?: number
  /** Unité affichée après le nombre : « réactions », « jours ». */
  unit?: string
  /** Accepte les nombres à virgule. */
  decimal?: boolean
}

export function NumberRow({ value, onChange, min, max, unit, decimal, ...row }: NumberRowProps) {
  const id = useId()
  const [text, setText] = useState(() => (Number.isFinite(value) ? String(value) : ""))
  // Valeur changée ailleurs (« Annuler ») : le texte suit, sans gêner la frappe.
  const shown = Object.is(parse(text), value) ? text : Number.isFinite(value) ? String(value) : ""
  return (
    <FieldRow id={id} {...row}>
      <InputGroup className={unit ? "w-36" : "w-24"}>
        <InputGroupInput
          id={id}
          type="number"
          inputMode={decimal ? "decimal" : "numeric"}
          step={decimal ? "any" : undefined}
          min={min}
          max={max}
          value={shown}
          onChange={(e) => {
            setText(e.target.value)
            onChange(parse(e.target.value))
          }}
          disabled={row.disabled}
          aria-invalid={row.error ? true : undefined}
        />
        {unit && (
          <InputGroupAddon align="inline-end">
            <InputGroupText>{unit}</InputGroupText>
          </InputGroupAddon>
        )}
      </InputGroup>
    </FieldRow>
  )
}

const UNIT = { s: 1, min: 60, h: 3600, d: 86400 } as const
type DurationUnit = keyof typeof UNIT

function bestUnit(seconds: number, units: DurationUnit[]): DurationUnit {
  const fits = units.filter((u) => seconds > 0 && seconds % UNIT[u] === 0)
  return fits[fits.length - 1] ?? units[0]
}

interface DurationRowProps extends ValueRowProps<number> {
  /** Unités proposées, de la plus petite à la plus grande. */
  units?: DurationUnit[]
}

/** Durée libre, toujours en **secondes** dans `value`. */
export function DurationRow({ value, onChange, units = ["s", "min", "h"], ...row }: DurationRowProps) {
  const { t } = useTranslation()
  const id = useId()
  const [unit, setUnit] = useState<DurationUnit>(() => bestUnit(value, units))
  const [text, setText] = useState(() => (Number.isFinite(value) ? String(value / UNIT[unit]) : ""))

  const toSeconds = (raw: string, u: DurationUnit) => Math.round(parse(raw) * UNIT[u])
  const inSync = Object.is(toSeconds(text, unit), value)
  const shownUnit = inSync ? unit : bestUnit(value, units)
  const shown = inSync ? text : Number.isFinite(value) ? String(value / UNIT[shownUnit]) : ""

  const commit = (raw: string, u: DurationUnit) => {
    setText(raw)
    setUnit(u)
    onChange(toSeconds(raw, u))
  }

  return (
    <FieldRow id={id} {...row}>
      <div className="flex gap-2">
        <InputGroup className="w-20">
          <InputGroupInput
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            value={shown}
            onChange={(e) => commit(e.target.value, shownUnit)}
            disabled={row.disabled}
            aria-invalid={row.error ? true : undefined}
          />
        </InputGroup>
        <Select value={shownUnit} onValueChange={(u) => commit(shown, u as DurationUnit)} disabled={row.disabled}>
          <SelectTrigger aria-label={t("kit.unit")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end">
            {units.map((u) => (
              <SelectItem key={u} value={u}>
                {t(`kit.units.${u}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </FieldRow>
  )
}

/* ------------------------------------------------------------------ choix */

interface ChoiceRowProps<T extends string> extends ValueRowProps<T> {
  /** Deux à cinq choix courts, tous visibles. Au-delà : `SelectRow`. */
  options: {
    value: T
    label: string
    disabled?: boolean
    /** Seulement pour une image que l'on reconnaît, comme la pièce des Oddies. */
    icon?: KitIcon
  }[]
}

export function ChoiceRow<T extends string>({ value, onChange, options, ...row }: ChoiceRowProps<T>) {
  const id = useId()
  return (
    <FieldRow id={id} stack {...row}>
      <ToggleGroup
        id={id}
        type="single"
        variant="outline"
        value={value}
        // Recliquer sur le choix actif ne doit rien désélectionner.
        onValueChange={(next) => next && onChange(next as T)}
        disabled={row.disabled}
        aria-label={row.label}
        className="rounded-4xl @max-[480px]/card:w-full"
      >
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} disabled={o.disabled} className="font-normal first:rounded-l-4xl last:rounded-r-4xl @max-[480px]/card:flex-1">
            {o.icon && <o.icon aria-hidden data-icon="inline-start" />}
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldRow>
  )
}

interface SwatchRowProps<T extends string> extends ValueRowProps<T> {
  /** `color` est une donnée (la couleur d'un bouton Discord), pas un ton du dashboard. */
  options: { value: T; label: string; color: string }[]
}

/** Deux à cinq couleurs imposées, à voir plutôt qu'à lire. Une couleur libre passe par `ColorRow`. */
export function SwatchRow<T extends string>({ value, onChange, options, ...row }: SwatchRowProps<T>) {
  const id = useId()
  return (
    <FieldRow id={id} {...row}>
      <ToggleGroup id={id} type="single" value={value} onValueChange={(next) => next && onChange(next as T)} disabled={row.disabled} aria-label={row.label} className="gap-2.5">
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            aria-label={o.label}
            title={o.label}
            style={{ backgroundColor: o.color }}
            className="size-7 min-w-0 rounded-full p-0! text-white ring-offset-2 ring-offset-card transition-[scale,box-shadow] duration-200 first:rounded-l-full last:rounded-r-full hover:scale-110 hover:text-white data-[state=on]:text-white data-[state=on]:ring-2 data-[state=on]:ring-ring"
          >
            {o.value === value && <TickIcon aria-hidden className="size-4 animate-in zoom-in-50" />}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FieldRow>
  )
}

interface EmojiRowProps extends ValueRowProps<string | null> {
  /** Le champ refuse les émojis personnalisés du serveur. */
  unicodeOnly?: boolean
  optional?: boolean
  placeholder?: string
}

export function EmojiRow({ value, onChange, unicodeOnly, optional, placeholder, ...row }: EmojiRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} {...row}>
      <EmojiPicker
        id={id}
        value={value}
        onChange={onChange}
        unicodeOnly={unicodeOnly}
        allowNone={optional}
        placeholder={placeholder}
        disabled={row.disabled}
        aria-invalid={row.error ? true : undefined}
        align="end"
      />
    </FieldRow>
  )
}

interface CheckRowProps extends ValueRowProps<boolean> {
  /** Précision courte : « Bientôt ». */
  tag?: string
}

/** Case d'une longue liste (événements, permissions). Un réglage seul passe par `SwitchRow`. */
export function CheckRow({ label, description, disabled, value, onChange, tag }: CheckRowProps) {
  const id = useId()
  return (
    <Field orientation="horizontal" data-disabled={disabled || undefined} className="min-h-11 items-center gap-3 py-2">
      <Checkbox id={id} checked={value} onCheckedChange={(next) => onChange(next === true)} disabled={disabled} />
      <FieldLabel htmlFor={id} className={cn("flex-1 flex-col items-start font-normal text-foreground", space.hint)}>
        {label}
        {description && <span className="text-muted-foreground">{description}</span>}
      </FieldLabel>
      {tag && <span className="shrink-0 text-xs text-muted-foreground">{tag}</span>}
    </Field>
  )
}

/* -------------------------------------------------------- liste de textes */

interface ChecksRowProps {
  /** Nom accessible du groupe ; le titre visible est celui de la section. */
  label: string
  options: { value: string; label: string; tag?: string }[]
  value: string[]
  onChange: (value: string[]) => void
  /** Il en faut une : la dernière cochée ne se décoche pas. */
  required?: boolean
}

/** Beaucoup de cases d'un même sujet : sur deux colonnes, pour rester courtes. */
export function ChecksRow({ label, options, value, onChange, required }: ChecksRowProps) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="grid gap-x-6 py-2 @[560px]/kit:grid-cols-2">
      {options.map((o) => (
        <label key={o.value} htmlFor={`${id}-${o.value}`} className="flex min-h-9 min-w-0 items-center gap-3 py-1.5">
          <Checkbox
            id={`${id}-${o.value}`}
            checked={value.includes(o.value)}
            disabled={required && value.length === 1 && value.includes(o.value)}
            onCheckedChange={(on) => onChange(on === true ? [...value, o.value] : value.filter((v) => v !== o.value))}
          />
          <span className="min-w-0">{o.label}</span>
          {o.tag && <span className="shrink-0 text-xs text-muted-foreground">{o.tag}</span>}
        </label>
      ))}
    </div>
  )
}

interface TextListRowProps extends RowProps {
  value: string[]
  onChange: (value: string[]) => void
  /** « Ajouter un motif ». */
  addLabel: string
  /** Nom accessible de chaque champ : « Motif 2 ». */
  itemLabel: (index: number) => string
  removeLabel: string
  placeholder?: string
  max?: number
  maxLength?: number
  /** Lignes en erreur. */
  invalid?: Set<number>
}

export function TextListRow({
  label,
  description,
  error,
  disabled,
  value,
  onChange,
  addLabel,
  itemLabel,
  removeLabel,
  placeholder,
  max,
  maxLength,
  invalid,
}: TextListRowProps) {
  return (
    <Field data-disabled={disabled || undefined} className="gap-2 py-4">
      <div className={cn("flex flex-col", space.hint)}>
        <FieldTitle className="font-normal text-foreground">{label}</FieldTitle>
        {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
      </div>
      {value.map((text, index) => (
        <InputGroup key={index}>
          <InputGroupInput
            value={text}
            onChange={(e) => onChange(value.map((v, i) => (i === index ? e.target.value : v)))}
            placeholder={placeholder}
            maxLength={maxLength}
            disabled={disabled}
            aria-label={itemLabel(index)}
            aria-invalid={invalid?.has(index) || undefined}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              onClick={() => onChange(value.filter((_, i) => i !== index))}
              disabled={disabled}
              aria-label={removeLabel}
            >
              <CloseIcon />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      ))}
      {error && <FieldError>{error}</FieldError>}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => onChange([...value, ""])}
        disabled={disabled || (max !== undefined && value.length >= max)}
        // Le bouton a sa propre marge : c'est son contenu qui s'aligne.
        className="-ml-3 w-fit! self-start text-muted-foreground"
      >
        <AddIcon data-icon="inline-start" />
        {addLabel}
      </Button>
    </Field>
  )
}
