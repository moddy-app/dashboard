import { createContext, useCallback, useContext, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"

import {
  buttonClass,
  ButtonContent,
  Container,
  DiscordIcon,
  DiscordMarkdown,
  FoldHeader,
  FoldPanel,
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
  ButtonsIcon,
  CopyIcon,
  DeleteIcon,
  DragIcon,
  EmojiIcon,
  HeadingIcon,
  ImageIcon,
  ItalicIcon,
  LinkIcon,
  MentionIcon,
  StrikeIcon,
} from "@/components/kit/icons"
import type { KitIcon } from "@/components/kit/types"
import { DayDivider, DiscordWindow } from "@/components/messages/discord-window"
import { BLOCK_ICONS } from "@/components/messages/labels"
import { MentionPicker } from "@/components/messages/mention-picker"
import { NodeMenu } from "@/components/messages/node-menu"
import { type Spot, useEditorContext } from "@/components/messages/use-editor"
import { textFormatter, type Format } from "@/components/messages/text-format"
import { useMotion } from "@/components/messages/use-motion"
import { EmojiPicker } from "@/components/pickers"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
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
  type DraftIndex,
} from "@/lib/custom-messages"
import { cn } from "@/lib/utils"
import type { Channel } from "@/types/api"

// Le message tel que Discord l'affiche, sauf qu'on le modifie en cliquant dessus.

interface CanvasContextValue {
  /** L'élément glissé, ou `newKey(type)` quand il vient de la palette. */
  dragging: string | null
  setDragging: (key: string | null) => void
  /** Où l'élément glissé tomberait si on le lâchait. */
  spot: Spot | null
  setSpot: (spot: Spot | null) => void
  /** La place de la barre d'outils, fixe en haut : au-dessus de l'élément, elle cacherait son voisin. */
  bar: HTMLElement | null
}

const CanvasContext = createContext<CanvasContextValue>({ dragging: null, setDragging: () => undefined, spot: null, setSpot: () => undefined, bar: null })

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
  channel?: Channel
  /** Remplace le salon en haut quand on écrit la réponse d'un bouton. */
  header?: ReactNode
  dragging: string | null
  setDragging: (key: string | null) => void
}

export function Canvas({ identity, time, theme, channel, header, dragging, setDragging }: CanvasProps) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const root = useRef<HTMLDivElement>(null)
  useMotion(root)
  const [spot, moveSpot] = useState<Spot | null>(null)
  // `dragover` part en continu : ne redessiner que si la place change.
  const setSpot = useCallback((next: Spot | null) => moveSpot((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next)), [])
  const shown = dragging ? spot : null
  const [menu, setMenu] = useState<string | null>(null)
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const { doc } = editor
  const isReply = doc.key !== ROOT

  return (
    <CanvasContext.Provider value={{ dragging, setDragging, spot: shown, setSpot, bar }}>
      <DiscordWindow theme={theme} channel={channel} header={header}>
        <NodeMenu nodeKey={menu}>
        <div
          ref={root}
          onContextMenu={(e) => {
            const target = e.target as HTMLElement
            // Dans un texte qu'on écrit, le menu du navigateur : coller, corriger.
            if (target.closest("textarea")) return e.stopPropagation()
            setMenu(target.closest<HTMLElement>("[data-key]")?.dataset.key ?? null)
          }}
          // Personne plus bas n'en a voulu : sous le message, on ajoute à la fin.
          onDragOver={(e) => {
            const end: Spot = { in: "list", list: doc.key, at: doc.blocks.length }
            const free = dragging && !(e.target as HTMLElement).closest(".dm-node, .d-message") && editor.accepts(dragging, end)
            if (free) e.preventDefault()
            setSpot(free ? end : null)
          }}
          onDrop={(e) => {
            e.preventDefault()
            if (dragging && spot) editor.drop(dragging, spot)
            setSpot(null)
            setDragging(null)
          }}
          className={cn("dm-edit relative min-h-full pb-36", dragging && "dm-dragging")}
          // Cliquer à côté du message ne sélectionne plus rien.
          onClick={() => editor.select(null)}
        >
          {/* La barre d'outils se pose sur la date : rien ne bouge quand elle arrive. */}
          <div ref={setBar} className="pointer-events-none sticky top-2 z-20 mx-2 flex h-0 justify-center" />
          <DayDivider />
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
        </NodeMenu>
      </DiscordWindow>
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
  const { dragging, setDragging, spot } = useContext(CanvasContext)
  const hover = useHover()
  const selected = editor.selected === nodeKey
  const place = editor.index.places.get(nodeKey)
  // Pendant qu'on écrit, glisser dans le texte sélectionne des mots.
  const writing = editor.place && "content" in editor.place.node && holds(editor.index, nodeKey, editor.selected)
  const draggable = !!place && place.kind !== "text" && !writing
  const joining = spot?.in === "join" && spot.key === nodeKey ? spot : null
  const bad = wrong ?? issues.some((i) => i.key === nodeKey)
  // Ce qu'on vient d'ajouter peut être sous le bord, ou derrière la palette.
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (selected) box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [selected])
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
      ref={box}
      role="button"
      tabIndex={0}
      data-key={nodeKey}
      aria-label={label}
      aria-pressed={selected}
      onClick={select}
      onKeyDown={onKeyDown}
      draggable={draggable}
      onDragStart={draggable ? (e) => startDrag(e, nodeKey, setDragging) : undefined}
      onDragEnd={draggable ? () => setDragging(null) : undefined}
      onDragOver={(e) => {
        if (!place?.list) return
        const box = e.currentTarget.getBoundingClientRect()
        const later = place.kind === "button" || place.kind === "image" ? e.clientX > box.left + box.width / 2 : e.clientY > box.top + box.height / 2
        hover(e, place.kind === "block" ? { in: "list", list: place.parent, at: place.index + (later ? 1 : 0) } : { in: "join", key: nodeKey, after: later })
      }}
      className={cn("dm-node", joining && (joining.after ? "dm-after" : "dm-before"), place?.kind === "entry" && "dm-row", selected && "dm-selected", bad && "dm-wrong", dragging === nodeKey && "dm-dragged", className)}
    >
      {children}
    </div>
  )
}

/* ------------------------------------------------------- listes de blocs */

const holds = (index: DraftIndex, ancestor: string, key: string | null) => {
  for (let at = key; at; at = index.places.get(at)?.parent ?? null) if (at === ancestor) return true
  return false
}

function startDrag(event: DragEvent<HTMLElement>, key: string, setDragging: (key: string) => void) {
  event.stopPropagation()
  event.dataTransfer.effectAllowed = "move"
  event.dataTransfer.setData("text/plain", "")
  // Après le départ : changer la page pendant `dragstart` annule le geste.
  setTimeout(() => setDragging(key))
}

/** Survolé avec un élément : dire où il tomberait, si cette place l'accepte. */
function useHover() {
  const { editor } = useEditorContext()
  const { dragging, setSpot } = useContext(CanvasContext)
  return (event: DragEvent, spot: Spot) => {
    if (!dragging || !editor.accepts(dragging, spot)) return
    event.preventDefault()
    event.stopPropagation()
    setSpot(spot)
  }
}

/** Un emplacement entre deux blocs. */
function useDrop(list: string, at: number) {
  const { editor } = useEditorContext()
  const { dragging, spot } = useContext(CanvasContext)
  const hover = useHover()
  const here: Spot = { in: "list", list, at }
  return {
    accepts: dragging !== null && editor.accepts(dragging, here),
    over: spot?.in === "list" && spot.list === list && spot.at === at,
    handlers: { onDragOver: (event: DragEvent) => hover(event, here) },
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
  const { over, accepts, handlers } = useDrop(list, at)
  return (
    <div className={cn("dm-gap", accepts && "dm-open", over && "dm-over")} {...handlers} onClick={(e) => e.stopPropagation()}>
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
          <Grip nodeKey={block.key} />
          {block.type === "text" && <Beside nodeKey={block.key} />}
          {editor.selected === block.key && block.type !== "text" && <Toolbar nodeKey={block.key} />}
          <BlockBody block={block} nested={nested} followed={index < blocks.length - 1} beside={[blocks[index - 1], blocks[index + 1]]} />
        </Node>
      ))}
      {blocks.length < LIMITS.blocks && (
        <AddMenu list={list} at={blocks.length}>
          <button type="button" className={cn("dm-add", blocks.length === 0 && "dm-empty", end.accepts && "dm-open", end.over && "dm-over")} {...end.handlers} onClick={(e) => e.stopPropagation()}>
            <AddIcon />
            {t("messages.addBlock")}
          </button>
        </AddMenu>
      )}
    </>
  )
}

/** La poignée d'un bloc, dans la marge, comme dans un document. */
function Grip({ nodeKey }: { nodeKey: string }) {
  const { t } = useTranslation()
  const { setDragging } = useContext(CanvasContext)
  return (
    <span
      draggable
      aria-hidden
      title={t("messages.drag")}
      className="dm-grip"
      onDragStart={(e) => {
        const block = e.currentTarget.parentElement
        if (block) e.dataTransfer.setDragImage(block, 8, 12)
        startDrag(e, nodeKey, setDragging)
      }}
      onDragEnd={() => setDragging(null)}
    >
      <DragIcon />
    </span>
  )
}

/** À droite d'un texte : y mettre une image ou un bouton, d'un clic ou en l'y déposant. */
function Beside({ nodeKey }: { nodeKey: string }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const { dragging, spot } = useContext(CanvasContext)
  const hover = useHover()
  const added = useRef(false)
  if (dragging) {
    const here: Spot = { in: "beside", key: nodeKey }
    if (!editor.accepts(dragging, here)) return null
    return (
      <div className={cn("dm-beside-drop", spot?.in === "beside" && spot.key === nodeKey && "dm-over")} onDragOver={(e) => hover(e, here)}>
        {t("messages.beside.drop")}
      </div>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className="dm-beside" aria-label={t("messages.beside.add")} title={t("messages.beside.add")} onClick={(e) => e.stopPropagation()}>
          <AddIcon />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="right"
        align="center"
        onClick={(e) => e.stopPropagation()}
        onCloseAutoFocus={(e) => {
          if (added.current) e.preventDefault()
          added.current = false
        }}
      >
        <DropdownMenuLabel>{t("messages.beside.add")}</DropdownMenuLabel>
        {(["image", "button"] as const).map((kind) => (
          <DropdownMenuItem
            key={kind}
            onSelect={() => {
              added.current = true
              editor.setBeside(nodeKey, kind)
            }}
          >
            {kind === "image" ? <ImageIcon /> : <ButtonsIcon />}
            {t(`messages.${kind}.title`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
  const { bar } = useContext(CanvasContext)
  const place = editor.index.places.get(nodeKey)
  if (!place || !bar) return null
  const count = place.list?.length ?? 0
  return createPortal(
    <div
      role="toolbar"
      aria-label={t("messages.toolbar")}
      className="pointer-events-auto flex h-10 max-w-full animate-in cursor-default items-center gap-0.5 overflow-x-auto rounded-2xl border bg-popover px-1 font-sans text-popover-foreground shadow-lg duration-200 ease-out fade-in-0 zoom-in-96 slide-in-from-top-2"
      onClick={(e) => e.stopPropagation()}
    >
      {children}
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

  // Le champ se lit au clic : sa sélection a pu changer depuis le dernier rendu.
  const formatter = () => textFormatter(field.current, value, onChange, t)
  const apply = (format: Format) => () => formatter().apply(format)
  const insert = (text: string) => formatter().insert(text)

  const trigger = (Icon: KitIcon, label: string) => (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label}>
      <Icon />
    </Button>
  )

  return (
    <>
      <Tool icon={HeadingIcon} label={t("messages.format.heading")} onClick={apply("heading")} />
      <Tool icon={BoldIcon} label={t("messages.format.bold")} onClick={apply("bold")} />
      <Tool icon={ItalicIcon} label={t("messages.format.italic")} onClick={apply("italic")} />
      <span className="hidden sm:contents">
        <Tool icon={StrikeIcon} label={t("messages.format.strike")} onClick={apply("strike")} />
      </span>
      <Tool icon={LinkIcon} label={t("messages.format.link")} onClick={apply("link")} />
      <EmojiPicker value={null} onChange={(v) => v && insert(v)} trigger={trigger(EmojiIcon, t("messages.format.emoji"))} />
      <MentionPicker onPick={insert} trigger={trigger(MentionIcon, t("messages.format.mention"))} />
      <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
    </>
  )
}

/** Un texte : mis en forme tant qu'on ne l'écrit pas, son markdown sinon. */
function EditableText({ nodeKey, content }: { nodeKey: string; content: string }) {
  const { t } = useTranslation()
  const { editor, field } = useEditorContext()
  const editing = editor.selected === nodeKey
  const placeholder = t("messages.textPlaceholder")

  useEffect(() => {
    if (!editing) return
    const el = field.current
    el?.focus({ preventScroll: true })
    el?.setSelectionRange(el.value.length, el.value.length)
  }, [editing, field])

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
  const { dragging } = useContext(CanvasContext)
  const inside = (key: string) => holds(editor.index, item.key, key)
  // S'attarder dessus avec un bloc l'ouvre, pour l'y déposer.
  const [peeked, setPeeked] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const peeking = peeked && dragging !== null
  // Ouverte quand on y travaille, ou quand il y a quelque chose à y corriger.
  const open = peeking || item.expanded || (editor.selected !== null && inside(editor.selected)) || issues.some((i) => i.key !== item.key && inside(i.key))
  return (
    <div
      className="d-fold-item"
      onDragEnter={() => {
        clearTimeout(timer.current)
        if (dragging && dragging !== item.key) timer.current = setTimeout(() => setPeeked(true), 400)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as HTMLElement | null)) return
        clearTimeout(timer.current)
        setPeeked(false)
      }}
      onDrop={() => clearTimeout(timer.current)}
    >
      <Node nodeKey={item.key} label={item.label || t("messages.entry.title")} className="d-fold-trigger">
        <FoldHeader label={item.label || t("messages.entry.empty")} description={item.description} open={open} />
      </Node>
      <FoldPanel open={open}>
        <BlockList list={item.key} />
      </FoldPanel>
    </div>
  )
}
