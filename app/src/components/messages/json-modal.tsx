import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { Modal } from "@/components/kit"
import { CopyIcon } from "@/components/kit/icons"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import type { CustomMessage } from "@/lib/custom-messages"
import { JsonMessageError, parseMessage } from "@/lib/custom-messages-json"
import { logger } from "@/lib/logger"

interface JsonModalProps {
  /** Le message tel qu'il est dans l'éditeur. */
  message: CustomMessage
  onLoad: (message: CustomMessage) => void
  onClose: () => void
}

/** Le message en JSON : à copier, ou à remplacer par un autre puis charger. */
export function JsonModal({ message, onLoad, onClose }: JsonModalProps) {
  const { t } = useTranslation()
  const [initial] = useState(() => JSON.stringify(message, null, 2))
  const [source, setSource] = useState(initial)
  const [error, setError] = useState<string | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source)
      toast.success(t("messages.json.copied"))
    } catch (e) {
      logger.warn("messages", "JSON not copied", e)
      toast.error(t("messages.json.copyFailed"))
    }
  }

  const load = () => {
    try {
      onLoad(parseMessage(source))
    } catch (e) {
      if (!(e instanceof JsonMessageError)) throw e
      const text = e.code === "syntax" ? t("messages.json.syntax") : t(`messages.invalid.${e.code}`)
      setError(e.path ? `${text} (${e.path})` : text)
    }
  }

  return (
    <Modal
      title={t("messages.json.title")}
      description={t("messages.json.description")}
      onClose={onClose}
      submit={{ label: t("messages.json.load"), onClick: load, disabled: source === initial || !source.trim() }}
    >
      <Textarea
        value={source}
        onChange={(e) => {
          setSource(e.target.value)
          setError(null)
        }}
        aria-label={t("messages.json.title")}
        aria-invalid={error ? true : undefined}
        spellCheck={false}
        className="field-sizing-fixed h-[45vh] shrink-0 bg-card px-4 py-3 font-mono text-xs"
      />
      {error && (
        <p role="alert" className="px-4 text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="button" variant="outline" className="shrink-0 self-start" onClick={copy}>
        <CopyIcon data-icon="inline-start" />
        {t("messages.json.copy")}
      </Button>
    </Modal>
  )
}
