import { useCallback } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"

/**
 * Un refus connu se dit avec ses mots ; le reste suit la gestion commune.
 * Renvoie le champ en cause (`blocks.0.buttons.1`), quand le bot le nomme.
 */
export function useMessageError() {
  const { t, i18n } = useTranslation()
  return useCallback(
    (error: unknown): string | null => {
      if (error instanceof ApiError && typeof error.detail === "string") {
        const key = `messages.errors.${error.detail}`
        if (i18n.exists(key)) {
          const { problem, role, field } = (error.body ?? {}) as Record<string, unknown>
          const why = typeof problem === "string" ? `messages.invalid.${problem}` : null
          toast.error(t(key, { role: typeof role === "string" ? role : "" }), {
            description: why && i18n.exists(why) ? t(why) : undefined,
          })
          return typeof field === "string" ? field : null
        }
      }
      handleSaveError(error, { title: t("messages.errors.generic") })
      return null
    },
    [t, i18n]
  )
}
