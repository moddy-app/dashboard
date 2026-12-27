import { createContext, type RefObject, useCallback, useContext, useMemo, useReducer } from "react"

import {
  allowedBlocks,
  blocksIn,
  cloneNode,
  indexDraft,
  LIMITS,
  newBlock,
  ROOT,
  SENDER,
  type BlockOf,
  type BlockType,
  type Doc,
  type Draft,
  type DraftBlock,
  type DraftButton,
  type DraftImage,
  type DraftIndex,
  type Issue,
  type Place,
  type PlaceNode,
} from "@/lib/custom-messages"

// L'état de l'éditeur : le brouillon, son historique, ce qui est sélectionné et
// le message (ou la réponse) affiché. Chaque changement part d'une copie, que
// l'on modifie par clé.

interface State {
  draft: Draft
  past: Draft[]
  future: Draft[]
  /** Deux frappes de suite dans le même champ s'annulent ensemble. */
  tag: string | null
  at: number
  selected: string | null
  doc: string
}

type Event =
  | { type: "change"; draft: Draft; tag: string | null; at: number; select?: string | null }
  | { type: "select"; key: string | null; doc?: string }
  | { type: "undo" }
  | { type: "redo" }

const HISTORY = 100
const TOGETHER = 1200

function reduce(state: State, event: Event): State {
  switch (event.type) {
    case "change": {
      const joined = event.tag !== null && event.tag === state.tag && event.at - state.at < TOGETHER
      return {
        ...state,
        draft: event.draft,
        past: joined ? state.past : [...state.past.slice(-HISTORY), state.draft],
        future: [],
        tag: event.tag,
        at: event.at,
        selected: event.select === undefined ? state.selected : event.select,
      }
    }
    case "select":
      return { ...state, selected: event.key, doc: event.doc ?? state.doc, tag: null }
    case "undo": {
      const draft = state.past[state.past.length - 1]
      if (!draft) return state
      return { ...state, draft, past: state.past.slice(0, -1), future: [state.draft, ...state.future], tag: null }
    }
    case "redo": {
      const [draft, ...future] = state.future
      if (!draft) return state
      return { ...state, draft, past: [...state.past, state.draft], future, tag: null }
    }
  }
}

const MAX: Record<Place["kind"], number> = {
  block: LIMITS.blocks,
  text: LIMITS.sectionTexts,
  image: LIMITS.images,
  button: LIMITS.buttons,
  action: LIMITS.actions,
  option: LIMITS.options,
  entry: LIMITS.items,
}

/** Où déposer ce qu'on glisse. */
export type Spot =
  | { in: "list"; list: string; at: number }
  /** À côté d'un bouton, d'une image ou d'une partie repliable. */
  | { in: "join"; key: string; after: boolean }
  /** À droite d'un texte. */
  | { in: "beside"; key: string }

export interface Editor {
  draft: Draft
  index: DraftIndex
  /** Le message ou la réponse affiché. */
  doc: Doc
  selected: string | null
  place: Place | null
  select: (key: string | null) => void
  /** Affiche la réponse d'un élément, ou le message (`ROOT`). */
  openDoc: (key: string) => void
  change: (mutate: (draft: Draft, index: DraftIndex) => string | null | void, tag?: string) => void
  /** Change les champs d'un élément. */
  patch: (key: string, fields: object, tag?: string) => void
  insert: (list: string, at: number, type: BlockType) => void
  /** Ce qu'on glisse peut-il aller là ? */
  accepts: (dragged: string, spot: Spot) => boolean
  drop: (dragged: string, spot: Spot) => void
  shift: (key: string, by: 1 | -1) => void
  /** Met une image ou un bouton à droite d'un texte ; `null` le retire. */
  setBeside: (textKey: string, accessory: "image" | "button" | null) => void
  /** Où un clic dans la palette ajoute : après l'élément choisi, sinon à la fin. */
  target: (type: BlockType) => { list: string; at: number } | null
  /** Sort le contenu d'un cadre, et retire le cadre. */
  unframe: (key: string) => void
  duplicate: (key: string) => void
  canDuplicate: (key: string) => boolean
  remove: (key: string) => void
  undo: (() => void) | null
  redo: (() => void) | null
}

/** Ce qu'on glisse depuis la palette n'existe pas encore : sa « clé » dit son type. */
const NEW = "new:"
export const newKey = (type: BlockType) => NEW + type
export const isNew = (key: string) => key.startsWith(NEW)
export const typeOf = (key: string) => key.slice(NEW.length) as BlockType

/** On écrit tout de suite dans ce qu'on vient d'ajouter. */
function firstOf(block: DraftBlock): string {
  if (block.type === "container") return block.blocks[0].key
  if (block.type === "section") return block.texts[0].key
  if (block.type === "buttons") return block.buttons[0].key
  if (block.type === "gallery") return block.images[0].key
  return block.key
}

/** Remplace un bloc de texte par le même texte avec quelque chose à sa droite. */
function besideText(place: Place, accessory: "image" | "button", moved?: DraftImage | DraftButton) {
  const text = place.node
  if (!place.list || !("content" in text)) return
  const block = newBlock("section") as BlockOf<"section">
  block.texts = [{ key: text.key, content: text.content }]
  block.accessory = accessory
  if (moved && accessory === "image") block.thumbnail = moved as DraftImage
  if (moved && accessory === "button") block.button = moved as DraftButton
  place.list.splice(place.list.indexOf(text), 1, block)
  return accessory === "image" ? block.thumbnail.key : block.button.key
}

/** Un bouton ou une image seule fait un bloc à elle seule. */
function asBlock(node: PlaceNode): DraftBlock | null {
  if ("type" in node) return node
  if ("menu" in node) return { ...(newBlock("buttons") as BlockOf<"buttons">), buttons: [node] }
  if ("spoiler" in node) return { ...(newBlock("gallery") as BlockOf<"gallery">), images: [node as DraftImage] }
  return null
}

/** Le bouton ou l'image d'un bloc qui n'en a qu'un. */
function only(node: PlaceNode): DraftButton | DraftImage | null {
  if ("type" in node) {
    if (node.type === "buttons" && node.buttons.length === 1) return node.buttons[0]
    return node.type === "gallery" && node.images.length === 1 ? node.images[0] : null
  }
  return "menu" in node || "spoiler" in node ? (node as DraftButton | DraftImage) : null
}

const splitSection = (section: BlockOf<"section">): DraftBlock[] => section.texts.map((text) => ({ ...text, type: "text" as const }))

/** Retire un élément de sa place, et le bloc qu'il laisse vide. */
function take(index: DraftIndex, key: string) {
  const at = index.places.get(key)
  const parent = at && index.places.get(at.parent)
  if (!at) return
  if (at.list) {
    at.list.splice(at.list.indexOf(at.node), 1)
    if (at.list.length === 0 && at.kind !== "block") parent?.list?.splice(parent.list.indexOf(parent.node), 1)
  } else if (parent?.list && "type" in parent.node && parent.node.type === "section") {
    // Ce qui était à droite d'un texte : le texte reste, seul.
    ;(parent.list as DraftBlock[]).splice(parent.list.indexOf(parent.node), 1, ...splitSection(parent.node))
  }
}

export function useEditor(initial: Draft): Editor {
  const [state, dispatch] = useReducer(reduce, initial, (draft) => ({
    draft,
    past: [],
    future: [],
    tag: null,
    at: 0,
    selected: null,
    doc: ROOT,
  }))
  const { draft } = state
  const index = useMemo(() => indexDraft(draft), [draft])

  const change = useCallback<Editor["change"]>(
    (mutate, tag) => {
      const next = structuredClone(draft)
      const select = mutate(next, indexDraft(next))
      dispatch({ type: "change", draft: next, tag: tag ?? null, at: Date.now(), select: select === undefined ? undefined : select })
    },
    [draft]
  )

  return useMemo(() => {
    // Annuler peut faire disparaître ce qui était sélectionné ou affiché.
    const shown = index.docs.get(state.doc) ?? index.docs.get(ROOT)
    const doc = shown?.doc ?? draft
    const place = state.selected ? (index.places.get(state.selected) ?? null) : null
    const selected = place?.doc === doc.key || (state.selected === SENDER && doc.key === ROOT) ? state.selected : null

    const canDuplicate = (key: string) => {
      const at = index.places.get(key)
      return !!at?.list && at.list.length < MAX[at.kind]
    }
    const inside = (key: string, ancestor: string): boolean => {
      for (let at: string | undefined = key; at; at = index.places.get(at)?.parent) if (at === ancestor) return true
      return false
    }
    const nodeOf = (key: string) => index.places.get(key)?.node
    /** Le seul bouton d'une rangée emporte sa rangée. */
    const whole = (key: string) => {
      const at = index.places.get(key)
      return at?.list?.length === 1 && (at.kind === "button" || at.kind === "image") ? at.parent : key
    }
    const blockType = (key: string): BlockType | null => {
      if (isNew(key)) return typeOf(key)
      const node = nodeOf(key)
      return node ? (asBlock(node)?.type ?? null) : null
    }
    const accepts: Editor["accepts"] = (raw, spot) => {
      const key = whole(raw)
      const at = index.places.get(key)
      if (!isNew(key) && !at) return false
      if (spot.in === "list") {
        const type = blockType(key)
        const blocks = blocksIn(index, spot.list)
        if (!type || !blocks || (!isNew(key) && inside(spot.list, key))) return false
        return allowedBlocks(index, spot.list).includes(type) && (at?.list === blocks || blocks.length < LIMITS.blocks)
      }
      const to = index.places.get(spot.key)
      if (!to?.list || (!isNew(key) && inside(spot.key, key))) return false
      if (spot.in === "beside") return to.kind === "block" && !!accessoryOf(key)
      if (to.kind === "entry") return at?.kind === "entry" && (at.list === to.list || to.list.length < MAX.entry)
      if (to.kind !== "button" && to.kind !== "image") return false
      const same = to.kind === accessoryOf(key) && (!isNew(key) || typeOf(key) !== "section")
      return same && (at?.list === to.list || to.list.length < MAX[to.kind])
    }
    /** Ce que l'élément glissé donne à droite d'un texte. */
    const accessoryOf = (key: string): "image" | "button" | null => {
      if (isNew(key)) return typeOf(key) === "gallery" || typeOf(key) === "section" ? "image" : typeOf(key) === "buttons" ? "button" : null
      const node = nodeOf(key)
      const single = node && only(node)
      return single ? ("menu" in single ? "button" : "image") : null
    }
    const target: Editor["target"] = (type) => {
      const fits = (list: string) => allowedBlocks(index, list).includes(type) && (blocksIn(index, list)?.length ?? LIMITS.blocks) < LIMITS.blocks
      // Un cadre ou une partie repliable choisie reçoit ; un autre élément laisse la place juste après lui.
      const own = selected && blocksIn(index, selected)
      if (selected && own && fits(selected)) return { list: selected, at: own.length }
      for (let at = selected ? index.places.get(selected) : undefined; at; at = index.places.get(at.parent)) {
        if (at.kind === "block" && fits(at.parent)) return { list: at.parent, at: at.index + 1 }
      }
      // Un message fait d'un seul cadre se remplit dans ce cadre.
      const only = doc.blocks.length === 1 && doc.blocks[0].type === "container" ? doc.blocks[0] : null
      if (!selected && only && fits(only.key)) return { list: only.key, at: only.blocks.length }
      return fits(doc.key) ? { list: doc.key, at: doc.blocks.length } : null
    }

    return {
      draft,
      index,
      doc,
      selected,
      place: selected ? place : null,
      select: (key) => dispatch({ type: "select", key, doc: key && key !== SENDER ? index.places.get(key)?.doc : undefined }),
      openDoc: (key) => dispatch({ type: "select", key: null, doc: key }),
      change,
      patch: (key, fields, tag) =>
        change((_, next) => {
          const node = next.places.get(key)?.node
          if (node) Object.assign(node, fields)
        }, tag),
      insert: (list, at, type) =>
        change((_, next) => {
          const block = newBlock(type)
          blocksIn(next, list)?.splice(at, 0, block)
          return firstOf(block)
        }),
      accepts,
      drop: (raw, spot) => {
        if (!accepts(raw, spot)) return
        const key = whole(raw)
        const accessory = accessoryOf(key)
        change((_, next) => {
          const node = isNew(key) ? newBlock(typeOf(key)) : next.places.get(key)?.node
          if (!node) return
          if (spot.in === "list") {
            const target = blocksIn(next, spot.list)
            const block = asBlock(node)
            if (!target || !block) return
            // Retirer peut décaler la suite, ou remplacer le voisin : on le suit lui, pas son rang.
            const before = target.slice(0, spot.at).filter((b) => b !== node)
            const last = before[before.length - 1]
            if (!isNew(key)) take(next, key)
            let at = last ? target.indexOf(last) + 1 : 0
            if (last && at === 0 && last.type === "section") at = target.findIndex((b) => b.key === last.texts[last.texts.length - 1].key) + 1
            target.splice(at, 0, block)
            return isNew(key) ? firstOf(block) : raw
          }
          const to = next.places.get(spot.key)
          if (!to?.list) return
          if (spot.in === "beside") {
            const moved = isNew(key) ? undefined : (only(node) ?? undefined)
            if (!isNew(key)) take(next, key)
            return accessory ? besideText(to, accessory, moved) : undefined
          }
          const moved = to.kind === "entry" ? node : only(node)
          if (!moved) return
          if (!isNew(key)) take(next, key)
          ;(to.list as PlaceNode[]).splice(to.list.indexOf(to.node) + (spot.after ? 1 : 0), 0, moved)
          return moved.key
        })
      },
      target,
      setBeside: (textKey, accessory) =>
        change((_, next) => {
          const place = next.places.get(textKey)
          const parent = place && next.places.get(place.parent)
          if (place?.kind === "text" && parent?.list && "type" in parent.node && parent.node.type === "section") {
            if (accessory) parent.node.accessory = accessory
            else (parent.list as DraftBlock[]).splice(parent.index, 1, ...splitSection(parent.node))
            return textKey
          }
          return accessory && place ? besideText(place, accessory) : undefined
        }),
      shift: (key, by) =>
        change((_, next) => {
          const from = next.places.get(key)
          const to = (from?.index ?? 0) + by
          if (!from?.list || to < 0 || to >= from.list.length) return
          from.list.splice(to, 0, ...from.list.splice(from.index, 1))
        }),
      unframe: (key) =>
        change((_, next) => {
          const place = next.places.get(key)
          if (!place?.list || !("blocks" in place.node)) return
          place.list.splice(place.index, 1, ...place.node.blocks)
          return null
        }),
      duplicate: (key) => {
        if (!canDuplicate(key)) return
        change((_, next) => {
          const from = next.places.get(key)
          if (!from?.list) return
          const copy = cloneNode(from.node)
          from.list.splice(from.index + 1, 0, copy)
          return copy.key
        })
      },
      canDuplicate,
      remove: (key) =>
        change((_, next) => {
          let at = next.places.get(key)
          // Un bloc sans plus rien dedans part avec son dernier élément.
          while (at && at.kind !== "block" && at.list?.length === 1) at = next.places.get(at.parent)
          if (!at?.list) return
          at.list.splice(at.index, 1)
          const near = at.list[at.index] ?? at.list[at.index - 1]
          return at.kind === "block" ? null : (near?.key ?? null)
        }),
      undo: state.past.length ? () => dispatch({ type: "undo" }) : null,
      redo: state.future.length ? () => dispatch({ type: "redo" }) : null,
    }
  }, [draft, index, state.doc, state.selected, state.past.length, state.future.length, change])
}

export interface EditorContextValue {
  /** Le texte en cours d'écriture dans le message : le panneau le met en forme. */
  field: RefObject<HTMLTextAreaElement | null>
  editor: Editor
  /** Problèmes à montrer ; vide tant qu'on n'a pas essayé d'envoyer. */
  issues: Issue[]
}

export const EditorContext = createContext<EditorContextValue | null>(null)

export function useEditorContext(): EditorContextValue {
  const context = useContext(EditorContext)
  if (!context) throw new Error("useEditorContext must be used within EditorContext")
  return context
}
