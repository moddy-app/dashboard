import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  buttonClass,
  ButtonContent,
  Container,
  DiscordContext,
  DiscordMarkdown,
  Gallery,
  Media,
  Section,
} from "@/components/discord-message"
import { useDark } from "@/hooks/use-dark"
import { fillTemplate, type MessageValues } from "@/lib/social-message"
import type { SocialPlatform } from "@/types/api"

interface SocialMessagePreviewProps {
  platform: SocialPlatform
  /** Type de la publication d'exemple. */
  kind: string
  template: string
  accent: number
  avatar: boolean
  media: boolean
  limits: { message: number; description: number }
  /** Le compte suivi, quand on le connaît. */
  account?: { name: string; avatar: string | null }
}

const K = "modules.social_notifications"
const PROFILES: Record<SocialPlatform, string> = {
  youtube: "https://www.youtube.com/@lesgrandesmarees",
  twitch: "https://www.twitch.tv/lesgrandesmarees",
  bluesky: "https://bsky.app/profile/lesgrandesmarees.bsky.social",
  rss: "https://lesgrandesmarees.example",
  instagram: "https://www.instagram.com/lesgrandesmarees",
}
const POSTS: Partial<Record<string, string>> = {
  video: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
  short: "https://www.youtube.com/shorts/aqz-KE-bpKQ",
  article: "https://lesgrandesmarees.example/articles/grande-maree",
}

/** La notification avec une publication d'exemple, comme Discord la montre. */
export function SocialMessagePreview({ platform, kind, template, accent, avatar, media, limits, account }: SocialMessagePreviewProps) {
  const { t, i18n } = useTranslation()
  const dark = useDark()
  const [publishedAt] = useState(() => Math.floor(Date.now() / 1000) - 60)
  const text = useMemo(() => {
    const profile = PROFILES[platform]
    const url = POSTS[kind] ?? (platform === "youtube" ? "https://www.youtube.com/watch?v=aqz-KE-bpKQ" : profile)
    const values: MessageValues = {
      author: platform === "rss" ? "" : account?.name || t(`${K}.sample.author`),
      title: platform === "bluesky" ? "" : t(`${K}.sample.title.${kind}`),
      description: platform === "twitch" ? "" : t(`${K}.sample.description`),
      url,
      link: url,
      type: t(`${K}.notify.type.${kind}`),
      // Un live n'a pas encore de durée.
      duration: kind === "video" ? "12:34" : kind === "short" ? "0:42" : "",
      game: platform === "twitch" ? t(`${K}.sample.game`) : "",
      viewers: platform === "twitch" ? (1284).toLocaleString(i18n.language) : "",
      thumbnail: platform === "youtube" || platform === "twitch" ? "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg" : "",
      image: platform === "rss" ? "https://lesgrandesmarees.example/maree.jpg" : "",
      author_url: profile,
      platform: platform.charAt(0).toUpperCase() + platform.slice(1),
      timestamp: String(publishedAt),
    }
    return fillTemplate(template, values, limits)
  }, [platform, kind, template, limits, account?.name, publishedAt, t, i18n.language])

  const discord = useMemo(
    () => ({ roles: [], channels: [], user: { id: "", name: "" }, theme: dark ? ("dark" as const) : ("light" as const), interactive: false }),
    [dark]
  )
  const body = (
    <div className="d-markup d-text-display d-reduced">
      <DiscordMarkdown>{text}</DiscordMarkdown>
    </div>
  )

  return (
    <DiscordContext.Provider value={discord}>
      <div inert className={`dmsg ${dark ? "d-dark" : "d-light"} whitespace-normal`}>
        <div className="d-accessories d-v2">
          <Container accent={accent}>
            {avatar ? (
              <Section
                control={false}
                accessory={
                  <div className="d-thumbnail">
                    <Media url={account?.avatar ?? ""} empty={t(`${K}.preview.avatar`)} />
                  </div>
                }
              >
                {body}
              </Section>
            ) : (
              body
            )}
            {media && <Gallery cells={[<div key="media" className="d-cell"><Media url="" empty={t(`${K}.preview.media`)} /></div>]} />}
          </Container>
          <div className="d-action-row">
            <span className={buttonClass("secondary", false)}>
              <ButtonContent label={t(`${K}.notify.open.${kind}`)} emoji={null} link />
            </span>
          </div>
        </div>
      </div>
    </DiscordContext.Provider>
  )
}
