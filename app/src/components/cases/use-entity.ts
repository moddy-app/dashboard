import { useTranslation } from "react-i18next"

import { AutomodIcon, ExternalIcon, ServersIcon, SettingsIcon, StaffIcon } from "@/components/kit/icons"
import type { KitIcon, KitPerson } from "@/components/kit"
import { useGuildProfile, useUserProfile } from "@/hooks/useProfile"
import { getAvatarUrl, getGuildIconUrl } from "@/lib/auth"
import type { AuthorType, IssuerType, SubjectType } from "@/types/cases"

const ACTOR: Record<string, KitIcon> = {
  moddy_staff: StaffIcon,
  automod: AutomodIcon,
  system: SettingsIcon,
  external: ExternalIcon,
}

/** Nom et image de n'importe quel acteur d'un dossier. L'identifiant tant que le nom est inconnu. */
export function useEntity(
  kind: SubjectType | IssuerType | AuthorType | null | undefined,
  id: string | null | undefined
): KitPerson {
  const { t } = useTranslation()
  const isUser = kind === "discord_user" || kind === "moddy_user" || kind === "moddy_staff"
  const user = useUserProfile(isUser ? id : null)
  const guild = useGuildProfile(kind === "discord_guild" ? id : null)

  if (isUser && id) {
    const profile = user.data
    return {
      name: profile?.display_name ?? (user.loading ? "…" : id),
      image: profile ? getAvatarUrl(profile.user_id, profile.avatar, profile.avatar_url) : null,
    }
  }
  if (kind === "discord_guild" && id) {
    return {
      name: guild.data?.name ?? (guild.loading ? "…" : id),
      image: guild.data ? getGuildIconUrl(id, guild.data.icon) : null,
      icon: guild.data ? undefined : ServersIcon,
    }
  }
  const actor = kind && kind in ACTOR ? kind : "system"
  return { name: kind === "external" && id ? id : t(`cases.actor.${actor}`), icon: ACTOR[actor] }
}
