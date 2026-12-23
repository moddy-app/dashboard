import type { TFunction } from "i18next"

import { customSanctionKey, pickLocalized } from "@/lib/automod"
import type { AutomodAiConfig, AutomodCatalog, AutomodCustomInfraction } from "@/types/api"

/** Une infraction telle qu'on la règle : du catalogue ou propre au serveur. */
export interface AutomodRule {
  /** Clé dans `sanctions` : id du catalogue ou `perso:<id>`. */
  key: string
  family: string
  name: string
  description?: string
  custom?: AutomodCustomInfraction
  banOnSight?: boolean
  profileActions?: string[]
  defaultProfileAction?: string
}

export function listRules(
  config: AutomodAiConfig,
  catalog: AutomodCatalog,
  lang: string,
  t: TFunction
): AutomodRule[] {
  return [
    ...catalog.infractions.map((i) => ({
      key: i.id,
      family: i.family as string,
      name: pickLocalized(i.name, lang) || i.id,
      description: pickLocalized(i.description, lang),
      banOnSight: i.ban_on_sight,
      profileActions: i.profile_actions,
      defaultProfileAction: i.default_action_profil,
    })),
    ...(config.infractions_perso ?? []).map((i) => ({
      key: customSanctionKey(i.id),
      family: "custom",
      name: i.nom.trim() || t("modules.automod_ai.custom.untitled"),
      custom: i,
    })),
  ]
}

export function familyLabel(id: string, catalog: AutomodCatalog, lang: string, t: TFunction): string {
  // « Personnalisées » seul n'aurait pas de sens hors de la liste du catalogue.
  if (id === "custom") return t("modules.automod_ai.scale.family_custom")
  return (
    pickLocalized(catalog.families.find((f) => f.id === id)?.name, lang) ||
    t(`modules.automod_ai.scale.family_${id}`, { defaultValue: id })
  )
}
