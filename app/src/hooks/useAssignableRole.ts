import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { useGuildContext } from '@/contexts/GuildContext'
import { altGuardRoles, botTopRolePosition, isRoleAboveBot } from '@/lib/altguard'
import type { Role } from '@/types/api'

/** Rôles que Moddy peut donner ; ceux au-dessus du sien restent visibles, avec la raison. */
export function useAssignableRole() {
  const { t } = useTranslation()
  const { roles, selectedGuildId } = useGuildContext()
  return useMemo(() => {
    const botTop = botTopRolePosition(roles)
    return {
      roles: altGuardRoles(roles, selectedGuildId),
      disabledReason: (role: Role) => (isRoleAboveBot(role, botTop) ? t('modules.auto_role.aboveBot') : null),
    }
  }, [roles, selectedGuildId, t])
}
