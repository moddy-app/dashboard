import type { TranscriptComponent } from "@/types/transcripts"

// Messages perso (MDY-233) : le format est celui du bot et du backend
// (`core/custommessages/model.py` côté bot). Une limite changée là-bas se
// reporte ici.

export const LIMITS = {
  blocks: 25,
  components: 30,
  text: 3800,
  images: 10,
  buttons: 5,
  sectionTexts: 3,
  buttonUrl: 512,
  imageUrl: 2048,
  label: 80,
  templateName: 80,
} as const

export interface MessageImage {
  url: string
  description?: string
  spoiler?: boolean
}

export interface LinkButton {
  label: string
  url: string
  emoji: string | null
}

export type MessageBlock =
  | { type: "text"; content: string }
  | { type: "separator"; line: boolean; large: boolean }
  | { type: "gallery"; images: MessageImage[] }
  | { type: "section"; texts: string[]; thumbnail: MessageImage | null; button: LinkButton | null }
  | { type: "buttons"; buttons: LinkButton[] }

export type BlockType = MessageBlock["type"]

export interface CustomMessage {
  accent_color: number | null
  spoiler: boolean
  blocks: MessageBlock[]
}

/** Bloc en cours d'édition : la clé ne sert qu'à React et ne part pas à l'API. */
export type EditorBlock = MessageBlock & { key: string }

export interface Draft {
  accent_color: number | null
  spoiler: boolean
  blocks: EditorBlock[]
}

export interface MessageTemplate {
  id: string
  name: string
  message: CustomMessage
  created_by: string
  created_at: string
  updated_at: string
}

export interface SentMessage {
  message_id: string
  channel_id: string
  author_id: string
  source: "command" | "dashboard"
  message: CustomMessage
  created_at: string
  updated_by: string | null
  updated_at: string | null
  url: string
}

let counter = 0
const nextKey = () => `block-${++counter}`

export function newBlock(type: BlockType): EditorBlock {
  const key = nextKey()
  switch (type) {
    case "text":
      return { key, type, content: "" }
    case "separator":
      return { key, type, line: true, large: false }
    case "gallery":
      return { key, type, images: [{ url: "" }] }
    case "section":
      return { key, type, texts: [""], thumbnail: { url: "" }, button: null }
    case "buttons":
      return { key, type, buttons: [newButton()] }
  }
}

export function newButton(): LinkButton {
  return { label: "", url: "", emoji: null }
}

export function emptyDraft(): Draft {
  return { accent_color: null, spoiler: false, blocks: [newBlock("text")] }
}

export function toDraft(message: CustomMessage): Draft {
  return {
    accent_color: message.accent_color ?? null,
    spoiler: message.spoiler ?? false,
    blocks: message.blocks.map((block) => ({ ...structuredClone(block), key: nextKey() })),
  }
}

export function toMessage(draft: Draft): CustomMessage {
  return {
    accent_color: draft.accent_color,
    spoiler: draft.spoiler,
    blocks: draft.blocks.map((block) => {
      const copy: Partial<EditorBlock> = { ...block }
      delete copy.key
      return copy as MessageBlock
    }),
  }
}

export type IssueCode =
  | "url"
  | "button_empty"
  | "text_empty"
  | "text_too_long"
  | "too_many_components"
  | "block_count"

export interface Issue {
  code: IssueCode
  /** Index du bloc fautif ; absent quand c'est le message entier. */
  block?: number
}

const validUrl = (url: string, limit: number) =>
  url.length <= limit && /^https?:\/\/[^\s/]+\S*$/i.test(url.trim())

export function componentCount(draft: Draft): number {
  return draft.blocks.reduce((total, block) => {
    if (block.type === "section") return total + 1 + block.texts.length + 1
    if (block.type === "buttons") return total + 1 + block.buttons.length
    return total + 1
  }, 1)
}

export function textLength(draft: Draft): number {
  return draft.blocks.reduce((total, block) => {
    if (block.type === "text") return total + block.content.trim().length
    if (block.type === "section") return total + block.texts.reduce((n, t) => n + t.trim().length, 0)
    return total
  }, 0)
}

/** Ce que le backend refuserait, dit avant l'envoi. */
export function validate(draft: Draft): Issue[] {
  const issues: Issue[] = []
  const add = (code: IssueCode, block?: number) => {
    if (!issues.some((i) => i.code === code && i.block === block)) issues.push({ code, block })
  }
  const button = (b: LinkButton, index: number) => {
    if (!b.label.trim() && !b.emoji) add("button_empty", index)
    if (!validUrl(b.url, LIMITS.buttonUrl)) add("url", index)
  }

  if (draft.blocks.length === 0 || draft.blocks.length > LIMITS.blocks) add("block_count")
  draft.blocks.forEach((block, index) => {
    if (block.type === "text" && !block.content.trim()) add("text_empty", index)
    if (block.type === "gallery") {
      if (block.images.some((i) => !validUrl(i.url, LIMITS.imageUrl))) add("url", index)
    }
    if (block.type === "section") {
      if (block.texts.some((t) => !t.trim())) add("text_empty", index)
      if (block.thumbnail && !validUrl(block.thumbnail.url, LIMITS.imageUrl)) add("url", index)
      if (block.button) button(block.button, index)
    }
    if (block.type === "buttons") block.buttons.forEach((b) => button(b, index))
  })
  if (textLength(draft) > LIMITS.text) add("text_too_long")
  if (componentCount(draft) > LIMITS.components) add("too_many_components")
  return issues
}

const previewButton = (b: LinkButton): TranscriptComponent => ({
  kind: "button",
  label: [b.emoji, b.label.trim()].filter(Boolean).join(" ") || null,
  style: "link",
  // Une adresse incomplète ne doit pas devenir un lien cliquable.
  url: validUrl(b.url, LIMITS.buttonUrl) ? b.url.trim() : null,
  emoji: null,
  disabled: false,
})

const picture = (url: string) => (validUrl(url, LIMITS.imageUrl) ? url.trim() : null)

/** Le message tel que le rendu des transcripts sait le dessiner. */
export function toPreview(draft: Draft): TranscriptComponent {
  const components: TranscriptComponent[] = draft.blocks.flatMap((block): TranscriptComponent[] => {
    switch (block.type) {
      case "text":
        return block.content.trim() ? [{ kind: "text", content: block.content }] : []
      case "separator":
        return [{ kind: "separator", divider: block.line, spacing: block.large ? "large" : "small" }]
      case "gallery": {
        const items = block.images
          .map((i) => ({ url: picture(i.url), description: i.description ?? null, spoiler: i.spoiler ?? false }))
          .filter((i) => i.url)
        return items.length ? [{ kind: "gallery", items }] : []
      }
      case "section": {
        const url = block.thumbnail ? picture(block.thumbnail.url) : null
        return [
          {
            kind: "section",
            content: block.texts
              .filter((t) => t.trim())
              .map((content) => ({ kind: "text", content })),
            accessory: block.button
              ? previewButton(block.button)
              : url
                ? { kind: "thumbnail", url, description: null, spoiler: block.thumbnail?.spoiler ?? false }
                : null,
          },
        ]
      }
      case "buttons":
        return [{ kind: "row", components: block.buttons.map(previewButton) }]
    }
  })
  return { kind: "container", accent_color: draft.accent_color, spoiler: draft.spoiler, components }
}

/** Première ligne lisible d'un message, pour les listes. */
export function summary(message: CustomMessage): string {
  for (const block of message.blocks) {
    const texts = block.type === "text" ? [block.content] : block.type === "section" ? block.texts : []
    for (const line of texts.join("\n").split("\n")) {
      const plain = line.replace(/^\s*(#{1,3}|-#|>{1,3}|[-*])\s+/, "").replace(/[*_~`|]+/g, "").trim()
      if (plain) return plain.length > 90 ? `${plain.slice(0, 89)}…` : plain
    }
  }
  return ""
}
