import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import {
  AddIcon,
  CloseIcon,
  CollapseIcon,
  DeleteIcon,
  UncollapseIcon,
} from "@/components/kit/icons"
import { MessageEditor } from "@/components/message-editor"
import { ColorPicker } from "@/components/pickers/color-picker"
import { EmojiPicker } from "@/components/pickers/emoji-picker"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  LIMITS,
  newAction,
  newBlock,
  newButton,
  newEntry,
  newOption,
  newReply,
  REPLY_STYLES,
  summary,
  type BlockType,
  type Issue,
  type MenuAction,
  type MessageBlock,
  type MessageButton,
  type Reply,
  type ReplyStyle,
} from "@/lib/custom-messages"
import { cn } from "@/lib/utils"

const BLOCK_TYPES: BlockType[] = ["text", "separator", "section", "gallery", "buttons", "select", "collapsible"]
const DOT: Record<ReplyStyle, string> = {
  secondary: "bg-muted-foreground",
  primary: "bg-[#5865F2]",
  success: "bg-[#248046]",
  danger: "bg-[#DA373C]",
}

interface ListProps {
  blocks: MessageBlock[]
  onChange: (update: (blocks: MessageBlock[]) => MessageBlock[]) => void
  /** Tous les problèmes du message ; la liste prend ceux de son `prefix`. */
  issues: Issue[]
  prefix: string
  guildId: string
  /** Dans une réponse : ni menu, ni bouton qui répond à son tour. */
  inReply?: boolean
  /** Dans une partie repliable : pas de repliable dans un repliable. */
  folded?: boolean
}

/** Les blocs d'un message ou d'une réponse, et de quoi en ajouter. */
export function BlockList({ blocks, onChange, issues, prefix, guildId, inReply, folded }: ListProps) {
  const { t } = useTranslation()
  const general = issues.filter((i) => i.path === prefix)
  const types = BLOCK_TYPES.filter(
    (type) => !(inReply && type === "select") && !(folded && type === "collapsible")
  )

  const move = (index: number, offset: -1 | 1) =>
    onChange((current) => {
      const next = [...current]
      const [moved] = next.splice(index, 1)
      next.splice(index + offset, 0, moved)
      return next
    })

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {blocks.map((block, index) => (
        <BlockEditor
          key={block.key}
          block={block}
          index={index}
          count={blocks.length}
          path={`${prefix}${index}`}
          issues={issues}
          guildId={guildId}
          inReply={inReply}
          onChange={(next) => onChange((current) => current.map((b) => (b.key === next.key ? next : b)))}
          onMove={(offset) => move(index, offset)}
          onRemove={() => onChange((current) => current.filter((b) => b.key !== block.key))}
        />
      ))}

      {general.length > 0 && (
        <p role="alert" className="text-sm text-destructive">
          {general.map((i) => t(`messages.invalid.${i.code}`)).join(" ")}
        </p>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" className="self-start" disabled={blocks.length >= LIMITS.blocks}>
            <AddIcon data-icon="inline-start" />
            {t("messages.addBlock")}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-max">
          {types.map((type) => (
            <DropdownMenuItem key={type} onSelect={() => onChange((current) => [...current, newBlock(type)])}>
              {t(`messages.blocks.${type}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

interface BlockEditorProps {
  block: MessageBlock
  index: number
  count: number
  path: string
  issues: Issue[]
  guildId: string
  inReply?: boolean
  onChange: (block: MessageBlock) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

/** Un bloc du message : son nom, ses réglages, sa place. */
function BlockEditor({ block, index, count, path, issues, guildId, inReply, onChange, onMove, onRemove }: BlockEditorProps) {
  const { t } = useTranslation()
  const name = t(`messages.blocks.${block.type}`)
  const own = issues.filter((i) => i.path === path)
  const inside = issues.some((i) => i.path.startsWith(`${path}:`) || i.path.startsWith(`${path}.`))

  return (
    <Card
      className={cn(
        "gap-3 p-3 shadow-xs ring-0",
        inReply && "border bg-background",
        (own.length > 0 || inside) && "ring-1 ring-destructive/50"
      )}
    >
      <div className="flex items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate px-1 text-sm font-medium">{name}</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={index === 0}
          aria-label={t("messages.moveUp", { name })}
          onClick={() => onMove(-1)}
        >
          <UncollapseIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={index === count - 1}
          aria-label={t("messages.moveDown", { name })}
          onClick={() => onMove(1)}
        >
          <CollapseIcon />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("messages.removeBlock", { name })}
          onClick={onRemove}
        >
          <DeleteIcon />
        </Button>
      </div>

      <Body block={block} path={path} issues={issues} guildId={guildId} inReply={inReply} onChange={onChange} />

      {own.length > 0 && (
        <p role="alert" className="px-1 text-sm text-destructive">
          {own.map((i) => t(`messages.invalid.${i.code}`)).join(" ")}
        </p>
      )}
    </Card>
  )
}

function Body({
  block,
  path,
  issues,
  guildId,
  inReply,
  onChange,
}: {
  block: MessageBlock
  path: string
  issues: Issue[]
  guildId: string
  inReply?: boolean
  onChange: (block: MessageBlock) => void
}) {
  const { t } = useTranslation()

  switch (block.type) {
    case "text":
      return (
        <MessageEditor
          value={block.content}
          onChange={(content) => onChange({ ...block, content })}
          guildId={guildId}
          maxLength={LIMITS.text}
          placeholder={t("messages.textPlaceholder")}
        />
      )

    case "separator":
      return (
        <div className="flex flex-wrap gap-x-6 gap-y-2 px-1 text-sm">
          <label className="flex items-center gap-2">
            <Switch checked={block.line} onCheckedChange={(line) => onChange({ ...block, line })} />
            {t("messages.separatorLine")}
          </label>
          <label className="flex items-center gap-2">
            <Switch checked={block.large} onCheckedChange={(large) => onChange({ ...block, large })} />
            {t("messages.separatorLarge")}
          </label>
        </div>
      )

    case "gallery":
      return (
        <div className="flex flex-col gap-2">
          {block.images.map((image, i) => (
            <div key={i} className="flex gap-2">
              <Input
                type="url"
                value={image.url}
                aria-label={t("messages.imageNumber", { number: i + 1 })}
                placeholder={t("messages.imagePlaceholder")}
                maxLength={LIMITS.imageUrl}
                onChange={(e) =>
                  onChange({
                    ...block,
                    images: block.images.map((v, n) => (n === i ? { ...v, url: e.target.value } : v)),
                  })
                }
              />
              {block.images.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("messages.removeImage")}
                  onClick={() => onChange({ ...block, images: block.images.filter((_, n) => n !== i) })}
                >
                  <CloseIcon />
                </Button>
              )}
            </div>
          ))}
          {block.images.length < LIMITS.images && (
            <AddButton label={t("messages.addImage")} onClick={() => onChange({ ...block, images: [...block.images, { url: "" }] })} />
          )}
        </div>
      )

    case "section":
      return (
        <div className="flex flex-col gap-3">
          {block.texts.map((text, i) => (
            <div key={i} className="flex flex-col gap-1">
              <MessageEditor
                value={text}
                onChange={(value) => onChange({ ...block, texts: block.texts.map((v, n) => (n === i ? value : v)) })}
                guildId={guildId}
                maxLength={LIMITS.text}
                minHeight={64}
                placeholder={t("messages.textPlaceholder")}
              />
              {block.texts.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-end text-muted-foreground"
                  onClick={() => onChange({ ...block, texts: block.texts.filter((_, n) => n !== i) })}
                >
                  {t("messages.removeText")}
                </Button>
              )}
            </div>
          ))}
          {block.texts.length < LIMITS.sectionTexts && (
            <AddButton label={t("messages.addText")} onClick={() => onChange({ ...block, texts: [...block.texts, ""] })} />
          )}
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={block.button ? "button" : "thumbnail"}
            aria-label={t("messages.accessory")}
            onValueChange={(next) => {
              if (next === "button") onChange({ ...block, button: newButton(), thumbnail: null })
              if (next === "thumbnail") onChange({ ...block, button: null, thumbnail: { url: "" } })
            }}
          >
            <ToggleGroupItem value="thumbnail">{t("messages.thumbnail")}</ToggleGroupItem>
            <ToggleGroupItem value="button">{t("messages.button")}</ToggleGroupItem>
          </ToggleGroup>
          {block.button ? (
            <ButtonFields
              button={block.button}
              path={`${path}:0/`}
              issues={issues}
              guildId={guildId}
              inReply={inReply}
              onChange={(button) => onChange({ ...block, button })}
            />
          ) : (
            <Input
              type="url"
              value={block.thumbnail?.url ?? ""}
              aria-label={t("messages.thumbnail")}
              placeholder={t("messages.imagePlaceholder")}
              maxLength={LIMITS.imageUrl}
              onChange={(e) => onChange({ ...block, thumbnail: { ...block.thumbnail, url: e.target.value } })}
            />
          )}
        </div>
      )

    case "buttons":
      return (
        <div className="flex flex-col gap-2">
          {block.buttons.map((button, i) => (
            <div key={button.key} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <ButtonFields
                  button={button}
                  path={`${path}:${i}/`}
                  issues={issues}
                  guildId={guildId}
                  inReply={inReply}
                  onChange={(next) => onChange({ ...block, buttons: block.buttons.map((v, n) => (n === i ? next : v)) })}
                />
              </div>
              {block.buttons.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t("messages.removeButton")}
                  onClick={() => onChange({ ...block, buttons: block.buttons.filter((_, n) => n !== i) })}
                >
                  <CloseIcon />
                </Button>
              )}
            </div>
          ))}
          {block.buttons.length < LIMITS.buttons && (
            <AddButton label={t("messages.addButton")} onClick={() => onChange({ ...block, buttons: [...block.buttons, newButton()] })} />
          )}
        </div>
      )

    case "select":
      return (
        <div className="flex flex-col gap-3">
          <Input
            value={block.placeholder}
            aria-label={t("messages.menuPlaceholder")}
            placeholder={t("messages.menuPlaceholder")}
            maxLength={LIMITS.placeholder}
            onChange={(e) => onChange({ ...block, placeholder: e.target.value })}
          />
          {block.options.map((option, i) => {
            const update = (changes: Partial<typeof option>) =>
              onChange({ ...block, options: block.options.map((v, n) => (n === i ? { ...v, ...changes } : v)) })
            return (
              <div key={option.key} className="flex flex-col gap-2 rounded-lg border p-2">
                <div className="flex items-center gap-2">
                  <h4 className="min-w-0 flex-1 truncate px-1 text-xs font-medium text-muted-foreground">
                    {t("messages.optionNumber", { number: i + 1 })}
                  </h4>
                  {block.options.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("messages.removeOption")}
                      onClick={() => onChange({ ...block, options: block.options.filter((_, n) => n !== i) })}
                    >
                      <CloseIcon />
                    </Button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <EmojiPicker
                    value={option.emoji}
                    onChange={(emoji) => update({ emoji })}
                    guildId={guildId}
                    allowNone
                    placeholder={t("messages.buttonEmoji")}
                  />
                  <Input
                    className="min-w-40 flex-1"
                    value={option.label}
                    aria-label={t("messages.optionLabel")}
                    placeholder={t("messages.optionLabel")}
                    maxLength={LIMITS.optionLabel}
                    onChange={(e) => update({ label: e.target.value })}
                  />
                </div>
                <Input
                  value={option.description}
                  aria-label={t("messages.optionDescription")}
                  placeholder={t("messages.optionDescription")}
                  maxLength={LIMITS.optionDescription}
                  onChange={(e) => update({ description: e.target.value })}
                />
                <ReplyEditor
                  reply={option.reply}
                  onChange={(change) =>
                    onChange({
                      ...block,
                      options: block.options.map((v, n) => (n === i ? { ...v, reply: change(v.reply) } : v)),
                    })
                  }
                  issues={issues}
                  prefix={`${path}:${i}/`}
                  guildId={guildId}
                />
              </div>
            )
          })}
          {block.options.length < LIMITS.options && (
            <AddButton label={t("messages.addOption")} onClick={() => onChange({ ...block, options: [...block.options, newOption()] })} />
          )}
        </div>
      )

    case "collapsible":
      return (
        <div className="flex flex-col gap-3">
          {block.items.map((item, i) => {
            const update = (changes: Partial<typeof item>) =>
              onChange({ ...block, items: block.items.map((v, n) => (n === i ? { ...v, ...changes } : v)) })
            const prefix = `${path}.${i}.`
            return (
              <div key={item.key} className="flex flex-col gap-2 rounded-lg border p-2">
                <div className="flex items-center gap-2">
                  <h4 className="min-w-0 flex-1 truncate px-1 text-xs font-medium text-muted-foreground">
                    {t("messages.itemNumber", { number: i + 1 })}
                  </h4>
                  {block.items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("messages.removeItem")}
                      onClick={() => onChange({ ...block, items: block.items.filter((_, n) => n !== i) })}
                    >
                      <CloseIcon />
                    </Button>
                  )}
                </div>
                <Input
                  value={item.label}
                  aria-label={t("messages.itemTitle")}
                  placeholder={t("messages.itemTitle")}
                  maxLength={LIMITS.itemLabel}
                  onChange={(e) => update({ label: e.target.value })}
                />
                <Input
                  value={item.description}
                  aria-label={t("messages.itemDescription")}
                  placeholder={t("messages.itemDescription")}
                  maxLength={LIMITS.itemDescription}
                  onChange={(e) => update({ description: e.target.value })}
                />
                <label className="flex items-center gap-2 px-1 text-sm">
                  <Switch checked={item.expanded} onCheckedChange={(expanded) => update({ expanded })} />
                  {t("messages.itemExpanded")}
                </label>
                <Foldable
                  title={t("messages.itemContent")}
                  preview={summary({ accent_color: null, spoiler: false, blocks: item.blocks })}
                  faulty={issues.some((issue) => issue.path.startsWith(prefix))}
                >
                  <BlockList
                    blocks={item.blocks}
                    onChange={(change) =>
                      onChange({
                        ...block,
                        items: block.items.map((v, n) => (n === i ? { ...v, blocks: change(v.blocks) } : v)),
                      })
                    }
                    issues={issues}
                    prefix={prefix}
                    guildId={guildId}
                    inReply={inReply}
                    folded
                  />
                </Foldable>
              </div>
            )
          })}
          {block.items.length < LIMITS.items && (
            <AddButton label={t("messages.addItem")} onClick={() => onChange({ ...block, items: [...block.items, newEntry()] })} />
          )}
        </div>
      )
  }
}

function ButtonFields({
  button,
  path,
  issues,
  guildId,
  inReply,
  onChange,
}: {
  button: MessageButton
  path: string
  issues: Issue[]
  guildId: string
  inReply?: boolean
  onChange: (button: MessageButton) => void
}) {
  const { t } = useTranslation()
  const mode = button.menu ? "menu" : button.url !== null ? "link" : "reply"
  // `path` finit par « / » : les actions du menu s'adressent « bloc:bouton:action/ ».
  const stem = path.slice(0, -1)

  // Ce qui a été écrit reste gardé quand on essaie une autre action.
  const pick = (next: string) => {
    const savedMenu = button.menu ?? button.savedMenu
    if (next === "link") onChange({ ...button, url: button.url ?? "", menu: null, savedMenu })
    if (next === "reply") {
      onChange({
        ...button,
        url: null,
        menu: null,
        savedMenu,
        style: button.style ?? "secondary",
        reply: button.reply ?? newReply(),
      })
    }
    if (next === "menu") onChange({ ...button, url: null, menu: savedMenu ?? [newAction()] })
  }

  return (
    <div className="flex flex-col gap-2">
      {!button.menu && (
        <div className="flex flex-wrap gap-2">
          <EmojiPicker
            value={button.emoji}
            onChange={(emoji) => onChange({ ...button, emoji })}
            guildId={guildId}
            allowNone
            placeholder={t("messages.buttonEmoji")}
          />
          <Input
            className="min-w-32 flex-1"
            value={button.label}
            aria-label={t("messages.buttonLabel")}
            placeholder={t("messages.buttonLabel")}
            maxLength={LIMITS.label}
            onChange={(e) => onChange({ ...button, label: e.target.value })}
          />
        </div>
      )}

      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        value={mode}
        aria-label={t("messages.buttonAction")}
        onValueChange={pick}
      >
        <ToggleGroupItem value="link">{t("messages.actionLink")}</ToggleGroupItem>
        {!inReply && <ToggleGroupItem value="reply">{t("messages.actionReply")}</ToggleGroupItem>}
        <ToggleGroupItem value="menu">{t("messages.actionMenu")}</ToggleGroupItem>
      </ToggleGroup>

      {button.menu ? (
        <MenuFields
          actions={button.menu}
          path={stem}
          issues={issues}
          guildId={guildId}
          inReply={inReply}
          onChange={(change) => onChange({ ...button, menu: change(button.menu as MenuAction[]) })}
        />
      ) : button.url !== null ? (
        <Input
          type="url"
          value={button.url}
          aria-label={t("messages.buttonUrl")}
          placeholder="https://"
          maxLength={LIMITS.buttonUrl}
          onChange={(e) => onChange({ ...button, url: e.target.value })}
        />
      ) : (
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={button.style ?? "secondary"}
            aria-label={t("messages.buttonColor")}
            onValueChange={(style) => style && onChange({ ...button, style: style as ReplyStyle })}
          >
            {REPLY_STYLES.map((style) => (
              <ToggleGroupItem key={style} value={style} aria-label={t(`messages.styles.${style}`)}>
                <span className={cn("size-3 rounded-full", DOT[style])} />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {button.reply && (
            <ReplyEditor
              reply={button.reply}
              onChange={(change) => onChange({ ...button, reply: change(button.reply as Reply) })}
              issues={issues}
              prefix={path}
              guildId={guildId}
            />
          )}
        </>
      )}
    </div>
  )
}

/** Les actions d'un bouton « … » : un lien ou une réponse chacune. */
function MenuFields({
  actions,
  path,
  issues,
  guildId,
  inReply,
  onChange,
}: {
  actions: MenuAction[]
  path: string
  issues: Issue[]
  guildId: string
  inReply?: boolean
  onChange: (change: (actions: MenuAction[]) => MenuAction[]) => void
}) {
  const { t } = useTranslation()

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="px-1 text-xs text-muted-foreground">{t("messages.menuHint")}</p>
      {actions.map((action, i) => {
        const update = (changes: Partial<MenuAction>) =>
          onChange((all) => all.map((v, n) => (n === i ? { ...v, ...changes } : v)))
        return (
          <div key={action.key} className="flex min-w-0 flex-col gap-2 rounded-lg border p-2">
            <div className="flex items-center gap-2">
              <h5 className="min-w-0 flex-1 truncate px-1 text-xs font-medium text-muted-foreground">
                {t("messages.actionNumber", { number: i + 1 })}
              </h5>
              {actions.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("messages.removeAction")}
                  onClick={() => onChange((all) => all.filter((_, n) => n !== i))}
                >
                  <CloseIcon />
                </Button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <EmojiPicker
                value={action.emoji}
                onChange={(emoji) => update({ emoji })}
                guildId={guildId}
                allowNone
                placeholder={t("messages.buttonEmoji")}
              />
              <Input
                className="min-w-32 flex-1"
                value={action.label}
                aria-label={t("messages.actionLabel")}
                placeholder={t("messages.actionLabel")}
                maxLength={LIMITS.label}
                onChange={(e) => update({ label: e.target.value })}
              />
            </div>
            <Input
              value={action.description}
              aria-label={t("messages.optionDescription")}
              placeholder={t("messages.optionDescription")}
              maxLength={LIMITS.actionDescription}
              onChange={(e) => update({ description: e.target.value })}
            />
            {!inReply && (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={action.url !== null ? "link" : "reply"}
                aria-label={t("messages.buttonAction")}
                onValueChange={(next) => {
                  if (next === "link") update({ url: action.url ?? "" })
                  if (next === "reply") update({ url: null, reply: action.reply ?? newReply() })
                }}
              >
                <ToggleGroupItem value="link">{t("messages.actionLink")}</ToggleGroupItem>
                <ToggleGroupItem value="reply">{t("messages.actionReply")}</ToggleGroupItem>
              </ToggleGroup>
            )}
            {action.url !== null ? (
              <Input
                type="url"
                value={action.url}
                aria-label={t("messages.buttonUrl")}
                placeholder="https://"
                maxLength={LIMITS.buttonUrl}
                onChange={(e) => update({ url: e.target.value })}
              />
            ) : (
              <>
                <label className="flex items-center gap-2 px-1 text-sm">
                  <Switch checked={action.danger} onCheckedChange={(danger) => update({ danger })} />
                  {t("messages.actionDanger")}
                </label>
                {action.reply && (
                  <ReplyEditor
                    reply={action.reply}
                    onChange={(change) =>
                      onChange((all) => all.map((v, n) => (n === i ? { ...v, reply: change(v.reply as Reply) } : v)))
                    }
                    issues={issues}
                    prefix={`${path}:${i}/`}
                    guildId={guildId}
                  />
                )}
              </>
            )}
          </div>
        )
      })}
      {actions.length < LIMITS.actions && (
        <AddButton label={t("messages.addAction")} onClick={() => onChange((all) => [...all, newAction()])} />
      )}
    </div>
  )
}

/** Une partie repliée tant qu'on ne l'écrit pas. */
function Foldable({
  title,
  preview,
  faulty,
  children,
}: {
  title: string
  preview: string
  faulty: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  // Un problème à l'intérieur ne doit pas rester caché. La partie reste ouverte
  // une fois corrigée : elle ne se referme pas sous les doigts.
  if (faulty && !open) setOpen(true)

  return (
    <div className={cn("flex min-w-0 flex-col gap-3 rounded-lg border bg-muted/30 p-2", faulty && "border-destructive/50")}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-full justify-between gap-2"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="min-w-0 truncate">
          {title}
          <span className="ml-2 font-normal text-muted-foreground">{preview}</span>
        </span>
        {open ? <UncollapseIcon /> : <CollapseIcon />}
      </Button>
      {open && children}
    </div>
  )
}

/** Le conteneur qu'un bouton, une option ou une action répond. */
function ReplyEditor({
  reply,
  onChange,
  issues,
  prefix,
  guildId,
}: {
  reply: Reply
  onChange: (change: (reply: Reply) => Reply) => void
  issues: Issue[]
  prefix: string
  guildId: string
}) {
  const { t } = useTranslation()

  return (
    <Foldable
      title={t("messages.reply")}
      preview={summary(reply) || t("messages.replyEmpty")}
      faulty={issues.some((i) => i.path.startsWith(prefix))}
    >
      <p className="px-1 text-xs text-muted-foreground">{t("messages.replyHint")}</p>
      <ColorPicker
        value={reply.accent_color === null ? null : `#${reply.accent_color.toString(16).padStart(6, "0").toUpperCase()}`}
        onChange={(hex) => onChange((r) => ({ ...r, accent_color: hex ? parseInt(hex.slice(1), 16) : null }))}
        defaultColor="#2B2D31"
        allowReset
        resetLabel={t("messages.noColor")}
      />
      <BlockList
        blocks={reply.blocks}
        onChange={(change) => onChange((r) => ({ ...r, blocks: change(r.blocks) }))}
        issues={issues}
        prefix={prefix}
        guildId={guildId}
        inReply
      />
    </Foldable>
  )
}

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" onClick={onClick} className="w-fit self-start text-muted-foreground">
      <AddIcon data-icon="inline-start" />
      {label}
    </Button>
  )
}
