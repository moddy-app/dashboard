import { useSyncExternalStore } from "react"

const root = document.documentElement
const subscribe = (notify: () => void) => {
  const observer = new MutationObserver(notify)
  observer.observe(root, { attributeFilter: ["class"] })
  return () => observer.disconnect()
}

/** Le dashboard est-il affiché en sombre, choix « système » compris. */
export const useDark = () => useSyncExternalStore(subscribe, () => root.classList.contains("dark"))
