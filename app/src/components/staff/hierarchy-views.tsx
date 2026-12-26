import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Action,
  ColorRow,
  DangerRow,
  EmptyState,
  Hierarchy,
  InfoRow,
  Modal,
  ModalFields,
  ModalOption,
  Notice,
  PrimaryAction,
  RoleRow,
  SelectRow,
  SettingsPage,
  TextRow,
  type HierarchyMenuItem,
  type SettingsPageProps,
} from "@/components/kit"
import { AddIcon, ArrowDownIcon, ArrowUpIcon, ManagerIcon, PaletteSwatchIcon, TeamIcon, TrashIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import {
  addGrade,
  allGrades,
  canDrop,
  exampleHierarchy,
  findGrade,
  gradesUnder,
  moveGrade,
  newStaffId,
  removeGrade,
  removePole,
  setManager,
  setPole,
  shiftGrade,
  STAFF_LIMITS,
} from "@/lib/staff"
import { useMediaQuery } from "@/hooks/use-media-query"
import { getTeamMembers } from "@/services/team"
import { roleColorToHex, type Role } from "@/types/api"
import type { StaffConfig, StaffPole, TeamMember } from "@/types/staff"

const E = "modules.staff.hierarchy"
const POLE_COLORS = [0x22a566, 0x2f74e6, 0xd9553b, 0x8a56d8, 0xc98a0e]

const poleHex = (pole: StaffPole, index: number) =>
  `#${(pole.color ?? POLE_COLORS[index % POLE_COLORS.length]).toString(16).padStart(6, "0")}`

interface Props {
  config: StaffConfig
  onChange: (next: StaffConfig) => void
  form: SettingsPageProps["form"]
  notice: SettingsPageProps["notice"]
  back: SettingsPageProps["back"]
}

type Open = { kind: "add" } | { kind: "grade" } | { kind: "newGrade" } | { kind: "pole"; id: string | null } | { kind: "fiche"; id: string } | null

export function HierarchyView({ config, onChange, form, notice, back }: Props) {
  const { t } = useTranslation()
  // Au doigt, tout passe par le menu « … » : rien à glisser.
  const touch = useMediaQuery("(pointer: coarse)")
  const { roles, selectedGuildId } = useGuildContext()
  const guildId = selectedGuildId as string
  const [open, setOpen] = useState<Open>(null)
  const [members, setMembers] = useState<TeamMember[] | null>(null)

  useEffect(() => {
    let active = true
    // Les effectifs sont un plus : sans eux, l'organigramme reste entier.
    getTeamMembers(guildId).then((m) => active && setMembers(m), () => {})
    return () => {
      active = false
    }
  }, [guildId])

  const role = (id: string) => roles.find((r) => String(r.id) === id)
  const botTop = roles.find((r) => String(r.tags?.bot_id ?? "") === import.meta.env.VITE_DISCORD_CLIENT_ID)?.position
  const nameOf = (gradeId: string) => {
    const found = findGrade(config, gradeId)
    return found ? (role(found.grade.role_id)?.name ?? t(`${E}.missingRole`)) : ""
  }
  const count = (gradeIds: Set<string>) =>
    members ? members.filter((m) => m.posts.some((p) => gradeIds.has(p.grade_id))).length : undefined

  const ladders = config.ladders.map((l) => ({
    id: l.id,
    poleId: config.poles.some((p) => p.id === l.pole_id) ? l.pole_id : null,
    managerId: l.manager_grade_id,
    grades: l.grades.map((g) => {
      const r: Role | undefined = role(g.role_id)
      return {
        id: g.id,
        name: r?.name ?? t(`${E}.missingRole`),
        color: roleColorToHex(r?.color ?? 0),
        count: count(new Set([g.id])),
        warning: !r ? t(`${E}.pickAgain`) : botTop !== undefined && r.position >= botTop ? t(`${E}.tooHigh`) : undefined,
      }
    }),
  }))

  const poles = config.poles.map((p, i) => {
    const total = count(new Set(config.ladders.filter((l) => l.pole_id === p.id).flatMap((l) => l.grades.map((g) => g.id))))
    return { id: p.id, name: p.name, color: poleHex(p, i), note: total === undefined ? undefined : t(`${E}.members`, { count: total }) }
  })

  const menu = (gradeId: string): HierarchyMenuItem[] => {
    const found = findGrade(config, gradeId)
    if (!found) return []
    const { ladder, index } = found
    return [
      { label: t(`${E}.open`), icon: TeamIcon, onSelect: () => setOpen({ kind: "fiche", id: gradeId }) },
      {
        label: t(`${E}.changeManager`),
        icon: ManagerIcon,
        items: [
          { label: t(`${E}.nobody`), onSelect: () => onChange(setManager(config, gradeId, null)), disabled: !ladder.manager_grade_id && ladder.grades.length === 1 },
          ...allGrades(config)
            .filter((g) => canDrop(config, gradeId, g.id))
            .map((g) => ({ label: nameOf(g.id), onSelect: () => onChange(setManager(config, gradeId, g.id)) })),
        ],
      },
      { label: t(`${E}.up`), icon: ArrowUpIcon, disabled: index === 0, onSelect: () => onChange(shiftGrade(config, gradeId, -1)) },
      { label: t(`${E}.down`), icon: ArrowDownIcon, disabled: index === ladder.grades.length - 1, onSelect: () => onChange(shiftGrade(config, gradeId, 1)) },
      {
        label: t(`${E}.changePole`),
        icon: PaletteSwatchIcon,
        disabled: config.poles.length === 0,
        items: [
          { label: t(`${E}.noPole`), onSelect: () => onChange(setPole(config, gradeId, null)), disabled: !ladder.pole_id },
          ...config.poles.map((p) => ({ label: p.name, onSelect: () => onChange(setPole(config, gradeId, p.id)), disabled: ladder.pole_id === p.id })),
        ],
      },
      { label: t(`${E}.remove`), icon: TrashIcon, destructive: true, onSelect: () => onChange(removeGrade(config, gradeId)) },
    ]
  }

  const empty = config.ladders.length === 0 && config.poles.length === 0
  const full = allGrades(config).length >= STAFF_LIMITS.grades

  return (
    <SettingsPage
      title={t(`${E}.title`)}
      description={empty ? undefined : t(touch ? `${E}.hintTouch` : `${E}.hint`)}
      back={back}
      form={form}
      notice={notice}
      primary={empty ? undefined : { label: t(`${E}.add`), icon: AddIcon, onClick: () => setOpen({ kind: "add" }) }}
      width="wide"
    >
      {empty ? (
        <EmptyState
          icon={TeamIcon}
          title={t(`${E}.emptyTitle`)}
          description={t(`${E}.emptyDescription`)}
          action={
            <>
              <PrimaryAction label={t(`${E}.example`)} onClick={() => onChange(exampleHierarchy(config, roles, guildId, t(`${E}.examplePole`)))} />
              <Action label={t(`${E}.addGrade`)} icon={AddIcon} onClick={() => setOpen({ kind: "newGrade" })} />
            </>
          }
        />
      ) : (
        <Hierarchy
          poles={poles}
          ladders={ladders}
          labels={{
            menu: (name) => t(`${E}.menu`, { name }),
            members: t(`${E}.membersTitle`),
            editPole: (name) => t(`${E}.editPoleNamed`, { name }),
            emptyPole: t(`${E}.emptyPole`),
            nowhere: t(`${E}.drop.nowhere`),
            drop: {
              child: (name) => t(`${E}.drop.child`, { name }),
              above: (name) => t(`${E}.drop.above`, { name }),
              below: (name) => t(`${E}.drop.below`, { name }),
            },
            dropPole: (name) => t(`${E}.drop.pole`, { name }),
          }}
          canDrop={(a, b) => canDrop(config, a, b)}
          onDrop={(a, b, mode) => onChange(moveGrade(config, a, b, mode))}
          onDropPole={(a, pole) => onChange(setPole(config, a, pole))}
          onOpen={(id) => setOpen({ kind: "fiche", id })}
          onEditPole={(id) => setOpen({ kind: "pole", id })}
          menu={menu}
        />
      )}

      {open?.kind === "add" && (
        <Modal title={t(`${E}.add`)} onClose={() => setOpen(null)}>
          <ModalFields>
            <ModalOption
              icon={TeamIcon}
              label={t(`${E}.addGrade`)}
              description={full ? t(`${E}.gradesFull`) : t(`${E}.addGradeHint`)}
              disabled={full}
              onClick={() => setOpen({ kind: "newGrade" })}
            />
            <ModalOption
              icon={PaletteSwatchIcon}
              label={t(`${E}.addPole`)}
              description={t(`${E}.addPoleHint`)}
              disabled={config.poles.length >= STAFF_LIMITS.poles}
              onClick={() => setOpen({ kind: "pole", id: null })}
            />
          </ModalFields>
        </Modal>
      )}
      {open?.kind === "newGrade" && (
        <GradeModal config={config} nameOf={nameOf} onClose={() => setOpen(null)} onSubmit={(next) => { onChange(next); setOpen(null) }} />
      )}
      {open?.kind === "pole" && (
        <PoleModal config={config} poleId={open.id} onClose={() => setOpen(null)} onSubmit={(next) => { onChange(next); setOpen(null) }} />
      )}
      {open?.kind === "fiche" && findGrade(config, open.id) && (
        <Fiche config={config} gradeId={open.id} nameOf={nameOf} members={members} onClose={() => setOpen(null)} />
      )}
    </SettingsPage>
  )
}

function GradeModal({ config, nameOf, onClose, onSubmit }: { config: StaffConfig; nameOf: (id: string) => string; onClose: () => void; onSubmit: (next: StaffConfig) => void }) {
  const { t } = useTranslation()
  const [roleId, setRoleId] = useState<string | null>(null)
  const [after, setAfter] = useState("")
  const [manager, setManagerId] = useState("")
  const [pole, setPoleId] = useState("")
  const [tried, setTried] = useState(false)
  const { roles, selectedGuildId } = useGuildContext()
  const used = new Set(allGrades(config).map((g) => g.role_id))
  const free = roles.filter((r) => String(r.id) !== selectedGuildId && !r.managed && !used.has(String(r.id)))
  const grades = allGrades(config).map((g) => ({ value: g.id, label: nameOf(g.id) }))

  const submit = () => {
    if (!roleId) return setTried(true)
    onSubmit(addGrade(config, roleId, after ? { after } : { managerId: manager || null, poleId: pole || null }))
  }

  return (
    <Modal title={t(`${E}.addGrade`)} onClose={onClose} submit={{ label: t(`${E}.add`), onClick: submit }}>
      <ModalFields>
        <RoleRow
          label={t(`${E}.role`)}
          value={roleId}
          onChange={setRoleId}
          roles={free}
          placeholder={t(`${E}.pickRole`)}
          error={tried && !roleId ? t(`${E}.pickRole`) : undefined}
        />
        {grades.length > 0 && (
          <SelectRow
            label={t(`${E}.after`)}
            description={t(`${E}.afterHint`)}
            value={after || "none"}
            onChange={(v) => setAfter(v === "none" ? "" : v)}
            options={[{ value: "none", label: t(`${E}.newBranch`) }, ...grades]}
          />
        )}
        {!after && grades.length > 0 && (
          <SelectRow
            label={t(`${E}.managedBy`)}
            value={manager || "none"}
            onChange={(v) => {
              setManagerId(v === "none" ? "" : v)
              setPoleId(findGrade(config, v)?.ladder.pole_id ?? pole)
            }}
            options={[{ value: "none", label: t(`${E}.nobody`) }, ...grades]}
          />
        )}
        {!after && config.poles.length > 0 && (
          <SelectRow
            label={t(`${E}.pole`)}
            value={pole || "none"}
            onChange={(v) => setPoleId(v === "none" ? "" : v)}
            options={[{ value: "none", label: t(`${E}.noPole`) }, ...config.poles.map((p) => ({ value: p.id, label: p.name }))]}
          />
        )}
      </ModalFields>
    </Modal>
  )
}

function PoleModal({ config, poleId, onClose, onSubmit }: { config: StaffConfig; poleId: string | null; onClose: () => void; onSubmit: (next: StaffConfig) => void }) {
  const { t } = useTranslation()
  const existing = config.poles.find((p) => p.id === poleId)
  const [name, setName] = useState(existing?.name ?? "")
  const [color, setColor] = useState(poleHex(existing ?? { id: "", name: "", color: null }, config.poles.length))
  const [tried, setTried] = useState(false)

  const submit = () => {
    if (!name.trim()) return setTried(true)
    const pole = { id: existing?.id ?? newStaffId("pl"), name: name.trim(), color: parseInt(color.slice(1), 16) }
    onSubmit({ ...config, poles: existing ? config.poles.map((p) => (p.id === pole.id ? pole : p)) : [...config.poles, pole] })
  }

  return (
    <Modal
      title={t(existing ? `${E}.editPole` : `${E}.addPole`)}
      onClose={onClose}
      submit={{ label: t(existing ? `${E}.validate` : `${E}.add`), onClick: submit }}
    >
      <ModalFields>
        <TextRow
          label={t(`${E}.poleName`)}
          value={name}
          onChange={setName}
          placeholder={t(`${E}.polePlaceholder`)}
          maxLength={STAFF_LIMITS.poleName}
          error={tried && !name.trim() ? t(`${E}.poleNameRequired`) : undefined}
        />
        <ColorRow label={t(`${E}.color`)} value={color} onChange={(hex) => hex && setColor(hex)} />
      </ModalFields>
      {existing && (
        <ModalFields>
          <DangerRow
            label={t(`${E}.removePole`)}
            action={t(`${E}.delete`)}
            confirm={{ title: t(`${E}.removePoleTitle`, { name: existing.name }), description: t(`${E}.removePoleDescription`) }}
            onConfirm={() => onSubmit(removePole(config, existing.id))}
          />
        </ModalFields>
      )}
    </Modal>
  )
}

/** Ce qu'un grade peut faire, et qui le tient. */
function Fiche({ config, gradeId, nameOf, members, onClose }: { config: StaffConfig; gradeId: string; nameOf: (id: string) => string; members: TeamMember[] | null; onClose: () => void }) {
  const { t } = useTranslation()
  const found = findGrade(config, gradeId)
  if (!found) return null
  const { ladder, index } = found
  const holders = members?.filter((m) => m.posts.some((p) => p.grade_id === gradeId))
  const names = (ids: string[]) => ids.map(nameOf).join(", ")
  const under = [...gradesUnder(config, gradeId)]
  const shown = holders?.slice(0, 8).map((m) => m.name)

  return (
    <Modal title={nameOf(gradeId)} onClose={onClose}>
      <ModalFields>
        {holders && (
          <InfoRow
            label={t(`${E}.membersTitle`)}
            value={holders.length === 0 ? t(`${E}.none`) : [...(shown ?? []), ...(holders.length > 8 ? [`+${holders.length - 8}`] : [])].join(", ")}
          />
        )}
        <InfoRow label={t(`${E}.managedBy`)} value={ladder.manager_grade_id ? nameOf(ladder.manager_grade_id) : t(`${E}.adminsOnly`)} />
        <InfoRow label={t(`${E}.promotedTo`)} value={index > 0 ? names(ladder.grades.slice(0, index).reverse().map((g) => g.id)) : t(`${E}.topGrade`)} />
        <InfoRow label={t(`${E}.demotedTo`)} value={index < ladder.grades.length - 1 ? names(ladder.grades.slice(index + 1).map((g) => g.id)) : t(`${E}.bottomGrade`)} />
        <InfoRow label={t(`${E}.manages`)} value={under.length ? names(under) : t(`${E}.none`)} />
      </ModalFields>
      {members === null && <Notice tone="info" title={t(`${E}.noMembers`)} />}
    </Modal>
  )
}
