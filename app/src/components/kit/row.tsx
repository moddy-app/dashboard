import type { ReactNode } from "react"

import { Field, FieldContent, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { useInModal } from "@/components/kit/quiet"
import { space } from "@/components/kit/space"
import { cn } from "@/lib/utils"

// Interne au kit : la forme commune de toutes les lignes de réglage.

export interface RowProps {
  label: string
  /** Ce que le nom ne dit pas. Rien à ajouter : ne rien mettre. */
  description?: string
  error?: string
  disabled?: boolean
}

export interface FieldRowProps extends RowProps {
  id: string
  /** Le contrôle passe sous le texte quand la place manque. */
  wide?: boolean
  /** Passe aussi dessous, mais garde sa largeur naturelle à droite. */
  stack?: boolean
  children: ReactNode
}

export function FieldRow({ id, label, description, error, disabled, wide, stack, children }: FieldRowProps) {
  const inModal = useInModal()
  return (
    <Field
      orientation="horizontal"
      data-disabled={disabled || undefined}
      data-invalid={error ? true : undefined}
      className={cn(
        "justify-between gap-6 has-[>[data-slot=field-content]]:items-center",
        inModal ? "min-h-13 py-2" : space.row,
        (wide || stack) &&
          "@max-[480px]/card:flex-col @max-[480px]/card:gap-2 @max-[480px]/card:has-[>[data-slot=field-content]]:items-stretch"
      )}
    >
      <FieldContent className={cn("min-w-0", space.hint)}>
        <FieldLabel htmlFor={id} className="text-base leading-6 font-medium text-foreground">
          {label}
        </FieldLabel>
        {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
        {error && <FieldError>{error}</FieldError>}
      </FieldContent>
      <div className={cn("flex shrink-0 justify-end", wide && "w-56 @max-[480px]/card:w-full",
          stack && "@max-[480px]/card:w-full")}>{children}</div>
    </Field>
  )
}

export interface ValueRowProps<T> extends RowProps {
  value: T
  onChange: (value: T) => void
}
