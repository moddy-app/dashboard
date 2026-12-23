import {
  DiscordProfilePreview,
  DiscordProfilePreviewSkeleton,
} from "@/components/discord-profile-preview"
import type { Guild } from "@/lib/auth"
import { isValidHex, type StyleDraft } from "@/lib/bot-customization"
import { fontSlug } from "@/lib/discord-name-styles"
import type { BotCustomizationLimits, BotProfile } from "@/types/api"

interface PreviewProps {
  nickname: string
  bio: string
  nameStyle: StyleDraft
  limits: BotCustomizationLimits
  avatarUrl: string | null
  bannerUrl: string | null
  /** Profil global du bot — valeurs de repli de chaque champ laissé vide. */
  botProfile: BotProfile | null
  /** Le profil global est encore en vol : afficher le squelette. */
  botProfileLoading: boolean
  /** Serveurs que l'utilisateur a en commun avec le bot. */
  mutualGuilds: Guild[]
}

/**
 * Rend le vrai popout de profil Discord. Chaque champ vide du module retombe
 * sur le profil **global** du bot (`GET /bot/profile`), exactement comme
 * Discord le fait quand aucune personnalisation de guilde ne s'applique.
 */
export function CustomizationPreview({
  nickname,
  bio,
  nameStyle,
  limits,
  avatarUrl,
  bannerUrl,
  botProfile,
  botProfileLoading,
  mutualGuilds,
}: PreviewProps) {
  // Tant que le profil global n'est pas arrivé, la carte afficherait des replis
  // faux (initiales au lieu de l'avatar, pas de bio) puis sauterait : squelette.
  if (botProfileLoading) return <DiscordProfilePreviewSkeleton />

  const fallbackName = botProfile?.username ?? "Moddy"

  // L'attribution est ajoutée par le bot **au moment où il écrit la bio de
  // serveur**. Sans bio de serveur, il n'écrit rien : Discord affiche la bio
  // globale du profil, telle quelle, sans attribution. L'aperçu doit donc la
  // taire dès qu'il retombe sur le profil global — sinon il promet une ligne
  // qui n'existera jamais sur Discord.
  const guildBio = bio.trim()

  return (
    <DiscordProfilePreview
      displayName={nickname.trim() || fallbackName}
      username={fallbackName}
      bio={guildBio || botProfile?.bio || ""}
      bioAttribution={guildBio ? limits.bio_attribution : null}
      avatarUrl={avatarUrl ?? botProfile?.avatar_url ?? null}
      bannerUrl={bannerUrl ?? botProfile?.banner_url ?? null}
      accentColor={botProfile?.accent_color ?? null}
      mutualGuilds={mutualGuilds}
      fontId={nameStyle.font_id}
      effectId={nameStyle.effect_id}
      gradientEffectId={limits.gradient_effect_id}
      colors={nameStyle.colors.filter(isValidHex)}
    />
  )
}

/** Nom d'une police, écrit dans cette police. */
export function FontSample({ id, name }: { id: number; name: string }) {
  return <span className={`dns-font-${fontSlug(id)}`}>{name}</span>
}
