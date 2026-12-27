import { useEffect, useRef } from "react"

import { useDraftGuard } from "@/contexts/WorkspaceContext"
import { logger } from "@/lib/logger"

function shakePageRoot() {
  const root = document.getElementById("root")
  if (!root) return
  root.classList.remove("page-shake")
  void root.offsetWidth
  root.classList.add("page-shake")
  root.addEventListener("animationend", () => root.classList.remove("page-shake"), { once: true })
}

function highlightBar(el: HTMLElement) {
  el.classList.remove("bar-highlight")
  void el.offsetWidth
  el.classList.add("bar-highlight")
}

/**
 * Retient toute navigation qui perdrait le brouillon, et met en évidence ce que
 * porte `ref` quand quelqu'un essaie de partir.
 */
export function useUnsavedGuard<T extends HTMLElement>(isDirty: boolean, isSaving: boolean) {
  const handledAlert = useRef(0)
  const barRef = useRef<T>(null)
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Les onglets du dashboard retiennent la navigation qui perdrait ce brouillon.
  const { visible, alert } = useDraftGuard(isDirty && !isSaving)

  // Browser-level guard for tab close / page refresh
  useEffect(() => {
    if (!isDirty || isSaving) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
      return ""
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [isDirty, isSaving])

  // Shake la page + highlight la barre à chaque navigation bloquée
  useEffect(() => {
    if (alert === handledAlert.current || !visible) return
    handledAlert.current = alert
    logger.warn("unsaved-bar", "Navigation blocked — shaking page")

    shakePageRoot()

    if (barRef.current) {
      highlightBar(barRef.current)
      if (highlightTimer.current) clearTimeout(highlightTimer.current)
      highlightTimer.current = setTimeout(() => {
        barRef.current?.classList.remove("bar-highlight")
      }, 1400)
    }
  }, [alert, visible])

  useEffect(() => {
    return () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current)
    }
  }, [])

  return { ref: barRef, visible }
}
