import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { Action, EmptyState, Hierarchy, PrimaryAction, SettingsPage, type SettingsPageProps } from "@/components/kit"
import { TeamIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import {
  allGrades,
  canDrop,
  canDropLadder,
  exampleHierarchy,
  freeze,
  ladderFamily,
  moveGrade,
  moveLadder,
  newStaffId,
  placedByHand,
  placeGrade,
  putGrade,
  removeGrade,
  removePole,
  setGradeRole,
  setManager,
  setPole,
  settle,
  shiftGrade,
  shiftLadders,
  STAFF_LIMITS,
  tidy,
} from "@/lib/staff"
import { useMediaQuery } from "@/hooks/use-media-query"
import { getTeamMembers } from "@/services/team"
import { roleColorToHex } from "@/types/api"
import type { StaffConfig, StaffPole, TeamMember } from "@/types/staff"

const E = "modules.staff.hierarchy"
const POLE_COLORS = [0x22a566, 0x2f74e6, 0xd9553b, 0x8a56d8, 0xc98a0e]

const hex = (color: number) => `#${color.toString(16).padStart(6, "0")}`
const poleHex = (pole: StaffPole, index: number) => hex(pole.color ?? POLE_COLORS[index % POLE_COLORS.length])

interface Props {
  config: StaffConfig
  onChange: (next: StaffConfig) => void
  form: SettingsPageProps["form"]
  notice: SettingsPageProps["notice"]
  back: SettingsPageProps["back"]
}

export function HierarchyView({ config, onChange, form, notice, back }: Props) {
  const { t } = useTranslation()
  // Au doigt, tout passe par le menu « … » : rien à glisser.
  const touch = useMediaQuery("(pointer: coarse)")
  const { roles, selectedGuildId } = useGuildContext()
  const guildId = selectedGuildId as string
  const [past, setPast] = useState<StaffConfig[]>([])
  const [future, setFuture] = useState<StaffConfig[]>([])
  // Carte vide, commencée à la main.
  const [started, setStarted] = useState(false)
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
  const used = new Set(allGrades(config).map((g) => g.role_id))
  const free = roles.filter((r) => String(r.id) !== guildId && !r.managed && !used.has(String(r.id)))
  const count = (gradeIds: Set<string>) =>
    members ? members.filter((m) => m.posts.some((p) => gradeIds.has(p.grade_id))).length : undefined

  const ladders = config.ladders.map((l) => ({
    id: l.id,
    poleId: config.poles.some((p) => p.id === l.pole_id) ? l.pole_id : null,
    managerId: l.manager_grade_id,
    x: l.x,
    y: l.y,
    grades: l.grades.map((g) => {
      const r = role(g.role_id)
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

  // Tout changement passe par ici : la carte peut revenir en arrière.
  const apply = (next: StaffConfig) => {
    setPast((list) => [...list.slice(-49), config])
    setFuture([])
    onChange(settle(config, next))
  }
  const undo = () => {
    setFuture((list) => [...list, config])
    setPast((list) => list.slice(0, -1))
    onChange(past[past.length - 1])
  }
  const redo = () => {
    setPast((list) => [...list, config])
    setFuture((list) => list.slice(0, -1))
    onChange(future[future.length - 1])
  }
  const addPole = (gradeId: string | null) => {
    const pole = { id: newStaffId("pl"), name: t(`${E}.newPole`), color: POLE_COLORS[config.poles.length % POLE_COLORS.length] }
    const next = { ...config, poles: [...config.poles, pole] }
    apply(gradeId ? setPole(next, gradeId, pole.id) : next)
    return pole.id
  }

  const empty = config.ladders.length === 0 && config.poles.length === 0

  return (
    <SettingsPage
      title={t(`${E}.title`)}
      description={empty && !started ? undefined : t(touch ? `${E}.hintTouch` : `${E}.hint`)}
      back={back}
      form={form}
      notice={notice}
      width="wide"
    >
      {empty && !started ? (
        <EmptyState
          icon={TeamIcon}
          title={t(`${E}.emptyTitle`)}
          description={t(`${E}.emptyDescription`)}
          action={
            <>
              <PrimaryAction label={t(`${E}.example`)} onClick={() => apply(exampleHierarchy(config, roles, guildId, t(`${E}.examplePole`)))} />
              <Action label={t(`${E}.blank`)} onClick={() => setStarted(true)} />
            </>
          }
        />
      ) : (
        <Hierarchy
          poles={poles}
          ladders={ladders}
          roles={free}
          labels={{
            canvas: t(`${E}.title`),
            members: t(`${E}.membersTitle`),
            noMembers: t(`${E}.none`),
            emptyPole: t(`${E}.emptyPole`),
            away: t(`${E}.drop.away`),
            move: t(`${E}.move`),
            grip: t(`${E}.grip`),
            addHere: t(`${E}.addHere`),
            managedBy: t(`${E}.managedBy`),
            nobody: t(`${E}.nobody`),
            up: t(`${E}.up`),
            down: t(`${E}.down`),
            detach: t(`${E}.detach`),
            color: t(`${E}.color`),
            rename: t(`${E}.rename`),
            tidy: t(`${E}.tidy`),
            drop: {
              child: (name) => t(`${E}.drop.child`, { name }),
              above: (name) => t(`${E}.drop.above`, { name }),
              below: (name) => t(`${E}.drop.below`, { name }),
            },
            dropPole: (name) => t(`${E}.drop.pole`, { name }),
            add: { child: t(`${E}.addChild`), above: t(`${E}.addAbove`), below: t(`${E}.addBelow`) },
            addGrade: t(`${E}.grade`),
            addPole: t(`${E}.pole`),
            full: allGrades(config).length >= STAFF_LIMITS.grades ? t(`${E}.gradesFull`) : undefined,
            changeRole: t(`${E}.role`),
            pole: t(`${E}.pole`),
            noPole: t(`${E}.noPole`),
            newPole: t(`${E}.newPole`),
            renamePole: (name) => t(`${E}.renamePole`, { name }),
            remove: t(`${E}.remove`),
            removePole: t(`${E}.removePole`),
            undo: t(`${E}.undo`),
            redo: t(`${E}.redo`),
            zoomIn: t(`${E}.zoomIn`),
            zoomOut: t(`${E}.zoomOut`),
            fit: t(`${E}.fit`),
          }}
          canDrop={(a, b) => canDrop(config, a, b)}
          onDrop={(a, b, mode) => apply(moveGrade(config, a, b, mode))}
          canDropCard={(ladder, target) => canDropLadder(config, ladder, target)}
          onDropCard={(ladder, target, mode) => apply(moveLadder(config, ladder, target, mode))}
          onDropAway={(a, point) => apply(putGrade(setManager(freeze(config), a, null), a, point))}
          family={(ladder) => ladderFamily(config, ladder)}
          onMoveCards={(ids, dx, dy, pole) => {
            const next = shiftLadders(config, ids, dx, dy)
            const head = next.ladders.find((l) => l.id === ids[0])
            apply(pole && head ? setPole(next, head.grades[0].id, pole) : next)
          }}
          onManager={(id, manager) => {
            const ladder = config.ladders.find((l) => l.grades.some((g) => g.id === id))
            if (!ladder) return
            if (manager) apply(moveLadder(config, ladder.id, manager, "child"))
            else apply({ ...config, ladders: config.ladders.map((l) => (l === ladder ? { ...l, manager_grade_id: null } : l)) })
          }}
          onShift={(id, step) => apply(shiftGrade(config, id, step))}
          onTidy={placedByHand(config) ? () => apply(tidy(config)) : undefined}
          colors={POLE_COLORS.map(hex)}
          onAdd={(roleId, place, point) => {
            const added = placeGrade(point ? freeze(config) : config, roleId, place)
            apply(point ? putGrade(added.config, added.gradeId, point) : added.config)
            return added.gradeId
          }}
          onChangeRole={(id, roleId) => apply(setGradeRole(config, id, roleId))}
          onRemove={(id) => apply(removeGrade(config, id))}
          onSetPole={(id, pole) => apply(setPole(config, id, pole))}
          onAddPole={config.poles.length < STAFF_LIMITS.poles ? addPole : undefined}
          onPole={(id, { name, color }) =>
            apply({
              ...config,
              poles: config.poles.map((p) => (p.id === id ? { ...p, name: name ?? p.name, color: color ? parseInt(color.slice(1), 16) : p.color } : p)),
            })
          }
          onRemovePole={(id) => apply(removePole(config, id))}
          members={(id) => members?.filter((m) => m.posts.some((p) => p.grade_id === id)).map((m) => m.name)}
          onUndo={past.length ? undo : undefined}
          onRedo={future.length ? redo : undefined}
        />
      )}
    </SettingsPage>
  )
}
