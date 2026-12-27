import { useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { channelIcon, DiscordIcon } from "@/components/discord-message"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useGuildContext } from "@/contexts/GuildContext"
import { CHANNEL_TYPES, roleColorToHex } from "@/types/api"

/** Un salon ou un rôle à citer dans un texte : son nom à l'écran, sa mention dans le message. */
export function MentionPicker({ onPick, trigger }: { onPick: (mention: string) => void; trigger: ReactNode }) {
  const { t } = useTranslation()
  const { channels, roles, selectedGuildId } = useGuildContext()
  const [open, setOpen] = useState(false)
  const pick = (mention: string) => {
    setOpen(false)
    onPick(mention)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0" onCloseAutoFocus={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
        <Command>
          <CommandInput placeholder={t("messages.mention.search")} />
          <CommandList>
            <CommandEmpty>{t("messages.mention.none")}</CommandEmpty>
            <CommandGroup heading={t("messages.mention.channels")}>
              {channels
                .filter((c) => c.type !== CHANNEL_TYPES.CATEGORY)
                .sort((a, b) => a.position - b.position)
                .map((c) => (
                  <CommandItem key={c.id} value={c.id} keywords={[c.name]} onSelect={() => pick(`<#${c.id}>`)}>
                    <DiscordIcon name={channelIcon(c.type)} />
                    <span className="truncate">{c.name}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
            <CommandGroup heading={t("messages.mention.roles")}>
              {roles
                .filter((r) => r.id !== selectedGuildId && r.name !== "@everyone")
                .sort((a, b) => b.position - a.position)
                .map((r) => (
                  <CommandItem key={r.id} value={r.id} keywords={[r.name]} onSelect={() => pick(`<@&${r.id}>`)}>
                    <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-muted-foreground/50" style={r.color ? { backgroundColor: roleColorToHex(r.color) } : undefined} />
                    <span className="truncate">{r.name}</span>
                  </CommandItem>
                ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
