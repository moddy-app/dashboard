import { useId, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Link } from "react-router-dom"

import { ChannelMultiPicker, ChannelPicker, ColorPicker, EmojiGlyph, MemberPicker, RoleMultiPicker, RolePicker, UserIdPicker } from "@/components/pickers"
import { GuildPicker, type GuildPickerProps } from "@/components/pickers/guild-picker"
import type { Guild } from "@/lib/auth"
import type { ChannelKind } from "@/components/pickers/channel-picker"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible"
import { Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { AddIcon, CloseIcon, GripIcon, ExternalIcon, OpenRowIcon } from "@/components/kit/icons"
import { QuietActions } from "@/components/kit/quiet"
import { FieldRow, type ValueRowProps } from "@/components/kit/row"
import type { SortHandlers } from "@/components/kit/sort"
import { space } from "@/components/kit/space"
import { PersonAvatar } from "@/components/kit/elements"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import type { KitIcon } from "@/components/kit/types"
import { MessageEditor } from "@/components/message-editor"
import type { Channel, Role } from "@/types/api"
import { cn } from "@/lib/utils"

/* ---------------------------------------------------------------- section */

interface SectionProps {
  title?: string
  description?: string
  /** `<Action>` liée à la section, par exemple « Ajouter ». */
  action?: ReactNode
  /** Des lignes, et rien d'autre. */
  children: ReactNode
}

/** Un titre, puis une carte sans bordure qui contient des lignes. */
export function Section({ title, description, action, children }: SectionProps) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("flex flex-col", space.heading)}>
      {(title || action) && (
        <div className={cn("flex items-end justify-between gap-4", space.inset)}>
          <div className={cn("flex min-w-0 flex-col", space.hint)}>
            <h2 id={id} className="text-lg leading-7 font-medium">
              {title}
            </h2>
            {description && <p className="text-pretty text-muted-foreground">{description}</p>}
          </div>
          {/* Discret, et son texte finit à l'aplomb de celui des lignes. */}
          {action && (
            <div className="-mr-2.5 shrink-0">
              <QuietActions value={true}>{action}</QuietActions>
            </div>
          )}
        </div>
      )}
      <Card className={cn("@container/card gap-0 divide-y py-0 [&>*:has(+[data-reveal][data-state=closed])]:border-b-0! ring-0", space.inset)}>
        {children}
      </Card>
    </section>
  )
}

interface PickGridProps {
  title?: string
  description?: string
  /** Un problème à corriger : rien n'est choisi alors qu'il le faut. */
  error?: string
  options: { label: string; icon: KitIcon; onClick: () => void; disabled?: boolean; hint?: string }[]
  /** Garde le curseur dans le champ de texte qu'on met en forme. */
  keepFocus?: boolean
}

/** Des choix à toucher, avec leur icône : on voit d'un coup d'œil tout ce qui est possible. */
export function PickGrid({ title, description, error, options, keepFocus }: PickGridProps) {
  const id = useId()
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("flex flex-col", space.heading)}>
      {title && (
        <div className={cn("flex flex-col", space.hint, space.inset)}>
          <h2 id={id} className="text-lg leading-7 font-medium">
            {title}
          </h2>
          {description && <p className="text-pretty text-muted-foreground">{description}</p>}
          {error && <p className="animate-in text-destructive fade-in-0">{error}</p>}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {options.map(({ label, icon: Icon, onClick, disabled, hint }) => (
          <button
            key={label}
            type="button"
            title={hint}
            disabled={disabled}
            onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
            onClick={onClick}
            className="flex min-h-13 animate-in items-center gap-3 rounded-2xl bg-card px-4 py-2 text-left text-sm leading-5 font-medium text-pretty transition-[background-color,scale,box-shadow] duration-200 outline-none fade-in-0 zoom-in-97 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-97 disabled:pointer-events-none disabled:opacity-50"
          >
            <Icon aria-hidden className="size-5 shrink-0" />
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** Les `StepCard` choisies, sous un seul titre. */
export function Steps({ title, description, error, children }: { title: string; description?: string; error?: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn("flex flex-col", space.heading)}>
      <div className={cn("flex flex-col", space.hint, space.inset)}>
        <h2 id={id} className="text-lg leading-7 font-medium">
          {title}
        </h2>
        {description && <p className="text-pretty text-muted-foreground">{description}</p>}
        {error && <p className="text-destructive">{error}</p>}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  )
}

interface StepCardProps {
  icon: KitIcon
  title: string
  description?: string
  /** Nom du bouton qui retire cette étape. */
  removeLabel: string
  onRemove: () => void
  children: ReactNode
}

/** Une chose choisie dans une `PickGrid`, avec ses seuls réglages, et de quoi la retirer. */
export function StepCard({ icon: Icon, title, description, removeLabel, onRemove, children }: StepCardProps) {
  return (
    <Card className={cn("@container/card animate-in gap-0 divide-y py-0 ring-0 duration-250 fade-in-0 slide-in-from-top-2", space.inset)}>
      <div className="flex min-h-14 items-center gap-3 py-2">
        <Icon aria-hidden className="size-5 shrink-0" />
        <div className={cn("flex min-w-0 flex-1 flex-col", space.hint)}>
          <span className="text-base leading-6 font-medium">{title}</span>
          {description && <span className="leading-5 text-pretty text-muted-foreground">{description}</span>}
        </div>
        <Button type="button" variant="ghost" size="icon-sm" className="-mr-2" aria-label={removeLabel} title={removeLabel} onClick={onRemove}>
          <CloseIcon />
        </Button>
      </div>
      {children}
    </Card>
  )
}

/** Des lignes qui dépendent de celle du dessus : elles se déplient quand elles servent. */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  // En se refermant, les lignes gardent ce qu'elles montraient.
  const [shown, setShown] = useState(children)
  if (open && shown !== children) setShown(children)
  return (
    <Collapsible open={open} data-reveal="">
      <CollapsibleContent className="-mx-4 overflow-hidden px-4 data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        <div className="divide-y [&>*:has(+[data-reveal][data-state=closed])]:border-b-0!">{open ? children : shown}</div>
      </CollapsibleContent>
    </Collapsible>
  )
}

/* ------------------------------------------------------ lignes de réglage */

export function SwitchRow({ value, onChange, ...row }: ValueRowProps<boolean>) {
  const id = useId()
  return (
    <FieldRow id={id} {...row}>
      <Switch id={id} checked={value} onCheckedChange={onChange} disabled={row.disabled} />
    </FieldRow>
  )
}

interface SelectRowProps extends ValueRowProps<string> {
  /** `preview` : le choix montré dans son propre style (une police, un effet), à la place du texte. */
  options: { value: string; label: string; icon?: KitIcon; preview?: ReactNode; disabled?: boolean }[]
  placeholder?: string
}

/** Quelques choix fixes. Une liste Discord passe par `ChannelRow` ou `RoleRow`. */
export function SelectRow({ value, onChange, options, placeholder, ...row }: SelectRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} {...row}>
      <Select value={value} onValueChange={onChange} disabled={row.disabled}>
        <SelectTrigger id={id} aria-invalid={row.error ? true : undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" align="end">
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.icon && <o.icon />}
              {o.preview ?? o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldRow>
  )
}

interface TextRowProps extends ValueRowProps<string> {
  placeholder?: string
  maxLength?: number
  type?: "text" | "url" | "date"
}

export function TextRow({ value, onChange, placeholder, maxLength, type, ...row }: TextRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={row.disabled}
        aria-invalid={row.error ? true : undefined}
      />
    </FieldRow>
  )
}

interface UserRowProps extends ValueRowProps<string | null> {
  /** Recherche par nom parmi les membres de ce serveur. Sinon, identifiant ou mention. */
  guildId?: string
}

export function UserRow({ value, onChange, guildId, ...row }: UserRowProps) {
  const id = useId()
  const props = { id, value, onChange, disabled: row.disabled, "aria-invalid": row.error ? true : undefined }
  return (
    <FieldRow id={id} wide {...row}>
      {guildId ? <MemberPicker guildId={guildId} {...props} /> : <UserIdPicker {...props} />}
    </FieldRow>
  )
}

interface ChannelRowProps extends ValueRowProps<string | null> {
  types?: ChannelKind[]
  /** Restreint le choix ; par défaut, tous les salons du serveur. */
  channels?: Channel[]
  placeholder?: string
  /** Autorise « aucun ». */
  optional?: boolean
}

export function ChannelRow({ value, onChange, types, channels, placeholder, optional, ...row }: ChannelRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <ChannelPicker
        id={id}
        value={value}
        onChange={onChange}
        types={types}
        channels={channels}
        placeholder={placeholder}
        allowNone={optional}
        noneLabel={optional ? placeholder : undefined}
        disabled={row.disabled}
      />
    </FieldRow>
  )
}

interface ChannelsRowProps extends ValueRowProps<string[]> {
  types?: ChannelKind[]
  channels?: Channel[]
  placeholder?: string
  max?: number
}

export function ChannelsRow({ value, onChange, types, channels, placeholder, max, ...row }: ChannelsRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <ChannelMultiPicker
        id={id}
        value={value}
        onChange={onChange}
        types={types}
        channels={channels}
        placeholder={placeholder}
        max={max}
        disabled={row.disabled}
      />
    </FieldRow>
  )
}

interface RoleRowProps extends ValueRowProps<string | null> {
  /** Propose aussi les rôles gérés par une intégration. */
  includeManaged?: boolean
  /** Restreint le choix ; par défaut, tous les rôles attribuables. */
  roles?: Role[]
  placeholder?: string
  optional?: boolean
  /** Rôle visible mais non choisissable, avec la raison. */
  disabledReason?: (role: Role) => string | null
}

export function RoleRow({ value, onChange, roles, includeManaged, placeholder, optional, disabledReason, ...row }: RoleRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <RolePicker
        id={id}
        value={value}
        onChange={onChange}
        roles={roles}
        includeManaged={includeManaged}
        placeholder={placeholder}
        allowNone={optional}
        disabledReason={disabledReason}
        disabled={row.disabled}
      />
    </FieldRow>
  )
}

interface RolesRowProps extends ValueRowProps<string[]> {
  includeManaged?: boolean
  roles?: Role[]
  placeholder?: string
  max?: number
  disabledReason?: (role: Role) => string | null
}

export function RolesRow({ value, onChange, roles, includeManaged, placeholder, max, disabledReason, ...row }: RolesRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <RoleMultiPicker
        id={id}
        value={value}
        onChange={onChange}
        roles={roles}
        includeManaged={includeManaged}
        placeholder={placeholder}
        max={max}
        disabledReason={disabledReason}
        disabled={row.disabled}
      />
    </FieldRow>
  )
}

interface ColorRowProps extends ValueRowProps<string | null> {
  /** Couleur montrée quand rien n'est choisi ; rend le champ réinitialisable. */
  defaultColor?: string
  /** Nom du choix par défaut : « Sans couleur ». */
  resetLabel?: string
  /** Couleurs proposées ; par défaut, celles de Discord. */
  swatches?: string[]
}

export function ColorRow({ value, onChange, defaultColor, resetLabel, swatches, ...row }: ColorRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} {...row}>
      <ColorPicker
        id={id}
        value={value}
        onChange={onChange}
        defaultColor={defaultColor}
        swatches={swatches}
        allowReset={!!defaultColor}
        resetLabel={resetLabel}
        disabled={row.disabled}
      />
    </FieldRow>
  )
}

interface MessageRowProps extends ValueRowProps<string> {
  placeholder?: string
  maxLength?: number
}

/** Texte long : trop grand pour la droite, il occupe toute la carte. */
export function MessageRow({ label, description, error, disabled, value, onChange, placeholder, maxLength }: MessageRowProps) {
  const id = useId()
  return (
    <Field data-disabled={disabled || undefined} data-invalid={error ? true : undefined} className="gap-2 py-4">
      <div className="flex items-baseline justify-between gap-4">
        <FieldLabel htmlFor={id} className="text-base leading-6 font-medium text-foreground">
          {label}
        </FieldLabel>
        {maxLength && (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {value.length} / {maxLength}
          </span>
        )}
      </div>
      {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
      <Textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        className="min-h-24 leading-relaxed"
      />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

interface DiscordMessageRowProps extends MessageRowProps {
  /** Variables proposées sous l'éditeur. */
  variables?: string[]
  /** Serveur dont les émojis sont proposés. */
  guildId?: string
}

/** Message envoyé par Moddy : mise en forme Discord, émojis et variables. */
export function DiscordMessageRow({
  label,
  description,
  error,
  disabled,
  value,
  onChange,
  placeholder,
  maxLength,
  variables,
  guildId,
}: DiscordMessageRowProps) {
  return (
    <Field data-disabled={disabled || undefined} data-invalid={error ? true : undefined} className="gap-2 py-4">
      <FieldTitle className="text-base leading-6 font-medium text-foreground">{label}</FieldTitle>
      <MessageEditor
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        maxLength={maxLength}
        variables={variables}
        guildId={guildId}
      />
      {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

interface PreviewRowProps {
  /** Couleur d'accent du message : une donnée, pas un choix de design. */
  accent?: string
  children: ReactNode
}

/** Contenu rendu tel que Discord le montre. Le seul endroit qui accepte du JSX libre. */
export function PreviewRow({ accent, children }: PreviewRowProps) {
  return (
    <div className="flex min-w-0 gap-3 py-4">
      {accent && <AccentBar color={accent} />}
      <div className="min-w-0 flex-1 whitespace-pre-line">{children}</div>
    </div>
  )
}

function AccentBar({ color }: { color: string }) {
  return <span aria-hidden className="w-1 shrink-0 self-stretch rounded-full" style={{ backgroundColor: color }} />
}

/* ------------------------------------------------------- lignes à ouvrir */

const OPENABLE =
  "relative isolate outline-none before:absolute before:-inset-x-4 before:inset-y-0 before:-z-10 before:transition-colors hover:before:bg-accent/60 focus-visible:before:bg-accent"

interface LinkRowProps {
  /** Quand la ligne ouvre un élément que son icône fait reconnaître. */
  icon?: KitIcon
  label: string
  description?: string
  /** Résumé de ce qu'on trouvera derrière : « 2 rôles », « Par défaut ». */
  value?: string
  /** Un problème à corriger derrière cette ligne. */
  error?: string
  to?: string
  /** Adresse hors du dashboard : s'ouvre dans un nouvel onglet du navigateur. */
  href?: string
  onClick?: () => void
}

/** Réglage trop grand pour une ligne : son résumé, et on l'ouvre. */
export function LinkRow({ icon: Icon, label, description, value, error, to, href, onClick }: LinkRowProps) {
  const OpenIcon = href ? ExternalIcon : OpenRowIcon
  const body = (
    <>
      {Icon && <Icon aria-hidden className="-mr-2 size-5 shrink-0" />}
      <FieldContent className={cn("min-w-0", space.hint)}>
        <FieldTitle className="text-base leading-6 font-medium">{label}</FieldTitle>
        {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
      </FieldContent>
      <span className="flex max-w-1/2 min-w-0 shrink-0 items-center gap-2 text-muted-foreground">
        <span className={cn("truncate", error && "text-destructive")}>{error ?? value}</span>
        <OpenIcon aria-hidden className="size-4 shrink-0" />
      </span>
    </>
  )
  const className = cn("flex w-full items-center justify-between gap-6 text-left disabled:pointer-events-none disabled:opacity-60", space.row, OPENABLE)
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {body}
      </a>
    )
  }
  return to ? (
    <Link to={to} className={className}>
      {body}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  )
}

/** Information qui ne se règle pas ici : un nom, une valeur. */
export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn("flex items-center justify-between gap-6", space.row)}>
      <span className="shrink-0 text-base leading-6 font-medium">{label}</span>
      <span className="min-w-0 text-right text-pretty text-muted-foreground">{value}</span>
    </div>
  )
}

interface ActionRowProps {
  label: string
  description?: string
  /** Photo de ce dont parle la ligne ; `null` : ses initiales. */
  image?: string | null
  /** `<Action>` à droite. */
  children?: ReactNode
}

/** Une ligne qui agit au lieu de se régler : un bouton à droite de son nom. */
export function ActionRow({ label, description, image, children }: ActionRowProps) {
  return (
    <div className={cn("flex items-center justify-between gap-6", space.row)}>
      <div className="flex min-w-0 items-center gap-3">
        {image !== undefined && <PersonAvatar name={label} image={image} size="large" />}
        <FieldContent className={cn("min-w-0", space.hint)}>
          <FieldTitle className="text-base leading-6 font-medium">{label}</FieldTitle>
          {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
        </FieldContent>
      </div>
      {children && <div className="shrink-0">{children}</div>}
    </div>
  )
}

/** Un raccourci clavier, touche par touche. */
export function ShortcutRow({ label, keys }: { label: string; keys: string[] }) {
  return (
    <ActionRow label={label}>
      <KbdGroup>
        {keys.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
      </KbdGroup>
    </ActionRow>
  )
}

/** Ajoute un serveur de la personne connectée à une liste. */
export function GuildAddRow({ label, ...picker }: { label: string } & Omit<GuildPickerProps, "id">) {
  const id = useId()
  return (
    <FieldRow id={id} label={label} wide>
      <GuildPicker id={id} {...picker} />
    </FieldRow>
  )
}

interface GuildRowProps extends Omit<ValueRowProps<Guild | null>, "onChange"> {
  guilds: Guild[]
  /** `null` : le premier choix de la liste. */
  onChange: (guildId: string | null) => void
  /** Nom de ce premier choix : « Ce serveur ». */
  noneLabel: string
}

/** Un serveur parmi ceux de la personne connectée. */
export function GuildRow({ value, onChange, guilds, noneLabel, ...row }: GuildRowProps) {
  const id = useId()
  return (
    <FieldRow id={id} wide {...row}>
      <GuildPicker
        id={id}
        value={value}
        guilds={guilds}
        onPick={onChange}
        none={{ label: noneLabel, onSelect: () => onChange(null) }}
        disabled={row.disabled}
        invalid={Boolean(row.error)}
      />
    </FieldRow>
  )
}

const sortEvents = (sort?: SortHandlers) =>
  sort && { onDragOver: sort.onDragOver, onDragLeave: sort.onDragLeave, onDrop: sort.onDrop, onDragEnd: sort.onDragEnd }

/** Là où la ligne déplacée va tomber. */
function DropLine({ side }: { side?: "before" | "after" | null }) {
  if (!side) return null
  return <span aria-hidden className={cn("pointer-events-none absolute inset-x-0 z-20 h-0.5 rounded-full bg-primary", side === "before" ? "-top-px" : "-bottom-px")} />
}

/** Dernière ligne d'une liste qui s'allonge sur place : l'ajout se fait là où il va apparaître. */
export function AddRow({ label, onClick, sort }: { label: string; onClick: () => void; sort?: SortHandlers }) {
  return (
    <div className="relative flex py-2" {...sortEvents(sort)}>
      <DropLine side={sort?.drop} />
      <Button type="button" variant="ghost" size="sm" onClick={onClick} className="-ml-3 text-link hover:text-link">
        <AddIcon data-icon="inline-start" />
        {label}
      </Button>
    </div>
  )
}

interface ItemRowProps {
  icon?: KitIcon
  /** Émoji de l'élément, à la place de l'icône. */
  emoji?: string | null
  /** Couleur d'accent de l'élément, à la place de l'icône. */
  accent?: string
  /** Photo ou logo de l'élément ; l'icône prend sa place si elle manque. */
  image?: string | null
  title: string
  /** Texte, ou aperçu rendu du contenu. */
  description?: ReactNode
  /** Précision courte à droite : « Hors quota », « 3 salons ». `<Status>` ou `<Tag>` si elle porte un sens. */
  tag?: ReactNode
  /** Interrupteur de l'élément ; absent si l'élément ne se désactive pas. */
  enabled?: boolean
  onEnabledChange?: (enabled: boolean) => void
  /** Écriture en cours : l'interrupteur attend. */
  pending?: boolean
  onOpen: () => void
  /** Ordre modifiable en glissant la ligne : `useSort()`. */
  sort?: SortHandlers
}

/** Élément d'une collection : toute la ligne l'ouvre, l'interrupteur reste à part. */
export function ItemRow({
  icon: Icon,
  emoji,
  accent,
  image,
  title,
  description,
  tag,
  enabled,
  onEnabledChange,
  pending,
  onOpen,
  sort,
}: ItemRowProps) {
  const off = enabled === false
  return (
    <Item
      draggable={sort?.onDragStart ? true : undefined}
      onDragStart={sort?.onDragStart}
      {...sortEvents(sort)}
      className={cn("group/item flex-nowrap gap-4 rounded-none border-x-0 border-t-0 border-border px-0 last:border-b-0", space.row, OPENABLE, sort?.dragging && "opacity-40")}
    >
      <DropLine side={sort?.drop} />
      {/* Dans la marge de la carte : la poignée ne décale rien. */}
      {sort && <GripIcon aria-hidden className="absolute top-1/2 -left-4 size-3.5 -translate-y-1/2 cursor-grab text-muted-foreground opacity-0 transition-opacity group-hover/item:opacity-100" />}
      {Icon && (
        <ItemMedia className={cn("translate-y-0! self-center!", off && "opacity-50")}>
          <Avatar className="size-8">
            {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback>
              {emoji ? <EmojiGlyph value={emoji} className="size-4" /> : <Icon className="size-4" />}
            </AvatarFallback>
          </Avatar>
        </ItemMedia>
      )}
      {accent && <AccentBar color={accent} />}
      <ItemContent className={cn("min-w-0", space.hint, off && "opacity-60")}>
        <ItemTitle className="text-base leading-6 font-medium">
          {/* Le bouton couvre la ligne : une seule cible, un seul arrêt au clavier. */}
          <button type="button" onClick={onOpen} className="text-left outline-none after:absolute after:-inset-x-4 after:inset-y-0">
            <span className="line-clamp-2">{title}</span>
          </button>
        </ItemTitle>
        {typeof description === "string" ? (
          <ItemDescription className="line-clamp-1 leading-5">{description}</ItemDescription>
        ) : (
          description
        )}
      </ItemContent>
      <ItemActions className="gap-3 text-muted-foreground">
        {tag}
        {onEnabledChange && (
          <Switch checked={!!enabled} onCheckedChange={onEnabledChange} aria-label={title} disabled={pending} className="relative z-10" />
        )}
        <OpenRowIcon aria-hidden className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  )
}

/* ------------------------------------------------------ action définitive */

interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** Ce qui sera perdu. */
  description: string
  action: string
  /** Mot facultatif joint à l'action, par exemple la raison d'une levée. */
  note?: { placeholder: string; maxLength?: number }
  /** Une erreur levée ici laisse la fenêtre ouverte. */
  onConfirm: (note: string) => Promise<void> | void
}

export function ConfirmDialog({ open, onOpenChange, title, description, action, note, onConfirm }: ConfirmDialogProps) {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)
  const [text, setText] = useState("")

  const run = async () => {
    setPending(true)
    try {
      await onConfirm(text.trim())
      setText("")
      onOpenChange(false)
    } catch {
      // L'appelant a déjà dit ce qui n'allait pas.
    } finally {
      setPending(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {note && (
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={note.placeholder}
            aria-label={note.placeholder}
            maxLength={note.maxLength}
            disabled={pending}
          />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={(e) => {
              e.preventDefault()
              void run()
            }}
          >
            {pending && <Spinner data-icon="inline-start" />}
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

interface DangerRowProps {
  label: string
  description?: string
  /** Verbe du bouton : « Supprimer », « Désactiver ». */
  action: string
  confirm: { title: string; description: string }
  onConfirm: () => Promise<void> | void
}

export function DangerRow({ label, description, action, confirm, onConfirm }: DangerRowProps) {
  const [open, setOpen] = useState(false)
  return (
    <div className={cn("flex items-center justify-between gap-6", space.row)}>
      <FieldContent className={cn("min-w-0", space.hint)}>
        <FieldTitle className="text-base leading-6 font-medium">{label}</FieldTitle>
        {description && <FieldDescription className="mt-0! leading-5">{description}</FieldDescription>}
      </FieldContent>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setOpen(true)}
        // Le bouton a sa propre marge : c'est son texte qui s'aligne à droite.
        className="-mr-3 text-destructive hover:text-destructive"
      >
        {action}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={confirm.title}
        description={confirm.description}
        action={action}
        onConfirm={onConfirm}
      />
    </div>
  )
}
