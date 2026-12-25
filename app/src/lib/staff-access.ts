/**
 * Accès aux onglets du panel staff, par rôle.
 *
 * Une seule table, lue par la sidebar (quels onglets afficher) et par la page
 * (quel contenu rendre). Avant, la page tenait ses propres listes et la sidebar
 * affichait tous les onglets : un Support qui arrivait sur `/staff` tombait sur
 * « Statistiques » (par défaut) sans y avoir droit et voyait une page vide.
 *
 * Ces listes ne sont qu'un confort d'affichage : c'est le backend qui décide
 * réellement de ce qu'un rôle peut lire.
 */

export type StaffTab =
  | "stats"
  | "analytics"
  | "guilds"
  | "users"
  | "cases"
  | "forms"
  | "automod_budget"
  | "team"

const ALL_LEADS = ["Dev", "Manager", "Supervisor_Mod", "Supervisor_Com", "Supervisor_Sup"]

/** Onglets dans l'ordre d'affichage, avec les rôles qui y accèdent. */
export const STAFF_TAB_ROLES: Record<StaffTab, readonly string[]> = {
  stats: ALL_LEADS,
  analytics: ALL_LEADS,
  guilds: ["Dev", "Manager", "Supervisor_Mod"],
  users: ["Dev", "Manager", "Supervisor_Mod", "Moderator"],
  cases: [...ALL_LEADS, "Moderator", "Support"],
  forms: ALL_LEADS,
  // Le budget IA est un réglage d'exploitation : mêmes rôles que la gestion des serveurs.
  automod_budget: ["Dev", "Manager", "Supervisor_Mod"],
  // Qui fait partie de l'équipe et avec quels droits : les Admins seulement.
  team: ["Admin"],
}

/** Le statut du bot (version, mémoire, latence) est réservé à la direction technique. */
export const CAN_ACCESS_BOT = ["Dev", "Manager"] as const

export const STAFF_TABS = Object.keys(STAFF_TAB_ROLES) as StaffTab[]

export function hasRole(staffRoles: readonly string[], allowed: readonly string[]): boolean {
  return staffRoles.some((role) => allowed.includes(role))
}

export function isStaffTab(value: string | null): value is StaffTab {
  return value !== null && (STAFF_TABS as string[]).includes(value)
}

export function canAccessStaffTab(staffRoles: readonly string[], tab: StaffTab): boolean {
  return hasRole(staffRoles, STAFF_TAB_ROLES[tab])
}

/** Onglets que ces rôles peuvent ouvrir, dans l'ordre d'affichage. */
export function allowedStaffTabs(staffRoles: readonly string[]): StaffTab[] {
  return STAFF_TABS.filter((tab) => canAccessStaffTab(staffRoles, tab))
}

/**
 * L'onglet à afficher pour `?tab=` : celui demandé s'il existe et s'il est
 * permis, sinon le premier permis. `null` quand le compte n'a droit à aucun.
 */
export function resolveStaffTab(staffRoles: readonly string[], requested: string | null): StaffTab | null {
  if (isStaffTab(requested) && canAccessStaffTab(staffRoles, requested)) return requested
  return allowedStaffTabs(staffRoles)[0] ?? null
}
