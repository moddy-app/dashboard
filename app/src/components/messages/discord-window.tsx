import type { ReactNode, Ref } from "react"
import { useTranslation } from "react-i18next"

import { channelIcon, DiscordIcon } from "@/components/discord-message"
import type { Channel } from "@/types/api"

interface DiscordWindowProps {
  theme: "dark" | "light"
  /** Le salon où ira le message ; absent, un salon sans nom choisi. */
  channel?: Channel
  /** Le salon autour du message : son nom en haut, son champ en bas. Pour l'essai seulement. */
  inChannel?: boolean
  /** Dans la barre du haut : « Réponse à … ». */
  header?: ReactNode
  bodyRef?: Ref<HTMLDivElement>
  children: ReactNode
}

/** Le fond de Discord, et son salon quand on essaie le message. */
export function DiscordWindow({ theme, channel, inChannel, header, bodyRef, children }: DiscordWindowProps) {
  const { t } = useTranslation()
  const name = channel?.name ?? t("messages.discord.channel")
  return (
    <div className={`dmsg d-window ${theme === "dark" ? "d-dark" : "d-light"}`}>
      {(header || inChannel) && (
        <div className="d-topbar">
          {header ?? (
            <>
              <DiscordIcon name={channelIcon(channel?.type)} size={24} />
              <strong>{name}</strong>
            </>
          )}
        </div>
      )}
      <div ref={bodyRef} className="d-body">
        {children}
      </div>
      {inChannel && (
        <div aria-hidden className="d-input">
          <span className="d-plus" />
          <span className="d-input-text">{t("messages.discord.input", { channel: name })}</span>
        </div>
      )}
    </div>
  )
}

/** On écrit ce que répond un bouton : de quoi revenir au message. */
export function ReplyHeader({ name, onBack }: { name: string; onBack: () => void }) {
  const { t } = useTranslation()
  return (
    <button type="button" className="d-back" onClick={onBack}>
      <DiscordIcon name="chevron-large" size={20} />
      <strong>{t("messages.replyTo", { name })}</strong>
    </button>
  )
}

/** « 27 décembre 2026 », entre deux jours de conversation. */
export function DayDivider() {
  const { i18n } = useTranslation()
  return (
    <div className="d-day">
      <span>{new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(new Date())}</span>
    </div>
  )
}

/** Ce que Discord montre tout en haut d'un salon. */
export function ChannelStart({ channel }: { channel?: Channel }) {
  const { t } = useTranslation()
  const name = channel?.name ?? t("messages.discord.channel")
  return (
    <div className="d-start">
      <span className="d-start-icon">
        <DiscordIcon name={channelIcon(channel?.type)} size={42} />
      </span>
      <strong>{t("messages.discord.welcome", { channel: name })}</strong>
      <span>{t("messages.discord.start", { channel: name })}</span>
    </div>
  )
}
