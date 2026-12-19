import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { useGuildContext } from "@/contexts/GuildContext"
import { getAvatarUrl } from "@/lib/auth"
import { imageColorHex, imagePalette } from "@/lib/welcome-image"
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
// mesure en pixels de cette bannière, ramenée à la largeur du conteneur (`cqw`,
// 10 px de bannière = 1 cqw), pour que l'aperçu garde les proportions de
// l'image réelle à toutes les tailles. Les valeurs sont celles de
// `tools/welcome_image.py`.
const CARD_INSET = 2.4 // marge autour de la carte (24 px)
const CARD_RADIUS = 2.8 // 28 px
const AVATAR_CENTER_X = 19 // 190 px
const AVATAR_SIZE = 20.4 // 204 px
const AVATAR_RING = 0.8 // 8 px
const TEXT_X = 34 // 340 px
const TEXT_RIGHT = 6.4 // 64 px
const CHIP_HEIGHT = 5.2
const CHIP_FONT = 2.6
const CHIP_PAD = 2
const NAME_FONT = 6.4
const NAME_HEIGHT = 7.2
const TEXT_FONT = 3.4
const TEXT_HEIGHT = 4
const STACK_GAP = 1
const IMAGE_VEIL = 100 / 255 // voile sombre sur une image, pour garder le texte lisible

const rgba = (hex: string, alpha: number) => {
  const value = parseInt(hex.slice(1), 16)
  return `rgb(${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255} / ${alpha})`
}

/** Couleur moyenne d'une image (`#RRGGBB`), ou `null` tant qu'elle n'est pas lue. */
function useAverageColor(url: string | null): string | null {
  const [average, setAverage] = useState<{ url: string; hex: string } | null>(null)
  useEffect(() => {
    if (!url) return
    let cancelled = false
    const img = new Image()
    img.onload = () => {
      if (cancelled) return
      try {
        const canvas = document.createElement("canvas")
        canvas.width = 1
        canvas.height = 1
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        ctx.drawImage(img, 0, 0, 1, 1)
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
        const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`
        setAverage({ url, hex })
      } catch {
        // Image illisible pour le canvas : l'aperçu garde la couleur par défaut.
      }
    }
    img.src = url
    return () => {
      cancelled = true
    }
  }, [url])
  return average && average.url === url ? average.hex : null
}

/**
 * Aperçu de l'image de bienvenue avec l'avatar de la personne connectée. Il suit
 * le même dessin Material que le bot (carte arrondie sur une surface teintée,
 * avatar, pastille, nom, texte, fond couleur ou image voilée), à la police près
 * et sans le rétrécissement automatique des textes trop longs.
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
  const average = useAverageColor(hasPicture ? backgroundUrl : null)
  const pal = useMemo(() => imagePalette(hasPicture && average ? average : colorHex), [hasPicture, average, colorHex])

  const ink = hasPicture ? "#FFFFFF" : pal.onContainer
  const inkVariant = hasPicture ? "#EBEBF0" : pal.onVariant
  const chipBackground = hasPicture ? "#FFFFFF" : pal.primary
  const chipInk = hasPicture ? "#1A1A1E" : pal.onPrimary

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
      style={{ backgroundColor: pal.surface }}
      role="img"
      aria-label={t("modules.welcome_channel.image.previewLabel", { name: displayName, text })}
    >
      <div
        className="absolute overflow-hidden"
        style={{
          inset: `${CARD_INSET}cqw`,
          borderRadius: `${CARD_RADIUS}cqw`,
          backgroundColor: pal.container,
          boxShadow: `0 0.6cqw 1.6cqw ${rgba(pal.shadow, 0.3)}`,
        }}
      >
        {hasPicture ? (
          <>
            <img src={backgroundUrl ?? undefined} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0" style={{ backgroundColor: `rgb(0 0 0 / ${IMAGE_VEIL})` }} />
          </>
        ) : (
          <>
            <span
              className="absolute rounded-full"
              style={{
                left: `${58 - CARD_INSET}cqw`,
                top: `${-17 - CARD_INSET}cqw`,
                width: "54cqw",
                height: "54cqw",
                backgroundColor: rgba(pal.primary, 46 / 255),
              }}
            />
            <span
              className="absolute rounded-full"
              style={{
                left: `${75 - CARD_INSET}cqw`,
                top: `${19 - CARD_INSET}cqw`,
                width: "21cqw",
                height: "21cqw",
                backgroundColor: rgba(pal.primary, 30 / 255),
              }}
            />
          </>
        )}
      </div>
      <img
        src={getAvatarUrl(user.user_id, user.avatar, user.avatar_url)}
        alt=""
        referrerPolicy="no-referrer"
        className="absolute top-1/2 -translate-y-1/2 rounded-full border-solid bg-muted object-cover"
        style={{
          boxSizing: "border-box",
          left: `${AVATAR_CENTER_X - AVATAR_SIZE / 2 - AVATAR_RING}cqw`,
          width: `${AVATAR_SIZE + 2 * AVATAR_RING}cqw`,
          aspectRatio: "1 / 1",
          borderWidth: `${AVATAR_RING}cqw`,
          borderColor: pal.surface,
          boxShadow: "0 0.5cqw 1.4cqw rgb(0 0 0 / 0.35)",
        }}
      />
      <div
        className="absolute top-1/2 flex -translate-y-1/2 flex-col items-start"
        style={{ left: `${TEXT_X}cqw`, maxWidth: `${100 - TEXT_X - TEXT_RIGHT}cqw`, gap: `${STACK_GAP}cqw` }}
      >
        <span
          className="inline-flex items-center font-bold"
          style={{
            height: `${CHIP_HEIGHT}cqw`,
            paddingInline: `${CHIP_PAD}cqw`,
            borderRadius: `${CHIP_HEIGHT / 2}cqw`,
            fontSize: `${CHIP_FONT}cqw`,
            lineHeight: 1,
            backgroundColor: chipBackground,
            color: chipInk,
          }}
        >
          {t("modules.welcome_channel.image.chip")}
        </span>
        <p
          className="max-w-full truncate font-bold"
          style={{ color: ink, fontSize: `${NAME_FONT}cqw`, height: `${NAME_HEIGHT}cqw`, lineHeight: `${NAME_HEIGHT}cqw` }}
        >
          {displayName}
        </p>
        <p
          className="max-w-full truncate font-bold"
          style={{ color: inkVariant, fontSize: `${TEXT_FONT}cqw`, height: `${TEXT_HEIGHT}cqw`, lineHeight: `${TEXT_HEIGHT}cqw` }}
        >
          {text}
        </p>
      </div>
    </div>
  )
}
