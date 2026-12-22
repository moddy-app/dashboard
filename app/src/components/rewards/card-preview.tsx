import { useId } from "react"
import { useTranslation } from "react-i18next"

import { useGuildContext } from "@/contexts/GuildContext"
import { getAvatarUrl, getDisplayName } from "@/lib/auth"
import type { CardConfig, CardShade } from "@/types/rewards"

// Reproduit la carte dessinée par Moddy (1200 × 420) : mêmes positions, mêmes
// opacités. Ses couleurs sont celles de l'image, pas du thème du dashboard.

const BASE = "#14151B"
const MUTED = "#BABDC9"
/** Assombrissement de l'image du serveur. */
const SHADES: Record<CardShade, number> = { light: 0.42, medium: 0.58, strong: 0.74 }
const CENTER = { x: 212, y: 210 }
/** Milieu de l'anneau. */
const RADIUS = 149
const TURN = 2 * Math.PI * RADIUS

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/** Éclaircie jusqu'à ressortir sur la carte sombre, comme le fait Moddy. */
function readable(hex: string): string {
  let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const toHex = () => `#${rgb.map((c) => c.toString(16).padStart(2, "0")).join("")}`
  while (luminance(toHex()) < 150) rgb = rgb.map((c) => Math.min(255, c + Math.floor((255 - c) / 8) + 1))
  return toHex()
}

interface RewardCardPreviewProps extends CardConfig {
  /** Couleur en hex, défaut appliqué. */
  accent: string
  image: string | null
  /** Nom du niveau, dans la couleur de la carte. */
  title?: string
  showUsername: boolean
  /** De 0 à 1. */
  progress: number
  badge?: string
  stats: { label: string; value: string }[]
  footer: string
}

/** Aperçu d'une carte de niveau ou de solde, au nom de la personne connectée. */
export function RewardCardPreview({
  card_background,
  card_shade,
  accent,
  image,
  title,
  showUsername,
  progress,
  badge,
  stats,
  footer,
}: RewardCardPreviewProps) {
  const { t } = useTranslation()
  const { user } = useGuildContext()
  const id = useId()
  const color = readable(accent)
  const avatar = getAvatarUrl(user.user_id, user.avatar, user.avatar_url)
  const scenery = card_background === "image" ? image : null
  const name = getDisplayName(user)
  const handle = showUsername && name.toLowerCase() !== user.username.toLowerCase() ? `@${user.username}` : ""
  // Largeur approchée d'un chiffre, pour espacer les colonnes comme Moddy.
  const size = stats.length > 2 ? 60 : 76
  const widths = stats.map((s) => Math.max(s.value.length * size * 0.6, s.label.length * 16))
  const left = widths.map((_, i) => 428 + widths.slice(0, i).reduce((sum, w) => sum + w + 76, 0))

  return (
    <svg viewBox="0 0 1200 420" role="img" aria-label={t("modules.rewards.card.preview")} className="block w-full font-bold">
      <defs>
        <clipPath id={`${id}-card`}>
          <rect width="1200" height="420" rx="44" />
        </clipPath>
        <clipPath id={`${id}-avatar`}>
          <circle cx={CENTER.x} cy={CENTER.y} r="130" />
        </clipPath>
        <filter id={`${id}-blur`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="60" />
        </filter>
        <radialGradient id={`${id}-glow`} gradientUnits="userSpaceOnUse" cx={CENTER.x} cy={CENTER.y} r="420">
          <stop offset="0" stopColor={color} stopOpacity="0.45" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-shade`}>
          <stop offset="0" stopColor={BASE} stopOpacity="0.27" />
          <stop offset="1" stopColor={BASE} stopOpacity="0.69" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}-card)`}>
        <rect width="1200" height="420" fill={BASE} />
        {scenery ? (
          <>
            <image href={scenery} width="1200" height="420" preserveAspectRatio="xMidYMid slice" />
            <rect width="1200" height="420" fill={BASE} opacity={SHADES[card_shade]} />
          </>
        ) : (
          <>
            {card_background !== "color" && (
              <image href={avatar} y="-390" width="1200" height="1200" opacity="0.34" filter={`url(#${id}-blur)`} />
            )}
            <rect width="1200" height="420" fill={`url(#${id}-glow)`} />
            <rect width="1200" height="420" fill={`url(#${id}-shade)`} />
          </>
        )}
        <circle cx={CENTER.x} cy={CENTER.y} r="158" fill="#000" opacity="0.35" />
        <circle cx={CENTER.x} cy={CENTER.y} r={RADIUS} fill="none" stroke="#fff" strokeOpacity="0.13" strokeWidth="18" />
        <circle
          cx={CENTER.x}
          cy={CENTER.y}
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={`${TURN * progress} ${TURN}`}
          transform={`rotate(-90 ${CENTER.x} ${CENTER.y})`}
        />
        <image href={avatar} x="82" y="80" width="260" height="260" clipPath={`url(#${id}-avatar)`} />
        {badge && (
          <>
            <rect x="158" y="334" width="108" height="52" rx="26" fill={color} stroke={BASE} strokeWidth="6" />
            <text x={CENTER.x} y="371" textAnchor="middle" fontSize="30" fill={luminance(color) > 120 ? BASE : "#fff"}>
              {badge}
            </text>
          </>
        )}
        <text x="428" y={title || handle ? 98 : 118} fontSize={name.length > 20 ? 44 : 60} fill="#fff">
          {name.length > 28 ? `${name.slice(0, 27)}…` : name}
        </text>
        <text x="428" y="142" fontSize="32">
          {title && <tspan fill={color}>{title}</tspan>}
          {handle && <tspan fill={MUTED}>{title ? `  ·  ${handle}` : handle}</tspan>}
        </text>
        {stats.map((stat, i) => (
          <g key={stat.label}>
            {i > 0 && <rect x={left[i] - 39.5} y="190" width="3" height="112" rx="1.5" fill="#fff" opacity="0.28" />}
            <text x={left[i]} y="210" fontSize="30" fill={MUTED}>
              {stat.label}
            </text>
            <text x={left[i]} y="296" fontSize={size} fill={i === 0 ? color : "#fff"}>
              {stat.value}
            </text>
          </g>
        ))}
        <text x="428" y="366" fontSize="34" fill="#fff">
          {footer}
        </text>
        <rect x="1" y="1" width="1198" height="418" rx="44" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="2" />
      </g>
    </svg>
  )
}
