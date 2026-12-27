import { useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Popover } from "radix-ui"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  buttonClass,
  ButtonContent,
  channelIcon,
  Container,
  DiscordContext,
  DiscordEmoji,
  DiscordIcon,
  DiscordMarkdown,
  Dots,
  FoldHeader,
  FoldPanel,
  Gallery,
  Media,
  MessageFrame,
  Obscured,
  Section,
  Separator,
} from "@/components/discord-message"
import type { Identity } from "@/components/messages/canvas"
import { ChannelStart, DayDivider, DiscordWindow } from "@/components/messages/discord-window"
import { type Doc, type Draft, type DraftAction, type DraftBlock, type DraftButton, type DraftEffect, type DraftEntry, type DraftOption } from "@/lib/custom-messages"
import type { Channel } from "@/types/api"

/** `DONE` de `utils/emojis.py`, côté bot. */
const DONE = "<:done:1519800188925902881>"

// L'essai : le message se comporte comme dans Discord. Rien n'est envoyé : les
// rôles, messages et tickets sont simulés, avec les phrases du bot.

type Pressed = DraftButton | DraftAction | DraftOption

interface TryViewProps {
  draft: Draft
  identity: Identity
  moddy: Identity
  time: string
  guildName: string
  channel?: Channel
}

const isReady = (effect: DraftEffect) => (effect.type === "role" ? effect.role_ids.length > 0 : effect.type === "message" ? !!effect.channel_id && !!effect.content.trim() : !!effect.category)

/** Le temps que Moddy met à répondre : assez pour le voir, pas assez pour attendre. */
const DELAY = 450

interface Answer {
  id: number
  reply: Doc | null
  lines: string[]
}

interface Post {
  id: number
  channelId: string
  text: string
}

export function TryView({ draft, identity, moddy, time, guildName, channel: here }: TryViewProps) {
  const { t } = useTranslation()
  const { channels, user, theme } = useContext(DiscordContext)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [posts, setPosts] = useState<Post[]>([])
  const held = useRef(new Set<string>())
  const count = useRef(0)
  const body = useRef<HTMLDivElement>(null)
  const [waiting, setWaiting] = useState<string | null>(null)
  const [leaving, setLeaving] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    // Un salon s'ouvre sur son dernier message, et suit ce qui arrive.
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: count.current > 0 ? "smooth" : "instant" })
  }, [answers.length, posts.length])

  const act = (effect: DraftEffect, label: string): string[] => {
    if (effect.type === "role") {
      const done: Record<string, string[]> = {}
      for (const id of effect.role_ids) {
        const has = held.current.has(id)
        const gives = effect.mode === "add" || (effect.mode === "toggle" && !has)
        const kind = gives ? (has ? "role_kept" : "role_added") : has ? "role_removed" : "role_absent"
        if (gives) held.current.add(id)
        else held.current.delete(id)
        done[kind] = [...(done[kind] ?? []), `<@&${id}>`]
      }
      return Object.entries(done).map(([kind, targets]) => t(`messages.bot.${kind}`, { target: targets.join(", ") }))
    }
    if (effect.type === "message") {
      if (!effect.channel_id) return []
      const content = effect.content.replaceAll("{user}", `<@${user.id}>`).replaceAll("{username}", user.name).replaceAll("{server}", guildName)
      const by = t("messages.bot.attribution", { user: `<@${user.id}>`, label: label || t("messages.bot.no_label") })
      const post = { id: ++count.current, channelId: effect.channel_id, text: `${content}\n-# ${by}` }
      setPosts((all) => [...all, post])
      return [t("messages.bot.message", { target: `<#${effect.channel_id}>` })]
    }
    return effect.category ? [t("messages.bot.ticket", { target: "**ticket-0001**" })] : []
  }

  const press = (item: Pressed) => {
    if (waiting) return
    // Discord dirait « échec de l'interaction » : mieux vaut dire ce qui manque.
    if (!item.reply && !item.effects.some(isReady)) {
      toast.info(t("messages.try.notReady"))
      return
    }
    setWaiting(item.key)
    timer.current = setTimeout(() => {
      setWaiting(null)
      answer(item)
    }, DELAY)
  }

  const answer = (item: Pressed) => {
    const lines = item.effects.flatMap((effect) => act(effect, item.label))
    if (!item.reply && lines.length === 0) return
    const next = { id: ++count.current, reply: item.reply, lines }
    setAnswers((all) => [...all, next])
  }

  return (
    <DiscordWindow theme={theme} channel={here} inChannel bodyRef={body}>
      <div className="flex min-h-full flex-col justify-end pb-6">
      <ChannelStart channel={here} />
      <DayDivider />
      <MessageFrame {...identity} time={time}>
        <Blocks blocks={draft.blocks} onPress={press} waiting={waiting} />
      </MessageFrame>
      {posts.map((post) => {
        const channel = channels.find((c) => c.id === post.channelId)
        return (
          <div key={post.id} className="d-arrive mt-6">
            <div className="d-context mb-2">
              {t("messages.try.postedIn")} <DiscordIcon name={channelIcon(channel?.type)} size={16} /> {channel?.name ?? post.channelId}
            </div>
            <MessageFrame {...moddy} time={time}>
              <Text content={post.text} framed={false} />
            </MessageFrame>
          </div>
        )
      })}
      {answers.map((answer) => (
        <div
          key={answer.id}
          className={`mt-4 ${answer.id === leaving ? "d-leave" : "d-arrive"}`}
          onAnimationEnd={(e) => {
            if (e.target !== e.currentTarget || answer.id !== leaving) return
            setLeaving(null)
            setAnswers((all) => all.filter((a) => a.id !== answer.id))
          }}
        >
          <MessageFrame {...moddy} time={time} ephemeral onDismiss={() => setLeaving(answer.id)}>
            {answer.reply ? (
              <>
                <Blocks blocks={answer.reply.blocks} onPress={() => undefined} />
                {answer.lines.length > 0 && <Text content={answer.lines.map((line) => `-# ${line}`).join("\n")} framed={false} />}
              </>
            ) : (
              <Container accent={0x57f287}>
                <Text content={`### ${DONE} ${t("messages.bot.done_title")}\n${answer.lines.join("\n")}`} framed />
              </Container>
            )}
          </MessageFrame>
        </div>
      ))}
      </div>
    </DiscordWindow>
  )
}

function Text({ content, framed }: { content: string; framed: boolean }) {
  return (
    <div className={`d-markup d-text-display ${framed ? "d-reduced" : ""}`}>
      <DiscordMarkdown>{content}</DiscordMarkdown>
    </div>
  )
}

interface BlocksProps {
  blocks: DraftBlock[]
  onPress: (item: Pressed) => void
  framed?: boolean
  /** L'élément dont on attend la réponse. */
  waiting?: string | null
}

export function Blocks({ blocks, onPress, framed = false, waiting = null }: BlocksProps) {
  const { t } = useTranslation()
  return blocks.map((block, index): ReactNode => {
    switch (block.type) {
      case "text":
        return block.content.trim() ? <Text key={block.key} content={block.content} framed={framed} /> : null
      case "separator": {
        const beside = [blocks[index - 1], blocks[index + 1]].some((b) => b?.type === "collapsible")
        return <Separator key={block.key} line={block.line && !beside} large={block.large} />
      }
      case "gallery":
        return (
          <Gallery
            key={block.key}
            cells={block.images.map((image) => (
              <Obscured key={image.key} on={image.spoiler} className="d-fill">
                <div className="d-cell" title={image.description || undefined}>
                  <Media url={image.url} alt={image.description} empty={t("messages.image.empty")} />
                </div>
              </Obscured>
            ))}
          />
        )
      case "section":
        return (
          <Section
            key={block.key}
            control={block.accessory === "button"}
            accessory={
              block.accessory === "button" ? (
                <Press button={block.button} onPress={onPress} waiting={waiting} />
              ) : (
                <Obscured on={block.thumbnail.spoiler} className="d-small">
                  <div className="d-thumbnail">
                    <Media url={block.thumbnail.url} alt={block.thumbnail.description} empty={t("messages.image.empty")} />
                  </div>
                </Obscured>
              )
            }
          >
            {block.texts.map((text) => (
              <Text key={text.key} content={text.content} framed={framed} />
            ))}
          </Section>
        )
      case "buttons":
        return (
          <div key={block.key} className="d-action-row">
            {block.buttons.map((button) => (
              <Press key={button.key} button={button} onPress={onPress} waiting={waiting} />
            ))}
          </div>
        )
      case "select":
        return <Choose key={block.key} placeholder={block.placeholder} options={block.options} onPress={onPress} waiting={waiting} />
      case "collapsible":
        return (
          <div key={block.key} className={`d-fold ${framed ? "d-inside" : "d-standalone"} ${framed && index < blocks.length - 1 ? "d-followed" : ""}`}>
            {block.items.map((item) => (
              <Fold key={item.key} item={item} onPress={onPress} waiting={waiting} framed={framed} />
            ))}
          </div>
        )
      case "container":
        return (
          <Obscured key={block.key} on={block.spoiler}>
            <Container accent={block.accent_color}>
              <Blocks blocks={block.blocks} onPress={onPress} waiting={waiting} framed />
            </Container>
          </Obscured>
        )
    }
  })
}

function Fold({ item, onPress, framed, waiting }: { item: DraftEntry; framed: boolean } & Clicks) {
  const [open, setOpen] = useState(item.expanded)
  return (
    <div className="d-fold-item">
      <button type="button" className="d-fold-trigger" aria-expanded={open} onClick={() => setOpen(!open)}>
        <FoldHeader label={item.label || "…"} description={item.description} open={open} />
      </button>
      <FoldPanel open={open}>
        <Blocks blocks={item.blocks} onPress={onPress} waiting={waiting} framed={framed} />
      </FoldPanel>
    </div>
  )
}

const safe = (url: string) => (/^https?:\/\/[^\s/]+\S*$/i.test(url.trim()) ? url.trim() : undefined)

type Clicks = Pick<BlocksProps, "onPress" | "waiting">

function Press({ button, onPress, waiting }: { button: DraftButton } & Clicks) {
  if (button.mode === "menu") return <More button={button} onPress={onPress} waiting={waiting} />
  const isLink = button.mode === "link"
  const content = <ButtonContent label={button.label || (button.emoji ? "" : "…")} emoji={button.emoji} link={isLink} waiting={waiting === button.key} />
  const className = buttonClass(isLink ? "secondary" : button.style, button.disabled)
  if (isLink && !button.disabled) {
    return (
      <a className={className} href={safe(button.url)} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    )
  }
  return (
    <button type="button" className={className} disabled={button.disabled} onClick={() => onPress(button)}>
      {content}
    </button>
  )
}

/** Une fenêtre de Discord, sortie du message : le cadre couperait ce qui en dépasse. */
function Popout({ trigger, className, match, children }: { trigger: ReactNode; className: string; match?: boolean; children: (close: () => void) => ReactNode }) {
  const { theme } = useContext(DiscordContext)
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          collisionPadding={8}
          className={`dmsg d-popout-root origin-(--radix-popover-content-transform-origin) duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 ${theme === "dark" ? "d-dark" : "d-light"}`}
          style={match ? { width: "var(--radix-popover-trigger-width)" } : undefined}
        >
          <div className={`d-popout ${className}`}>{children(() => setOpen(false))}</div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function More({ button, onPress, waiting }: { button: DraftButton } & Clicks) {
  const { t } = useTranslation()
  return (
    <Popout
      className="d-menu"
      trigger={
        <button type="button" className={`d-more ${button.disabled ? "d-disabled" : ""}`} disabled={button.disabled} aria-label={t("messages.mode.menu")}>
          {button.menu.some((a) => a.key === waiting) ? <Dots /> : <DiscordIcon name="more" size={18} />}
        </button>
      }
    >
      {(close) =>
        button.menu.map((action) => {
          const isLink = action.mode === "link"
          const content = (
            <>
              {action.emoji && <DiscordEmoji value={action.emoji} />}
              <div className="d-menu-label">
                {action.label || "…"}
                {action.description && <div className="d-menu-subtext">{action.description}</div>}
              </div>
              {isLink && <DiscordIcon name="external" className="d-menu-link" size={16} />}
            </>
          )
          return isLink ? (
            <a key={action.key} className="d-menu-item" href={safe(action.url)} target="_blank" rel="noopener noreferrer" onClick={close}>
              {content}
            </a>
          ) : (
            <button
              key={action.key}
              type="button"
              className={`d-menu-item ${action.danger ? "d-danger" : ""}`}
              onClick={() => {
                close()
                onPress(action)
              }}
            >
              {content}
            </button>
          )
        })
      }
    </Popout>
  )
}

function Choose({ placeholder, options, onPress, waiting }: { placeholder: string; options: DraftOption[] } & Clicks) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState<string | null>(null)
  const current = options.find((o) => o.key === chosen)
  const offset = options.some((o) => o.emoji)
  return (
    <div className="d-select-wrap">
      <Popout
        match
        className="d-options"
        trigger={
          <button type="button" className="d-select">
            {current ? (
              <span className="d-value">
                {current.emoji && <DiscordEmoji value={current.emoji} />}
                <span>{current.label || "…"}</span>
              </span>
            ) : (
              <span className="d-placeholder">{placeholder.trim() || t("messages.discord.select")}</span>
            )}
            {options.some((o) => o.key === waiting) ? <Dots /> : <DiscordIcon name="chevron-small" className="d-chevron" size={20} />}
          </button>
        }
      >
        {(close) =>
          options.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`d-option ${option.key === chosen ? "d-selected" : ""}`}
              onClick={() => {
                close()
                // Discord ne prévient pas quand on reprend le même choix.
                if (option.key === chosen) return
                setChosen(option.key)
                onPress(option)
              }}
            >
              {option.emoji && <DiscordEmoji value={option.emoji} />}
              <div className={`d-option-text ${offset && !option.emoji ? "d-offset" : ""}`}>
                <strong>{option.label || "…"}</strong>
                {option.description && <span className="d-option-description">{option.description}</span>}
              </div>
            </button>
          ))
        }
      </Popout>
    </div>
  )
}
