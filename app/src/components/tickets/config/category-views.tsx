import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"

import {
  ChannelRow,
  CheckRow,
  ChoiceRow,
  DangerRow,
  DiscordMessageRow,
  EmojiRow,
  LinkRow,
  NumberRow,
  RoleRow,
  RolesRow,
  Section,
  SelectRow,
  SwitchRow,
  TextRow,
} from "@/components/kit"
import type { TicketsServer } from "@/hooks/useStaffServer"
import type { TicketsDraft } from "@/hooks/useTicketsConfig"
import {
  CATEGORY_VIEW_FIELDS,
  categoryFieldKey,
  discordCategories,
  followUpDelayParts,
  isModmail,
  type CategoryView,
} from "@/lib/tickets"
import {
  TICKET_BUTTONS,
  TICKET_BUTTON_STYLES,
  TICKET_DEFAULT_BUTTONS,
  TICKET_FOLLOW_UP_ATTEMPTS,
  TICKET_FOLLOW_UP_DELAY,
  TICKET_OPEN_PER_USER,
  TICKET_PERMISSIONS,
  TICKET_PLACEHOLDERS,
  TICKET_TEXT_LIMITS,
} from "@/types/api"
import type { Role, TicketButtonStyle, TicketCategory, TicketPanel, TicketPermission } from "@/types/api"

/** Ce qui se règle sur le serveur de l'équipe, quand ce n'est pas celui-ci. */
const STAFF_SIDE: CategoryView[] = ["team", "channel"]

interface CategoryProps {
  config: TicketsDraft
  panel: TicketPanel
  category: TicketCategory
  /** Rôles de ce serveur : ceux qui ouvrent un ticket. */
  roles: Role[]
  /** Le serveur de l'équipe : salons des tickets, permissions, mentions. */
  staff: TicketsServer
  guildId: string
  onOpen: (target: { view?: CategoryView; role?: string }) => void
}

function useCategory({ config, panel, category }: Pick<CategoryProps, "config" | "panel" | "category">) {
  return {
    err: (field: string) => config.errors[categoryFieldKey(panel.id, category.id, field)] as string | undefined,
    patch: (changes: Partial<TicketCategory>) => config.patchCategory(panel.id, category.id, changes),
  }
}

function delayLabel(t: TFunction, minutes: number) {
  const { unit, count } = followUpDelayParts(minutes)
  return t(`modules.tickets.followUp.${unit}`, { count })
}

/** Le bouton lui-même, puis une ligne par question, avec sa réponse actuelle. */
export function CategoryHome(props: CategoryProps & { onRemoved: () => void }) {
  const { config, panel, category, staff, onOpen, onRemoved } = props
  const { t } = useTranslation()
  const { err, patch } = useCategory(props)
  const open = config.openCounts[category.id] ?? 0

  const team = Object.keys(category.permissions)
  const roleName = (id: string) => staff.roles.find((r) => r.id === id)?.name ?? t("modules.tickets.permissions.deletedRole")
  const parent = staff.channels.find((c) => c.id === category.discord_category_id)
  // Tant que les listes manquent, un nom inconnu n'est pas un rôle supprimé.
  const unnamed = staff.loading || staff.failed || staff.gone
  const custom = (on: boolean) => t(`modules.tickets.${on ? "customized" : "byDefault"}`)

  const summary: Record<CategoryView, string> = {
    access:
      category.allowed_role_ids.length > 0
        ? t("modules.tickets.roleCount", { count: category.allowed_role_ids.length })
        : category.denied_role_ids.length > 0
          ? t("modules.tickets.category.everyoneExcept", { count: category.denied_role_ids.length })
          : t("modules.tickets.category.everyone"),
    team:
      team.length === 0
        ? t("modules.tickets.permissions.none")
        : team.length <= 2 && !unnamed
          ? team.map(roleName).join(", ")
          : t("modules.tickets.roleCount", { count: team.length }),
    channel: parent?.name ?? (category.discord_category_id && unnamed ? "" : t("modules.tickets.category.noParent")),
    messages: custom(category.open_message !== null || category.close_message !== null),
    followUp: category.follow_up_enabled
      ? t("modules.tickets.followUp.summary", { delay: delayLabel(t, category.follow_up_delay) })
      : t("modules.tickets.followUp.off"),
    handling: custom(category.buttons !== null || !category.claim_enabled || category.claim_lock),
  }

  return (
    <>
      <Section title={t(
          isModmail(panel)
            ? "modules.tickets.modmail.topic"
            : `modules.tickets.category.${panel.style === "buttons" ? "button" : "option"}`
        )}>
        <TextRow
          label={t("modules.tickets.category.name")}
          value={category.name}
          onChange={(name) => patch({ name })}
          maxLength={TICKET_TEXT_LIMITS.name}
          error={err("name")}
        />
        <EmojiRow
          label={t("modules.tickets.category.emoji")}
          value={category.emoji}
          onChange={(emoji) => patch({ emoji })}
          optional
          error={err("emoji")}
        />
        {panel.style === "buttons" ? (
          <SelectRow
            label={t("modules.tickets.category.color")}
            value={category.button_style}
            onChange={(v) => patch({ button_style: v as TicketButtonStyle })}
            options={TICKET_BUTTON_STYLES.map((s) => ({ value: s, label: t(`modules.tickets.buttonStyles.${s}`) }))}
            error={err("button_style")}
          />
        ) : (
          <TextRow
            label={t("modules.tickets.panel.description")}
            description={t("modules.tickets.category.descriptionHint")}
            value={category.description ?? ""}
            onChange={(v) => patch({ description: v || null })}
            maxLength={TICKET_TEXT_LIMITS.categoryDescription}
            error={err("description")}
          />
        )}
      </Section>

      <Section title={t("modules.tickets.category.ticketsHere")}>
        {(Object.keys(CATEGORY_VIEW_FIELDS) as CategoryView[]).map((view) => (
          <LinkRow
            key={view}
            label={t(`modules.tickets.category.views.${view}`)}
            description={
              staff.remote && STAFF_SIDE.includes(view)
                ? t(`modules.tickets.modmail.staffSide.${view}`, { server: staff.name })
                : undefined
            }
            value={summary[view]}
            error={CATEGORY_VIEW_FIELDS[view].some((f) => err(f)) ? t("modules.tickets.toFix") : undefined}
            onClick={() => onOpen({ view })}
          />
        ))}
      </Section>

      <Section>
        <DangerRow
          label={t("modules.tickets.category.deleteLabel")}
          description={open > 0 ? t("modules.tickets.category.openTickets", { count: open }) : undefined}
          action={t("modules.tickets.category.delete")}
          confirm={{
            title: t("modules.tickets.category.confirmDeleteTitle", { name: category.name || category.id }),
            description:
              open > 0
                ? t("modules.tickets.category.confirmDeleteOpen", { count: open })
                : t("modules.tickets.category.confirmDeleteDescription"),
          }}
          onConfirm={() => {
            config.removeCategory(panel, category.id)
            onRemoved()
          }}
        />
      </Section>
    </>
  )
}

export function CategoryAccess(props: CategoryProps) {
  const { t } = useTranslation()
  const { panel, category, roles } = props
  const { err, patch } = useCategory(props)
  return (
    <Section>
      <RolesRow
        label={t("modules.tickets.category.allowedRoles")}
        description={
          category.allowed_role_ids.length === 0 ? t("modules.tickets.category.allowedRolesDescription") : undefined
        }
        value={category.allowed_role_ids}
        onChange={(allowed_role_ids) => patch({ allowed_role_ids })}
        roles={roles}
        includeManaged
        placeholder={t("modules.tickets.category.everyone")}
        error={err("allowed_role_ids")}
      />
      <RolesRow
        label={t("modules.tickets.category.deniedRoles")}
        description={t("modules.tickets.category.deniedRolesDescription")}
        value={category.denied_role_ids}
        onChange={(denied_role_ids) => patch({ denied_role_ids })}
        roles={roles}
        includeManaged
        placeholder={t("modules.tickets.permissions.none")}
        error={err("denied_role_ids")}
      />
      {/* Par MP, un membre n'a de toute façon qu'une conversation à la fois. */}
      {!isModmail(panel) && (
        <NumberRow
          label={t("modules.tickets.category.maxOpenPerUser")}
          value={category.max_open_per_user}
          onChange={(max_open_per_user) => patch({ max_open_per_user })}
          min={TICKET_OPEN_PER_USER.min}
          max={TICKET_OPEN_PER_USER.max}
          error={err("max_open_per_user")}
        />
      )}
    </Section>
  )
}

export function CategoryTeam(props: CategoryProps) {
  const { t } = useTranslation()
  const { category, staff, onOpen } = props
  const { roles } = staff
  const { err, patch } = useCategory(props)
  const { permissions } = category
  const available = roles.filter((r) => !(r.id in permissions))

  const summary = (perms: TicketPermission[]) =>
    perms.includes("admin")
      ? t("modules.tickets.permissions.all")
      : perms.length === 0
        ? t("modules.tickets.permissions.none")
        : t("modules.tickets.permissions.count", { count: perms.length })

  // Moddy ne peut plus lire ces rôles : sans leurs noms, il n'y a rien à montrer.
  if (staff.gone) return null
  return (
    <>
      <Section
        title={t("modules.tickets.permissions.title")}
        description={
          staff.remote
            ? t("modules.tickets.permissions.descriptionRemote", { server: staff.name })
            : t("modules.tickets.permissions.description")
        }
      >
        {Object.entries(permissions).map(([id, perms]) => (
          <LinkRow
            key={id}
            label={roles.find((r) => r.id === id)?.name ?? t("modules.tickets.permissions.deletedRole")}
            value={summary(perms)}
            onClick={() => onOpen({ view: "team", role: id })}
          />
        ))}
        {available.length > 0 && (
          <RoleRow
            label={t("modules.tickets.permissions.addRole")}
            value={null}
            onChange={(id) => {
              if (!id) return
              patch({ permissions: { ...permissions, [id]: ["view"] } })
              onOpen({ view: "team", role: id })
            }}
            roles={available}
            includeManaged
          />
        )}
      </Section>
      <Section title={t(`modules.tickets.category.${category.follow_up_enabled && !(category.follow_up_on_claim && category.claim_enabled) ? "onAnswer" : "onOpen"}`)}>
        <SwitchRow
          label={t("modules.tickets.category.pingStaffRoles")}
          value={category.ping_staff_roles}
          onChange={(ping_staff_roles) => patch({ ping_staff_roles })}
          disabled={!staff.editable}
        />
        <RolesRow
          label={t("modules.tickets.category.pingRoles")}
          value={category.ping_role_ids}
          onChange={(ping_role_ids) => patch({ ping_role_ids })}
          roles={roles}
          includeManaged
          placeholder={t("modules.tickets.permissions.none")}
          disabled={!staff.editable}
          error={err("ping_role_ids")}
        />
      </Section>
    </>
  )
}

/** Ce qu'un rôle peut faire. `admin` couvre tout : le reste disparaît alors. */
export function CategoryRole(props: CategoryProps & { roleId: string; onRemoved: () => void }) {
  const { t } = useTranslation()
  const { category, roleId, onRemoved } = props
  const { patch } = useCategory(props)
  const perms = category.permissions[roleId] ?? []
  const isAdmin = perms.includes("admin")
  const set = (next: TicketPermission[]) => patch({ permissions: { ...category.permissions, [roleId]: next } })
  const others = TICKET_PERMISSIONS.filter((p) => p !== "admin")

  return (
    <>
      <Section>
        <SwitchRow
          label={t("modules.tickets.permissions.all")}
          description={t("modules.tickets.permissions.allDescription")}
          value={isAdmin}
          onChange={(on) => set(on ? ["admin"] : ["view"])}
        />
      </Section>
      {!isAdmin && (
        <Section title={t("modules.tickets.permissions.can")}>
          {others.map((p) => (
            <CheckRow
              key={p}
              label={t(`modules.tickets.permissions.items.${p}.description`)}
              value={perms.includes(p)}
              onChange={(on) => set(on ? [...perms, p] : perms.filter((x) => x !== p))}
            />
          ))}
        </Section>
      )}
      <Section>
        <DangerRow
          label={t("modules.tickets.permissions.removeRole")}
          action={t("modules.tickets.permissions.remove")}
          confirm={{
            title: t("modules.tickets.permissions.confirmRemoveTitle"),
            description: t("modules.tickets.permissions.confirmRemove"),
          }}
          onConfirm={() => {
            const next = { ...category.permissions }
            delete next[roleId]
            patch({ permissions: next })
            onRemoved()
          }}
        />
      </Section>
    </>
  )
}

export function CategoryChannel(props: CategoryProps) {
  const { t } = useTranslation()
  const { category, staff } = props
  const { err, patch } = useCategory(props)
  return (
    <Section>
      <ChannelRow
        label={t("modules.tickets.category.discordCategory")}
        description={
          !staff.remote
            ? t("modules.tickets.category.discordCategoryDescription")
            : staff.editable
              ? t("modules.tickets.modmail.staffSide.parent", { server: staff.name })
              : t(`modules.tickets.modmail.${staff.gone ? "goneTitle" : "lockedTitle"}`, { server: staff.name })
        }
        value={staff.gone ? null : category.discord_category_id}
        onChange={(discord_category_id) => patch({ discord_category_id })}
        channels={discordCategories(staff.channels)}
        disabled={!staff.editable}
        types={["category"]}
        placeholder={t("modules.tickets.category.noParent")}
        optional
        error={err("discord_category_id")}
      />
      <TextRow
        label={t("modules.tickets.category.nameFormat")}
        description={t("modules.tickets.category.nameFormatDescription")}
        value={category.name_format}
        onChange={(name_format) => patch({ name_format })}
        maxLength={TICKET_TEXT_LIMITS.nameFormat}
        error={err("name_format")}
      />
    </Section>
  )
}

export function CategoryMessages(props: CategoryProps) {
  const { t } = useTranslation()
  const { panel, category, guildId } = props
  const { err, patch } = useCategory(props)
  return (
    <>
      <Section>
        <DiscordMessageRow
          label={t("modules.tickets.category.openMessage")}
          value={category.open_message ?? ""}
          // Champ vidé : `null`, pour que Moddy garde son texte traduit.
          onChange={(v) => patch({ open_message: v || null })}
          placeholder={t(`modules.tickets.${isModmail(panel) ? "modmail" : "channel"}.default_open_message`)}
          variables={[...TICKET_PLACEHOLDERS]}
          maxLength={TICKET_TEXT_LIMITS.message}
          guildId={guildId}
          description={t(`modules.tickets.${isModmail(panel) ? "modmail.openMessageHint" : "category.separatorHint"}`)}
          error={err("open_message")}
        />
      </Section>
      <Section>
        <DiscordMessageRow
          label={t("modules.tickets.category.closeMessage")}
          value={category.close_message ?? ""}
          onChange={(v) => patch({ close_message: v || null })}
          placeholder={t("modules.tickets.channel.default_close_message")}
          variables={[...TICKET_PLACEHOLDERS]}
          maxLength={TICKET_TEXT_LIMITS.message}
          guildId={guildId}
          error={err("close_message")}
        />
      </Section>
      <Section>
        <LinkRow
          label={t("modules.tickets.language")}
          description={t("modules.tickets.languageDescription")}
          to={`/servers/${guildId}/settings`}
        />
      </Section>
    </>
  )
}

/** Moddy relance le membre à la place de l'équipe, et ferme ce qui reste vide. */
export function CategoryFollowUp(props: CategoryProps) {
  const { t } = useTranslation()
  const { category } = props
  const { err, patch } = useCategory(props)
  const { min, max } = TICKET_FOLLOW_UP_ATTEMPTS
  // Un délai posé ailleurs reste proposé, même s'il n'est pas dans la liste.
  const delays = [...new Set<number>([...TICKET_FOLLOW_UP_DELAY.choices, category.follow_up_delay])].sort((a, b) => a - b)
  return (
    <Section>
      <SwitchRow
        label={t("modules.tickets.followUp.enabled")}
        description={t("modules.tickets.followUp.enabledDescription")}
        value={category.follow_up_enabled}
        onChange={(follow_up_enabled) => patch({ follow_up_enabled })}
      />
      {category.follow_up_enabled && (
        <>
          {category.claim_enabled && (
            <SelectRow
              label={t("modules.tickets.followUp.start")}
              description={t(`modules.tickets.followUp.${category.follow_up_on_claim ? "startClaimHint" : "startOpeningHint"}`)}
              value={category.follow_up_on_claim ? "claim" : "opening"}
              onChange={(v) => patch({ follow_up_on_claim: v === "claim" })}
              options={[
                { value: "opening", label: t("modules.tickets.followUp.startOpening") },
                { value: "claim", label: t("modules.tickets.followUp.startClaim") },
              ]}
              error={err("follow_up_on_claim")}
            />
          )}
          <SelectRow
            label={t("modules.tickets.followUp.delay")}
            value={String(category.follow_up_delay)}
            onChange={(v) => patch({ follow_up_delay: Number(v) })}
            options={delays.map((m) => ({ value: String(m), label: delayLabel(t, m) }))}
            error={err("follow_up_delay")}
          />
          <NumberRow
            label={t("modules.tickets.followUp.attempts")}
            description={t("modules.tickets.followUp.attemptsDescription")}
            value={category.follow_up_attempts}
            onChange={(follow_up_attempts) => patch({ follow_up_attempts })}
            min={min}
            max={max}
            error={err("follow_up_attempts")}
          />
        </>
      )}
    </Section>
  )
}

/**
 * Trois états pour les boutons, à ne pas confondre : `null` (choix de Moddy),
 * `[]` (aucun bouton) et une liste.
 */
export function CategoryHandling(props: CategoryProps) {
  const { t } = useTranslation()
  const { category } = props
  const { err, patch } = useCategory(props)
  const { buttons } = category
  return (
    <>
      <Section>
        <SwitchRow
          label={t("modules.tickets.category.claimEnabled")}
          description={t("modules.tickets.category.claimEnabledDescription")}
          value={category.claim_enabled}
          onChange={(claim_enabled) => patch({ claim_enabled })}
        />
        {category.claim_enabled && (
          <SwitchRow
            label={t("modules.tickets.category.claimLock")}
            description={t("modules.tickets.category.claimLockDescription")}
            value={category.claim_lock}
            onChange={(claim_lock) => patch({ claim_lock })}
          />
        )}
      </Section>
      <Section title={t("modules.tickets.category.buttonsTitle")}>
        <ChoiceRow
          label={t("modules.tickets.category.customizeButtons")}
          value={buttons === null ? "default" : "custom"}
          onChange={(v) => patch({ buttons: v === "custom" ? [...TICKET_DEFAULT_BUTTONS] : null })}
          options={[
            { value: "default", label: t("modules.tickets.byDefault") },
            { value: "custom", label: t("modules.tickets.customized") },
          ]}
          error={
            err("buttons") ??
            (buttons?.length === 0 ? t("modules.tickets.category.noButtonsWarning") : undefined)
          }
        />
        {buttons !== null &&
          TICKET_BUTTONS.map((b) => (
            <CheckRow
              key={b}
              label={t(`modules.tickets.buttons.${b}.label`)}
              value={buttons.includes(b)}
              onChange={(on) => patch({ buttons: on ? [...buttons, b] : buttons.filter((x) => x !== b) })}
            />
          ))}
      </Section>
    </>
  )
}
