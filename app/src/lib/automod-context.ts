export interface AutomodContextMessage {
  timestamp: string
  name: string
  id: string | null
  content: string
  flagged: boolean
}

// `[date] >>> Nom (id): contenu`, le `>>>` désignant le message signalé. Le nom
// peut contenir des parenthèses : l'identifiant est le dernier groupe de chiffres.
const LINE = /^\[([^\]]+)\]\s*(>>>\s*)?(.+?)\s*\((\d+)\):\s?(.*)$/

/** Conversation jointe à une détection, écrite par le bot une ligne par message. */
export function parseAutomodContext(text: string): AutomodContextMessage[] {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => {
      const m = LINE.exec(line.trimEnd())
      if (m) return { timestamp: m[1], flagged: !!m[2], name: m[3], id: m[4], content: m[5] }
      // Ligne inattendue : gardée telle quelle plutôt que perdue.
      return { timestamp: "", name: "", id: null, content: line.replace(/^\s*>>>\s*/, ""), flagged: line.includes(">>>") }
    })
}
