import { useTranslation } from "react-i18next"

import { ChannelRow, NumberRow, RoleRow, RolesRow, Section, SettingsPage, SwitchRow, type SettingsPageProps } from "@/components/kit"
import { STAFF_LIMITS } from "@/lib/staff"
import type { StaffConfig } from "@/types/staff"

interface Props {
  config: StaffConfig
  onChange: (next: StaffConfig) => void
  form: SettingsPageProps["form"]
  notice: SettingsPageProps["notice"]
  back: SettingsPageProps["back"]
}

export function RanksView({ config, onChange, ...page }: Props) {
  const { t } = useTranslation()
  const E = "modules.staff.ranks"
  const { ranks } = config
  const change = (next: Partial<StaffConfig["ranks"]>) => onChange({ ...config, ranks: { ...ranks, ...next } })
  return (
    <SettingsPage title={t(`${E}.title`)} description={t(`${E}.description`)} {...page}>
      <Section>
        <SwitchRow label={t(`${E}.enabled`)} value={ranks.enabled} onChange={(enabled) => change({ enabled })} />
      </Section>
      {ranks.enabled && (
        <>
          <Section title={t(`${E}.announce`)}>
            <ChannelRow
              label={t(`${E}.announceChannel`)}
              description={t(`${E}.announceHint`)}
              value={ranks.announce_channel_id}
              onChange={(announce_channel_id) => change({ announce_channel_id })}
              placeholder={t(`${E}.none`)}
              optional
            />
            <ChannelRow
              label={t(`${E}.logChannel`)}
              value={ranks.log_channel_id}
              onChange={(log_channel_id) => change({ log_channel_id })}
              placeholder={t(`${E}.none`)}
              optional
            />
            <SwitchRow label={t(`${E}.notify`)} value={ranks.notify_member} onChange={(notify_member) => change({ notify_member })} />
          </Section>
          <Section>
            <SwitchRow label={t(`${E}.reason`)} value={ranks.reason_required} onChange={(reason_required) => change({ reason_required })} />
          </Section>
        </>
      )}
    </SettingsPage>
  )
}

/** Les rôles que partage toute l'équipe, puis ceux de chaque pôle. */
export function CommonRolesView({ config, onChange, ...page }: Props) {
  const { t } = useTranslation()
  const E = "modules.staff.common"
  const roles = { max: STAFF_LIMITS.common, placeholder: t(`${E}.add`) }
  return (
    <SettingsPage title={t(`${E}.title`)} description={t(`${E}.description`)} {...page}>
      <Section>
        <RolesRow label={t(`${E}.team`)} value={config.staff_role_ids} onChange={(staff_role_ids) => onChange({ ...config, staff_role_ids })} {...roles} />
      </Section>
      {config.poles.length > 0 && (
        <Section title={t(`${E}.poles`)}>
          {config.poles.map((pole) => (
            <RolesRow
              key={pole.id}
              label={pole.name}
              value={pole.role_ids}
              onChange={(role_ids) => onChange({ ...config, poles: config.poles.map((p) => (p.id === pole.id ? { ...p, role_ids } : p)) })}
              {...roles}
            />
          ))}
        </Section>
      )}
    </SettingsPage>
  )
}

export function AbsencesView({ config, onChange, channelError, ...page }: Props & { channelError?: string }) {
  const { t } = useTranslation()
  const E = "modules.staff.absences"
  const { absences } = config
  const change = (next: Partial<StaffConfig["absences"]>) => onChange({ ...config, absences: { ...absences, ...next } })
  return (
    <SettingsPage title={t(`${E}.title`)} description={t(`${E}.description`)} {...page}>
      <Section>
        <SwitchRow label={t(`${E}.enabled`)} value={absences.enabled} onChange={(enabled) => change({ enabled })} />
      </Section>
      {absences.enabled && (
        <>
          <Section title={t(`${E}.requests`)}>
            <SwitchRow
              label={t(`${E}.approval`)}
              value={absences.approval_required}
              onChange={(approval_required) => change({ approval_required })}
            />
            <ChannelRow
              label={t(`${E}.channel`)}
              description={t(`${E}.channelHint`)}
              value={absences.channel_id}
              onChange={(channel_id) => change({ channel_id })}
              placeholder={t(`${E}.noChannel`)}
              error={channelError}
              optional
            />
            <SwitchRow label={t(`${E}.notify`)} value={absences.notify_managers} onChange={(notify_managers) => change({ notify_managers })} />
          </Section>
          <Section>
            <RoleRow
              label={t(`${E}.role`)}
              description={t(`${E}.roleHint`)}
              value={absences.absent_role_id}
              onChange={(absent_role_id) => change({ absent_role_id })}
              placeholder={t(`${E}.noRole`)}
              optional
            />
            <NumberRow
              label={t(`${E}.max`)}
              description={t(`${E}.maxHint`)}
              value={absences.max_days}
              onChange={(v) => change({ max_days: Number.isFinite(v) ? Math.min(365, Math.max(0, Math.floor(v))) : 0 })}
              min={0}
              max={365}
              unit={t(`${E}.days`)}
            />
          </Section>
        </>
      )}
    </SettingsPage>
  )
}
