import type { TFunction } from "i18next"

export type Format = "heading" | "bold" | "italic" | "strike" | "spoiler" | "small" | "list" | "quote" | "link"

const MARKS: Partial<Record<Format, string>> = { bold: "**", italic: "*", strike: "~~", spoiler: "||" }
const PREFIXES: Partial<Record<Format, string>> = { small: "-# ", list: "- ", quote: "> " }

/** Met en forme la sélection du champ de texte, avec le markdown de Discord. */
export function textFormatter(field: HTMLTextAreaElement | null, value: string, onChange: (value: string) => void, t: TFunction) {
  const from = field?.selectionStart ?? value.length
  const to = field?.selectionEnd ?? value.length
  const replace = (start: number, end: number, text: string, selectFrom: number, selectTo: number) => {
    onChange(value.slice(0, start) + text + value.slice(end))
    requestAnimationFrame(() => {
      field?.focus()
      field?.setSelectionRange(selectFrom, selectTo)
    })
  }

  /** Met la sélection entre deux marques, ou les retire si elles y sont déjà. */
  const wrap = (mark: string) => {
    const n = mark.length
    if (value.slice(from - n, from) === mark && value.slice(to, to + n) === mark) replace(from - n, to + n, value.slice(from, to), from - n, to - n)
    else replace(from, to, mark + value.slice(from, to) + mark, from + n, to + n)
  }
  /** Commence chaque ligne choisie par une marque, ou la retire si toutes l'ont. */
  const prefix = (mark: string) => {
    const start = value.lastIndexOf("\n", from - 1) + 1
    const next = value.indexOf("\n", to)
    const end = next < 0 ? value.length : next
    const lines = value.slice(start, end).split("\n")
    const text = lines.every((l) => l.startsWith(mark)) ? lines.map((l) => l.slice(mark.length)) : lines.map((l) => (l.startsWith(mark) ? l : mark + l))
    const joined = text.join("\n")
    replace(start, end, joined, start + joined.length, start + joined.length)
  }
  /** Rien, puis titre, sous-titre, petit titre, et retour au texte normal. */
  const heading = () => {
    const start = value.lastIndexOf("\n", from - 1) + 1
    const current = /^#{1,3} /.exec(value.slice(start))?.[0] ?? ""
    const next = current === "" ? "# " : current === "### " ? "" : `#${current}`
    const caret = Math.max(start + next.length, from + next.length - current.length)
    replace(start, start + current.length, next, caret, caret)
  }
  const link = () => {
    const text = value.slice(from, to) || t("messages.format.linkText")
    const at = from + text.length + 3
    replace(from, to, `[${text}](https://)`, at, at + 8)
  }

  return {
    insert: (text: string) => replace(from, to, text, from + text.length, from + text.length),
    apply: (format: Format) => {
      const mark = MARKS[format]
      const start = PREFIXES[format]
      if (mark) wrap(mark)
      else if (start) prefix(start)
      else if (format === "heading") heading()
      else link()
    },
  }
}
