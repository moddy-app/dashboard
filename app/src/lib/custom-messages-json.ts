import {
  BUTTON_STYLES,
  LIMITS,
  ROLE_MODES,
  type ButtonStyle,
  type CollapsibleEntry,
  type CustomMessage,
  type MenuAction,
  type MessageBlock,
  type MessageButton,
  type MessageContent,
  type MessageEffect,
  type MessageImage,
  type MessageSender,
  type RoleMode,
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
    description: string(data.description, join(path, "description"), LIMITS.imageDescription, ""),
    spoiler: boolean(data.spoiler, join(path, "spoiler"), false),
  }
}

function effect(value: unknown, path: string): MessageEffect {
  const any = object(value, path, Object.keys((value ?? {}) as Fields))
  const id = (item: unknown, at: string) => {
    const text = string(item, at, 20)
    // Vide : un choix encore à faire, que l'éditeur signalera.
    if (text === "") return text
    if (!/^\d{15,20}$/.test(text)) fail("effect_incomplete", at)
    return text
  }
  switch (any.type) {
    case "role": {
      const data = object(value, path, ["type", "mode", "role_ids"])
      const mode = data.mode ?? "toggle"
      if (!ROLE_MODES.includes(mode as RoleMode)) fail("shape", join(path, "mode"))
      return { type: "role", mode: mode as RoleMode, role_ids: Array.isArray(data.role_ids) && data.role_ids.length === 0 ? [] : list(data.role_ids, join(path, "role_ids"), LIMITS.effectRoles, id) }
    }
    case "message": {
      const data = object(value, path, ["type", "channel_id", "content"])
      return {
        type: "message",
        channel_id: id(data.channel_id, join(path, "channel_id")),
        content: string(data.content, join(path, "content"), LIMITS.effectText),
      }
    }
    case "ticket": {
      const data = object(value, path, ["type", "category"])
      return { type: "ticket", category: string(data.category, join(path, "category"), 80) }
    }
    default:
      return fail("shape", join(path, "type"))
  }
}

function effects(value: unknown, path: string): MessageEffect[] {
  if (value === undefined || value === null || (Array.isArray(value) && value.length === 0)) return []
  const all = list(value, path, LIMITS.effects, effect)
  for (const type of ["message", "ticket"]) if (all.filter((e) => e.type === type).length > 1) fail("effect_twice", path)
  return all
}

type Click = { url: string } | { url: null; reply: MessageContent | null; effects: MessageEffect[] }

/** Un lien, ou une réponse et / ou des effets ; jamais les deux. Aucun : l'éditeur le signalera. */
function click(data: Fields, path: string, inReply: boolean): Click {
  const done = effects(data.effects, join(path, "effects"))
  const answer = data.reply === undefined || data.reply === null ? null : content(data.reply, join(path, "reply"), true)
  const acts = answer !== null || done.length > 0
  if (typeof data.url === "string" && acts) fail("button_action", path)
  if (typeof data.url === "string") return { url: string(data.url, join(path, "url"), LIMITS.buttonUrl) }
  if (data.url !== undefined && data.url !== null) fail("shape", join(path, "url"))
  if (inReply && acts) fail("reply_interactive", path)
  return { url: null, reply: answer, effects: done }
}

function button(value: unknown, path: string, inReply: boolean): MessageButton {
  const data = object(value, path, ["label", "emoji", "url", "style", "reply", "effects", "disabled", "menu"])
  const disabled = boolean(data.disabled, join(path, "disabled"), false)
  if (data.menu !== undefined && data.menu !== null) {
    if (data.url || data.reply || (Array.isArray(data.effects) && data.effects.length > 0)) fail("button_action", path)
    return {
      label: "",
      emoji: null,
      url: null,
      disabled,
      menu: list(data.menu, join(path, "menu"), LIMITS.actions, (item, at) => action(item, at, inReply)),
    }
  }
  const style = data.style ?? "secondary"
  if (!BUTTON_STYLES.includes(style as ButtonStyle)) fail("shape", join(path, "style"))
  return {
    label: string(data.label, join(path, "label"), LIMITS.label, ""),
    emoji: emoji(data.emoji, join(path, "emoji")),
    style: style as ButtonStyle,
    disabled,
    ...click(data, path, inReply),
  }
}

function action(value: unknown, path: string, inReply: boolean): MenuAction {
  const data = object(value, path, ["label", "description", "emoji", "danger", "url", "reply", "effects"])
  return {
    label: string(data.label, join(path, "label"), LIMITS.label),
    description: string(data.description, join(path, "description"), LIMITS.actionDescription, ""),
    emoji: emoji(data.emoji, join(path, "emoji")),
    danger: boolean(data.danger, join(path, "danger"), false),
    ...click(data, path, inReply),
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
      (item, at) => block(item, at, inReply, "entry"),
      "block_count"
    ),
  }
}

function option(value: unknown, path: string): SelectOption {
  const data = object(value, path, ["label", "description", "emoji", "reply", "effects"])
  const done = click({ reply: data.reply, effects: data.effects }, path, false)
  return {
    label: string(data.label, join(path, "label"), LIMITS.optionLabel),
    description: string(data.description, join(path, "description"), LIMITS.optionDescription, ""),
    emoji: emoji(data.emoji, join(path, "emoji")),
    ...("reply" in done ? { reply: done.reply, effects: done.effects } : {}),
  }
}

function block(value: unknown, path: string, inReply: boolean, inside: "message" | "container" | "entry" = "message"): MessageBlock {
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
      if (inside === "entry") fail("shape", join(path, "type"))
      const data = object(value, path, ["type", "items"])
      return {
        type: "collapsible",
        items: list(data.items, join(path, "items"), LIMITS.items, (item, at) => entry(item, at, inReply)),
      }
    }
    case "container": {
      if (inside !== "message") fail("nested_container", path)
      const data = object(value, path, ["type", "accent_color", "spoiler", "blocks"])
      return { type: "container", ...frame(data, path), blocks: blocks(data.blocks, path, inReply, "container") }
    }
    default:
      return fail("shape", join(path, "type"))
  }
}

const frame = (data: Fields, path: string) => ({
  accent_color: color(data.accent_color, join(path, "accent_color")),
  spoiler: boolean(data.spoiler, join(path, "spoiler"), false),
})

const blocks = (value: unknown, path: string, inReply: boolean, inside: "message" | "container") =>
  list(value, join(path, "blocks"), LIMITS.blocks, (item, at) => block(item, at, inReply, inside), "block_count")

/** Un message ou une réponse. */
function content(value: unknown, path: string, inReply: boolean): MessageContent {
  const data = object(value, path, ["framed", "accent_color", "spoiler", "blocks", ...(inReply ? [] : ["sender"])])
  const framed = boolean(data.framed, join(path, "framed"), true)
  return {
    framed,
    ...frame(data, path),
    // Un cadre ne se met pas dans un autre cadre.
    blocks: blocks(data.blocks, path, inReply, framed ? "container" : "message"),
  }
}

function sender(value: unknown): MessageSender | null {
  if (value === undefined || value === null) return null
  const data = object(value, "sender", ["name", "avatar_url"])
  return {
    name: string(data.name, "sender.name", LIMITS.senderName, ""),
    avatar_url: data.avatar_url === undefined || data.avatar_url === null ? null : string(data.avatar_url, "sender.avatar_url", LIMITS.imageUrl),
  }
}

export function parseMessage(source: string): CustomMessage {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    throw new JsonMessageError("syntax")
  }
  const message = content(value, "", false)
  return { sender: sender((value as Fields).sender), ...message }
}
