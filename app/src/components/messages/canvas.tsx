import { createContext, useContext, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"

import {
  buttonClass,
  ButtonContent,
  Container,
  DiscordIcon,
  DiscordMarkdown,
  FoldHeader,
  Gallery,
  Media,
  MessageFrame,
  Section,
  Separator,
} from "@/components/discord-message"
import {
  AddIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BoldIcon,
  CopyIcon,
  DeleteIcon,
  DragIcon,
  EmojiIcon,
  HeadingIcon,
  ItalicIcon,
  LinkIcon,
  MentionIcon,
  StrikeIcon,
} from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { BLOCK_ICONS } from "@/components/messages/labels"
import { MentionPicker } from "@/components/messages/mention-picker"
import { useEditorContext } from "@/components/messages/use-editor"
import { EmojiPicker } from "@/components/pickers"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import {
  allowedBlocks,
  blocksIn,
  LIMITS,
  newButton,
  ROOT,
  SENDER,
  type BlockOf,
  type DraftBlock,
  type DraftButton,
  type DraftEntry,
  type DraftImage,
} from "@/lib/custom-messages"
import { cn } from "@/lib/utils"

// Le message tel que Discord l'affiche, sauf qu'on le modifie en cliquant dessus.

interface CanvasContextValue {
  dragging: string | null
  setDragging: (key: string | null) => void
  /** La place de la barre d'outils, fixe en haut : au-dessus de l'élément, elle cacherait son voisin. */
  bar: HTMLElement | null
}

const CanvasContext = createContext<CanvasContextValue>({ dragging: null, setDragging: () => undefined, bar: null })

export interface Identity {
  name: string
  avatar: string | null
  verified: boolean
}

interface CanvasProps {
  /** Qui signe le message affiché. */
  identity: Identity
  time: string
  theme: "dark" | "light"
}

export function Canvas({ identity, time, theme }: CanvasProps) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const [dragging, setDragging] = useState<string | null>(null)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const { doc } = editor
  const isReply = doc.key !== ROOT

  return (
    <CanvasContext.Provider value={{ dragging, setDragging, bar }}>
      <div
        className={cn("dmsg dm-canvas dm-edit px-0 pt-2 pb-32", theme === "dark" ? "d-dark" : "d-light", dragging && "dm-dragging")}
        // Cliquer à côté du message ne sélectionne plus rien.
        onClick={() => editor.select(null)}
      >
        <div ref={setBar} className="pointer-events-none sticky top-2 z-20 mb-2 flex h-10 justify-center px-2" />
        <MessageFrame
          {...identity}
          time={time}
          ephemeral={isReply}
          header={
            isReply
              ? undefined
              : (line, avatar) => (
                  <Node nodeKey={SENDER} label={t("messages.sender.title")} className="dm-sender" wrong={issues.some((i) => i.key === SENDER)}>
                    {avatar}
                    {line}
                  </Node>
                )
          }
        >
          <BlockList list={doc.key} />
        </MessageFrame>
      </div>
    </CanvasContext.Provider>
  )
}

/* ------------------------------------------------- élément sélectionnable */

interface NodeProps {
  nodeKey: string
  label: string
  className?: string
  wrong?: boolean
  /** Un clic ne sélectionne pas : l'élément contient déjà un champ. */
  children: ReactNode
}

function Node({ nodeKey, label, className, wrong, children }: NodeProps) {
  const { editor, issues } = useEditorContext()
  const { dragging } = useContext(CanvasContext)
  const selected = editor.selected === nodeKey
  const bad = wrong ?? issues.some((i) => i.key === nodeKey)
  const select = (event: MouseEvent) => {
    event.stopPropagation()
    if (!selected) editor.select(nodeKey)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return
    event.preventDefault()
    editor.select(nodeKey)
  }
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      onClick={select}
      onKeyDown={onKeyDown}
      className={cn("dm-node", selected && "dm-selected", bad && "dm-wrong", dragging === nodeKey && "dm-dragged", className)}
    >
      {children}
    </div>
  )
}

/* ------------------------------------------------------- listes de blocs */

/** Un emplacement où déposer un bloc. */
function useDrop(list: string, at: number) {
  const { editor } = useEditorContext()
  const { dragging, setDragging } = useContext(CanvasContext)
  const [over, setOver] = useState(false)
  const accepts = dragging !== null && editor.canDrop(dragging, list)
  return {
    over: over && accepts,
    handlers: {
      onDragOver: (event: DragEvent) => {
        if (!accepts) return
        event.preventDefault()
        event.stopPropagation()
        setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: (event: DragEvent) => {
        event.preventDefault()
        event.stopPropagation()
        setOver(false)
        if (dragging && accepts) editor.moveTo(dragging, list, at)
        setDragging(null)
      },
    },
  }
}

function AddMenu({ list, at, children }: { list: string; at: number; children: ReactNode }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  // Le menu rend le curseur à son bouton en se fermant : le nouveau bloc le garde.
  const added = useRef(false)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        className="w-64"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => {
          if (added.current) e.preventDefault()
          added.current = false
        }}
      >
        {allowedBlocks(editor.index, list).map((type) => {
          const Icon = BLOCK_ICONS[type]
          return (
            <DropdownMenuItem
              key={type}
              onSelect={() => {
                added.current = true
                editor.insert(list, at, type)
              }}
            >
              <Icon />
              <span className="flex flex-col">
                {t(`messages.blocks.${type}`)}
                <span className="text-xs text-muted-foreground">{t(`messages.blockHints.${type}`)}</span>
              </span>
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Gap({ list, at }: { list: string; at: number }) {
  const { t } = useTranslation()
  const { over, handlers } = useDrop(list, at)
  return (
    <div className={cn("dm-gap", over && "dm-over")} {...handlers} onClick={(e) => e.stopPropagation()}>
      <AddMenu list={list} at={at}>
        <button type="button" aria-label={t("messages.addHere")}>
          <AddIcon />
        </button>
      </AddMenu>
    </div>
  )
}

function BlockList({ list }: { list: string }) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const blocks = blocksIn(editor.index, list) ?? []
  const end = useDrop(list, blocks.length)
  const nested = editor.index.places.has(list)
  return (
    <>
      {blocks.map((block, index) => (
        <Node
          key={block.key}
          nodeKey={block.key}
          label={t(`messages.blocks.${block.type}`)}
          className={block.type === "separator" ? "dm-separator" : undefined}
          wrong={blockIsWrong(block, issues.map((i) => i.key))}
        >
          <Gap list={list} at={index} />
          {editor.selected === block.key && block.type !== "text" && <Toolbar nodeKey={block.key} />}
          <BlockBody block={block} nested={nested} followed={index < blocks.length - 1} beside={[blocks[index - 1], blocks[index + 1]]} />
        </Node>
      ))}
      {blocks.length < LIMITS.blocks && (
        <AddMenu list={list} at={blocks.length}>
          <button type="button" className={cn("dm-add", end.over && "dm-over")} {...end.handlers} onClick={(e) => e.stopPropagation()}>
            <AddIcon />
            {t("messages.addBlock")}
          </button>
        </AddMenu>
      )}
    </>
  )
}

/** Un problème se voit sur l'élément fautif ; un menu de sélection replié le montre sur lui-même. */
function blockIsWrong(block: DraftBlock, wrong: string[]) {
  if (wrong.includes(block.key)) return true
  return block.type === "select" && block.options.some((o) => wrong.includes(o.key))
}

/* ---------------------------------------------------------- barre d'outils */

function Tool({ icon: Icon, label, onClick, disabled }: { icon: KitIcon; label: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
          // Le texte garde sa sélection.
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Ce qu'on fait d'un bloc : le déplacer, le copier, le retirer. */
function Toolbar({ nodeKey, children }: { nodeKey: string; children?: ReactNode }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const { setDragging, bar } = useContext(CanvasContext)
  const place = editor.index.places.get(nodeKey)
  if (!place || !bar) return null
  const count = place.list?.length ?? 0
  return createPortal(
    <div
      role="toolbar"
      aria-label={t("messages.toolbar")}
      className="pointer-events-auto flex h-10 max-w-full cursor-default items-center gap-0.5 overflow-x-auto rounded-2xl border bg-popover px-1 font-sans text-popover-foreground shadow-md"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
      {place.kind === "block" && (
        <span
          draggable
          title={t("messages.drag")}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move"
            e.dataTransfer.setData("text/plain", nodeKey)
            // Après le départ : changer la page pendant `dragstart` annule le geste.
            setTimeout(() => setDragging(nodeKey))
          }}
          onDragEnd={() => setDragging(null)}
          className="hidden size-8 cursor-grab items-center justify-center rounded-4xl hover:bg-muted active:cursor-grabbing sm:flex"
        >
          <DragIcon className="size-4" />
        </span>
      )}
      {count > 1 && (
        <>
          <Tool icon={ArrowUpIcon} label={t("messages.moveUp")} onClick={() => editor.shift(nodeKey, -1)} disabled={place.index === 0} />
          <Tool icon={ArrowDownIcon} label={t("messages.moveDown")} onClick={() => editor.shift(nodeKey, 1)} disabled={place.index === count - 1} />
        </>
      )}
      <Tool icon={CopyIcon} label={t("messages.duplicate")} onClick={() => editor.duplicate(nodeKey)} disabled={!editor.canDuplicate(nodeKey)} />
      <Tool icon={DeleteIcon} label={t("messages.remove")} onClick={() => editor.remove(nodeKey)} />
    </div>,
    bar
  )
}

/* ------------------------------------------------------------ texte */

function TextTools({ field, value, onChange }: { field: RefObject<HTMLTextAreaElement | null>; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()

  const replace = (from: number, to: number, text: string, selectFrom: number, selectTo: number) => {
    onChange(value.slice(0, from) + text + value.slice(to))
    requestAnimationFrame(() => {
      field.current?.focus()
      field.current?.setSelectionRange(selectFrom, selectTo)
    })
  }
  const range = () => [field.current?.selectionStart ?? value.length, field.current?.selectionEnd ?? value.length] as const

  /** Met la sélection entre deux marques, ou les retire si elles y sont déjà. */
  const wrap = (mark: string) => {
    const [from, to] = range()
    const n = mark.length
    if (value.slice(from - n, from) === mark && value.slice(to, to + n) === mark) {
      replace(from - n, to + n, value.slice(from, to), from - n, to - n)
    } else {
      replace(from, to, mark + value.slice(from, to) + mark, from + n, to + n)
    }
  }
  /** Rien, puis titre, sous-titre, petit titre, et retour au texte normal. */
  const heading = () => {
    const [from] = range()
    const start = value.lastIndexOf("\n", from - 1) + 1
    const current = /^#{1,3} /.exec(value.slice(start))?.[0] ?? ""
    const next = current === "" ? "# " : current === "### " ? "" : `#${current}`
    const caret = Math.max(start + next.length, from + next.length - current.length)
    replace(start, start + current.length, next, caret, caret)
  }
  const link = () => {
    const [from, to] = range()
    const text = value.slice(from, to) || t("messages.format.linkText")
    const at = from + text.length + 3
    replace(from, to, `[${text}](https://)`, at, at + 8)
  }
  const insert = (text: string) => {
    const [from, to] = range()
    replace(from, to, text, from + text.length, from + text.length)
  }

  const trigger = (Icon: KitIcon, label: string) => (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label}>
      <Icon />
    </Button>
  )

  return (
    <>
      <Tool icon={HeadingIcon} label={t("messages.format.heading")} onClick={heading} />
      <Tool icon={BoldIcon} label={t("messages.format.bold")} onClick={() => wrap("**")} />
      <Tool icon={ItalicIcon} label={t("messages.format.italic")} onClick={() => wrap("*")} />
      <span className="hidden sm:contents">
        <Tool icon={StrikeIcon} label={t("messages.format.strike")} onClick={() => wrap("~~")} />
      </span>
      <Tool icon={LinkIcon} label={t("messages.format.link")} onClick={link} />
      <EmojiPicker value={null} onChange={(v) => v && insert(v)} trigger={trigger(EmojiIcon, t("messages.format.emoji"))} />
      <MentionPicker onPick={insert} trigger={trigger(MentionIcon, t("messages.format.mention"))} />
      <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
    </>
  )
}

/** Un texte : mis en forme tant qu'on ne l'écrit pas, son markdown sinon. */
function EditableText({ nodeKey, content }: { nodeKey: string; content: string }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const field = useRef<HTMLTextAreaElement>(null)
  const editing = editor.selected === nodeKey
  const placeholder = t("messages.textPlaceholder")

  useEffect(() => {
    if (!editing) return
    const el = field.current
    el?.focus({ preventScroll: true })
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [editing])

  const inFrame = isFramed(editor.index, nodeKey)
  const className = cn("d-markup d-text-display", inFrame && "d-reduced")
  const set = (value: string) => editor.patch(nodeKey, { content: value }, `text:${nodeKey}`)

  if (!editing) {
    return (
      <div className={className}>{content.trim() ? <DiscordMarkdown>{content}</DiscordMarkdown> : <span className="dm-placeholder">{placeholder}</span>}</div>
    )
  }
  return (
    <>
      <Toolbar nodeKey={nodeKey}>
        <TextTools field={field} value={content} onChange={set} />
      </Toolbar>
      <div className={cn(className, "dm-text")}>
        <div className="dm-ghost">{(content || placeholder) + "\u200b"}</div>
        <textarea
          ref={field}
          value={content}
          onChange={(e) => set(e.target.value)}
          placeholder={placeholder}
          maxLength={LIMITS.text}
          aria-label={t("messages.blocks.text")}
          spellCheck
        />
      </div>
    </>
  )
}

/** Dans un cadre, Discord écrit plus petit. */
function isFramed(index: ReturnType<typeof useEditorContext>["editor"]["index"], key: string): boolean {
  for (let at = index.places.get(key); at; at = index.places.get(at.parent)) {
    if (at.kind === "block" && "type" in at.node && at.node.type === "container") return true
  }
  return false
}

/* ------------------------------------------------------------ chaque bloc */

interface BlockBodyProps {
  block: DraftBlock
  nested: boolean
  followed: boolean
  beside: (DraftBlock | undefined)[]
}

function BlockBody({ block, nested, followed, beside }: BlockBodyProps) {
  const { t } = useTranslation()
  switch (block.type) {
    case "text":
      return <EditableText nodeKey={block.key} content={block.content} />
    case "separator":
      // Discord trace son trait autour d'un repliable : le bot retire le nôtre.
      return <Separator line={block.line && !beside.some((b) => b?.type === "collapsible")} large={block.large} />
    case "gallery":
      return <Gallery cells={block.images.map((image) => <ImageCell key={image.key} image={image} />)} />
    case "section":
      return <SectionBody block={block} />
    case "buttons":
      return <ButtonsBody block={block} />
    case "select":
      return (
        <div className="d-openable d-select-wrap">
          <div className="d-select">
            <span className="d-placeholder">{block.placeholder.trim() || t("messages.discord.select")}</span>
            <DiscordIcon name="chevron-small" className="d-chevron" size={20} />
          </div>
        </div>
      )
    case "collapsible":
      return (
        <div className={cn("d-fold", nested ? "d-inside" : "d-standalone", nested && followed && "d-followed")}>
          {block.items.map((item) => (
            <EntryBody key={item.key} item={item} />
          ))}
        </div>
      )
    case "container":
      return (
        <Container accent={block.accent_color}>
          <BlockList list={block.key} />
        </Container>
      )
  }
}

function ImageCell({ image, className = "d-cell" }: { image: DraftImage; className?: string }) {
  const { t } = useTranslation()
  return (
    <Node nodeKey={image.key} label={t("messages.image.title")} className={className}>
      <Media url={image.url} empty={t("messages.image.empty")} />
    </Node>
  )
}

function ButtonNode({ button }: { button: DraftButton }) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const keys = issues.map((i) => i.key)
  const wrong = keys.includes(button.key) || button.menu.some((a) => keys.includes(a.key))
  const place = editor.index.places.get(button.key)
  return (
    <Node nodeKey={button.key} label={button.label || t("messages.button.title")} className="dm-inline" wrong={wrong}>
      {button.mode === "menu" ? (
        <span className={cn("d-more", button.disabled && "d-disabled")}>
          <DiscordIcon name="more" size={18} />
        </span>
      ) : (
        <span className={buttonClass(button.mode === "link" ? "secondary" : button.style, button.disabled)}>
          <ButtonContent
            label={button.label || (button.emoji ? "" : t("messages.button.title"))}
            emoji={button.emoji}
            link={button.mode === "link"}
          />
        </span>
      )}
      {place?.doc === ROOT && button.reply && button.mode === "act" && <span className="sr-only">{t("messages.click.reply")}</span>}
    </Node>
  )
}

function ButtonsBody({ block }: { block: BlockOf<"buttons"> }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  return (
    <div className="d-action-row">
      {block.buttons.map((button) => (
        <ButtonNode key={button.key} button={button} />
      ))}
      {block.buttons.length < LIMITS.buttons && (
        <button
          type="button"
          className="dm-add dm-short"
          aria-label={t("messages.addButton")}
          title={t("messages.addButton")}
          onClick={(e) => {
            e.stopPropagation()
            editor.change((_, next) => {
              const node = next.places.get(block.key)?.node
              if (!node || !("buttons" in node)) return
              const button = newButton()
              node.buttons.push(button)
              return button.key
            })
          }}
        >
          <AddIcon />
        </button>
      )}
    </div>
  )
}

function SectionBody({ block }: { block: BlockOf<"section"> }) {
  const { t } = useTranslation()
  return (
    <Section
      control={block.accessory === "button"}
      accessory={
        block.accessory === "button" ? <ButtonNode button={block.button} /> : <ImageCell image={block.thumbnail} className="d-thumbnail" />
      }
    >
      {block.texts.map((text) => (
        <Node key={text.key} nodeKey={text.key} label={t("messages.blocks.text")}>
          <EditableText nodeKey={text.key} content={text.content} />
        </Node>
      ))}
    </Section>
  )
}

function EntryBody({ item }: { item: DraftEntry }) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const inside = (key: string | null | undefined) => {
    for (let at = key; at; at = editor.index.places.get(at)?.parent) if (at === item.key) return true
    return false
  }
  // Ouverte quand on y travaille, ou quand il y a quelque chose à y corriger.
  const open = item.expanded || inside(editor.selected) || issues.some((i) => i.key !== item.key && inside(i.key))
  return (
    <div className="d-fold-item">
      <Node nodeKey={item.key} label={item.label || t("messages.entry.title")} className="d-fold-trigger">
        <FoldHeader label={item.label || t("messages.entry.empty")} description={item.description} open={open} />
      </Node>
      {open && (
        <div className="d-fold-panel">
          <BlockList list={item.key} />
        </div>
      )}
    </div>
  )
}
