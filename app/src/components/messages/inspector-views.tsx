import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"

import {
  Action,
  ActionRow,
  ChannelRow,
  ChoiceRow,
  ColorRow,
  EditorNote,
  EditorPanel,
  EmojiRow,
  InfoRow,
  LinkRow,
  MessageRow,
  PickGrid,
  Reveal,
  RolesRow,
  Section,
  SelectRow,
  StepCard,
  Steps,
  SwatchRow,
  SwitchRow,
  TextRow,
} from "@/components/kit"
import {
  AddIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  BoldIcon,
  CopyIcon,
  DeleteIcon,
  ExternalIcon,
  HeadingIcon,
  HiddenIcon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  MessageIcon,
  MoreIcon,
  QuoteIcon,
  SendIcon,
  SmallTextIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/kit/icons"
import { textFormatter } from "@/components/messages/text-format"
import { useEditorContext } from "@/components/messages/use-editor"
import { BLOCK_ICONS, BUTTON_COLORS } from "@/components/messages/labels"
import { usePickableRole } from "@/components/messages/use-pickable-role"
import {
  BUTTON_STYLES,
  componentCount,
  docSummary,
  LIMITS,
  newAction,
  newEffect,
  newEntry,
  newImage,
  newOption,
  newReply,
  newText,
  ROLE_MODES,
  ROOT,
  SENDER,
  textLength,
  type BlockOf,
  type DraftAction,
  type DraftBlock,
  type DraftButton,
  type DraftEffect,
  type DraftEntry,
  type DraftImage,
  type DraftOption,
  type PlaceNode,
} from "@/lib/custom-messages"

// Le panneau de droite : les réglages de ce qui est sélectionné dans le message.

export interface InspectorProps {
  /** L'expéditeur ne change plus une fois le message publié. */
  senderLocked: boolean
  guild: { name: string; icon: string | null }
  /** Catégories de tickets du serveur ; `null` : le module n'en a pas. */
  tickets: { value: string; label: string }[] | null
  /** Le salon où partira un nouveau message ; absent quand il est déjà publié ou que c'est un modèle. */
  destination?: { value: string | null; onChange: (id: string | null) => void }
}

/** À partir de cette part de la limite, on prévient. */
const NEARLY_FULL = 0.75

const toHex = (color: number | null) => (color === null ? null : `#${color.toString(16).padStart(6, "0").toUpperCase()}`)
const fromHex = (hex: string | null) => (hex ? parseInt(hex.slice(1), 16) : null)

/** L'erreur d'un élément, s'il en a une. */
function useIssue() {
  const { t } = useTranslation()
  const { issues } = useEditorContext()
  return (key: string, codes: string[], effect?: string) => {
    const issue = issues.find((i) => i.key === key && codes.includes(i.code) && i.effect === effect)
    return issue && t(`messages.invalid.${issue.code}`)
  }
}

export function Inspector(props: InspectorProps) {
  const { editor } = useEditorContext()
  const { place, selected } = editor
  if (selected === SENDER) return <SenderPanel {...props} />
  if (!place) return <MessagePanel {...props} />
  switch (place.kind) {
    case "text":
      return <TextPanel nodeKey={place.node.key} />
    case "image":
      return <ImagePanel image={place.node as DraftImage} />
    case "button":
      return <ButtonPanel key={place.node.key} button={place.node as DraftButton} {...props} />
    case "option":
      return <OptionPanel key={place.node.key} option={place.node as DraftOption} {...props} />
    case "action":
      return <ActionPanel key={place.node.key} action={place.node as DraftAction} {...props} />
    case "entry":
      return <EntryPanel entry={place.node as DraftEntry} />
    case "block":
      return <BlockPanel block={place.node as DraftBlock} />
  }
}

/* ------------------------------------------------------------- en-tête */

/** Titre de l'élément, retour à ce qui le contient, et ce qu'on peut en faire. */
function NodePanel({ nodeKey, title, horizontal, children }: { nodeKey: string; title: string; horizontal?: boolean; children?: React.ReactNode }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const place = editor.index.places.get(nodeKey)
  const parent = place && editor.index.places.get(place.parent)
  const count = place?.list?.length ?? 0
  return (
    <EditorPanel
      title={title}
      back={{ label: parent ? nodeName(parent.node, t) : t("messages.panel.message"), onClick: () => editor.select(parent?.node.key ?? null) }}
      actions={
        place?.list && (
          <>
            {count > 1 && (
              <>
                <Action iconOnly icon={horizontal ? ArrowLeftIcon : ArrowUpIcon} label={t(horizontal ? "messages.moveLeft" : "messages.moveUp")} disabled={place.index === 0} onClick={() => editor.shift(nodeKey, -1)} />
                <Action iconOnly icon={horizontal ? ArrowRightIcon : ArrowDownIcon} label={t(horizontal ? "messages.moveRight" : "messages.moveDown")} disabled={place.index === count - 1} onClick={() => editor.shift(nodeKey, 1)} />
              </>
            )}
            <Action iconOnly icon={CopyIcon} label={t("messages.duplicate")} disabled={!editor.canDuplicate(nodeKey)} onClick={() => editor.duplicate(nodeKey)} />
            <Action iconOnly icon={DeleteIcon} label={t("messages.remove")} onClick={() => editor.remove(nodeKey)} />
          </>
        )
      }
    >
      {children}
    </EditorPanel>
  )
}

function nodeName(node: PlaceNode, t: TFunction): string {
  if ("type" in node) return t(`messages.blocks.${node.type}`)
  if ("label" in node && node.label.trim()) return node.label
  if ("menu" in node) return t(node.mode === "menu" ? "messages.mode.menu" : "messages.button.title")
  return t("messages.panel.element")
}

/* ------------------------------------------- message et expéditeur */

function MessagePanel({ guild, destination }: InspectorProps) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  const { doc, draft } = editor
  const isReply = doc.key !== ROOT
  const { sender } = draft
  const problem = issue(doc.key, ["too_many_components", "text_too_long", "too_many_replies", "block_count"])
  const max = isReply ? LIMITS.replyComponents : LIMITS.components
  const letters = textLength(doc)
  const count = componentCount(doc)
  // Le plus souvent, tout est dans un seul cadre : c'est son contenu qu'on veut voir.
  const only = doc.blocks.length === 1 && doc.blocks[0].type === "container" ? doc.blocks[0] : null
  const outline = only ? [only, ...only.blocks] : doc.blocks
  return (
    <EditorPanel title={t(isReply ? "messages.panel.reply" : "messages.panel.message")} description={t(isReply ? "messages.panel.replyHint" : "messages.panel.messageHint")}>
      {!isReply && (
        <Section>
          {destination && (
            <ChannelRow
              label={t("messages.channel")}
              value={destination.value}
              onChange={destination.onChange}
              types={["text", "announcement", "voice", "stage", "thread"]}
              placeholder={t("messages.pickChannel")}
            />
          )}
          <LinkRow
            label={t("messages.sender.title")}
            value={sender.name.trim() || (sender.avatar_url.trim() ? guild.name : "Moddy")}
            error={issue(SENDER, ["sender_name", "url"]) && t("messages.toFix")}
            onClick={() => editor.select(SENDER)}
          />
        </Section>
      )}
      {outline.length > 0 && (
        <Section title={t("messages.panel.content")}>
          {outline.map((block) => (
            <LinkRow key={block.key} label={t(`messages.blocks.${block.type}`)} value={blockSummary(block)} icon={BLOCK_ICONS[block.type]} onClick={() => editor.select(block.key)} />
          ))}
        </Section>
      )}
      {(letters > LIMITS.text * NEARLY_FULL || count > max * NEARLY_FULL) && (
        <Section title={t("messages.panel.size")}>
          <InfoRow label={t("messages.panel.texts")} value={t("messages.panel.of", { count: letters, max: LIMITS.text })} />
          <InfoRow label={t("messages.panel.components")} value={t("messages.panel.of", { count, max })} />
        </Section>
      )}
      {problem && <EditorNote>{problem}</EditorNote>}
    </EditorPanel>
  )
}

/** De quoi reconnaître un bloc dans la liste : son texte, ou ce qu'il contient. */
function blockSummary(block: DraftBlock): string {
  if (block.type === "buttons") return block.buttons.map((b) => b.label || b.emoji || "…").join(", ")
  if (block.type === "collapsible") return block.items.map((i) => i.label || "…").join(", ")
  if (block.type === "select") return block.options.map((o) => o.label || "…").join(", ")
  if (block.type === "separator" || block.type === "container" || block.type === "gallery") return ""
  return docSummary({ key: block.key, blocks: [block] })
}

function SenderPanel({ senderLocked, guild }: InspectorProps) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  const { sender } = editor.draft
  const custom = Boolean(sender.name.trim() || sender.avatar_url.trim())
  const set = (fields: Partial<typeof sender>) =>
    editor.change((draft) => {
      Object.assign(draft.sender, fields)
    }, `sender:${Object.keys(fields).join()}`)
  return (
    <EditorPanel
      title={t("messages.sender.title")}
      description={t(senderLocked ? "messages.sender.locked" : "messages.sender.hint")}
      back={{ label: t("messages.panel.message"), onClick: () => editor.select(null) }}
    >
      <Section>
        <TextRow label={t("messages.sender.name")} value={sender.name} onChange={(name) => set({ name })} placeholder="Moddy" maxLength={LIMITS.senderName} error={issue(SENDER, ["sender_name"])} disabled={senderLocked} />
        <TextRow
          label={t("messages.sender.avatar")}
          type="url"
          value={sender.avatar_url}
          onChange={(avatar_url) => set({ avatar_url })}
          placeholder="https://"
          maxLength={LIMITS.imageUrl}
          error={issue(SENDER, ["url"])}
          disabled={senderLocked}
        />
        {!senderLocked && (
          <ActionRow label={guild.name} description={t("messages.sender.guildHint")} image={guild.icon}>
            <Action label={t("messages.sender.useGuild")} onClick={() => set({ name: /discord|clyde/i.test(guild.name) ? "" : guild.name.slice(0, LIMITS.senderName), avatar_url: guild.icon ?? "" })} />
          </ActionRow>
        )}
        {!senderLocked && custom && (
          <ActionRow label={t("messages.sender.back")}>
            <Action label={t("messages.sender.reset")} onClick={() => set({ name: "", avatar_url: "" })} />
          </ActionRow>
        )}
      </Section>
      {!senderLocked && custom && <EditorNote>{t("messages.sender.webhook")}</EditorNote>}
    </EditorPanel>
  )
}

/* ---------------------------------------------------------------- blocs */

const FORMATS = [
  { format: "heading", icon: HeadingIcon },
  { format: "small", icon: SmallTextIcon },
  { format: "bold", icon: BoldIcon },
  { format: "italic", icon: ItalicIcon },
  { format: "list", icon: ListIcon },
  { format: "quote", icon: QuoteIcon },
  { format: "link", icon: LinkIcon },
  { format: "spoiler", icon: HiddenIcon },
] as const

function TextPanel({ nodeKey }: { nodeKey: string }) {
  const { t } = useTranslation()
  const { editor, field } = useEditorContext()
  const issue = useIssue()
  const problem = issue(nodeKey, ["text_empty"])
  return (
    <NodePanel nodeKey={nodeKey} title={t("messages.blocks.text")}>
      {problem && <EditorNote>{problem}</EditorNote>}
      <PickGrid
        keepFocus
        title={t("messages.format.title")}
        description={t("messages.format.hint")}
        options={FORMATS.map(({ format, icon }) => ({
          icon,
          label: t(`messages.format.${format}`),
          onClick: () => {
            const node = editor.index.places.get(nodeKey)?.node
            if (node && "content" in node) textFormatter(field.current, node.content, (content) => editor.patch(nodeKey, { content }), t).apply(format)
          },
        }))}
      />
      <BesideSection textKey={nodeKey} />
    </NodePanel>
  )
}

/** Ce qui se met à droite d'un texte : une image, un bouton, ou rien. */
function BesideSection({ textKey }: { textKey: string }) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const place = editor.index.places.get(textKey)
  const parent = place && editor.index.places.get(place.parent)?.node
  const section = parent && "type" in parent && parent.type === "section" ? parent : null
  const value = section?.accessory ?? "none"
  return (
    <Section title={t("messages.beside.title")}>
      <ChoiceRow
        label={t("messages.beside.show")}
        value={value}
        onChange={(next) => editor.setBeside(textKey, next === "none" ? null : next)}
        options={[
          { value: "none", label: t("messages.beside.none") },
          { value: "image", label: t("messages.image.title") },
          { value: "button", label: t("messages.button.title") },
        ]}
      />
      <Reveal open={value === "image"}>{section && <ImageRows image={section.thumbnail} />}</Reveal>
      <Reveal open={value === "button"}>
        {section && (
          <LinkRow
            label={section.button.label || t("messages.button.title")}
            value={clickSummary(section.button, t)}
            error={issues.some((i) => i.key === section.button.key) ? t("messages.toFix") : undefined}
            onClick={() => editor.select(section.button.key)}
          />
        )}
      </Reveal>
    </Section>
  )
}

function BlockPanel({ block }: { block: DraftBlock }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  const patch = (fields: object, tag?: string) => editor.patch(block.key, fields, tag && `${tag}:${block.key}`)

  switch (block.type) {
    case "text":
      return <TextPanel nodeKey={block.key} />
    case "separator":
      return (
        <NodePanel nodeKey={block.key} title={t("messages.blocks.separator")}>
          <Section>
            <SwitchRow label={t("messages.separator.line")} value={block.line} onChange={(line) => patch({ line })} />
            <ChoiceRow
              label={t("messages.separator.space")}
              value={block.large ? "large" : "small"}
              onChange={(v) => patch({ large: v === "large" })}
              options={[
                { value: "small", label: t("messages.separator.small") },
                { value: "large", label: t("messages.separator.large") },
              ]}
            />
          </Section>
        </NodePanel>
      )
    case "container":
      return (
        <NodePanel nodeKey={block.key} title={t("messages.blocks.container")}>
          <Section>
            <ColorRow label={t("messages.container.color")} value={toHex(block.accent_color)} onChange={(hex) => patch({ accent_color: fromHex(hex) }, "color")} defaultColor="#2B2D31" resetLabel={t("messages.container.noColor")} />
            <SwitchRow label={t("messages.container.spoiler")} description={t("messages.container.spoilerHint")} value={block.spoiler} onChange={(spoiler) => patch({ spoiler })} />
          </Section>
          <Section>
            <ActionRow label={t("messages.container.unframe")} description={t("messages.container.unframeHint")}>
              <Action label={t("messages.container.unframeAction")} onClick={() => editor.unframe(block.key)} />
            </ActionRow>
          </Section>
          {issue(block.key, ["block_count"]) && <EditorNote>{issue(block.key, ["block_count"])}</EditorNote>}
        </NodePanel>
      )
    case "gallery":
      return <GalleryPanel block={block} />
    case "section":
      return <SectionPanel block={block} />
    case "buttons":
      return (
        <NodePanel nodeKey={block.key} title={t("messages.blocks.buttons")}>
          <ListSection
            title={t("messages.count.buttons", { count: block.buttons.length, max: LIMITS.buttons })}
            nodes={block.buttons.map((b) => ({ key: b.key, label: b.mode === "menu" ? t("messages.mode.menu") : b.label || b.emoji || t("messages.button.title"), value: clickSummary(b, t) }))}
          />
        </NodePanel>
      )
    case "select":
      return (
        <NodePanel nodeKey={block.key} title={t("messages.blocks.select")}>
          <Section>
            <TextRow label={t("messages.select.placeholder")} value={block.placeholder} onChange={(placeholder) => patch({ placeholder }, "placeholder")} placeholder={t("messages.discord.select")} maxLength={LIMITS.placeholder} />
          </Section>
          <ListSection
            title={t("messages.select.options")}
            nodes={block.options.map((o, i) => ({ key: o.key, label: o.label || t("messages.option.number", { number: i + 1 }), value: clickSummary(o, t) }))}
            add={block.options.length < LIMITS.options ? { list: block.key, create: newOption } : undefined}
          />
        </NodePanel>
      )
    case "collapsible":
      return (
        <NodePanel nodeKey={block.key} title={t("messages.blocks.collapsible")}>
          <ListSection
            title={t("messages.entry.list")}
            nodes={block.items.map((e, i) => ({ key: e.key, label: e.label || t("messages.entry.number", { number: i + 1 }), value: t(e.expanded ? "messages.entry.open" : "messages.entry.closed") }))}
            add={block.items.length < LIMITS.items ? { list: block.key, create: newEntry } : undefined}
          />
        </NodePanel>
      )
  }
}

interface ListSectionProps {
  title: string
  nodes: { key: string; label: string; value: string }[]
  /** Absent : la liste est pleine, ou elle s'allonge dans le message. */
  add?: { list: string; create: () => PlaceNode }
}

/** Les éléments d'un bloc : on ouvre celui qu'on veut régler. */
function ListSection({ title, nodes, add }: ListSectionProps) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  const append = () =>
    editor.change((_, next) => {
      const node = add && next.places.get(add.list)?.node
      if (!add || !node) return
      const list = "options" in node ? node.options : "items" in node ? node.items : "images" in node ? node.images : "menu" in node ? node.menu : null
      if (!list) return
      const created = add.create()
      ;(list as PlaceNode[]).push(created)
      return created.key
    })
  return (
    <Section title={title} action={add && <Action label={t("messages.add")} icon={AddIcon} onClick={append} />}>
      {nodes.length === 0 && <InfoRow label={t("messages.nothingYet")} value="" />}
      {nodes.map((node) => (
        <LinkRow key={node.key} label={node.label} value={node.value} error={issues.some((i) => i.key === node.key) ? t("messages.toFix") : undefined} onClick={() => editor.select(node.key)} />
      ))}
    </Section>
  )
}

/* --------------------------------------------------------------- images */

function GalleryPanel({ block }: { block: BlockOf<"gallery"> }) {
  const { t } = useTranslation()
  return (
    <NodePanel nodeKey={block.key} title={t("messages.blocks.gallery")}>
      <ListSection
        title={t("messages.count.images", { count: block.images.length, max: LIMITS.images })}
        nodes={block.images.map((image, i) => ({
          key: image.key,
          label: t("messages.image.number", { number: i + 1 }),
          value: image.url ? (image.url.split(/[?#]/)[0].split("/").pop() ?? "") : t("messages.image.missing"),
        }))}
        add={block.images.length < LIMITS.images ? { list: block.key, create: newImage } : undefined}
      />
    </NodePanel>
  )
}

function ImageRows({ image }: { image: DraftImage }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  return (
    <>
      <TextRow
        label={t("messages.image.url")}
        type="url"
        value={image.url}
        onChange={(url) => editor.patch(image.key, { url }, `url:${image.key}`)}
        placeholder="https://"
        maxLength={LIMITS.imageUrl}
        error={issue(image.key, ["url"])}
      />
      <TextRow
        label={t("messages.image.description")}
        description={t("messages.image.descriptionHint")}
        value={image.description}
        onChange={(description) => editor.patch(image.key, { description }, `alt:${image.key}`)}
        maxLength={LIMITS.imageDescription}
      />
      <SwitchRow label={t("messages.image.spoiler")} value={image.spoiler} onChange={(spoiler) => editor.patch(image.key, { spoiler })} />
    </>
  )
}

function ImagePanel({ image }: { image: DraftImage }) {
  const { t } = useTranslation()
  return (
    <NodePanel nodeKey={image.key} title={t("messages.image.title")} horizontal>
      <Section>
        <ImageRows image={image} />
      </Section>
    </NodePanel>
  )
}

function SectionPanel({ block }: { block: BlockOf<"section"> }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  return (
    <NodePanel nodeKey={block.key} title={t("messages.blocks.section")}>
      <BesideSection textKey={block.texts[0].key} />
      {block.texts.length < LIMITS.sectionTexts && (
        <Section>
          <ActionRow label={t("messages.section.moreText")} description={t("messages.section.moreTextHint")}>
            <Action
              label={t("messages.add")}
              onClick={() =>
                editor.change((_, next) => {
                  const node = next.places.get(block.key)?.node
                  if (!node || !("texts" in node)) return
                  const text = newText()
                  node.texts.push(text)
                  return text.key
                })
              }
            />
          </ActionRow>
        </Section>
      )}
    </NodePanel>
  )
}

/* ----------------------------------------------- boutons, options, menus */

type Clicked = DraftButton | DraftAction | DraftOption

/** « 1 rôle, réponse » : ce qu'un clic fait, en quelques mots. */
function clickSummary(item: Clicked, t: TFunction): string {
  if (item.mode !== "act") return t(`messages.modeShort.${item.mode}`)
  const parts: string[] = item.effects.map((e) => t(`messages.effectShort.${e.type}`, { count: e.type === "role" ? e.role_ids.length : 1 }))
  if (item.reply) parts.push(t("messages.effectShort.reply"))
  return parts.join(", ") || t("messages.effectShort.none")
}

function ButtonPanel({ button, tickets }: { button: DraftButton } & InspectorProps) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  const set = (fields: Partial<DraftButton>, tag?: string) => editor.patch(button.key, fields, tag && `${tag}:${button.key}`)
  return (
    <NodePanel nodeKey={button.key} title={t(button.mode === "menu" ? "messages.mode.menu" : "messages.button.title")} horizontal>
      {button.mode !== "menu" && (
        <Section>
          <TextRow label={t("messages.button.label")} value={button.label} onChange={(label) => set({ label }, "label")} maxLength={LIMITS.label} error={issue(button.key, ["button_empty"])} />
          <EmojiRow label={t("messages.button.emoji")} value={button.emoji} onChange={(emoji) => set({ emoji })} optional />
          <Reveal open={button.mode === "act"}>
            <SwatchRow
              label={t("messages.button.color")}
              value={button.style}
              onChange={(style) => set({ style })}
              options={BUTTON_STYLES.map((style) => ({ value: style, label: t(`messages.styles.${style}`), color: BUTTON_COLORS[style] }))}
            />
          </Reveal>
        </Section>
      )}
      <ClickSections item={button} tickets={tickets} />
      <Section>
        <SwitchRow label={t("messages.button.disabled")} description={t("messages.button.disabledHint")} value={button.disabled} onChange={(disabled) => set({ disabled })} />
      </Section>
    </NodePanel>
  )
}

function UrlRow({ item }: { item: Clicked }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  return (
    <TextRow label={t("messages.button.url")} type="url" value={item.url} onChange={(url) => editor.patch(item.key, { url }, `url:${item.key}`)} placeholder="https://" maxLength={LIMITS.buttonUrl} error={issue(item.key, ["url"])} />
  )
}

function LabelRows({ item }: { item: DraftAction | DraftOption }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  return (
    <>
      <TextRow label={t("messages.option.label")} value={item.label} onChange={(label) => editor.patch(item.key, { label }, `label:${item.key}`)} maxLength={LIMITS.optionLabel} error={issue(item.key, ["option_empty"])} />
      <TextRow label={t("messages.option.description")} value={item.description} onChange={(description) => editor.patch(item.key, { description }, `desc:${item.key}`)} maxLength={LIMITS.optionDescription} />
      <EmojiRow label={t("messages.button.emoji")} value={item.emoji} onChange={(emoji) => editor.patch(item.key, { emoji })} optional />
    </>
  )
}

function OptionPanel({ option, tickets }: { option: DraftOption } & InspectorProps) {
  const { t } = useTranslation()
  return (
    <NodePanel nodeKey={option.key} title={t("messages.option.title")}>
      <Section>
        <LabelRows item={option} />
      </Section>
      <ClickSections item={option} tickets={tickets} />
    </NodePanel>
  )
}

function ActionPanel({ action, tickets }: { action: DraftAction } & InspectorProps) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  return (
    <NodePanel nodeKey={action.key} title={t("messages.action.title")}>
      <Section>
        <LabelRows item={action} />
        {action.mode === "act" && <SwitchRow label={t("messages.action.danger")} value={action.danger} onChange={(danger) => editor.patch(action.key, { danger })} />}
      </Section>
      <ClickSections item={action} tickets={tickets} />
    </NodePanel>
  )
}

const CLICKS = {
  role: UsersIcon,
  reply: MessageIcon,
  message: SendIcon,
  ticket: TicketIcon,
  link: ExternalIcon,
  menu: MoreIcon,
}
type Click = keyof typeof CLICKS

/** Ce qui se passe au clic : on choisit, puis on ne voit que les réglages de ce qu'on a choisi. */
function ClickSections({ item, tickets }: { item: Clicked; tickets: InspectorProps["tickets"] }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const { roles, disabledReason } = usePickableRole()
  const issue = useIssue()
  const inReply = editor.doc.key !== ROOT
  const isMenu = "menu" in item && item.mode === "menu"
  const nothing = item.mode === "act" && item.effects.length === 0 && !item.reply
  const full = item.effects.length >= LIMITS.effects

  const edit = (mutate: (node: Clicked) => string | null | void, tag?: string) =>
    editor.change((_, next) => mutate(next.places.get(item.key)?.node as Clicked), tag)
  const setEffect = (key: string, fields: object, tag?: string) =>
    edit((node) => {
      const effect = node.effects.find((e) => e.key === key)
      if (effect) Object.assign(effect, fields)
    }, tag && `${tag}:${key}`)
  const removeEffect = (key: string) => edit((node) => void (node.effects = node.effects.filter((e) => e.key !== key)))
  const backToChoice = () => edit((node) => void (node.mode = "act"))

  const add = (click: Click) =>
    edit((node) => {
      if (click === "link" || click === "menu") {
        ;(node as DraftButton).mode = click
        if (click === "menu" && "menu" in node && node.menu.length === 0) node.menu.push(newAction())
        return
      }
      node.mode = "act"
      if (click === "reply") node.reply = newReply()
      else node.effects.push(newEffect(click))
    })

  const has = (type: Click) => item.effects.some((e) => e.type === type)
  // Un lien ou un menu remplace tout le reste ; les autres se cumulent.
  const left = (["role", "reply", "message", "ticket", "link", "menu"] as const).filter((click) => {
    if (item.mode !== "act") return false
    if (click === "link") return nothing && isLinkable(item)
    if (click === "menu") return nothing && "menu" in item
    if (inReply) return false
    if (click === "reply") return !item.reply
    return !full && (click === "role" || !has(click))
  })
  const card = (click: Click, onRemove: () => void) => ({ icon: CLICKS[click], title: t(`messages.click.${click}`), removeLabel: t("messages.click.remove", { name: t(`messages.click.${click}`) }), onRemove })

  return (
    <>
      {item.mode === "link" && (
        <Steps title={t("messages.click.title")}>
          <StepCard {...card("link", backToChoice)}>
            <UrlRow item={item} />
          </StepCard>
        </Steps>
      )}
      {isMenu && (
        <Steps title={t("messages.click.title")}>
          <StepCard {...card("menu", backToChoice)} description={t("messages.click.menuHint")}>
            <MenuRows button={item} />
          </StepCard>
        </Steps>
      )}
      {item.mode === "act" && !nothing && (
        <Steps title={t("messages.click.title")} error={issue(item.key, ["reply_interactive"])}>
          {item.effects.map((effect) => (
            <StepCard
              key={effect.key}
              {...card(effect.type, () => removeEffect(effect.key))}
              description={effect.type === "ticket" && !tickets ? t("messages.effect.noTickets") : undefined}
            >
              {effect.type === "role" && (
                <RoleEffectRows effect={effect} roles={roles} disabledReason={disabledReason} error={issue(item.key, ["effect_incomplete"], effect.key)} onChange={(fields) => setEffect(effect.key, fields)} />
              )}
              {effect.type === "message" && (
                <>
                  <ChannelRow
                    label={t("messages.effect.channel")}
                    value={effect.channel_id}
                    onChange={(channel_id) => setEffect(effect.key, { channel_id })}
                    types={["text", "announcement", "voice", "stage", "thread"]}
                    placeholder={t("messages.pickChannel")}
                    error={issue(item.key, ["effect_incomplete"], effect.key)}
                  />
                  <MessageRow
                    label={t("messages.effect.text")}
                    description={t("messages.effect.textHint")}
                    value={effect.content}
                    onChange={(content) => setEffect(effect.key, { content }, "effect")}
                    placeholder={t("messages.effect.textPlaceholder")}
                    maxLength={LIMITS.effectText}
                    error={issue(item.key, ["effect_text"], effect.key)}
                  />
                </>
              )}
              {effect.type === "ticket" && (
                <SelectRow
                  label={t("messages.effect.category")}
                  value={effect.category ?? ""}
                  onChange={(category) => setEffect(effect.key, { category })}
                  options={tickets ?? []}
                  placeholder={t("messages.effect.pickCategory")}
                  error={issue(item.key, ["effect_incomplete"], effect.key)}
                />
              )}
            </StepCard>
          ))}
          {item.reply && (
            <StepCard {...card("reply", () => edit((node) => void (node.reply = null)))} description={t("messages.click.replyHint")}>
              <LinkRow label={t("messages.click.writeReply")} value={docSummary(item.reply) || t("messages.click.replyEmpty")} onClick={() => item.reply && editor.openDoc(item.reply.key)} />
            </StepCard>
          )}
        </Steps>
      )}
      {left.length > 0 && (
        <PickGrid
          title={t(nothing ? "messages.click.title" : "messages.click.also")}
          description={nothing ? t("messages.click.pick") : undefined}
          error={nothing ? issue(item.key, ["button_action", "reply_interactive"]) : undefined}
          options={left.map((click) => ({
            icon: CLICKS[click],
            label: t(`messages.click.${click === "role" && has("role") ? "otherRole" : click}`),
            hint: click === "ticket" && !tickets ? t("messages.effect.noTickets") : undefined,
            disabled: click === "ticket" && !tickets,
            onClick: () => add(click),
          }))}
        />
      )}
    </>
  )
}

/** Un choix d'un menu déroulant n'ouvre pas de lien : Discord ne le permet pas. */
const isLinkable = (item: Clicked) => "style" in item || "danger" in item

/** Les choix d'un bouton « … », chacun avec sa page. */
function MenuRows({ button }: { button: DraftButton }) {
  const { t } = useTranslation()
  const { editor, issues } = useEditorContext()
  return (
    <>
      {button.menu.map((action, i) => (
        <LinkRow
          key={action.key}
          label={action.label || t("messages.action.number", { number: i + 1 })}
          value={clickSummary(action, t)}
          error={issues.some((issue) => issue.key === action.key) ? t("messages.toFix") : undefined}
          onClick={() => editor.select(action.key)}
        />
      ))}
      {button.menu.length < LIMITS.actions && (
        <ActionRow label={t("messages.action.more")}>
          <Action
            label={t("messages.add")}
            icon={AddIcon}
            onClick={() =>
              editor.change((_, next) => {
                const node = next.places.get(button.key)?.node as DraftButton
                const created = newAction()
                node.menu.push(created)
                return created.key
              })
            }
          />
        </ActionRow>
      )}
    </>
  )
}

interface RoleEffectRowsProps {
  effect: Extract<DraftEffect, { type: "role" }>
  onChange: (fields: object) => void
  error?: string
}

function RoleEffectRows({ effect, onChange, error, roles, disabledReason }: RoleEffectRowsProps & ReturnType<typeof usePickableRole>) {
  const { t } = useTranslation()
  return (
    <>
      <SelectRow label={t("messages.effect.mode")} value={effect.mode} onChange={(mode) => onChange({ mode })} options={ROLE_MODES.map((mode) => ({ value: mode, label: t(`messages.effect.modes.${mode}`) }))} />
      <RolesRow
        label={t("messages.effect.roles")}
        value={effect.role_ids}
        onChange={(role_ids) => onChange({ role_ids })}
        roles={roles}
        disabledReason={disabledReason}
        max={LIMITS.effectRoles}
        placeholder={t("messages.effect.pickRoles")}
        error={error}
      />
    </>
  )
}

/* ------------------------------------------------------- partie repliable */

function EntryPanel({ entry }: { entry: DraftEntry }) {
  const { t } = useTranslation()
  const { editor } = useEditorContext()
  const issue = useIssue()
  return (
    <NodePanel nodeKey={entry.key} title={t("messages.entry.title")}>
      <Section>
        <TextRow label={t("messages.entry.label")} value={entry.label} onChange={(label) => editor.patch(entry.key, { label }, `label:${entry.key}`)} maxLength={LIMITS.itemLabel} error={issue(entry.key, ["title_empty"])} />
        <TextRow label={t("messages.option.description")} value={entry.description} onChange={(description) => editor.patch(entry.key, { description }, `desc:${entry.key}`)} maxLength={LIMITS.itemDescription} />
        <SwitchRow label={t("messages.entry.expanded")} value={entry.expanded} onChange={(expanded) => editor.patch(entry.key, { expanded })} />
      </Section>
    </NodePanel>
  )
}
