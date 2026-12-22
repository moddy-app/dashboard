import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { CloseIcon, FilterIcon } from "@/components/kit/icons"

interface FilterMenuProps {
  label: string
  /** Au moins un filtre est posé. */
  active: boolean
  /** Des lignes de réglage : `SelectRow`, `UserRow`, `TextRow`. */
  children: ReactNode
}

/** Plusieurs filtres derrière un seul bouton. Ceux qui sont posés se lisent dans `FilterTags`. */
export function FilterMenu({ label, active, children }: FilterMenuProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} className="relative shrink-0 text-muted-foreground">
          <FilterIcon />
          {active && <span aria-hidden className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="w-[400px] max-w-[calc(100vw-24px)] gap-0 divide-y px-4 py-0">
        {children}
      </PopoverContent>
    </Popover>
  )
}

/** Filtres posés, chacun retirable d'un clic. */
export function FilterTags({ items }: { items: { label: string; onRemove: () => void }[] }) {
  const { t } = useTranslation()
  if (items.length === 0) return null
  return (
    <ul className="flex shrink-0 flex-wrap gap-1.5 px-3 pb-3">
      {items.map((item) => (
        <li key={item.label} className="min-w-0">
          <Badge variant="outline" className="max-w-full gap-1 bg-background pr-0.5 font-normal">
            <span className="truncate">{item.label}</span>
            <button
              type="button"
              onClick={item.onRemove}
              aria-label={t("kit.removeFilter", { name: item.label })}
              className="flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <CloseIcon className="size-2.5" />
            </button>
          </Badge>
        </li>
      ))}
    </ul>
  )
}
