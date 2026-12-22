import { useTranslation } from "react-i18next"

import { ChannelsRow, ChoiceRow, Notice, RolesRow, Section, SelectRow, SettingsPage, SwitchRow } from "@/components/kit"
import type { AutomodViewProps } from "@/components/automod/use-automod-config"
import { useGuildContext } from "@/contexts/GuildContext"
import { PROFILE_FEATURE, SCAN_ALL_FEATURE, pickLocalized, sharedExemptions } from "@/lib/automod"
import { EXEMPT_MAX } from "@/services/automod"
import type { AutomodFeature, AutomodMaxAction } from "@/types/api"

const MESSAGE_FEATURES = ["content", "image_nsfw", "image_gore", "image_scam"] as const
const PROFILE_PARTS = ["avatar", "banner", "pseudo"] as const

/** Ce que l'IA regarde : les messages et les images, puis les profils. */
export function MonitoringView({ config, go, page }: AutomodViewProps) {
  const { t, i18n } = useTranslation()
  const { draft, catalog, updateDraft } = config
  const { features } = draft
  const profile = features[PROFILE_FEATURE]

  const patchFeature = (id: string, changes: Partial<AutomodFeature>) =>
    updateDraft((cfg) => ({ ...cfg, features: { ...cfg.features, [id]: { ...cfg.features[id], ...changes } } }))

  // Détecteur de profils coupé : ses trois cases le sont aussi, quoi qu'elles valent.
  const on = Object.fromEntries(PROFILE_PARTS.map((p) => [p, !!profile?.enabled && profile[p] !== false]))

  return (
    <SettingsPage
      title={t("modules.automod_ai.monitoring.title")}
      back={{ label: t("modules.automod_ai.name"), onClick: () => go({}) }}
      {...page}
    >
      <Section title={t("modules.automod_ai.monitoring.messagesLabel")}>
        {MESSAGE_FEATURES.filter((id) => features[id]).map((id) => (
          <SwitchRow
            key={id}
            label={
              pickLocalized(catalog?.features.find((f) => f.id === id)?.name, i18n.language) ||
              t(`modules.automod_ai.features.${id}.name`)
            }
            description={t(`modules.automod_ai.features.${id}.description`)}
            value={features[id].enabled}
            onChange={(enabled) => patchFeature(id, { enabled })}
          />
        ))}
        {features[SCAN_ALL_FEATURE]?.enabled && (
          <SwitchRow
            label={t("modules.automod_ai.scanAll")}
            description={t("modules.automod_ai.scanAllWarning")}
            value={features[SCAN_ALL_FEATURE].scan_all === true}
            onChange={(scan_all) => patchFeature(SCAN_ALL_FEATURE, { scan_all })}
          />
        )}
      </Section>
      {profile && (
        <Section title={t("modules.automod_ai.monitoring.profileLabel")}>
          {PROFILE_PARTS.map((part) => (
            <SwitchRow
              key={part}
              label={t(`modules.automod_ai.profileParts.${part}`)}
              description={part === "banner" ? t("modules.automod_ai.profileBannerNote") : undefined}
              value={on[part]}
              onChange={(value) => {
                const next = { ...on, [part]: value }
                patchFeature(PROFILE_FEATURE, { ...next, enabled: Object.values(next).some(Boolean) })
              }}
            />
          ))}
        </Section>
      )}
    </SettingsPage>
  )
}

/** Une seule liste à l'écran, recopiée sur tous les détecteurs. */
export function ExemptionsView({ config, go, page }: AutomodViewProps) {
  const { t } = useTranslation()
  const { roles, channels } = useGuildContext()
  const { draft, fieldErrors, patch, patchExemptions } = config
  const exempt = sharedExemptions(draft.features)

  return (
    <SettingsPage
      title={t("modules.automod_ai.exemptions")}
      back={{ label: t("modules.automod_ai.name"), onClick: () => go({}) }}
      {...page}
      notice={
        page.notice ||
        (exempt.diverged && (
          <Notice
            tone="warning"
            title={t("modules.automod_ai.exemptionsDivergedTitle")}
            action={{
              label: t("modules.automod_ai.exemptionsUnify"),
              onClick: () => patchExemptions({ roles: exempt.roles, channels: exempt.channels }),
            }}
          >
            {t("modules.automod_ai.exemptionsDivergedDescription")}
          </Notice>
        ))
      }
    >
      <Section>
        <SwitchRow
          label={t("modules.automod_ai.ignoreModerators")}
          description={t("modules.automod_ai.ignoreModeratorsDescription")}
          value={draft.ignore_moderators}
          onChange={(ignore_moderators) => patch({ ignore_moderators })}
        />
        <RolesRow
          label={t("modules.automod_ai.exemptRoles")}
          value={exempt.roles}
          onChange={(next) => patchExemptions({ roles: next })}
          roles={roles.filter((r) => r.name !== "@everyone")}
          includeManaged
          max={EXEMPT_MAX}
          placeholder={t("modules.automod_ai.noRole")}
        />
        <ChannelsRow
          label={t("modules.automod_ai.exemptChannels")}
          description={t("modules.automod_ai.exemptChannelsHint")}
          value={exempt.channels}
          onChange={(next) => patchExemptions({ channels: next })}
          channels={channels}
          types={["text", "announcement", "forum"]}
          max={EXEMPT_MAX}
          placeholder={t("modules.automod_ai.noChannel")}
          error={fieldErrors.exemptions}
        />
      </Section>
    </SettingsPage>
  )
}

export function StrictnessView({ config, go, page }: AutomodViewProps) {
  const { t } = useTranslation()
  const { draft, fieldErrors, patch } = config
  return (
    <SettingsPage
      title={t("modules.automod_ai.strictness")}
      back={{ label: t("modules.automod_ai.name"), onClick: () => go({}) }}
      {...page}
    >
      <Section>
        <SelectRow
          label={t("modules.automod_ai.severity")}
          description={t("modules.automod_ai.severityHint")}
          value={String(draft.severity)}
          onChange={(v) => patch({ severity: Number(v) })}
          options={[1, 2, 3, 4, 5].map((n) => ({
            value: String(n),
            label: t(`modules.automod_ai.severityName_${n}`),
          }))}
          error={fieldErrors.severity}
        />
        <ChoiceRow<AutomodMaxAction>
          label={t("modules.automod_ai.maxAction")}
          description={t("modules.automod_ai.maxActionDescription")}
          value={draft.max_action}
          onChange={(max_action) => patch({ max_action })}
          options={(["warn", "mute", "ban"] as const).map((value) => ({
            value,
            label: t(`modules.automod_ai.maxAction_${value}`),
          }))}
          error={fieldErrors.max_action}
        />
        <SwitchRow
          label={t("modules.automod_ai.precedents")}
          description={t("modules.automod_ai.precedentsDescription")}
          value={draft.use_precedents !== false}
          onChange={(use_precedents) => patch({ use_precedents })}
        />
      </Section>
    </SettingsPage>
  )
}
