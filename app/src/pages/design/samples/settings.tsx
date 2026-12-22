import { useState } from "react"

import {
  ChannelRow,
  ChannelsRow,
  DangerRow,
  MoreMenu,
  RoleRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  Status,
  SwitchRow,
  TextRow,
} from "@/components/kit"

const INITIAL = {
  channel: "11" as string | null,
  before: "21" as string | null,
  after: "22" as string | null,
  logs: null as string | null,
  ignored: ["12"],
  staff: ["23", "24"],
  delay: "10",
  dm: true,
  label: "Se vérifier",
}

/** Page de réglages : des sections, une ligne par réglage, le contrôle à droite. */
export function SettingsSample() {
  const [saved, setSaved] = useState(INITIAL)
  const [draft, setDraft] = useState(INITIAL)
  const set = (patch: Partial<typeof INITIAL>) => setDraft((d) => ({ ...d, ...patch }))

  return (
    <SettingsPage
      title="AltGuard"
      description="Vérifie les nouveaux membres pour bloquer les multi-comptes."
      status={<Status tone="success" label="Actif" />}
      actions={<MoreMenu items={[{ label: "Mettre en pause", onSelect: () => undefined }]} />}
      form={{
        dirty: draft !== saved && JSON.stringify(draft) !== JSON.stringify(saved),
        onSave: () => setSaved(draft),
        onDiscard: () => setDraft(saved),
      }}
    >
      <Section title="Vérification">
        <ChannelRow
          label="Salon"
          description="Le seul visible avant la vérification"
          value={draft.channel}
          onChange={(channel) => set({ channel })}
        />
        <RoleRow
          label="Rôle avant vérification"
          description="Donné à l'arrivée"
          value={draft.before}
          onChange={(before) => set({ before })}
          error={draft.before && draft.before === draft.after ? "Choisissez deux rôles différents." : undefined}
        />
        <RoleRow label="Rôle après vérification" value={draft.after} onChange={(after) => set({ after })} />
        <TextRow label="Texte du bouton" value={draft.label} onChange={(label) => set({ label })} maxLength={40} />
        <SelectRow
          label="Délai avant expulsion"
          description="Pour les membres qui ne se vérifient pas"
          value={draft.delay}
          onChange={(delay) => set({ delay })}
          options={[
            { value: "10", label: "10 minutes" },
            { value: "60", label: "1 heure" },
            { value: "0", label: "Jamais" },
          ]}
        />
      </Section>
      <Section title="Équipe" description="Qui peut valider un membre à la main.">
        <RolesRow label="Rôles autorisés" value={draft.staff} onChange={(staff) => set({ staff })} max={5} />
        <ChannelsRow
          label="Salons ignorés"
          description="Restent visibles avant la vérification"
          value={draft.ignored}
          onChange={(ignored) => set({ ignored })}
        />
      </Section>
      <Section title="Journal">
        <ChannelRow
          label="Salon de logs"
          description="Facultatif"
          value={draft.logs}
          onChange={(logs) => set({ logs })}
          optional
        />
        <SwitchRow
          label="Prévenir en message privé"
          description="Le membre reçoit la raison en cas de refus"
          value={draft.dm}
          onChange={(dm) => set({ dm })}
        />
      </Section>
      <Section title="Module">
        <DangerRow
          label="Désactiver AltGuard"
          description="Les nouveaux membres entreront sans vérification"
          action="Désactiver"
          confirm={{
            title: "Désactiver AltGuard ?",
            description: "La configuration sera supprimée et le panneau retiré de Discord.",
          }}
          onConfirm={() => undefined}
        />
      </Section>
    </SettingsPage>
  )
}
