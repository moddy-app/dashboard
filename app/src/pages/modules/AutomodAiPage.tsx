import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import { ChannelRow, ChoiceRow, LinkRow, ModulePage, Notice, Section } from "@/components/kit"
import { FamilyView, NewRuleView, RuleView } from "@/components/automod/rule-views"
import { ExemptionsView, MonitoringView, StrictnessView } from "@/components/automod/settings-views"
import { isFaulty, useAutomodConfig, type AutomodViewProps } from "@/components/automod/use-automod-config"
import { useGuildContext } from "@/contexts/GuildContext"
import { FAMILY_ORDER, pickLocalized, sharedExemptions } from "@/lib/automod"
import { familyLabel, listRules } from "@/lib/automod-rules"

const MODULE_ID = "automod_ai"
// Déjà dits ailleurs : l'état dans l'en-tête, la sanction du serveur dans son bandeau.
const SILENT_WARNINGS = ["dry_run", "simulation", "blocked_by_global_sanction"]

export function AutomodAiPage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  const [params, setParams] = useSearchParams()
  const { channels, isGuildReady } = useGuildContext()
  const config = useAutomodConfig()
  const { draft, status, catalog, faulty, formError, fieldErrors } = config

  if (!draft || config.loading || !isGuildReady) {
    return (
      <ModulePage
        moduleId={MODULE_ID}
        loading={!config.loadError}
        error={config.loadError}
        onRetry={() => window.location.reload()}
      >
        {null}
      </ModulePage>
    )
  }

  const go = (next: Record<string, string>) => setParams(next)
  const locked = config.blockedByStatus
    ? {
        title: t("violations.banner.automodBlockedTitle"),
        description: t("violations.banner.automodBlockedDescription"),
      }
    : null

  const refusal = formError ? (
    <Notice
      tone="danger"
      title={t(`modules.automod_ai.${formError.notSaved ? "notSavedTitle" : "formErrorTitle"}`)}
      action={
        formError.notSaved
          ? { label: t("modules.automod_ai.retry"), onClick: () => void config.form.onSave() }
          : undefined
      }
    >
      {formError.message}
    </Notice>
  ) : undefined

  const view: AutomodViewProps = {
    config: { ...config, draft },
    go,
    page: { form: config.form, locked, notice: refusal },
  }

  /* -------------------------------------------------------------- sous-pages */

  const name = params.get("view")
  if (name === "monitoring") return <MonitoringView {...view} />
  if (name === "exemptions") return <ExemptionsView {...view} />
  if (name === "strictness") return <StrictnessView {...view} />

  const rules = catalog ? listRules(draft, catalog, lang, t) : []
  const family = params.get("family")
  if (catalog && family) {
    const rule = rules.find((r) => r.key === params.get("rule"))
    if (rule) return <RuleView key={rule.key} {...view} catalog={catalog} rule={rule} edit={params.get("edit")} />
    if (params.has("new")) return <NewRuleView {...view} catalog={catalog} />
    return <FamilyView key={family} {...view} catalog={catalog} family={family} />
  }

  /* ----------------------------------------------------------------- accueil */

  const warnings = (status?.warnings ?? []).filter((w) => !SILENT_WARNINGS.includes(w))
  const detectors = Object.entries(draft.features).filter(([, f]) => f.enabled).length
  const exempt = sharedExemptions(draft.features)
  const exemptSummary = [
    exempt.roles.length > 0 && t("modules.automod_ai.exemptRoleCount", { count: exempt.roles.length }),
    exempt.channels.length > 0 && t("modules.automod_ai.exemptChannelCount", { count: exempt.channels.length }),
  ]
    .filter(Boolean)
    .join(", ")

  const present = new Set(rules.map((r) => r.family))
  const families = [
    ...FAMILY_ORDER.filter((f) => f !== "custom" && present.has(f)),
    ...[...present].filter((f) => !(FAMILY_ORDER as readonly string[]).includes(f)),
    "custom",
  ]
  const familySummary = (id: string) => {
    const own = rules.filter((r) => r.family === id)
    if (id === "custom") {
      return t("modules.automod_ai.sanctions.customCount", {
        count: own.length,
        max: catalog?.limits.infractions_perso,
      })
    }
    const changed = own.filter((r) => draft.sanctions?.[r.key]).length
    return changed > 0
      ? t("modules.automod_ai.sanctions.changed", { count: changed })
      : t("modules.automod_ai.sanctions.byDefault")
  }

  return (
    <ModulePage
      moduleId={MODULE_ID}
      onReset={config.reset}
      form={config.form}
      locked={locked}
      notice={
        refusal ??
        (warnings.length > 0 && !config.form.dirty ? (
          <Notice
            tone={warnings.includes("missing_notify_channel") ? "danger" : "warning"}
            title={t(`modules.automod_ai.warnings.${warnings[0]}`, {
              defaultValue: t("modules.automod_ai.warnings.unknown", { code: warnings[0] }),
            })}
          />
        ) : undefined)
      }
    >
      <Section>
        <ChannelRow
          label={t("modules.automod_ai.notifyChannel")}
          description={t("modules.automod_ai.notifyChannelDescription")}
          value={draft.notify_channel_id}
          onChange={(notify_channel_id) => {
            config.patch({ notify_channel_id })
            config.clearFieldError("notify_channel_id")
          }}
          channels={channels}
          error={fieldErrors.notify_channel_id}
        />
        {/* Démarrage rapide : disparaît dès qu'un détecteur est activé. */}
        {detectors === 0 && catalog && catalog.presets.length > 0 && (
          <ChoiceRow
            label={t("modules.automod_ai.levelTitle")}
            description={t("modules.automod_ai.levelDescription")}
            value=""
            onChange={(id) => {
              const preset = catalog.presets.find((p) => p.id === id)
              if (preset) config.applyPreset(preset)
            }}
            options={catalog.presets.map((p) => ({ value: p.id, label: pickLocalized(p.name, lang) || p.id }))}
          />
        )}
      </Section>

      <Section title={t("modules.automod_ai.detection")}>
        <LinkRow
          label={t("modules.automod_ai.monitoring.title")}
          value={
            detectors > 0
              ? t("modules.automod_ai.monitoring.count", { count: detectors })
              : t("modules.automod_ai.monitoring.nothing")
          }
          onClick={() => go({ view: "monitoring" })}
        />
        <LinkRow
          label={t("modules.automod_ai.exemptions")}
          value={exemptSummary || t("modules.automod_ai.exemptNone")}
          error={fieldErrors.exemptions && t("modules.automod_ai.toFix")}
          onClick={() => go({ view: "exemptions" })}
        />
        <LinkRow
          label={t("modules.automod_ai.strictness")}
          value={t(`modules.automod_ai.severityName_${draft.severity}`)}
          error={fieldErrors.severity || fieldErrors.max_action ? t("modules.automod_ai.toFix") : undefined}
          onClick={() => go({ view: "strictness" })}
        />
      </Section>

      {config.catalogError ? (
        <Notice
          tone="danger"
          title={t("modules.automod_ai.catalogErrorTitle")}
          action={{ label: t("modules.automod_ai.retry"), onClick: config.retryCatalog }}
        >
          {t("modules.automod_ai.catalogErrorDescription")}
        </Notice>
      ) : (
        catalog && (
          <Section title={t("modules.automod_ai.sanctionsTitle")}>
            {families.map((id) => (
              <LinkRow
                key={id}
                label={familyLabel(id, catalog, lang, t)}
                value={familySummary(id)}
                error={
                  rules.some((r) => r.family === id && isFaulty(faulty, r.key))
                    ? t("modules.automod_ai.toFix")
                    : undefined
                }
                onClick={() => go({ family: id })}
              />
            ))}
          </Section>
        )
      )}
    </ModulePage>
  )
}
