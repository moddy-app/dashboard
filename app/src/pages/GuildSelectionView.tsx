import { useState } from "react"
import { useTranslation } from "react-i18next"
import { useNavigate } from "react-router-dom"

import { Action, EmptyState, LauncherGrid, LauncherPage, LauncherTile, LinkRow, RefreshAction, Section, Status, Tag } from "@/components/kit"
import { AddIcon, CrownIcon, SearchIcon, ServersIcon } from "@/components/kit/icons"
import { SanctionNotice } from "@/components/violations/sanction-notice"
import { VerifiedBadge } from "@/components/verified-badge"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctions } from "@/contexts/SanctionContext"
import { useGuildAttributes } from "@/hooks/useGuildAttributes"
import { usePremiumGuilds } from "@/hooks/usePremiumGuilds"
import { getAvatarUrl, getDisplayName, getGuildIconUrl } from "@/lib/auth"
import { LEVEL_TONE } from "@/lib/sanctions"
import { resolveVerifiedKind } from "@/lib/verified"

const INVITE_URL = "https://discord.com/oauth2/authorize?client_id=1373916203814490194"
/** En dessous, tout se voit d'un coup d'œil : chercher serait plus long. */
const SEARCH_FROM = 7

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

export function GuildSelectionView() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { guilds, selectGuild, user, refreshGuildList, isRefreshingGuilds } = useGuildContext()
  const premiumIds = usePremiumGuilds()
  const attributes = useGuildAttributes()
  const { guildLevel, user: sanction } = useSanctions()
  const [query, setQuery] = useState("")

  const servers = guilds.map((g) => ({ id: String(g.id), name: g.name, icon: g.icon, level: guildLevel(String(g.id)) }))
  const found = servers.filter((s) => plain(s.name ?? "").includes(plain(query.trim())))
  const invite = () => window.open(INVITE_URL, "_blank", "noopener,noreferrer")
  const name = getDisplayName(user)
  const refresh = { label: t("teamSwitcher.refreshServers"), onClick: refreshGuildList, pending: isRefreshingGuilds }

  return (
    <LauncherPage
      person={{ name, image: getAvatarUrl(user.user_id, user.avatar, user.avatar_url) }}
      title={t("guildSelection.greeting", { name })}
      description={t(servers.length > 0 ? "guildSelection.description" : "guildSelection.descriptionEmpty")}
      search={
        servers.length >= SEARCH_FROM
          ? {
              value: query,
              onChange: setQuery,
              placeholder: t("guildSelection.search"),
              onSubmit: () => {
                const first = found.find((s) => s.level !== "suspended")
                if (query.trim() && first) selectGuild(first.id)
              },
            }
          : undefined
      }
    >
      <SanctionNotice />
      {servers.length === 0 ? (
        <EmptyState
          icon={ServersIcon}
          title={t("dashboard.noServer.title")}
          description={t("dashboard.noServer.description")}
          action={
            <>
              <Action icon={AddIcon} label={t("dashboard.noServer.addModdy")} onClick={invite} />
              <RefreshAction {...refresh} />
            </>
          }
        />
      ) : found.length === 0 ? (
        <EmptyState icon={SearchIcon} title={t("guildSelection.noMatch", { query: query.trim() })} />
      ) : (
        <LauncherGrid refresh={refresh}>
          {found.map(({ id, name: title, icon, level }) => {
            const kind = resolveVerifiedKind(attributes.get(id), undefined)
            const restricted = level === "suspended" || level === "limited"
            return (
              <LauncherTile
                key={id}
                title={title}
                image={getGuildIconUrl(id, icon)}
                mark={kind && <VerifiedBadge kind={kind} />}
                tag={
                  // Un avertissement ne verrouille rien : le signaler ici inquiéterait pour rien.
                  restricted ? (
                    <Status tone={LEVEL_TONE[level]} label={t(`violations.level.${level}`)} />
                  ) : (
                    // Un serveur officiel n'affiche rien de l'offre payante.
                    premiumIds.has(id) && kind !== "official" && <Tag icon={CrownIcon} label="Moddy Max" />
                  )
                }
                disabled={level === "suspended"}
                onOpen={() => selectGuild(id)}
              />
            )
          })}
        </LauncherGrid>
      )}

      <Section>
        {servers.length > 0 && (
          <LinkRow label={t("dashboard.noServer.addModdy")} description={t("guildSelection.addDescription")} onClick={invite} />
        )}
        <LinkRow label={t("cases.my.title")} description={t("guildSelection.casesDescription")} onClick={() => navigate("/cases")} />
        <LinkRow
          label={t("violations.title")}
          description={t("guildSelection.violationsDescription")}
          value={t(`violations.level.${sanction.level}`)}
          onClick={() => navigate("/violations")}
        />
      </Section>
    </LauncherPage>
  )
}
