import { useState } from "react"
import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"

import {
  Action,
  CheckRow,
  ChoiceRow,
  DangerRow,
  DurationRow,
  EmptyState,
  InfoRow,
  ItemRow,
  LinkRow,
  MessageRow,
  Modal,
  Notice,
  Section,
  SelectRow,
  SettingsPage,
  Status,
  SwitchRow,
  TextListRow,
  TextRow,
  type KitBack,
} from "@/components/kit"
import { AddIcon, InfractionIcon } from "@/components/kit/icons"
import { isFaulty, type AutomodViewProps } from "@/components/automod/use-automod-config"
import {
  AUTOMOD_ACTION_IDS,
  DEFAULT_TIMEOUT_SECONDS,
  FALLBACK_ACTION_RULES,
  GRAVITIES,
  applySanctionChanges,
  blankInfraction,
  canRequireApproval,
  customSanctionKey,
  effectiveActions,
  effectiveProfileAction,
  infractionFromTemplate,
  normalizeActions,
  pickLocalized,
  setSanction,
  upsertCustomInfraction,
} from "@/lib/automod"
import { actionLabel, formatPlan, summarizeSanction } from "@/lib/automod-labels"
import { familyLabel, listRules, type AutomodRule } from "@/lib/automod-rules"
import type {
  AutomodAction,
  AutomodCatalog,
  AutomodCustomInfraction,
  AutomodGravityPlan,
  AutomodSanction,
} from "@/types/api"

type CatalogViewProps = AutomodViewProps & { catalog: AutomodCatalog }

const actionRules = (catalog: AutomodCatalog) =>
  catalog.action_rules?.length ? catalog.action_rules : FALLBACK_ACTION_RULES

/** Retour vers une famille d'infractions, puis vers l'accueil du module. */
const familyBack = (family: string, catalog: AutomodCatalog, lang: string, t: TFunction, go: AutomodViewProps["go"]): KitBack => ({
  label: familyLabel(family, catalog, lang, t),
  onClick: () => go({ family }),
  parent: { label: t("modules.automod_ai.name"), onClick: () => go({}) },
})

/* --------------------------------------------------- infractions d'une famille */

interface FamilyViewProps extends CatalogViewProps {
  family: string
  /** Fenêtre de création ouverte. */
  creating: boolean
}

export function FamilyView({ config, go, page, catalog, family, creating }: FamilyViewProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { draft, policies, faulty, updateDraft } = config
  const rules = listRules(draft, catalog, lang, t).filter((r) => r.family === family)
  const custom = family === "custom"
  const max = catalog.limits.infractions_perso

  const used = new Set((draft.infractions_perso ?? []).map((i) => i.modele))
  const templates = catalog.templates.filter((m) => !used.has(m.id))
  const create = (infraction: AutomodCustomInfraction) => {
    updateDraft((cfg) => upsertCustomInfraction(cfg, infraction))
    go({ family: "custom", rule: customSanctionKey(infraction.id) })
  }

  const add = (
    <Action
      label={t("modules.automod_ai.sanctions.add")}
      icon={AddIcon}
      // Plus aucun modèle à proposer : il n'y a rien à choisir.
      onClick={() => (templates.length > 0 ? go({ family, new: "1" }) : create(blankInfraction(config.newInfractionId())))}
      disabled={config.readOnly || rules.length >= max}
    />
  )

  return (
    <SettingsPage
      title={familyLabel(family, catalog, lang, t)}
      back={{ label: t("modules.automod_ai.name"), onClick: () => go({}) }}
      {...page}
    >
      <Section
        title={
          custom && rules.length > 0
            ? t("modules.automod_ai.sanctions.customCount", { count: rules.length, max })
            : undefined
        }
        action={custom && rules.length > 0 ? add : undefined}
      >
        {rules.length === 0 ? (
          <EmptyState
            icon={InfractionIcon}
            title={t("modules.automod_ai.sanctions.emptyTitle")}
            description={t("modules.automod_ai.sanctions.emptyDescription")}
            action={add}
          />
        ) : (
          rules.map((rule) => {
            const entry = draft.sanctions?.[rule.key]
            return (
              <ItemRow
                key={rule.key}
                title={rule.name}
                description={summarizeSanction(entry, policies?.[rule.key], catalog, lang, t, actionRules(catalog))}
                tag={
                  isFaulty(faulty, rule.key) && (
                    <Status tone="danger" label={t("modules.automod_ai.custom.refused")} />
                  )
                }
                enabled={entry?.enabled !== false}
                pending={config.readOnly}
                onEnabledChange={(enabled) =>
                  updateDraft((cfg) =>
                    setSanction(
                      cfg,
                      rule.key,
                      applySanctionChanges(
                        cfg.sanctions?.[rule.key],
                        { enabled },
                        { infractionId: rule.key, defaultProfileAction: rule.defaultProfileAction }
                      )
                    )
                  )
                }
                onOpen={() => go({ family, rule: rule.key })}
              />
            )
          })
        )}
      </Section>
      {custom && creating && !config.readOnly && rules.length < max && (
        <NewRuleModal config={config} go={go} templates={templates} onCreate={create} />
      )}
    </SettingsPage>
  )
}

/* -------------------------------------------------------- nouvelle infraction */

interface NewRuleModalProps extends Pick<CatalogViewProps, "config" | "go"> {
  templates: AutomodCatalog["templates"]
  onCreate: (infraction: AutomodCustomInfraction) => void
}

function NewRuleModal({ config, go, templates, onCreate: create }: NewRuleModalProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language

  return (
    <Modal title={t("modules.automod_ai.sanctions.addTitle")} onClose={() => go({ family: "custom" })}>
      <Section>
        <LinkRow
          label={t("modules.automod_ai.custom.fromScratch")}
          description={t("modules.automod_ai.custom.fromScratchHint")}
          onClick={() => create(blankInfraction(config.newInfractionId()))}
        />
      </Section>
      {templates.length > 0 && (
        <Section title={t("modules.automod_ai.sanctions.fromTemplate")}>
          {templates.map((template) => (
            <LinkRow
              key={template.id}
              label={pickLocalized(template.nom, lang) || template.id}
              onClick={() => create(infractionFromTemplate(template, config.newInfractionId(), lang))}
            />
          ))}
        </Section>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------- une infraction */

/** Infraction du catalogue : sa sanction. Infraction du serveur : son texte, et un lien vers sa sanction. */
export function RuleView({ rule, edit, ...props }: CatalogViewProps & { rule: AutomodRule; edit: string | null }) {
  return rule.custom && edit !== "sanction" ? (
    <ContentView {...props} rule={rule} infraction={rule.custom} />
  ) : (
    <SanctionView {...props} rule={rule} />
  )
}

function ContentView({
  config,
  go,
  page,
  catalog,
  rule,
  infraction,
}: CatalogViewProps & { rule: AutomodRule; infraction: AutomodCustomInfraction }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { limits } = catalog
  const { draft, policies, faulty, clearFaulty, updateDraft, removeInfraction } = config
  const refused = isFaulty(faulty, rule.key) ? faulty : null

  const patch = (changes: Partial<AutomodCustomInfraction>) => {
    if (refused) clearFaulty()
    updateDraft((cfg) => {
      const current = cfg.infractions_perso.find((i) => i.id === infraction.id) ?? infraction
      return upsertCustomInfraction(cfg, { ...current, ...changes })
    })
  }

  return (
    <SettingsPage
      title={rule.name}
      back={familyBack(rule.family, catalog, lang, t, go)}
      {...page}
      notice={
        refused && !refused.field ? (
          <Notice tone="danger" title={t("modules.automod_ai.formErrorTitle")}>
            {refused.message}
          </Notice>
        ) : (
          page.notice
        )
      }
    >
      <Section>
        <LinkRow
          label={t("modules.automod_ai.scale.sanction")}
          value={summarizeSanction(
            draft.sanctions?.[rule.key],
            policies?.[rule.key],
            catalog,
            lang,
            t,
            actionRules(catalog)
          )}
          error={refused?.field === "timeout" ? t("modules.automod_ai.toFix") : undefined}
          onClick={() => go({ family: "custom", rule: rule.key, edit: "sanction" })}
        />
      </Section>
      <Section title={t("modules.automod_ai.sanctions.contentTitle")}>
        <TextRow
          label={t("modules.automod_ai.custom.nom")}
          value={infraction.nom}
          onChange={(nom) => patch({ nom })}
          maxLength={limits.nom}
          error={refused?.field === "nom" ? refused.message : undefined}
        />
        <MessageRow
          label={t("modules.automod_ai.custom.description")}
          description={t("modules.automod_ai.custom.descriptionHelp")}
          value={infraction.description}
          onChange={(description) => patch({ description })}
          maxLength={limits.description}
          error={refused?.field === "description" ? refused.message : undefined}
        />
        <TextListRow
          label={t("modules.automod_ai.custom.exemples")}
          description={t("modules.automod_ai.custom.exemplesHint")}
          value={infraction.exemples}
          onChange={(exemples) => patch({ exemples })}
          addLabel={t("modules.automod_ai.custom.addExemple")}
          itemLabel={(i) => t("modules.automod_ai.custom.exemple", { n: i + 1 })}
          removeLabel={t("modules.automod_ai.custom.removeExemple", { n: "" }).trim()}
          max={limits.exemples}
          maxLength={limits.exemple}
        />
        <KeywordsRow
          key={infraction.id}
          value={infraction.mots_cles}
          onChange={(mots_cles) => patch({ mots_cles })}
          max={limits.mots_cles}
          maxLength={limits.mot_cle}
        />
      </Section>
      <Section>
        <DangerRow
          label={t("modules.automod_ai.custom.delete")}
          action={t("modules.automod_ai.custom.deleteConfirm")}
          confirm={{
            title: t("modules.automod_ai.custom.deleteTitle"),
            description: t("modules.automod_ai.custom.deleteDescription", { name: rule.name }),
          }}
          onConfirm={() => {
            go({ family: "custom" })
            removeInfraction(infraction.id)
          }}
        />
      </Section>
    </SettingsPage>
  )
}

const toKeywords = (text: string) => {
  const seen = new Set<string>()
  return text
    .split(/[\n,]/)
    .map((w) => w.trim())
    .filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()))
}

interface KeywordsRowProps {
  value: string[]
  onChange: (value: string[]) => void
  max: number
  maxLength: number
}

/** Un mot par ligne, collable d'un bloc. Au-delà des limites, les mots en trop ne sont pas gardés. */
function KeywordsRow({ value, onChange, max, maxLength }: KeywordsRowProps) {
  const { t } = useTranslation()
  const [typed, setTyped] = useState(value.join("\n"))
  const keep = (text: string) =>
    toKeywords(text)
      .filter((w) => w.length <= maxLength)
      .slice(0, max)
  // Brouillon annulé : le champ revient au texte enregistré.
  const inSync = keep(typed).join("\n") === value.join("\n")
  const text = inSync ? typed : value.join("\n")
  const over = toKeywords(text).length > keep(text).length

  return (
    <MessageRow
      label={t("modules.automod_ai.custom.motsCles")}
      description={t("modules.automod_ai.custom.motsClesHint")}
      value={text}
      onChange={(next) => {
        setTyped(next)
        onChange(keep(next))
      }}
      error={over ? t("modules.automod_ai.custom.motsClesLimit", { max, length: maxLength }) : undefined}
    />
  )
}

/* ------------------------------------------------------------------- sanction */

function SanctionView({ config, go, page, catalog, rule }: CatalogViewProps & { rule: AutomodRule }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const { draft, policies, faulty, clearFaulty, updateDraft } = config
  const entry = draft.sanctions?.[rule.key]
  const policy = policies?.[rule.key]
  const rules = actionRules(catalog)
  const refused = isFaulty(faulty, rule.key) ? faulty : null

  const write = (next: AutomodSanction | null) => {
    if (refused) clearFaulty()
    updateDraft((cfg) => setSanction(cfg, rule.key, next))
  }
  const apply = (changes: Partial<AutomodSanction>) =>
    write(
      applySanctionChanges(entry, changes, {
        infractionId: rule.key,
        defaultProfileAction: rule.defaultProfileAction,
      })
    )

  const enabled = entry?.enabled !== false
  const isPerso = entry?.mode === "perso"
  // Plan par gravité d'une ancienne configuration : lisible, pas modifiable tel quel.
  const legacy = isPerso && entry.actions === undefined && entry.by_gravity !== undefined
  const actions = normalizeActions(entry?.actions)
  const applied = effectiveActions(actions, rules)
  const profileAction = effectiveProfileAction(entry, {
    profile_actions: rule.profileActions,
    default_action_profil: rule.defaultProfileAction,
  })
  const usesPlan = profileAction === undefined || profileAction === "bareme"
  const canApprove = canRequireApproval(rule.key, actions)

  const replacedBy = (id: AutomodAction) =>
    actions.includes(id) && !applied.includes(id)
      ? rules.find((r) => actions.includes(r.action) && r.supersedes?.includes(id))?.action
      : undefined

  const toggle = (id: AutomodAction, on: boolean) => {
    const next = on ? [...actions, id] : actions.filter((a) => a !== id)
    apply({ actions: AUTOMOD_ACTION_IDS.filter((a) => next.includes(a)) })
  }

  const planRows = (plans: Partial<Record<string, AutomodGravityPlan>>) =>
    GRAVITIES.filter((g) => plans[g]).map((g) => (
      <InfoRow
        key={g}
        label={pickLocalized(catalog.gravities.find((x) => x.id === g)?.name, lang) || g}
        value={formatPlan(
          catalog,
          effectiveActions(plans[g]?.actions, rules),
          plans[g]?.timeout_seconds,
          lang,
          t
        )}
      />
    ))

  return (
    <SettingsPage
      title={rule.custom ? t("modules.automod_ai.scale.sanction") : rule.name}
      description={rule.description || undefined}
      status={rule.banOnSight && <Status plain tone="danger" label={t("modules.automod_ai.scale.banOnSight")} />}
      back={
        rule.custom
          ? {
              label: rule.name,
              onClick: () => go({ family: rule.family, rule: rule.key }),
              parent: familyBack(rule.family, catalog, lang, t, go),
            }
          : familyBack(rule.family, catalog, lang, t, go)
      }
      {...page}
    >
      <Section>
        <SwitchRow
          label={t("modules.automod_ai.scale.enabled")}
          description={
            enabled
              ? undefined
              : t(`modules.automod_ai.scale.${rule.family === "profile" ? "disabledHelpProfile" : "disabledHelp"}`)
          }
          value={enabled}
          onChange={(v) => apply({ enabled: v })}
        />
        {enabled && rule.profileActions && rule.profileActions.length > 0 && (
          <SelectRow
            label={t("modules.automod_ai.scale.profileAction")}
            description={
              pickLocalized(catalog.profile_actions.find((a) => a.id === profileAction)?.description, lang) ||
              undefined
            }
            value={profileAction ?? ""}
            onChange={(v) => apply({ action_profil: v as AutomodSanction["action_profil"] })}
            options={rule.profileActions.map((id) => ({
              value: id,
              label: pickLocalized(catalog.profile_actions.find((a) => a.id === id)?.name, lang) || id,
            }))}
          />
        )}
        {enabled && usesPlan && (
          <ChoiceRow
            label={t("modules.automod_ai.scale.mode")}
            value={isPerso ? "perso" : "auto"}
            onChange={(mode) => apply({ mode })}
            options={[
              { value: "auto", label: t("modules.automod_ai.scale.modeAuto") },
              { value: "perso", label: t("modules.automod_ai.scale.modePerso") },
            ]}
          />
        )}
      </Section>

      {enabled && usesPlan && !isPerso && (
        <Section title={t("modules.automod_ai.scale.applies")} description={t("modules.automod_ai.scale.autoNote")}>
          {policy ? (
            <>
              {planRows(policy.by_gravity)}
              {policy.recidive && (
                <InfoRow
                  label={t("modules.automod_ai.scale.recidiveShort")}
                  value={t("modules.automod_ai.scale.recidiveAuto")}
                />
              )}
              {policy.require_approval && (
                <InfoRow
                  label={t("modules.automod_ai.scale.approvalShort")}
                  value={t("modules.automod_ai.scale.approvalAuto")}
                />
              )}
            </>
          ) : (
            <Notice
              title={t(`modules.automod_ai.scale.${policies === null ? "policyUnavailable" : "policyMissing"}`)}
            />
          )}
        </Section>
      )}

      {enabled && usesPlan && legacy && (
        <>
          <Notice
            title={t("modules.automod_ai.scale.legacyTitle")}
            action={{
              label: t("modules.automod_ai.scale.legacyReplace"),
              onClick: () => apply({ actions: ["delete"] }),
            }}
          >
            {t("modules.automod_ai.scale.legacyDescription")}
          </Notice>
          <Section title={t("modules.automod_ai.scale.applies")}>{planRows(entry.by_gravity ?? {})}</Section>
        </>
      )}

      {enabled && usesPlan && isPerso && !legacy && (
        <>
          <Section title={t("modules.automod_ai.scale.actionsLabel")}>
            {AUTOMOD_ACTION_IDS.map((id) => {
              const by = replacedBy(id)
              return (
                <CheckRow
                  key={id}
                  label={actionLabel(catalog, id, lang, t)}
                  tag={by && t("modules.automod_ai.scale.replaced", { action: actionLabel(catalog, by, lang, t) })}
                  value={actions.includes(id)}
                  onChange={(on) => toggle(id, on)}
                  // Il faut toujours au moins une action.
                  disabled={actions.length === 1 && actions[0] === id}
                />
              )
            })}
          </Section>
          <Section>
            {actions.includes("timeout") && (
              <DurationRow
                label={t("modules.automod_ai.scale.timeoutLabel")}
                units={["min", "h", "d"]}
                value={entry.timeout_seconds ?? DEFAULT_TIMEOUT_SECONDS}
                onChange={(timeout_seconds) => apply({ timeout_seconds })}
                error={refused?.field === "timeout" ? refused.message : undefined}
              />
            )}
            <SwitchRow
              label={t("modules.automod_ai.scale.recidive")}
              description={t("modules.automod_ai.scale.recidiveHelp")}
              value={entry.recidive !== false}
              onChange={(recidive) => apply({ recidive })}
            />
            <SwitchRow
              label={t("modules.automod_ai.scale.requireApproval")}
              description={t(
                `modules.automod_ai.scale.${
                  canApprove
                    ? "requireApprovalHelp"
                    : rule.key.startsWith("profil_")
                      ? "requireApprovalProfile"
                      : "requireApprovalDeleteOnly"
                }`
              )}
              value={canApprove && entry.require_approval === true}
              onChange={(require_approval) => apply({ require_approval })}
              disabled={!canApprove}
            />
          </Section>
        </>
      )}

      {/* Un changement local se défait d'un geste, sans passer par chaque champ. */}
      {entry && enabled && (
        <Section>
          <DangerRow
            label={t("modules.automod_ai.scale.reset")}
            action={t("modules.stateControl.reset")}
            confirm={{
              title: t("modules.automod_ai.scale.resetTitle"),
              description: t("modules.automod_ai.scale.resetDescription", { name: rule.name }),
            }}
            onConfirm={() => write(null)}
          />
        </Section>
      )}
    </SettingsPage>
  )
}
