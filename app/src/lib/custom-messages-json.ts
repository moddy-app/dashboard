import {
  LIMITS,
  REPLY_STYLES,
  type CollapsibleEntry,
  type CustomMessage,
  type MenuAction,
  type MessageBlock,
  type MessageButton,
  type MessageImage,
  type Reply,
  type ReplyStyle,
  type SelectOption,
} from "@/lib/custom-messages"

/**
 * Lecture d'un message collé en JSON : la même forme que celle envoyée à l'API.
 * Seule la structure est vérifiée ici, pour que l'éditeur ne reçoive rien qu'il
 * ne sache afficher ; le reste (adresses, textes vides, totaux) est dit par
 * l'éditeur, comme pour un message écrit à la main.
 */
export class JsonMessageError extends Error {
  readonly code: string
  /** Le champ en cause : `blocks.1.buttons.0.url`. */
  readonly path: string

  constructor(code: string, path = "") {
    super(path ? `${path}: ${code}` : code)
    this.code = code
    this.path = path
  }
}

type Fields = Record<string, unknown>

function fail(code: string, path: string): never {
  throw new JsonMessageError(code, path)
}

const join = (path: string, key: string | number) => (path ? `${path}.${key}` : String(key))

/** Un champ inconnu est refusé : le laisser tomber ferait perdre du contenu sans le dire. */
function object(value: unknown, path: string, keys: string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail("shape", path)
  const unknown = Object.keys(value).find((key) => !keys.includes(key))
  if (unknown !== undefined) fail("shape", join(path, unknown))
  return value as Fields
}

function string(value: unknown, path: string, max: number, fallback?: string): string {
  if (value === undefined && fallback !== undefined) return fallback
  if (typeof value !== "string") fail("shape", path)
  if (value.length > max) fail("value_too_long", path)
  return value
}

function boolean(value: unknown, path: string, fallback: boolean): boolean {
  if (value === undefined) return fallback
  if (typeof value !== "boolean") fail("shape", path)
  return value
}

function list<T>(value: unknown, path: string, max: number, read: (item: unknown, path: string) => T, code = "item_count"): T[] {
  if (!Array.isArray(value)) fail("shape", path)
  if (value.length === 0 || value.length > max) fail(code, path)
  return value.map((item, index) => read(item, join(path, index)))
}

function color(value: unknown, path: string): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 0xffffff) fail("shape", path)
  return value
}

const emoji = (value: unknown, path: string) =>
  value === undefined || value === null || value === "" ? null : string(value, path, 80)

function image(value: unknown, path: string): MessageImage {
  const data = object(value, path, ["url", "description", "spoiler"])
  return {
    url: string(data.url, join(path, "url"), LIMITS.imageUrl),
    description: string(data.description, join(path, "description"), 1024, ""),
    spoiler: boolean(data.spoiler, join(path, "spoiler"), false),
  }
}

function button(value: unknown, path: string, inReply: boolean): MessageButton {
  const data = object(value, path, ["label", "emoji", "url", "style", "reply", "menu"])
  if (data.menu !== undefined && data.menu !== null) {
    if (data.url || data.reply) fail("button_action", path)
    return {
      label: "",
      emoji: null,
      url: null,
      menu: list(data.menu, join(path, "menu"), LIMITS.actions, (item, at) => action(item, at, inReply)),
    }
  }
  const label = string(data.label, join(path, "label"), LIMITS.label, "")
  const icon = emoji(data.emoji, join(path, "emoji"))
  const isLink = data.url !== undefined && data.url !== null
  const answers = data.reply !== undefined && data.reply !== null
  if (isLink === answers) fail("button_action", path)
  if (isLink) return { label, emoji: icon, url: string(data.url, join(path, "url"), LIMITS.buttonUrl) }
  if (inReply) fail("reply_interactive", path)
  const style = data.style ?? "secondary"
  if (!REPLY_STYLES.includes(style as ReplyStyle)) fail("shape", join(path, "style"))
  return {
    label,
    emoji: icon,
    url: null,
    style: style as ReplyStyle,
    reply: reply(data.reply, join(path, "reply")),
  }
}

function action(value: unknown, path: string, inReply: boolean): MenuAction {
  const data = object(value, path, ["label", "description", "emoji", "danger", "url", "reply"])
  const base = {
    label: string(data.label, join(path, "label"), LIMITS.label),
    description: string(data.description, join(path, "description"), LIMITS.actionDescription, ""),
    emoji: emoji(data.emoji, join(path, "emoji")),
  }
  const isLink = data.url !== undefined && data.url !== null
  const answers = data.reply !== undefined && data.reply !== null
  if (isLink === answers) fail("button_action", path)
  if (isLink) return { ...base, danger: false, url: string(data.url, join(path, "url"), LIMITS.buttonUrl) }
  if (inReply) fail("reply_interactive", path)
  return {
    ...base,
    danger: boolean(data.danger, join(path, "danger"), false),
    url: null,
    reply: reply(data.reply, join(path, "reply")),
  }
}

function entry(value: unknown, path: string, inReply: boolean): CollapsibleEntry {
  const data = object(value, path, ["label", "description", "expanded", "blocks"])
  return {
    label: string(data.label, join(path, "label"), LIMITS.itemLabel),
    description: string(data.description, join(path, "description"), LIMITS.itemDescription, ""),
    expanded: boolean(data.expanded, join(path, "expanded"), false),
    blocks: list(
      data.blocks,
      join(path, "blocks"),
      LIMITS.blocks,
      (item, at) => block(item, at, inReply, true),
      "block_count"
    ),
  }
}

function option(value: unknown, path: string): SelectOption {
  const data = object(value, path, ["label", "description", "emoji", "reply"])
  return {
    label: string(data.label, join(path, "label"), LIMITS.optionLabel),
    description: string(data.description, join(path, "description"), LIMITS.optionDescription, ""),
    emoji: emoji(data.emoji, join(path, "emoji")),
    reply: reply(data.reply, join(path, "reply")),
  }
}

function block(value: unknown, path: string, inReply: boolean, folded = false): MessageBlock {
  const any = object(value, path, Object.keys((value ?? {}) as Fields))
  const text = (item: unknown, at: string) => string(item, at, LIMITS.text)
  switch (any.type) {
    case "text": {
      const data = object(value, path, ["type", "content"])
      return { type: "text", content: text(data.content, join(path, "content")) }
    }
    case "separator": {
      const data = object(value, path, ["type", "line", "large"])
      return {
        type: "separator",
        line: boolean(data.line, join(path, "line"), true),
        large: boolean(data.large, join(path, "large"), false),
      }
    }
    case "gallery": {
      const data = object(value, path, ["type", "images"])
      return { type: "gallery", images: list(data.images, join(path, "images"), LIMITS.images, image) }
    }
    case "section": {
      const data = object(value, path, ["type", "texts", "thumbnail", "button"])
      const thumbnail = data.thumbnail ? image(data.thumbnail, join(path, "thumbnail")) : null
      const accessory = data.button ? button(data.button, join(path, "button"), inReply) : null
      if ((thumbnail === null) === (accessory === null)) fail("section_accessory", path)
      return {
        type: "section",
        texts: list(data.texts, join(path, "texts"), LIMITS.sectionTexts, text),
        thumbnail,
        button: accessory,
      }
    }
    case "buttons": {
      const data = object(value, path, ["type", "buttons"])
      return {
        type: "buttons",
        buttons: list(data.buttons, join(path, "buttons"), LIMITS.buttons, (item, at) => button(item, at, inReply)),
      }
    }
    case "select": {
      if (inReply) fail("reply_interactive", path)
      const data = object(value, path, ["type", "placeholder", "options"])
      return {
        type: "select",
        placeholder: string(data.placeholder, join(path, "placeholder"), LIMITS.placeholder, ""),
        options: list(data.options, join(path, "options"), LIMITS.options, option),
      }
    }
    case "collapsible": {
      // Pas de repliable dans un repliable.
      if (folded) fail("shape", join(path, "type"))
      const data = object(value, path, ["type", "items"])
      return {
        type: "collapsible",
        items: list(data.items, join(path, "items"), LIMITS.items, (item, at) => entry(item, at, inReply)),
      }
    }
    default:
      return fail("shape", join(path, "type"))
  }
}

function container(value: unknown, path: string, inReply: boolean): Reply {
  const data = object(value, path, ["accent_color", "spoiler", "blocks"])
  return {
    accent_color: color(data.accent_color, join(path, "accent_color")),
    spoiler: boolean(data.spoiler, join(path, "spoiler"), false),
    blocks: list(
      data.blocks,
      join(path, "blocks"),
      LIMITS.blocks,
      (item, at) => block(item, at, inReply),
      "block_count"
    ),
  }
}

const reply = (value: unknown, path: string) => container(value, path, true)

export function parseMessage(source: string): CustomMessage {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    throw new JsonMessageError("syntax")
  }
  return container(value, "", false)
}
