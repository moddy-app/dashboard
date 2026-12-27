import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { PlusIcon } from "@/components/icons"
import { StaffIcon } from "@/components/kit/icons"
import {
  DangerRow,
  EmptyState,
  ItemRow,
  ListPage,
  Modal,
  ModalText,
  Section,
  SettingsPage,
  Status,
  SwitchRow,
} from "@/components/kit"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { getStaffTeam, getStaffTeamMember, removeStaffTeamMember, saveStaffTeamMember } from "@/services/staff"
import type { StaffTeam, StaffTeamMember } from "@/types/api"

const COMMON = "common"
const SNOWFLAKE = /^\d{17,20}$/

/** Rôles et permissions en cours de modification. */
interface Draft {
  roles: string[]
  permissions: Record<string, string[]>
}

const draftOf = (member: StaffTeamMember): Draft => ({
  roles: member.roles,
  permissions: member.permissions,
})

/** Les portées réglables : « commun » dès qu'un rôle donne des droits, puis ces rôles. */
function scopesOf(team: StaffTeam, roles: string[]): string[] {
  if (!roles.some((role) => !team.badge_only_roles.includes(role))) return []
  return [COMMON, ...roles.filter((role) => team.permissions[role])]
}

/** Deux brouillons identiques à l'ordre près. */
function fingerprint(team: StaffTeam, draft: Draft): string {
  return JSON.stringify([
    [...draft.roles].sort(),
    scopesOf(team, draft.roles).map((scope) => [...(draft.permissions[scope] ?? [])].sort()),
  ])
}

function toggle(list: string[], value: string, on: boolean): string[] {
  return on ? [...list, value] : list.filter((item) => item !== value)
}

/* ------------------------------------------------------------ une personne */

function MemberEditor({
  team,
  member,
  onBack,
  onChanged,
}: {
  team: StaffTeam
  member: StaffTeamMember
  onBack: () => void
  onChanged: (member: StaffTeamMember | null) => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<Draft>(() => draftOf(member))
  const [saving, setSaving] = useState(false)
  const isNew = member.roles.length === 0
  const name = member.name ?? member.user_id
  const roleName = (role: string) => t(`staff.team.roles.${role}`, { defaultValue: role })
  const dirty = fingerprint(team, draft) !== fingerprint(team, draftOf(member))

  // Retirer l'équipe retire tous les rôles : il faut pouvoir tous les retirer.
  const canRemove =
    !isNew && member.can_edit && member.roles.every((role) => team.assignable_roles.includes(role))

  const save = async () => {
    if (draft.roles.length === 0) {
      toast.error(t("staff.team.noRole"))
      return
    }
    logger.event("staff:team", "Save member", { userId: member.user_id, roles: draft.roles })
    setSaving(true)
    try {
      const permissions = Object.fromEntries(
        scopesOf(team, draft.roles).map((scope) => [scope, draft.permissions[scope] ?? []]),
      )
      const saved = await saveStaffTeamMember(member.user_id, { roles: draft.roles, permissions })
      setDraft(draftOf(saved))
      onChanged(saved)
      toast.success(t("staff.team.saved", { name }))
    } catch (e) {
      logger.error("staff:team", "Save failed", e)
      handleSaveError(e, { title: t("staff.team.saveError") })
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    logger.event("staff:team", "Remove member", { userId: member.user_id })
    try {
      await removeStaffTeamMember(member.user_id)
      toast.success(t("staff.team.removed", { name }))
      onChanged(null)
    } catch (e) {
      logger.error("staff:team", "Remove failed", e)
      handleSaveError(e, { title: t("staff.team.saveError") })
      throw e
    }
  }

  return (
    <SettingsPage
      title={name}
      image={{ src: member.avatar_url }}
      description={member.username ? `@${member.username} · ${member.user_id}` : member.user_id}
      back={{ label: t("staff.team.title"), onClick: onBack }}
      form={{ dirty, saving, onSave: save, onDiscard: () => setDraft(draftOf(member)) }}
      locked={member.can_edit ? null : { title: t("staff.team.locked"), description: t("staff.team.lockedHint") }}
    >
      <Section title={t("staff.team.rolesTitle")} description={t("staff.team.rolesHint")}>
        {team.roles.map((role) => {
          const reserved = !team.assignable_roles.includes(role)
          // L'équipe développeur a « Dev » d'office.
          const automatic = role === "Dev" && member.is_developer
          return (
            <SwitchRow
              key={role}
              label={roleName(role)}
              description={
                automatic
                  ? t("staff.team.automatic")
                  : reserved
                    ? t("staff.team.reserved")
                    : team.badge_only_roles.includes(role)
                      ? t("staff.team.badgeOnly")
                      : undefined
              }
              value={draft.roles.includes(role)}
              disabled={reserved || automatic || !member.can_edit}
              onChange={(on) =>
                setDraft((d) => ({
                  ...d,
                  roles: team.roles.filter((r) => toggle(d.roles, role, on).includes(r)),
                }))
              }
            />
          )
        })}
      </Section>

      {scopesOf(team, draft.roles).map((scope) => (
        <Section
          key={scope}
          title={
            scope === COMMON
              ? t("staff.team.commonPermissions")
              : t("staff.team.rolePermissions", { role: roleName(scope) })
          }
        >
          {(team.permissions[scope] ?? []).map((permission) => (
            <SwitchRow
              key={permission}
              label={t(`staff.team.permissions.${permission}`, { defaultValue: permission })}
              value={(draft.permissions[scope] ?? []).includes(permission)}
              disabled={!member.can_edit}
              onChange={(on) =>
                setDraft((d) => ({
                  ...d,
                  permissions: { ...d.permissions, [scope]: toggle(d.permissions[scope] ?? [], permission, on) },
                }))
              }
            />
          ))}
        </Section>
      ))}

      {canRemove && (
        <Section>
          <DangerRow
            label={t("staff.team.remove")}
            description={t("staff.team.removeHint")}
            action={t("staff.team.removeAction")}
            confirm={{
              title: t("staff.team.removeConfirm", { name }),
              description: t("staff.team.removeConfirmHint"),
            }}
            onConfirm={remove}
          />
        </Section>
      )}
    </SettingsPage>
  )
}

/* ------------------------------------------------------------------ liste */

export function TeamPanel() {
  const { t } = useTranslation()
  const [team, setTeam] = useState<StaffTeam | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<StaffTeamMember | null>(null)
  const [adding, setAdding] = useState(false)
  const [newId, setNewId] = useState("")
  const [searching, setSearching] = useState(false)

  const load = useCallback(async () => {
    try {
      setTeam(await getStaffTeam())
      setError(null)
    } catch (e) {
      logger.error("staff:team", "Load failed", e)
      setError(t("staff.team.loadError"))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load])

  const add = async () => {
    setSearching(true)
    try {
      setSelected(await getStaffTeamMember(newId.trim()))
      setAdding(false)
      setNewId("")
    } catch (e) {
      logger.error("staff:team", "Lookup failed", e)
      handleSaveError(e, { title: t("staff.team.lookupError") })
    } finally {
      setSearching(false)
    }
  }

  if (selected && team) {
    return (
      <MemberEditor
        // Une autre personne : un autre brouillon.
        key={selected.user_id}
        team={team}
        member={selected}
        onBack={() => setSelected(null)}
        onChanged={(member) => {
          setSelected(member)
          void load()
        }}
      />
    )
  }

  const roleName = (role: string) => t(`staff.team.roles.${role}`, { defaultValue: role })
  const members = team?.members ?? []

  return (
    <ListPage
      title={t("staff.team.title")}
      description={t("staff.team.description")}
      primary={team ? { label: t("staff.team.add"), icon: PlusIcon, onClick: () => setAdding(true) } : undefined}
      loading={!team && !error}
      error={error}
      onRetry={() => void load()}
    >
      {members.length === 0 ? (
        <EmptyState icon={StaffIcon} title={t("staff.team.empty")} />
      ) : (
        <Section>
          {members.map((member) => (
            <ItemRow
              key={member.user_id}
              icon={StaffIcon}
              image={member.avatar_url}
              title={member.name ?? member.user_id}
              description={member.roles.map(roleName).join(" · ")}
              tag={!member.can_edit && <Status label={t("staff.team.readOnly")} />}
              onOpen={() => setSelected(member)}
            />
          ))}
        </Section>
      )}

      {adding && (
        <Modal
          title={t("staff.team.add")}
          description={t("staff.team.addHint")}
          onClose={() => setAdding(false)}
          submit={{
            label: t("staff.team.continue"),
            onClick: () => void add(),
            pending: searching,
            disabled: !SNOWFLAKE.test(newId.trim()),
          }}
        >
          <ModalText
            label={t("staff.team.idLabel")}
            placeholder={t("staff.team.idPlaceholder")}
            value={newId}
            onChange={setNewId}
            maxLength={20}
            secondary
          />
        </Modal>
      )}
    </ListPage>
  )
}
