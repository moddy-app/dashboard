import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  ChannelsRow,
  ChecksRow,
  ChoiceRow,
  ColorRow,
  ImageRow,
  LinkRow,
  Modal,
  ModalFields,
  Notice,
  NumberRow,
  RolesRow,
  Section,
  SwitchRow,
} from "@/components/kit"
import type { CardImageControl } from "@/components/rewards/use-reward-config"
import { hexToInt, intToHex } from "@/lib/color"
import { RK, isAmountField, isSourceOn, sourceSummary, sourceValues, validateSource } from "@/lib/rewards"
import type { CardBackground, CardCatalog, CardPart, CardShade, RewardCatalog, RewardConfig, SourceConfig, SourceMeta } from "@/types/rewards"

// Sous-pages communes aux Niveaux et à l'Économie.

interface RewardViewProps<C extends RewardConfig = RewardConfig> {
  config: C
  patch: (changes: Partial<RewardConfig>) => void
}

/** Refus du serveur : en haut de chaque page du module. */
export function RefusalNotice({ message }: { message: string | null }) {
  const { t } = useTranslation()
  if (!message) return null
  return (
    <Notice tone="danger" title={t("modules.saveError")}>
      {message}
    </Notice>
  )
}

/* ------------------------------------------------------------------ gains */

/** Ce qui rapporte : une ligne par activité, qui s'ouvre dans une fenêtre. */
export function SourcesSection({ title, sources, config, patch }: RewardViewProps & { title?: string; sources: SourceMeta[] }) {
  const { t } = useTranslation()
  const [openKey, setOpenKey] = useState<string | null>(null)
  const open = sources.find((s) => s.key === openKey)
  return (
    <Section title={title}>
      {sources.map((source) => (
        <LinkRow
          key={source.key}
          label={t(`${RK}.sources.${source.key}.name`, { defaultValue: source.key })}
          value={sourceSummary(source, sourceValues(source, config.sources[source.key]))}
          onClick={() => setOpenKey(source.key)}
        />
      ))}
      {open && (
        <SourceModal
          source={open}
          initial={sourceValues(open, config.sources[open.key])}
          onSubmit={(values) => {
            patch({ sources: { ...config.sources, [open.key]: { ...config.sources[open.key], ...values } } })
            setOpenKey(null)
          }}
          onClose={() => setOpenKey(null)}
        />
      )}
    </Section>
  )
}

interface SourceModalProps {
  source: SourceMeta
  initial: SourceConfig
  onSubmit: (values: SourceConfig) => void
  onClose: () => void
}

function SourceModal({ source, initial, onSubmit, onClose }: SourceModalProps) {
  const { t } = useTranslation()
  const [on, setOn] = useState(isSourceOn(initial))
  const [values, setValues] = useState<SourceConfig>(() => {
    if (isSourceOn(initial)) return initial
    // Éteinte : on repart des montants de Moddy, ou de 10 s'il n'en propose pas.
    const amounts = source.fields.filter((f) => isAmountField(f.key)).map((f) => [f.key, f.default || 10])
    return { ...initial, ...Object.fromEntries(amounts) }
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = () => {
    if (!on) {
      const zero = source.fields.filter((f) => isAmountField(f.key)).map((f) => [f.key, 0])
      onSubmit({ ...initial, ...Object.fromEntries(zero) })
      return
    }
    const found = validateSource(source, values)
    setErrors(found)
    if (Object.keys(found).length === 0) onSubmit(values)
  }

  return (
    <Modal
      title={t(`${RK}.sources.${source.key}.name`, { defaultValue: source.key })}
      description={t(`${RK}.sources.${source.key}.description`, { defaultValue: "" }) || undefined}
      onClose={onClose}
      submit={{ label: t(`${RK}.apply`), onClick: submit }}
    >
      <ModalFields>
        <SwitchRow label={t(`${RK}.sourceOn`)} value={on} onChange={setOn} />
        {on &&
          source.fields.map((field) => (
            <NumberRow
              key={field.key}
              label={t(`${RK}.fields.${field.key}`, { defaultValue: field.key })}
              error={errors[field.key]}
              value={values[field.key]}
              onChange={(value) => {
                setValues((prev) => ({ ...prev, [field.key]: value }))
                setErrors({})
              }}
              min={field.min}
              max={field.max}
              unit={t(`${RK}.units.${field.key}`, { defaultValue: "" }) || undefined}
            />
          ))}
      </ModalFields>
    </Modal>
  )
}

/* ------------------------------------------------------------- exclusions */

export function ExclusionFields({ catalog, config, patch }: RewardViewProps & { catalog: RewardCatalog }) {
  const { t } = useTranslation()
  return (
    <Section>
      <ChannelsRow
        label={t(`${RK}.excludedChannels`)}
        description={t(`${RK}.excludedChannelsHint`)}
        value={config.excluded_channel_ids}
        onChange={(excluded_channel_ids) => patch({ excluded_channel_ids })}
        types={["text", "announcement", "voice", "stage", "forum", "category"]}
        max={catalog.limits.excluded}
        placeholder={t(`${RK}.noChannel`)}
      />
      <RolesRow
        label={t(`${RK}.excludedRoles`)}
        description={t(`${RK}.excludedRolesHint`)}
        value={config.excluded_role_ids}
        onChange={(excluded_role_ids) => patch({ excluded_role_ids })}
        includeManaged
        max={catalog.limits.excluded}
        placeholder={t(`${RK}.noRole`)}
      />
    </Section>
  )
}

/* ------------------------------------------------------------------ carte */

interface CardFieldsProps extends RewardViewProps {
  card: CardCatalog
  image: CardImageControl
  /** Couleur montrée quand rien n'est choisi. */
  autoColor: string
  /** Informations facultatives, sur la carte de niveau. */
  parts?: { options: CardPart[]; value: CardPart[]; onChange: (value: CardPart[]) => void }
}

export function CardFields({ card, image, autoColor, parts, config, patch }: CardFieldsProps) {
  const { t } = useTranslation()
  return (
    <>
      <Section>
        <ChoiceRow<CardBackground>
          label={t(`${RK}.card.background`)}
          value={config.card_background}
          onChange={(card_background) => patch({ card_background })}
          options={card.backgrounds.map((value) => ({ value, label: t(`${RK}.card.backgrounds.${value}`) }))}
        />
        {config.card_background === "image" && (
          <>
            <ImageRow
              label={t(`${RK}.card.image`)}
              description={t(image.url ? `${RK}.card.imageShared` : `${RK}.card.imageMissing`)}
              error={image.error}
              value={image.url}
              accept={card.image_types}
              wide
              onPick={image.onPick}
              onRemove={image.onRemove}
            />
            <ChoiceRow<CardShade>
              label={t(`${RK}.card.shade`)}
              value={config.card_shade}
              onChange={(card_shade) => patch({ card_shade })}
              options={card.shades.map((value) => ({ value, label: t(`${RK}.card.shades.${value}`) }))}
            />
          </>
        )}
        <ColorRow
          label={t(`${RK}.card.color`)}
          value={config.card_color === null ? null : intToHex(config.card_color)}
          onChange={(hex) => patch({ card_color: hex === null ? null : hexToInt(hex) })}
          defaultColor={autoColor}
        />
      </Section>
      {parts && (
        <Section title={t(`${RK}.card.parts`)}>
          <ChecksRow
            label={t(`${RK}.card.parts`)}
            options={parts.options.map((value) => ({ value, label: t(`${RK}.card.part.${value}`) }))}
            value={parts.value}
            // L'ordre du catalogue, pas celui des clics.
            onChange={(next) => parts.onChange(parts.options.filter((p) => next.includes(p)))}
          />
        </Section>
      )}
    </>
  )
}
