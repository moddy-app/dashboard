// Messages perso : le format est celui du bot et du backend
// (`core/custommessages/model.py` côté bot). Une limite changée là-bas se
// reporte ici.
//
// Deux formes. Le **message** (`CustomMessage`) est le JSON de l'API. Le
// **brouillon** (`Draft`) est ce que l'éditeur manipule : chaque élément y porte
// une `key`, un cadre est toujours un bloc `container`, et un bouton garde ce
// qu'on a écrit dans ses autres modes (changer d'avis ne perd rien).

export const LIMITS = {
  blocks: 25,
  components: 40,
  replyComponents: 39,
  text: 3800,
  images: 10,
  buttons: 5,
  sectionTexts: 3,
  options: 25,
  replies: 25,
  items: 10,
  actions: 8,
  effects: 5,
  effectRoles: 5,
  effectText: 1500,
  itemLabel: 100,
  itemDescription: 100,
  actionDescription: 100,
  buttonUrl: 512,
  imageUrl: 2048,
  imageDescription: 1024,
  label: 80,
  optionLabel: 100,
  optionDescription: 100,
  placeholder: 150,
  templateName: 80,
  senderName: 80,
} as const

/* ------------------------------------------------------ forme de l'API */

export interface MessageImage {
  url: string
  description?: string
  spoiler?: boolean
}

export const BUTTON_STYLES = ["secondary", "primary", "success", "danger"] as const
export type ButtonStyle = (typeof BUTTON_STYLES)[number]

export const ROLE_MODES = ["toggle", "add", "remove"] as const
export type RoleMode = (typeof ROLE_MODES)[number]

/** Ce qu'un clic fait sur le serveur. */
export type MessageEffect =
  | { type: "role"; mode: RoleMode; role_ids: string[] }
  | { type: "message"; channel_id: string; content: string }
  | { type: "ticket"; category: string }

/** Le contenu commun à un message et à une réponse. */
export interface MessageContent {
  /** `true` : un cadre autour de tout. `false` : les cadres sont des blocs `container`. */
  framed?: boolean
  accent_color?: number | null
  spoiler?: boolean
  blocks: MessageBlock[]
}

export type Reply = MessageContent

export interface MessageButton {
  label: string
  emoji: string | null
  url?: string | null
  style?: ButtonStyle | null
  reply?: Reply | null
  effects?: MessageEffect[]
  disabled?: boolean
  /** Renseigné : c'est le bouton « … », sans libellé ni couleur. */
  menu?: MenuAction[] | null
}

export interface MenuAction {
  label: string
  description: string
  emoji: string | null
  danger?: boolean
  url?: string | null
  reply?: Reply | null
  effects?: MessageEffect[]
}

export interface CollapsibleEntry {
  label: string
  description: string
  expanded: boolean
  blocks: MessageBlock[]
}

export interface SelectOption {
  label: string
  description: string
  emoji: string | null
  reply?: Reply | null
  effects?: MessageEffect[]
}

export type MessageBlock =
  | { type: "text"; content: string }
  | { type: "separator"; line: boolean; large: boolean }
  | { type: "gallery"; images: MessageImage[] }
  | { type: "section"; texts: string[]; thumbnail?: MessageImage | null; button?: MessageButton | null }
  | { type: "buttons"; buttons: MessageButton[] }
  | { type: "select"; placeholder: string; options: SelectOption[] }
  | { type: "collapsible"; items: CollapsibleEntry[] }
  | { type: "container"; accent_color: number | null; spoiler: boolean; blocks: MessageBlock[] }

export type BlockType = MessageBlock["type"]

export interface MessageSender {
  name: string
  avatar_url: string | null
}

export interface CustomMessage extends MessageContent {
  /** Le message part alors par un webhook, sous ce nom et cette image. */
  sender?: MessageSender | null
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

/* ------------------------------------------------------------ brouillon */

interface Keyed {
  key: string
}

export interface DraftText extends Keyed {
  content: string
}

export interface DraftImage extends Keyed {
  url: string
  description: string
  spoiler: boolean
}

export type DraftEffect = Keyed &
  (
    | { type: "role"; mode: RoleMode; role_ids: string[] }
    | { type: "message"; channel_id: string | null; content: string }
    | { type: "ticket"; category: string | null }
  )

/** Ce que fait un clic : ouvrir un lien, agir (réponse, effets), ou dérouler un menu. */
export type ClickMode = "link" | "act" | "menu"

interface Clickable extends Keyed {
  mode: ClickMode
  url: string
  reply: Doc | null
  effects: DraftEffect[]
}

export interface DraftButton extends Clickable {
  label: string
  emoji: string | null
  style: ButtonStyle
  disabled: boolean
  menu: DraftAction[]
}

export interface DraftAction extends Clickable {
  label: string
  description: string
  emoji: string | null
  danger: boolean
}

export interface DraftOption extends Clickable {
  label: string
  description: string
  emoji: string | null
}

export interface DraftEntry extends Keyed {
  label: string
  description: string
  expanded: boolean
  blocks: DraftBlock[]
}

export type DraftBlock = Keyed &
  (
    | { type: "text"; content: string }
    | { type: "separator"; line: boolean; large: boolean }
    | { type: "gallery"; images: DraftImage[] }
    | { type: "section"; texts: DraftText[]; accessory: "image" | "button"; thumbnail: DraftImage; button: DraftButton }
    | { type: "buttons"; buttons: DraftButton[] }
    | { type: "select"; placeholder: string; options: DraftOption[] }
    | { type: "collapsible"; items: DraftEntry[] }
    | { type: "container"; accent_color: number | null; spoiler: boolean; blocks: DraftBlock[] }
  )

export type BlockOf<T extends BlockType> = Extract<DraftBlock, { type: T }>

/** Un message ou une réponse, tel qu'on l'édite. */
export interface Doc extends Keyed {
  blocks: DraftBlock[]
}

export interface Draft extends Doc {
  sender: { name: string; avatar_url: string }
}

/** Clé du brouillon entier, et sélection de l'expéditeur. */
export const ROOT = "root"
export const SENDER = "sender"

let counter = 0
const nextKey = () => `k${++counter}`

/* ---------------------------------------------------- nouveaux éléments */

export const newText = (): DraftText => ({ key: nextKey(), content: "" })
export const newImage = (): DraftImage => ({ key: nextKey(), url: "", description: "", spoiler: false })
export const newReply = (): Doc => ({ key: nextKey(), blocks: [newBlock("text")] })

const click = (mode: ClickMode): Clickable => ({ key: nextKey(), mode, url: "", reply: null, effects: [] })

export function newButton(mode: ClickMode = "link", label = ""): DraftButton {
  return { ...click(mode), label, emoji: null, style: mode === "act" ? "primary" : "secondary", disabled: false, menu: [] }
}

export const newAction = (mode: ClickMode = "link"): DraftAction => ({ ...click(mode), label: "", description: "", emoji: null, danger: false })
export const newOption = (): DraftOption => ({ ...click("act"), label: "", description: "", emoji: null })
export const newEntry = (): DraftEntry => ({
  key: nextKey(),
  label: "",
  description: "",
  expanded: false,
  blocks: [newBlock("text")],
})

export function newEffect(type: MessageEffect["type"]): DraftEffect {
  const key = nextKey()
  if (type === "role") return { key, type, mode: "toggle", role_ids: [] }
  if (type === "message") return { key, type, channel_id: null, content: "" }
  return { key, type, category: null }
}

export function newBlock(type: BlockType): DraftBlock {
  const key = nextKey()
  switch (type) {
    case "text":
      return { key, type, content: "" }
    case "separator":
      return { key, type, line: true, large: false }
    case "gallery":
      return { key, type, images: [newImage()] }
    case "section":
      return { key, type, texts: [newText()], accessory: "image", thumbnail: newImage(), button: newButton() }
    case "buttons":
      return { key, type, buttons: [newButton()] }
    case "select":
      return { key, type, placeholder: "", options: [newOption()] }
    case "collapsible":
      return { key, type, items: [newEntry()] }
    case "container":
      return { key, type, accent_color: null, spoiler: false, blocks: [newBlock("text")] }
  }
}

/* ----------------------------------------------- message ⇄ brouillon */

const draftImage = (image: MessageImage): DraftImage => ({
  key: nextKey(),
  url: image.url,
  description: image.description ?? "",
  spoiler: image.spoiler ?? false,
})

function draftClick(source: { url?: string | null; reply?: Reply | null; effects?: MessageEffect[] }, menu = false): Clickable {
  return {
    key: nextKey(),
    mode: menu ? "menu" : typeof source.url === "string" ? "link" : "act",
    url: source.url ?? "",
    reply: source.reply ? toDoc(source.reply) : null,
    effects: (source.effects ?? []).map((effect) => ({ ...structuredClone(effect), key: nextKey() })),
  }
}

const draftButton = (b: MessageButton): DraftButton => ({
  ...draftClick(b, !!b.menu),
  label: b.label ?? "",
  emoji: b.emoji ?? null,
  style: b.style ?? "secondary",
  disabled: b.disabled ?? false,
  menu: (b.menu ?? []).map((a) => ({
    ...draftClick(a),
    label: a.label,
    description: a.description ?? "",
    emoji: a.emoji ?? null,
    danger: a.danger ?? false,
  })),
})

function draftBlock(block: MessageBlock): DraftBlock {
  const key = nextKey()
  switch (block.type) {
    case "text":
    case "separator":
      return { ...block, key }
    case "gallery":
      return { key, type: "gallery", images: block.images.map(draftImage) }
    case "section":
      return {
        key,
        type: "section",
        texts: block.texts.map((content) => ({ key: nextKey(), content })),
        accessory: block.button ? "button" : "image",
        thumbnail: block.thumbnail ? draftImage(block.thumbnail) : newImage(),
        button: block.button ? draftButton(block.button) : newButton(),
      }
    case "buttons":
      return { key, type: "buttons", buttons: block.buttons.map(draftButton) }
    case "select":
      return {
        key,
        type: "select",
        placeholder: block.placeholder ?? "",
        options: block.options.map((o) => ({
          ...draftClick(o),
          label: o.label,
          description: o.description ?? "",
          emoji: o.emoji ?? null,
        })),
      }
    case "collapsible":
      return {
        key,
        type: "collapsible",
        items: block.items.map((i) => ({
          key: nextKey(),
          label: i.label,
          description: i.description ?? "",
          expanded: i.expanded ?? false,
          blocks: i.blocks.map(draftBlock),
        })),
      }
    case "container":
      return {
        key,
        type: "container",
        accent_color: block.accent_color ?? null,
        spoiler: block.spoiler ?? false,
        blocks: block.blocks.map(draftBlock),
      }
  }
}

function toDoc(content: MessageContent): Doc {
  const blocks = content.blocks.map(draftBlock)
  // Un message « encadré » est un message dont le seul bloc est un cadre.
  const framed: DraftBlock[] = [
    { key: nextKey(), type: "container", accent_color: content.accent_color ?? null, spoiler: content.spoiler ?? false, blocks },
  ]
  return { key: nextKey(), blocks: (content.framed ?? true) ? framed : blocks }
}

export function toDraft(message: CustomMessage): Draft {
  return {
    ...toDoc(message),
    key: ROOT,
    sender: { name: message.sender?.name ?? "", avatar_url: message.sender?.avatar_url ?? "" },
  }
}

export function emptyDraft(): Draft {
  return { key: ROOT, blocks: [newBlock("container")], sender: { name: "", avatar_url: "" } }
}

const cleanImage = ({ url, description, spoiler }: DraftImage): MessageImage => ({ url: url.trim(), description, spoiler })

const cleanEffect = (effect: DraftEffect): MessageEffect => {
  if (effect.type === "role") return { type: "role", mode: effect.mode, role_ids: effect.role_ids }
  if (effect.type === "message") return { type: "message", channel_id: effect.channel_id ?? "", content: effect.content }
  return { type: "ticket", category: effect.category ?? "" }
}

/** Seul le mode choisi part : ce qu'on avait écrit dans l'autre reste dans l'éditeur. */
const cleanClick = (c: Clickable) =>
  c.mode === "link"
    ? { url: c.url.trim() }
    : { url: null, reply: c.reply ? toContent(c.reply) : null, effects: c.effects.map(cleanEffect) }

const cleanButton = (b: DraftButton): MessageButton => {
  if (b.mode === "menu") {
    return {
      label: "",
      emoji: null,
      url: null,
      disabled: b.disabled,
      menu: b.menu.map((a) => ({
        label: a.label,
        description: a.description,
        emoji: a.emoji,
        danger: a.mode === "act" && a.danger,
        ...cleanClick(a),
      })),
    }
  }
  const style = b.mode === "act" ? { style: b.style } : {}
  return { label: b.label, emoji: b.emoji, disabled: b.disabled, ...style, ...cleanClick(b) }
}

function cleanBlock(block: DraftBlock): MessageBlock {
  switch (block.type) {
    case "text":
      return { type: "text", content: block.content }
    case "separator":
      return { type: "separator", line: block.line, large: block.large }
    case "gallery":
      return { type: "gallery", images: block.images.map(cleanImage) }
    case "section":
      return {
        type: "section",
        texts: block.texts.map((t) => t.content),
        ...(block.accessory === "image" ? { thumbnail: cleanImage(block.thumbnail) } : { button: cleanButton(block.button) }),
      }
    case "buttons":
      return { type: "buttons", buttons: block.buttons.map(cleanButton) }
    case "select":
      return {
        type: "select",
        placeholder: block.placeholder,
        options: block.options.map((o) => ({
          label: o.label,
          description: o.description,
          emoji: o.emoji,
          reply: o.reply ? toContent(o.reply) : null,
          effects: o.effects.map(cleanEffect),
        })),
      }
    case "collapsible":
      return {
        type: "collapsible",
        items: block.items.map((i) => ({
          label: i.label,
          description: i.description,
          expanded: i.expanded,
          blocks: i.blocks.map(cleanBlock),
        })),
      }
    case "container":
      return {
        type: "container",
        accent_color: block.accent_color,
        spoiler: block.spoiler,
        blocks: block.blocks.map(cleanBlock),
      }
  }
}

function toContent(doc: Doc): MessageContent {
  const only = doc.blocks.length === 1 ? doc.blocks[0] : null
  if (only?.type === "container") {
    return { framed: true, accent_color: only.accent_color, spoiler: only.spoiler, blocks: only.blocks.map(cleanBlock) }
  }
  return { framed: false, accent_color: null, spoiler: false, blocks: doc.blocks.map(cleanBlock) }
}

/** Ce qui part à l'API. */
export function toMessage(draft: Draft): CustomMessage {
  const name = draft.sender.name.trim()
  const avatar_url = draft.sender.avatar_url.trim() || null
  return { sender: name || avatar_url ? { name, avatar_url } : null, ...toContent(draft) }
}

/* ------------------------------------------------ retrouver un élément */

export type PlaceKind = "block" | "text" | "image" | "button" | "action" | "option" | "entry"

export type PlaceNode = DraftBlock | DraftText | DraftImage | DraftButton | DraftAction | DraftOption | DraftEntry

/** Où se trouve un élément : ses voisins, ce qui le contient, et le message ou la réponse. */
export interface Place {
  kind: PlaceKind
  node: PlaceNode
  /** Ses voisins ; `null` pour un élément unique (l'accessoire d'une section). */
  list: PlaceNode[] | null
  index: number
  /** L'élément qui le contient, ou la clé du message / de la réponse. */
  parent: string
  /** Message (`ROOT`) ou réponse où il est écrit. */
  doc: string
}

export interface DocPlace {
  doc: Doc
  /** Le bouton, l'option ou l'action qui l'affiche ; `null` pour le message. */
  owner: string | null
}

export interface DraftIndex {
  places: Map<string, Place>
  docs: Map<string, DocPlace>
}

export function indexDraft(draft: Draft): DraftIndex {
  const places = new Map<string, Place>()
  const docs = new Map<string, DocPlace>()

  const list = <T extends PlaceNode>(kind: PlaceKind, nodes: T[], parent: string, doc: string, inside?: (node: T) => void) =>
    nodes.forEach((node, index) => {
      places.set(node.key, { kind, node, list: nodes, index, parent, doc })
      inside?.(node)
    })
  const clickable = (node: Clickable) => {
    if (node.reply) walkDoc(node.reply, node.key)
  }
  const button = (b: DraftButton, doc: string) => {
    clickable(b)
    list("action", b.menu, b.key, doc, clickable)
  }
  const blocks = (nodes: DraftBlock[], parent: string, doc: string) =>
    list("block", nodes, parent, doc, (block) => {
      if (block.type === "gallery") list("image", block.images, block.key, doc)
      if (block.type === "section") {
        list("text", block.texts, block.key, doc)
        const single = { list: null, index: 0, parent: block.key, doc }
        places.set(block.thumbnail.key, { kind: "image", node: block.thumbnail, ...single })
        places.set(block.button.key, { kind: "button", node: block.button, ...single })
        button(block.button, doc)
      }
      if (block.type === "buttons") list("button", block.buttons, block.key, doc, (b) => button(b, doc))
      if (block.type === "select") list("option", block.options, block.key, doc, clickable)
      if (block.type === "collapsible") list("entry", block.items, block.key, doc, (e) => blocks(e.blocks, e.key, doc))
      if (block.type === "container") blocks(block.blocks, block.key, doc)
    })
  const walkDoc = (doc: Doc, owner: string | null) => {
    docs.set(doc.key, { doc, owner })
    blocks(doc.blocks, doc.key, doc.key)
  }

  walkDoc(draft, null)
  return { places, docs }
}

/** La liste de blocs d'un message, d'une réponse, d'un cadre ou d'une partie repliable. */
export function blocksIn(index: DraftIndex, key: string): DraftBlock[] | null {
  const doc = index.docs.get(key)
  if (doc) return doc.doc.blocks
  const node = index.places.get(key)?.node
  return node && "blocks" in node ? node.blocks : null
}

/** Ce qu'on peut ajouter dans cette liste. */
export function allowedBlocks(index: DraftIndex, key: string): BlockType[] {
  const place = index.places.get(key)
  const doc = place?.doc ?? key
  const all: BlockType[] = ["text", "section", "buttons", "select", "gallery", "separator", "collapsible", "container"]
  return all.filter((type) => {
    if (type === "container") return !place
    if (type === "collapsible") return place?.kind !== "entry"
    // Une réponse ne répond pas à son tour.
    if (type === "select") return doc === ROOT
    return true
  })
}

/** Copie avec de nouvelles clés, à tous les niveaux. */
export function cloneNode<T>(node: T): T {
  const copy = structuredClone(node)
  const renew = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(renew)
    else if (value && typeof value === "object") {
      if ("key" in value) (value as Keyed).key = nextKey()
      Object.values(value).forEach(renew)
    }
  }
  renew(copy)
  return copy
}

/** L'élément visé par un chemin du bot (`blocks.0.buttons.1.effects.0`). */
export function keyAtField(draft: Draft, field: string): string | null {
  // Un cadre seul part comme un message encadré : il disparaît du chemin.
  let node: unknown = draft
  let found: string | null = null
  for (const step of field.split(".")) {
    if (step === "blocks" && node && typeof node === "object" && "blocks" in node) {
      const { blocks } = node as Doc
      const isDoc = node === draft || !("type" in node || "label" in node)
      if (isDoc && blocks.length === 1 && blocks[0].type === "container") node = blocks[0]
    }
    if (!node || typeof node !== "object" || !(step in node)) break
    node = (node as Record<string, unknown>)[step]
    if (node && typeof node === "object" && "key" in node && !("type" in node && "role_ids" in node)) found = String(node.key)
  }
  return found
}

/* ----------------------------------------------------------- validation */

export type IssueCode =
  | "url"
  | "button_empty"
  | "option_empty"
  | "title_empty"
  | "text_empty"
  | "text_too_long"
  | "too_many_components"
  | "too_many_replies"
  | "block_count"
  | "button_action"
  | "effect_incomplete"
  | "effect_text"
  | "sender_name"
  | "reply_interactive"

export interface Issue {
  code: IssueCode
  /** L'élément à corriger ; une clé de message ou de réponse, ou `SENDER`. */
  key: string
  /** L'effet fautif d'un bouton. */
  effect?: string
}

export const validUrl = (url: string, limit: number) => url.trim().length <= limit && /^https?:\/\/[^\s/]+\S*$/i.test(url.trim())

/** Discord refuse ces deux mots dans le nom d'un webhook. */
export const validSenderName = (name: string) => !/discord|clyde/i.test(name)

function walkBlocks(blocks: DraftBlock[], visit: (block: DraftBlock) => void) {
  for (const block of blocks) {
    visit(block)
    if (block.type === "container") walkBlocks(block.blocks, visit)
    if (block.type === "collapsible") block.items.forEach((item) => walkBlocks(item.blocks, visit))
  }
}

const buttonsOf = (block: DraftBlock): DraftButton[] =>
  block.type === "buttons" ? block.buttons : block.type === "section" && block.accessory === "button" ? [block.button] : []

export function componentCount(doc: Doc): number {
  let total = 0
  walkBlocks(doc.blocks, (block) => {
    total += 1
    if (block.type === "section") total += block.texts.length
    if (block.type === "select") total += 1
    // Un menu « … » compte, chacune de ses actions aussi.
    for (const b of buttonsOf(block)) total += 1 + (b.mode === "menu" ? b.menu.length : 0)
  })
  return total
}

export function textLength(doc: Doc): number {
  let total = 0
  walkBlocks(doc.blocks, (block) => {
    if (block.type === "text") total += block.content.trim().length
    if (block.type === "section") total += block.texts.reduce((n, t) => n + t.content.trim().length, 0)
  })
  return total
}

/** Tout ce que le backend refuserait, dit avant l'envoi. */
export function validate(draft: Draft): Issue[] {
  const issues: Issue[] = []
  let answering = 0
  const add = (code: IssueCode, key: string, effect?: string) => issues.push({ code, key, effect })

  const checkClick = (c: Clickable, inReply: boolean) => {
    if (c.mode === "link") {
      if (!validUrl(c.url, LIMITS.buttonUrl)) add("url", c.key)
      return
    }
    if (inReply) return add("reply_interactive", c.key)
    if (!c.reply && c.effects.length === 0) return add("button_action", c.key)
    answering += 1
    for (const effect of c.effects) {
      if (effect.type === "role" && effect.role_ids.length === 0) add("effect_incomplete", c.key, effect.key)
      if (effect.type === "ticket" && !effect.category) add("effect_incomplete", c.key, effect.key)
      if (effect.type === "message") {
        if (!effect.channel_id) add("effect_incomplete", c.key, effect.key)
        if (!effect.content.trim()) add("effect_text", c.key, effect.key)
      }
    }
    if (c.reply) checkDoc(c.reply, true)
  }

  const checkButton = (b: DraftButton, inReply: boolean) => {
    if (b.mode === "menu") {
      if (b.menu.length === 0) add("option_empty", b.key)
      for (const action of b.menu) {
        if (!action.label.trim()) add("option_empty", action.key)
        checkClick(action, inReply)
      }
      return
    }
    if (!b.label.trim() && !b.emoji) add("button_empty", b.key)
    checkClick(b, inReply)
  }

  const checkList = (blocks: DraftBlock[], key: string, inReply: boolean) => {
    if (blocks.length === 0 || blocks.length > LIMITS.blocks) add("block_count", key)
    for (const block of blocks) {
      if (block.type === "text" && !block.content.trim()) add("text_empty", block.key)
      if (block.type === "gallery") {
        for (const image of block.images) if (!validUrl(image.url, LIMITS.imageUrl)) add("url", image.key)
      }
      if (block.type === "section") {
        for (const text of block.texts) if (!text.content.trim()) add("text_empty", text.key)
        if (block.accessory === "image" && !validUrl(block.thumbnail.url, LIMITS.imageUrl)) add("url", block.thumbnail.key)
      }
      for (const b of buttonsOf(block)) checkButton(b, inReply)
      if (block.type === "select") {
        if (inReply) add("reply_interactive", block.key)
        for (const option of block.options) {
          if (!option.label.trim()) add("option_empty", option.key)
          if (!inReply) checkClick(option, false)
        }
      }
      if (block.type === "collapsible") {
        for (const item of block.items) {
          if (!item.label.trim()) add("title_empty", item.key)
          checkList(item.blocks, item.key, inReply)
        }
      }
      if (block.type === "container") checkList(block.blocks, block.key, inReply)
    }
  }

  const checkDoc = (doc: Doc, inReply: boolean) => {
    checkList(doc.blocks, doc.key, inReply)
    if (textLength(doc) > LIMITS.text) add("text_too_long", doc.key)
    if (componentCount(doc) > (inReply ? LIMITS.replyComponents : LIMITS.components)) add("too_many_components", doc.key)
  }

  if (!validSenderName(draft.sender.name)) add("sender_name", SENDER)
  if (draft.sender.avatar_url.trim() && !validUrl(draft.sender.avatar_url, LIMITS.imageUrl)) add("url", SENDER)
  checkDoc(draft, false)
  if (answering > LIMITS.replies) add("too_many_replies", ROOT)
  return issues
}

/* -------------------------------------------------------------- résumés */

/** Le premier texte lisible, sans sa mise en forme. */
function firstLine(texts: string[]): string {
  for (const line of texts.join("\n").split("\n")) {
    const plain = line
      .replace(/^\s*(#{1,3}|-#|>{1,3}|[-*])\s+/, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<a?:\w+:\d+>/g, "")
      .replace(/[*_~`|]+/g, "")
      .trim()
    if (plain) return plain.length > 90 ? `${plain.slice(0, 89)}…` : plain
  }
  return ""
}

/** Première ligne lisible d'un message, pour les listes. */
export function summary(message: MessageContent): string {
  const texts: string[] = []
  const visit = (blocks: MessageBlock[]) => {
    for (const block of blocks) {
      if (block.type === "text") texts.push(block.content)
      if (block.type === "section") texts.push(...block.texts)
      if (block.type === "container") visit(block.blocks)
      if (block.type === "collapsible") block.items.forEach((i) => (texts.push(i.label), visit(i.blocks)))
    }
  }
  visit(message.blocks)
  return firstLine(texts)
}

export function docSummary(doc: Doc): string {
  const texts: string[] = []
  walkBlocks(doc.blocks, (block) => {
    if (block.type === "text") texts.push(block.content)
    if (block.type === "section") texts.push(...block.texts.map((t) => t.content))
  })
  return firstLine(texts)
}
