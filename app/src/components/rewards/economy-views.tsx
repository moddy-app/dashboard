import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  DangerRow,
  EmptyState,
  ImageRow,
  InfoRow,
  ItemRow,
  LinkRow,
  MessageRow,
  Modal,
  ModalFields,
  ModalOption,
  NumberRow,
  RoleRow,
  Section,
  SettingsPage,
  Status,
  SwitchRow,
  TextRow,
  type SettingsPageProps,
} from "@/components/kit"
import { AddIcon, ShopIcon } from "@/components/kit/icons"
import { RewardCardPreview } from "@/components/rewards/card-preview"
import { CardFields, ExclusionFields, SourcesSection } from "@/components/rewards/shared-views"
import type { CardImageControl } from "@/components/rewards/use-reward-config"
import { useGuildContext } from "@/contexts/GuildContext"
import { useAssignableRole } from "@/hooks/useAssignableRole"
import { stableStringify } from "@/lib/automod"
import { intToHex } from "@/lib/color"
import { getModuleStatus } from "@/lib/modules"
import {
  RK,
  cardImageError,
  currencyName,
  formatNumber,
  newShopItem,
  priceLabel,
  sourceSummary,
  validateShopItem,
  type RewardErrors,
} from "@/lib/rewards"
import {
  deleteShopItemImage,
  saveShopItemContent,
  shopItemImageUrl,
  uploadShopItemImage,
} from "@/services/rewards"
import type { EconomyCatalog, EconomyConfig, ItemKind, ShopItem, ShopItemState } from "@/types/rewards"

const K = "modules.economy"

export interface EconomyViewProps {
  guildId: string
  catalog: EconomyCatalog
  config: EconomyConfig
  patch: (changes: Partial<EconomyConfig>) => void
  errors: RewardErrors
  image: CardImageControl
  /** Ventes, codes restants et images, par article. `null` tant qu'ils ne sont pas lus. */
  itemStates: ShopItemState[] | null
  /** Change quand une image d'article change : le navigateur la relit. */
  imageVersion: number
  onOpenItem: (id: string) => void
  onAddItem: (kind: ItemKind) => void
  /** Retour, barre d'enregistrement et refus du serveur. */
  page: Pick<SettingsPageProps, "back" | "form" | "notice">
}

/* --------------------------------------------------------------- boutique */

export function ShopView({
  guildId,
  catalog,
  config,
  patch,
  errors,
  itemStates,
  imageVersion,
  onOpenItem,
  onAddItem,
  page,
}: EconomyViewProps) {
  const { t } = useTranslation()
  const [adding, setAdding] = useState(false)
  const { items } = config
  const add = (
    <Action label={t(`${K}.addItem`)} icon={AddIcon} onClick={() => setAdding(true)} disabled={items.length >= catalog.limits.items} />
  )
  return (
    <SettingsPage title={t(`${K}.views.shop`)} {...page}>
      <Section title={items.length > 0 ? t(`${K}.itemsCount`, { count: items.length }) : undefined} action={items.length > 0 && add}>
        {items.length === 0 ? (
          <EmptyState icon={ShopIcon} title={t(`${K}.shopEmptyTitle`)} description={t(`${K}.shopEmptyDescription`)} action={add} />
        ) : (
          items.map((item) => {
            const state = itemStates?.find((s) => s.id === item.id)
            const soldOut = item.stock > 0 && (state?.sold ?? 0) >= item.stock
            const noContent = item.kind === "secret" && state !== undefined && !state.shared && !state.contents_left
            return (
              <ItemRow
                key={item.id}
                icon={ShopIcon}
                image={state?.has_image ? shopItemImageUrl(guildId, state.id, imageVersion) : null}
                title={item.name}
                description={[
                  priceLabel(item.price, config),
                  t(`${K}.kinds.${item.kind}.short`),
                  state && state.sold > 0 && t(`${K}.sold`, { count: state.sold }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                tag={
                  noContent ? (
                    <Status tone="warning" label={t(`${K}.contentMissing`)} />
                  ) : soldOut ? (
                    <Status label={t(`${K}.soldOut`)} />
                  ) : undefined
                }
                onOpen={() => item.id && onOpenItem(item.id)}
              />
            )
          })
        )}
      </Section>
      {items.some((i) => i.kind === "custom") && (
        <Section>
          <ChannelRow
            label={t(`${K}.ordersChannel`)}
            description={t(`${K}.ordersChannelHint`)}
            error={errors["shop.orders"]}
            value={config.orders_channel_id}
            onChange={(orders_channel_id) => patch({ orders_channel_id })}
            placeholder={t("modules.selectChannel")}
          />
        </Section>
      )}
      {adding && (
        <Modal title={t(`${K}.addItem`)} onClose={() => setAdding(false)}>
          <ModalFields>
            {catalog.item_kinds.map((kind) => (
              <ModalOption
                key={kind}
                label={t(`${K}.kinds.${kind}.label`)}
                description={t(`${K}.kinds.${kind}.description`)}
                onClick={() => onAddItem(kind)}
              />
            ))}
          </ModalFields>
        </Modal>
      )}
    </SettingsPage>
  )
}

/* ------------------------------------------------------------- un article */

type ContentMode = "shared" | "codes"

interface ItemViewProps {
  guildId: string
  catalog: EconomyCatalog
  /** Config **enregistrée** : un article s'enregistre seul, sans le reste du brouillon. */
  config: EconomyConfig
  /** Article enregistré ; absent pour un ajout. */
  source: ShopItem | null
  kind: ItemKind
  state: ShopItemState | undefined
  imageVersion: number
  notice: SettingsPageProps["notice"]
  /** Sous-page des limites. */
  limitsOpen: boolean
  onOpenLimits: (open: boolean) => void
  onWrite: (config: EconomyConfig) => Promise<EconomyConfig>
  onError: (e: unknown) => void
  /** Ventes, contenus ou image ont pu changer. */
  onStateChange: () => void
  onClose: () => void
}

export function ItemView({
  guildId,
  catalog,
  config,
  source,
  kind,
  state,
  imageVersion,
  notice,
  limitsOpen,
  onOpenLimits,
  onWrite,
  onError,
  onStateChange,
  onClose,
}: ItemViewProps) {
  const { t } = useTranslation()
  const { roles } = useGuildContext()
  const assignable = useAssignableRole()
  const { limits } = catalog

  const [draft, setDraft] = useState<ShopItem>(() => source ?? newShopItem(kind))
  const [ordersChannel, setOrdersChannel] = useState(config.orders_channel_id)
  const [mode, setMode] = useState<ContentMode>(state && !state.shared && state.contents_left ? "codes" : "shared")
  const [content, setContent] = useState("")
  /** Image choisie, ou `"removed"`. */
  const [image, setImage] = useState<{ file: File; url: string } | "removed" | null>(null)
  const [errors, setErrors] = useState<RewardErrors>({})
  const [saving, setSaving] = useState(false)

  const change = (changes: Partial<ShopItem>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    setErrors({})
  }
  const discard = () => {
    setDraft(source ?? newShopItem(kind))
    setOrdersChannel(config.orders_channel_id)
    setContent("")
    setImage(null)
    setErrors({})
  }

  const save = async () => {
    const found = validateShopItem(draft, limits)
    if (kind === "custom" && !ordersChannel) found.orders = t(`${K}.errors.ordersChannel`)
    if (kind === "secret") {
      const pieces = mode === "codes" ? content.split("\n").filter((line) => line.trim()) : [content]
      if (!source && !content.trim()) found.content = t(`${RK}.errors.content_empty`)
      else if (pieces.some((p) => p.trim().length > limits.content)) found.content = t(`${RK}.errors.content_too_long`)
      else if (pieces.length > limits.codes) found.content = t(`${RK}.errors.too_many_codes`)
    }
    setErrors(found)
    if (Object.keys(found).length > 0) {
      // Une erreur de la page principale doit y être vue.
      if (Object.keys(found).some((path) => !path.startsWith("limits."))) onOpenLimits(false)
      return
    }

    const item: ShopItem = {
      ...draft,
      name: draft.name.trim(),
      description: draft.description?.trim() || null,
      question: draft.question?.trim() || null,
    }
    setSaving(true)
    try {
      const items = source ? config.items.map((i) => (i.id === source.id ? item : i)) : [...config.items, item]
      const result = await onWrite({ ...config, items, orders_channel_id: ordersChannel })
      // Le nouvel article reçoit son identifiant du serveur, en fin de liste.
      const stored = source ? result.items.find((i) => i.id === source.id) : result.items.at(-1)
      if (stored?.id) {
        try {
          if (content.trim()) await saveShopItemContent(guildId, stored.id, mode, content)
          if (image === "removed") await deleteShopItemImage(guildId, stored.id)
          else if (image) await uploadShopItemImage(guildId, stored.id, image.file)
        } catch (e) {
          // L'article existe déjà : le rouvrir évite d'en créer un second en réessayant.
          onError(e)
          onStateChange()
          if (!source) onClose()
          return
        }
        setDraft(stored)
      }
      setContent("")
      setImage(null)
      toast.success(t(source ? "modules.saved" : `${K}.itemAdded`))
      onStateChange()
      if (!source) onClose()
    } catch (e) {
      onError(e)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!source) return
    setSaving(true)
    try {
      await onWrite({ ...config, items: config.items.filter((i) => i.id !== source.id) })
      toast.success(t(`${K}.itemRemoved`))
      onStateChange()
      onClose()
    } catch (e) {
      onError(e)
    } finally {
      setSaving(false)
    }
  }

  const pickImage = (file: File) => {
    const error = cardImageError(file, catalog.card)
    setErrors(error ? { image: error } : {})
    if (!error) setImage({ file, url: URL.createObjectURL(file) })
  }

  const title = source ? source.name : t(`${K}.kinds.${kind}.new`)
  const back = { label: t(`${K}.views.shop`), onClick: onClose, parent: { label: t(`${K}.name`), onClick: onClose } }
  const dirty =
    stableStringify(draft) !== stableStringify(source ?? newShopItem(kind)) ||
    ordersChannel !== config.orders_channel_id ||
    content !== "" ||
    image !== null
  const form = source ? { dirty, saving, onSave: save, onDiscard: discard } : undefined

  if (limitsOpen) {
    return (
      <SettingsPage
        title={t(`${K}.limits`)}
        back={{ label: title, onClick: () => onOpenLimits(false), parent: back }}
        form={form}
        notice={notice}
      >
        <Section>
          <NumberRow
            label={t(`${K}.stock`)}
            description={t(`${K}.stockHint`)}
            error={errors["limits.stock"]}
            value={draft.stock}
            onChange={(stock) => change({ stock })}
            min={0}
            max={limits.stock}
          />
          <NumberRow
            label={t(`${K}.perMember`)}
            description={t(`${K}.perMemberHint`)}
            error={errors["limits.per_member"]}
            value={draft.per_member}
            onChange={(per_member) => change({ per_member })}
            min={0}
            max={limits.stock}
          />
          <RoleRow
            label={t(`${K}.requiredRole`)}
            value={draft.required_role_id}
            onChange={(required_role_id) => change({ required_role_id })}
            includeManaged
            optional
            placeholder={t(`${K}.everyone`)}
          />
        </Section>
      </SettingsPage>
    )
  }

  const storedImage = source?.id && state?.has_image ? shopItemImageUrl(guildId, source.id, imageVersion) : null
  const limitsSummary =
    [
      draft.stock > 0 && t(`${K}.stockSummary`, { count: draft.stock }),
      draft.per_member > 0 && t(`${K}.perMemberSummary`, { count: draft.per_member }),
      draft.required_role_id && `@${roles.find((r) => r.id === draft.required_role_id)?.name ?? t(`${RK}.deletedRole`)}`,
    ]
      .filter(Boolean)
      .join(", ") || t(`${K}.noLimit`)

  return (
    <SettingsPage
      title={title}
      back={back}
      form={form}
      notice={notice}
      primary={source ? undefined : { label: t(`${RK}.add`), onClick: () => void save(), pending: saving }}
    >
      <Section>
        {kind === "role" && (
          <RoleRow
            label={t(`${K}.role`)}
            error={errors.role}
            value={draft.role_id}
            onChange={(role_id) =>
              // Le nom de l'article reprend celui du rôle tant qu'on n'a rien écrit.
              change({ role_id, name: draft.name || (roles.find((r) => r.id === role_id)?.name.slice(0, limits.name) ?? "") })
            }
            roles={assignable.roles}
            disabledReason={assignable.disabledReason}
          />
        )}
        <TextRow
          label={t(`${K}.itemName`)}
          error={errors.name}
          value={draft.name}
          onChange={(name) => change({ name })}
          maxLength={limits.name}
        />
        <NumberRow
          label={t(`${K}.price`)}
          description={t(`${K}.priceHint`, { currency: currencyName(config) })}
          error={errors.price}
          value={draft.price}
          onChange={(price) => change({ price })}
          min={1}
          max={limits.price}
        />
        <TextRow
          label={t(`${K}.itemDescription`)}
          value={draft.description ?? ""}
          onChange={(description) => change({ description: description || null })}
          placeholder={t(`${RK}.optional`)}
          maxLength={limits.description}
        />
        <ImageRow
          label={t(`${K}.itemImage`)}
          error={errors.image}
          value={image === "removed" ? null : image ? image.url : storedImage}
          accept={catalog.card.image_types}
          wide
          onPick={pickImage}
          onRemove={() => setImage(storedImage ? "removed" : null)}
        />
      </Section>

      <Section title={t(`${K}.kinds.${kind}.section`)}>
        {kind === "role" && (
          <NumberRow
            label={t(`${K}.days`)}
            description={t(`${K}.daysHint`)}
            error={errors.days}
            value={draft.days}
            onChange={(days) => change({ days })}
            min={0}
            max={limits.days}
            unit={t(`${RK}.units.days`)}
          />
        )}
        {kind === "custom" && (
          <>
            <ChannelRow
              label={t(`${K}.ordersChannel`)}
              description={t(`${K}.ordersChannelHint`)}
              error={errors.orders}
              value={ordersChannel}
              onChange={(id) => {
                setOrdersChannel(id)
                setErrors({})
              }}
              placeholder={t("modules.selectChannel")}
            />
            <TextRow
              label={t(`${K}.question`)}
              value={draft.question ?? ""}
              onChange={(question) => change({ question: question || null })}
              placeholder={t(`${K}.questionPlaceholder`)}
              maxLength={limits.question}
            />
          </>
        )}
        {kind === "secret" && (
          <>
            <ChoiceRow<ContentMode>
              label={t(`${K}.contentMode`)}
              value={mode}
              onChange={setMode}
              options={(["shared", "codes"] as const).map((value) => ({ value, label: t(`${K}.contentModes.${value}`) }))}
            />
            <MessageRow
              label={t(mode === "codes" ? `${K}.codes` : `${K}.content`)}
              description={contentHint()}
              error={errors.content}
              value={content}
              onChange={(value) => {
                setContent(value)
                setErrors({})
              }}
              placeholder={t(source ? `${K}.contentReplace` : `${K}.contentPlaceholders.${mode}`)}
            />
          </>
        )}
        <LinkRow
          label={t(`${K}.limits`)}
          value={limitsSummary}
          error={errors["limits.stock"] ?? errors["limits.per_member"]}
          onClick={() => onOpenLimits(true)}
        />
      </Section>

      {source && (
        <Section>
          <DangerRow
            label={t(`${K}.removeItem`)}
            action={t(`${RK}.remove`)}
            confirm={{ title: t(`${K}.removeItemTitle`), description: t(`${K}.removeItemDescription`) }}
            onConfirm={remove}
          />
        </Section>
      )}
    </SettingsPage>
  )

  /** Ce qui est déjà en vente : le contenu enregistré ne se relit pas. */
  function contentHint(): string | undefined {
    if (!source || !state) return mode === "codes" ? t(`${K}.codesHint`) : undefined
    if (state.shared) return t(`${K}.contentStored`)
    return t(`${K}.codesLeft`, { count: state.contents_left ?? 0 })
  }
}

/* ------------------------------------------------------------------ gains */

export function GainsView({ catalog, config, patch, errors, page }: EconomyViewProps) {
  const { t } = useTranslation()
  const { modules } = useGuildContext()
  const { limits, oddies } = catalog
  const levelsActive = getModuleStatus("levels", modules.levels) === "active"
  if (config.currency === "oddies") {
    return (
      <SettingsPage title={t(`${K}.views.gains`)} description={t(`${K}.oddiesFixed`)} {...page}>
        <Section>
          {catalog.sources
            .filter((source) => oddies.sources[source.key])
            .map((source) => (
              <InfoRow
                key={source.key}
                label={t(`${RK}.sources.${source.key}.name`, { defaultValue: source.key })}
                value={sourceSummary(source, oddies.sources[source.key])}
              />
            ))}
          <InfoRow label={t(`${K}.dailyLimit`)} value={formatNumber(oddies.daily_limit)} />
        </Section>
        <Section title={t(`${K}.daily`)}>
          <InfoRow label={t(`${K}.dailyAmount`)} value={formatNumber(oddies.daily_amount)} />
          <InfoRow label={t(`${K}.dailyTop`)} value={formatNumber(oddies.daily_amount * 2)} />
        </Section>
      </SettingsPage>
    )
  }
  return (
    <SettingsPage title={t(`${K}.views.gains`)} {...page}>
      <SourcesSection title={t(`${K}.activity`)} sources={catalog.sources} config={config} patch={patch} />
      <Section title={t(`${K}.bonuses`)}>
        <NumberRow
          label={t(`${K}.daily`)}
          description={t(`${K}.dailyHint`)}
          error={errors["gains.daily"]}
          value={config.daily_amount}
          onChange={(daily_amount) => patch({ daily_amount })}
          min={0}
          max={limits.amount}
        />
        {config.daily_amount > 0 && (
          <SwitchRow
            label={t(`${K}.streak`)}
            description={t(`${K}.streakHint`, { top: formatNumber(config.daily_amount * 2) })}
            value={config.daily_streak}
            onChange={(daily_streak) => patch({ daily_streak })}
          />
        )}
        {levelsActive && (
          <NumberRow
            label={t(`${K}.levelUp`)}
            description={t(`${K}.levelUpHint`)}
            error={errors["gains.level_up"]}
            value={config.level_up_amount}
            onChange={(level_up_amount) => patch({ level_up_amount })}
            min={0}
            max={limits.amount}
          />
        )}
      </Section>
    </SettingsPage>
  )
}

/* ------------------------------------------------------ carte, exclusions */

const GOLD = "#FFC83D"

export function BalanceCardView({ catalog, config, patch, image, page }: EconomyViewProps) {
  const { t } = useTranslation()
  const gift = config.currency === "oddies" || config.daily_amount > 0
  return (
    <SettingsPage title={t(`${K}.views.card`)} {...page}>
      <RewardCardPreview
        {...config}
        accent={config.card_color === null ? GOLD : intToHex(config.card_color)}
        image={image.url}
        showUsername
        progress={1}
        stats={[
          { label: currencyName(config), value: formatNumber(1250) },
          { label: t(`${RK}.card.rank`), value: "#4" },
        ]}
        footer={gift ? t(`${RK}.card.gift`) : ""}
      />
      <CardFields card={catalog.card} config={config} patch={patch} image={image} autoColor={GOLD} />
    </SettingsPage>
  )
}

export function EconomyExclusionsView({ catalog, config, patch, page }: EconomyViewProps) {
  const { t } = useTranslation()
  return (
    <SettingsPage title={t(`${RK}.exclusions`)} {...page}>
      <ExclusionFields catalog={catalog} config={config} patch={patch} />
    </SettingsPage>
  )
}
