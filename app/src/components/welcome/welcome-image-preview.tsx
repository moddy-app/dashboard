import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import { useGuildContext } from "@/contexts/GuildContext"
import { getAvatarUrl } from "@/lib/auth"
import { imageColorHex, imageTextColor } from "@/lib/welcome-image"
import { cn } from "@/lib/utils"
import type { WelcomeImage } from "@/types/api"

interface WelcomeImagePreviewProps {
  image: WelcomeImage
  /**
   * Image de fond à montrer quand le type est « image » : le fichier choisi, ou
   * l'image déjà stockée. `null` tant qu'il n'y en a pas.
   */
  backgroundUrl?: string | null
  className?: string
}

// La bannière du bot mesure 1000 × 360 ; chaque cote ci-dessous est la même
// mesure ramenée à la largeur du conteneur (`cqw`), pour que l'aperçu garde les
// proportions de l'image réelle à toutes les tailles.
const AVATAR_WIDTH = 19.2 // avatar 180 + anneau 2 × 6
const AVATAR_TOP = 6.1 // 22 / 360 de la hauteur
const NAME_Y = 70 // 252 / 360
const TEXT_Y = 86.7 // 312 / 360
const NAME_SIZE = 5.6 // police de 56 px
const TEXT_SIZE = 3.4 // police de 34 px
const IMAGE_VEIL = 0.47 // voile sombre sur une image, pour garder le texte lisible

/**
 * Aperçu de l'image de bienvenue avec l'avatar de la personne connectée. Il suit
 * le même dessin que le bot (fond, avatar rond, nom, texte, couleur du texte
 * selon le fond), à la police près.
 */
export function WelcomeImagePreview({ image, backgroundUrl = null, className }: WelcomeImagePreviewProps) {
  const { t } = useTranslation()
  const { guildDetail, user } = useGuildContext()

  const displayName = user.global_name || user.username
  const isPicture = image.background_type === "image"
  const hasPicture = isPicture && Boolean(backgroundUrl)
  // Une image attendue mais absente (pas encore choisie) retombe sur la couleur
  // prédéfinie par défaut, comme le bot quand la sienne est introuvable.
  const colorHex = isPicture ? imageColorHex({ ...image, background_type: "preset" }) : imageColorHex(image)
  const ink = hasPicture ? "#FFFFFF" : imageTextColor(colorHex)

  const text = useMemo(() => {
    const server = guildDetail?.name ?? t("modules.welcome_channel.image.previewServer")
    const template = image.text.trim() || t("modules.welcome_channel.image.defaultText", { server })
    return template
      .replaceAll("{user}", displayName)
      .replaceAll("{display_name}", displayName)
      .replaceAll("{username}", user.username)
      .replaceAll("{server}", server)
      .replaceAll("{member_count}", String(guildDetail?.member_count ?? 1))
  }, [image.text, guildDetail, displayName, user.username, t])

  return (
    <div
      className={cn("@container relative aspect-[1000/360] w-full overflow-hidden rounded-lg border", className)}
      style={{ backgroundColor: colorHex }}
      role="img"
      aria-label={t("modules.welcome_channel.image.previewLabel", { name: displayName, text })}
    >
      {hasPicture && (
        <>
          <img src={backgroundUrl ?? undefined} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0" style={{ backgroundColor: `rgb(0 0 0 / ${IMAGE_VEIL})` }} />
        </>
      )}
      <img
        src={getAvatarUrl(user.user_id, user.avatar, user.avatar_url)}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute left-1/2 -translate-x-1/2 rounded-full border-solid bg-muted object-cover"
        style={{
          width: `${AVATAR_WIDTH}%`,
          top: `${AVATAR_TOP}%`,
          aspectRatio: "1 / 1",
          borderWidth: "0.6cqw",
          borderColor: ink,
        }}
      />
      <p
        className="absolute left-1/2 w-[90%] -translate-x-1/2 -translate-y-1/2 truncate text-center font-bold leading-none"
        style={{ top: `${NAME_Y}%`, color: ink, fontSize: `${NAME_SIZE}cqw` }}
      >
        {displayName}
      </p>
      <p
        className="absolute left-1/2 w-[90%] -translate-x-1/2 -translate-y-1/2 truncate text-center font-semibold leading-none"
        style={{ top: `${TEXT_Y}%`, color: ink, fontSize: `${TEXT_SIZE}cqw`, opacity: 0.9 }}
      >
        {text}
      </p>
    </div>
  )
}
