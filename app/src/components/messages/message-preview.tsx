import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { DiscordMentionProvider } from "@/components/discord-mention"
import { CloseIcon } from "@/components/kit/icons"
import { ComponentActionContext } from "@/components/tickets/component-actions"
import { DiscordMessageBody } from "@/components/tickets/discord-message"
import { Button } from "@/components/ui/button"
import { useGuildContext } from "@/contexts/GuildContext"
import { repliesOf, toPreview, type Draft } from "@/lib/custom-messages"
import type { TranscriptComponent, TranscriptMessage } from "@/types/transcripts"

// Les titres « # » gardent leur taille, comme dans Discord.
const HEADINGS =
  "[&_h1]:text-xl [&_h1]:font-semibold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold"

/**
 * Le message tel que Discord l'affichera, rendu comme dans les transcripts. Les
 * boutons à réponse et les menus s'essaient ici.
 */
export function MessagePreview({ draft }: { draft: Draft }) {
  const { t } = useTranslation()
  const { channels, roles, user } = useGuildContext()
  const [opened, setOpened] = useState<string | null>(null)
  const reply = opened ? repliesOf(draft).get(opened) : undefined

  const resolvers = useMemo(
    () => ({
      resolveRole: (id: string) => roles.find((r) => r.id === id)?.name ?? null,
      resolveChannel: (id: string) => channels.find((c) => c.id === id)?.name ?? null,
    }),
    [channels, roles]
  )

  const asMessage = (component: TranscriptComponent): TranscriptMessage => ({
    id: "preview",
    author_id: user.user_id,
    created_at: "",
    content: null,
    edited_at: null,
    attachments: [],
    embeds: [],
    components: [component],
    stickers: [],
    reactions: [],
    pinned: false,
    reply_to: null,
    reference_preview: null,
    system_type: null,
    system_target: null,
  })

  return (
    <figure className="flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4">
      <figcaption className="text-xs font-medium text-muted-foreground">{t("messages.preview")}</figcaption>
      <DiscordMentionProvider {...resolvers}>
        <ComponentActionContext.Provider value={setOpened}>
          <DiscordMessageBody message={asMessage(toPreview(draft))} className={HEADINGS} />
        </ComponentActionContext.Provider>
        {reply && (
          <div className="flex min-w-0 flex-col gap-2 border-t pt-3">
            <div className="flex items-center gap-2">
              <p className="min-w-0 flex-1 text-xs text-muted-foreground">{t("messages.replyOnlyYou")}</p>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={t("messages.closeReply")} onClick={() => setOpened(null)}>
                <CloseIcon />
              </Button>
            </div>
            <DiscordMessageBody message={asMessage(toPreview(reply))} className={HEADINGS} />
          </div>
        )}
      </DiscordMentionProvider>
    </figure>
  )
}
