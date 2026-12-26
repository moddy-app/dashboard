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
  options: 25,
  replies: 25,
  buttonUrl: 512,
  imageUrl: 2048,
  label: 80,
  optionLabel: 100,
  optionDescription: 100,
  placeholder: 150,
  templateName: 80,
} as const

export interface MessageImage {
  url: string
  description?: string
  spoiler?: boolean
}

export const REPLY_STYLES = ["secondary", "primary", "success", "danger"] as const
export type ReplyStyle = (typeof REPLY_STYLES)[number]

/** Le conteneur que répond un bouton ou une option, à la personne qui clique. */
export interface Reply {
  accent_color: number | null
  spoiler: boolean
  blocks: MessageBlock[]
}

/**
 * Un lien (`url` renseignée) ou un bouton à réponse (`url` nulle). En cours
 * d'édition, `reply` est gardée même en mode lien : changer d'avis ne perd rien.
 */
export interface MessageButton {
  key?: string
  label: string
  emoji: string | null
  url: string | null
  style?: ReplyStyle | null
  reply?: Reply | null
}

export interface SelectOption {
  key?: string
  label: string
  description: string
  emoji: string | null
  reply: Reply
}

/** `key` ne sert qu'à React et ne part pas à l'API. */
export type MessageBlock = { key?: string } & (
  | { type: "text"; content: string }
  | { type: "separator"; line: boolean; large: boolean }
  | { type: "gallery"; images: MessageImage[] }
  | { type: "section"; texts: string[]; thumbnail: MessageImage | null; button: MessageButton | null }
  | { type: "buttons"; buttons: MessageButton[] }
  | { type: "select"; placeholder: string; options: SelectOption[] }
)

export type BlockType = MessageBlock["type"]

export interface CustomMessage {
  accent_color: number | null
  spoiler: boolean
  blocks: MessageBlock[]
}

export interface Draft {
  accent_color: number | null
  spoiler: boolean
  blocks: MessageBlock[]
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
const nextKey = () => `k${++counter}`

export function newBlock(type: BlockType): MessageBlock {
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
    case "select":
      return { key, type, placeholder: "", options: [newOption()] }
  }
}

export function newReply(): Reply {
  return { accent_color: null, spoiler: false, blocks: [newBlock("text")] }
}

export function newButton(): MessageButton {
  return { key: nextKey(), label: "", url: "", emoji: null }
}

export function newOption(): SelectOption {
  return { key: nextKey(), label: "", description: "", emoji: null, reply: newReply() }
}

export function emptyDraft(): Draft {
  return { accent_color: null, spoiler: false, blocks: [newBlock("text")] }
}

/** Copie d'un message reçu, avec les clés dont l'éditeur a besoin à tous les niveaux. */
export function toDraft(message: CustomMessage): Draft {
  const button = (b: MessageButton): MessageButton => ({
    ...b,
    key: nextKey(),
    url: b.url ?? null,
    reply: b.reply ? toDraft(b.reply) : null,
  })
  return {
    accent_color: message.accent_color ?? null,
    spoiler: message.spoiler ?? false,
    blocks: message.blocks.map((source) => {
      const block = { ...structuredClone(source), key: nextKey() }
      if (block.type === "buttons") block.buttons = block.buttons.map(button)
      if (block.type === "section") block.button = block.button ? button(block.button) : null
      if (block.type === "select") {
        block.options = block.options.map((o) => ({ ...o, key: nextKey(), reply: toDraft(o.reply) }))
      }
      return block
    }),
  }
}

/** Ce qui part à l'API : sans les clés, et un bouton avec son seul mode. */
export function toMessage(draft: Draft): CustomMessage {
  const button = (b: MessageButton): MessageButton =>
    b.url !== null
      ? { label: b.label, emoji: b.emoji, url: b.url.trim() }
      : {
          label: b.label,
          emoji: b.emoji,
          url: null,
          style: b.style ?? "secondary",
          reply: toMessage(b.reply ?? newReply()),
        }
  return {
    accent_color: draft.accent_color,
    spoiler: draft.spoiler,
    blocks: draft.blocks.map((source) => {
      const block = { ...source }
      delete block.key
      if (block.type === "buttons") block.buttons = block.buttons.map(button)
      if (block.type === "section") block.button = block.button ? button(block.button) : null
      if (block.type === "select") {
        block.options = block.options.map((o) => ({
          label: o.label,
          description: o.description,
          emoji: o.emoji,
          reply: toMessage(o.reply),
        }))
      }
      return block
    }),
  }
}

export type IssueCode =
  | "url"
  | "button_empty"
  | "option_empty"
  | "text_empty"
  | "text_too_long"
  | "too_many_components"
  | "too_many_replies"
  | "block_count"

/**
 * Où est le problème : `""` le message entier, `"2"` un bloc, `"2:1/0"` le
 * premier bloc de la réponse du deuxième bouton (ou option) du troisième bloc,
 * `"2:1/"` cette réponse entière.
 */
export interface Issue {
  code: IssueCode
  path: string
}

const validUrl = (url: string, limit: number) =>
  url.length <= limit && /^https?:\/\/[^\s/]+\S*$/i.test(url.trim())

/** Les boutons d'un bloc, ou ses options : ce qui peut porter une réponse. */
function partsOf(block: MessageBlock): { url?: string | null; reply?: Reply | null }[] {
  if (block.type === "buttons") return block.buttons
  if (block.type === "section") return block.button ? [block.button] : []
  if (block.type === "select") return block.options.map((o) => ({ reply: o.reply }))
  return []
}

/** Les réponses du message, par `"<bloc>:<élément>"` comme le bot. */
export function repliesOf(draft: Draft): Map<string, Reply> {
  const replies = new Map<string, Reply>()
  draft.blocks.forEach((block, index) => {
    partsOf(block).forEach((part, item) => {
      if (part.reply && (part.url === undefined || part.url === null)) replies.set(`${index}:${item}`, part.reply)
    })
  })
  return replies
}

export function componentCount(draft: Draft): number {
  return draft.blocks.reduce((total, block) => {
    if (block.type === "section") return total + 1 + block.texts.length + 1
    if (block.type === "buttons") return total + 1 + block.buttons.length
    if (block.type === "select") return total + 2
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
  const add = (code: IssueCode, path: string) => {
    if (!issues.some((i) => i.code === code && i.path === path)) issues.push({ code, path })
  }

  const check = (message: Draft, prefix: string) => {
    if (message.blocks.length === 0 || message.blocks.length > LIMITS.blocks) add("block_count", prefix)
    message.blocks.forEach((block, index) => {
      const path = `${prefix}${index}`
      const button = (b: MessageButton, item: number) => {
        if (!b.label.trim() && !b.emoji) add("button_empty", path)
        if (b.url !== null) {
          if (!validUrl(b.url, LIMITS.buttonUrl)) add("url", path)
        } else if (b.reply) {
          check(b.reply, `${path}:${item}/`)
        }
      }
      if (block.type === "text" && !block.content.trim()) add("text_empty", path)
      if (block.type === "gallery" && block.images.some((i) => !validUrl(i.url, LIMITS.imageUrl))) add("url", path)
      if (block.type === "section") {
        if (block.texts.some((t) => !t.trim())) add("text_empty", path)
        if (block.thumbnail && !validUrl(block.thumbnail.url, LIMITS.imageUrl)) add("url", path)
        if (block.button) button(block.button, 0)
      }
      if (block.type === "buttons") block.buttons.forEach(button)
      if (block.type === "select") {
        block.options.forEach((option, item) => {
          if (!option.label.trim()) add("option_empty", path)
          check(option.reply, `${path}:${item}/`)
        })
      }
    })
    if (textLength(message) > LIMITS.text) add("text_too_long", prefix)
    if (componentCount(message) > LIMITS.components) add("too_many_components", prefix)
  }

  check(draft, "")
  if (repliesOf(draft).size > LIMITS.replies) add("too_many_replies", "")
  return issues
}

const previewButton = (b: MessageButton, action: string): TranscriptComponent => {
  const link = b.url !== null && b.url !== undefined
  return {
    kind: "button",
    label: [b.emoji, b.label.trim()].filter(Boolean).join(" ") || null,
    style: link ? "link" : (b.style ?? "secondary"),
    // Une adresse incomplète ne doit pas devenir un lien cliquable.
    url: link && validUrl(b.url as string, LIMITS.buttonUrl) ? (b.url as string).trim() : null,
    emoji: null,
    disabled: false,
    ...(link ? {} : { action }),
  }
}

const picture = (url: string) => (validUrl(url, LIMITS.imageUrl) ? url.trim() : null)

/** Le message tel que le rendu des transcripts sait le dessiner. */
export function toPreview(draft: Draft): TranscriptComponent {
  const components: TranscriptComponent[] = draft.blocks.flatMap((block, index): TranscriptComponent[] => {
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
              ? previewButton(block.button, `${index}:0`)
              : url
                ? { kind: "thumbnail", url, description: null, spoiler: block.thumbnail?.spoiler ?? false }
                : null,
          },
        ]
      }
      case "buttons":
        return [{ kind: "row", components: block.buttons.map((b, i) => previewButton(b, `${index}:${i}`)) }]
      case "select":
        return [
          {
            kind: "select",
            placeholder: block.placeholder.trim() || null,
            options: block.options.map((o, i) => ({
              label: [o.emoji, o.label.trim()].filter(Boolean).join(" ") || "…",
              description: o.description.trim() || null,
              action: `${index}:${i}`,
            })),
          },
        ]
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
