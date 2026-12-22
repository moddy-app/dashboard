import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Action,
  ActionRow,
  ChannelRow,
  ChecksRow,
  ChoiceRow,
  DiscordMessageRow,
  EmptyState,
  ItemRow,
  Modal,
  ModalFields,
  NumberRow,
  RolesRow,
  Section,
  SettingsPage,
  SwitchRow,
  TextRow,
  type SettingsPageProps,
} from "@/components/kit"
import { AddIcon, LevelsIcon } from "@/components/kit/icons"
import { RewardCardPreview } from "@/components/rewards/card-preview"
import { CardFields, ExclusionFields, SourcesSection } from "@/components/rewards/shared-views"
import type { CardImageControl } from "@/components/rewards/use-reward-config"
import { useGuildContext } from "@/contexts/GuildContext"
import i18n from "@/i18n"
import { useAssignableRole } from "@/hooks/useAssignableRole"
import { intToHex } from "@/lib/color"
import { RK, formatNumber, nextLevelXp, sortLevels, validateLevel, xpAfterDecay, type RewardErrors } from "@/lib/rewards"
import type { AnnounceMode, Level, LevelsCatalog, LevelsConfig } from "@/types/rewards"

const K = "modules.levels"

export interface LevelsViewProps {
  guildId: string
  catalog: LevelsCatalog
  config: LevelsConfig
  patch: (changes: Partial<LevelsConfig>) => void
  errors: RewardErrors
  image: CardImageControl
  /** Retour, barre d'enregistrement et refus du serveur. */
  page: Pick<SettingsPageProps, "back" | "form" | "notice">
}

export function SourcesView({ catalog, config, patch, page }: LevelsViewProps) {
  const { t } = useTranslation()
  return (
    <SettingsPage title={t(`${K}.views.sources`)} {...page}>
      <SourcesSection sources={catalog.sources} config={config} patch={patch} />
    </SettingsPage>
  )
}

/* ---------------------------------------------------------------- niveaux */

export function LevelListView({ catalog, config, patch, page }: LevelsViewProps) {
  const { t } = useTranslation()
  const { roles } = useGuildContext()
  /** Niveau ouvert, `"new"` pour un ajout. */
  const [open, setOpen] = useState<Level | "new" | null>(null)
  const levels = sortLevels(config.levels)
  const setLevels = (next: Level[]) => {
    patch({ levels: sortLevels(next) })
    setOpen(null)
  }
  const add = <Action label={t(`${K}.addLevel`)} icon={AddIcon} onClick={() => setOpen("new")} disabled={levels.length >= catalog.limits.levels} />

  return (
    <SettingsPage title={t(`${K}.views.levels`)} {...page}>
      <Section title={levels.length > 0 ? t(`${K}.levelsCount`, { count: levels.length }) : undefined} action={levels.length > 0 && add}>
        {levels.length === 0 ? (
          <EmptyState
            icon={LevelsIcon}
            title={t(`${K}.emptyTitle`)}
            description={t(`${K}.emptyDescription`, { count: catalog.example_levels.length })}
            action={
              <>
                <Action
                  label={t(`${K}.useExample`)}
                  onClick={() => setLevels(catalog.example_levels.map((xp) => ({ xp, name: null, role_ids: [] })))}
                />
                {add}
              </>
            }
          />
        ) : (
          levels.map((level, index) => (
            <ItemRow
              key={level.xp}
              title={level.name ? `${index + 1}. ${level.name}` : t(`${K}.levelNumber`, { level: index + 1 })}
              description={level.role_ids.map((id) => `@${roles.find((r) => r.id === id)?.name ?? t(`${RK}.deletedRole`)}`).join(", ") || undefined}
              tag={`${formatNumber(level.xp)} XP`}
              onOpen={() => setOpen(level)}
            />
          ))
        )}
      </Section>
      {levels.length > 0 && (
        <Section title={t(`${K}.rolesTitle`)}>
          <SwitchRow
            label={t(`${K}.stack`)}
            description={config.rewards_stack ? undefined : t(`${K}.stackOff`)}
            value={config.rewards_stack}
            onChange={(rewards_stack) => patch({ rewards_stack })}
          />
          <SwitchRow
            label={t(`${K}.drop`)}
            description={t(`${K}.dropHint`)}
            value={config.rewards_removed_on_drop}
            onChange={(rewards_removed_on_drop) => patch({ rewards_removed_on_drop })}
          />
        </Section>
      )}
      {open && (
        <LevelModal
          level={open === "new" ? null : open}
          others={open === "new" ? levels : levels.filter((l) => l !== open)}
          limits={catalog.limits}
          onSubmit={(level) => setLevels([...(open === "new" ? levels : levels.filter((l) => l !== open)), level])}
          onRemove={() => setLevels(levels.filter((l) => l !== open))}
          onClose={() => setOpen(null)}
        />
      )}
    </SettingsPage>
  )
}

interface LevelModalProps {
  /** `null` = nouveau niveau. */
  level: Level | null
  others: Level[]
  limits: LevelsCatalog["limits"]
  onSubmit: (level: Level) => void
  onRemove: () => void
  onClose: () => void
}

function LevelModal({ level, others, limits, onSubmit, onRemove, onClose }: LevelModalProps) {
  const { t } = useTranslation()
  const { roles, disabledReason } = useAssignableRole()
  const [draft, setDraft] = useState<Level>(level ?? { xp: nextLevelXp(others, limits.xp), name: null, role_ids: [] })
  const [errors, setErrors] = useState<RewardErrors>({})
  const change = (changes: Partial<Level>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    setErrors({})
  }
  const submit = () => {
    const found = validateLevel(draft, others, limits)
    setErrors(found)
    if (Object.keys(found).length === 0) onSubmit({ ...draft, name: draft.name?.trim() || null })
  }
  return (
    <Modal
      title={t(level ? `${K}.editLevel` : `${K}.addLevel`)}
      onClose={onClose}
      submit={{ label: t(level ? `${RK}.apply` : `${RK}.add`), onClick: submit }}
    >
      <ModalFields>
        <NumberRow
          label={t(`${K}.xp`)}
          description={t(`${K}.xpHint`)}
          error={errors.xp}
          value={draft.xp}
          onChange={(xp) => change({ xp })}
          min={1}
          max={limits.xp}
          unit="XP"
        />
        <TextRow
          label={t(`${K}.levelName`)}
          value={draft.name ?? ""}
          onChange={(name) => change({ name })}
          placeholder={t(`${RK}.optional`)}
          maxLength={limits.level_name}
        />
        <RolesRow
          label={t(`${K}.levelRoles`)}
          value={draft.role_ids}
          onChange={(role_ids) => change({ role_ids })}
          roles={roles}
          disabledReason={disabledReason}
          max={limits.level_roles}
          placeholder={t(`${RK}.noRole`)}
        />
      </ModalFields>
      {level && (
        <ModalFields>
          <ActionRow label={t(`${K}.removeLevel`)}>
            <Action label={t(`${RK}.remove`)} onClick={onRemove} />
          </ActionRow>
        </ModalFields>
      )}
    </Modal>
  )
}

/* -------------------------------------------------------- multiplicateurs */

export function MultipliersView({ catalog, config, patch, errors, page }: LevelsViewProps) {
  const { t } = useTranslation()
  const { roles } = useGuildContext()
  const { multipliers } = config
  const { limits } = catalog
  return (
    <SettingsPage title={t(`${K}.views.multipliers`)} description={t(`${K}.multipliersHint`)} {...page}>
      <Section>
        <RolesRow
          label={t(`${K}.multiplierRoles`)}
          value={multipliers.map((m) => m.role_id)}
          onChange={(ids) =>
            patch({ multipliers: ids.map((id) => multipliers.find((m) => m.role_id === id) ?? { role_id: id, multiplier: 1.5 }) })
          }
          includeManaged
          max={limits.multipliers}
          placeholder={t(`${RK}.noRole`)}
        />
      </Section>
      {multipliers.length > 0 && (
        <Section title={t(`${K}.multiplierValues`)}>
          {multipliers.map((m) => (
            <NumberRow
              key={m.role_id}
              label={`@${roles.find((r) => r.id === m.role_id)?.name ?? t(`${RK}.deletedRole`)}`}
              error={errors[`multipliers.${m.role_id}`]}
              value={m.multiplier}
              onChange={(multiplier) =>
                patch({ multipliers: multipliers.map((o) => (o.role_id === m.role_id ? { ...o, multiplier } : o)) })
              }
              min={limits.multiplier_min}
              max={limits.multiplier_max}
              unit="×"
              decimal
            />
          ))}
        </Section>
      )}
    </SettingsPage>
  )
}

/* --------------------------------------------------------------- annonces */

export function AnnounceView({ guildId, catalog, config, patch, errors, page }: LevelsViewProps) {
  const { t } = useTranslation()
  const { announce } = config
  const writes = announce.some((mode) => mode !== "reaction")
  const hasNames = config.levels.some((l) => l.name)
  return (
    <SettingsPage title={t(`${K}.views.announce`)} {...page}>
      <Section title={t(`${K}.announceWhere`)}>
        <ChecksRow
          label={t(`${K}.announceWhere`)}
          options={catalog.announce_modes.map((value) => ({ value, label: t(`${K}.announce.${value}`) }))}
          value={announce}
          onChange={(next) => patch({ announce: catalog.announce_modes.filter((m: AnnounceMode) => next.includes(m)) })}
        />
        {announce.includes("channel") && (
          <ChannelRow
            label={t(`${K}.announceChannel`)}
            error={errors["announce.channel"]}
            value={config.announce_channel_id}
            onChange={(announce_channel_id) => patch({ announce_channel_id })}
            placeholder={t("modules.selectChannel")}
          />
        )}
      </Section>
      {writes && (
        <Section title={t(`${K}.message`)}>
          <DiscordMessageRow
            label={t(`${K}.messageText`)}
            description={t(`${K}.messageHint`)}
            value={config.announce_message ?? ""}
            // Vidé : le texte de Moddy, traduit dans la langue du serveur.
            onChange={(text) => patch({ announce_message: text.trim() ? text : null })}
            placeholder={t(hasNames ? `${K}.defaultMessageNamed` : `${K}.defaultMessage`)}
            maxLength={catalog.limits.message}
            variables={catalog.placeholders}
            guildId={guildId}
          />
          <SwitchRow
            label={t(`${K}.announceCard`)}
            value={config.announce_card}
            onChange={(announce_card) => patch({ announce_card })}
          />
        </Section>
      )}
    </SettingsPage>
  )
}

/* ------------------------------------------------------------------ carte */

const AUTO_ACCENT = "#5865F2"

export function CardView({ catalog, config, patch, image, page }: LevelsViewProps) {
  const { t } = useTranslation()
  // Un membre d'exemple : aux deux tiers du chemin vers le troisième niveau.
  const levels = sortLevels(config.levels)
  const at = Math.min(2, levels.length)
  const from = levels[at - 1]?.xp ?? 0
  const to = levels[at]?.xp ?? null
  const gained = to === null ? 0 : Math.round((to - from) * 0.68)
  const show = config.card_show
  return (
    <SettingsPage title={t(`${K}.views.card`)} {...page}>
      <RewardCardPreview
        {...config}
        accent={config.card_color === null ? AUTO_ACCENT : intToHex(config.card_color)}
        image={image.url}
        title={levels[at - 1]?.name ?? undefined}
        showUsername={show.includes("username")}
        progress={to === null ? 1 : 0.68}
        badge={t(`${RK}.card.percent`, { value: to === null ? 100 : 68 })}
        stats={[
          { label: t(`${RK}.card.level`), value: String(at) },
          ...(show.includes("rank") ? [{ label: t(`${RK}.card.rank`), value: "#4" }] : []),
          ...(show.includes("total_xp") ? [{ label: t(`${RK}.card.total`), value: formatNumber(from + gained) }] : []),
        ]}
        footer={
          to === null
            ? t(levels.length === 0 ? `${RK}.card.none` : `${RK}.card.max`)
            : t(`${RK}.card.next`, { current: formatNumber(gained), needed: formatNumber(to - from), next: at + 1 })
        }
      />
      <CardFields
        card={catalog.card}
        config={config}
        patch={patch}
        image={image}
        autoColor={AUTO_ACCENT}
        parts={{ options: catalog.card.parts, value: show, onChange: (card_show) => patch({ card_show }) }}
      />
    </SettingsPage>
  )
}

/* ------------------------------------------------- exclusions, inactivité */

export function ExclusionsView({ catalog, config, patch, page }: LevelsViewProps) {
  const { t } = useTranslation()
  return (
    <SettingsPage title={t(`${RK}.exclusions`)} {...page}>
      <ExclusionFields catalog={catalog} config={config} patch={patch} />
    </SettingsPage>
  )
}

/** « Un membre à 10 000 XP passe à 9 650 XP en une semaine. » */
function decayExample(config: LevelsConfig): string | undefined {
  if (!config.decay_enabled || !(config.decay_amount >= 1) || !(config.decay_floor_level >= 0)) return undefined
  // Au moins le double du plancher, pour que la perte se voie.
  const floor = sortLevels(config.levels)[Math.min(config.decay_floor_level, config.levels.length) - 1]?.xp ?? 0
  const from = Math.max(10_000, floor * 2)
  return i18n.t(`${K}.decayExample`, { from: formatNumber(from), to: formatNumber(xpAfterDecay(from, 7, config)) })
}

export function ActivityView({ catalog, config, patch, errors, page }: LevelsViewProps) {
  const { t } = useTranslation()
  const percent = config.decay_unit === "percent"
  return (
    <SettingsPage title={t(`${K}.views.activity`)} {...page}>
      <Section>
        <SwitchRow
          label={t(`${K}.resetOnLeave`)}
          description={t(config.reset_on_leave ? `${K}.resetOnLeaveOn` : `${K}.resetOnLeaveOff`)}
          value={config.reset_on_leave}
          onChange={(reset_on_leave) => patch({ reset_on_leave })}
        />
      </Section>
      <Section title={t(`${K}.decayTitle`)} description={decayExample(config)}>
        <SwitchRow
          label={t(`${K}.decay`)}
          description={t(`${K}.decayHint`)}
          value={config.decay_enabled}
          onChange={(decay_enabled) => patch({ decay_enabled })}
        />
        {config.decay_enabled && (
          <>
            <NumberRow
              label={t(`${K}.decayAfter`)}
              error={errors["activity.days"]}
              value={config.decay_after_days}
              onChange={(decay_after_days) => patch({ decay_after_days })}
              min={1}
              max={catalog.limits.decay_days}
              unit={t(`${RK}.units.days`)}
            />
            <ChoiceRow
              label={t(`${K}.decayUnit`)}
              value={config.decay_unit}
              // Un montant en points n'a pas de sens en pourcentage.
              onChange={(decay_unit) => patch({ decay_unit, decay_amount: decay_unit === "percent" ? 5 : 50 })}
              options={catalog.decay_units.map((value) => ({ value, label: t(`${K}.decayUnits.${value}`) }))}
            />
            <NumberRow
              label={t(`${K}.decayAmount`)}
              error={errors["activity.amount"]}
              value={config.decay_amount}
              onChange={(decay_amount) => patch({ decay_amount })}
              min={1}
              max={percent ? 100 : catalog.limits.decay_xp}
              unit={percent ? "%" : "XP"}
            />
            <NumberRow
              label={t(`${K}.decayFloor`)}
              description={t(`${K}.decayFloorHint`)}
              error={errors["activity.floor"]}
              value={config.decay_floor_level}
              onChange={(decay_floor_level) => patch({ decay_floor_level })}
              min={0}
              max={catalog.limits.levels}
            />
          </>
        )}
      </Section>
    </SettingsPage>
  )
}
