import { Fragment, useContext, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { channelIcon, DiscordIcon } from "@/components/discord-message/icons"
import { DiscordContext } from "@/components/discord-message/context"
import { useUserProfile } from "@/hooks/useProfile"
import { emojiCdnUrl, parseEmojiToken } from "@/lib/discord-emoji"

// Le markdown de Discord, porté de moddy/devtools/preview/markdown.py : mêmes
// règles, même structure HTML, en nœuds React (jamais de HTML injecté).

const FENCE = /```(?:([a-zA-Z0-9_+\-.#]+)\n)?\n*([\s\S]+?)\n*```\n?/y
const QUOTE_ALL = />>> ?([\s\S]+)/y
const QUOTE = /(?:> [^\n]*(?:\n|$))+/y
const HEADING = /(#{1,3}) +([^\n]+?)(?:\n|$)/y
const SUBTEXT = /-# +([^\n]+?)(?:\n|$)/y
const LIST_LINE = /^( *)([-*]|\d{1,9}\.) +([^\n]+)$/

const ESCAPE = /\\([^0-9A-Za-z\s])/y
const CODE = /(`+)([\s\S]*?[^`])\1(?!`)/y
const CUSTOM_EMOJI = /<a?:\w{2,32}:\d{15,21}>/y
const USER = /<@!?(\d+)>/y
const ROLE = /<@&(\d+)>/y
const CHANNEL = /<#(\d+)>/y
const COMMAND = /<\/([^:>]+):\d+>/y
const TIMESTAMP = /<t:(-?\d{1,12})(?::([tTdDfFRsS]))?>/y
const AUTOLINK = /<(https?:\/\/[^\s>]+)>/y
const URL = /https?:\/\/[^\s<]+[^<.,:;"'\])\s]/y
const LINK = /\[((?:\\.|[^[\]\\]|\[[^\]]*\])+)\]\(\s*<?(https?:\/\/[^\s>]*?)>?(?:\s+["'](.*?)["'])?\s*\)/y
const STRONG = /\*\*((?:\\.|[^\\])+?)\*\*(?!\*)/y
const UNDERLINE = /__((?:\\.|[^\\])+?)__(?!_)/y
const EM_UNDERSCORE = /_((?:__|\\.|[^\\_])+?)_(?!\w)/y
const EM_STAR = /\*(?=\S)((?:\*\*|\s+(?:[^*\s]|\*\*)|[^\s*])+?)\*(?!\*)/y
const STRIKE = /~~([\s\S]+?)~~(?!_)/y
const SPOILER = /\|\|([\s\S]+?)\|\|/y
const UNICODE_EMOJI =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[0-9#*]\uFE0F?\u20E3|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F?)\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)/uy

/** Une copie par appel : l'analyse est récursive, un `lastIndex` partagé bouclerait. */
function at(pattern: RegExp, text: string, pos: number): RegExpExecArray | null {
  const own = new RegExp(pattern)
  own.lastIndex = pos
  return own.exec(text)
}

/** Discord dessine les émojis Unicode avec Twemoji, pas avec la police du système. */
function twemojiUrl(emoji: string): string {
  const points = [...(emoji.includes("\u200D") ? emoji : emoji.replace(/\uFE0F/g, ""))].map((c) => (c.codePointAt(0) as number).toString(16))
  return `https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/${points.join("-")}.svg`
}

export function DiscordEmoji({ value, className = "" }: { value: string; className?: string }) {
  const custom = parseEmojiToken(value)
  const [failed, setFailed] = useState<string | null>(null)
  if (failed === value) return <span className={`d-emoji d-text ${className}`}>{custom ? `:${custom.name}:` : value}</span>
  return (
    <img
      className={`d-emoji ${className}`}
      alt={custom?.name ?? value}
      src={custom ? emojiCdnUrl(custom.id, custom.animated, 48) : twemojiUrl(value)}
      onError={() => setFailed(value)}
      draggable={false}
    />
  )
}

function Mention({ color, children }: { color?: number; children: ReactNode }) {
  const rgb = color ? `${(color >> 16) & 255},${(color >> 8) & 255},${color & 255}` : null
  return (
    <span className="d-mention" style={rgb ? { color: `rgb(${rgb})`, background: `rgba(${rgb},.1)` } : undefined}>
      {children}
    </span>
  )
}

function UserMention({ id }: { id: string }) {
  const { user } = useContext(DiscordContext)
  const known = user.id === id ? user.name : null
  const { data } = useUserProfile(known ? null : id)
  return <Mention>@{known ?? data?.global_name ?? data?.username ?? id}</Mention>
}

function RoleMention({ id }: { id: string }) {
  const { t } = useTranslation()
  const role = useContext(DiscordContext).roles.find((r) => r.id === id)
  return <Mention color={role?.color}>@{role?.name ?? t("messages.discord.unknownRole")}</Mention>
}

function ChannelMention({ id }: { id: string }) {
  const { t } = useTranslation()
  const channel = useContext(DiscordContext).channels.find((c) => c.id === id)
  return (
    <Mention>
      <DiscordIcon name={channelIcon(channel?.type)} className="d-mention-icon" />
      {channel?.name ?? t("messages.discord.unknownChannel")}
    </Mention>
  )
}

const STAMP: Record<string, Intl.DateTimeFormatOptions> = {
  t: { timeStyle: "short" },
  T: { timeStyle: "medium" },
  d: { day: "2-digit", month: "2-digit", year: "numeric" },
  D: { dateStyle: "long" },
  f: { dateStyle: "long", timeStyle: "short" },
  F: { dateStyle: "full", timeStyle: "short" },
  s: { dateStyle: "short", timeStyle: "short" },
  S: { dateStyle: "short", timeStyle: "medium" },
}

function Timestamp({ seconds, style }: { seconds: number; style: string }) {
  const { i18n } = useTranslation()
  const [now] = useState(() => Date.now())
  const when = new Date(seconds * 1000)
  if (Number.isNaN(when.getTime())) return <span className="d-time">Invalid Date</span>
  if (style !== "R") return <span className="d-time">{new Intl.DateTimeFormat(i18n.language, STAMP[style]).format(when)}</span>
  const delta = seconds - now / 1000
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]]
  const [unit, size] = steps.find(([, s]) => Math.abs(delta) >= s) ?? ["second", 1]
  return <span className="d-time">{new Intl.RelativeTimeFormat(i18n.language).format(Math.round(delta / size), unit)}</span>
}

function Spoiler({ children }: { children: ReactNode }) {
  const { interactive } = useContext(DiscordContext)
  const [shown, setShown] = useState(false)
  const hidden = !(shown && interactive)
  return (
    <span className={`d-spoiler ${hidden ? "d-hidden" : ""}`} onClick={interactive ? () => setShown(true) : undefined}>
      <span>{children}</span>
    </span>
  )
}

function Anchor({ href, children }: { href: string; children: ReactNode }) {
  const { interactive } = useContext(DiscordContext)
  if (!interactive) return <a>{children}</a>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

/* ------------------------------------------------------------- en ligne */

function inlineAt(text: string, pos: number): [ReactNode, number] | null {
  const char = text[pos]
  let m: RegExpExecArray | null
  switch (char) {
    case "\\":
      m = at(ESCAPE, text, pos)
      return m && [m[1], m[0].length]
    case "`":
      m = at(CODE, text, pos)
      return m && [<code className="d-inline">{/^ `|` $/.test(m[2]) ? m[2].trim() : m[2]}</code>, m[0].length]
    case "<":
      if ((m = at(CUSTOM_EMOJI, text, pos))) return [<DiscordEmoji value={m[0]} />, m[0].length]
      if ((m = at(USER, text, pos))) return [<UserMention id={m[1]} />, m[0].length]
      if ((m = at(ROLE, text, pos))) return [<RoleMention id={m[1]} />, m[0].length]
      if ((m = at(CHANNEL, text, pos))) return [<ChannelMention id={m[1]} />, m[0].length]
      if ((m = at(COMMAND, text, pos))) return [<Mention>/{m[1]}</Mention>, m[0].length]
      if ((m = at(TIMESTAMP, text, pos))) return [<Timestamp seconds={Number(m[1])} style={m[2] ?? "f"} />, m[0].length]
      if ((m = at(AUTOLINK, text, pos))) return [<Anchor href={m[1]}>{m[1]}</Anchor>, m[0].length]
      return null
    case "[":
      m = at(LINK, text, pos)
      return m && [<Anchor href={m[2]}>{inline(m[1])}</Anchor>, m[0].length]
    case "h":
      m = at(URL, text, pos)
      return m && [<Anchor href={m[0]}>{m[0]}</Anchor>, m[0].length]
    case "@": {
      const word = ["@everyone", "@here"].find((w) => text.startsWith(w, pos))
      return word ? [<Mention>{word}</Mention>, word.length] : null
    }
    case "*":
      if ((m = at(STRONG, text, pos))) return [<strong>{inline(m[1])}</strong>, m[0].length]
      m = at(EM_STAR, text, pos)
      return m && [<em>{inline(m[1])}</em>, m[0].length]
    case "_":
      if ((m = at(UNDERLINE, text, pos))) return [<u>{inline(m[1])}</u>, m[0].length]
      m = at(EM_UNDERSCORE, text, pos)
      return m && [<em>{inline(m[1])}</em>, m[0].length]
    case "~":
      m = at(STRIKE, text, pos)
      return m && [<s>{inline(m[1])}</s>, m[0].length]
    case "|":
      m = at(SPOILER, text, pos)
      return m && [<Spoiler>{inline(m[1])}</Spoiler>, m[0].length]
  }
  if (char > "\u00A8" || /[0-9#*]/.test(char)) {
    m = at(UNICODE_EMOJI, text, pos)
    if (m) return [<DiscordEmoji value={m[0]} />, m[0].length]
  }
  return null
}

function inline(text: string): ReactNode {
  const out: ReactNode[] = []
  let plain = ""
  let pos = 0
  const flush = () => {
    if (plain) out.push(plain)
    plain = ""
  }
  while (pos < text.length) {
    const piece = inlineAt(text, pos)
    if (piece) {
      flush()
      out.push(<Fragment key={pos}>{piece[0]}</Fragment>)
      pos += piece[1]
    } else {
      plain += text[pos]
      pos += 1
    }
  }
  flush()
  return out
}

/* ---------------------------------------------------------------- blocs */

type ListLine = [indent: number, marker: string, content: string]

function listLevel(lines: ListLine[], start: number): [ReactNode, number] {
  const [indent, marker] = lines[start]
  const items: { text: string; nested: ReactNode[] }[] = []
  let i = start
  while (i < lines.length && lines[i][0] >= indent) {
    if (lines[i][0] > indent && items.length) {
      const [nested, next] = listLevel(lines, i)
      items[items.length - 1].nested.push(<Fragment key={i}>{nested}</Fragment>)
      i = next
      continue
    }
    items.push({ text: lines[i][2], nested: [] })
    i += 1
  }
  const body = items.map((item, n) => (
    <li key={n}>
      <span>{inline(item.text)}</span>
      {item.nested}
    </li>
  ))
  if (!/\d/.test(marker[0])) return [<ul>{body}</ul>, i]
  const first = parseInt(marker, 10)
  const chars = String(first + items.length - 1).length + 1
  return [
    <ol start={first} style={{ "--chars": chars } as React.CSSProperties}>
      {body}
    </ol>,
    i,
  ]
}

function lineBlock(text: string, pos: number, quoted: boolean): [ReactNode, number] | null {
  let m: RegExpExecArray | null
  const quote = (body: string) => (
    <div className="d-quote">
      <div className="d-quote-bar" />
      <blockquote>{blocks(body, true)}</blockquote>
    </div>
  )
  if (!quoted) {
    if ((m = at(QUOTE_ALL, text, pos))) return [quote(m[1]), pos + m[0].length]
    if ((m = at(QUOTE, text, pos))) {
      const body = m[0].replace(/\n$/, "").split("\n").map((line) => line.slice(2)).join("\n")
      return [quote(body), pos + m[0].length]
    }
  }
  if ((m = at(HEADING, text, pos))) {
    const Tag = `h${m[1].length}` as "h1" | "h2" | "h3"
    return [
      <Tag>
        <span>{inline(m[2].trim())}</span>
      </Tag>,
      pos + m[0].length,
    ]
  }
  if ((m = at(SUBTEXT, text, pos))) {
    return [
      <small>
        <span>{inline(m[1].trim())}</span>
      </small>,
      pos + m[0].length,
    ]
  }
  const lines: ListLine[] = []
  let end = pos
  while (end < text.length) {
    const newline = text.indexOf("\n", end)
    const stop = newline === -1 ? text.length : newline
    const line = text.slice(end, stop)
    const item = LIST_LINE.exec(line)
    if (item) lines.push([item[1].length, item[2], item[3]])
    else if (lines.length && line.startsWith("  ") && line.trim()) lines[lines.length - 1][2] += `\n${line.trim()}`
    else break
    end = Math.min(stop + 1, text.length)
  }
  return lines.length ? [listLevel(lines, 0)[0], end] : null
}

function blocks(text: string, quoted = false): ReactNode {
  const out: ReactNode[] = []
  let paragraph = ""
  let pos = 0
  const flush = () => {
    if (paragraph) out.push(<span key={`p${pos}`}>{inline(paragraph)}</span>)
    paragraph = ""
  }
  while (pos < text.length) {
    if (pos === 0 || text[pos - 1] === "\n") {
      const block = lineBlock(text, pos, quoted)
      if (block) {
        flush()
        out.push(<Fragment key={pos}>{block[0]}</Fragment>)
        pos = block[1]
        continue
      }
    }
    const fence = at(FENCE, text, pos)
    if (fence) {
      flush()
      out.push(
        <pre key={pos}>
          <code>{fence[2]}</code>
        </pre>
      )
      pos += fence[0].length
      continue
    }
    const newline = text.indexOf("\n", pos)
    let end = newline === -1 ? text.length : newline + 1
    const opening = text.indexOf("```", pos + 1)
    if (opening !== -1 && opening < end && at(FENCE, text, opening)) end = opening
    paragraph += text.slice(pos, end)
    pos = end
  }
  flush()
  return out
}

/** Un texte tel que Discord le met en forme. */
export function DiscordMarkdown({ children }: { children: string }) {
  return <>{blocks(children.replace(/^\n+|\n+$/g, ""))}</>
}
