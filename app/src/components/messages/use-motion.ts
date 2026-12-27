import { useLayoutEffect, useRef, type RefObject } from "react"

const still = () => document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches

const EASE = "cubic-bezier(0.2, 0, 0, 1)"
const MOVE = "dm-move"

/**
 * Les éléments glissent vers leur nouvelle place au lieu d'y sauter, et les
 * nouveaux apparaissent. Ne joue que si l'ordre change : écrire ne fait rien bouger.
 */
export function useMotion(root: RefObject<HTMLElement | null>) {
  const before = useRef(new Map<string, { x: number; y: number }>())
  const order = useRef("")
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const nodes = [...el.querySelectorAll<HTMLElement>("[data-key]")]
    const signature = nodes.map((n) => n.dataset.key).join()
    const changed = signature !== order.current
    const moving = nodes.flatMap((n) => n.getAnimations().filter((a) => a.id === MOVE))
    if (moving.length > 0) {
      // Mesurer pendant un mouvement donnerait une place intermédiaire.
      if (!changed) return
      moving.forEach((a) => a.cancel())
    }
    const origin = el.getBoundingClientRect()
    const now = new Map(
      nodes.map((n) => {
        const box = n.getBoundingClientRect()
        return [n.dataset.key as string, { x: box.left - origin.left, y: box.top - origin.top }]
      })
    )
    const old = before.current
    before.current = now
    order.current = signature
    if (!changed || still()) return

    const shift = (key: string | undefined) => {
      const from = key && old.get(key)
      const to = key && now.get(key)
      return from && to ? { x: from.x - to.x, y: from.y - to.y } : null
    }
    let fresh = 0
    for (const node of nodes) {
      const parent = node.parentElement?.closest<HTMLElement>("[data-key]")?.dataset.key
      const moved = shift(node.dataset.key)
      if (!moved) {
        // Le contenu d'un nouveau cadre arrive avec lui.
        if (parent && !old.has(parent)) continue
        const small = node.classList.contains("dm-inline")
        node.animate(
          [{ opacity: 0, transform: small ? "scale(0.8)" : "translateY(10px) scale(0.985)" }, { opacity: 1, transform: "none" }],
          { id: MOVE, duration: 320, delay: Math.min(fresh++, 8) * 40, easing: small ? "cubic-bezier(0.34, 1.5, 0.64, 1)" : EASE, fill: "backwards" }
        )
        continue
      }
      // Ce que le parent bouge déjà n'est pas à bouger deux fois.
      const carried = shift(parent) ?? { x: 0, y: 0 }
      const x = moved.x - carried.x
      const y = moved.y - carried.y
      if (Math.abs(x) + Math.abs(y) < 1) continue
      node.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { id: MOVE, duration: 280, easing: EASE })
    }
  })
}
