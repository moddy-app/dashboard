import { useContext, useLayoutEffect, useMemo, useRef, useState } from "react"

import { DiscordContext, MessageFrame } from "@/components/discord-message"
import { Blocks } from "@/components/messages/try-view"
import { useBotProfile } from "@/hooks/useBotProfile"
import { toDraft, type CustomMessage } from "@/lib/custom-messages"

/** Largeur à laquelle le message est dessiné, avant d'être réduit. */
const WIDTH = 430

/** Le vrai message, en petit : c'est à son allure qu'on le retrouve. */
export function MessageThumb({ message }: { message: CustomMessage }) {
  const { theme } = useContext(DiscordContext)
  const { profile } = useBotProfile()
  const root = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => setScale(el.offsetWidth / WIDTH)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const draft = useMemo(() => toDraft(message), [message])
  const sender = message.sender
  return (
    <div ref={root} aria-hidden inert className={`dmsg d-thumb ${theme === "dark" ? "d-dark" : "d-light"}`}>
      <div className="d-thumb-page" style={{ width: WIDTH, transform: `scale(${scale})` }}>
        <MessageFrame name={sender?.name || profile?.username || "Moddy"} avatar={sender?.avatar_url || profile?.avatar_url || null} verified={!sender} time="">
          <Blocks blocks={draft.blocks} onPress={() => undefined} />
        </MessageFrame>
      </div>
    </div>
  )
}
