import { DiscordMarkup } from "@/components/discord-markup"
import { EmojiGlyph } from "@/components/pickers"
import { MessageIcon, OpenRowIcon } from "@/components/kit/icons"
import type { TicketButtonStyle, TicketPanel } from "@/types/api"

/** Couleurs des boutons de Discord : une reproduction, pas un choix de design. */
const BUTTON: Record<TicketButtonStyle, string> = {
  primary: "#5865F2",
  secondary: "#4E5058",
  success: "#248046",
  danger: "#DA373C",
}

/** Boutons montrés avant « + 4 » : l'aperçu ne doit pas allonger la page. */
const MAX_BUTTONS = 5

interface PanelPreviewProps {
  panel: TicketPanel
  title: string
  description: string
  /** Texte du menu, pour un panneau en menu. */
  placeholder?: string
  /** Un seul bouton à la place des catégories : le message de contact par MP. */
  button?: string
}

/** Le panneau tel que les membres le voient dans Discord. */
export function PanelPreview({ panel, title, description, placeholder, button }: PanelPreviewProps) {
  const categories = panel.categories.filter((c) => c.enabled)
  return (
    <div className="flex min-w-0 flex-col gap-3 text-sm">
      <div className="flex flex-col gap-1">
        <p className="text-base leading-6 font-semibold">{title}</p>
        <div className="line-clamp-6 whitespace-pre-line leading-5 wrap-break-word [&_h1]:font-semibold [&_h2]:font-semibold [&_h3]:font-semibold">
          <DiscordMarkup text={description} />
        </div>
      </div>
      {button ? (
        <span
          className="flex h-8 w-fit max-w-full items-center gap-1.5 rounded-lg px-3 text-white"
          style={{ backgroundColor: BUTTON.primary }}
        >
          <MessageIcon aria-hidden className="size-4 shrink-0" />
          <span className="truncate">{button}</span>
        </span>
      ) : panel.style === "select" ? (
        <span className="flex h-9 max-w-80 items-center justify-between rounded-lg border bg-muted px-3 text-muted-foreground">
          <span className="truncate">{placeholder}</span>
          <OpenRowIcon aria-hidden className="size-4 shrink-0 rotate-90" />
        </span>
      ) : (
        categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {categories.slice(0, MAX_BUTTONS).map((c) => (
              <span
                key={c.id}
                className="flex h-8 max-w-48 items-center gap-1.5 rounded-lg px-3 text-white"
                style={{ backgroundColor: BUTTON[c.button_style] }}
              >
                {c.emoji && <EmojiGlyph value={c.emoji} className="size-4 shrink-0" />}
                <span className="truncate">{c.name}</span>
              </span>
            ))}
            {categories.length > MAX_BUTTONS && (
              <span className="flex h-8 items-center px-1 text-muted-foreground">+ {categories.length - MAX_BUTTONS}</span>
            )}
          </div>
        )
      )}
    </div>
  )
}
