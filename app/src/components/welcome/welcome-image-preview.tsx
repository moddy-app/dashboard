import { useEffect, useId, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { WelcomeMessagePreview, useWelcomeValues } from "@/components/welcome/welcome-preview"
import { useGuildContext } from "@/contexts/GuildContext"
import { getAvatarUrl } from "@/lib/auth"
import { CARD_BASE, CARD_MUTED, livelyColor, luminance, mix, readable } from "@/lib/card-color"
import { fillPlaceholders } from "@/lib/welcome"
import { imageColor } from "@/lib/welcome-image"
import type { WelcomeImage, WelcomeImageStyle } from "@/types/api"

// Reproduit l'image dessinée par Moddy (tools/welcome_image.py, 1200 × 420) :
// mêmes positions, mêmes opacités. Ses couleurs sont celles de l'image, pas du
// thème du dashboard. À resynchroniser quand le dessin du bot change.

const W = 1200
const H = 420
const TEXT_RIGHT = W - 64
const FONT = '"Google Sans", sans-serif'

/* ------------------------------------------------------------------ texte */

let ruler: CanvasRenderingContext2D | null = null

function textWidth(text: string, size: number, weight: number): number {
  ruler ??= document.createElement("canvas").getContext("2d")
  if (!ruler) return text.length * size * 0.55
  ruler.font = `${weight} ${size}px ${FONT}`
  return ruler.measureText(text).width
}

/** Réduit la taille jusqu'à tenir, puis coupe avec des points de suspension. */
function fit(text: string, max: number, min: number, room: number, weight: number) {
  for (let size = max; size >= min; size -= 2) if (textWidth(text, size, weight) <= room) return { text, size }
  let cut = text
  while (cut && textWidth(`${cut}…`, min, weight) > room) cut = cut.slice(0, -1)
  return { text: `${cut.trimEnd()}…`, size: min }
}

/** Coupe à l'espace qui équilibre le mieux deux lignes, si elles tiennent. */
function twoLines(text: string, size: number, room: number): string[] | null {
  const words = text.split(" ")
  let best: { width: number; lines: string[] } | null = null
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")]
    const width = Math.max(...lines.map((line) => textWidth(line, size, 500)))
    if (width <= room && (!best || width < best.width)) best = { width, lines }
  }
  return best && best.lines
}

interface WordsProps {
  name: string
  text: string
  x: number
  /** Milieu du bloc. */
  y: number
  room: number
  nameSize?: number
  centered?: boolean
  ink?: string
  muted?: string
  /** Petit titre au-dessus du pseudo. */
  label?: { text: string; color: string }
}

function Words({ name, text, x, y, room, nameSize = 76, centered, ink = "#ffffff", muted = CARD_MUTED, label }: WordsProps) {
  const lines: { text: string; size: number; weight: number; color: string; gap: number }[] = []
  if (label) lines.push({ ...fit(label.text, 30, 18, room, 700), weight: 700, color: label.color, gap: 0 })
  lines.push({ ...fit(name, nameSize, 40, room, 700), weight: 700, color: ink, gap: label ? 14 : 0 })
  if (text) {
    const halves = textWidth(text, 38, 500) > room * 1.12 ? twoLines(text, 34, room) : null
    if (halves) halves.forEach((line, i) => lines.push({ text: line, size: 34, weight: 500, color: muted, gap: i ? 8 : 18 }))
    else lines.push({ ...fit(text, 38, 26, room, 500), weight: 500, color: muted, gap: 18 })
  }
  const ends: number[] = []
  lines.forEach((line, i) => ends.push((ends[i - 1] ?? 0) + line.gap + line.size))
  const top = y - ends[ends.length - 1] / 2
  return (
    <>
      {lines.map((line, i) => (
        <text
          key={i}
          x={x}
          y={top + ends[i] - line.size * 0.15}
          fontSize={line.size}
          fontWeight={line.weight}
          fill={line.color}
          textAnchor={centered ? "middle" : undefined}
        >
          {line.text}
        </text>
      ))}
    </>
  )
}

/* ---------------------------------------------------------------- couleur */

/** Couleur vive d'une image ; `null` tant qu'elle charge, si elle est grise ou illisible. */
function useLivelyColor(src: string | null): string | null {
  const [found, setFound] = useState<{ src: string; color: string | null } | null>(null)
  useEffect(() => {
    if (!src) return
    let cancelled = false
    const image = new Image()
    // Sans autorisation du site d'origine, les pixels sont illisibles : on garde l'autre couleur.
    image.crossOrigin = "anonymous"
    image.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 48
      const ctx = canvas.getContext("2d", { willReadFrequently: true })
      if (cancelled || !ctx) return
      ctx.fillStyle = CARD_BASE
      ctx.fillRect(0, 0, 48, 48)
      ctx.drawImage(image, 0, 0, 48, 48)
      setFound({ src, color: livelyColor(ctx.getImageData(0, 0, 48, 48).data) })
    }
    image.src = src
    return () => {
      cancelled = true
    }
  }, [src])
  return found?.src === src ? found.color : null
}

/* ----------------------------------------------------------------- styles */

interface DrawProps {
  id: string
  avatar: string
  /** Fond envoyé, qui remplit la carte. */
  picture: string | null
  /** Couleur demandée, et la même assez claire pour un fond sombre. */
  seed: string
  accent: string
  name: string
  text: string
  badge: string
}

const Picture = ({ src }: { src: string }) => (
  <>
    <image href={src} width={W} height={H} preserveAspectRatio="xMidYMid slice" />
    <rect width={W} height={H} fill={CARD_BASE} opacity="0.58" />
  </>
)

/** Fond sombre : l'avatar flou, teinté et éclairé autour de `cx`, `cy`. */
function Scenery({ id, avatar, picture, seed, cx, cy }: DrawProps & { cx: number; cy: number }) {
  if (picture) return <Picture src={picture} />
  return (
    <>
      <defs>
        <filter id={`${id}-blur`} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="104" />
          <feColorMatrix type="saturate" values="1.4" />
        </filter>
        <radialGradient id={`${id}-light`} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r="395">
          {/* Adoucie aux deux bouts : ni le centre ni le bord ne se voient. */}
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map((at) => (
            <stop key={at} offset={at} stopColor={seed} stopOpacity={0.59 * (1 - at) ** 2 * (1 + 2 * at)} />
          ))}
        </radialGradient>
      </defs>
      <rect width={W} height={H} fill={mix(CARD_BASE, seed, 0.26)} />
      {/* Plus grande que la carte : le flou efface les bords. */}
      <image href={avatar} x="-100" y="-490" width={W + 200} height={W + 200} opacity="0.3" filter={`url(#${id}-blur)`} />
      <rect width={W} height={H} fill={CARD_BASE} opacity="0.27" />
      <rect width={W} height={H} fill={`url(#${id}-light)`} />
    </>
  )
}

function Ripples({ cx, cy, first, step, count }: { cx: number; cy: number; first: number; step: number; count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <circle key={i} cx={cx} cy={cy} r={first + i * step} fill="none" stroke="#fff" strokeWidth="2" opacity={0.12 * (1 - i / count)} />
  ))
}

const Border = () => (
  <rect x="1" y="1" width={W - 2} height={H - 2} rx="44" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="2" />
)

function Disc({ id, avatar, accent, cx, cy, r }: Pick<DrawProps, "id" | "avatar" | "accent"> & { cx: number; cy: number; r: number }) {
  return (
    <>
      <clipPath id={`${id}-disc`}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r} fill={mix(CARD_BASE, accent, 0.55)} />
      <image href={avatar} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#${id}-disc)`} />
    </>
  )
}

/** Ombre douce sous un disque. */
function Shadow({ id, cx, cy, r, opacity }: { id: string; cx: number; cy: number; r: number; opacity: number }) {
  return (
    <>
      <filter id={`${id}-shadow`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="20" />
      </filter>
      <circle cx={cx} cy={cy + 10} r={r} fill="#000" opacity={opacity} filter={`url(#${id}-shadow)`} />
    </>
  )
}

function Glow(p: DrawProps) {
  const { id, accent, badge } = p
  const [cx, cy] = [212, 210]
  const label = fit(badge, 30, 18, 230, 700)
  const half = Math.max(46, textWidth(label.text, label.size, 700) / 2 + 22)
  return (
    <>
      <defs>
        <linearGradient id={`${id}-ring`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mix(accent, "#ffffff", 0.45)} />
          <stop offset="1" stopColor={accent} />
        </linearGradient>
        <filter id={`${id}-halo`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="20" />
        </filter>
        {/* L'anneau s'interrompt autour de l'étiquette. */}
        <mask id={`${id}-gap`} maskUnits="userSpaceOnUse" x="0" y="0" width={W} height={H}>
          <rect width={W} height={H} fill="#fff" />
          <rect x={cx - half - 6} y="328" width={half * 2 + 12} height="64" rx="32" fill="#000" />
        </mask>
      </defs>
      <Scenery {...p} cx={cx} cy={cy} />
      <Ripples cx={cx} cy={cy} first={210} step={74} count={6} />
      <g mask={`url(#${id}-gap)`}>
        <circle cx={cx} cy={cy} r="158" fill="#000" opacity="0.35" />
        <circle cx={cx} cy={cy} r="149" fill="none" stroke={accent} strokeWidth="18" opacity="0.55" filter={`url(#${id}-halo)`} />
        <circle cx={cx} cy={cy} r="149" fill="none" stroke={`url(#${id}-ring)`} strokeWidth="18" />
        <Disc {...p} cx={cx} cy={cy} r={130} />
      </g>
      <Border />
      <rect x={cx - half} y="334" width={half * 2} height="52" rx="26" fill={accent} />
      <text
        x={cx}
        y={360 + label.size * 0.35}
        textAnchor="middle"
        fontSize={label.size}
        fontWeight="700"
        fill={luminance(accent) > 120 ? CARD_BASE : "#fff"}
      >
        {label.text}
      </text>
      <Words name={p.name} text={p.text} x={428} y={cy} room={TEXT_RIGHT - 428} />
    </>
  )
}

function Simple(p: DrawProps) {
  const [cx, cy] = [216, 210]
  const ink = !p.picture && luminance(p.seed) > 150 ? CARD_BASE : "#ffffff"
  return (
    <>
      {p.picture ? <Picture src={p.picture} /> : <rect width={W} height={H} fill={p.seed} />}
      <Shadow id={p.id} cx={cx} cy={cy} r={140} opacity={0.27} />
      <circle cx={cx} cy={cy} r="140" fill="#fff" />
      <Disc {...p} cx={cx} cy={cy} r={128} />
      <Words
        name={p.name}
        text={p.text}
        x={412}
        y={cy}
        room={TEXT_RIGHT - 412}
        ink={ink}
        muted={p.picture ? mix("#ffffff", CARD_BASE, 0.18) : mix(ink, p.seed, 0.22)}
      />
    </>
  )
}

function Centered(p: DrawProps) {
  const [cx, cy] = [W / 2, 140]
  return (
    <>
      <Scenery {...p} cx={cx} cy={cy} />
      <Ripples cx={cx} cy={cy} first={132} step={62} count={8} />
      <Border />
      <Shadow id={p.id} cx={cx} cy={cy} r={98} opacity={0.43} />
      <circle cx={cx} cy={cy} r="98" fill={p.accent} />
      <Disc {...p} cx={cx} cy={cy} r={88} />
      <Words name={p.name} text={p.text} x={cx} y={324} room={W - 160} nameSize={64} centered />
    </>
  )
}

function Portrait(p: DrawProps) {
  return (
    <>
      <clipPath id={`${p.id}-edge`}>
        <polygon points="0,0 436,0 352,420 0,420" />
      </clipPath>
      <Scenery {...p} cx={430} cy={210} />
      <polygon points="0,0 448,0 364,420 0,420" fill={p.accent} />
      <g clipPath={`url(#${p.id}-edge)`}>
        <rect width="436" height={H} fill={mix(CARD_BASE, "#ffffff", 0.12)} />
        <image href={p.avatar} y="-8" width="436" height="436" />
      </g>
      <Border />
      <Words
        name={p.name}
        text={p.text}
        x={492}
        y={210}
        room={TEXT_RIGHT - 492}
        label={{ text: p.badge, color: p.accent }}
      />
    </>
  )
}

const DRAW: Record<WelcomeImageStyle, (p: DrawProps) => ReactNode> = {
  glow: Glow,
  simple: Simple,
  centered: Centered,
  portrait: Portrait,
}

interface WelcomeImagePreviewProps {
  image: WelcomeImage
  /** Adresse du fond envoyé ou choisi. */
  picture: string | null
}

/** L'image de bienvenue telle que Moddy la dessinerait pour la personne connectée. */
export function WelcomeImagePreview({ image, picture }: WelcomeImagePreviewProps) {
  const { t } = useTranslation()
  const { user } = useGuildContext()
  const values = useWelcomeValues()
  const id = useId()
  const avatar = getAvatarUrl(user.user_id, user.avatar, user.avatar_url).replace(/\?size=\d+$/, "?size=512")
  const shown = image.background_type === "image" ? picture : null
  const lively = useLivelyColor(shown ?? (image.background_type === "avatar" ? avatar : null))
  // Une image grise éclaire en blanc, un avatar gris garde la couleur choisie.
  const seed = lively ?? (shown ? "#ffffff" : imageColor(image))
  const name = values.display_name
  // Sur une image, une mention n'est qu'un nom.
  const text = fillPlaceholders(image.text.trim() || t("modules.welcome_channel.image.defaultText"), { ...values, user: name })
  const Draw = DRAW[image.style] ?? Glow

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={t("modules.welcome_channel.image.preview")}
      className="block w-full"
    >
      <clipPath id={`${id}-card`}>
        <rect width={W} height={H} rx="44" />
      </clipPath>
      <g clipPath={`url(#${id}-card)`}>
        <Draw
          id={id}
          avatar={avatar}
          picture={shown}
          seed={seed}
          accent={readable(seed)}
          name={name}
          text={text}
          badge={t("modules.welcome_channel.image.badge")}
        />
      </g>
    </svg>
  )
}

interface WelcomePreviewProps {
  message: string
  /** Absente d'un message privé ; `enabled: false` = pas d'image. */
  image: WelcomeImage | null
  picture: string | null
}

/** Le message entier, image comprise, comme les membres le verront. */
export function WelcomePreview({ message, image, picture }: WelcomePreviewProps) {
  return (
    <div className="flex flex-col gap-3">
      <WelcomeMessagePreview message={message} variant="full" />
      {image?.enabled && <WelcomeImagePreview image={image} picture={picture} />}
    </div>
  )
}
