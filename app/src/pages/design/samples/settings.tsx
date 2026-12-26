import { useState } from "react"

import {
  ChannelRow,
  ChannelsRow,
  CheckRow,
  ChoiceRow,
  DangerRow,
  DurationRow,
  EmojiRow,
  ImageRow,
  MoreMenu,
  NumberRow,
  GuildRow,
  RoleRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  Status,
  SwitchRow,
  TextListRow,
  TextRow,
} from "@/components/kit"

const INITIAL = {
  channel: "11" as string | null,
  before: "21" as string | null,
  after: "22" as string | null,
  guild: null as string | null,
  logs: null as string | null,
  ignored: ["12"],
  staff: ["23", "24"],
  delay: "10",
  dm: true,
  label: "Se vérifier",
  level: "medium",
  attempts: 3,
  wait: 300,
  emoji: "✅" as string | null,
  picture: null as string | null,
  reasons: ["Compte trop récent", "Multi-compte confirmé"],
  onJoin: true,
  onLeave: false,
}

const GUILDS = [
  { id: "31", name: "Serveur de l'équipe", icon: null },
  { id: "32", name: "Serveur de test", icon: null },
]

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
        <GuildRow
          label="Serveur de l'équipe"
          value={GUILDS.find((g) => g.id === draft.guild) ?? null}
          onChange={(guild) => set({ guild })}
          guilds={GUILDS}
          noneLabel="Ce serveur"
        />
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
      <Section title="Niveau de contrôle">
        <ChoiceRow
          label="Sévérité"
          value={draft.level}
          onChange={(level) => set({ level })}
          options={[
            { value: "low", label: "Souple" },
            { value: "medium", label: "Normale" },
            { value: "high", label: "Stricte" },
          ]}
        />
        <NumberRow
          label="Essais autorisés"
          value={draft.attempts}
          onChange={(attempts) => set({ attempts })}
          min={1}
          max={10}
          unit="essais"
          error={draft.attempts >= 1 && draft.attempts <= 10 ? undefined : "Entre 1 et 10."}
        />
        <DurationRow label="Attente entre deux essais" value={draft.wait} onChange={(wait) => set({ wait })} />
        <EmojiRow label="Émoji du bouton" value={draft.emoji} onChange={(emoji) => set({ emoji })} optional />
        <ImageRow
          label="Image du panneau"
          value={draft.picture}
          accept={["image/png", "image/jpeg"]}
          wide
          crop={{ width: 1200, height: 420 }}
          onPick={(file) => set({ picture: URL.createObjectURL(file) })}
          onRemove={() => set({ picture: null })}
        />
        <TextListRow
          label="Motifs de refus"
          description="Le membre voit le motif choisi"
          value={draft.reasons}
          onChange={(reasons) => set({ reasons })}
          addLabel="Ajouter un motif"
          itemLabel={(i) => `Motif ${i + 1}`}
          removeLabel="Retirer ce motif"
          max={5}
          maxLength={100}
        />
      </Section>
      <Section title="Événements suivis">
        <CheckRow label="Arrivée d'un membre" value={draft.onJoin} onChange={(onJoin) => set({ onJoin })} />
        <CheckRow label="Départ d'un membre" value={draft.onLeave} onChange={(onLeave) => set({ onLeave })} />
        <CheckRow label="Changement de pseudo" value={false} onChange={() => undefined} tag="Bientôt" disabled />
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
