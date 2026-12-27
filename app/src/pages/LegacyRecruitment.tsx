import { Navigate, useLocation, useParams } from "react-router-dom"

/** Les anciennes adresses du recrutement mènent au module Équipe. */
export function LegacyRecruitment({ to, view }: { to: string; view: string }) {
  const { guildId } = useParams<{ guildId: string }>()
  const params = new URLSearchParams(useLocation().search)
  params.set("view", view)
  return <Navigate to={`/servers/${guildId}/${to}?${params}`} replace />
}
