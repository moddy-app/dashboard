import { useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { DiscordContext } from "@/components/discord-message/context"
import { DiscordIcon } from "@/components/discord-message/icons"
import { DiscordEmoji } from "@/components/discord-message/markdown"

// Les pièces d'un message, avec la structure du client Discord. Portées de
// moddy/devtools/preview/components.py : elles ne décident d'aucun style, tout
// est dans styles/discord-message.css.

interface MessageProps {
  name: string
  avatar: string | null
  /** Moddy lui-même porte la coche ; un webhook n'a que « APP ». */
  verified: boolean
  time: string
  ephemeral?: boolean
  onDismiss?: () => void
  /** Ligne au-dessus du message : ce à quoi il répond. */
  replyTo?: ReactNode
  /** Rend le nom et l'image cliquables dans l'éditeur. */
  header?: (header: ReactNode, avatar: ReactNode) => ReactNode
  children: ReactNode
}

export function MessageFrame({ name, avatar, verified, time, ephemeral, onDismiss, replyTo, header, children }: MessageProps) {
  const { t } = useTranslation()
  const [broken, setBroken] = useState<string | null>(null)
  const picture = (
    <div className="d-avatar">
      {avatar && broken !== avatar ? (
        <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setBroken(avatar)} />
      ) : (
        <span className="d-no-avatar">{name.slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  )
  const line = (
    <div className="d-header">
      <span className="d-username">{name}</span>
      <span className="d-app-tag">
        {verified && <DiscordIcon name="check" className="d-verified" />}
        <span>APP</span>
      </span>
      <span className="d-clock">{time}</span>
    </div>
  )
  return (
    <div className={`d-message ${ephemeral ? "d-ephemeral" : ""}`}>
      {replyTo}
      <div className="d-row">
        {header ? (
          header(line, picture)
        ) : (
          <>
            {picture}
            {line}
          </>
        )}
        <div className="d-accessories">
          <div className="d-accessories d-v2">{children}</div>
        </div>
        {ephemeral && (
          <div className="d-ephemeral-notice">
            <DiscordIcon name="eye" size={16} /> {t("messages.discord.ephemeral")} •{" "}
            <button type="button" className="d-link" onClick={onDismiss} disabled={!onDismiss}>
              {t("messages.discord.dismiss")}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function Container({ accent, children }: { accent: number | null; children: ReactNode }) {
  const style = accent === null ? undefined : ({ "--accent": `#${accent.toString(16).padStart(6, "0")}` } as CSSProperties)
  return (
    <div className={`d-container ${accent === null ? "" : "d-accent"}`} style={style}>
      {children}
    </div>
  )
}

/** Contenu flouté jusqu'au clic. `off` : pas de spoiler, le contenu tel quel. */
export function Obscured({ on, className = "", children }: { on: boolean; className?: string; children: ReactNode }) {
  const { t } = useTranslation()
  const { interactive } = useContext(DiscordContext)
  const [shown, setShown] = useState(false)
  if (!on) return <>{children}</>
  const open = shown && interactive
  return (
    <div className={`d-obscured ${open ? "d-shown" : ""} ${className}`} onClick={interactive ? () => setShown(true) : undefined}>
      <div className="d-blurred">{children}</div>
      <span className="d-spoiler-label">{t("messages.discord.spoiler")}</span>
    </div>
  )
}

export function Separator({ line, large }: { line: boolean; large: boolean }) {
  return <div className={`d-separator ${line ? "d-divider" : ""} ${large ? "d-large" : ""}`} />
}

/** Sous cette largeur, une commande large laisse la moitié au texte. */
const LIMITED = 440

/** Un texte et ce qui est à sa droite : même mise en page que le client, qui la calcule aussi. */
export function Section({ control, accessory, children }: { control: boolean; accessory: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const text = root.querySelector<HTMLElement>(":scope > .d-section-text")
    const side = root.querySelector<HTMLElement>(":scope > .d-accessory")
    const gap = root.querySelector<HTMLElement>(":scope > .d-accessory-space")
    const sizer = root.querySelector<HTMLElement>(":scope > .d-sizer")
    if (!text || !side || !gap || !sizer) return
    const layout = () => {
      root.classList.remove("d-line", "d-below")
      root.classList.add("d-wrap")
      side.classList.remove("d-limited")
      const probe = text.cloneNode(true) as HTMLElement
      probe.style.cssText = "position:absolute;visibility:hidden;width:max-content"
      root.append(probe)
      // Une vignette est réduite : tout se mesure en pixels du message.
      const scale = root.offsetWidth ? root.getBoundingClientRect().width / root.offsetWidth || 1 : 1
      const size = (el: HTMLElement) => {
        const { width, height } = el.getBoundingClientRect()
        return { width: width / scale, height: height / scale }
      }
      const natural = Math.ceil(size(probe).width)
      probe.remove()
      const box = () => size(side)
      sizer.style.width = `${Math.ceil(natural + 12 + box().width)}px`
      if (root.offsetWidth < LIMITED && box().width > 200) side.classList.add("d-limited")
      if (control) {
        root.classList.replace("d-wrap", "d-line")
        if (size(text).height <= box().height) return
        root.classList.replace("d-line", "d-wrap")
      }
      gap.style.width = `${box().width}px`
      gap.style.height = `${box().height}px`
      root.classList.toggle("d-below", size(text).height > box().height)
      root.style.minHeight = `${box().height}px`
    }
    layout()
    // La largeur du message suit celle de l'écran, le texte change sous les doigts.
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(layout)
    })
    const outer = root.closest(".d-message")
    if (outer) observer.observe(outer)
    void document.fonts.ready.then(layout)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  })
  return (
    <div className="d-section">
      <div ref={ref} className="d-section-children d-wrap">
        <div className="d-accessory-space" />
        <div className="d-section-text">{children}</div>
        <div className="d-accessory">{accessory}</div>
        <div className="d-sizer" />
      </div>
    </div>
  )
}

/** Une image, ou la place qu'elle prendra. */
export function Media({ url, alt = "", empty }: { url: string; alt?: string; empty: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!/^https?:\/\/\S+$/i.test(url) || failed === url) {
    return (
      <div className="d-no-image">
        <span>{failed === url && url ? url.split("/").pop()?.slice(0, 40) : empty}</span>
      </div>
    )
  }
  return <img src={url} alt={alt} referrerPolicy="no-referrer" onError={() => setFailed(url)} draggable={false} />
}

/** La mosaïque de Discord, de 1 à 10 images. */
export function Gallery({ cells }: { cells: ReactNode[] }) {
  const count = cells.length
  if (count === 0) return null
  if (count === 1) return <div className="d-gallery d-single">{cells}</div>
  if (count === 2) {
    return (
      <div className="d-gallery">
        <div className="d-two">{cells}</div>
      </div>
    )
  }
  if (count === 3) {
    return (
      <div className="d-gallery">
        <div className="d-three">
          <div className="d-main">{cells[0]}</div>
          <div className="d-side">{cells.slice(1)}</div>
        </div>
      </div>
    )
  }
  if (count === 4) {
    return (
      <div className="d-gallery">
        <div className="d-four">{cells}</div>
      </div>
    )
  }
  const first = count % 3
  return (
    <div className="d-gallery">
      {first > 0 && <div className={first === 1 ? "d-wide" : "d-two"}>{cells.slice(0, first)}</div>}
      <div className="d-grid">{cells.slice(first)}</div>
    </div>
  )
}

export function ButtonContent({ label, emoji, link, waiting }: { label: string; emoji: string | null; link: boolean; waiting?: boolean }) {
  return (
    <span className={`d-button-content ${waiting ? "d-waiting" : ""}`}>
      {waiting && <Dots />}
      {emoji && <DiscordEmoji value={emoji} className={label ? "d-with-label" : ""} />}
      {label && <span className="d-button-label">{label}</span>}
      {link && <DiscordIcon name="launch" className="d-launch" size={16} />}
    </span>
  )
}

/** Les trois points de Discord pendant que le bot répond. */
export function Dots() {
  return (
    <span className="d-dots">
      <i />
      <i />
      <i />
    </span>
  )
}

export function FoldHeader({ label, description, open }: { label: string; description: string; open: boolean }) {
  return (
    <>
      <div className="d-fold-text">
        <div className="d-fold-label">{label}</div>
        {description && <div className="d-fold-description">{description}</div>}
      </div>
      <DiscordIcon name="chevron-large" className={open ? "" : "d-folded"} size={20} />
    </>
  )
}

/** Le contenu d'une partie repliable, qui se déplie au lieu d'apparaître. */
export function FoldPanel({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={`d-fold-room ${open ? "d-open" : ""}`} inert={!open}>
      <div>
        <div className="d-fold-panel">{children}</div>
      </div>
    </div>
  )
}
