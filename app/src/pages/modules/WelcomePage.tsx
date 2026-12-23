import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { Action, EmptyState, ItemRow, ModulePage, Section } from "@/components/kit"
import { AddIcon, MailIcon, MessageIcon } from "@/components/kit/icons"
import { MessageEditor } from "@/components/welcome/editor-views"
import { useWelcome } from "@/components/welcome/use-welcome"
import { WelcomeMessagePreview } from "@/components/welcome/welcome-preview"
import { useGuildContext } from "@/contexts/GuildContext"
import { WELCOME_KINDS, accentToHex, type WelcomeEntry, type WelcomeKind } from "@/lib/welcome"

const K = "modules.welcome_channel"

// Page Bienvenue : les messages dans un salon et le message privé, deux modules
// du bot réunis comme dans `/config`. `?message=<id>` ouvre un message,
// `?message=new-channel|new-dm` en crée un, `&view=image` règle son image.

const newId = (kind: WelcomeKind) => `new-${kind}`

export function WelcomePage() {
  const { t } = useTranslation()
  const { channels, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  const [searchParams, setSearchParams] = useSearchParams()
  const welcome = useWelcome()
  const { entries } = welcome

  const loading = isLoadingGuild || !isGuildReady
  const open = searchParams.get("message")
  const goTo = (place: "home" | "message" | "image", id = open) =>
    setSearchParams(place === "home" || !id ? {} : { message: id, ...(place === "image" ? { view: "image" } : {}) })

  const kinds: WelcomeKind[] = ["channel", "dm"]
  const kind = kinds.find((k) => open === newId(k) || entries[k].some((m) => m.id === open))
  const source = kind ? (entries[kind].find((m) => m.id === open) ?? null) : null
  if (!loading && !guildError && kind) {
    return <MessageEditor key={open} kind={kind} source={source} welcome={welcome} view={searchParams.get("view")} goTo={goTo} />
  }

  const titleOf = (m: WelcomeEntry) =>
    m.channel_id ? `# ${channels.find((c) => String(c.id) === m.channel_id)?.name ?? m.channel_id}` : t(`${K}.dmTitle`)

  return (
    <ModulePage
      moduleId={WELCOME_KINDS.channel.moduleId}
      loading={loading}
      error={guildError}
      onRetry={refreshGuildData}
      onReset={welcome.reset}
    >
      {kinds.map((k) => {
        const list = entries[k]
        const add = <Action label={t(`${K}.addMessage`)} icon={AddIcon} onClick={() => goTo("message", newId(k))} />
        const room = list.length < WELCOME_KINDS[k].max
        return (
          <Section
            key={k}
            title={t(`${K}.sections.${k}`)}
            description={t(`${K}.sections.${k}Hint`, { used: list.length, max: WELCOME_KINDS[k].max })}
            action={list.length > 0 && room && add}
          >
            {list.length === 0 ? (
              <EmptyState icon={k === "dm" ? MailIcon : MessageIcon} title={t(`${K}.empty.${k}`)} action={add} />
            ) : (
              list.map((m) => (
                <ItemRow
                  key={m.id}
                  accent={accentToHex(m.accent_color)}
                  title={titleOf(m)}
                  description={<WelcomeMessagePreview message={m.message} variant="row" />}
                  tag={m.image?.enabled ? t(`${K}.withImage`) : undefined}
                  enabled={m.enabled}
                  onEnabledChange={(enabled) => void welcome.toggle(k, m.id, enabled)}
                  pending={welcome.pendingId === m.id}
                  onOpen={() => goTo("message", m.id)}
                />
              ))
            )}
          </Section>
        )
      })}
    </ModulePage>
  )
}
