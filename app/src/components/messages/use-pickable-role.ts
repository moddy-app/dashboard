import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { useAssignableRole } from "@/hooks/useAssignableRole"
import type { Role } from "@/types/api"

// Les permissions qu'un clic ne donne jamais (`_SENSITIVE`, côté bot dans
// services/custom_message_effects.py) : kick, ban, administrateur, salons,
// serveur, journal, messages, @everyone, pseudos, rôles, webhooks, émojis,
// événements, fils, exclusions temporaires.
const SENSITIVE = [1, 2, 3, 4, 5, 7, 13, 17, 27, 28, 29, 30, 33, 34, 40].reduce((mask, bit) => mask | (1n << BigInt(bit)), 0n)

const isSensitive = (role: Role) => {
  try {
    return (BigInt(role.permissions) & SENSITIVE) !== 0n
  } catch {
    return false
  }
}

/** Rôles qu'un bouton peut donner ; les autres restent visibles, avec la raison. */
export function usePickableRole() {
  const { t } = useTranslation()
  const { roles, disabledReason } = useAssignableRole()
  return useMemo(
    () => ({
      roles,
      disabledReason: (role: Role) => disabledReason(role) ?? (isSensitive(role) ? t("messages.effect.sensitive") : null),
    }),
    [roles, disabledReason, t]
  )
}
