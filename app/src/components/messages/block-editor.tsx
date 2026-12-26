import { useTranslation } from "react-i18next"

import {
  AddIcon,
  CloseIcon,
  CollapseIcon,
  DeleteIcon,
  UncollapseIcon,
} from "@/components/kit/icons"
import { MessageEditor } from "@/components/message-editor"
import { EmojiPicker } from "@/components/pickers/emoji-picker"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { LIMITS, newButton, type EditorBlock, type Issue, type LinkButton } from "@/lib/custom-messages"
import { cn } from "@/lib/utils"

interface BlockEditorProps {
  block: EditorBlock
  index: number
  count: number
  guildId: string
  issues: Issue[]
  onChange: (block: EditorBlock) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

/** Un bloc du message : son nom, ses réglages, sa place. */
export function BlockEditor({ block, index, count, guildId, issues, onChange, onMove, onRemove }: BlockEditorProps) {
  const { t } = useTranslation()
  const name = t(`messages.blocks.${block.type}`)

  return (
    <Card className={cn("gap-3 p-3 shadow-xs ring-0", issues.length > 0 && "ring-1 ring-destructive/50")}>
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

      <Body block={block} guildId={guildId} onChange={onChange} />

      {issues.length > 0 && (
        <p role="alert" className="px-1 text-sm text-destructive">
          {issues.map((i) => t(`messages.invalid.${i.code}`)).join(" ")}
        </p>
      )}
    </Card>
  )
}

function Body({
  block,
  guildId,
  onChange,
}: {
  block: EditorBlock
  guildId: string
  onChange: (block: EditorBlock) => void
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
            <ButtonFields button={block.button} guildId={guildId} onChange={(button) => onChange({ ...block, button })} />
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
            <div key={i} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <ButtonFields
                  button={button}
                  guildId={guildId}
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
  }
}

function ButtonFields({
  button,
  guildId,
  onChange,
}: {
  button: LinkButton
  guildId: string
  onChange: (button: LinkButton) => void
}) {
  const { t } = useTranslation()
  return (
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
      <Input
        type="url"
        className="min-w-48 flex-[2]"
        value={button.url}
        aria-label={t("messages.buttonUrl")}
        placeholder="https://"
        maxLength={LIMITS.buttonUrl}
        onChange={(e) => onChange({ ...button, url: e.target.value })}
      />
    </div>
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
