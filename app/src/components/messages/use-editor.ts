import { createContext, useCallback, useContext, useMemo, useReducer } from "react"

import {
  allowedBlocks,
  blocksIn,
  cloneNode,
  indexDraft,
  LIMITS,
  newBlock,
  ROOT,
  SENDER,
  type BlockType,
  type Doc,
  type Draft,
  type DraftBlock,
  type DraftIndex,
  type Issue,
  type Place,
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
  canDrop: (key: string, list: string) => boolean
  moveTo: (key: string, list: string, at: number) => void
  shift: (key: string, by: 1 | -1) => void
  duplicate: (key: string) => void
  canDuplicate: (key: string) => boolean
  remove: (key: string) => void
  undo: (() => void) | null
  redo: (() => void) | null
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
    const canDrop = (key: string, list: string) => {
      const at = index.places.get(key)
      if (at?.kind !== "block" || inside(list, key)) return false
      const blocks = blocksIn(index, list)
      if (!blocks || (at.parent !== list && blocks.length >= LIMITS.blocks)) return false
      const block = at.node as DraftBlock
      if (!allowedBlocks(index, list).includes(block.type)) return false
      // Un cadre qui contient un repliable ne descend nulle part ; un repliable, pas dans un autre.
      return true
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
          // On écrit tout de suite dans ce qu'on vient d'ajouter.
          if (block.type === "container") return block.blocks[0].key
          if (block.type === "section") return block.texts[0].key
          if (block.type === "buttons") return block.buttons[0].key
          if (block.type === "gallery") return block.images[0].key
          return block.key
        }),
      canDrop,
      moveTo: (key, list, at) => {
        if (!canDrop(key, list)) return
        change((_, next) => {
          const from = next.places.get(key)
          const target = blocksIn(next, list)
          if (!from?.list || !target) return
          const [block] = from.list.splice(from.index, 1) as DraftBlock[]
          target.splice(from.list === target && from.index < at ? at - 1 : at, 0, block)
          return key
        })
      },
      shift: (key, by) =>
        change((_, next) => {
          const from = next.places.get(key)
          const to = (from?.index ?? 0) + by
          if (!from?.list || to < 0 || to >= from.list.length) return
          from.list.splice(to, 0, ...from.list.splice(from.index, 1))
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
