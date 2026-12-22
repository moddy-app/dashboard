import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Spinner } from "@/components/ui/spinner"
import { FlatSections } from "@/components/kit/quiet"
import type { KitPrimaryAction } from "@/components/kit/types"

interface ModalProps {
  title: string
  description?: string
  onClose: () => void
  /** Absent quand un clic sur une ligne suffit (choisir un modèle). */
  submit?: KitPrimaryAction
  /** Des `<Section>`. */
  children: ReactNode
}

/**
 * Une action courte, sans quitter la page : créer, ajouter, choisir. Tout doit
 * tenir sans défiler sur un ordinateur. Ce qui se règle dans le temps a sa page.
 */
export function Modal({ title, description, onClose, submit, children }: ModalProps) {
  const { t } = useTranslation()
  return (
    <Dialog open onOpenChange={(open) => !open && !submit?.pending && onClose()}>
      <DialogContent
        // Sans description, le lecteur d'écran ne doit pas en chercher une.
        {...(description ? {} : { "aria-describedby": undefined })}
        // Un clic à côté ne doit pas effacer ce qui vient d'être écrit.
        onInteractOutside={(e) => submit && e.preventDefault()}
        className="max-h-[calc(var(--app-height,100dvh)-2rem)] grid-rows-[minmax(0,1fr)] overflow-hidden p-0 sm:max-w-lg"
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
          <DialogHeader className="gap-1 px-6 pt-6 pr-14 pb-2">
            <DialogTitle className="leading-6">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-4">
            <FlatSections value={true}>{children}</FlatSections>
          </div>
          {submit && (
            <DialogFooter className="px-6 pt-2 pb-6">
              <Button type="button" variant="outline" onClick={onClose} disabled={submit.pending}>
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
