import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { DiscordMentionProvider } from "@/components/discord-mention"
import { DiscordMessageBody } from "@/components/tickets/discord-message"
import { useGuildContext } from "@/contexts/GuildContext"
import { toPreview, type Draft } from "@/lib/custom-messages"
import type { TranscriptMessage } from "@/types/transcripts"

/** Le message tel que Discord l'affichera, rendu comme dans les transcripts. */
export function MessagePreview({ draft }: { draft: Draft }) {
  const { t } = useTranslation()
  const { channels, roles, user } = useGuildContext()

  const resolvers = useMemo(
    () => ({
      resolveRole: (id: string) => roles.find((r) => r.id === id)?.name ?? null,
      resolveChannel: (id: string) => channels.find((c) => c.id === id)?.name ?? null,
    }),
    [channels, roles]
  )

  const message: TranscriptMessage = {
    id: "preview",
    author_id: user.user_id,
    created_at: "",
    content: null,
    edited_at: null,
    attachments: [],
    embeds: [],
    components: [toPreview(draft)],
    stickers: [],
    reactions: [],
    pinned: false,
    reply_to: null,
    reference_preview: null,
    system_type: null,
    system_target: null,
  }

  return (
    <figure className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4">
      <figcaption className="text-xs font-medium text-muted-foreground">{t("messages.preview")}</figcaption>
      <DiscordMentionProvider {...resolvers}>
        {/* Les titres « # » gardent leur taille, comme dans Discord. */}
        <DiscordMessageBody
          message={message}
          className="[&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold"
        />
      </DiscordMentionProvider>
    </figure>
  )
}
