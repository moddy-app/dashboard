import { useState } from "react"
import { useTranslation } from "react-i18next"

import { SinglePickerShell } from "@/components/pickers/picker-shell"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { getGuildIconUrl, type Guild } from "@/lib/auth"

function GuildAvatar({ guild }: { guild: Guild }) {
  return (
    <Avatar className="size-5 shrink-0">
      <AvatarImage src={getGuildIconUrl(String(guild.id), guild.icon) ?? undefined} alt="" referrerPolicy="no-referrer" />
      <AvatarFallback className="text-[9px]">{guild.name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

export interface GuildPickerProps {
  guilds: Guild[]
  /** Un serveur vient d'être choisi : le champ ne garde pas de valeur. */
  onPick: (guildId: string) => void
  disabledReason?: (guildId: string) => string | null
  /** Serveur actuel, affiché dans le champ. */
  value?: Guild | null
  /** Premier choix de la liste : « Ce serveur ». */
  none?: { label: string; onSelect: () => void }
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  id?: string
}

/** Choisit un serveur de la personne connectée. */
export function GuildPicker({ guilds, onPick, disabledReason, value, none, placeholder, disabled, invalid, id }: GuildPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <SinglePickerShell
      id={id}
      open={open}
      onOpenChange={setOpen}
      disabled={disabled}
      invalid={invalid}
      display={
        value ? (
          <>
            <GuildAvatar guild={value} />
            <span className="truncate">{value.name}</span>
          </>
        ) : (
          <span className={none ? "truncate" : "truncate text-muted-foreground"}>
            {none?.label ?? placeholder ?? t("pickers.guild.placeholder")}
          </span>
        )
      }
    >
      <Command>
        <CommandInput placeholder={t("pickers.guild.search")} />
        <CommandList>
          <CommandEmpty>{t("pickers.guild.empty")}</CommandEmpty>
          {none && (
            <CommandGroup>
              <CommandItem
                value="__none__"
                keywords={[none.label]}
                data-checked={!value}
                onSelect={() => {
                  setOpen(false)
                  none.onSelect()
                }}
              >
                <span className="truncate">{none.label}</span>
              </CommandItem>
            </CommandGroup>
          )}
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
                  data-checked={value ? String(value.id) === guildId : undefined}
                  onSelect={() => {
                    setOpen(false)
                    onPick(guildId)
                  }}
                >
                  <GuildAvatar guild={g} />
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
