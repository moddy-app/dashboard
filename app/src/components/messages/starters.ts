import type { TFunction } from "i18next"

import type { CustomMessage, MessageBlock } from "@/lib/custom-messages"

// De quoi partir : des messages déjà composés, dans la langue du dashboard. Ce
// qui dépend du serveur (rôles, liens, images) reste à choisir.

export const STARTERS = ["announcement", "rules", "roles", "faq", "support"] as const
export type Starter = (typeof STARTERS)[number]

const text = (content: string): MessageBlock => ({ type: "text", content })
const line: MessageBlock = { type: "separator", line: true, large: false }

export function buildStarter(name: Starter, t: TFunction): CustomMessage {
  const s = (key: string) => t(`messages.starters.${name}.${key}`)
  const frame = (accent_color: number | null, blocks: MessageBlock[]): CustomMessage => ({ sender: null, framed: true, accent_color, spoiler: false, blocks })
  switch (name) {
    case "announcement":
      return frame(0x5865f2, [
        text(s("title")),
        text(s("body")),
        { type: "buttons", buttons: [{ label: s("button"), emoji: null, url: "https://" }] },
      ])
    case "rules":
      return frame(0x57f287, [
        text(s("title")),
        text(s("body")),
        line,
        text(s("accept")),
        {
          type: "buttons",
          buttons: [{ label: s("button"), emoji: null, url: null, style: "success", reply: null, effects: [{ type: "role", mode: "add", role_ids: [] }] }],
        },
      ])
    case "roles":
      return frame(0xeb459e, [
        text(s("title")),
        text(s("body")),
        {
          type: "buttons",
          buttons: (["a", "b", "c"] as const).map((k) => ({
            label: s(k),
            emoji: null,
            url: null,
            style: "secondary" as const,
            reply: null,
            effects: [{ type: "role" as const, mode: "toggle" as const, role_ids: [] }],
          })),
        },
      ])
    case "faq":
      return frame(null, [
        text(s("title")),
        {
          type: "collapsible",
          items: (["1", "2", "3"] as const).map((n, index) => ({ label: s(`q${n}`), description: "", expanded: index === 0, blocks: [text(s(`a${n}`))] })),
        },
      ])
    case "support":
      return frame(0x5865f2, [
        text(s("title")),
        text(s("body")),
        {
          type: "select",
          placeholder: s("placeholder"),
          options: [
            { label: s("question"), description: s("questionHint"), emoji: null, reply: { framed: true, accent_color: null, spoiler: false, blocks: [text(s("answer"))] }, effects: [] },
            { label: s("contact"), description: s("contactHint"), emoji: null, reply: null, effects: [{ type: "ticket", category: "" }] },
          ],
        },
      ])
  }
}
