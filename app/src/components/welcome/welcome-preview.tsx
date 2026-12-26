import { useState } from "react"
import { useTranslation } from "react-i18next"

import { DiscordMarkup } from "@/components/discord-markup"
import { useGuildContext } from "@/contexts/GuildContext"
import { formatDiscordTimestamps } from "@/lib/discord-timestamps"
import { fillPlaceholders } from "@/lib/welcome"
import { cn } from "@/lib/utils"

/** Valeurs des variables, comme si la personne connectée venait de rejoindre. */
// eslint-disable-next-line react-refresh/only-export-components -- partagé avec l'aperçu de l'image
export function useWelcomeValues() {
  const { t } = useTranslation()
  const { guildDetail, user } = useGuildContext()
  const displayName = user.global_name || user.username
  return {
    server: guildDetail?.name ?? t("modules.welcome_channel.previewServer"),
    user: `@${displayName}`,
    display_name: displayName,
    username: user.username,
    member_count: String(guildDetail?.member_count ?? 1),
  }
}

interface WelcomeMessagePreviewProps {
  message: string
  /** `row` : résumé sur deux lignes d'une liste. `full` : message entier. */
  variant: "row" | "full"
}

/**
 * Aperçu rendu d'un message de bienvenue : variables remplacées, dates
 * lisibles, puis markdown Discord. L'heure est figée au montage (rendu pur).
 */
export function WelcomeMessagePreview({ message, variant }: WelcomeMessagePreviewProps) {
  const { i18n } = useTranslation()
  const values = useWelcomeValues()
  const [joinedAt] = useState(() => Date.now())

  const rendered = formatDiscordTimestamps(
    fillPlaceholders(message, { ...values, timestamp: String(Math.floor(joinedAt / 1000)) }),
    i18n.language,
    joinedAt
  )

  return (
    <div
      className={cn(
        "min-w-0 break-words [&_small]:block",
        variant === "row" && "line-clamp-2 text-sm leading-5 text-muted-foreground",
        variant === "full" && "text-sm leading-relaxed whitespace-pre-line",
        variant === "full"
          ? "[&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold"
          : "[&_h1]:text-sm [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:text-xs [&_h3]:font-semibold",
        "[&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-2",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono"
      )}
    >
      <DiscordMarkup text={rendered} />
    </div>
  )
}
