import { useId, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { OpenRowIcon } from "@/components/kit/icons"
import { InModal } from "@/components/kit/quiet"
import type { KitIcon, KitPrimaryAction } from "@/components/kit/types"
import { cn } from "@/lib/utils"

interface ModalProps {
  title: string
  description?: string
  onClose: () => void
  /** Absent quand un clic sur un `<ModalOption>` suffit. */
  submit?: KitPrimaryAction
  /** Assez large pour des `<Tiles>`. */
  wide?: boolean
  /** `<ModalText>`, `<ModalFields>`, `<ModalPreview>` ou `<Tiles>`. */
  children: ReactNode
}

/**
 * Une action courte, sans quitter la page : créer, ajouter, choisir. On écrit
 * d'abord, les réglages suivent dans un encadré. Ce qui se règle dans le temps
 * a sa page.
 */
export function Modal({ title, description, onClose, submit, wide, children }: ModalProps) {
  const { t } = useTranslation()
  return (
    <Dialog open onOpenChange={(open) => !open && !submit?.pending && onClose()}>
      <DialogContent
        data-kit-modal
        // Sans description, le lecteur d'écran ne doit pas en chercher une.
        {...(description ? {} : { "aria-describedby": undefined })}
        // Un clic à côté ne doit pas effacer ce qui vient d'être écrit.
        onInteractOutside={(e) => submit && e.preventDefault()}
        className={cn(
          "max-h-[calc(var(--app-height,100dvh)-2rem)] grid-rows-[minmax(0,1fr)] gap-0 overflow-hidden rounded-3xl bg-background p-0",
          wide ? "sm:max-h-[86vh] sm:max-w-[860px]" : "sm:max-h-[72vh] sm:max-w-[560px]"
        )}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            // Une fenêtre peut s'ouvrir depuis un formulaire : il ne part pas avec elle.
            e.stopPropagation()
            if (submit && !submit.disabled && !submit.pending) submit.onClick()
          }}
          className="flex min-h-0 flex-col"
        >
          <DialogHeader className="gap-1 pt-5 pr-14 pb-4 pl-8">
            <DialogTitle className="leading-6">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className={cn("flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto", submit ? "px-4 pt-0.5 pb-1" : "px-4 pt-0.5 pb-4")}>
            <InModal value={true}>{children}</InModal>
          </div>
          {submit && (
            <DialogFooter className="flex-row justify-end px-4 pt-3 pb-4">
              <Button type="button" variant="ghost" onClick={onClose} disabled={submit.pending}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={submit.disabled || submit.pending}>
                {submit.pending && <Spinner data-icon="inline-start" />}
                {submit.label}
              </Button>
            </DialogFooter>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}

interface ModalTextProps {
  /** Nom du champ, au-dessus. */
  label: string
  value: string
  onChange: (value: string) => void
  /** Ce qu'il faut écrire : c'est lui qui remplace le nom à l'écran. */
  placeholder: string
  maxLength?: number
  error?: string
  /** Complément facultatif : plus bas que le texte principal. */
  secondary?: boolean
}

/** Texte à écrire : le nom, puis un champ encadré qui grandit avec le texte. */
export function ModalText({ label, value, onChange, placeholder, maxLength, error, secondary }: ModalTextProps) {
  const id = useId()
  return (
    <Field data-invalid={error ? true : undefined} className="shrink-0 gap-2">
      <div className="flex items-baseline justify-between gap-4 px-4">
        <FieldLabel htmlFor={id} className="leading-5 font-normal text-foreground">
          {label}
        </FieldLabel>
        {/* La limite ne s'annonce que lorsqu'elle approche. */}
        {maxLength && value.length > maxLength * 0.9 && (
          <span className="text-xs text-muted-foreground tabular-nums">
            {value.length} / {maxLength}
          </span>
        )}
      </div>
      <Textarea
        id={id}
        aria-invalid={error ? true : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className={cn("bg-card px-4 py-3 leading-relaxed", secondary ? "min-h-16" : "min-h-24")}
      />
      {error && <FieldError className="px-4">{error}</FieldError>}
    </Field>
  )
}

/** Ce sur quoi on agit, en petit, avant de confirmer. */
export function ModalPreview({ children }: { children: ReactNode }) {
  return <div className="h-52 shrink-0 overflow-hidden rounded-2xl ring-1 ring-border/60">{children}</div>
}

interface ModalFieldsProps {
  /** Nom du groupe, seulement quand la fenêtre en a plusieurs. */
  title?: string
  /** Précision à droite du nom : « 2 sur 5 ». */
  note?: string
  children: ReactNode
}

/** Encadré d'une fenêtre, comme les cartes d'une page : des lignes de réglage, ou des `<ModalOption>`. */
export function ModalFields({ title, note, children }: ModalFieldsProps) {
  const card = <Card className="@container/card shrink-0 gap-0 divide-y rounded-2xl border px-4 py-0 shadow-none ring-0">{children}</Card>
  if (!title) return card
  return (
    <section aria-label={title} className="flex shrink-0 flex-col gap-2 pt-2">
      <div className="flex items-baseline justify-between gap-4 px-4">
        <h3 className="text-muted-foreground">{title}</h3>
        {note && <span className="text-xs text-muted-foreground tabular-nums">{note}</span>}
      </div>
      {card}
    </section>
  )
}

/** Un encadré qui charge. */
export function ModalSkeleton() {
  const { t } = useTranslation()
  return (
    <div role="status" aria-label={t("kit.loading")}>
      <ModalFields>
        {[0, 1].map((i) => (
          <div key={i} className="flex h-15 items-center justify-between gap-6">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-9 w-28 rounded-4xl" />
          </div>
        ))}
      </ModalFields>
    </div>
  )
}

interface ModalOptionProps {
  icon?: KitIcon
  label: string
  description?: string
  onClick: () => void
  /** Indisponible : grisé, `description` dit pourquoi. */
  disabled?: boolean
}

/** Un choix de la fenêtre : un clic suffit. */
export function ModalOption({ icon: Icon, label, description, onClick, disabled }: ModalOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group -mx-4 flex shrink-0 items-center gap-3 px-4 py-3 text-left outline-none hover:bg-muted focus-visible:bg-muted disabled:pointer-events-none disabled:opacity-50"
    >
      {Icon && <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="leading-5">{label}</span>
        {description && <span className="text-pretty text-muted-foreground">{description}</span>}
      </span>
      <OpenRowIcon aria-hidden className="size-4 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
    </button>
  )
}
