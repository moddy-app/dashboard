import { useState } from "react"
import { useTranslation } from "react-i18next"

import { SinglePickerShell } from "@/components/pickers/picker-shell"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { getGuildIconUrl, type Guild } from "@/lib/auth"

export interface GuildPickerProps {
  guilds: Guild[]
  /** Un serveur vient d'être choisi : le champ ne garde pas de valeur. */
  onPick: (guildId: string) => void
  disabledReason?: (guildId: string) => string | null
  placeholder?: string
  disabled?: boolean
  id?: string
}

/** Choisit un serveur de la personne connectée. */
export function GuildPicker({ guilds, onPick, disabledReason, placeholder, disabled, id }: GuildPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <SinglePickerShell
      id={id}
      open={open}
      onOpenChange={setOpen}
      disabled={disabled}
      display={<span className="truncate text-muted-foreground">{placeholder ?? t("pickers.guild.placeholder")}</span>}
    >
      <Command>
        <CommandInput placeholder={t("pickers.guild.search")} />
        <CommandList>
          <CommandEmpty>{t("pickers.guild.empty")}</CommandEmpty>
          <CommandGroup>
            {guilds.map((g) => {
              const guildId = String(g.id)
              const reason = disabledReason?.(guildId) ?? null
              return (
                <CommandItem
                  key={guildId}
                  value={guildId}
                  keywords={[g.name]}
                  disabled={reason !== null}
                  onSelect={() => {
                    setOpen(false)
                    onPick(guildId)
                  }}
                >
                  <Avatar className="size-5 shrink-0">
                    <AvatarImage src={getGuildIconUrl(guildId, g.icon) ?? undefined} alt="" referrerPolicy="no-referrer" />
                    <AvatarFallback className="text-[9px]">{g.name.slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className="truncate">{g.name}</span>
                  {reason && <span className="ml-auto truncate text-xs text-muted-foreground">{reason}</span>}
                </CommandItem>
              )
            })}
          </CommandGroup>
        </CommandList>
      </Command>
    </SinglePickerShell>
  )
}
