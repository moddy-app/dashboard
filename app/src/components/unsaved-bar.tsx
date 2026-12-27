import { Spinner } from '@/components/ui/spinner'
import { createPortal } from "react-dom"
import { useTranslation } from "react-i18next"
import { SaveIcon, UndoIcon, TriangleAlertIcon } from '@/components/icons'
import { Button } from "@/components/ui/button"
import { useUnsavedGuard } from "@/hooks/use-unsaved-guard"
import { logger } from "@/lib/logger"

interface UnsavedBarProps {
  isDirty: boolean
  isSaving?: boolean
  onSave: () => Promise<void> | void
  onDiscard: () => void
}

export function UnsavedBar({ isDirty, isSaving = false, onSave, onDiscard }: UnsavedBarProps) {
  const { t } = useTranslation()
  const { ref: barRef, visible } = useUnsavedGuard<HTMLDivElement>(isDirty, isSaving)

  const handleSave = async () => {
    logger.event("unsaved-bar", "Save clicked")
    await onSave()
  }

  const handleDiscard = () => {
    logger.event("unsaved-bar", "Discard clicked")
    onDiscard()
  }

  if (!isDirty || !visible) return null

  const bar = (
    <div
      ref={barRef}
      className="fixed bottom-5 left-1/2 z-[9999] flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl border border-border bg-card shadow-xl shadow-black/10 backdrop-blur-sm w-[calc(100vw-2rem)] max-w-[560px] transition-colors duration-300 [&.bar-highlight]:border-primary/60"
      style={{
        transform: "translateX(-50%)",
        animation: "unsavedbar-slide-up 0.25s cubic-bezier(0.34,1.56,0.64,1) forwards",
      }}
    >
      <style>{`
        @keyframes unsavedbar-slide-up {
          from { transform: translateX(-50%) translateY(16px); opacity: 0; }
          to   { transform: translateX(-50%) translateY(0);    opacity: 1; }
        }
      `}</style>

      <TriangleAlertIcon className="size-4 text-warning shrink-0" />
      <p className="text-sm font-medium flex-1 min-w-0 truncate">
        {t("unsavedBar.message")}
      </p>
      <div className="flex items-center gap-1 shrink-0">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleDiscard}
          disabled={isSaving}
          className="h-8 px-3 text-muted-foreground hover:text-foreground gap-1.5 whitespace-nowrap"
        >
          <UndoIcon className="size-3.5" />
          <span className="hidden sm:inline">{t("unsavedBar.discard")}</span>
        </Button>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={isSaving}
          className="h-8 px-3 gap-1.5 whitespace-nowrap"
        >
          {isSaving ? (
            <Spinner className="size-3.5" />
          ) : (
            <SaveIcon className="size-3.5" />
          )}
          {t("unsavedBar.save")}
        </Button>
      </div>
    </div>
  )

  return createPortal(bar, document.body)
}
